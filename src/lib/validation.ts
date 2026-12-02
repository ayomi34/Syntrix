import { z } from "zod";
import {
  ALLOWED_DATASET_EXTENSIONS,
  ALLOWED_SUBMISSION_EXTENSIONS,
  DATASET_CATEGORIES,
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
