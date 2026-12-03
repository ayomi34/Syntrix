import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  csvToTable,
  isExportFormat,
  jsonToTable,
  renderExport,
  tableToCsv,
  tableToJson,
} from "../src/lib/export-formats.ts";
import { buildStoredZip } from "../src/lib/zip.ts";
import { xlsxParts } from "../src/lib/xlsx-core.ts";
import { parseCsv } from "../src/lib/analysis.ts";

/**
 * Tests for the export formats.
 *
 * A member and an API client must receive the same bytes, so the writers are
 * checked against the RFC 4180 rules and the ZIP container is checked
 * against its own signature bytes.
 */

const CSV = `state,population,region
Lagos,15388000,South West
Kano,13514000,North East`;

describe("csvToTable", () => {
  test("reads headers and rows", () => {
    const table = csvToTable(CSV);
    assert.deepEqual(table.headers, ["state", "population", "region"]);
    assert.equal(table.rows.length, 2);
    assert.equal(table.rows[0].state, "Lagos");
  });

  test("handles a file with only a header", () => {
    const table = csvToTable("a,b\n");
    assert.deepEqual(table.headers, ["a", "b"]);
    assert.equal(table.rows.length, 0);
  });

  test("handles an empty file", () => {
    const table = csvToTable("");
    assert.deepEqual(table.headers, []);
    assert.equal(table.rows.length, 0);
  });
});

describe("tableToCsv", () => {
  test("quotes fields that contain a comma", () => {
    const csv = tableToCsv({
      headers: ["name", "note"],
      rows: [{ name: "Ade", note: "Lagos, Nigeria" }],
    });
    assert.match(csv, /"Lagos, Nigeria"/);
  });

  test("doubles a quote inside a field", () => {
    const csv = tableToCsv({
      headers: ["quote"],
      rows: [{ quote: 'She said "yes"' }],
    });
    assert.match(csv, /"She said ""yes"""/);
  });

  test("ends every record with a line break", () => {
    const csv = tableToCsv({ headers: ["a"], rows: [{ a: 1 }] });
    assert.ok(csv.endsWith("\r\n"));
  });

  test("round-trips through the reader", () => {
    const original = csvToTable(CSV);
    const again = csvToTable(tableToCsv(original));
    assert.deepEqual(again.headers, original.headers);
    assert.deepEqual(again.rows, original.rows);
  });
});

describe("tableToJson", () => {
  test("produces an array of records", () => {
    const json = tableToJson(csvToTable(CSV));
    const parsed = JSON.parse(json);
    assert.ok(Array.isArray(parsed));
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].state, "Lagos");
  });
});

describe("jsonToTable", () => {
  test("accepts an array of records", () => {
    const table = jsonToTable([{ a: 1 }, { a: 2, b: 3 }]);
    assert.deepEqual(table.headers, ["a", "b"]);
    assert.equal(table.rows.length, 2);
    // A key that is absent is a missing value, not an empty string.
    assert.equal(table.rows[0].b, null);
  });

  test("accepts a single record", () => {
    const table = jsonToTable({ a: 1 });
    assert.equal(table.rows.length, 1);
    assert.equal(table.rows[0].a, 1);
  });

  test("serialises nested objects rather than dropping them", () => {
    const table = jsonToTable([{ meta: { year: 2023 } }]);
    assert.equal(table.rows[0].meta, '{"year":2023}');
  });
});

describe("renderExport", () => {
  const table = csvToTable(CSV);

  test("knows the four formats", () => {
    assert.ok(isExportFormat("csv"));
    assert.ok(isExportFormat("json"));
    assert.ok(isExportFormat("xlsx"));
    assert.ok(isExportFormat("zip"));
    assert.equal(isExportFormat("pdf"), false);
  });

  test("renders CSV", () => {
    const result = renderExport(table, "csv");
    assert.equal(result.extension, "csv");
    assert.ok(String(result.body).includes("Lagos"));
  });

  test("renders JSON", () => {
    const result = renderExport(table, "json");
    assert.equal(result.extension, "json");
    assert.ok(JSON.parse(String(result.body)).length === 2);
  });

  test("renders XLSX as a ZIP container", () => {
    const result = renderExport(table, "xlsx");
    assert.equal(result.extension, "xlsx");
    const buffer = result.body as Buffer;
    assert.equal(buffer.readUInt32LE(0), 0x04034b50);
  });

  test("renders ZIP with the data and a readme", () => {
    const result = renderExport(table, "zip");
    assert.equal(result.extension, "zip");
    const buffer = result.body as Buffer;
    assert.equal(buffer.readUInt32LE(0), 0x04034b50);
    assert.ok(buffer.includes("data.csv"));
    assert.ok(buffer.includes("data.json"));
    assert.ok(buffer.includes("README.txt"));
  });
});

describe("the browser ZIP writer", () => {
  test("writes a stored archive with the right signature", () => {
    const bytes = buildStoredZip([
      { name: "data.csv", data: new TextEncoder().encode("a,b\n1,2\n") },
    ]);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    assert.equal(view.getUint32(0, true), 0x04034b50);
    // The end-of-central-directory record closes the archive.
    assert.equal(view.getUint32(bytes.length - 22, true), 0x06054b50);
  });

  test("records the file name in the archive", () => {
    const bytes = buildStoredZip([
      { name: "hello.txt", data: new TextEncoder().encode("hi") },
    ]);
    const text = new TextDecoder().decode(bytes);
    assert.ok(text.includes("hello.txt"));
  });
});

describe("the spreadsheet parts", () => {
  test("produce the five parts of a workbook", () => {
    const parts = xlsxParts({
      headers: ["a", "b"],
      rows: [{ a: 1, b: "two" }],
    });
    assert.deepEqual(
      parts.map((part) => part.name),
      [
        "[Content_Types].xml",
        "_rels/.rels",
        "xl/workbook.xml",
        "xl/_rels/workbook.xml.rels",
        "xl/worksheets/sheet1.xml",
      ]
    );
  });

  test("escape a value that would break the XML", () => {
    const parts = xlsxParts({
      headers: ["note"],
      rows: [{ note: "a & b <c>" }],
    });
    const sheet = new TextDecoder().decode(
      parts.find((part) => part.name === "xl/worksheets/sheet1.xml")!.data
    );
    assert.ok(sheet.includes("a &amp; b &lt;c&gt;"));
  });
});

describe("the analysis parser and the export parser agree", () => {
  test("the same file produces the same table", () => {
    const fromAnalysis = parseCsv(CSV);
    const fromExport = csvToTable(CSV);
    assert.deepEqual(fromAnalysis.headers, fromExport.headers);
    assert.equal(fromAnalysis.rows.length, fromExport.rows.length);
  });
});
