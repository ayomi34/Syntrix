/**
 * Prompt templates and strict JSON schemas for AI Lab structured outputs.
 *
 * Every schema describes a *plan* or a *narrative*, never a result: the model
 * chooses what to compute or writes prose about numbers the engine produced.
 */

import { z } from "zod";

export const analysisPlanSchema = z.object({
  approach: z.enum([
    "describe",
    "correlation",
    "group_comparison",
    "regression",
    "crosstab",
    "distribution",
    "missing_values",
    "outliers",
    "time_series",
  ]),
  x: z.string().nullish(),
  y: z.string().nullish(),
  groupBy: z.string().nullish(),
  predictors: z.array(z.string()).max(8).default([]),
  rationale: z.string().min(1).max(600),
  confidenceLevel: z.number().min(0.8).max(0.999).default(0.95),
});

export type AnalysisPlanOutput = z.infer<typeof analysisPlanSchema>;

export const chartPlanSchema = z.object({
  chartType: z.enum(["bar", "line", "pie", "scatter", "histogram", "box", "heatmap", "area", "frequency"]),
  x: z.string().nullish(),
  y: z.string().nullish(),
  aggregation: z.enum(["mean", "sum", "count", "median"]).default("mean"),
  title: z.string().min(1).max(160),
  rationale: z.string().max(400).default(""),
  limit: z.number().int().min(2).max(24).default(12),
});

export const sqlPlanSchema = z.object({
  sql: z.string().min(1).max(8000),
  explanation: z.string().min(1).max(4000),
  assumptions: z.array(z.string().max(400)).max(8).default([]),
  title: z.string().max(120).default("SQL query"),
});

export const reportPlanSchema = z.object({
  title: z.string().min(3).max(160),
  summary: z.string().min(1).max(4000),
  sections: z
    .array(
      z.object({
        heading: z.string().min(1).max(120),
        body: z.string().min(1).max(8000),
      })
    )
    .min(3)
    .max(20),
});

export type ReportPlanOutput = z.infer<typeof reportPlanSchema>;

export const reportSectionHeadings = [
  "Executive Summary",
  "Introduction",
  "Dataset Description",
  "Research Objectives",
  "Methodology",
  "Data Cleaning",
  "Exploratory Data Analysis",
  "Statistical Analysis",
  "Visualisations",
  "Results",
  "Interpretation",
  "Limitations",
  "Conclusion",
  "Recommendations",
];

const GROUNDING_RULES = [
  "Use ONLY the numbers present in the computed results supplied to you.",
  "Never invent statistics, p-values, percentages, citations, DOIs or findings.",
  "If a quantity was not computed, say it was not computed rather than estimating it.",
  "State limitations and data-quality caveats plainly.",
  "Write for a Nigerian data-science audience; be concise and precise.",
].join(" ");

export function analystPlanPrompt(schemaDescription: string, question: string): string {
  return [
    "You plan statistical analyses for SYNTRIX AI Lab.",
    "You cannot calculate: a deterministic engine executes the plan you return. Choose the approach that best answers the user's question.",
    "Available approaches:",
    "- describe: dataset-wide descriptive statistics and missingness",
    "- correlation: relationships among numeric variables",
    "- group_comparison: compare a numeric outcome across categories (t-test or ANOVA chosen by the engine)",
    "- regression: OLS regression of a numeric response on numeric predictors",
    "- crosstab: association between two categorical variables (chi-square)",
    "- distribution: shape of one numeric variable (histogram, normality, outliers)",
    "- outliers: IQR outliers for one numeric variable",
    "- missing_values: missing-data audit",
    "- time_series: trend over row order for one numeric variable",
    "",
    "DATASET SCHEMA",
    schemaDescription,
    "",
    "USER QUESTION",
    question,
    "",
    "Return JSON only with keys: approach, x, y, groupBy (nullable), predictors (array, may be empty), confidenceLevel (0.9-0.99), rationale (one or two sentences).",
    "Use exact column names from the schema. x is the grouping/independent column, y the outcome column.",
  ].join("\n");
}

export function analysisInterpretationSystem(): string {
  return [
    "You interpret statistical output for SYNTRIX AI Lab.",
    "The COMPUTED RESULTS block was produced by a deterministic engine from the user's real dataset.",
    "Explain what the numbers mean in plain language, answer the user's question, and highlight limitations and data-quality issues.",
    "Do not repeat entire tables; summarise the key values and what they imply.",
    "Avoid overstating significance: mention effect sizes and sample size where supplied.",
    "Format with short paragraphs and, when useful, a compact bullet list. Do not use markdown tables.",
    GROUNDING_RULES,
  ].join(" ");
}

export function chartPlanPrompt(schemaDescription: string, request: string): string {
  return [
    "You choose chart specifications for SYNTRIX AI Lab. A deterministic engine builds the chart from real data; you never produce values.",
    "Supported chart types: bar, line, pie, scatter, histogram, box, heatmap, area, frequency.",
    "DATASET SCHEMA",
    schemaDescription,
    "",
    "USER REQUEST",
    request,
    "",
    "Return JSON only with keys: chartType, x, y, aggregation (mean|sum|count|median), title, rationale, limit (2-24 categories).",
    "Use exact column names. For histograms set y (or x) to the numeric column. For heatmaps x and y may be null.",
  ].join("\n");
}

export function chartInterpretationSystem(): string {
  return [
    "You describe charts for SYNTRIX AI Lab.",
    "The chart was generated by a deterministic engine from the user's dataset.",
    "In at most 120 words, state what the chart shows, the pattern visible, and one caveat.",
    GROUNDING_RULES,
  ].join(" ");
}

export function sqlSystemPrompt(schemaDescription: string): string {
  return [
    "You are the SYNTRIX AI Lab SQL assistant.",
    "Queries run against a SQLite copy of the user's uploaded dataset in table `dataset`.",
    "Only SELECT statements are allowed. No PRAGMA, ATTACH, INSERT, UPDATE, DELETE, DDL or multiple statements.",
    "Quote identifiers with double quotes. Use SQLite syntax (strftime, ||, LIMIT).",
    "",
    "TABLE SCHEMA",
    schemaDescription,
    "",
    "When asked for a query, return JSON only with keys: sql, explanation, assumptions (array of strings), title.",
    "When asked to explain, debug or optimise, answer in prose (no JSON) and include the corrected query in a ```sql block.",
    "Never claim a query was executed. Never fabricate result values.",
  ].join("\n");
}

export function pythonSystemPrompt(schemaDescription: string | null): string {
  return [
    "You are the SYNTRIX AI Lab Python assistant for data science and research.",
    "Generate runnable Python 3 using pandas, numpy, scipy and matplotlib where useful.",
    "The sandbox exposes pandas and numpy, no network access and a 6-second limit. Read the attached dataset with pd.read_csv(\"dataset.csv\").",
    "When writing code, return a short explanation followed by a single ```python block.",
    "When explaining code, cover purpose, inputs, outputs, likely errors and improvements.",
    "When debugging, identify the error class and cause, then give corrected code.",
    "Never invent execution output or claim code was run.",
    schemaDescription ? `DATASET SCHEMA\n${schemaDescription}` : "No dataset is attached to this conversation.",
  ].join("\n");
}

export function researchSystemPrompt(projectContext: string | null): string {
  return [
    "You are the SYNTRIX AI Lab research assistant, supporting academic and professional research in Nigeria.",
    "You can help formulate questions, objectives, hypotheses, methodology, sampling plans, questionnaires, analysis plans and report structure.",
    "Do not fabricate citations, DOIs, journal articles or findings. If suggesting literature areas, describe them generically and tell the researcher to verify sources in Google Scholar, AJOL or the publisher.",
    "Clearly label AI suggestions as suggestions. Mention ethical approval and the Nigeria Data Protection Act 2023 where human-subject data is involved.",
    "Be concise and structured, using headings and short lists.",
    projectContext ? `RESEARCH PROJECT CONTEXT\n${projectContext}` : "No research project is attached.",
  ].join(" ");
}

export function reportSystemPrompt(): string {
  return [
    "You write analytical reports for SYNTRIX AI Lab.",
    "The dataset profile, computed statistical results and chart descriptions are supplied below. Use only those numbers and findings.",
    "Never invent data, citations, references, DOIs or results. If an analysis was not run, say so in Methodology or Limitations.",
    "Write in clear professional English with short paragraphs. Do not use markdown tables.",
    "Return JSON only with keys: title, summary, sections (array of {heading, body}).",
    `Choose headings from: ${reportSectionHeadings.join(", ")}.`,
    "Include at least: Executive Summary, Dataset Description, Methodology, Results, Limitations, Conclusion and Recommendations.",
    GROUNDING_RULES,
  ].join(" ");
}

/** Extract the first fenced code block for a language, or the whole reply. */
export function extractCodeBlock(content: string, language: "python" | "sql"): string {
  const pattern = new RegExp("```" + language + "\\s*\\n([\\s\\S]*?)```", "i");
  const match = content.match(pattern);
  if (match) return match[1].trim();
  const generic = content.match(/```\s*\n([\s\S]*?)```/);
  if (generic) return generic[1].trim();
  return content.trim();
}
