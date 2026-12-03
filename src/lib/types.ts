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
  role: "user" | "competition_organiser" | "dataset_moderator" | "community_moderator" | "admin" | "super_admin";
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
  download_count: number;
  view_count: number;
  created_at: ISODate;
  updated_at: ISODate;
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

export interface Course {
  id: string;
  title: string;
  slug: string;
  description: string;
  category: string;
  level: "beginner" | "intermediate" | "advanced";
  duration_hours: number;
  is_published: boolean;
  created_at: ISODate;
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
}

export interface Certificate {
  id: string;
  code: string;
  profile_id: string;
  course_id: string | null;
  competition_id: string | null;
  title: string;
  issued_at: ISODate;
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

/** The learner's answer for a single question. */
export interface QuizSubmission {
  question_id: string;
  answer_index: number;
}

/** Per-question feedback returned after grading. */
export interface QuizResult {
  question_id: string;
  prompt: string;
  correct_index: number;
  correct_option: string;
  your_index: number | null;
  your_option: string | null;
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
