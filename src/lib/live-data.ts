/**
 * Live Nigerian indicators for the landing page.
 *
 * Sources are free and keyless so the page needs no secret to stay current:
 *  • World Bank Open Data — annual macro series (GDP, growth, inflation,
 *    population, unemployment). No key, no attribution requirement beyond credit.
 *  • ExchangeRate-API open endpoint — daily USD → NGN reference rate.
 *
 * Every fetch is wrapped so a slow or blocked upstream degrades to "no tile"
 * rather than a broken landing page, and results are cached for an hour with
 * Next's data cache (`revalidate`), which keeps the page fast and the upstreams
 * polite. Values are never invented: if a source has no figure, the tile is
 * simply omitted.
 */

export type LiveMetric = {
  key: string;
  label: string;
  value: string;
  /** Raw number, used for the trend calculation only. */
  raw: number;
  period: string;
  source: string;
  sourceUrl: string;
  /** Percentage change against the previous reading, when one is available. */
  changePct: number | null;
  /** True when a rise is good news (GDP growth) rather than bad (inflation). */
  higherIsBetter: boolean;
  hint?: string;
};

const REVALIDATE = 60 * 60; // one hour

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, {
      next: { revalidate: REVALIDATE },
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

type WorldBankRow = { date: string; value: number | null };
type WorldBankResponse = [
  { lastupdated?: string; page?: number },
  WorldBankRow[] | { message?: unknown } | null,
];

/**
 * Turns a World Bank payload into a newest-first series.
 *
 * The API returns newest first and includes years whose value is null; those
 * are skipped rather than read as zero, and an error payload (a message object
 * instead of rows) yields an empty series.
 */
export function parseWorldBankSeries(
  payload: unknown
): { year: number; value: number }[] {
  if (!Array.isArray(payload) || !Array.isArray(payload[1])) return [];
  return (payload[1] as WorldBankRow[])
    .filter(
      (row) =>
        row &&
        typeof row.value === "number" &&
        Number.isFinite(row.value) &&
        Number.isFinite(Number(row.date))
    )
    .map((row) => ({ year: Number(row.date), value: row.value as number }));
}

/** Fetch a World Bank indicator for Nigeria as a newest-first series. */
async function worldBankSeries(code: string) {
  const url =
    `https://api.worldbank.org/v2/country/NGA/indicator/${code}` +
    `?format=json&per_page=20&date=2010:${new Date().getFullYear()}`;
  return parseWorldBankSeries(await fetchJson<WorldBankResponse>(url));
}

/* ── Formatting ───────────────────────────────────────────────────────── */

function compactUsd(value: number): string {
  if (value >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (value >= 1e9) return `$${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  return `$${value.toLocaleString("en-NG", { maximumFractionDigits: 0 })}`;
}

function compactPeople(value: number): string {
  if (value >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
  return value.toLocaleString("en-NG");
}

function percent(value: number): string {
  return `${value.toFixed(1)}%`;
}

function change(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) {
    return null;
  }
  return ((current - previous) / Math.abs(previous)) * 100;
}

function seriesMetric({
  key,
  label,
  series,
  format,
  source,
  higherIsBetter,
}: {
  key: string;
  label: string;
  series: { year: number; value: number }[];
  format: (value: number) => string;
  source: string;
  higherIsBetter: boolean;
}): LiveMetric | null {
  const [latest, previous] = series;
  if (!latest) return null;
  return {
    key,
    label,
    value: format(latest.value),
    raw: latest.value,
    period: String(latest.year),
    source,
    sourceUrl: "https://data.worldbank.org/country/nigeria",
    changePct: previous ? change(latest.value, previous.value) : null,
    higherIsBetter,
  };
}

/* ── Exchange rate ────────────────────────────────────────────────────── */

type ExchangeResponse = {
  result?: string;
  time_last_update_utc?: string;
  rates?: Record<string, number>;
};

/** Read the naira tile out of an ExchangeRate-API payload. */
export function parseExchangeRate(payload: unknown): LiveMetric | null {
  if (!payload || typeof payload !== "object") return null;
  const data = payload as ExchangeResponse;
  const rate = data.rates?.NGN;
  if (data.result !== "success" || typeof rate !== "number") return null;
  return {
    key: "fx",
    label: "US dollar in naira",
    value: `₦${rate.toLocaleString("en-NG", { maximumFractionDigits: 2 })}`,
    raw: rate,
    period: data.time_last_update_utc
      ? new Date(data.time_last_update_utc).toLocaleDateString("en-NG", {
          day: "2-digit",
          month: "short",
          timeZone: "UTC",
        })
      : "Today",
    source: "ExchangeRate-API",
    sourceUrl: "https://www.exchangerate-api.com",
    changePct: null,
    higherIsBetter: false,
    hint: "per $1",
  };
}

async function nairaRate(): Promise<LiveMetric | null> {
  return parseExchangeRate(
    await fetchJson<ExchangeResponse>("https://open.er-api.com/v6/latest/USD")
  );
}

/* ── Public API ───────────────────────────────────────────────────────── */

/**
 * The landing-page snapshot. Resolves to only the metrics that actually have a
 * value, in a fixed display order, so the band is stable across renders.
 */
export async function getNigeriaSnapshot(): Promise<LiveMetric[]> {
  const [gdp, growth, inflation, population, unemployment, fx] = await Promise.all([
    worldBankSeries("NY.GDP.MKTP.CD"),
    worldBankSeries("NY.GDP.MKTP.KD.ZG"),
    worldBankSeries("FP.CPI.TOTL.ZG"),
    worldBankSeries("SP.POP.TOTL"),
    worldBankSeries("SL.UEM.TOTL.ZS"),
    nairaRate(),
  ]);

  const metrics: (LiveMetric | null)[] = [
    seriesMetric({
      key: "gdp",
      label: "Gross domestic product",
      series: gdp,
      format: compactUsd,
      source: "World Bank",
      higherIsBetter: true,
    }),
    seriesMetric({
      key: "growth",
      label: "GDP growth",
      series: growth,
      format: percent,
      source: "World Bank",
      higherIsBetter: true,
    }),
    seriesMetric({
      key: "inflation",
      label: "Inflation",
      series: inflation,
      format: percent,
      source: "World Bank",
      higherIsBetter: false,
    }),
    seriesMetric({
      key: "population",
      label: "Population",
      series: population,
      format: compactPeople,
      source: "World Bank",
      higherIsBetter: true,
    }),
    seriesMetric({
      key: "unemployment",
      label: "Unemployment",
      series: unemployment,
      format: percent,
      source: "World Bank",
      higherIsBetter: false,
    }),
    fx,
  ];

  return metrics.filter((metric): metric is LiveMetric => metric !== null);
}
