/**
 * SYNTRIX — AI Lab dataset ingestion.
 *
 * Server-only: parses uploaded CSV/TSV/XLSX/XLS into the normalised table shape
 * used by the computation engine, profiles every column, and produces the
 * preview stored with the dataset record. Nothing here guesses values: a cell
 * that cannot be parsed keeps its raw text.
 */

import ExcelJS from "exceljs";
import {
  type CellValue,
  type ColumnProfile,
  type DataTable,
  coerceTypes,
  inferColumnKind,
  profileTable,
  toNumber,
} from "@/lib/analysis";
import { AI_DATASET_MAX_ROWS } from "@/lib/constants";
import type { AiDatasetColumn } from "@/lib/types";

export type ParsedDataset = {
  table: DataTable;
  truncated: boolean;
  rawRowCount: number;
  sheetName: string | null;
};

const MAX_COLUMNS = 200;
const MAX_CELL_LENGTH = 2000;

/** RFC-4180-style delimited text parser with a configurable delimiter. */
export function parseDelimited(text: string, delimiter = ","): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const matrix: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < source.length; i += 1) {
    const character = source[i];
    if (quoted) {
      if (character === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += character;
      }
      continue;
    }
    if (character === '"') {
      quoted = true;
    } else if (character === delimiter) {
      row.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && source[i + 1] === "\n") i += 1;
      row.push(field);
      matrix.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    matrix.push(row);
  }
  return matrix.filter((line) => line.some((cell) => cell.trim() !== ""));
}

function normaliseHeaders(matrix: string[][]): { headers: string[]; rows: string[][] } {
  const seen = new Map<string, number>();
  const rawHeaders = matrix[0] ?? [];
  const headers = rawHeaders.slice(0, MAX_COLUMNS).map((cell, index) => {
    const base = (cell ?? "").trim().slice(0, 120) || `column_${index + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
  const rows = matrix.slice(1).map((line) => headers.map((_, index) => (line[index] ?? "").slice(0, MAX_CELL_LENGTH)));
  return { headers, rows };
}

function matrixToTable(matrix: string[][]): DataTable {
  const { headers, rows } = normaliseHeaders(matrix);
  const table: DataTable = {
    headers,
    rows: rows.map((line) => {
      const record: Record<string, CellValue> = {};
      headers.forEach((header, index) => {
        record[header] = line[index] ?? null;
      });
      return record;
    }),
  };
  return coerceTypes(table);
}

function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    const rich = value as { text?: string; result?: unknown; richText?: { text: string }[] };
    if (Array.isArray(rich.richText)) return rich.richText.map((part) => part.text).join("");
    if (typeof rich.text === "string") return rich.text;
    if (rich.result !== undefined) return cellToString(rich.result as ExcelJS.CellValue);
    if (value instanceof Object && "formula" in (value as object)) return "";
    return "";
  }
  return String(value);
}

async function parseWorkbook(buffer: Buffer): Promise<{ matrix: string[][]; sheetName: string }> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheet = workbook.worksheets.find((candidate) => candidate.rowCount > 1) ?? workbook.worksheets[0];
  if (!sheet) throw new Error("The workbook has no worksheets.");

  const matrix: string[][] = [];
  const columnCount = Math.min(sheet.columnCount, MAX_COLUMNS);
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const values: string[] = [];
    for (let column = 1; column <= columnCount; column += 1) {
      values.push(cellToString(row.getCell(column).value).slice(0, MAX_CELL_LENGTH));
    }
    if (rowNumber === 1 || values.some((value) => value.trim() !== "")) matrix.push(values);
  });
  return { matrix, sheetName: sheet.name };
}

/** Minimal shape of the SheetJS fork used only for legacy BIFF (.xls) files. */
type LegacyWorkbook = {
  SheetNames: string[];
  Sheets: Record<string, unknown>;
};

type LegacyXlsx = {
  read: (data: Buffer, options: Record<string, unknown>) => LegacyWorkbook;
  utils: {
    sheet_to_json: (
      sheet: unknown,
      options: { header: 1; raw: boolean; defval: string; blankrows: boolean }
    ) => unknown[][];
  };
};

/**
 * Legacy `.xls` (BIFF) workbooks are not supported by ExcelJS. They are parsed
 * by `@e965/xlsx`, imported lazily so modern .xlsx uploads never load it.
 */
async function parseLegacyWorkbook(buffer: Buffer): Promise<{ matrix: string[][]; sheetName: string }> {
  const XLSX = (await import("@e965/xlsx")) as unknown as LegacyXlsx;
  const workbook = XLSX.read(buffer, {
    type: "buffer",
    cellDates: true,
    cellFormula: false,
    cellStyles: false,
    cellNF: false,
  });
  if (!workbook.SheetNames.length) throw new Error("The workbook has no worksheets.");

  let chosen: { sheetName: string; matrix: string[][] } | null = null;
  for (const sheetName of workbook.SheetNames.slice(0, 10)) {
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
      header: 1,
      raw: true,
      defval: "",
      blankrows: false,
    });
    const matrix = rows
      .slice(0, AI_DATASET_MAX_ROWS + 1)
      .map((row) =>
        row
          .slice(0, MAX_COLUMNS)
          .map((cell) => legacyCellToString(cell).slice(0, MAX_CELL_LENGTH))
      );
    if (!chosen || matrix.length > chosen.matrix.length) chosen = { sheetName, matrix };
    if (matrix.length > 1) break;
  }
  if (!chosen) throw new Error("The workbook has no worksheets.");
  return chosen;
}

function legacyCellToString(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  return String(value);
}

export async function parseDatasetFile(buffer: Buffer, fileName: string): Promise<ParsedDataset> {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  let matrix: string[][];
  let sheetName: string | null = null;

  if (extension === "xlsx") {
    const parsed = await parseWorkbook(buffer);
    matrix = parsed.matrix;
    sheetName = parsed.sheetName;
  } else if (extension === "xls") {
    const parsed = await parseLegacyWorkbook(buffer);
    matrix = parsed.matrix;
    sheetName = parsed.sheetName;
  } else {
    const text = buffer.toString("utf8");
    const delimiter = extension === "tsv" ? "\t" : extension === "txt" ? (text.split("\n")[0]?.includes("\t") ? "\t" : ",") : ",";
    matrix = parseDelimited(text, delimiter);
  }

  if (matrix.length === 0) throw new Error("The file contains no rows.");
  if (matrix[0].length < 1) throw new Error("The file has no columns.");

  const rawRowCount = Math.max(0, matrix.length - 1);
  const limited = matrix.length - 1 > AI_DATASET_MAX_ROWS
    ? matrix.slice(0, AI_DATASET_MAX_ROWS + 1)
    : matrix;
  const table = matrixToTable(limited);

  if (table.headers.length === 0) throw new Error("The file has no header row.");
  if (table.rows.length === 0) throw new Error("The file has a header but no data rows.");

  return {
    table,
    truncated: limited.length !== matrix.length,
    rawRowCount,
    sheetName,
  };
}

function toColumnProfile(profile: ColumnProfile): AiDatasetColumn {
  return {
    name: profile.name,
    kind: profile.kind,
    missing: profile.missing,
    missingShare: Number(profile.missingShare.toFixed(4)),
    unique: profile.unique,
    ...(profile.numeric
      ? {
          numeric: {
            min: profile.numeric.min,
            max: profile.numeric.max,
            mean: profile.numeric.mean,
            median: profile.numeric.median,
            stdDev: profile.numeric.stdDev,
            q1: profile.numeric.q1,
            q3: profile.numeric.q3,
            sum: profile.numeric.sum,
          },
        }
      : {}),
    ...(profile.categories ? { categories: profile.categories.slice(0, 8) } : {}),
  };
}

export function profileDataset(table: DataTable, previewRows = 25): {
  columns: AiDatasetColumn[];
  preview: Record<string, unknown>[];
  rowCount: number;
  columnCount: number;
  duplicateRows: number;
} {
  const profile = profileTable(table);
  return {
    columns: profile.columns.map(toColumnProfile),
    preview: table.rows.slice(0, previewRows),
    rowCount: profile.rowCount,
    columnCount: profile.columnCount,
    duplicateRows: profile.duplicateRows,
  };
}

/** Numeric values of a column with non-numeric cells dropped. */
export function numericColumn(table: DataTable, column: string): number[] {
  return table.rows
    .map((row) => toNumber(row[column] ?? null))
    .filter((value): value is number => value !== null && Number.isFinite(value));
}

export function columnKind(table: DataTable, column: string): string {
  return inferColumnKind(table.rows.map((row) => row[column] ?? null));
}

/** Compact schema description used in prompts. */
export function describeTableForPrompt(
  table: DataTable,
  meta: { name: string; rowCount: number; truncated?: boolean }
): string {
  const lines = [
    `Dataset: ${meta.name}`,
    `Rows available to the engine: ${table.rows.length}${meta.truncated ? ` (file holds ${meta.rowCount}; analysis uses the first ${table.rows.length})` : ""}`,
    `Columns (${table.headers.length}):`,
  ];
  for (const header of table.headers.slice(0, 200)) {
    const values = table.rows.map((row) => row[header] ?? null);
    const kind = inferColumnKind(values);
    const present = values.filter((value) => value !== null && value !== "").length;
    const unique = new Set(values.map((value) => String(value ?? ""))).size;
    const numeric = kind === "number" || kind === "integer";
    const sample = numeric
      ? values
          .map((value) => toNumber(value))
          .filter((value): value is number => value !== null)
          .slice(0, 3)
          .map((value) => (Number.isInteger(value) ? value : Number(value.toFixed(2))))
          .join(", ")
      : [...new Set(values.map((value) => String(value ?? "")).filter(Boolean))].slice(0, 3).join(" | ");
    lines.push(`- "${header}" (${kind}, ${present}/${values.length} present, ${unique} unique) e.g. ${sample}`);
  }
  return lines.join("\n");
}

/** CSV text handed to the sandbox (capped). */
export function tableToCsvText(table: DataTable, maxRows: number): string {
  const escape = (value: CellValue): string => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [table.headers.map(escape).join(",")];
  for (const row of table.rows.slice(0, maxRows)) {
    lines.push(table.headers.map((header) => escape(row[header] ?? null)).join(","));
  }
  return lines.join("\n");
}

/** Tables exported back to CSV for download. */
export function rowsToCsv(headers: string[], rows: Record<string, unknown>[]): string {
  const escape = (value: unknown): string => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [headers.map(escape).join(","), ...rows.map((row) => headers.map((header) => escape(row[header])).join(","))].join("\n");
}

/** Schema description from the stored column profile (no file download). */
export function describeStoredColumns(dataset: {
  name: string;
  row_count: number;
  columns: AiDatasetColumn[];
}): string {
  const lines = [
    `Dataset: ${dataset.name}`,
    `Rows: ${dataset.row_count} · Columns: ${dataset.columns.length}`,
  ];
  for (const column of dataset.columns.slice(0, 200)) {
    const sample = column.numeric
      ? `min ${column.numeric.min}, mean ${Number(column.numeric.mean.toFixed(2))}, max ${column.numeric.max}`
      : (column.categories ?? []).slice(0, 3).map((category) => category.value).join(" | ");
    lines.push(`- "${column.name}" (${column.kind}, ${column.missing} missing, ${column.unique} unique) ${sample}`);
  }
  return lines.join("\n");
}
