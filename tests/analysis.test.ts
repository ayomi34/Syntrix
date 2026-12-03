import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  boxPlotSummary,
  coerceTypes,
  correlationMatrix,
  fillMissing,
  filterRows,
  histogram,
  inferColumnKind,
  linearRegression,
  median,
  parseCsv,
  pearsonCorrelation,
  percentile,
  profileColumn,
  profileTable,
  removeColumn,
  removeDuplicateRows,
  sortRows,
  spearmanCorrelation,
  standardDeviation,
  toNumber,
} from "../src/lib/analysis.ts";

/**
 * Tests for the analysis engine.
 *
 * Every number the Playground shows comes from this module, so the tests
 * check the arithmetic against values worked out by hand. Nothing here is
 * sampled from a model — the expectations are computed from the fixtures.
 */

const SAMPLE = `state,population,year,region
Lagos,15388000,2023,South West
Kano,13514000,2023,North East
Rivers,2177300,2023,South South
Bauchi,4651200,2023,North East
Lagos,15388000,2023,South West`;

describe("parseCsv", () => {
  test("reads headers and rows", () => {
    const table = parseCsv(SAMPLE);
    assert.deepEqual(table.headers, ["state", "population", "year", "region"]);
    assert.equal(table.rows.length, 5);
    assert.equal(table.rows[0].state, "Lagos");
    assert.equal(table.rows[0].population, "15388000");
  });

  test("keeps quoted commas inside a field", () => {
    const table = parseCsv('name,note\nAde,"Lagos, Nigeria"\n');
    assert.equal(table.rows[0].note, "Lagos, Nigeria");
  });

  test("unescapes doubled quotes", () => {
    const table = parseCsv('name,quote\nAda,"She said ""yes"""\n');
    assert.equal(table.rows[0].quote, 'She said "yes"');
  });

  test("skips blank lines", () => {
    const table = parseCsv("a,b\n\n1,2\n\n");
    assert.equal(table.rows.length, 1);
  });

  test("names unnamed columns", () => {
    const table = parseCsv("a,,c\n1,2,3\n");
    assert.deepEqual(table.headers, ["a", "column_2", "c"]);
  });
});

describe("inferColumnKind", () => {
  test("recognises integers", () => {
    assert.equal(inferColumnKind(["1", "2", "3"]), "integer");
  });

  test("recognises decimals", () => {
    assert.equal(inferColumnKind(["1.5", "2.25", "3"]), "number");
  });

  test("recognises booleans", () => {
    assert.equal(inferColumnKind(["true", "false", "yes"]), "boolean");
  });

  test("recognises dates", () => {
    assert.equal(inferColumnKind(["2023-01-01", "2023-06-30"]), "date");
  });

  test("falls back to text", () => {
    assert.equal(inferColumnKind(["Lagos", "Kano", "Rivers"]), "text");
  });

  test("an empty column is text", () => {
    assert.equal(inferColumnKind(["", "", ""]), "text");
  });
});

describe("toNumber", () => {
  test("reads numeric text", () => {
    assert.equal(toNumber("42"), 42);
    assert.equal(toNumber(" 3.5 "), 3.5);
  });

  test("rejects text and blanks", () => {
    assert.equal(toNumber("Lagos"), null);
    assert.equal(toNumber(""), null);
    assert.equal(toNumber(null), null);
  });

  test("treats booleans as one and zero", () => {
    assert.equal(toNumber(true), 1);
    assert.equal(toNumber(false), 0);
  });
});

describe("descriptive statistics", () => {
  test("median of an odd list", () => {
    assert.equal(median([3, 1, 2]), 2);
  });

  test("median of an even list", () => {
    assert.equal(median([4, 1, 3, 2]), 2.5);
  });

  test("percentile interpolates", () => {
    const values = [1, 2, 3, 4];
    assert.equal(percentile(values, 0), 1);
    assert.equal(percentile(values, 1), 4);
    assert.equal(percentile(values, 0.5), 2.5);
  });

  test("sample standard deviation", () => {
    // The sample standard deviation of 2, 4, 4, 4, 5, 5, 7, 9 is 2.13809…
    const values = [2, 4, 4, 4, 5, 5, 7, 9];
    assert.ok(Math.abs(standardDeviation(values) - 2.13808993529939) < 1e-9);
  });

  test("standard deviation of a single value is zero", () => {
    assert.equal(standardDeviation([7]), 0);
  });
});

describe("profileColumn", () => {
  test("computes the numeric summary", () => {
    const profile = profileColumn("population", [
      "1000",
      "2000",
      "3000",
      "",
    ]);
    assert.equal(profile.kind, "integer");
    assert.equal(profile.count, 3);
    assert.equal(profile.missing, 1);
    assert.ok(Math.abs(profile.missingShare - 0.25) < 1e-9);
    assert.equal(profile.numeric?.min, 1000);
    assert.equal(profile.numeric?.max, 3000);
    assert.equal(profile.numeric?.mean, 2000);
    assert.equal(profile.numeric?.median, 2000);
  });

  test("counts the categories of a text column", () => {
    const profile = profileColumn("region", ["North East", "North East", "South West"]);
    assert.equal(profile.kind, "text");
    assert.equal(profile.categories?.[0].value, "North East");
    assert.equal(profile.categories?.[0].count, 2);
    assert.ok(Math.abs((profile.categories?.[0].share ?? 0) - 2 / 3) < 1e-9);
  });
});

describe("profileTable", () => {
  test("counts the duplicate rows", () => {
    const table = parseCsv(SAMPLE);
    const profile = profileTable(table);
    assert.equal(profile.rowCount, 5);
    assert.equal(profile.columnCount, 4);
    assert.equal(profile.duplicateRows, 1);
  });
});

describe("correlation and regression", () => {
  test("a perfect positive relationship correlates with one", () => {
    assert.ok(
      Math.abs(pearsonCorrelation([1, 2, 3, 4], [2, 4, 6, 8]) - 1) < 1e-9
    );
  });

  test("a perfect negative relationship correlates with minus one", () => {
    assert.ok(
      Math.abs(pearsonCorrelation([1, 2, 3, 4], [8, 6, 4, 2]) + 1) < 1e-9
    );
  });

  test("spearman handles a monotone but non-linear relationship", () => {
    assert.ok(
      Math.abs(spearmanCorrelation([1, 2, 3, 4], [1, 4, 9, 16]) - 1) < 1e-9
    );
  });

  test("the correlation matrix is square and symmetric", () => {
    const table = parseCsv(SAMPLE);
    const { columns, matrix } = correlationMatrix(table, ["population", "year"]);
    assert.equal(columns.length, 2);
    assert.equal(matrix.length, 2);
    // `year` never varies, so that correlation cannot be computed and the
    // cell is null rather than a misleading zero.
    assert.equal(matrix[0][1], null);
    assert.equal(matrix[1][0], null);
    assert.equal(matrix[0][0], 1);
  });

  test("two columns that both vary give a symmetric correlation", () => {
    const table = parseCsv("a,b\n1,2\n2,4\n3,6\n4,8\n");
    const { matrix } = correlationMatrix(table, ["a", "b"]);
    assert.ok(matrix[0][1] !== null);
    assert.ok(Math.abs((matrix[0][1] ?? 0) - (matrix[1][0] ?? 0)) < 1e-9);
    assert.ok(Math.abs((matrix[0][1] ?? 0) - 1) < 1e-9);
  });

  test("linear regression recovers a known line", () => {
    const result = linearRegression([1, 2, 3, 4], [3, 5, 7, 9]);
    assert.ok(result);
    assert.ok(Math.abs((result?.slope ?? 0) - 2) < 1e-9);
    assert.ok(Math.abs((result?.intercept ?? 0) - 1) < 1e-9);
    assert.ok(Math.abs((result?.r2 ?? 0) - 1) < 1e-9);
  });
});

describe("histogram", () => {
  test("counts every value in the bins", () => {
    const bins = histogram([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5);
    assert.equal(bins.length, 5);
    assert.equal(
      bins.reduce((sum, bin) => sum + bin.count, 0),
      10
    );
  });

  test("a single repeated value is one bin", () => {
    const bins = histogram([4, 4, 4], 5);
    assert.equal(bins.length, 1);
    assert.equal(bins[0].count, 3);
  });
});

describe("box plot", () => {
  test("finds the quartiles and the outliers", () => {
    const summary = boxPlotSummary([1, 2, 3, 4, 5, 6, 7, 8, 9, 100]);
    assert.ok(summary);
    assert.equal(summary?.min, 1);
    assert.equal(summary?.max, 100);
    // Ten values: the median is the mean of the fifth and the sixth.
    assert.equal(summary?.median, 5.5);
    assert.deepEqual(summary?.outliers, [100]);
  });
});

describe("cleaning", () => {
  test("removes a column", () => {
    const table = parseCsv(SAMPLE);
    const cleaned = removeColumn(table, "region");
    assert.equal(cleaned.headers.includes("region"), false);
    assert.equal(cleaned.rows.length, table.rows.length);
  });

  test("removes duplicate rows", () => {
    const table = parseCsv(SAMPLE);
    const cleaned = removeDuplicateRows(table);
    assert.equal(cleaned.rows.length, 4);
  });

  test("fills missing values", () => {
    const table = parseCsv("a,b\n1,\n2,3\n");
    const filled = fillMissing(table, "b", "Unknown");
    assert.equal(filled.rows[0].b, "Unknown");
    assert.equal(filled.rows[1].b, "3");
  });

  test("converts numeric text to numbers", () => {
    const table = parseCsv("a,b\n1, 2 \n3,4\n");
    const coerced = coerceTypes(table);
    assert.equal(coerced.rows[0].a, 1);
    assert.equal(coerced.rows[0].b, 2);
  });

  test("filters rows", () => {
    const table = parseCsv(SAMPLE);
    const filtered = filterRows(table, (row) => row.region === "North East");
    assert.equal(filtered.rows.length, 2);
  });

  test("sorts numerically, not alphabetically", () => {
    const table = parseCsv("n\n10\n9\n100\n");
    const sorted = sortRows(table, "n", "asc");
    assert.deepEqual(
      sorted.rows.map((row) => row.n),
      ["9", "10", "100"]
    );
  });
});
