import { deflateRawSync } from "node:zlib";
import { parseCsvRows } from "@/lib/dataset-preview";
import { xlsxParts, type XlsxTable, type ZipPart } from "@/lib/xlsx-core";

/**
 * SYNTRIX — server-side dataset export formats.
 *
 * A dataset may be downloaded as CSV, JSON, XLSX or ZIP. The spreadsheet and
 * archive writers are implemented here rather than pulled in as dependencies:
 * both formats are simple containers, and writing them directly keeps the
 * dependency tree free of packages with known advisories.
 *
 * The browser has its own writer in `src/lib/zip.ts`; both produce the same
 * workbook because the XML parts come from `src/lib/xlsx-core.ts`.
 */

export type ExportRow = Record<string, string | number | boolean | null>;

export type CsvTable = {
  headers: string[];
  rows: ExportRow[];
};

/** Turn a CSV document into a header row plus objects. */
export function csvToTable(text: string): CsvTable {
  const matrix = parseCsvRows(text);
  if (matrix.length === 0) return { headers: [], rows: [] };
  const headers = matrix[0].map((cell, index) => cell.trim() || `column_${index + 1}`);
  const rows: ExportRow[] = [];
  for (const line of matrix.slice(1)) {
    if (line.length === 0) continue;
    const row: ExportRow = {};
    headers.forEach((header, index) => {
      row[header] = line[index] ?? "";
    });
    rows.push(row);
  }
  return { headers, rows };
}

/** Serialise a table as RFC 4180 CSV. */
export function tableToCsv(table: CsvTable): string {
  const escape = (value: unknown): string => {
    const text = value === null || value === undefined ? "" : String(value);
    if (/[",\n\r]/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  };
  const lines = [table.headers.map(escape).join(",")];
  for (const row of table.rows) {
    lines.push(table.headers.map((header) => escape(row[header])).join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}

/** Serialise a table as pretty-printed JSON. */
export function tableToJson(table: CsvTable): string {
  return `${JSON.stringify(table.rows, null, 2)}\n`;
}

/** Accept either an array of records or a single record. */
export function jsonToTable(value: unknown): CsvTable {
  const records = Array.isArray(value) ? value : [value];
  const headers = new Set<string>();
  for (const record of records) {
    if (record && typeof record === "object") {
      for (const key of Object.keys(record)) headers.add(key);
    }
  }
  const headerList = [...headers];
  const rows = records.map((record) => {
    const row: ExportRow = {};
    const source = (record ?? {}) as Record<string, unknown>;
    for (const header of headerList) {
      const cell = source[header];
      row[header] =
        cell === null || cell === undefined
          ? null
          : typeof cell === "object"
            ? JSON.stringify(cell)
            : (cell as string | number | boolean);
    }
    return row;
  });
  return { headers: headerList, rows };
}

// ─── ZIP container ───────────────────────────────────────────────────────

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Build a deflated ZIP archive from a set of parts. */
export function buildZip(parts: ZipPart[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;

  for (const part of parts) {
    const nameBuffer = Buffer.from(part.name, "utf8");
    const raw = Buffer.from(part.data);
    const compressed = deflateRawSync(raw);
    const checksum = crc32(raw);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuffer.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBuffer, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x21, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuffer.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuffer);

    offset += local.length + nameBuffer.length + compressed.length;
  }

  const centralBuffer = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries(parts), 8);
  end.writeUInt16LE(entries(parts), 10);
  end.writeUInt32LE(centralBuffer.length, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([...locals, centralBuffer, end]);
}

function entries(parts: ZipPart[]): number {
  return parts.length;
}

/** Write a table as a minimal, valid .xlsx workbook. */
export function tableToXlsx(table: CsvTable): Buffer {
  const parts = xlsxParts(table as XlsxTable);
  return buildZip(parts);
}

export type ExportFormat = "csv" | "json" | "xlsx" | "zip";

export const EXPORT_FORMATS: { key: ExportFormat; label: string; mediaType: string }[] = [
  { key: "csv", label: "CSV", mediaType: "text/csv; charset=utf-8" },
  { key: "json", label: "JSON", mediaType: "application/json; charset=utf-8" },
  {
    key: "xlsx",
    label: "Excel (XLSX)",
    mediaType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  },
  { key: "zip", label: "ZIP archive", mediaType: "application/zip" },
];

export function isExportFormat(value: string): value is ExportFormat {
  return EXPORT_FORMATS.some((format) => format.key === value);
}

/**
 * Convert a table into the requested export format.
 * ZIP holds both the CSV and the JSON rendition of the same data.
 */
export function renderExport(
  table: CsvTable,
  format: ExportFormat
): { body: Buffer | string; mediaType: string; extension: string } {
  switch (format) {
    case "json":
      return {
        body: tableToJson(table),
        mediaType: EXPORT_FORMATS[1].mediaType,
        extension: "json",
      };
    case "xlsx":
      return {
        body: tableToXlsx(table),
        mediaType: EXPORT_FORMATS[2].mediaType,
        extension: "xlsx",
      };
    case "zip":
      return {
        body: buildZip([
          { name: "data.csv", data: Buffer.from(tableToCsv(table), "utf8") },
          { name: "data.json", data: Buffer.from(tableToJson(table), "utf8") },
          { name: "README.txt", data: Buffer.from(readmeFor(table), "utf8") },
        ]),
        mediaType: EXPORT_FORMATS[3].mediaType,
        extension: "zip",
      };
    case "csv":
    default:
      return {
        body: tableToCsv(table),
        mediaType: EXPORT_FORMATS[0].mediaType,
        extension: "csv",
      };
  }
}

function readmeFor(table: CsvTable): string {
  return [
    "SYNTRIX dataset export",
    "",
    `Rows: ${table.rows.length}`,
    `Columns: ${table.headers.length}`,
    "",
    "Files: data.csv (comma separated), data.json (array of records).",
    "Licence and source attribution are recorded on the dataset page on SYNTRIX.",
    "",
  ].join("\n");
}
