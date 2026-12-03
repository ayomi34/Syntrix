import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  parseCsvRows,
  inferColumnType,
  buildPreview,
  clampText,
} from "../src/lib/dataset-preview.ts";

/**
 * Tests for the dataset preview.
 *
 * The preview is what a member sees before downloading a file, so it has to
 * describe the file that is actually there. These tests use real CSV shapes —
 * quoted fields, embedded commas, escaped quotes, blank lines and mixed line
 * endings — because those are exactly the cases that break naive parsers.
 */

describe("parseCsvRows", () => {
  test("parses a simple file", () => {
    const rows = parseCsvRows("a,b\n1,2\n");
    assert.deepEqual(rows, [
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  test("keeps quoted commas inside a field", () => {
    const rows = parseCsvRows('name,note\nAde,"Lagos, Nigeria"\n');
    assert.deepEqual(rows[1], ["Ade", "Lagos, Nigeria"]);
  });

  test("unescapes doubled quotes", () => {
    const rows = parseCsvRows('quote\n"She said ""hello"""\n');
    assert.deepEqual(rows[1], ['She said "hello"']);
  });

  test("handles a field with an embedded newline", () => {
    const rows = parseCsvRows('a,b\n"line one\nline two",2\n');
    assert.deepEqual(rows[1], ["line one\nline two", "2"]);
  });

  test("handles CRLF line endings", () => {
    const rows = parseCsvRows("a,b\r\n1,2\r\n");
    assert.deepEqual(rows, [
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  test("keeps empty fields", () => {
    const rows = parseCsvRows("a,b,c\n1,,3\n");
    assert.deepEqual(rows[1], ["1", "", "3"]);
  });

  test("returns no rows for an empty document", () => {
    assert.deepEqual(parseCsvRows(""), []);
  });
});

describe("inferColumnType", () => {
  test("detects integers", () => {
    assert.equal(inferColumnType(["1", "2", "30"]), "integer");
  });

  test("detects decimals", () => {
    assert.equal(inferColumnType(["1.5", "2.25"]), "number");
  });

  test("detects booleans", () => {
    assert.equal(inferColumnType(["true", "false", "yes"]), "boolean");
  });

  test("detects dates", () => {
    assert.equal(inferColumnType(["2024-01-01", "2023-12-31"]), "date");
  });

  test("falls back to text for mixed content", () => {
    assert.equal(inferColumnType(["Lagos", "3", "Abuja"]), "text");
  });

  test("treats an all-empty column as text", () => {
    assert.equal(inferColumnType(["", ""]), "text");
  });
});

describe("buildPreview", () => {
  const csv = [
    "region,population,gdp",
    "Lagos,15388000,472600",
    "Abuja,3782000,254600",
    "Kano,13500000,197200",
  ].join("\n");

  test("reports every column with its type", () => {
    const preview = buildPreview(csv);
    assert.equal(preview.columns.length, 3);
    assert.equal(preview.columns[0].name, "region");
    assert.equal(preview.columns[0].type, "text");
    assert.equal(preview.columns[1].type, "integer");
    assert.equal(preview.columns[2].type, "integer");
  });

  test("counts the rows in the file", () => {
    const preview = buildPreview(csv);
    assert.equal(preview.totalRows, 3);
    assert.equal(preview.rows.length, 3);
  });

  test("computes real min, max and mean for a numeric column", () => {
    const preview = buildPreview(csv);
    const population = preview.columns[1];
    assert.equal(population.min, 3782000);
    assert.equal(population.max, 15388000);
    assert.equal(population.mean, 10890000);
  });

  test("counts missing values rather than guessing them away", () => {
    const preview = buildPreview("a,b\n1,\n2,3\n");
    assert.equal(preview.columns[1].missing, 1);
    assert.equal(preview.columns[1].distinct, 1);
  });

  test("counts distinct values", () => {
    const preview = buildPreview("region\nLagos\nLagos\nAbuja\n");
    assert.equal(preview.columns[0].distinct, 2);
  });

  test("returns an empty preview for an empty file", () => {
    const preview = buildPreview("");
    assert.equal(preview.columns.length, 0);
    assert.equal(preview.totalRows, 0);
  });

  test("keeps numeric cells as numbers in the preview table", () => {
    const preview = buildPreview(csv);
    assert.equal(typeof preview.rows[0][1], "number");
    assert.equal(preview.rows[0][0], "Lagos");
  });

  test("marks a short cell as missing rather than shifting the row", () => {
    const preview = buildPreview("a,b,c\n1,2\n");
    assert.equal(preview.rows[0].length, 3);
    assert.equal(preview.rows[0][2], null);
  });

  test("names an unnamed column instead of leaving it blank", () => {
    const preview = buildPreview("a,,c\n1,2,3\n");
    assert.equal(preview.columns[1].name, "column_2");
  });

  test("truncates the preview table but still reports the true row count", () => {
    const many = ["h"].concat(
      Array.from({ length: 200 }, (_, index) => String(index))
    ).join("\n");
    const preview = buildPreview(many);
    assert.equal(preview.totalRows, 200);
    assert.equal(preview.rows.length, 25);
    assert.equal(preview.truncated, true);
  });
});

describe("clampText", () => {
  test("leaves a small file alone", () => {
    const result = clampText("hello");
    assert.equal(result.text, "hello");
    assert.equal(result.truncated, false);
  });

  test("cuts a very large file and says so", () => {
    const result = clampText("x".repeat(9 * 1024 * 1024));
    assert.equal(result.truncated, true);
    assert.equal(result.text.length, 8 * 1024 * 1024);
  });
});
