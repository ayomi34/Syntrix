import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  chiSquareTest,
  chiSquareUpperTailP,
  confidenceIntervalMean,
  describe as describeValues,
  fUpperTailP,
  independentTTest,
  jarqueBera,
  linearRegression,
  logGamma,
  normalCDF,
  oneWayAnova,
  outliersIqr,
  pairedTTest,
  pearsonWithP,
  tQuantile,
  tTwoTailedP,
} from "../src/lib/ai/stats.ts";
import {
  buildChart,
  runAnalysis,
  validateChartPlan,
  validatePlan,
  type AnalysisPlan,
  type ChartPlan,
} from "../src/lib/ai/engine.ts";
import {
  describeStoredColumns,
  parseDatasetFile,
  parseDelimited,
  profileDataset,
  tableToCsvText,
} from "../src/lib/ai/dataset.ts";
import type { DataTable } from "../src/lib/analysis.ts";
import { analysisPlanSchema, chartPlanSchema, extractCodeBlock, reportPlanSchema } from "../src/lib/ai/plans.ts";
import { reportToDocx, reportToMarkdown } from "../src/lib/ai/report-export.ts";
import { aiChatSchema, validateAiDatasetFile } from "../src/lib/validation.ts";
import { modelsForClient, resolveModel } from "../src/lib/ai/openrouter.ts";

// ─── Distribution functions ────────────────────────────────────────────────

describe("statistical distributions", () => {
  test("logGamma matches known factorials", () => {
    assert.ok(Math.abs(logGamma(5) - Math.log(24)) < 1e-9);
    assert.ok(Math.abs(logGamma(0.5) - Math.log(Math.sqrt(Math.PI))) < 1e-8);
  });

  test("normal CDF matches the 95% critical value", () => {
    assert.ok(Math.abs(normalCDF(1.959964) - 0.975) < 1e-5);
    assert.ok(Math.abs(normalCDF(0) - 0.5) < 1e-7);
  });

  test("t distribution reproduces critical values", () => {
    // t(0.975, 10) = 2.228
    assert.ok(Math.abs(tQuantile(0.975, 10) - 2.228) < 0.002);
    assert.ok(Math.abs(tTwoTailedP(2.228, 10) - 0.05) < 0.002);
    assert.ok(tTwoTailedP(0, 10) === 1);
  });

  test("chi-square and F upper tails match tables", () => {
    assert.ok(Math.abs(chiSquareUpperTailP(3.8415, 1) - 0.05) < 0.002);
    assert.ok(Math.abs(chiSquareUpperTailP(5.9915, 2) - 0.05) < 0.002);
    assert.ok(Math.abs(fUpperTailP(4.9646, 1, 10) - 0.05) < 0.002);
  });
});

// ─── Descriptive and inferential statistics ────────────────────────────────

describe("descriptive statistics", () => {
  test("computes mean, median, spread and quantiles", () => {
    const stats = describeValues([1, 2, 3, 4, 5]);
    assert.ok(stats);
    assert.equal(stats.n, 5);
    assert.equal(stats.mean, 3);
    assert.equal(stats.median, 3);
    assert.ok(Math.abs(stats.standardDeviation - Math.sqrt(2.5)) < 1e-12);
    assert.equal(stats.min, 1);
    assert.equal(stats.max, 5);
    assert.equal(stats.q1, 2);
    assert.equal(stats.q3, 4);
  });

  test("ignores non-finite values and reports the mode", () => {
    const stats = describeValues([1, 1, 2, Number.NaN, 3]);
    assert.ok(stats);
    assert.equal(stats.n, 4);
    assert.deepEqual(stats.mode, [1]);
  });

  test("confidence interval widens with a higher level", () => {
    const narrow = confidenceIntervalMean([10, 12, 14, 16, 18], 0.9);
    const wide = confidenceIntervalMean([10, 12, 14, 16, 18], 0.99);
    assert.ok(narrow && wide);
    assert.ok(wide.margin > narrow.margin);
    assert.ok(narrow.lower < 14 && narrow.upper > 14);
  });
});

describe("hypothesis tests", () => {
  test("Welch t-test matches a hand calculation", () => {
    const result = independentTTest([30, 32, 35, 37, 40], [25, 27, 29, 31, 33], ["a", "b"]);
    assert.ok(result);
    assert.equal(result.test, "welch_t");
    assert.ok(Math.abs(result.statistic - 2.558) < 0.01);
    assert.ok(result.pValue < 0.05);
    assert.ok(Math.abs(result.meanDifference - 5.8) < 1e-9);
    assert.ok(result.confidenceInterval && result.confidenceInterval.lower < result.meanDifference);
  });

  test("paired t-test uses the differences", () => {
    const result = pairedTTest([10, 12, 14, 16, 18], [12, 14, 16, 18, 21]);
    assert.ok(result);
    assert.ok(Math.abs(result.meanDifference - 2.2) < 1e-9);
    assert.ok(Math.abs(result.statistic) > 5);
  });

  test("one-way ANOVA detects separated groups", () => {
    const result = oneWayAnova([
      { name: "a", values: [10, 11, 9] },
      { name: "b", values: [20, 21, 19] },
      { name: "c", values: [30, 31, 29] },
    ]);
    assert.ok(result);
    assert.equal(result.dfBetween, 2);
    assert.equal(result.dfWithin, 6);
    assert.ok(result.statistic > 50);
    assert.ok(result.pValue < 0.01);
  });

  test("chi-square on a balanced 2x2 table", () => {
    const result = chiSquareTest(
      [
        [20, 30],
        [30, 20],
      ],
      ["row1", "row2"],
      ["col1", "col2"]
    );
    assert.ok(result);
    assert.ok(Math.abs(result.statistic - 4) < 1e-9);
    assert.equal(result.df, 1);
    assert.ok(Math.abs(result.pValue - 0.0455) < 0.002);
    assert.equal(result.assumptionWarning, null);
  });

  test("correlation carries a p-value and a Fisher interval", () => {
    const xs = [1, 2, 3, 4, 5, 6, 7, 8];
    const ys = [2, 4, 6, 8, 10, 12, 14, 16];
    const result = pearsonWithP(xs, ys, ["x", "y"]);
    assert.ok(result);
    assert.ok(Math.abs(result.r - 1) < 1e-12);
    assert.ok(result.pValue < 1e-10);
    assert.equal(result.strength, "strong");
  });

  test("multiple regression recovers an exact linear model", () => {
    const x1 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const x2 = [2, 1, 4, 3, 6, 5, 8, 7, 10, 9];
    const y = x1.map((value, index) => 3 + 2 * value - 0.5 * x2[index]);
    const result = linearRegression(y, [x1, x2], { responseName: "y", predictorNames: ["x1", "x2"] });
    assert.ok(result);
    assert.ok(Math.abs(result.coefficients[0].estimate - 3) < 1e-6);
    assert.ok(Math.abs(result.coefficients[1].estimate - 2) < 1e-6);
    assert.ok(Math.abs(result.coefficients[2].estimate + 0.5) < 1e-6);
    assert.ok(result.rSquared > 0.999999);
    assert.equal(result.n, 10);
  });

  test("normality and outliers are computed, not guessed", () => {
    const normalish = [9.1, 10.2, 10.8, 11.1, 9.8, 10.4, 10.0, 9.6, 10.7, 10.3, 9.9, 10.5];
    const jb = jarqueBera(normalish);
    assert.ok(jb);
    assert.ok(jb.pValue >= 0 && jb.pValue <= 1);
    const outliers = outliersIqr([1, 2, 3, 4, 5, 100]);
    assert.ok(outliers);
    assert.equal(outliers.count, 1);
    assert.equal(outliers.values[0].value, 100);
  });
});

// ─── Engine ────────────────────────────────────────────────────────────────

function table(): DataTable {
  return {
    headers: ["state", "band", "year", "income", "score"],
    rows: [
      { state: "Lagos", band: "high", year: 2020, income: 120, score: 70 },
      { state: "Lagos", band: "high", year: 2021, income: 130, score: 72 },
      { state: "Oyo", band: "mid", year: 2020, income: 90, score: 60 },
      { state: "Oyo", band: "mid", year: 2021, income: 95, score: 62 },
      { state: "Kano", band: "low", year: 2020, income: 60, score: 50 },
      { state: "Kano", band: "low", year: 2021, income: 66, score: 52 },
    ],
  };
}

const basePlan: AnalysisPlan = {
  approach: "describe",
  x: null,
  y: null,
  groupBy: null,
  predictors: [],
  rationale: "test",
  confidenceLevel: 0.95,
};

describe("analysis engine", () => {
  test("descriptive analysis reports real row counts", () => {
    const result = runAnalysis(table(), basePlan);
    assert.equal(result.rowsAnalysed, 6);
    assert.equal(result.metrics.find((metric) => metric.label === "Rows")?.value, "6");
    assert.equal(result.tables.length, 2);
  });

  test("group comparison selects ANOVA for three groups", () => {
    const result = runAnalysis(table(), { ...basePlan, approach: "group_comparison", x: "state", y: "income" });
    assert.ok(result.metrics.some((metric) => metric.label === "Test" && metric.value === "One way ANOVA"));
    assert.ok(result.chart);
    assert.equal(result.chart?.chartType, "bar");
    assert.equal(result.chart?.series[0].points.length, 3);
  });

  test("group comparison selects a t-test for two groups", () => {
    const twoGroups: DataTable = {
      headers: ["group", "value"],
      rows: [
        { group: "a", value: 1 },
        { group: "a", value: 2 },
        { group: "a", value: 3 },
        { group: "b", value: 8 },
        { group: "b", value: 9 },
        { group: "b", value: 10 },
      ],
    };
    const result = runAnalysis(twoGroups, { ...basePlan, approach: "group_comparison", x: "group", y: "value" });
    assert.ok(result.metrics.some((metric) => metric.label === "Test" && metric.value.includes("t test")));
  });

  test("crosstab returns chi-square output and observed counts", () => {
    const result = runAnalysis(table(), { ...basePlan, approach: "crosstab", x: "state", y: "band" });
    assert.ok(result.metrics.some((metric) => metric.label.includes("χ²")));
    assert.ok(result.tables[0].rows.length === 3);
  });

  test("regression produces coefficients with VIF", () => {
    const result = runAnalysis(table(), { ...basePlan, approach: "regression", y: "income", predictors: ["score"] });
    assert.ok(result.tables[0].rows.length === 2);
    assert.ok(result.metrics.some((metric) => metric.label === "R²"));
  });

  test("distribution builds a histogram from real values", () => {
    const result = runAnalysis(table(), { ...basePlan, approach: "distribution", x: "income" });
    assert.equal(result.chart?.chartType, "histogram");
    const total = result.chart?.series[0].points.reduce((sum, point) => sum + point.y, 0);
    assert.equal(total, 6);
  });

  test("plan validation rejects unknown columns", () => {
    const problems = validatePlan({ ...basePlan, approach: "group_comparison", x: "nope", y: "income" }, [
      { name: "income", kind: "number" },
    ]);
    assert.ok(problems.some((problem) => problem.includes('"nope"')));
  });

  test("chart building aggregates actual values", () => {
    const plan: ChartPlan = {
      chartType: "bar",
      x: "state",
      y: "income",
      aggregation: "mean",
      title: "Mean income by state",
      rationale: "test",
      limit: 12,
    };
    const built = buildChart(table(), plan);
    const lagos = built.spec.series[0].points.find((point) => point.label === "Lagos");
    assert.ok(lagos);
    assert.equal(lagos.y, 125);
  });

  test("chart plan validation catches a textual measure", () => {
    const problems = validateChartPlan(
      { chartType: "scatter", x: "state", y: "band", aggregation: "mean", title: "t", rationale: "", limit: 12 },
      [
        { name: "state", kind: "text" },
        { name: "band", kind: "text" },
      ]
    );
    assert.ok(problems.length > 0);
  });
});

// ─── Parsing and profiling ─────────────────────────────────────────────────

describe("dataset ingestion", () => {
  test("parses quoted CSV fields and embedded commas", () => {
    const matrix = parseDelimited('name,note\n"Lagos, NG","he said ""hi"""\n');
    assert.deepEqual(matrix[0], ["name", "note"]);
    assert.deepEqual(matrix[1], ["Lagos, NG", 'he said "hi"']);
  });

  test("parses a CSV buffer, coerces numbers and profiles columns", async () => {
    const csv = "state,year,income\nLagos,2021,120.5\nOyo,2021,90.2\nLagos,2022,135\n";
    const parsed = await parseDatasetFile(Buffer.from(csv), "test.csv");
    assert.equal(parsed.table.rows.length, 3);
    assert.equal(typeof parsed.table.rows[0].income, "number");
    const profile = profileDataset(parsed.table);
    assert.equal(profile.rowCount, 3);
    assert.equal(profile.columnCount, 3);
    const income = profile.columns.find((column) => column.name === "income");
    assert.ok(income?.numeric);
    assert.equal(income?.numeric?.max, 135);
  });

  test("CSV export round-trips through the parser", async () => {
    const parsed = await parseDatasetFile(Buffer.from("a,b\n1,x\n2,y\n"), "t.csv");
    const csv = tableToCsvText(parsed.table, 10);
    const matrix = parseDelimited(csv);
    assert.equal(matrix.length, 3);
    assert.deepEqual(matrix[1], ["1", "x"]);
  });

  test("stored column descriptions mention every column", () => {
    const text = describeStoredColumns({
      name: "Test",
      row_count: 3,
      columns: [
        { name: "income", kind: "number", missing: 0, missingShare: 0, unique: 3, numeric: { min: 1, max: 3, mean: 2, median: 2, stdDev: 1, q1: 1, q3: 3, sum: 6 } },
        { name: "state", kind: "text", missing: 0, missingShare: 0, unique: 2, categories: [] },
      ],
    });
    assert.ok(text.includes('"income"'));
    assert.ok(text.includes('"state"'));
  });

  test("upload validation rejects unsupported formats", () => {
    assert.ok(validateAiDatasetFile({ name: "data.parquet", size: 10 }));
    assert.equal(validateAiDatasetFile({ name: "data.xls", size: 10 }), null);
    assert.equal(validateAiDatasetFile({ name: "data.csv", size: 10 }), null);
    assert.ok(validateAiDatasetFile({ name: "data.csv", size: 0 }));
  });
});

// ─── Prompts, schemas and exports ─────────────────────────────────────────

describe("AI Lab contracts", () => {
  test("analysis plan schema applies safe defaults", () => {
    const parsed = analysisPlanSchema.parse({ approach: "describe", rationale: "look" });
    assert.equal(parsed.confidenceLevel, 0.95);
    assert.deepEqual(parsed.predictors, []);
  });

  test("chart plan schema rejects unknown chart types", () => {
    assert.equal(chartPlanSchema.safeParse({ chartType: "radar", title: "x" }).success, false);
  });

  test("report plan requires real sections", () => {
    const parsed = reportPlanSchema.safeParse({ title: "Report", summary: "s", sections: [] });
    assert.equal(parsed.success, false);
  });

  test("chat schema rejects empty message lists", () => {
    assert.equal(aiChatSchema.safeParse({ messages: [] }).success, false);
  });

  test("extractCodeBlock prefers the requested language", () => {
    const code = extractCodeBlock("```python\nprint(1)\n```\n```sql\nselect 1;\n```", "python");
    assert.equal(code, "print(1)");
  });

  test("markdown and docx exports contain the report content", () => {
    const report = {
      title: "Income analysis",
      summary: "Computed summary.",
      sections: [{ heading: "Results", body: "Mean income was 120." }],
      updated_at: new Date("2026-01-01T00:00:00Z").toISOString(),
    };
    const markdown = reportToMarkdown(report);
    assert.ok(markdown.includes("# Income analysis"));
    assert.ok(markdown.includes("## Results"));
    const docx = reportToDocx(report);
    assert.equal(docx.subarray(0, 2).toString("ascii"), "PK");
    assert.ok(docx.byteLength > 500);
  });
});

describe("model selection", () => {
  test("defaults to the configured model and rejects unknown ids", () => {
    const previous = process.env.OPENROUTER_MODEL;
    process.env.OPENROUTER_MODEL = "openai/gpt-4o-mini";
    try {
      const options = modelsForClient();
      assert.ok(options.some((option) => option.id === "openai/gpt-4o-mini" && option.isDefault));
      assert.equal(resolveModel("not/a-model"), "openai/gpt-4o-mini");
      assert.equal(resolveModel("meta-llama/llama-3.1-70b-instruct"), "meta-llama/llama-3.1-70b-instruct");
    } finally {
      if (previous === undefined) delete process.env.OPENROUTER_MODEL;
      else process.env.OPENROUTER_MODEL = previous;
    }
  });

  test("honours OPENROUTER_ALLOWED_MODELS", () => {
    const previous = process.env.OPENROUTER_ALLOWED_MODELS;
    process.env.OPENROUTER_ALLOWED_MODELS = "openai/gpt-4o-mini, custom/vendor-model";
    try {
      const ids = modelsForClient().map((option) => option.id);
      assert.deepEqual(ids.sort(), ["custom/vendor-model", "openai/gpt-4o-mini"]);
      assert.equal(resolveModel("anthropic/claude-3.5-sonnet"), resolveModel(null));
      assert.equal(resolveModel("custom/vendor-model"), "custom/vendor-model");
    } finally {
      if (previous === undefined) delete process.env.OPENROUTER_ALLOWED_MODELS;
      else process.env.OPENROUTER_ALLOWED_MODELS = previous;
    }
  });
});

describe("legacy spreadsheet ingestion", () => {
  test("parses BIFF .xls workbooks and picks the populated sheet", async () => {
    const buffer = readFileSync(new URL("./fixtures/legacy-sales.xls", import.meta.url));
    const parsed = await parseDatasetFile(buffer, "legacy-sales.xls");
    assert.equal(parsed.sheetName, "Sales");
    assert.deepEqual(parsed.table.headers, ["state", "year", "income"]);
    assert.equal(parsed.table.rows.length, 4);
    assert.equal(parsed.table.rows[0].state, "Lagos");
    assert.equal(parsed.table.rows[0].income, 120.5);
  });

  test("accepts .xls in the upload validator", () => {
    const result = validateAiDatasetFile({ name: "old.xls", size: 2048 });
    assert.equal(result, null);
  });
});
