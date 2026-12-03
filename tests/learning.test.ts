import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  countLessons,
  progressFromLessons,
  findLesson,
  flattenLessons,
  ratingDistribution,
  type CurriculumModule,
} from "../src/lib/learning.ts";
import {
  courseSchema,
  lessonSchema,
  moduleSchema,
  reviewSchema,
  quizSchema,
  questionSchema,
  codingExerciseSchema,
  slugify,
} from "../src/lib/validation.ts";

/**
 * Phase 3 LMS rules.
 *
 * Progress, lesson ordering and the authoring schemas are the parts that decide
 * what a learner sees and what an instructor can save, so they are pinned here.
 * Database-side behaviour (RLS, grading, certificates) is verified against the
 * live project rather than mocked in this file.
 */

const modules: CurriculumModule[] = [
  {
    id: "m1",
    course_id: "c1",
    title: "Foundations",
    summary: null,
    position: 0,
    lessons: [
      { id: "l1", module_id: "m1", title: "One", content_md: "", duration_minutes: 5, position: 0, lesson_type: "text", description: null, video_url: null, external_url: null, file_path: null, file_name: null, file_size_bytes: null, is_free_preview: false, updated_at: "" },
      { id: "l2", module_id: "m1", title: "Two", content_md: "", duration_minutes: 5, position: 1, lesson_type: "text", description: null, video_url: null, external_url: null, file_path: null, file_name: null, file_size_bytes: null, is_free_preview: false, updated_at: "" },
    ],
  },
  {
    id: "m2",
    course_id: "c1",
    title: "Applied",
    summary: null,
    position: 1,
    lessons: [
      { id: "l3", module_id: "m2", title: "Three", content_md: "", duration_minutes: 5, position: 0, lesson_type: "text", description: null, video_url: null, external_url: null, file_path: null, file_name: null, file_size_bytes: null, is_free_preview: false, updated_at: "" },
    ],
  },
];

describe("curriculum helpers", () => {
  test("counts lessons across modules", () => {
    assert.equal(countLessons(modules), 3);
    assert.equal(countLessons([]), 0);
  });

  test("progress is derived from completed lessons, not a stored number", () => {
    assert.equal(progressFromLessons(modules, []), 0);
    assert.equal(progressFromLessons(modules, ["l1"]), 33);
    assert.equal(progressFromLessons(modules, ["l1", "l2", "l3"]), 100);
    // Unknown ids never inflate progress.
    assert.equal(progressFromLessons(modules, ["zzz"]), 0);
  });

  test("progress of an empty curriculum is zero, not a divide-by-zero", () => {
    assert.equal(progressFromLessons([], ["l1"]), 0);
  });

  test("findLesson returns the owning module and index", () => {
    const found = findLesson(modules, "l3");
    assert.equal(found?.module.id, "m2");
    assert.equal(found?.index, 0);
    assert.equal(findLesson(modules, "missing"), null);
  });

  test("flattenLessons preserves module order", () => {
    assert.deepEqual(
      flattenLessons(modules).map((lesson) => lesson.id),
      ["l1", "l2", "l3"]
    );
  });

  test("rating distribution buckets every star and adds to 100%", () => {
    const distribution = ratingDistribution([5, 5, 4, 3]);
    assert.deepEqual(
      distribution.map((row) => row.star),
      [5, 4, 3, 2, 1]
    );
    assert.deepEqual(
      distribution.map((row) => row.count),
      [2, 1, 1, 0, 0]
    );
    assert.equal(
      distribution.reduce((sum, row) => sum + row.pct, 0),
      100
    );
    assert.deepEqual(
      ratingDistribution([]).map((row) => row.pct),
      [0, 0, 0, 0, 0]
    );
  });
});

describe("course authoring schema", () => {
  const base = {
    title: "Practical Data Cleaning with pandas",
    slug: "practical-data-cleaning-with-pandas",
    description:
      "Learn to turn messy real-world data into analysis-ready tables using pandas, with reproducible workflows.",
    category: "Data Analysis",
    level: "beginner",
    durationHours: 4,
    estimatedMinutes: 240,
    visibility: "public",
    isPublished: false,
  };

  test("accepts a complete draft course", () => {
    assert.equal(courseSchema.safeParse(base).success, true);
  });

  test("rejects a short description and a malformed slug", () => {
    assert.equal(courseSchema.safeParse({ ...base, description: "Too short" }).success, false);
    assert.equal(courseSchema.safeParse({ ...base, slug: "Bad Slug!" }).success, false);
  });

  test("rejects an unknown difficulty", () => {
    assert.equal(courseSchema.safeParse({ ...base, level: "expert" }).success, false);
  });
});

describe("lesson authoring schema", () => {
  const base = {
    title: "Reading CSV files",
    lessonType: "text" as const,
    contentMd: "Use pandas.read_csv and inspect the head of the frame.",
    durationMinutes: 12,
  };

  test("accepts a text lesson with content", () => {
    assert.equal(lessonSchema.safeParse(base).success, true);
  });

  test("text lessons need real content", () => {
    assert.equal(lessonSchema.safeParse({ ...base, contentMd: "" }).success, false);
  });

  test("video lessons need a link", () => {
    assert.equal(lessonSchema.safeParse({ ...base, lessonType: "video", videoUrl: "" }).success, false);
    assert.equal(
      lessonSchema.safeParse({ ...base, lessonType: "video", videoUrl: "https://youtu.be/abc123" }).success,
      true
    );
  });

  test("external resources need a link and reject javascript: URLs", () => {
    assert.equal(lessonSchema.safeParse({ ...base, lessonType: "external", externalUrl: "" }).success, false);
    assert.equal(
      lessonSchema.safeParse({ ...base, lessonType: "external", externalUrl: "javascript:alert(1)" }).success,
      false
    );
  });

  test("modules require a name", () => {
    assert.equal(moduleSchema.safeParse({ title: "Intro" }).success, true);
    assert.equal(moduleSchema.safeParse({ title: "A" }).success, false);
  });
});

describe("assessment authoring schema", () => {
  test("quiz settings accept realistic values and reject out-of-range ones", () => {
    const valid = {
      title: "Final assessment",
      passPct: 70,
      maxAttempts: 3,
      isPublished: true,
    };
    assert.equal(quizSchema.safeParse(valid).success, true);
    assert.equal(quizSchema.safeParse({ ...valid, passPct: 0 }).success, false);
    assert.equal(quizSchema.safeParse({ ...valid, maxAttempts: 0 }).success, false);
  });

  test("single choice needs options and an in-range answer", () => {
    const question = {
      prompt: "Which library reads CSV files?",
      questionType: "single_choice" as const,
      options: ["pandas", "django"],
      correctIndex: 0,
      points: 2,
    };
    assert.equal(questionSchema.safeParse(question).success, true);
    assert.equal(questionSchema.safeParse({ ...question, options: ["pandas"] }).success, false);
    assert.equal(questionSchema.safeParse({ ...question, correctIndex: 5 }).success, false);
  });

  test("multiple select needs at least one correct answer", () => {
    const question = {
      prompt: "Which of these are pandas objects?",
      questionType: "multiple_choice" as const,
      options: ["DataFrame", "Series", "Router"],
      correctIndices: [0, 1],
      points: 3,
    };
    assert.equal(questionSchema.safeParse(question).success, true);
    assert.equal(questionSchema.safeParse({ ...question, correctIndices: [] }).success, false);
    assert.equal(questionSchema.safeParse({ ...question, correctIndices: [9] }).success, false);
  });

  test("true/false only accepts the two options", () => {
    const question = {
      prompt: "A DataFrame can hold mixed types.",
      questionType: "true_false" as const,
      correctIndex: 0,
      points: 1,
    };
    assert.equal(questionSchema.safeParse(question).success, true);
    assert.equal(questionSchema.safeParse({ ...question, correctIndex: 2 }).success, false);
  });

  test("short answer requires the expected text", () => {
    const question = {
      prompt: "Name the pandas function that reads a CSV.",
      questionType: "short_answer" as const,
      expectedAnswer: "",
      points: 1,
    };
    assert.equal(questionSchema.safeParse(question).success, false);
    assert.equal(
      questionSchema.safeParse({ ...question, expectedAnswer: "read_csv" }).success,
      true
    );
  });
});

describe("reviews and exercises", () => {
  test("a rating is required and bounded", () => {
    assert.equal(reviewSchema.safeParse({ rating: 5 }).success, true);
    assert.equal(reviewSchema.safeParse({ rating: 0 }).success, false);
    assert.equal(reviewSchema.safeParse({ rating: 6 }).success, false);
  });

  test("a written review must be substantial, an empty one is allowed", () => {
    assert.equal(reviewSchema.safeParse({ rating: 4, body: "" }).success, true);
    assert.equal(reviewSchema.safeParse({ rating: 4, body: "short" }).success, false);
    assert.equal(
      reviewSchema.safeParse({ rating: 4, body: "Clear, practical and well paced." }).success,
      true
    );
  });

  test("coding exercises need a task description", () => {
    const exercise = {
      title: "Mean of a list",
      promptMd: "Write mean(values) returning the arithmetic mean.",
      difficulty: "beginner",
      points: 10,
      isPublished: true,
    };
    assert.equal(codingExerciseSchema.safeParse(exercise).success, true);
    assert.equal(codingExerciseSchema.safeParse({ ...exercise, promptMd: "short" }).success, false);
  });

  test("slugify produces URL-safe slugs used by the course route", () => {
    assert.equal(slugify("Intro to SQL: Joins & CTEs"), "intro-to-sql-joins-ctes");
    assert.equal(slugify("  Python   for   Data Science  "), "python-for-data-science");
    assert.equal(slugify("Café Analytics"), "cafe-analytics");
  });
});
