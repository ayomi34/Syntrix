/**
 * Dataset preview: real column metadata and descriptive statistics.
 *
 * The preview is computed from the file that was actually uploaded, on the
 * server, so what a member sees in the preview table is what is in the file.
 * Nothing here is estimated or sampled from a seed list.
 *
 * CSV parsing follows RFC 4180 closely enough for real files: quoted fields,
 * escaped quotes (""), embedded newlines and both line endings.
 */

export type ColumnType = "number" | "integer" | "boolean" | "date" | "text";

export type ColumnStats = {
  name: string;
  type: ColumnType;
  missing: number;
  distinct: number;
  min: number | null;
  max: number | null;
  mean: number | null;
};

export type PreviewResult = {
  columns: ColumnStats[];
  rows: (string | number | null)[][];
  totalRows: number;
  sampledRows: number;
  truncated: boolean;
};

/** Rows read from the file. Enough for a preview without loading a huge file. */
const MAX_ROWS = 500;
/** Rows returned to the browser for the preview table. */
const PREVIEW_ROWS = 25;
/** Hard cap on how much of the file is read. */
const MAX_BYTES = 8 * 1024 * 1024;

/** Split one CSV document into rows of raw cells. */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;

  const pushField = () => {
    row.push(field);
    field = "";
  };
  const pushRow = () => {
    pushField();
    // Skip rows that are entirely empty (a trailing newline, for example).
    if (row.length > 1 || row[0] !== "") rows.push(row);
    row = [];
  };

  while (i < text.length) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += char;
      i += 1;
      continue;
    }

    if (char === '"' && field === "") {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (char === ",") {
      pushField();
      i += 1;
      continue;
    }
    if (char === "\r") {
      i += 1;
      continue;
    }
    if (char === "\n") {
      pushRow();
      i += 1;
      continue;
    }
    field += char;
    i += 1;
  }

  if (field !== "" || row.length > 0) pushRow();
  return rows;
}

const DATE_PATTERN = /^\d{4}-\d{2}(-\d{2})?([T ]\d{2}:\d{2}(:\d{2})?)?/;
const BOOLEAN_VALUES = new Set(["true", "false", "yes", "no", "0", "1"]);

/** Infer the type of a column from the values that are present. */
export function inferColumnType(values: string[]): ColumnType {
  const present = values.filter((v) => v !== "" && v !== null && v !== undefined);
  if (present.length === 0) return "text";

  const numeric = present.filter((v) => Number.isFinite(Number(v.replace(/[,\s]/g, ""))));
  if (numeric.length === present.length) {
    const allIntegers = present.every((v) => /^-?\d+$/.test(v.replace(/[,\s]/g, "")));
    return allIntegers ? "integer" : "number";
  }

  const booleans = present.filter((v) => BOOLEAN_VALUES.has(v.trim().toLowerCase()));
  if (booleans.length === present.length) return "boolean";

  const dates = present.filter((v) => DATE_PATTERN.test(v.trim()));
  if (dates.length === present.length) return "date";

  return "text";
}

function toNumber(value: string): number | null {
  const cleaned = value.replace(/[,\s]/g, "");
  if (cleaned === "") return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Compute column statistics and a preview table from raw CSV text.
 */
export function buildPreview(text: string): PreviewResult {
  const rows = parseCsvRows(text);
  if (rows.length === 0) {
    return { columns: [], rows: [], totalRows: 0, sampledRows: 0, truncated: false };
  }

  const header = rows[0].map((name, index) => {
    const trimmed = name.trim();
    return trimmed === "" ? `column_${index + 1}` : trimmed;
  });

  const body = rows.slice(1, MAX_ROWS + 1);
  const totalRows = rows.length - 1;

  const columns: ColumnStats[] = header.map((name, columnIndex) => {
    const raw = body.map((row) => row[columnIndex] ?? "");
    const type = inferColumnType(raw);
    const missing = raw.filter((value) => value.trim() === "").length;
    const distinct = new Set(raw.filter((value) => value.trim() !== "")).size;

    let min: number | null = null;
    let max: number | null = null;
    let mean: number | null = null;

    if (type === "number" || type === "integer") {
      const numbers = raw
        .map(toNumber)
        .filter((value): value is number => value !== null);
      if (numbers.length > 0) {
        min = Math.min(...numbers);
        max = Math.max(...numbers);
        mean = Math.round((numbers.reduce((sum, value) => sum + value, 0) / numbers.length) * 1000) / 1000;
      }
    }

    return { name, type, missing, distinct, min, max, mean };
  });

  const preview: (string | number | null)[][] = body.slice(0, PREVIEW_ROWS).map((row) =>
    header.map((_, columnIndex) => {
      const raw = (row[columnIndex] ?? "").trim();
      if (raw === "") return null;
      const type = columns[columnIndex].type;
      if (type === "number" || type === "integer") {
        const parsed = toNumber(raw);
        if (parsed !== null) return parsed;
      }
      return raw;
    })
  );

  return {
    columns,
    rows: preview,
    totalRows,
    sampledRows: body.length,
    // "Truncated" means the file holds more rows than the preview table
    // shows, so the interface can say so plainly.
    truncated: totalRows > preview.length,
  };
}

/** Read at most `limit` bytes of a text body. */
export function clampText(text: string): { text: string; truncated: boolean } {
  if (text.length <= MAX_BYTES) return { text, truncated: false };
  return { text: text.slice(0, MAX_BYTES), truncated: true };
}
