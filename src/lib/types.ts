/**
 * Row types mirroring the Supabase schema in supabase/migrations.
 * Keep these in sync when the schema evolves.
 */

export type ISODate = string;

export interface Profile {
  id: string;
  username: string;
  full_name: string;
  professional_title: string | null;
  bio: string | null;
  country: string;
  state: string | null;
  city: string | null;
  institution: string | null;
  website: string | null;
  skills: string[];
  interests: string[];
  avatar_url: string | null;
  role: "user" | "instructor" | "competition_organiser" | "dataset_moderator" | "community_moderator" | "admin" | "super_admin";
  is_verified: boolean;
  points: number;
  created_at: ISODate;
  updated_at: ISODate;
}

export interface Organisation {
  id: string;
  name: string;
  slug: string;
  category: string;
  description: string | null;
  country: string;
  state: string | null;
  city: string | null;
  address: string | null;
  website: string | null;
  logo_url: string | null;
  verification_status: "pending" | "verified" | "rejected" | "suspended";
  verification_note: string | null;
  verified_at: ISODate | null;
  submitted_by: string;
  created_at: ISODate;
  updated_at: ISODate;
}

export interface OrganisationMember {
  id: string;
  organisation_id: string;
  profile_id: string;
  role: "owner" | "admin" | "member";
  created_at: ISODate;
}

export interface Dataset {
  id: string;
  title: string;
  slug: string;
  description: string;
  category: string;
  subcategory: string | null;
  source_name: string;
  source_url: string | null;
  licence: string;
  collection_methodology: string | null;
  geographic_coverage: string;
  data_quality: string | null;
  documentation_url: string | null;
  file_format: string | null;
  file_url: string | null;
  file_path: string | null;
  file_size: number | null;
  row_count: number | null;
  column_names: string[] | null;
  coverage_start: string | null;
  coverage_end: string | null;
  is_catalogue_entry: boolean;
  uploaded_by: string | null;
  organisation_id: string | null;
  status: "draft" | "pending" | "approved" | "rejected";
  moderation_note: string | null;
  visibility: "public" | "private";
  submitted_at: ISODate | null;
  reviewed_at: ISODate | null;
  reviewed_by: string | null;
  download_count: number;
  view_count: number;
  publisher: string | null;
  published_at: ISODate | null;
  version: number;
  last_updated_note: string | null;
  created_at: ISODate;
  updated_at: ISODate;
}

/** A keyword attached to a dataset. */
export interface DatasetTag {
  dataset_id: string;
  tag: string;
  created_at: ISODate;
}

/** A dataset a member has saved for later. */
export interface DatasetBookmark {
  profile_id: string;
  dataset_id: string;
  created_at: ISODate;
}

/** A member's 1–5 star rating of a dataset. */
export interface DatasetRating {
  dataset_id: string;
  profile_id: string;
  rating: number;
  created_at: ISODate;
  updated_at: ISODate;
}

/** A written review of a dataset. */
export interface DatasetReview {
  id: string;
  dataset_id: string;
  profile_id: string;
  body: string;
  status: "published" | "hidden";
  created_at: ISODate;
  updated_at: ISODate;
}

/** One release of a dataset. */
export interface DatasetVersion {
  id: string;
  dataset_id: string;
  version: number;
  file_path: string | null;
  file_size: number | null;
  row_count: number | null;
  change_note: string | null;
  published_at: ISODate | null;
  created_by: string | null;
  created_at: ISODate;
}

/** Column-level facts computed from a real preview of a dataset file. */
export interface DatasetColumnStats {
  name: string;
  type: "number" | "integer" | "boolean" | "date" | "text";
  missing: number;
  distinct: number;
  min: number | null;
  max: number | null;
  mean: number | null;
}

/** The result of a dataset preview request. */
export interface DatasetPreview {
  datasetId: string;
  title: string;
  fileFormat: string | null;
  fileSize: number | null;
  totalRows: number | null;
  sampledRows: number;
  columns: DatasetColumnStats[];
  rows: (string | number | null)[][];
  truncated: boolean;
}

/** A published SYNTRIX reputation rule. */
export interface ReputationRule {
  key: string;
  label: string;
  description: string;
  points: number;
}

/** One entry from a member's reputation ledger. */
export interface ReputationEntry {
  rule_key: string;
  rule_label: string;
  rule_description: string;
  rule_points: number;
  reason: string;
  source_type: string | null;
  source_id: string | null;
  created_at: ISODate;
}

export interface Competition {
  id: string;
  title: string;
  slug: string;
  theme: string | null;
  problem_statement: string;
  background: string | null;
  objectives: string | null;
  rules: string | null;
  dataset_id: string | null;
  evaluation_metric: string;
  submission_format: string;
  ground_truth_path: string | null;
  starts_at: ISODate | null;
  deadline: ISODate | null;
  prize_description: string | null;
  prize_amount_ngn: number | null;
  participation_type: "individual" | "team" | "both";
  max_team_size: number;
  organiser_id: string;
  organisation_id: string | null;
  status: "draft" | "upcoming" | "open" | "closed" | "judging" | "completed";
  participant_count: number;
  submission_count: number;
  created_at: ISODate;
  updated_at: ISODate;
}

export interface Team {
  id: string;
  competition_id: string;
  name: string;
  slug: string;
  leader_id: string;
  created_at: ISODate;
}

export interface CompetitionParticipant {
  id: string;
  competition_id: string;
  profile_id: string | null;
  team_id: string | null;
  registered_at: ISODate;
}

export interface Submission {
  id: string;
  competition_id: string;
  profile_id: string;
  team_id: string | null;
  file_path: string;
  file_name: string;
  file_size: number;
  score: number | null;
  status: "queued" | "scored" | "failed" | "pending_review";
  error_message: string | null;
  scored_at: ISODate | null;
  created_at: ISODate;
}

export interface LeaderboardEntry {
  rank: number;
  competition_id: string;
  profile_id: string | null;
  team_id: string | null;
  display_name: string;
  score: number;
  submissions: number;
  last_submission_at: ISODate;
}

/**
 * A member's competition record, derived from the public
 * `profile_competition_results` RPC. Mirrors the column list of that
 * function exactly — keep the two in sync.
 */
export interface ProfileCompetitionResult {
  competition_id: string;
  competition_slug: string;
  competition_title: string;
  competition_status: string;
  evaluation_metric: string;
  evaluation_direction: string;
  best_score: number | null;
  rank: number | null;
  total_ranked: number | null;
  submission_count: number | null;
  last_submission_at: ISODate | null;
}

export interface Project {
  id: string;
  title: string;
  slug: string;
  summary: string;
  description: string | null;
  repo_url: string | null;
  demo_url: string | null;
  thumbnail_url: string | null;
  tags: string[];
  visibility: "public" | "private";
  owner_id: string;
  status: "draft" | "published" | "moderated";
  created_at: ISODate;
  updated_at: ISODate;
}

export interface Post {
  id: string;
  author_id: string;
  category: string;
  title: string;
  body: string;
  tags: string[];
  vote_count: number;
  comment_count: number;
  status: "published" | "moderated" | "removed";
  created_at: ISODate;
  updated_at: ISODate;
}

export interface Comment {
  id: string;
  post_id: string;
  author_id: string;
  body: string;
  status: "published" | "removed";
  created_at: ISODate;
}

export type CourseLevel = "beginner" | "intermediate" | "advanced";
export type CourseVisibility = "public" | "unlisted" | "private";
export type LessonType =
  | "text"
  | "video"
  | "embed"
  | "pdf"
  | "dataset"
  | "exercise"
  | "quiz"
  | "external";

export interface Course {
  id: string;
  title: string;
  slug: string;
  description: string;
  category: string;
  level: CourseLevel;
  duration_hours: number;
  is_published: boolean;
  created_at: ISODate;
  instructor_id: string | null;
  thumbnail_url: string | null;
  learning_objectives: string[];
  tags: string[];
  visibility: CourseVisibility;
  estimated_minutes: number;
  enrollment_count: number;
  average_rating: number;
  rating_count: number;
  /** Maintained by database triggers from real lesson rows. */
  lesson_count: number;
  updated_at: ISODate;
}

/** A course row joined with the public profile of its instructor. */
export interface CourseWithInstructor extends Course {
  instructor:
    | Pick<Profile, "id" | "full_name" | "username" | "professional_title" | "avatar_url">
    | null;
}

export interface Module {
  id: string;
  course_id: string;
  title: string;
  summary: string | null;
  position: number;
}

export interface Lesson {
  id: string;
  module_id: string;
  title: string;
  content_md: string;
  duration_minutes: number;
  position: number;
  lesson_type: LessonType;
  description: string | null;
  video_url: string | null;
  external_url: string | null;
  file_path: string | null;
  file_name: string | null;
  file_size_bytes: number | null;
  is_free_preview: boolean;
  updated_at: ISODate;
}

export interface Certificate {
  id: string;
  code: string;
  profile_id: string;
  course_id: string | null;
  competition_id: string | null;
  title: string;
  issued_at: ISODate;
  status: "active" | "revoked";
  revoked_at: ISODate | null;
}

export interface Enrollment {
  id: string;
  profile_id: string;
  course_id: string;
  enrolled_at: ISODate;
  progress_pct: number;
  completed_at: ISODate | null;
  status: "active" | "completed" | "withdrawn";
  last_accessed_at: ISODate | null;
  last_lesson_id: string | null;
  updated_at: ISODate;
}

export interface LessonProgress {
  id: string;
  profile_id: string;
  lesson_id: string;
  completed_at: ISODate | null;
  last_accessed_at: ISODate;
}

export interface CourseReview {
  id: string;
  course_id: string;
  profile_id: string;
  rating: number;
  title: string | null;
  body: string | null;
  is_published: boolean;
  is_hidden: boolean;
  created_at: ISODate;
  updated_at: ISODate;
  author?: Pick<Profile, "id" | "full_name" | "username" | "avatar_url"> | null;
}

export type QuestionType = "single_choice" | "multiple_choice" | "true_false" | "short_answer";

/** A question as authored by an instructor (includes the answer key). */
export interface QuizQuestionBank extends QuizQuestion {
  id: string;
  correct_index: number;
  correct_indices: number[];
  expected_answer: string | null;
  explanation: string | null;
  question_type: QuestionType;
}

export interface CodingExercise {
  id: string;
  course_id: string | null;
  lesson_id: string | null;
  title: string;
  instructions: string;
  starter_code: string;
  /** Reference solution — readable only server-side, never by learners. */
  solution_code: string | null;
  test_cases: { name: string; code: string }[] | null;
  difficulty: CourseLevel;
  points: number;
  position: number;
  is_published: boolean;
  created_at: ISODate;
  updated_at: ISODate;
}

export interface CodingSubmission {
  id: string;
  exercise_id: string;
  profile_id: string;
  code: string;
  passed: boolean;
  passed_tests: number;
  total_tests: number;
  test_results: { name: string; passed: boolean; message?: string }[] | null;
  duration_ms: number | null;
  created_at: ISODate;
}

/** A graded final assessment attached to a course. */
export interface Quiz {
  id: string;
  course_id: string;
  title: string;
  instructions: string | null;
  pass_pct: number;
  max_attempts: number;
  time_limit_minutes: number | null;
  is_published: boolean;
}

/**
 * A question as delivered to the learner. The correct answer is deliberately
 * absent — grading happens inside the database.
 */
export interface QuizQuestion {
  quiz_id: string;
  question_id: string;
  prompt: string;
  options: string[];
  points: number;
  question_position: number;
  question_type: QuestionType;
}

/** One graded attempt at a course assessment. */
export interface QuizAttempt {
  id: string;
  quiz_id: string;
  course_id: string;
  profile_id: string;
  score: number;
  total_points: number;
  percentage: number;
  passed: boolean;
  answers: QuizSubmission[];
  submitted_at: ISODate;
}

/** The learner's answer for a single question. Only one field is used per type. */
export interface QuizSubmission {
  question_id: string;
  answer_index?: number;
  answer_indices?: number[];
  answer_text?: string;
}

/** Per-question feedback returned after grading. */
export interface QuizResult {
  question_id: string;
  prompt: string;
  question_type: QuestionType;
  correct_index: number;
  correct_option: string | null;
  correct_options: string[] | null;
  your_index: number | null;
  your_option: string | null;
  your_options: string[] | null;
  correct: boolean;
  points: number;
  points_awarded: number;
  explanation: string | null;
}

/** The outcome of a graded attempt, as returned by `submit_course_quiz`. */
export interface QuizSubmissionResult {
  attempt_id: string;
  score: number;
  total_points: number;
  percentage: number;
  passed: boolean;
  pass_pct: number;
  attempts_used: number;
  attempts_remaining: number;
  certificate_code: string | null;
  results: QuizResult[];
}

export interface Notification {
  id: string;
  profile_id: string;
  title: string;
  body: string;
  link: string | null;
  is_read: boolean;
  created_at: ISODate;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  created_by: string;
  published_at: ISODate | null;
  created_at: ISODate;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: ISODate;
}

// ─── AI Lab (Phase 4) ───────────────────────────────────────────────────────

export interface AiWorkspace {
  id: string;
  profile_id: string;
  name: string;
  default_model: string | null;
  created_at: ISODate;
  updated_at: ISODate;
}

export interface AiDatasetColumn {
  name: string;
  kind: "number" | "integer" | "boolean" | "date" | "text";
  missing: number;
  missingShare: number;
  unique: number;
  numeric?: {
    min: number;
    max: number;
    mean: number;
    median: number;
    stdDev: number;
    q1: number;
    q3: number;
    sum: number;
  };
  categories?: { value: string; count: number; share: number }[];
}

export interface AiDataset {
  id: string;
  workspace_id: string;
  profile_id: string;
  name: string;
  description: string | null;
  source: "upload" | "repository";
  repository_dataset_id: string | null;
  storage_path: string | null;
  file_name: string | null;
  file_size: number | null;
  row_count: number;
  column_count: number;
  columns: AiDatasetColumn[];
  preview: Record<string, unknown>[];
  checksum: string | null;
  created_at: ISODate;
  updated_at: ISODate;
}

export type AiLabTool =
  | "assistant"
  | "analyst"
  | "python"
  | "sql"
  | "research"
  | "visualisation"
  | "statistics"
  | "report";

export interface AiConversation {
  id: string;
  workspace_id: string;
  profile_id: string;
  tool: AiLabTool;
  title: string;
  dataset_id: string | null;
  model: string | null;
  is_archived: boolean;
  created_at: ISODate;
  updated_at: ISODate;
}

export interface AiMessage {
  id: string;
  conversation_id: string;
  role: "user" | "assistant" | "system";
  content: string;
  model: string | null;
  prompt_tokens: number;
  completion_tokens: number;
  metadata: Record<string, unknown>;
  created_at: ISODate;
}

export interface AiAnalysis {
  id: string;
  workspace_id: string;
  profile_id: string;
  dataset_id: string;
  conversation_id: string | null;
  tool: "analyst" | "statistics" | "visualisation";
  question: string | null;
  plan: Record<string, unknown>;
  results: Record<string, unknown>;
  summary: string | null;
  status: "completed" | "failed";
  model: string | null;
  duration_ms: number | null;
  created_at: ISODate;
}

export interface AiChartSpec {
  chartType: "bar" | "line" | "pie" | "scatter" | "histogram" | "box" | "heatmap" | "area" | "frequency";
  title: string;
  subtitle: string | null;
  xLabel: string | null;
  yLabel: string | null;
  series: { name: string; points: { label: string; x: number | null; y: number; group?: string }[] }[];
  meta: Record<string, unknown>;
}

export interface AiChart {
  id: string;
  workspace_id: string;
  profile_id: string;
  dataset_id: string;
  analysis_id: string | null;
  title: string;
  chart_type: AiChartSpec["chartType"];
  spec: Record<string, unknown>;
  data: Record<string, unknown>;
  options: Record<string, unknown>;
  created_at: ISODate;
}

export interface AiReportSection {
  heading: string;
  body: string;
}

export interface AiReport {
  id: string;
  workspace_id: string;
  profile_id: string;
  dataset_id: string | null;
  analysis_id: string | null;
  title: string;
  status: "draft" | "final";
  sections: AiReportSection[];
  summary: string | null;
  model: string | null;
  version: number;
  is_public: boolean;
  share_token: string | null;
  created_at: ISODate;
  updated_at: ISODate;
}

export interface AiReportVersion {
  id: string;
  report_id: string;
  version: number;
  title: string;
  sections: AiReportSection[];
  summary: string | null;
  model: string | null;
  created_by: string | null;
  created_at: ISODate;
}

export interface AiSavedCode {
  id: string;
  workspace_id: string;
  profile_id: string;
  language: "python" | "sql";
  title: string;
  code: string;
  notes: string | null;
  dataset_id: string | null;
  created_at: ISODate;
  updated_at: ISODate;
}

export interface AiExecution {
  id: string;
  workspace_id: string;
  profile_id: string;
  language: "python" | "sql";
  code: string;
  dataset_id: string | null;
  status: "succeeded" | "failed" | "timeout" | "unavailable" | "error";
  stdout: string | null;
  stderr: string | null;
  result: Record<string, unknown>;
  duration_ms: number | null;
  exit_code: number | null;
  created_at: ISODate;
}

export interface ResearchProject {
  id: string;
  workspace_id: string;
  profile_id: string;
  title: string;
  description: string | null;
  research_question: string | null;
  objectives: string[];
  status: "planning" | "active" | "completed" | "archived";
  created_at: ISODate;
  updated_at: ISODate;
}

export interface ResearchNote {
  id: string;
  project_id: string;
  profile_id: string;
  title: string;
  body: string;
  kind: "note" | "question" | "method" | "literature" | "output" | "source";
  source_url: string | null;
  created_at: ISODate;
  updated_at: ISODate;
}

export interface AiUsageLog {
  id: string;
  profile_id: string;
  tool: string;
  model: string;
  status: "ok" | "error" | "rate_limited";
  prompt_tokens: number;
  completion_tokens: number;
  latency_ms: number | null;
  cost_usd: number | null;
  conversation_id: string | null;
  created_at: ISODate;
}
