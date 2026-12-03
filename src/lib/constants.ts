/**
 * Platform-wide reference data for SYNTRIX.
 *
 * The Nigerian state list covers the 36 states plus the Federal Capital
 * Territory as required. Everything in this file is static reference data,
 * never fabricated platform statistics.
 */

export const APP_NAME = "SYNTRIX";
export const APP_TAGLINE = "Where Data Meets Discovery.";

/** 36 Nigerian states + Federal Capital Territory, alphabetically ordered. */
export const NIGERIAN_STATES = [
  "Abia",
  "Adamawa",
  "Akwa Ibom",
  "Anambra",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Cross River",
  "Delta",
  "Ebonyi",
  "Edo",
  "Ekiti",
  "Enugu",
  "Gombe",
  "Imo",
  "Jigawa",
  "Kaduna",
  "Kano",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Lagos",
  "Nasarawa",
  "Niger",
  "Ogun",
  "Ondo",
  "Osun",
  "Oyo",
  "Plateau",
  "Rivers",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
  "Federal Capital Territory",
] as const;

/** Countries available at registration. Nigeria is the default market. */
export const COUNTRIES = [
  "Nigeria",
  "Ghana",
  "Kenya",
  "South Africa",
  "Egypt",
  "Rwanda",
  "Uganda",
  "Tanzania",
  "Senegal",
  "Ivory Coast",
  "Cameroon",
  "Ethiopia",
  "Zambia",
  "Zimbabwe",
  "Botswana",
  "Namibia",
  "Morocco",
  "Tunisia",
  "United Kingdom",
  "United States",
  "Canada",
  "Germany",
  "India",
  "China",
  "Other",
] as const;

export const NIGERIA = "Nigeria";
export const DEFAULT_CURRENCY = "NGN";
export const DEFAULT_TIMEZONE = "Africa/Lagos";
export const DEFAULT_DATE_FORMAT = "DD/MM/YYYY";
export const DEFAULT_PHONE_COUNTRY_CODE = "+234";

/** Dataset repository taxonomy (categories A–H from the SYNTRIX brief). */
export const DATASET_CATEGORIES: {
  key: string;
  label: string;
  letter: string;
  subcategories: string[];
}[] = [
  {
    key: "population_demographics",
    label: "Population and Demographics",
    letter: "A",
    subcategories: [
      "Nigerian population",
      "State population",
      "Age distribution",
      "Urban and rural populations",
      "Migration",
    ],
  },
  {
    key: "education",
    label: "Education",
    letter: "B",
    subcategories: [
      "WAEC and NECO performance",
      "JAMB/UTME statistics",
      "School enrolment",
      "University admissions",
      "Literacy rates",
      "Educational infrastructure",
    ],
  },
  {
    key: "agriculture",
    label: "Agriculture",
    letter: "C",
    subcategories: [
      "Crop production",
      "Livestock production",
      "Fish farming",
      "Agricultural prices",
      "Food supply",
      "Agricultural productivity",
    ],
  },
  {
    key: "economy_finance",
    label: "Economy and Finance",
    letter: "D",
    subcategories: [
      "Inflation",
      "Exchange rates",
      "GDP",
      "Unemployment",
      "Household income",
      "Business performance",
      "Banking and financial inclusion",
    ],
  },
  {
    key: "healthcare",
    label: "Healthcare",
    letter: "E",
    subcategories: [
      "Healthcare infrastructure",
      "Disease statistics",
      "Maternal health",
      "Public health indicators",
      "Health service accessibility",
    ],
  },
  {
    key: "transportation",
    label: "Transportation",
    letter: "F",
    subcategories: [
      "Road infrastructure",
      "Traffic patterns",
      "Public transportation",
      "Road safety",
    ],
  },
  {
    key: "technology",
    label: "Technology",
    letter: "G",
    subcategories: [
      "Internet access",
      "Mobile penetration",
      "Digital adoption",
      "Startup ecosystem",
    ],
  },
  {
    key: "environment",
    label: "Environment",
    letter: "H",
    subcategories: [
      "Rainfall",
      "Temperature",
      "Flooding",
      "Climate patterns",
      "Environmental pollution",
    ],
  },
];

export function datasetCategoryLabel(key: string): string {
  return DATASET_CATEGORIES.find((c) => c.key === key)?.label ?? key;
}

/** Trusted data publishers used for source attribution on catalogue entries. */
export const TRUSTED_SOURCES = [
  "National Bureau of Statistics (NBS)",
  "Central Bank of Nigeria (CBN)",
  "National Population Commission (NPC)",
  "Nigerian Meteorological Agency (NiMet)",
  "Federal Ministry of Agriculture and Food Security",
  "Tertiary Education Trust Fund (TETFund)",
  "Universal Basic Education Commission (UBEC)",
  "Nigerian Communications Commission (NCC)",
  "Nigerian Electricity Regulatory Commission (NERC)",
  "Federal Road Safety Corps (FRSC)",
  "Nigerian Upstream Petroleum Regulatory Commission (NUPRC)",
  "National Emergency Management Agency (NEMA)",
  "World Bank",
  "UNICEF",
  "World Health Organization (WHO)",
  "Demographic and Health Surveys (DHS) Program",
  "Food and Agriculture Organization (FAO)",
  "Other verified source",
] as const;

export const FILE_FORMATS = ["CSV", "JSON", "XLSX", "XLS", "GeoJSON", "Parquet", "PDF", "SQL"] as const;

export const LICENCE_OPTIONS = [
  "Open Data Commons Open Database License (ODbL)",
  "Creative Commons Attribution 4.0 (CC BY 4.0)",
  "Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0)",
  "Public Domain / CC0",
  "Publisher's terms of use",
  "Nigerian government open data terms",
  "Custom licence (documented)",
] as const;

/** Evaluation metrics supported by the automated scoring engine. */
export const EVALUATION_METRICS = [
  { key: "rmse", label: "RMSE (Root Mean Squared Error)", direction: "minimize" as const },
  { key: "mae", label: "MAE (Mean Absolute Error)", direction: "minimize" as const },
  { key: "mse", label: "MSE (Mean Squared Error)", direction: "minimize" as const },
  { key: "mape", label: "MAPE (Mean Absolute Percentage Error)", direction: "minimize" as const },
  { key: "r2", label: "R² (Coefficient of Determination)", direction: "maximize" as const },
  { key: "accuracy", label: "Accuracy", direction: "maximize" as const },
  { key: "f1", label: "F1 Score", direction: "maximize" as const },
  { key: "auc", label: "AUC-ROC", direction: "maximize" as const },
] as const;

export type EvaluationMetricKey = (typeof EVALUATION_METRICS)[number]["key"];

export function metricLabel(key: string): string {
  return EVALUATION_METRICS.find((m) => m.key === key)?.label ?? key;
}

export function metricDirection(key: string): "minimize" | "maximize" {
  return (
    EVALUATION_METRICS.find((m) => m.key === key)?.direction ?? "minimize"
  );
}

export const ORGANISATION_CATEGORIES = [
  { key: "university", label: "University" },
  { key: "polytechnic", label: "Polytechnic" },
  { key: "college_of_education", label: "College of Education" },
  { key: "research_institute", label: "Research Institute" },
  { key: "technology_company", label: "Technology Company" },
  { key: "startup", label: "Startup" },
  { key: "government_agency", label: "Government Agency" },
  { key: "ngo", label: "NGO" },
  { key: "private_business", label: "Private Business" },
] as const;

export function organisationCategoryLabel(key: string): string {
  return ORGANISATION_CATEGORIES.find((c) => c.key === key)?.label ?? key;
}

/** Suggested competition themes for Nigerian problem statements. */
export const COMPETITION_THEMES = [
  "Predicting food prices across Nigerian states",
  "Agricultural yield prediction",
  "School performance analysis",
  "Nigerian inflation forecasting",
  "Road accident prediction",
  "Electricity demand forecasting",
  "Nigerian business survival prediction",
  "Flood risk prediction",
  "Public health analytics",
  "Financial inclusion prediction",
  "Housing affordability analysis",
  "Unemployment trend analysis",
] as const;

export const PARTICIPATION_TYPES = [
  { key: "individual", label: "Individual only" },
  { key: "team", label: "Team only" },
  { key: "both", label: "Individual and team" },
] as const;

export const LEARNING_LEVELS = [
  { key: "beginner", label: "Beginner" },
  { key: "intermediate", label: "Intermediate" },
  { key: "advanced", label: "Advanced" },
] as const;

/** Lesson delivery formats supported by the LMS. */
export const LESSON_TYPES = [
  { key: "text", label: "Text lesson", hint: "Markdown article written in the editor" },
  { key: "video", label: "Video lesson", hint: "YouTube, Vimeo or an MP4 file link" },
  { key: "embed", label: "Embedded resource", hint: "External embed URL (slides, notebooks, demos)" },
  { key: "pdf", label: "PDF document", hint: "Upload a PDF to course storage" },
  { key: "dataset", label: "Dataset", hint: "Upload a dataset to course storage" },
  { key: "exercise", label: "Coding exercise", hint: "Python practice run in the sandbox" },
  { key: "quiz", label: "Interactive quiz", hint: "Inline knowledge check" },
  { key: "external", label: "External resource", hint: "Link learners to an outside course or article" },
] as const;

export const COURSE_VISIBILITIES = [
  { key: "public", label: "Public", hint: "Listed in the catalogue and open for enrolment" },
  { key: "unlisted", label: "Unlisted", hint: "Reachable by direct link, not listed" },
  { key: "private", label: "Private", hint: "Instructor and administrators only" },
] as const;

export const QUESTION_TYPES = [
  { key: "single_choice", label: "Multiple choice (one answer)" },
  { key: "multiple_choice", label: "Multiple select (many answers)" },
  { key: "true_false", label: "True or false" },
  { key: "short_answer", label: "Short answer (exact text match)" },
] as const;

/** Uploads allowed under `course-materials/<course-id>/`. */
export const MAX_COURSE_MATERIAL_BYTES = 100 * 1024 * 1024;
export const ALLOWED_COURSE_MATERIAL_EXTENSIONS = [
  "pdf",
  "csv",
  "json",
  "zip",
  "mp4",
  "webm",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "xlsx",
  "docx",
  "txt",
];

export const LEARNING_CATEGORIES = [
  "Programming",
  "Databases",
  "Data Analysis",
  "Statistics",
  "Business Intelligence",
  "Machine Learning",
  "Artificial Intelligence",
  "Data Visualisation",
  "Research Methods",
  "Statistical Software",
] as const;

export const COMMUNITY_CATEGORIES = [
  { key: "question", label: "Technical Question" },
  { key: "discussion", label: "Discussion" },
  { key: "showcase", label: "Project Showcase" },
  { key: "research", label: "Research" },
  { key: "collaboration", label: "Find Collaborators" },
  { key: "resource", label: "Learning Resource" },
] as const;

export function communityCategoryLabel(key: string): string {
  return COMMUNITY_CATEGORIES.find((c) => c.key === key)?.label ?? key;
}

export const SKILL_SUGGESTIONS = [
  "Python", "R", "SQL", "Excel", "Power BI", "Tableau", "SPSS", "Stata",
  "Machine Learning", "Deep Learning", "Natural Language Processing",
  "Computer Vision", "Data Engineering", "Statistics", "Econometrics",
  "Geospatial Analysis", "Survey Design", "Research Methodology",
  "Data Cleaning", "Data Visualisation", "Forecasting", "A/B Testing",
] as const;

export const INTEREST_SUGGESTIONS = [
  "Agriculture", "Health", "Education", "Finance", "Economics",
  "Climate and Environment", "Transportation", "Energy", "Public Policy",
  "Telecommunications", "Urban Planning", "Demographics", "Startups",
  "Artificial Intelligence", "Open Data", "Academic Research",
] as const;

/** Roles with distinct platform permissions. */
export const USER_ROLES = [
  { key: "user", label: "Member" },
  { key: "instructor", label: "Instructor" },
  { key: "competition_organiser", label: "Competition Organiser" },
  { key: "dataset_moderator", label: "Dataset Moderator" },
  { key: "community_moderator", label: "Community Moderator" },
  { key: "admin", label: "Administrator" },
  { key: "super_admin", label: "Super Administrator" },
] as const;

export type UserRole = (typeof USER_ROLES)[number]["key"];

export const ADMIN_ROLES: UserRole[] = ["admin", "super_admin"];
export const MODERATOR_ROLES: UserRole[] = [
  "admin",
  "super_admin",
  "dataset_moderator",
  "community_moderator",
  "competition_organiser",
];

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB dataset cap (bandwidth conscious)
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
export const ALLOWED_DATASET_EXTENSIONS = ["csv", "json", "xlsx", "xls", "geojson", "parquet", "zip"];
export const ALLOWED_SUBMISSION_EXTENSIONS = ["csv"];

/** Free-tier AI assistant quota (requests per user per day). */
export const AI_DAILY_REQUEST_LIMIT = Number(
  process.env.OPENROUTER_DAILY_REQUEST_LIMIT ?? 20
);

// ─── AI Lab (Phase 4) ───────────────────────────────────────────────────────

/** Tools exposed by the AI Lab workspace. */
export const AI_LAB_TOOLS = [
  { key: "analyst", label: "Data Analyst", description: "Ask questions about a dataset and get real computed results." },
  { key: "python", label: "Python Assistant", description: "Generate, explain, debug and run Python for data science." },
  { key: "sql", label: "SQL Assistant", description: "Write, explain and run SQL against your dataset." },
  { key: "statistics", label: "Statistical Analysis", description: "Tests, intervals and diagnostics computed from your data." },
  { key: "visualisation", label: "Visualisation Studio", description: "Charts built from real dataset values." },
  { key: "research", label: "Research Assistant", description: "Projects, questions, methodology and literature notes." },
  { key: "report", label: "Report Generator", description: "Analytical reports grounded in saved analyses." },
] as const;

export type AiLabTool = (typeof AI_LAB_TOOLS)[number]["key"] | "assistant";

export const AI_LAB_TOOL_META: Record<string, { label: string; description: string }> = Object.fromEntries(
  AI_LAB_TOOLS.map((tool) => [tool.key, { label: tool.label, description: tool.description }])
);

/** Chat-style tools (everything except the deterministic statistics engine). */
export const AI_LAB_CHAT_TOOLS = AI_LAB_TOOLS.map((tool) => tool.key);

/** Upload ceiling for AI Lab working datasets (Supabase bucket enforces the same). */
export const AI_DATASET_MAX_BYTES = 25 * 1024 * 1024;

/** Rows kept in memory for profiling and analysis; the file itself is stored whole. */
export const AI_DATASET_MAX_ROWS = 50_000;

/** Rows used for chart series so responses stay small. */
export const AI_CHART_MAX_POINTS = 500;

export const AI_DATASET_EXTENSIONS = ["csv", "tsv", "txt", "xlsx", "xls"] as const;

/** Requests per user per day across every AI Lab tool. */
export const AI_LAB_DAILY_REQUEST_LIMIT = Number(
  process.env.OPENROUTER_DAILY_REQUEST_LIMIT ?? 60
);

/** Uploaded rows passed to the SQL/Python sandbox (kept small on purpose). */
export const AI_SANDBOX_MAX_ROWS = 20_000;
