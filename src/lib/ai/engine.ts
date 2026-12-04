/**
 * SYNTRIX — AI Lab computation engine.
 *
 * The language model never calculates. It proposes an analysis plan (which
 * columns, which method), this module validates the plan against the real
 * dataset and runs the computation with `analysis.ts` and `stats.ts`, and only
 * then is the model asked to interpret the numbers this module produced.
 */

import {
  type CellValue,
  type DataTable,
  boxPlotSummary,
  correlationMatrix,
  histogram,
  pearsonCorrelation,
  percentile,
  toNumber,
} from "@/lib/analysis";
import {
  chiSquareTest,
  confidenceIntervalMean,
  crossTabulate,
  describe,
  independentTTest,
  jarqueBera,
  linearRegression,
  oneWayAnova,
  outliersIqr,
  pairedTTest,
  pearsonWithP,
  timeSeries,
} from "@/lib/ai/stats";
import { AI_CHART_MAX_POINTS } from "@/lib/constants";
import type { AiChartSpec } from "@/lib/types";

export type ColumnInfo = { name: string; kind: string };

export type AnalysisApproach =
  | "describe"
  | "correlation"
  | "group_comparison"
  | "regression"
  | "crosstab"
  | "distribution"
  | "missing_values"
  | "outliers"
  | "time_series";

export type AnalysisPlan = {
  approach: AnalysisApproach;
  x: string | null;
  y: string | null;
  groupBy: string | null;
  predictors: string[];
  rationale: string;
  confidenceLevel: number;
};

export type ResultTable = {
  title: string;
  columns: string[];
  rows: (string | number | null)[][];
};

export type ResultMetric = {
  label: string;
  value: string;
  hint: string | null;
};

export type AnalysisResult = {
  approach: AnalysisApproach;
  plan: AnalysisPlan;
  rowsAnalysed: number;
  columnsUsed: string[];
  metrics: ResultMetric[];
  tables: ResultTable[];
  warnings: string[];
  facts: string;
  chart: AiChartSpec | null;
  raw: Record<string, unknown>;
};

const MAX_CATEGORIES = 12;

export function columnsOf(table: DataTable): ColumnInfo[] {
  return table.headers.map((header) => ({
    name: header,
    kind: columnKindOf(table, header),
  }));
}

function columnKindOf(table: DataTable, column: string): string {
  const values = table.rows.map((row) => row[column] ?? null);
  const present = values.filter((value) => value !== null && value !== "");
  if (present.length === 0) return "empty";
  const numeric = present.filter((value) => toNumber(value) !== null);
  if (numeric.length === present.length) {
    return present.every((value) => Number.isInteger(toNumber(value))) ? "integer" : "number";
  }
  if (present.every((value) => typeof value === "boolean" || ["true", "false", "yes", "no"].includes(String(value).toLowerCase()))) {
    return "boolean";
  }
  if (present.every((value) => !Number.isNaN(Date.parse(String(value))))) return "date";
  return "text";
}

export function validatePlan(plan: AnalysisPlan, columns: ColumnInfo[]): string[] {
  const names = new Set(columns.map((column) => column.name));
  const problems: string[] = [];
  const numeric = new Set(columns.filter((column) => ["number", "integer"].includes(column.kind)).map((column) => column.name));

  for (const key of ["x", "y", "groupBy"] as const) {
    const value = plan[key];
    if (value && !names.has(value)) problems.push(`Column "${value}" does not exist.`);
  }
  for (const predictor of plan.predictors) {
    if (!names.has(predictor)) problems.push(`Predictor "${predictor}" does not exist.`);
  }

  if (["group_comparison", "regression", "crosstab", "distribution", "outliers", "time_series", "correlation"].includes(plan.approach)) {
    if (!plan.x && !plan.y && plan.predictors.length === 0) problems.push("This approach needs at least one column.");
  }
  if (plan.approach === "group_comparison") {
    if (!plan.x || !plan.y) problems.push("Group comparison needs a grouping column (x) and a numeric column (y).");
    else {
      if (!numeric.has(plan.y)) problems.push(`"${plan.y}" is not numeric, so a group comparison cannot be computed.`);
    }
  }
  if (plan.approach === "crosstab") {
    if (!plan.x || !plan.y) problems.push("Cross tabulation needs two categorical columns (x and y).");
    if (plan.x && numeric.has(plan.x)) problems.push(`"${plan.x}" is numeric; a categorical column is required for cross-tabulation.`);
    if (plan.y && numeric.has(plan.y)) problems.push(`"${plan.y}" is numeric; a categorical column is required for cross-tabulation.`);
  }
  if (plan.approach === "distribution" && plan.x && !numeric.has(plan.x)) {
    problems.push(`"${plan.x}" is not numeric.`);
  }
  return problems;
}

function formatNumber(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return "None";
  if (Number.isInteger(value)) return value.toLocaleString("en-NG");
  const magnitude = Math.abs(value);
  if (magnitude !== 0 && magnitude < 0.001) return value.toExponential(2);
  return value.toLocaleString("en-NG", { maximumFractionDigits: digits });
}

function formatP(value: number): string {
  if (!Number.isFinite(value)) return "undefined";
  return value < 0.001 ? "< 0.001" : value.toFixed(3);
}

function numericValues(table: DataTable, column: string): number[] {
  return table.rows.map((row) => toNumber(row[column] ?? null)).filter((value): value is number => value !== null);
}

function stringValue(value: CellValue): string {
  if (value === null || value === undefined || value === "") return "(missing)";
  return String(value);
}

function categoricalGroups(table: DataTable, groupColumn: string, valueColumn: string) {
  const groups = new Map<string, number[]>();
  for (const row of table.rows) {
    const value = toNumber(row[valueColumn] ?? null);
    if (value === null) continue;
    const key = stringValue(row[groupColumn] ?? null);
    const bucket = groups.get(key) ?? [];
    bucket.push(value);
    groups.set(key, bucket);
  }
  return [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
}

function metric(label: string, value: string | number | null, hint: string | null = null): ResultMetric {
  return { label, value: typeof value === "number" ? formatNumber(value) : (value ?? "None"), hint };
}

// ─── Descriptive ───────────────────────────────────────────────────────────

function runDescribe(table: DataTable, plan: AnalysisPlan): AnalysisResult {
  const columns = columnsOf(table);
  const numericColumns = columns.filter((column) => ["number", "integer"].includes(column.kind));
  const rows: (string | number | null)[][] = [];
  const facts: string[] = [];

  for (const column of numericColumns.slice(0, 20)) {
    const stats = describe(numericValues(table, column.name));
    if (!stats) continue;
    rows.push([
      column.name,
      stats.n,
      stats.mean,
      stats.median,
      stats.standardDeviation,
      stats.min,
      stats.max,
      stats.q1,
      stats.q3,
      stats.skewness,
    ]);
    facts.push(
      `${column.name}: n=${stats.n}, mean=${formatNumber(stats.mean)}, median=${formatNumber(stats.median)}, sd=${formatNumber(stats.standardDeviation)}, min=${formatNumber(stats.min)}, max=${formatNumber(stats.max)}, q1=${formatNumber(stats.q1)}, q3=${formatNumber(stats.q3)}`
    );
  }

  const missingRows = columns
    .map((column) => {
      const missing = table.rows.filter((row) => {
        const value = row[column.name];
        return value === null || value === undefined || value === "";
      }).length;
      return [column.name, column.kind, missing, table.rows.length === 0 ? 0 : (missing / table.rows.length) * 100] as (string | number)[];
    })
    .sort((a, b) => Number(b[2]) - Number(a[2]))
    .slice(0, 15);

  const duplicateSignatures = new Set<string>();
  let duplicates = 0;
  for (const row of table.rows) {
    const signature = table.headers.map((header) => String(row[header] ?? "")).join("\u0001");
    if (duplicateSignatures.has(signature)) duplicates += 1;
    else duplicateSignatures.add(signature);
  }

  const factsText = [
    `Dataset has ${table.rows.length} rows and ${table.headers.length} columns.`,
    `${duplicates} duplicate rows detected.`,
    facts.length > 0 ? `Numeric columns:\n${facts.join("\n")}` : "No numeric columns were found.",
    `Columns with missing values: ${missingRows.filter((row) => Number(row[2]) > 0).map((row) => `${row[0]} (${row[2]})`).join(", ") || "none"}.`,
  ].join("\n");

  return {
    approach: plan.approach,
    plan,
    rowsAnalysed: table.rows.length,
    columnsUsed: numericColumns.map((column) => column.name),
    metrics: [
      metric("Rows", table.rows.length),
      metric("Columns", table.headers.length),
      metric("Numeric columns", numericColumns.length),
      metric("Duplicate rows", duplicates),
    ],
    tables: [
      {
        title: "Descriptive statistics",
        columns: ["Column", "n", "Mean", "Median", "Std dev", "Min", "Max", "Q1", "Q3", "Skewness"],
        rows,
      },
      {
        title: "Missing values",
        columns: ["Column", "Type", "Missing", "% missing"],
        rows: missingRows,
      },
    ],
    warnings: duplicates > 0 ? [`${duplicates} duplicate rows are present; descriptive statistics include them.`] : [],
    facts: factsText,
    chart: rows.length > 0 ? correlationHeatmap(table, numericColumns.map((column) => column.name).slice(0, 8)) : null,
    raw: { duplicateRows: duplicates },
  };
}

// ─── Correlation ───────────────────────────────────────────────────────────

function correlationHeatmap(table: DataTable, columns: string[]): AiChartSpec | null {
  if (columns.length < 2) return null;
  const matrix = correlationMatrix(table, columns).matrix;
  return {
    chartType: "heatmap",
    title: "Correlation matrix",
    subtitle: `Pearson's r across ${columns.length} numeric columns`,
    xLabel: null,
    yLabel: null,
    series: columns.map((rowName, rowIndex) => ({
      name: rowName,
      points: columns.map((columnName, columnIndex) => ({
        label: columnName,
        x: columnIndex,
        y: matrix[rowIndex][columnIndex] === null ? 0 : (matrix[rowIndex][columnIndex] as number),
      })),
    })),
    meta: { rows: columns, columns },
  };
}

function runCorrelation(table: DataTable, plan: AnalysisPlan): AnalysisResult {
  const numericColumns = columnsOf(table)
    .filter((column) => ["number", "integer"].includes(column.kind))
    .map((column) => column.name);
  if (numericColumns.length < 2) {
    return failed(plan, "Correlation needs at least two numeric columns; this dataset has fewer.");
  }
  const selected = numericColumns.slice(0, 8);
  const matrix = correlationMatrix(table, selected).matrix;
  const tableRows = matrix.map((row, index) => [
    selected[index],
    ...row.map((value) => (value === null ? null : Number(value.toFixed(3)))),
  ]);

  const pairs: { a: string; b: string; r: number; p: number; n: number }[] = [];
  for (let i = 0; i < selected.length; i += 1) {
    for (let j = i + 1; j < selected.length; j += 1) {
      const result = pearsonWithP(
        numericValues(table, selected[i]),
        numericValues(table, selected[j]),
        [selected[i], selected[j]]
      );
      if (result) pairs.push({ a: selected[i], b: selected[j], r: result.r, p: result.pValue, n: result.n });
    }
  }
  pairs.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));

  const warnings: string[] = [];
  if (table.rows.length < 30) warnings.push("Fewer than 30 rows: correlation estimates are imprecise.");

  return {
    approach: plan.approach,
    plan,
    rowsAnalysed: table.rows.length,
    columnsUsed: selected,
    metrics: [
      metric("Variables", selected.length),
      metric("Strongest pair", pairs[0] ? `${pairs[0].a} ↔ ${pairs[0].b}` : "None"),
      metric("Strongest r", pairs[0]?.r ?? null),
      metric("Significant pairs (p<0.05)", pairs.filter((pair) => pair.p < 0.05).length),
    ],
    tables: [
      {
        title: "Correlation matrix (Pearson r)",
        columns: ["Variable", ...selected],
        rows: tableRows,
      },
      {
        title: "Strongest relationships",
        columns: ["Variable A", "Variable B", "r", "n", "p-value"],
        rows: pairs.slice(0, 10).map((pair) => [pair.a, pair.b, Number(pair.r.toFixed(3)), pair.n, Number(pair.p.toFixed(4))]),
      },
    ],
    warnings,
    facts: [
      `Pearson correlations across ${selected.length} variables using ${table.rows.length} rows.`,
      ...pairs
        .slice(0, 8)
        .map((pair) => `${pair.a} vs ${pair.b}: r=${formatNumber(pair.r)} (n=${pair.n}, p=${formatP(pair.p)})`),
      "Correlation is not causation.",
    ].join("\n"),
    chart: correlationHeatmap(table, selected),
    raw: { matrix, pairs },
  };
}

// ─── Group comparison ──────────────────────────────────────────────────────

function runGroupComparison(table: DataTable, plan: AnalysisPlan): AnalysisResult {
  if (!plan.x || !plan.y) return failed(plan, "Group comparison needs a grouping column and a numeric column.");
  if (columnKindOf(table, plan.y) === "text") return failed(plan, `"${plan.y}" is not numeric.`);

  const groups = categoricalGroups(table, plan.x, plan.y).filter(([, values]) => values.length >= 2);
  if (groups.length < 2) return failed(plan, "At least two groups with two or more numeric values are required.");

  const topGroups = groups.slice(0, 8);
  const summaryRows = topGroups.map(([name, values]) => {
    const stats = describe(values);
    return [name, values.length, stats?.mean ?? null, stats?.median ?? null, stats?.standardDeviation ?? null];
  });

  const warnings: string[] = [];
  const facts = [`Compared "${plan.y}" across "${plan.x}" using ${topGroups.length} groups.`];
  for (const [name, values] of topGroups) {
    const stats = describe(values);
    if (stats) facts.push(`${name}: n=${stats.n}, mean=${formatNumber(stats.mean)}, sd=${formatNumber(stats.standardDeviation)}, median=${formatNumber(stats.median)}`);
  }

  let metrics: ResultMetric[] = [];
  let tests: ResultTable[] = [];
  let raw: Record<string, unknown> = {};
  const chartData = buildGroupChart(table, plan.x, plan.y, topGroups);

  if (topGroups.length === 2) {
    const test = independentTTest(topGroups[0][1], topGroups[1][1], [topGroups[0][0], topGroups[1][0]], {
      equalVariance: false,
      level: plan.confidenceLevel,
    });
    if (test) {
      metrics = [
        metric("Test", "Welch independent t test"),
        metric("t statistic", test.statistic),
        metric("Degrees of freedom", test.df),
        metric("p-value", formatP(test.pValue)),
        metric("Mean difference", test.meanDifference),
        metric("95% CI", `${formatNumber(test.confidenceInterval!.lower)} to ${formatNumber(test.confidenceInterval!.upper)}`),
        metric("Cohen's d", test.cohensD),
      ];
      tests = [
        {
          title: "Group summary",
          columns: ["Group", "n", "Mean", "Median", "Std dev"],
          rows: summaryRows,
        },
        {
          title: "T test details",
          columns: ["Statistic", "Value"],
          rows: [
            ["Difference in means", test.meanDifference],
            ["Standard error", Math.abs(test.meanDifference / test.statistic)],
            ["Lower CI", test.confidenceInterval?.lower ?? null],
            ["Upper CI", test.confidenceInterval?.upper ?? null],
            ["Interpretation", test.interpretation],
          ],
        },
      ];
      raw = { test };
      facts.push(
        `Welch t(${test.df.toFixed(1)})=${formatNumber(test.statistic)}, p=${formatP(test.pValue)}, mean difference ${formatNumber(test.meanDifference)} (95% CI ${formatNumber(test.confidenceInterval!.lower)} to ${formatNumber(test.confidenceInterval!.upper)}).`
      );
      if (test.pValue < 0.05) facts.push("The difference is statistically significant at the 5% level.");
      else facts.push("The difference is not statistically significant at the 5% level.");
    }
  } else {
    const anova = oneWayAnova(topGroups.map(([name, values]) => ({ name, values })));
    if (anova) {
      metrics = [
        metric("Test", "One way ANOVA"),
        metric("F statistic", anova.statistic),
        metric("Degrees of freedom", `${anova.dfBetween}, ${anova.dfWithin}`),
        metric("p-value", formatP(anova.pValue)),
        metric("Eta squared", anova.etaSquared),
      ];
      tests = [
        {
          title: "Group summary",
          columns: ["Group", "n", "Mean", "Median", "Std dev"],
          rows: summaryRows,
        },
        {
          title: "ANOVA table",
          columns: ["Source", "df", "F", "p"],
          rows: [["Between groups", anova.dfBetween, anova.statistic, Number(anova.pValue.toFixed(4))], ["Within groups", anova.dfWithin, null, null]],
        },
      ];
      raw = { test: anova };
      facts.push(
        `One way ANOVA F(${anova.dfBetween}, ${anova.dfWithin})=${formatNumber(anova.statistic)}, p=${formatP(anova.pValue)}, eta squared=${formatNumber(anova.etaSquared)}.`
      );
      facts.push(anova.interpretation);
    }
  }

  if (topGroups.length < groups.length) {
    warnings.push(`Only the ${topGroups.length} largest groups were compared; ${groups.length - topGroups.length} smaller groups were excluded.`);
  }

  return {
    approach: plan.approach,
    plan,
    rowsAnalysed: topGroups.reduce((total, [, values]) => total + values.length, 0),
    columnsUsed: [plan.x, plan.y],
    metrics,
    tables: tests,
    warnings,
    facts: facts.join("\n"),
    chart: chartData,
    raw,
  };
}

function buildGroupChart(table: DataTable, groupColumn: string, valueColumn: string, groups: [string, number[]][]): AiChartSpec {
  return {
    chartType: "bar",
    title: `Mean ${valueColumn} by ${groupColumn}`,
    subtitle: `Computed from ${groups.reduce((total, [, values]) => total + values.length, 0)} observations`,
    xLabel: groupColumn,
    yLabel: `Mean ${valueColumn}`,
    series: [
      {
        name: `Mean ${valueColumn}`,
        points: groups.map(([name, values]) => ({
          label: name,
          x: null,
          y: describe(values)?.mean ?? 0,
        })),
      },
    ],
    meta: { groupColumn, valueColumn, aggregation: "mean" },
  };
}

// ─── Regression ────────────────────────────────────────────────────────────

function runRegression(table: DataTable, plan: AnalysisPlan): AnalysisResult {
  const response = plan.y ?? plan.x;
  if (!response) return failed(plan, "Regression needs a numeric response column.");
  const numericColumns = columnsOf(table)
    .filter((column) => ["number", "integer"].includes(column.kind))
    .map((column) => column.name);
  const requested = plan.predictors.filter((name) => numericColumns.includes(name) && name !== response);
  const predictors = (requested.length > 0 ? requested : numericColumns.filter((name) => name !== response)).slice(0, 6);
  if (predictors.length === 0) return failed(plan, "Regression needs at least one numeric predictor distinct from the response.");

  const result = linearRegression(
    numericValues(table, response),
    predictors.map((name) => numericValues(table, name)),
    { responseName: response, predictorNames: predictors }
  );
  if (!result) return failed(plan, "The regression could not be estimated (too few complete rows or a singular design matrix).");

  return {
    approach: plan.approach,
    plan: { ...plan, y: response, predictors },
    rowsAnalysed: result.n,
    columnsUsed: [response, ...predictors],
    metrics: [
      metric("Model", `OLS · ${result.n} rows`),
      metric("R²", result.rSquared),
      metric("Adjusted R²", result.adjustedRSquared),
      metric("F statistic", result.fStatistic),
      metric("F p value", formatP(result.fPValue)),
      metric("Residual standard error", result.residualStandardError),
      metric("RMSE", result.rmse),
    ],
    tables: [
      {
        title: "Coefficients",
        columns: ["Term", "Estimate", "Std error", "t", "p-value", "95% CI", "VIF"],
        rows: result.coefficients.map((coefficient) => [
          coefficient.name,
          Number(coefficient.estimate.toFixed(4)),
          Number(coefficient.standardError.toFixed(4)),
          Number(coefficient.statistic.toFixed(3)),
          Number(coefficient.pValue.toFixed(4)),
          `${formatNumber(coefficient.lower, 3)} to ${formatNumber(coefficient.upper, 3)}`,
          coefficient.vif === null ? null : Number(coefficient.vif.toFixed(2)),
        ]),
      },
    ],
    warnings: result.warnings,
    facts: [
      `OLS regression of ${response} on ${predictors.join(", ")} using ${result.n} complete rows.`,
      `R²=${formatNumber(result.rSquared)}, adjusted R²=${formatNumber(result.adjustedRSquared)}, F(${result.dfModel}, ${result.dfResidual})=${formatNumber(result.fStatistic)}, p=${formatP(result.fPValue)}.`,
      ...result.coefficients.map(
        (coefficient) =>
          `${coefficient.name}: b=${formatNumber(coefficient.estimate)}, se=${formatNumber(coefficient.standardError)}, t=${formatNumber(coefficient.statistic)}, p=${formatP(coefficient.pValue)}`
      ),
    ].join("\n"),
    chart: {
      chartType: "scatter",
      title: `${response} vs ${predictors[0]} with fitted line`,
      subtitle: `OLS fit, R² = ${formatNumber(result.rSquared)}`,
      xLabel: predictors[0],
      yLabel: response,
      series: buildRegressionScatter(table, predictors[0], response, result.coefficients[0].estimate, result.coefficients[1].estimate),
      meta: { response, predictor: predictors[0] },
    },
    raw: { regression: result },
  };
}

function buildRegressionScatter(table: DataTable, xColumn: string, yColumn: string, intercept: number, slope: number): AiChartSpec["series"] {
  const points: { label: string; x: number | null; y: number }[] = [];
  for (const row of table.rows) {
    const x = toNumber(row[xColumn] ?? null);
    const y = toNumber(row[yColumn] ?? null);
    if (x === null || y === null) continue;
    points.push({ label: String(points.length + 1), x, y });
    if (points.length >= AI_CHART_MAX_POINTS) break;
  }
  const xs = points.map((point) => point.x as number);
  const fit = xs.length > 0
    ? [
        { label: "fit", x: Math.min(...xs), y: intercept + slope * Math.min(...xs) },
        { label: "fit", x: Math.max(...xs), y: intercept + slope * Math.max(...xs) },
      ]
    : [];
  return [
    { name: "Observations", points },
    { name: "Fitted line", points: fit },
  ];
}

// ─── Cross-tab ─────────────────────────────────────────────────────────────

function runCrosstab(table: DataTable, plan: AnalysisPlan): AnalysisResult {
  if (!plan.x || !plan.y) return failed(plan, "Cross tabulation needs two categorical columns.");
  const { observed, rowLabels, columnLabels, skipped } = crossTabulate(table.rows, plan.x, plan.y, MAX_CATEGORIES);
  const test = chiSquareTest(observed, rowLabels, columnLabels);
  if (!test) return failed(plan, "The contingency table needs at least two rows and two columns of observations.");

  const total = observed.flat().reduce((sum, value) => sum + value, 0);
  return {
    approach: plan.approach,
    plan,
    rowsAnalysed: total,
    columnsUsed: [plan.x, plan.y],
    metrics: [
      metric("χ² statistic", test.statistic),
      metric("Degrees of freedom", test.df),
      metric("p-value", formatP(test.pValue)),
      metric("Cramér's V", test.cramersV),
      metric("Rows analysed", total),
    ],
    tables: [
      {
        title: `${plan.x} × ${plan.y} (observed counts)`,
        columns: [plan.x, ...columnLabels, "Total"],
        rows: observed.map((row, index) => [
          rowLabels[index],
          ...row,
          row.reduce((sum, value) => sum + value, 0),
        ]),
      },
      {
        title: "Expected counts under independence",
        columns: ["Row", ...columnLabels],
        rows: test.expected.map((row, index) => [rowLabels[index], ...row.map((value) => Number(value.toFixed(2)))]),
      },
    ],
    warnings: [test.assumptionWarning, skipped > 0 ? `${skipped} rows with missing values were excluded.` : null].filter(
      (warning): warning is string => Boolean(warning)
    ),
    facts: [
      `Cross-tabulation of ${plan.x} (${rowLabels.length} categories) by ${plan.y} (${columnLabels.length} categories) using ${total} rows.`,
      `Chi-square(${test.df})=${formatNumber(test.statistic)}, p=${formatP(test.pValue)}, Cramér's V=${formatNumber(test.cramersV)}.`,
      test.interpretation,
      test.assumptionWarning ?? "",
    ].join("\n"),
    chart: {
      chartType: "bar",
      title: `${plan.y} composition by ${plan.x}`,
      subtitle: `Observed counts, ${total} rows`,
      xLabel: plan.x,
      yLabel: "Count",
      series: columnLabels.slice(0, 6).map((columnLabel, columnIndex) => ({
        name: columnLabel,
        points: rowLabels.map((rowLabel, rowIndex) => ({
          label: rowLabel,
          x: null,
          y: observed[rowIndex][columnIndex],
        })),
      })),
      meta: { grouped: true },
    },
    raw: { test },
  };
}

// ─── Distribution / outliers / missing / time series ───────────────────────

function runDistribution(table: DataTable, plan: AnalysisPlan): AnalysisResult {
  const column = plan.x ?? plan.y;
  if (!column) return failed(plan, "Distribution analysis needs a numeric column.");
  const values = numericValues(table, column);
  const stats = describe(values);
  if (!stats || values.length < 3) return failed(plan, `"${column}" does not contain enough numeric values.`);
  const bins = histogram(values, 12);
  const normality = jarqueBera(values);
  const { lower, upper } = { lower: stats.q1 - 1.5 * stats.iqr, upper: stats.q3 + 1.5 * stats.iqr };
  const outliers = outliersIqr(values);

  return {
    approach: plan.approach,
    plan,
    rowsAnalysed: values.length,
    columnsUsed: [column],
    metrics: [
      metric("n", stats.n),
      metric("Mean", stats.mean),
      metric("Median", stats.median),
      metric("Std dev", stats.standardDeviation),
      metric("Skewness", stats.skewness),
      metric("Excess kurtosis", stats.kurtosis),
      metric("Jarque Bera p", normality ? formatP(normality.pValue) : "not computed"),
      metric("Outliers (IQR)", outliers?.count ?? 0),
    ],
    tables: [
      {
        title: "Distribution of " + column,
        columns: ["Bin", "Count"],
        rows: bins.map((bin) => [`${formatNumber(bin.binStart)} to ${formatNumber(bin.binEnd)}`, bin.count]),
      },
      {
        title: "Quantiles",
        columns: ["Measure", "Value"],
        rows: [
          ["Minimum", stats.min],
          ["Q1", stats.q1],
          ["Median", stats.median],
          ["Q3", stats.q3],
          ["Maximum", stats.max],
          ["IQR fences", `${formatNumber(lower)} to ${formatNumber(upper)}`],
        ],
      },
    ],
    warnings: normality?.interpretation ? [normality.interpretation] : [],
    facts: [
      `${column}: n=${stats.n}, mean=${formatNumber(stats.mean)}, median=${formatNumber(stats.median)}, sd=${formatNumber(stats.standardDeviation)}, skewness=${formatNumber(stats.skewness)}, excess kurtosis=${formatNumber(stats.kurtosis)}.`,
      normality ? `Jarque Bera=${formatNumber(normality.statistic)}, p=${formatP(normality.pValue)}. ${normality.interpretation}` : "",
      `IQR outliers: ${outliers?.count ?? 0} of ${stats.n}.`,
      `Range ${formatNumber(stats.min)} to ${formatNumber(stats.max)}.`,
    ].filter(Boolean).join("\n"),
    chart: {
      chartType: "histogram",
      title: `Distribution of ${column}`,
      subtitle: `${stats.n} values · ${bins.length} bins`,
      xLabel: column,
      yLabel: "Frequency",
      series: [
        {
          name: "Frequency",
          points: bins.map((bin) => ({
            label: `${formatNumber(bin.binStart)} to ${formatNumber(bin.binEnd)}`,
            x: bin.binStart,
            y: bin.count,
          })),
        },
      ],
      meta: { column, mean: stats.mean, median: stats.median },
    },
    raw: { stats, normality, outliers },
  };
}

function runOutliers(table: DataTable, plan: AnalysisPlan): AnalysisResult {
  const column = plan.x ?? plan.y;
  if (!column) return failed(plan, "Outlier detection needs a numeric column.");
  const values = numericValues(table, column);
  const result = outliersIqr(values, 50);
  if (!result || !result.statistics) return failed(plan, `"${column}" does not contain enough numeric values.`);
  return {
    approach: plan.approach,
    plan,
    rowsAnalysed: result.statistics.n,
    columnsUsed: [column],
    metrics: [
      metric("Values", result.statistics.n),
      metric("Outliers", result.count),
      metric("% outliers", result.share * 100),
      metric("Lower fence", result.lowerFence),
      metric("Upper fence", result.upperFence),
    ],
    tables: [
      {
        title: "Outlying observations (IQR rule)",
        columns: ["Row", "Value"],
        rows: result.values.map((entry) => [entry.index + 1, entry.value]),
      },
      {
        title: "Column summary",
        columns: ["Measure", "Value"],
        rows: [
          ["Q1", result.statistics.q1],
          ["Q3", result.statistics.q3],
          ["IQR", result.statistics.iqr],
          ["Mean", result.statistics.mean],
          ["Median", result.statistics.median],
        ],
      },
    ],
    warnings: result.count === 0 ? [] : ["Values outside 1.5 × IQR are flagged; check them before removing anything."],
    facts: [
      `${column}: ${result.count} of ${result.statistics.n} values (${(result.share * 100).toFixed(1)}%) lie outside ${formatNumber(result.lowerFence)} to ${formatNumber(result.upperFence)}.`,
      result.values.slice(0, 5).map((entry) => `row ${entry.index + 1}: ${formatNumber(entry.value)}`).join("; "),
    ].join("\n"),
    chart: {
      chartType: "box",
      title: `Spread of ${column}`,
      subtitle: `${result.count} IQR outliers`,
      xLabel: column,
      yLabel: column,
      series: [
        {
          name: column,
          points: [
            {
              label: column,
              x: null,
              y: result.statistics.median,
            },
          ],
        },
      ],
      meta: {
        groups: [
          {
            name: column,
            min: result.statistics.min,
            q1: result.statistics.q1,
            median: result.statistics.median,
            q3: result.statistics.q3,
            max: result.statistics.max,
          },
        ],
      },
    },
    raw: { outliers: result },
  };
}

function runMissing(table: DataTable, plan: AnalysisPlan): AnalysisResult {
  const rows = table.headers.map((header) => {
    const missing = table.rows.filter((row) => {
      const value = row[header];
      return value === null || value === undefined || value === "";
    }).length;
    return [header, columnKindOf(table, header), table.rows.length, missing, ((missing / Math.max(1, table.rows.length)) * 100)] as (string | number)[];
  }).sort((a, b) => Number(b[4]) - Number(a[4]));
  const totalCells = table.rows.length * table.headers.length;
  const missingCells = rows.reduce((total, row) => total + Number(row[3]), 0);

  return {
    approach: plan.approach,
    plan,
    rowsAnalysed: table.rows.length,
    columnsUsed: table.headers,
    metrics: [
      metric("Rows", table.rows.length),
      metric("Cells", totalCells),
      metric("Missing cells", missingCells),
      metric("% complete", totalCells === 0 ? 0 : ((totalCells - missingCells) / totalCells) * 100),
      metric("Columns affected", rows.filter((row) => Number(row[3]) > 0).length),
    ],
    tables: [
      {
        title: "Missing data by column",
        columns: ["Column", "Type", "Rows", "Missing", "% missing"],
        rows,
      },
    ],
    warnings: missingCells > 0 ? ["Rows with missing values are excluded from the corresponding computations."] : [],
    facts: [
      `${missingCells} of ${totalCells} cells (${totalCells === 0 ? 0 : ((missingCells / totalCells) * 100).toFixed(1)}%) are missing across ${rows.filter((row) => Number(row[3]) > 0).length} columns.`,
      ...rows.filter((row) => Number(row[3]) > 0).slice(0, 6).map((row) => `${row[0]}: ${row[3]} missing (${Number(row[4]).toFixed(1)}%)`),
    ].join("\n"),
    chart: null,
    raw: {},
  };
}

function runTimeSeries(table: DataTable, plan: AnalysisPlan): AnalysisResult {
  const valueColumn = plan.y ?? plan.x;
  const orderColumn = plan.x && plan.x !== valueColumn ? plan.x : null;
  if (!valueColumn) return failed(plan, "Time series analysis needs a numeric column.");
  const numeric = numericColumnByName(table, valueColumn);
  const result = timeSeries(numeric);
  if (!result) return failed(plan, `"${valueColumn}" does not contain enough numeric observations.`);
  const confidence = confidenceIntervalMean(numeric);
  return {
    approach: plan.approach,
    plan,
    rowsAnalysed: result.n,
    columnsUsed: orderColumn ? [orderColumn, valueColumn] : [valueColumn],
    metrics: [
      metric("Observations", result.n),
      metric("First", result.first),
      metric("Last", result.last),
      metric("Change", result.change),
      metric("% change", result.percentChange ?? null),
      metric("Trend slope", result.trendSlope),
      metric("R² of trend", result.rSquared),
      metric("95% CI of mean", confidence ? `${formatNumber(confidence.lower)} to ${formatNumber(confidence.upper)}` : null),
    ],
    tables: [
      {
        title: "Trend summary",
        columns: ["Measure", "Value"],
        rows: [
          ["First value", result.first],
          ["Last value", result.last],
          ["Absolute change", result.change],
          ["Percent change", result.percentChange],
          ["Mean", result.mean],
          ["Slope per period", result.trendSlope],
        ],
      },
    ],
    warnings: ["Observations are ordered by row position" + (orderColumn ? ` (column ${orderColumn} is not used to sort automatically).` : ".")],
    facts: [
      `${valueColumn}: ${result.n} observations, first ${formatNumber(result.first)}, last ${formatNumber(result.last)}, change ${formatNumber(result.change)}.`,
      `Trend slope ${formatNumber(result.trendSlope)} per period, R²=${formatNumber(result.rSquared)}.`,
    ].join("\n"),
    chart: {
      chartType: "line",
      title: `${valueColumn} over time`,
      subtitle: `Trend slope ${formatNumber(result.trendSlope)} per period`,
      xLabel: orderColumn ?? "Observation",
      yLabel: valueColumn,
      series: [
        {
          name: valueColumn,
          points: result.points.map((point) => ({ label: String(point.index + 1), x: point.index, y: point.value })),
        },
        {
          name: "3 period moving average",
          points: result.movingAverage
            .filter((point) => point.value !== null)
            .map((point) => ({ label: String(point.index + 1), x: point.index, y: point.value as number })),
        },
      ],
      meta: {},
    },
    raw: { timeSeries: result, confidence },
  };
}

function numericColumnByName(table: DataTable, column: string): number[] {
  return table.rows.map((row) => toNumber(row[column] ?? null)).filter((value): value is number => value !== null);
}

function failed(plan: AnalysisPlan, message: string): AnalysisResult {
  return {
    approach: plan.approach,
    plan,
    rowsAnalysed: 0,
    columnsUsed: [],
    metrics: [],
    tables: [],
    warnings: [message],
    facts: message,
    chart: null,
    raw: {},
  };
}

export function runAnalysis(table: DataTable, plan: AnalysisPlan): AnalysisResult {
  switch (plan.approach) {
    case "describe":
      return runDescribe(table, plan);
    case "correlation":
      return runCorrelation(table, plan);
    case "group_comparison":
      return runGroupComparison(table, plan);
    case "regression":
      return runRegression(table, plan);
    case "crosstab":
      return runCrosstab(table, plan);
    case "distribution":
      return runDistribution(table, plan);
    case "outliers":
      return runOutliers(table, plan);
    case "missing_values":
      return runMissing(table, plan);
    case "time_series":
      return runTimeSeries(table, plan);
    default:
      return failed(plan, "Unsupported analysis approach.");
  }
}

// ─── Charts ────────────────────────────────────────────────────────────────

export type ChartPlan = {
  chartType: AiChartSpec["chartType"];
  x: string | null;
  y: string | null;
  aggregation: "mean" | "sum" | "count" | "median";
  title: string;
  rationale: string;
  limit: number;
};

export function validateChartPlan(plan: ChartPlan, columns: ColumnInfo[]): string[] {
  const names = new Set(columns.map((column) => column.name));
  const problems: string[] = [];
  const needsX = ["bar", "line", "pie", "area", "frequency"].includes(plan.chartType);
  const needsY = ["line", "scatter", "area", "histogram", "box"].includes(plan.chartType);
  if (needsX && !plan.x) problems.push("This chart type needs an x axis column.");
  if (needsY && !plan.y && plan.chartType !== "histogram") problems.push("This chart type needs a y axis column.");
  if (plan.x && !names.has(plan.x)) problems.push(`Column "${plan.x}" does not exist.`);
  if (plan.y && !names.has(plan.y)) problems.push(`Column "${plan.y}" does not exist.`);
  if (["scatter", "line", "area"].includes(plan.chartType) && plan.y) {
    const kind = columns.find((column) => column.name === plan.y)?.kind;
    if (kind && !["number", "integer"].includes(kind)) problems.push(`"${plan.y}" is not numeric.`);
  }
  return problems;
}

function aggregate(values: number[], mode: ChartPlan["aggregation"]): number {
  if (values.length === 0) return 0;
  if (mode === "count") return values.length;
  if (mode === "sum") return values.reduce((total, value) => total + value, 0);
  const sorted = [...values].sort((a, b) => a - b);
  if (mode === "median") return percentile(sorted, 0.5);
  return values.reduce((total, value) => total + value, 0) / values.length;
}

export function buildChart(table: DataTable, plan: ChartPlan): { spec: AiChartSpec; warnings: string[] } {
  const limit = Math.min(Math.max(plan.limit || 12, 2), 24);
  const warnings: string[] = [];
  const series: AiChartSpec["series"] = [];
  const meta: Record<string, unknown> = { plan };

  if (["bar", "pie", "frequency", "area", "line"].includes(plan.chartType) && plan.x) {
    const groups = new Map<string, number[]>();
    for (const row of table.rows) {
      const key = stringValue(row[plan.x] ?? null);
      const value = plan.y ? toNumber(row[plan.y] ?? null) : null;
      if (plan.y && value === null) continue;
      const bucket = groups.get(key) ?? [];
      bucket.push(value ?? 1);
      groups.set(key, bucket);
    }
    let entries = [...groups.entries()];
    if (plan.chartType === "line" && columnKindOf(table, plan.x) !== "text") {
      entries.sort((a, b) => Number(a[0]) - Number(b[0]));
    } else {
      entries.sort((a, b) => aggregate(b[1], plan.aggregation) - aggregate(a[1], plan.aggregation));
    }
    if (entries.length > limit) {
      warnings.push(`Showing the ${limit} largest categories out of ${entries.length}.`);
      const rest = entries.slice(limit);
      const combined = rest.flatMap(([, values]) => values);
      entries = [...entries.slice(0, limit), ["Other", combined]];
    }
    series.push({
      name: plan.y ? `${plan.aggregation} of ${plan.y}` : "Count",
      points: entries.map(([label, values]) => ({ label, x: null, y: aggregate(values, plan.aggregation) })),
    });
    meta.categoryCount = entries.length;
  } else if (plan.chartType === "scatter" && plan.x && plan.y) {
    const points: { label: string; x: number | null; y: number }[] = [];
    for (const row of table.rows) {
      const x = toNumber(row[plan.x] ?? null);
      const y = toNumber(row[plan.y] ?? null);
      if (x === null || y === null) continue;
      points.push({ label: String(points.length + 1), x, y });
      if (points.length >= AI_CHART_MAX_POINTS) break;
    }
    if (points.length < table.rows.length) warnings.push(`Scatter plots ${points.length} of ${table.rows.length} complete pairs.`);
    series.push({ name: `${plan.y} vs ${plan.x}`, points });
    const xs = points.map((point) => point.x as number);
    const ys = points.map((point) => point.y);
    const r = pearsonCorrelation(xs, ys);
    meta.r = Number.isFinite(r) ? Number(r.toFixed(3)) : null;
    meta.points = points.length;
  } else if (plan.chartType === "histogram") {
    const column = plan.y ?? plan.x;
    if (!column) throw new Error("A numeric column is required for a histogram.");
    const values = numericValues(table, column);
    if (values.length === 0) throw new Error(`"${column}" has no numeric values.`);
    const bins = histogram(values, 12);
    series.push({
      name: "Frequency",
      points: bins.map((bin) => ({ label: `${formatNumber(bin.binStart)} to ${formatNumber(bin.binEnd)}`, x: bin.binStart, y: bin.count })),
    });
    meta.column = column;
    meta.totalValues = values.length;
  } else if (plan.chartType === "box" && plan.x && plan.y) {
    const groups = new Map<string, number[]>();
    for (const row of table.rows) {
      const value = toNumber(row[plan.y] ?? null);
      if (value === null) continue;
      const key = stringValue(row[plan.x] ?? null);
      const bucket = groups.get(key) ?? [];
      bucket.push(value);
      groups.set(key, bucket);
    }
    const entries = [...groups.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, limit);
    const boxes = entries
      .map(([name, values]) => {
        const summary = boxPlotSummary(values);
        if (!summary) return null;
        return {
          name,
          min: summary.min,
          q1: summary.q1,
          median: summary.median,
          q3: summary.q3,
          max: summary.max,
          outliers: summary.outliers.length,
          n: values.length,
        };
      })
      .filter((box): box is NonNullable<typeof box> => box !== null);
    if (boxes.length === 0) throw new Error("No group has numeric values to summarise.");
    series.push({
      name: plan.y,
      points: boxes.map((box) => ({ label: box.name, x: null, y: box.median })),
    });
    meta.groups = boxes;
  } else if (plan.chartType === "heatmap") {
    const numericColumns = columnsOf(table)
      .filter((column) => ["number", "integer"].includes(column.kind))
      .map((column) => column.name)
      .slice(0, 10);
    if (numericColumns.length < 2) throw new Error("A heatmap needs at least two numeric columns.");
    const matrix = correlationMatrix(table, numericColumns).matrix;
    for (let i = 0; i < numericColumns.length; i += 1) {
      series.push({
        name: numericColumns[i],
        points: numericColumns.map((column, j) => ({
          label: column,
          x: j,
          y: matrix[i][j] === null ? 0 : Number((matrix[i][j] as number).toFixed(3)),
        })),
      });
    }
    meta.rows = numericColumns;
    meta.columns = numericColumns;
  } else {
    throw new Error("The chart plan does not match a supported chart type.");
  }

  return {
    spec: {
      chartType: plan.chartType,
      title: plan.title,
      subtitle: plan.rationale,
      xLabel: plan.x,
      yLabel: plan.y,
      series,
      meta,
    },
    warnings,
  };
}
