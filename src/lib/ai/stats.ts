/**
 * SYNTRIX — statistical inference engine.
 *
 * Everything here is computed from the supplied observations. Distribution
 * functions are implemented directly (Lanczos log-gamma, regularised
 * incomplete beta/gamma) so p-values do not depend on a language model and do
 * not need a Python service to be online.
 *
 * Conventions:
 *   * two-tailed p-values unless the name says otherwise;
 *   * `null` means "not defined for this input" (too few rows, zero variance,
 *     singular design), never a fabricated number;
 *   * sample variance uses n-1.
 */

const EPSILON = 1e-12;

// ─── Distribution functions ─────────────────────────────────────────────────

const LANCZOS = [
  676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];

/** log Γ(x) for x > 0 (Lanczos approximation, g=7, n=9). */
export function logGamma(x: number): number {
  if (x < 0.5) {
    // Reflection: Γ(x)Γ(1-x) = π / sin(πx)
    return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  }
  const z = x - 1;
  let a = 0.99999999999980993;
  for (let i = 0; i < LANCZOS.length; i += 1) a += LANCZOS[i] / (z + i + 1);
  const t = z + LANCZOS.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Continued fraction for the incomplete beta function (Numerical Recipes 6.4). */
function betaContinuedFraction(a: number, b: number, x: number): number {
  const MAX_ITERATIONS = 300;
  const TINY = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAX_ITERATIONS; m += 1) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < 1e-12) break;
  }
  return h;
}

/** Regularised incomplete beta I_x(a, b). */
export function incompleteBeta(a: number, b: number, x: number): number {
  if (!(a > 0) || !(b > 0)) return Number.NaN;
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (front * betaContinuedFraction(a, b, x)) / a;
  }
  return 1 - (front * betaContinuedFraction(b, a, 1 - x)) / b;
}

/** Regularised lower incomplete gamma P(a, x). */
export function incompleteGamma(a: number, x: number): number {
  if (!(a > 0) || x < 0) return Number.NaN;
  if (x === 0) return 0;
  const gln = logGamma(a);
  if (x < a + 1) {
    let ap = a;
    let sum = 1 / a;
    let delta = sum;
    for (let n = 1; n <= 500; n += 1) {
      ap += 1;
      delta *= x / ap;
      sum += delta;
      if (Math.abs(delta) < Math.abs(sum) * 1e-14) break;
    }
    return sum * Math.exp(-x + a * Math.log(x) - gln);
  }
  // Continued fraction for Q(a, x)
  const TINY = 1e-30;
  let b = x + 1 - a;
  let c = 1 / TINY;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 500; i += 1) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < TINY) d = TINY;
    c = b + an / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < 1e-14) break;
  }
  const q = Math.exp(-x + a * Math.log(x) - gln) * h;
  return 1 - q;
}

export function normalCDF(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

/** Abramowitz & Stegun 7.1.26 error function (|error| < 1.5e-7). */
export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

export function tCDF(t: number, df: number): number {
  if (!(df > 0)) return Number.NaN;
  if (!Number.isFinite(t)) return t > 0 ? 1 : 0;
  const x = df / (df + t * t);
  const ib = incompleteBeta(df / 2, 0.5, x);
  return t >= 0 ? 1 - ib / 2 : ib / 2;
}

/** Two-tailed p-value for a t statistic. */
export function tTwoTailedP(t: number, df: number): number {
  if (!(df > 0) || !Number.isFinite(t)) return Number.NaN;
  return incompleteBeta(df / 2, 0.5, df / (df + t * t));
}

export function fCDF(f: number, df1: number, df2: number): number {
  if (!(df1 > 0) || !(df2 > 0) || f < 0) return Number.NaN;
  return incompleteBeta(df1 / 2, df2 / 2, (df1 * f) / (df1 * f + df2));
}

export function fUpperTailP(f: number, df1: number, df2: number): number {
  const cdf = fCDF(f, df1, df2);
  return Number.isNaN(cdf) ? Number.NaN : 1 - cdf;
}

export function chiSquareCDF(x: number, df: number): number {
  if (!(df > 0) || x < 0) return Number.NaN;
  return incompleteGamma(df / 2, x / 2);
}

export function chiSquareUpperTailP(x: number, df: number): number {
  const cdf = chiSquareCDF(x, df);
  return Number.isNaN(cdf) ? Number.NaN : 1 - cdf;
}

/** Inverse of the standard normal CDF (Acklam's algorithm, |error| < 1.2e-9). */
export function normalQuantile(p: number): number {
  if (p <= 0) return Number.NEGATIVE_INFINITY;
  if (p >= 1) return Number.POSITIVE_INFINITY;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const plow = 0.02425;
  if (p < plow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - plow) return -normalQuantile(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/** Student-t quantile by bisection on the CDF. */
export function tQuantile(p: number, df: number): number {
  if (!(df > 0) || p <= 0 || p >= 1) return Number.NaN;
  let low = -100;
  let high = 100;
  for (let i = 0; i < 200; i += 1) {
    const mid = (low + high) / 2;
    if (tCDF(mid, df) < p) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

// ─── Helpers ───────────────────────────────────────────────────────────────

function finite(values: number[]): number[] {
  return values.filter((value) => Number.isFinite(value));
}

function mean(values: number[]): number {
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function variance(values: number[]): number {
  if (values.length < 2) return Number.NaN;
  const m = mean(values);
  return values.reduce((total, value) => total + (value - m) ** 2, 0) / (values.length - 1);
}

function sortAscending(values: number[]): number[] {
  return [...values].sort((a, b) => a - b);
}

function quantileSorted(sorted: number[], fraction: number): number {
  if (sorted.length === 0) return Number.NaN;
  if (sorted.length === 1) return sorted[0];
  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

export function quantile(values: number[], fraction: number): number {
  return quantileSorted(sortAscending(finite(values)), fraction);
}

// ─── Descriptive statistics ────────────────────────────────────────────────

export type DescriptiveStats = {
  n: number;
  mean: number;
  median: number;
  mode: number[];
  standardDeviation: number;
  variance: number;
  standardError: number;
  min: number;
  max: number;
  range: number;
  q1: number;
  q3: number;
  iqr: number;
  skewness: number;
  kurtosis: number;
  coefficientOfVariation: number | null;
  sum: number;
};

export function describe(rawValues: number[]): DescriptiveStats | null {
  const values = finite(rawValues);
  if (values.length === 0) return null;
  const n = values.length;
  const m = mean(values);
  const sorted = sortAscending(values);
  const q1 = quantileSorted(sorted, 0.25);
  const q3 = quantileSorted(sorted, 0.75);
  const sd = n > 1 ? Math.sqrt(variance(values)) : 0;

  const frequencies = new Map<number, number>();
  for (const value of values) frequencies.set(value, (frequencies.get(value) ?? 0) + 1);
  const maxCount = Math.max(...frequencies.values());
  const mode = maxCount > 1
    ? [...frequencies.entries()].filter(([, count]) => count === maxCount).map(([value]) => value).sort((a, b) => a - b).slice(0, 5)
    : [];

  const m2 = values.reduce((total, value) => total + (value - m) ** 2, 0) / n;
  const m3 = values.reduce((total, value) => total + (value - m) ** 3, 0) / n;
  const m4 = values.reduce((total, value) => total + (value - m) ** 4, 0) / n;
  const skewness = m2 === 0 ? 0 : m3 / m2 ** 1.5;
  // Excess kurtosis (normal = 0)
  const kurtosis = m2 === 0 ? 0 : m4 / m2 ** 2 - 3;

  return {
    n,
    mean: m,
    median: quantileSorted(sorted, 0.5),
    mode,
    standardDeviation: sd,
    variance: n > 1 ? variance(values) : 0,
    standardError: n > 1 ? sd / Math.sqrt(n) : 0,
    min: sorted[0],
    max: sorted[n - 1],
    range: sorted[n - 1] - sorted[0],
    q1,
    q3,
    iqr: q3 - q1,
    skewness,
    kurtosis,
    coefficientOfVariation: m === 0 ? null : sd / Math.abs(m),
    sum: values.reduce((total, value) => total + value, 0),
  };
}

export function confidenceIntervalMean(values: number[], level = 0.95): { lower: number; upper: number; margin: number; level: number } | null {
  const stats = describe(values);
  if (!stats || stats.n < 2) return null;
  const alpha = 1 - level;
  const critical = tQuantile(1 - alpha / 2, stats.n - 1);
  const margin = critical * stats.standardError;
  return { lower: stats.mean - margin, upper: stats.mean + margin, margin, level };
}

// ─── T-tests ───────────────────────────────────────────────────────────────

export type TTestResult = {
  test: "independent_t" | "paired_t" | "welch_t";
  groups: [string, string];
  n: [number, number];
  mean: [number, number];
  meanDifference: number;
  standardDeviation: [number, number];
  statistic: number;
  df: number;
  pValue: number;
  confidenceInterval: { lower: number; upper: number; level: number } | null;
  cohensD: number | null;
  interpretation: string;
};

function formatP(p: number): string {
  if (!Number.isFinite(p)) return "undefined";
  return p < 0.001 ? "p < 0.001" : `p = ${p.toFixed(3)}`;
}

export function independentTTest(
  groupA: number[],
  groupB: number[],
  labels: [string, string],
  options: { equalVariance?: boolean; level?: number } = {}
): TTestResult | null {
  const a = finite(groupA);
  const b = finite(groupB);
  if (a.length < 2 || b.length < 2) return null;
  const varA = variance(a);
  const varB = variance(b);
  const meanA = mean(a);
  const meanB = mean(b);
  const equalVariance = options.equalVariance ?? false;
  const level = options.level ?? 0.95;

  let se: number;
  let df: number;
  if (equalVariance) {
    const pooled = ((a.length - 1) * varA + (b.length - 1) * varB) / (a.length + b.length - 2);
    se = Math.sqrt(pooled * (1 / a.length + 1 / b.length));
    df = a.length + b.length - 2;
  } else {
    se = Math.sqrt(varA / a.length + varB / b.length);
    const numerator = (varA / a.length + varB / b.length) ** 2;
    const denominator =
      (varA / a.length) ** 2 / (a.length - 1) + (varB / b.length) ** 2 / (b.length - 1);
    df = denominator === 0 ? a.length + b.length - 2 : numerator / denominator;
  }
  if (se === 0) return null;
  const statistic = (meanA - meanB) / se;
  const pValue = tTwoTailedP(statistic, df);
  const critical = tQuantile(1 - (1 - level) / 2, df);
  const pooledSd = Math.sqrt(((a.length - 1) * varA + (b.length - 1) * varB) / (a.length + b.length - 2));
  const difference = meanA - meanB;

  return {
    test: equalVariance ? "independent_t" : "welch_t",
    groups: labels,
    n: [a.length, b.length],
    mean: [meanA, meanB],
    meanDifference: difference,
    standardDeviation: [Math.sqrt(varA), Math.sqrt(varB)],
    statistic,
    df,
    pValue,
    confidenceInterval: {
      lower: difference - critical * se,
      upper: difference + critical * se,
      level,
    },
    cohensD: pooledSd === 0 ? null : difference / pooledSd,
    interpretation:
      pValue < 0.05
        ? `The difference between ${labels[0]} and ${labels[1]} is statistically significant at the 5% level (${formatP(pValue)}).`
        : `No statistically significant difference was detected between ${labels[0]} and ${labels[1]} (${formatP(pValue)}).`,
  };
}

export function pairedTTest(before: number[], after: number[], labels: [string, string] = ["before", "after"]): TTestResult | null {
  const n = Math.min(before.length, after.length);
  if (n < 2) return null;
  const differences: number[] = [];
  for (let i = 0; i < n; i += 1) {
    if (Number.isFinite(before[i]) && Number.isFinite(after[i])) differences.push(after[i] - before[i]);
  }
  if (differences.length < 2) return null;
  const stats = describe(differences);
  if (!stats || stats.standardError === 0) return null;
  const statistic = stats.mean / stats.standardError;
  const df = differences.length - 1;
  const pValue = tTwoTailedP(statistic, df);
  const critical = tQuantile(0.975, df);
  return {
    test: "paired_t",
    groups: labels,
    n: [differences.length, differences.length],
    mean: [mean(finite(before)), mean(finite(after))],
    meanDifference: stats.mean,
    standardDeviation: [stats.standardDeviation, stats.standardDeviation],
    statistic,
    df,
    pValue,
    confidenceInterval: {
      lower: stats.mean - critical * stats.standardError,
      upper: stats.mean + critical * stats.standardError,
      level: 0.95,
    },
    cohensD: stats.standardDeviation === 0 ? null : stats.mean / stats.standardDeviation,
    interpretation:
      pValue < 0.05
        ? `The mean change between ${labels[0]} and ${labels[1]} is statistically significant (${formatP(pValue)}).`
        : `The mean change between ${labels[0]} and ${labels[1]} is not statistically significant (${formatP(pValue)}).`,
  };
}

// ─── ANOVA ─────────────────────────────────────────────────────────────────

export type AnovaResult = {
  test: "one_way_anova";
  groups: { name: string; n: number; mean: number; standardDeviation: number }[];
  statistic: number;
  dfBetween: number;
  dfWithin: number;
  pValue: number;
  etaSquared: number;
  interpretation: string;
};

export function oneWayAnova(groups: { name: string; values: number[] }[]): AnovaResult | null {
  const cleaned = groups
    .map((group) => ({ name: group.name, values: finite(group.values) }))
    .filter((group) => group.values.length >= 2);
  if (cleaned.length < 2) return null;

  const all = cleaned.flatMap((group) => group.values);
  const grandMean = mean(all);
  let ssBetween = 0;
  let ssWithin = 0;
  for (const group of cleaned) {
    const groupMean = mean(group.values);
    ssBetween += group.values.length * (groupMean - grandMean) ** 2;
    for (const value of group.values) ssWithin += (value - groupMean) ** 2;
  }
  const dfBetween = cleaned.length - 1;
  const dfWithin = all.length - cleaned.length;
  if (dfWithin <= 0 || ssWithin === 0) return null;
  const msBetween = ssBetween / dfBetween;
  const msWithin = ssWithin / dfWithin;
  const statistic = msBetween / msWithin;
  const pValue = fUpperTailP(statistic, dfBetween, dfWithin);
  const total = ssBetween + ssWithin;

  return {
    test: "one_way_anova",
    groups: cleaned.map((group) => ({
      name: group.name,
      n: group.values.length,
      mean: mean(group.values),
      standardDeviation: Math.sqrt(variance(group.values)),
    })),
    statistic,
    dfBetween,
    dfWithin,
    pValue,
    etaSquared: total === 0 ? 0 : ssBetween / total,
    interpretation:
      pValue < 0.05
        ? `At least one group mean differs significantly (F(${dfBetween}, ${dfWithin}) = ${statistic.toFixed(2)}, ${formatP(pValue)}).`
        : `No significant difference among group means (F(${dfBetween}, ${dfWithin}) = ${statistic.toFixed(2)}, ${formatP(pValue)}).`,
  };
}

// ─── Chi-square ────────────────────────────────────────────────────────────

export type ChiSquareResult = {
  test: "chi_square_independence";
  statistic: number;
  df: number;
  pValue: number;
  cramersV: number;
  observed: number[][];
  expected: number[][];
  rowLabels: string[];
  columnLabels: string[];
  minExpected: number;
  assumptionWarning: string | null;
  interpretation: string;
};

export function chiSquareTest(
  observed: number[][],
  rowLabels: string[],
  columnLabels: string[]
): ChiSquareResult | null {
  if (observed.length < 2 || observed[0]?.length < 2) return null;
  const rowTotals = observed.map((row) => row.reduce((total, value) => total + value, 0));
  const columnTotals = observed[0].map((_, columnIndex) =>
    observed.reduce((total, row) => total + row[columnIndex], 0)
  );
  const grandTotal = rowTotals.reduce((total, value) => total + value, 0);
  if (grandTotal === 0) return null;

  const expected = observed.map((row, i) =>
    row.map((_, j) => (rowTotals[i] * columnTotals[j]) / grandTotal)
  );
  let statistic = 0;
  for (let i = 0; i < observed.length; i += 1) {
    for (let j = 0; j < observed[i].length; j += 1) {
      if (expected[i][j] > 0) statistic += (observed[i][j] - expected[i][j]) ** 2 / expected[i][j];
    }
  }
  const df = (observed.length - 1) * (observed[0].length - 1);
  const pValue = chiSquareUpperTailP(statistic, df);
  const minDimension = Math.min(observed.length - 1, observed[0].length - 1);
  const cramersV = Math.sqrt(statistic / (grandTotal * minDimension));
  const minExpected = Math.min(...expected.flat());

  return {
    test: "chi_square_independence",
    statistic,
    df,
    pValue,
    cramersV,
    observed,
    expected,
    rowLabels,
    columnLabels,
    minExpected,
    assumptionWarning:
      minExpected < 5
        ? `Expected count of ${minExpected.toFixed(2)} is below 5 in at least one cell; interpret the chi-square approximation with caution.`
        : null,
    interpretation:
      pValue < 0.05
        ? `The two categorical variables are associated (χ²(${df}) = ${statistic.toFixed(2)}, ${formatP(pValue)}).`
        : `No significant association was detected (χ²(${df}) = ${statistic.toFixed(2)}, ${formatP(pValue)}).`,
  };
}

export function crossTabulate(
  rows: Record<string, unknown>[],
  rowColumn: string,
  columnColumn: string,
  maxCategories = 12
): { observed: number[][]; rowLabels: string[]; columnLabels: string[]; skipped: number } {
  const rowValues = new Map<string, number>();
  const columnValues = new Map<string, number>();
  let skipped = 0;

  for (const row of rows) {
    const r = row[rowColumn];
    const c = row[columnColumn];
    if (r === null || r === undefined || r === "" || c === null || c === undefined || c === "") {
      skipped += 1;
      continue;
    }
    const rKey = String(r);
    const cKey = String(c);
    rowValues.set(rKey, (rowValues.get(rKey) ?? 0) + 1);
    columnValues.set(cKey, (columnValues.get(cKey) ?? 0) + 1);
  }

  const rowLabels = [...rowValues.entries()].sort((a, b) => b[1] - a[1]).slice(0, maxCategories).map(([key]) => key);
  const columnLabels = [...columnValues.entries()].sort((a, b) => b[1] - a[1]).slice(0, maxCategories).map(([key]) => key);
  const rowIndex = new Map(rowLabels.map((label, index) => [label, index]));
  const columnIndex = new Map(columnLabels.map((label, index) => [label, index]));
  const observed = rowLabels.map(() => columnLabels.map(() => 0));

  for (const row of rows) {
    const r = row[rowColumn];
    const c = row[columnColumn];
    if (r === null || r === undefined || r === "" || c === null || c === undefined || c === "") continue;
    const i = rowIndex.get(String(r));
    const j = columnIndex.get(String(c));
    if (i === undefined || j === undefined) continue;
    observed[i][j] += 1;
  }

  return { observed, rowLabels, columnLabels, skipped };
}

// ─── Correlation with inference ────────────────────────────────────────────

export type CorrelationResult = {
  variables: [string, string];
  r: number;
  n: number;
  statistic: number;
  df: number;
  pValue: number;
  confidenceInterval: { lower: number; upper: number; level: number };
  strength: string;
};

export function pearsonWithP(x: number[], y: number[], labels: [string, string]): CorrelationResult | null {
  const pairs: [number, number][] = [];
  for (let i = 0; i < Math.min(x.length, y.length); i += 1) {
    if (Number.isFinite(x[i]) && Number.isFinite(y[i])) pairs.push([x[i], y[i]]);
  }
  const n = pairs.length;
  if (n < 3) return null;
  const xs = pairs.map(([a]) => a);
  const ys = pairs.map(([, b]) => b);
  const mx = mean(xs);
  const my = mean(ys);
  const sx = Math.sqrt(xs.reduce((total, value) => total + (value - mx) ** 2, 0));
  const sy = Math.sqrt(ys.reduce((total, value) => total + (value - my) ** 2, 0));
  if (sx === 0 || sy === 0) return null;
  const r = pairs.reduce((total, [a, b]) => total + ((a - mx) / sx) * ((b - my) / sy), 0);
  const df = n - 2;
  const statistic = r * Math.sqrt(df / Math.max(EPSILON, 1 - r * r));
  const pValue = tTwoTailedP(statistic, df);
  const z = 0.5 * Math.log((1 + r) / (1 - r));
  const se = 1 / Math.sqrt(n - 3);
  const zCritical = 1.959963984540054;
  const lower = Math.tanh(z - zCritical * se);
  const upper = Math.tanh(z + zCritical * se);
  const magnitude = Math.abs(r);
  const strength =
    magnitude >= 0.7 ? "strong" : magnitude >= 0.4 ? "moderate" : magnitude >= 0.2 ? "weak" : "very weak";

  return {
    variables: labels,
    r,
    n,
    statistic,
    df,
    pValue,
    confidenceInterval: { lower, upper, level: 0.95 },
    strength,
  };
}

// ─── Linear regression ─────────────────────────────────────────────────────

export type RegressionCoefficient = {
  name: string;
  estimate: number;
  standardError: number;
  statistic: number;
  pValue: number;
  lower: number;
  upper: number;
  vif: number | null;
};

export type RegressionResult = {
  model: "ols";
  response: string;
  predictors: string[];
  n: number;
  coefficients: RegressionCoefficient[];
  rSquared: number;
  adjustedRSquared: number;
  residualStandardError: number;
  fStatistic: number;
  fPValue: number;
  dfModel: number;
  dfResidual: number;
  rmse: number;
  durbinWatson: number | null;
  warnings: string[];
  interpretation: string;
};

function matrixInverse(matrix: number[][]): number[][] | null {
  const n = matrix.length;
  const augmented = matrix.map((row, i) => [
    ...row.map((value) => value),
    ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  ]);
  for (let column = 0; column < n; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < n; row += 1) {
      if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column])) pivot = row;
    }
    if (Math.abs(augmented[pivot][column]) < 1e-10) return null;
    [augmented[column], augmented[pivot]] = [augmented[pivot], augmented[column]];
    const divisor = augmented[column][column];
    for (let j = 0; j < 2 * n; j += 1) augmented[column][j] /= divisor;
    for (let row = 0; row < n; row += 1) {
      if (row === column) continue;
      const factor = augmented[row][column];
      if (factor === 0) continue;
      for (let j = 0; j < 2 * n; j += 1) augmented[row][j] -= factor * augmented[column][j];
    }
  }
  return augmented.map((row) => row.slice(n));
}

export function linearRegression(
  response: number[],
  predictorValues: number[][],
  options: { responseName?: string; predictorNames?: string[]; computeVif?: boolean } = {}
): RegressionResult | null {
  const n = response.length;
  const k = predictorValues.length;
  if (k === 0 || n <= k + 1) return null;
  const names = options.predictorNames ?? predictorValues.map((_, index) => `x${index + 1}`);

  // Complete-case design matrix.
  const design: number[][] = [];
  const y: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const row = [1, ...predictorValues.map((values) => values[i])];
    if (row.every((value) => Number.isFinite(value)) && Number.isFinite(response[i])) {
      design.push(row);
      y.push(response[i]);
    }
  }
  const rows = design.length;
  if (rows <= k + 1) return null;

  const p = k + 1;
  const xtx: number[][] = Array.from({ length: p }, () => Array(p).fill(0));
  const xty: number[] = Array(p).fill(0);
  for (let i = 0; i < rows; i += 1) {
    for (let a = 0; a < p; a += 1) {
      xty[a] += design[i][a] * y[i];
      for (let b = 0; b < p; b += 1) xtx[a][b] += design[i][a] * design[i][b];
    }
  }
  const inverse = matrixInverse(xtx);
  if (!inverse) return null;
  const beta = inverse.map((row) => row.reduce((total, value, j) => total + value * xty[j], 0));

  const fitted = design.map((row) => row.reduce((total, value, j) => total + value * beta[j], 0));
  const residuals = y.map((value, i) => value - fitted[i]);
  const meanY = mean(y);
  const sse = residuals.reduce((total, value) => total + value ** 2, 0);
  const sst = y.reduce((total, value) => total + (value - meanY) ** 2, 0);
  const ssr = sst - sse;
  const dfResidual = rows - p;
  const dfModel = k;
  if (dfResidual <= 0 || sst === 0) return null;
  const sigmaSquared = sse / dfResidual;
  const sigma = Math.sqrt(sigmaSquared);
  const rSquared = ssr / sst;
  const adjustedRSquared = 1 - (1 - rSquared) * ((rows - 1) / dfResidual);
  const fStatistic = sigmaSquared === 0 ? Number.POSITIVE_INFINITY : ssr / dfModel / sigmaSquared;
  const fPValue = sigmaSquared === 0 ? 0 : fUpperTailP(fStatistic, dfModel, dfResidual);
  const critical = tQuantile(0.975, dfResidual);

  const warnings: string[] = [];
  if (rows < 30) warnings.push(`Only ${rows} complete rows; estimates are unstable.`);
  const durbinWatson =
    residuals.length > 1
      ? residuals.slice(1).reduce((total, value, i) => total + (value - residuals[i]) ** 2, 0) / sse
      : null;

  const coefficients: RegressionCoefficient[] = beta.map((estimate, index) => {
    const standardError = Math.sqrt(Math.max(0, sigmaSquared * inverse[index][index]));
    const statistic = standardError === 0 ? 0 : estimate / standardError;
    return {
      name: index === 0 ? "(Intercept)" : names[index - 1],
      estimate,
      standardError,
      statistic,
      pValue: tTwoTailedP(statistic, dfResidual),
      lower: estimate - critical * standardError,
      upper: estimate + critical * standardError,
      vif: null,
    };
  });

  if (options.computeVif !== false) {
    for (let j = 0; j < k; j += 1) {
      const others = predictorValues.filter((_, index) => index !== j);
      if (others.length === 0) {
        coefficients[j + 1].vif = 1;
        continue;
      }
      const auxiliary = linearRegression(predictorValues[j], others, { computeVif: false });
      coefficients[j + 1].vif = auxiliary ? 1 / Math.max(EPSILON, 1 - auxiliary.rSquared) : null;
      if (coefficients[j + 1].vif && (coefficients[j + 1].vif as number) > 10) {
        warnings.push(`${names[j]} has a VIF of ${(coefficients[j + 1].vif as number).toFixed(1)} — possible multicollinearity.`);
      }
    }
  }

  const significant = coefficients.filter((coefficient) => coefficient.name !== "(Intercept)" && coefficient.pValue < 0.05);
  return {
    model: "ols",
    response: options.responseName ?? "y",
    predictors: names,
    n: rows,
    coefficients,
    rSquared,
    adjustedRSquared,
    residualStandardError: sigma,
    fStatistic,
    fPValue,
    dfModel,
    dfResidual,
    rmse: Math.sqrt(sse / rows),
    durbinWatson,
    warnings,
    interpretation:
      `The model explains ${(rSquared * 100).toFixed(1)}% of the variance in ${options.responseName ?? "the response"} ` +
      `(F(${dfModel}, ${dfResidual}) = ${Number.isFinite(fStatistic) ? fStatistic.toFixed(2) : "∞"}, ${formatP(fPValue)}). ` +
      (significant.length > 0
        ? `Significant predictors at 5%: ${significant.map((coefficient) => coefficient.name).join(", ")}.`
        : "No predictor is statistically significant at the 5% level."),
  };
}

// ─── Normality and outliers ────────────────────────────────────────────────

export type NormalityResult = {
  test: "jarque_bera";
  statistic: number;
  df: number;
  pValue: number;
  skewness: number;
  kurtosis: number;
  n: number;
  interpretation: string;
};

export function jarqueBera(values: number[]): NormalityResult | null {
  const stats = describe(values);
  if (!stats || stats.n < 8) return null;
  const jb = (stats.n / 6) * (stats.skewness ** 2 + stats.kurtosis ** 2 / 4);
  const pValue = chiSquareUpperTailP(jb, 2);
  return {
    test: "jarque_bera",
    statistic: jb,
    df: 2,
    pValue,
    skewness: stats.skewness,
    kurtosis: stats.kurtosis,
    n: stats.n,
    interpretation:
      pValue < 0.05
        ? "The distribution departs significantly from normality; prefer non-parametric tests or transform the variable."
        : "No significant departure from normality was detected.",
  };
}

export type OutlierResult = {
  method: "iqr";
  lowerFence: number;
  upperFence: number;
  count: number;
  share: number;
  values: { index: number; value: number }[];
  statistics: DescriptiveStats | null;
};

export function outliersIqr(values: number[], limit = 200): OutlierResult | null {
  const stats = describe(values);
  if (!stats) return null;
  const lowerFence = stats.q1 - 1.5 * stats.iqr;
  const upperFence = stats.q3 + 1.5 * stats.iqr;
  const found: { index: number; value: number }[] = [];
  let count = 0;
  values.forEach((value, index) => {
    if (!Number.isFinite(value)) return;
    if (value < lowerFence || value > upperFence) {
      count += 1;
      if (found.length < limit) found.push({ index, value });
    }
  });
  return {
    method: "iqr",
    lowerFence,
    upperFence,
    count,
    share: stats.n === 0 ? 0 : count / stats.n,
    values: found,
    statistics: stats,
  };
}

// ─── Time series ───────────────────────────────────────────────────────────

export type TimeSeriesResult = {
  n: number;
  first: number;
  last: number;
  change: number;
  percentChange: number | null;
  mean: number;
  trendSlope: number;
  trendIntercept: number;
  rSquared: number;
  movingAverage: { index: number; value: number | null }[];
  points: { index: number; value: number }[];
};

export function timeSeries(values: number[], window = 3): TimeSeriesResult | null {
  const points = values
    .map((value, index) => ({ index, value }))
    .filter((point) => Number.isFinite(point.value));
  if (points.length < 3) return null;
  const ys = points.map((point) => point.value);
  const xs = points.map((_, index) => index);
  const regression = linearRegression(ys, [xs], { computeVif: false });
  const movingAverage = ys.map((_, index) => {
    if (index < window - 1) return { index, value: null };
    const slice = ys.slice(index - window + 1, index + 1);
    return { index, value: mean(slice) };
  });
  return {
    n: points.length,
    first: ys[0],
    last: ys[ys.length - 1],
    change: ys[ys.length - 1] - ys[0],
    percentChange: ys[0] === 0 ? null : ((ys[ys.length - 1] - ys[0]) / Math.abs(ys[0])) * 100,
    mean: mean(ys),
    trendSlope: regression ? regression.coefficients[1]?.estimate ?? 0 : 0,
    trendIntercept: regression ? regression.coefficients[0]?.estimate ?? 0 : 0,
    rSquared: regression?.rSquared ?? 0,
    movingAverage,
    points,
  };
}
