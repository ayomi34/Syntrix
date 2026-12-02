/**
 * SYNTRIX evaluation engine — metric implementations.
 *
 * These pure functions are the single source of truth for competition scoring.
 * They run server-side inside the submission API and mirror the reference
 * Python implementation in /python/evaluation-service.
 */

export type MetricKey =
  | "rmse"
  | "mae"
  | "mse"
  | "mape"
  | "r2"
  | "accuracy"
  | "f1"
  | "auc";

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function rmse(yTrue: number[], yPred: number[]): number {
  const squared = yTrue.map((t, i) => (t - yPred[i]) ** 2);
  return Math.sqrt(mean(squared));
}

export function mae(yTrue: number[], yPred: number[]): number {
  return mean(yTrue.map((t, i) => Math.abs(t - yPred[i])));
}

export function mse(yTrue: number[], yPred: number[]): number {
  return mean(yTrue.map((t, i) => (t - yPred[i]) ** 2));
}

export function mape(yTrue: number[], yPred: number[]): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < yTrue.length; i++) {
    if (yTrue[i] === 0) continue;
    sum += Math.abs((yTrue[i] - yPred[i]) / yTrue[i]);
    n += 1;
  }
  if (n === 0) return Number.POSITIVE_INFINITY;
  return (sum / n) * 100;
}

export function r2(yTrue: number[], yPred: number[]): number {
  const meanTrue = mean(yTrue);
  const ssRes = yTrue.reduce((acc, t, i) => acc + (t - yPred[i]) ** 2, 0);
  const ssTot = yTrue.reduce((acc, t) => acc + (t - meanTrue) ** 2, 0);
  if (ssTot === 0) return 0;
  return 1 - ssRes / ssTot;
}

export function accuracy(yTrue: number[], yPred: number[]): number {
  let correct = 0;
  for (let i = 0; i < yTrue.length; i++) {
    if (yTrue[i] === yPred[i]) correct += 1;
  }
  return correct / yTrue.length;
}

export function f1Score(yTrue: number[], yPred: number[]): number {
  // Binary F1 on the positive class (label 1).
  let tp = 0;
  let fp = 0;
  let fn = 0;
  for (let i = 0; i < yTrue.length; i++) {
    const t = yTrue[i] === 1;
    const p = yPred[i] === 1;
    if (t && p) tp += 1;
    else if (!t && p) fp += 1;
    else if (t && !p) fn += 1;
  }
  if (tp === 0) return 0;
  const precision = tp / (tp + fp);
  const recall = tp / (tp + fn);
  return (2 * precision * recall) / (precision + recall);
}

/** AUC-ROC via the rank (trapezoidal) method. */
export function aucRoc(yTrue: number[], yPred: number[]): number {
  const pairs = yTrue.map((t, i) => ({ t, p: yPred[i] }));
  pairs.sort((a, b) => a.p - b.p);
  const positives = pairs.filter((x) => x.t === 1).length;
  const negatives = pairs.length - positives;
  if (positives === 0 || negatives === 0) return 0.5;

  // Assign average ranks for ties.
  const ranks = new Array<number>(pairs.length);
  let i = 0;
  while (i < pairs.length) {
    let j = i;
    while (j + 1 < pairs.length && pairs[j + 1].p === pairs[i].p) j += 1;
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) ranks[k] = avgRank;
    i = j + 1;
  }
  let rankSumPos = 0;
  for (let k = 0; k < pairs.length; k++) {
    if (pairs[k].t === 1) rankSumPos += ranks[k];
  }
  return (rankSumPos - (positives * (positives + 1)) / 2) / (positives * negatives);
}

export function computeScore(
  metric: MetricKey,
  yTrue: number[],
  yPred: number[]
): number {
  if (yTrue.length === 0) throw new Error("Empty ground truth.");
  if (yTrue.length !== yPred.length) {
    throw new Error(
      `Prediction count (${yPred.length}) does not match ground truth (${yTrue.length}).`
    );
  }
  switch (metric) {
    case "rmse":
      return rmse(yTrue, yPred);
    case "mae":
      return mae(yTrue, yPred);
    case "mse":
      return mse(yTrue, yPred);
    case "mape":
      return mape(yTrue, yPred);
    case "r2":
      return r2(yTrue, yPred);
    case "accuracy":
      return accuracy(yTrue, yPred);
    case "f1":
      return f1Score(yTrue, yPred);
    case "auc":
      return aucRoc(yTrue, yPred);
    default:
      throw new Error(`Unsupported evaluation metric: ${metric}`);
  }
}

/** Parse CSV text into rows of string cells (RFC4180-light). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field.trim());
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field.trim());
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else {
      field += char;
    }
  }
  row.push(field.trim());
  if (row.length > 1 || row[0] !== "") rows.push(row);
  return rows;
}

export type ParsedPredictions = {
  ids: string[];
  values: number[];
  errors: string[];
};

/**
 * Parse a submission/ground-truth CSV expecting columns:
 *   id, <target column>
 * Accepts "prediction", "target", "y_true", "score" or a single numeric
 * column as the value column.
 */
export function parsePredictionCsv(
  text: string,
  preferredColumn: string
): ParsedPredictions {
  const rows = parseCsv(text);
  const errors: string[] = [];
  if (rows.length < 2) {
    return { ids: [], values: [], errors: ["The file has no data rows."] };
  }
  const headers = rows[0].map((h) => h.toLowerCase());
  const idIndex = headers.findIndex((h) => ["id", "row_id", "index", "sn"].includes(h));
  let valueIndex = headers.findIndex((h) =>
    [preferredColumn, "prediction", "target", "y_true", "y_pred", "value", "score"].includes(h)
  );
  if (valueIndex === -1) {
    // Fall back to the first numeric-looking column that is not the id.
    valueIndex = headers.findIndex((_, idx) => idx !== idIndex);
  }
  if (valueIndex === -1) {
    return { ids: [], values: [], errors: ["No usable value column found in the file."] };
  }

  const ids: string[] = [];
  const values: number[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const id = idIndex >= 0 ? row[idIndex] : String(i);
    const raw = row[valueIndex];
    const value = Number(raw);
    if (raw === undefined || raw === "" || Number.isNaN(value)) {
      errors.push(`Row ${i + 1} has a missing or non-numeric value.`);
      if (errors.length > 5) break;
      continue;
    }
    ids.push(id);
    values.push(value);
  }
  return { ids, values, errors };
}
