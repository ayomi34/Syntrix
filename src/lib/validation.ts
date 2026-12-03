import { z } from "zod";
import {
  ALLOWED_COURSE_MATERIAL_EXTENSIONS,
  ALLOWED_DATASET_EXTENSIONS,
  ALLOWED_SUBMISSION_EXTENSIONS,
  DATASET_CATEGORIES,
  MAX_COURSE_MATERIAL_BYTES,
  MAX_UPLOAD_BYTES,
} from "@/lib/constants";

const usernameSchema = z
  .string()
  .min(3, "Username must be at least 3 characters")
  .max(40)
  .regex(/^[a-z0-9_]+$/, "Use lowercase letters, numbers and underscores only");

const phoneSchema = z
  .string()
  .transform((v) => v.replace(/[^\d+]/g, ""))
  .refine(
    (v) => v === "" || /^\+234[789][01]\d{8}$/.test(v) || /^0[789][01]\d{8}$/.test(v),
    "Enter a valid Nigerian phone number, e.g. 08031234567 or +2348031234567"
  );

export const signupSchema = z.object({
  fullName: z.string().min(2, "Enter your full name").max(120),
  username: usernameSchema,
  email: z.string().email("Enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Za-z]/, "Include at least one letter")
    .regex(/[0-9]/, "Include at least one number"),
  professionalTitle: z.string().max(120).optional().or(z.literal("")),
  country: z.string().min(2).max(60),
  state: z.string().max(60).optional().or(z.literal("")),
  city: z.string().max(80).optional().or(z.literal("")),
  institution: z.string().max(160).optional().or(z.literal("")),
  phone: phoneSchema.optional().or(z.literal("")),
  interests: z.array(z.string()).max(10).optional(),
});

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

export const profileUpdateSchema = z.object({
  fullName: z.string().min(2).max(120),
  username: usernameSchema,
  professionalTitle: z.string().max(120).optional().or(z.literal("")),
  bio: z.string().max(1000).optional().or(z.literal("")),
  country: z.string().min(2).max(60),
  state: z.string().max(60).optional().or(z.literal("")),
  city: z.string().max(80).optional().or(z.literal("")),
  institution: z.string().max(160).optional().or(z.literal("")),
  phone: phoneSchema.optional().or(z.literal("")),
  website: z
    .string()
    .url("Enter a valid URL including https://")
    .optional()
    .or(z.literal("")),
  skills: z.array(z.string().max(60)).max(25).optional(),
  interests: z.array(z.string().max(60)).max(15).optional(),
});

export const datasetCategoryKeys = DATASET_CATEGORIES.map((c) => c.key) as [string, ...string[]];

export const datasetUploadSchema = z.object({
  title: z.string().min(5, "Give the dataset a descriptive title").max(180),
  description: z.string().min(30, "Describe the dataset in at least 30 characters").max(5000),
  category: z.enum(datasetCategoryKeys),
  subcategory: z.string().max(120).optional().or(z.literal("")),
  sourceName: z.string().min(2, "Attribute the source of this data").max(180),
  sourceUrl: z
    .string()
    .url("Enter a valid source URL")
    .optional()
    .or(z.literal("")),
  licence: z.string().min(3, "State the licence or terms of use").max(180),
  collectionMethodology: z.string().max(3000).optional().or(z.literal("")),
  geographicCoverage: z.string().min(2).max(180),
  dataQuality: z.string().max(3000).optional().or(z.literal("")),
  documentationUrl: z
    .string()
    .url("Enter a valid documentation URL")
    .optional()
    .or(z.literal("")),
  coverageStart: z.string().optional().or(z.literal("")),
  coverageEnd: z.string().optional().or(z.literal("")),
});

export const competitionSchema = z.object({
  title: z.string().min(8, "Give the competition a clear title").max(180),
  theme: z.string().max(180).optional().or(z.literal("")),
  problemStatement: z.string().min(60, "Describe the problem in at least 60 characters").max(8000),
  background: z.string().max(8000).optional().or(z.literal("")),
  objectives: z.string().max(4000).optional().or(z.literal("")),
  rules: z.string().max(8000).optional().or(z.literal("")),
  evaluationMetric: z.string().min(2),
  submissionFormat: z.string().min(3).max(500),
  startsAt: z.string().optional().or(z.literal("")),
  deadline: z.string().min(1, "Set a submission deadline"),
  prizeDescription: z.string().max(2000).optional().or(z.literal("")),
  prizeAmountNgn: z.coerce.number().nonnegative().optional().nullable(),
  participationType: z.enum(["individual", "team", "both"]),
  maxTeamSize: z.coerce.number().int().min(1).max(10),
});

export const postSchema = z.object({
  category: z.string().min(2),
  title: z.string().min(8, "Write a descriptive title").max(200),
  body: z.string().min(30, "Add detail so others can help (30+ characters)").max(12000),
  tags: z.array(z.string().max(40)).max(8).optional(),
});

export const projectSchema = z.object({
  title: z.string().min(4).max(180),
  summary: z.string().min(20, "Write a one-line summary").max(300),
  description: z.string().max(12000).optional().or(z.literal("")),
  repoUrl: z.string().url().optional().or(z.literal("")),
  demoUrl: z.string().url().optional().or(z.literal("")),
  tags: z.array(z.string().max(40)).max(10).optional(),
  visibility: z.enum(["public", "private"]),
});

export const organisationSchema = z.object({
  name: z.string().min(3).max(180),
  category: z.string().min(3),
  description: z.string().max(4000).optional().or(z.literal("")),
  country: z.string().min(2).max(60),
  state: z.string().max(60).optional().or(z.literal("")),
  city: z.string().max(80).optional().or(z.literal("")),
  address: z.string().max(300).optional().or(z.literal("")),
  website: z.string().url().optional().or(z.literal("")),
});

/** Validate an uploaded dataset file before any storage write. */
export function validateDatasetFile(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_DATASET_EXTENSIONS.includes(ext)) {
    return `Unsupported file type ".${ext}". Allowed: ${ALLOWED_DATASET_EXTENSIONS.join(", ")}.`;
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return "File exceeds the 50 MB upload limit. Split the data or contact support for large datasets.";
  }
  if (file.size === 0) return "The file is empty.";
  return null;
}

/** Validate a competition submission file (CSV only). */
export function validateSubmissionFile(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_SUBMISSION_EXTENSIONS.includes(ext)) {
    return "Submissions must be CSV files.";
  }
  if (file.size > 10 * 1024 * 1024) {
    return "Submission exceeds the 10 MB limit.";
  }
  if (file.size === 0) return "The submission file is empty.";
  return null;
}

/* -------------------------------------------------------------------------- */
/*                                  LMS                                       */
/* -------------------------------------------------------------------------- */

const slugSchema = z
  .string()
  .min(3, "Slug must be at least 3 characters")
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens");

const optionalUrl = z
  .string()
  .trim()
  .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "Enter a valid http(s) link")
  .optional()
  .or(z.literal(""));

const optionalText = (max: number) => z.string().max(max).optional().or(z.literal(""));

export const courseSchema = z.object({
  title: z.string().min(8, "Give the course a clear title").max(180),
  slug: slugSchema,
  description: z.string().min(60, "Describe the course in at least 60 characters").max(6000),
  category: z.string().min(2, "Choose a category").max(60),
  level: z.enum(["beginner", "intermediate", "advanced"]),
  durationHours: z.coerce.number().min(0).max(500),
  estimatedMinutes: z.coerce.number().int().min(0).max(60000),
  thumbnailUrl: optionalUrl,
  learningObjectives: z.array(z.string().min(4).max(240)).max(20).optional(),
  tags: z.array(z.string().min(1).max(40)).max(12).optional(),
  visibility: z.enum(["public", "unlisted", "private"]),
  isPublished: z.boolean(),
  instructorId: z.string().uuid().optional().or(z.literal("")),
});

export const moduleSchema = z.object({
  title: z.string().min(4, "Name the module").max(180),
  summary: optionalText(600),
  position: z.coerce.number().int().min(0).max(999).optional(),
});

export const lessonSchema = z
  .object({
    title: z.string().min(4, "Name the lesson").max(180),
    description: optionalText(600),
    lessonType: z.enum(["text", "video", "embed", "pdf", "dataset", "exercise", "quiz", "external"]),
    contentMd: optionalText(40000),
    videoUrl: optionalUrl,
    externalUrl: optionalUrl,
    durationMinutes: z.coerce.number().int().min(0).max(6000),
    position: z.coerce.number().int().min(0).max(999).optional(),
    isFreePreview: z.boolean().optional(),
  })
  .refine((v) => v.lessonType !== "text" || (v.contentMd ?? "").trim().length >= 20, {
    message: "Text lessons need at least 20 characters of content",
    path: ["contentMd"],
  })
  .refine((v) => v.lessonType !== "video" || /\S/.test(v.videoUrl ?? ""), {
    message: "Add a video link",
    path: ["videoUrl"],
  })
  .refine((v) => !["embed", "external"].includes(v.lessonType) || /\S/.test(v.externalUrl ?? ""), {
    message: "Add the resource link",
    path: ["externalUrl"],
  });

export const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1, "Choose a star rating").max(5),
  title: z.string().max(120).optional().or(z.literal("")),
  body: z
    .string()
    .max(4000)
    .refine((value) => value.trim() === "" || value.trim().length >= 10, {
      message: "If you write a review, use at least 10 characters.",
    })
    .optional()
    .or(z.literal("")),
});

export const quizSchema = z.object({
  title: z.string().min(4, "Name the assessment").max(180),
  instructions: optionalText(4000),
  passPct: z.coerce.number().int().min(1).max(100),
  maxAttempts: z.coerce.number().int().min(1).max(20),
  timeLimitMinutes: z.coerce.number().int().min(0).max(600).optional().nullable(),
  isPublished: z.boolean(),
});

export const questionSchema = z
  .object({
    prompt: z.string().min(6, "Write the question").max(2000),
    questionType: z.enum(["single_choice", "multiple_choice", "true_false", "short_answer"]),
    options: z.array(z.string().max(400)).max(8).optional(),
    correctIndex: z.coerce.number().int().min(-1).max(7).optional(),
    correctIndices: z.array(z.coerce.number().int().min(0).max(7)).max(8).optional(),
    expectedAnswer: optionalText(400),
    explanation: optionalText(2000),
    points: z.coerce.number().int().min(1).max(100),
  })
  .superRefine((v, ctx) => {
    if (v.questionType === "single_choice") {
      const opts = (v.options ?? []).filter((o) => o.trim().length > 0);
      if (opts.length < 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["options"], message: "Add at least two options" });
      }
      if (v.correctIndex === undefined || v.correctIndex < 0 || v.correctIndex >= opts.length) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["correctIndex"], message: "Pick the correct option" });
      }
    }
    if (v.questionType === "true_false") {
      if (v.correctIndex !== 0 && v.correctIndex !== 1) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["correctIndex"], message: "Choose true or false" });
      }
    }
    if (v.questionType === "multiple_choice") {
      const opts = (v.options ?? []).filter((o) => o.trim().length > 0);
      if (opts.length < 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["options"], message: "Add at least two options" });
      }
      const idx = v.correctIndices ?? [];
      if (idx.length < 1) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["correctIndices"], message: "Select the correct options" });
      }
      if (idx.some((i) => i >= opts.length)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["correctIndices"], message: "Answer points outside the options" });
      }
    }
    if (v.questionType === "short_answer" && (v.expectedAnswer ?? "").trim().length < 1) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["expectedAnswer"], message: "Add the expected answer" });
    }
  });

export const codingExerciseSchema = z.object({
  title: z.string().min(4, "Name the exercise").max(180),
  promptMd: z.string().min(20, "Describe the task").max(8000),
  starterCode: z.string().max(20000).optional().or(z.literal("")),
  solutionCode: optionalText(20000),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]),
  points: z.coerce.number().int().min(1).max(100),
  isPublished: z.boolean(),
});

/** Validate a course material upload before touching storage. */
export function validateCourseMaterialFile(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_COURSE_MATERIAL_EXTENSIONS.includes(ext)) {
    return `Unsupported file type ".${ext}". Allowed: ${ALLOWED_COURSE_MATERIAL_EXTENSIONS.join(", ")}.`;
  }
  if (file.size > MAX_COURSE_MATERIAL_BYTES) {
    return "File exceeds the 100 MB course material limit.";
  }
  if (file.size === 0) return "The file is empty.";
  return null;
}

/** Turn free text into a URL-safe slug. */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

// ─── AI Lab (Phase 4) ───────────────────────────────────────────────────────

export const aiChatSchema = z.object({
  conversationId: z.string().uuid().nullish(),
  tool: z
    .enum(["assistant", "analyst", "python", "sql", "research", "visualisation", "statistics", "report"])
    .default("assistant"),
  datasetId: z.string().uuid().nullish(),
  projectId: z.string().uuid().nullish(),
  model: z.string().max(120).nullish(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(8000),
      })
    )
    .min(1)
    .max(24),
});

export const aiDatasetMetaSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(600).nullish(),
});

export const aiAnalyseSchema = z.object({
  datasetId: z.string().uuid(),
  question: z.string().trim().min(8).max(2000),
  conversationId: z.string().uuid().nullish(),
  model: z.string().max(120).nullish(),
});

export const aiChartSchema = z.object({
  datasetId: z.string().uuid(),
  prompt: z.string().trim().min(6).max(600),
  model: z.string().max(120).nullish(),
});

export const aiChartUpdateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  options: z
    .object({
      showLegend: z.boolean().optional(),
      showGrid: z.boolean().optional(),
      color: z.string().max(20).optional(),
    })
    .optional(),
});

export const aiStatsSchema = z.object({
  datasetId: z.string().uuid(),
  method: z.enum([
    "describe",
    "t_test",
    "anova",
    "chi_square",
    "correlation",
    "regression",
    "normality",
    "outliers",
    "crosstab",
    "time_series",
    "missing_values",
    "confidence_interval",
  ]),
  x: z.string().trim().max(120).nullish(),
  y: z.string().trim().max(120).nullish(),
  groupBy: z.string().trim().max(120).nullish(),
  predictors: z.array(z.string().trim().max(120)).max(8).optional(),
  equalVariance: z.boolean().optional(),
  confidenceLevel: z.number().min(0.8).max(0.999).optional(),
  interpret: z.boolean().optional(),
  model: z.string().max(120).nullish(),
});

export const aiExecuteSchema = z.object({
  language: z.enum(["python", "sql"]),
  code: z.string().min(1).max(20000),
  datasetId: z.string().uuid().nullish(),
});

export const aiSaveCodeSchema = z.object({
  language: z.enum(["python", "sql"]),
  title: z.string().trim().min(3).max(120),
  code: z.string().min(1).max(20000),
  notes: z.string().trim().max(1000).nullish(),
  datasetId: z.string().uuid().nullish(),
});

export const aiReportGenerateSchema = z.object({
  datasetId: z.string().uuid(),
  analysisIds: z.array(z.string().uuid()).max(10).default([]),
  title: z.string().trim().min(3).max(160),
  focus: z.string().trim().max(1000).nullish(),
  model: z.string().max(120).nullish(),
});

export const aiReportUpdateSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  sections: z
    .array(z.object({ heading: z.string().trim().min(1).max(120), body: z.string().max(20000) }))
    .max(20)
    .optional(),
  summary: z.string().max(4000).nullish(),
  status: z.enum(["draft", "final"]).optional(),
  share: z.boolean().optional(),
});

export const researchProjectSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(2000).nullish(),
  researchQuestion: z.string().trim().max(1000).nullish(),
  objectives: z.array(z.string().trim().min(1).max(400)).max(12).default([]),
  status: z.enum(["planning", "active", "completed", "archived"]).default("planning"),
});

export const researchNoteSchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().min(1).max(20000),
  kind: z.enum(["note", "question", "method", "literature", "output", "source"]).default("note"),
  sourceUrl: z.string().url().max(600).nullish(),
});

/** Validate an AI Lab dataset upload before reading the file body. */
export function validateAiDatasetFile(file: { name: string; size: number }): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!["csv", "tsv", "txt", "xlsx", "xls"].includes(ext)) {
    return `Unsupported file type ".${ext}". Upload a CSV, TSV, XLSX or XLS file.`;
  }
  if (file.size === 0) return "The file is empty.";
  if (file.size > 25 * 1024 * 1024) return "Files are limited to 25 MB in the AI Lab. Split large datasets or import them from the repository.";
  return null;
}
