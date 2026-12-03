/**
 * SYNTRIX — dataset analysis engine.
 *
 * Pure functions that profile and transform a table of real rows. Every
 * number produced here is computed from the data itself; nothing is
 * estimated or sampled from a language model.
 *
 * The module is browser-safe: it is used by the Dataset Playground, by the
 * AI Lab's statistics surface and by the tests.
 */

export type CellValue = string | number | boolean | null;

export type DataTable = {
  headers: string[];
  rows: Record<string, CellValue>[];
};

export type ColumnKind = "number" | "integer" | "boolean" | "date" | "text";

export type CategoryCount = {
  value: string;
  count: number;
  share: number;
};

export type ColumnProfile = {
  name: string;
  kind: ColumnKind;
  count: number;
  missing: number;
  missingShare: number;
  unique: number;
  numeric?: {
    min: number;
    max: number;
    mean: number;
    median: number;
    stdDev: number;
    q1: number;
    q3: number;
    sum: number;
  };
  categories?: CategoryCount[];
};

export type TableProfile = {
  rowCount: number;
  columnCount: number;
  duplicateRows: number;
  columns: ColumnProfile[];
  memoryRows: number;
};

const DATE_PATTERN = /^\d{4}-\d{2}(-\d{2})?([T ]\d{2}:\d{2}(:\d{2})?)?/;
const BOOLEAN_VALUES = new Set(["true", "false", "yes", "no", "y", "n"]);

/** Classify a column by its values. */
export function inferColumnKind(values: CellValue[]): ColumnKind {
  const present = values.filter(
    (value) => value !== null && value !== undefined && value !== ""
  );
  if (present.length === 0) return "text";

  let numeric = 0;
  let integers = 0;
  let booleans = 0;
  let dates = 0;

  for (const value of present) {
    if (typeof value === "number") {
      numeric += 1;
      if (Number.isInteger(value)) integers += 1;
      continue;
    }
    if (typeof value === "boolean") {
      booleans += 1;
      continue;
    }
    const text = String(value).trim();
    if (text !== "" && Number.isFinite(Number(text))) {
      numeric += 1;
      if (/^-?\d+$/.test(text)) integers += 1;
    } else if (BOOLEAN_VALUES.has(text.toLowerCase())) {
      booleans += 1;
    } else if (DATE_PATTERN.test(text)) {
      dates += 1;
    }
  }

  const total = present.length;
  if (numeric / total >= 0.9) return integers === numeric ? "integer" : "number";
  if (booleans / total >= 0.9) return "boolean";
  if (dates / total >= 0.9) return "date";
  return "text";
}

/** Numeric view of a cell, or null when it is not a number. */
export function toNumber(value: CellValue): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "boolean") return value ? 1 : 0;
  const parsed = Number(String(value).trim());
  return Number.isFinite(parsed) ? parsed : null;
}

/** Median of a numeric list. */
export function median(values: number[]): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

/** Percentile using linear interpolation between ranked values. */
export function percentile(values: number[], fraction: number): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * fraction;
  const base = Math.floor(position);
  const rest = position - base;
  const next = sorted[base + 1];
  return next === undefined ? sorted[base] : sorted[base] + rest * (next - sorted[base]);
}

/** Sample standard deviation. */
export function standardDeviation(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance =
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

/** Profile a single column. */
export function profileColumn(name: string, values: CellValue[]): ColumnProfile {
  const kind = inferColumnKind(values);
  const present = values.filter(
    (value) => value !== null && value !== undefined && value !== ""
  );
  const missing = values.length - present.length;
  const unique = new Set(present.map((value) => String(value))).size;

  const profile: ColumnProfile = {
    name,
    kind,
    count: present.length,
    missing,
    missingShare: values.length === 0 ? 0 : missing / values.length,
    unique,
  };

  if (kind === "number" || kind === "integer") {
    const numbers = present
      .map(toNumber)
      .filter((value): value is number => value !== null);
    if (numbers.length > 0) {
      const sum = numbers.reduce((total, value) => total + value, 0);
      profile.numeric = {
        min: Math.min(...numbers),
        max: Math.max(...numbers),
        mean: sum / numbers.length,
        median: median(numbers),
        stdDev: standardDeviation(numbers),
        q1: percentile(numbers, 0.25),
        q3: percentile(numbers, 0.75),
        sum,
      };
    }
  }

  if (kind === "text" || kind === "boolean" || kind === "date") {
    const counts = new Map<string, number>();
    for (const value of present) {
      const key = String(value);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const categories = [...counts.entries()]
      .map(([value, count]) => ({
        value,
        count,
        share: present.length === 0 ? 0 : count / present.length,
      }))
      .sort((a, b) => b.count - a.count);
    profile.categories = categories.slice(0, 12);
  }

  return profile;
}

/** Profile a whole table: every column plus the duplicate-row count. */
export function profileTable(table: DataTable): TableProfile {
  const columns = table.headers.map((header) =>
    profileColumn(header, table.rows.map((row) => row[header] ?? null))
  );

  const seen = new Set<string>();
  let duplicateRows = 0;
  for (const row of table.rows) {
    const signature = table.headers.map((header) => String(row[header] ?? "")).join("");
    if (seen.has(signature)) duplicateRows += 1;
    else seen.add(signature);
  }

  return {
    rowCount: table.rows.length,
    columnCount: table.headers.length,
    duplicateRows,
    columns,
    memoryRows: table.rows.length,
  };
}

/** Pearson correlation between two aligned numeric series. */
export function pearsonCorrelation(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return Number.NaN;
  const meanX = xs.reduce((sum, value) => sum + value, 0) / n;
  const meanY = ys.reduce((sum, value) => sum + value, 0) / n;
  let numerator = 0;
  let sumSqX = 0;
  let sumSqY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    numerator += dx * dy;
    sumSqX += dx * dx;
    sumSqY += dy * dy;
  }
  if (sumSqX === 0 || sumSqY === 0) return Number.NaN;
  return numerator / Math.sqrt(sumSqX * sumSqY);
}

/** Spearman rank correlation. */
export function spearmanCorrelation(xs: number[], ys: number[]): number {
  return pearsonCorrelation(rank(xs), rank(ys));
}

function rank(values: number[]): number[] {
  const indexed = values.map((value, index) => ({ value, index }));
  indexed.sort((a, b) => a.value - b.value);
  const ranks = new Array<number>(values.length);
  let position = 0;
  while (position < indexed.length) {
    let end = position;
    while (
      end + 1 < indexed.length &&
      indexed[end + 1].value === indexed[position].value
    ) {
      end += 1;
    }
    const average = (position + end) / 2 + 1;
    for (let i = position; i <= end; i++) {
      ranks[indexed[i].index] = average;
    }
    position = end + 1;
  }
  return ranks;
}

/**
 * Correlation matrix across the numeric columns of a table.
 *
 * Pairs are formed row by row: a row contributes to a pair only when both
 * of its values are present, so two columns with gaps in different places
 * are still compared on the rows they actually share. The matrix is
 * therefore symmetric.
 *
 * A cell is null when the correlation cannot be computed — a column with no
 * variation, or fewer than two paired values — which is different from a
 * correlation of zero.
 */
export function correlationMatrix(
  table: DataTable,
  columns: string[]
): { columns: string[]; matrix: (number | null)[][] } {
  const series = columns.map((column) =>
    table.rows.map((row) => toNumber(row[column] ?? null))
  );

  const matrix = series.map((_, i) =>
    series.map((__, j) => {
      if (i === j) return 1;
      const xs: number[] = [];
      const ys: number[] = [];
      for (let row = 0; row < table.rows.length; row++) {
        const x = series[i][row];
        const y = series[j][row];
        if (x === null || x === undefined || y === null || y === undefined) continue;
        xs.push(x);
        ys.push(y);
      }
      const value = pearsonCorrelation(xs, ys);
      return Number.isFinite(value) ? value : null;
    })
  );

  return { columns, matrix };
}

/** A histogram over one numeric column. */
export function histogram(
  values: number[],
  bins = 10
): { binStart: number; binEnd: number; count: number }[] {
  const numbers = values.filter((value) => Number.isFinite(value));
  if (numbers.length === 0) return [];
  const min = Math.min(...numbers);
  const max = Math.max(...numbers);
  if (min === max) {
    return [{ binStart: min, binEnd: max, count: numbers.length }];
  }
  const width = (max - min) / bins;
  const buckets = new Array(bins).fill(0);
  for (const value of numbers) {
    const index = Math.min(bins - 1, Math.floor((value - min) / width));
    buckets[index] += 1;
  }
  return buckets.map((count, index) => ({
    binStart: min + index * width,
    binEnd: min + (index + 1) * width,
    count,
  }));
}

/** Five-number summary plus outliers, for a box plot. */
export function boxPlotSummary(values: number[]): {
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  outliers: number[];
} | null {
  const numbers = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (numbers.length === 0) return null;
  const q1 = percentile(numbers, 0.25);
  const q3 = percentile(numbers, 0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  return {
    min: numbers[0],
    q1,
    median: median(numbers),
    q3,
    max: numbers[numbers.length - 1],
    outliers: numbers.filter((value) => value < lowerFence || value > upperFence),
  };
}

/** Least-squares regression of y on x. */
export function linearRegression(
  xs: number[],
  ys: number[]
): { slope: number; intercept: number; r2: number } | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return null;
  const meanX = xs.reduce((sum, value) => sum + value, 0) / n;
  const meanY = ys.reduce((sum, value) => sum + value, 0) / n;
  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < n; i++) {
    numerator += (xs[i] - meanX) * (ys[i] - meanY);
    denominator += (xs[i] - meanX) ** 2;
  }
  if (denominator === 0) return null;
  const slope = numerator / denominator;
  const intercept = meanY - slope * meanX;
  const r = pearsonCorrelation(xs.slice(0, n), ys.slice(0, n));
  return { slope, intercept, r2: Number.isNaN(r) ? 0 : r * r };
}

// ─── Cleaning operations ─────────────────────────────────────────────────

export function renameColumn(
  table: DataTable,
  from: string,
  to: string
): DataTable {
  if (!table.headers.includes(from) || !to.trim()) return table;
  return {
    headers: table.headers.map((header) => (header === from ? to.trim() : header)),
    rows: table.rows.map((row) => {
      const next: Record<string, CellValue> = {};
      for (const header of table.headers) {
        next[header === from ? to.trim() : header] = row[header] ?? null;
      }
      return next;
    }),
  };
}

export function removeColumn(table: DataTable, column: string): DataTable {
  return {
    headers: table.headers.filter((header) => header !== column),
    rows: table.rows.map((row) => {
      const next: Record<string, CellValue> = {};
      for (const header of table.headers) {
        if (header === column) continue;
        next[header] = row[header] ?? null;
      }
      return next;
    }),
  };
}

export function removeRows(table: DataTable, rowIndexes: number[]): DataTable {
  const drop = new Set(rowIndexes);
  return {
    headers: table.headers,
    rows: table.rows.filter((_, index) => !drop.has(index)),
  };
}

export function keepRows(table: DataTable, rowIndexes: number[]): DataTable {
  const keep = new Set(rowIndexes);
  return {
    headers: table.headers,
    rows: table.rows.filter((_, index) => keep.has(index)),
  };
}

export function removeDuplicateRows(table: DataTable): DataTable {
  const seen = new Set<string>();
  const rows = table.rows.filter((row) => {
    const signature = table.headers.map((header) => String(row[header] ?? "")).join("");
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
  return { headers: table.headers, rows };
}

/** Trim surrounding whitespace and turn numeric text into numbers. */
export function coerceTypes(table: DataTable): DataTable {
  const kinds = new Map<string, ColumnKind>();
  for (const header of table.headers) {
    kinds.set(header, inferColumnKind(table.rows.map((row) => row[header] ?? null)));
  }
  return {
    headers: table.headers,
    rows: table.rows.map((row) => {
      const next: Record<string, CellValue> = {};
      for (const header of table.headers) {
        const value = row[header] ?? null;
        if (value === null) {
          next[header] = null;
          continue;
        }
        const kind = kinds.get(header);
        if (kind === "number" || kind === "integer") {
          const numeric = toNumber(typeof value === "string" ? value.trim() : value);
          next[header] = numeric === null ? (typeof value === "string" ? value.trim() : value) : numeric;
        } else if (typeof value === "string") {
          next[header] = value.trim();
        } else {
          next[header] = value;
        }
      }
      return next;
    }),
  };
}

/** Replace missing values in a column with a constant. */
export function fillMissing(
  table: DataTable,
  column: string,
  replacement: CellValue
): DataTable {
  return {
    headers: table.headers,
    rows: table.rows.map((row) => ({
      ...row,
      [column]:
        row[column] === null || row[column] === undefined || row[column] === ""
          ? replacement
          : row[column],
    })),
  };
}

/** Filter rows with a predicate over the row object. */
export function filterRows(
  table: DataTable,
  predicate: (row: Record<string, CellValue>) => boolean
): DataTable {
  return { headers: table.headers, rows: table.rows.filter(predicate) };
}

/** Sort rows by one column. */
export function sortRows(
  table: DataTable,
  column: string,
  direction: "asc" | "desc"
): DataTable {
  const factor = direction === "asc" ? 1 : -1;
  const rows = [...table.rows].sort((a, b) => {
    const left = a[column] ?? null;
    const right = b[column] ?? null;
    if (left === null && right === null) return 0;
    if (left === null) return 1;
    if (right === null) return -1;
    const leftNumber = toNumber(left);
    const rightNumber = toNumber(right);
    if (leftNumber !== null && rightNumber !== null) {
      return (leftNumber - rightNumber) * factor;
    }
    return String(left).localeCompare(String(right)) * factor;
  });
  return { headers: table.headers, rows };
}

/** Parse a CSV document into a table. */
export function parseCsv(text: string): DataTable {
  const matrix: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const character = text[i];
    if (quoted) {
      if (character === '"') {
        if (text[i + 1] === '"') {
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
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[i + 1] === "\n") i += 1;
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

  if (matrix.length === 0) return { headers: [], rows: [] };
  const headers = matrix[0].map((cell, index) => cell.trim() || `column_${index + 1}`);
  const rows = matrix.slice(1)
    .filter((line) => line.some((cell) => cell.trim() !== ""))
    .map((line) => {
      const record: Record<string, CellValue> = {};
      headers.forEach((header, index) => {
        record[header] = line[index] ?? "";
      });
      return record;
    });

  return { headers, rows };
}

/** A stable, human-readable sample of the table for a prompt or report. */
export function sampleTable(table: DataTable, rows = 5): string {
  const header = table.headers.join(", ");
  const lines = table.rows
    .slice(0, rows)
    .map((row) => table.headers.map((column) => String(row[column] ?? "")).join(", "));
  return [`columns: ${header}`, ...lines].join("\n");
}
