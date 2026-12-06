/**
 * Wordmarks for the data sources on the landing page.
 *
 * Rather than borrowing agency crests, each publisher is set as a typographic
 * wordmark — the way a masthead or a logo band works. The mark is the
 * publisher's own name, arranged with the weight, casing, tracking and
 * lettering treatment that suits it, plus a rule or accent drawn from the
 * brand palette.
 *
 * Styles:
 *  - `bold`   tight, heavy sentence case (World Bank, UNICEF)
 *  - `track`  small caps with wide tracking (WHO, DHS)
 *  - `stack`  two-line stacked lockup for long institutional names
 *  - `mono`   condensed uppercase for abbreviations (NBS, CBN, NERC)
 */

export type WordmarkStyle = "bold" | "track" | "stack" | "mono";

export type SourceWordmark = {
  /** Name as it should be set, line by line. */
  lines: string[];
  style: WordmarkStyle;
  /** Full publisher name for the accessible label. */
  full: string;
  /** Official site, used for the link target. */
  domain: string;
  /** Optional short qualifier printed under the mark. */
  note?: string;
};

const MARKS: Record<string, Omit<SourceWordmark, "full">> = {
  "National Bureau of Statistics (NBS)": {
    lines: ["NBS"],
    style: "mono",
    domain: "nigerianstat.gov.ng",
    note: "Statistics",
  },
  "Central Bank of Nigeria (CBN)": {
    lines: ["CBN"],
    style: "mono",
    domain: "cbn.gov.ng",
    note: "Central Bank",
  },
  "National Population Commission (NPC)": {
    lines: ["NPC"],
    style: "mono",
    domain: "nationalpopulation.gov.ng",
    note: "Population",
  },
  "Nigerian Meteorological Agency (NiMet)": {
    lines: ["NiMet"],
    style: "bold",
    domain: "nimet.gov.ng",
    note: "Meteorology",
  },
  "Federal Ministry of Agriculture and Food Security": {
    lines: ["Agriculture", "& Food Security"],
    style: "stack",
    domain: "fmard.gov.ng",
    note: "Federal Ministry",
  },
  "Tertiary Education Trust Fund (TETFund)": {
    lines: ["TETFund"],
    style: "bold",
    domain: "tetfund.gov.ng",
    note: "Education Trust",
  },
  "Universal Basic Education Commission (UBEC)": {
    lines: ["UBEC"],
    style: "mono",
    domain: "ubec.gov.ng",
    note: "Basic Education",
  },
  "Nigerian Communications Commission (NCC)": {
    lines: ["NCC"],
    style: "mono",
    domain: "ncc.gov.ng",
    note: "Communications",
  },
  "Nigerian Electricity Regulatory Commission (NERC)": {
    lines: ["NERC"],
    style: "mono",
    domain: "nerc.gov.ng",
    note: "Electricity",
  },
  "Federal Road Safety Corps (FRSC)": {
    lines: ["FRSC"],
    style: "mono",
    domain: "frsc.gov.ng",
    note: "Road Safety",
  },
  "Nigerian Upstream Petroleum Regulatory Commission (NUPRC)": {
    lines: ["NUPRC"],
    style: "mono",
    domain: "nuprc.gov.ng",
    note: "Petroleum",
  },
  "National Emergency Management Agency (NEMA)": {
    lines: ["NEMA"],
    style: "mono",
    domain: "nema.gov.ng",
    note: "Emergency",
  },
  "World Bank": {
    lines: ["World Bank"],
    style: "bold",
    domain: "worldbank.org",
  },
  UNICEF: { lines: ["UNICEF"], style: "bold", domain: "unicef.org" },
  "World Health Organization (WHO)": {
    lines: ["WHO"],
    style: "track",
    domain: "who.int",
    note: "Health",
  },
  "Demographic and Health Surveys (DHS) Program": {
    lines: ["DHS", "Program"],
    style: "track",
    domain: "dhsprogram.com",
  },
  "Food and Agriculture Organization (FAO)": {
    lines: ["FAO"],
    style: "track",
    domain: "fao.org",
    note: "Food & Agriculture",
  },
};

const STOPWORDS = new Set(["of", "and", "the", "for", "in", "on"]);

/**
 * Initials for a publisher we have no wordmark for: the first letter of each
 * significant word. "Federal Ministry of Health" → "FMH".
 */
export function sourceInitials(name: string): string {
  const words = name
    .replace(/\([^)]*\)/g, " ")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .filter((word) => !STOPWORDS.has(word.toLowerCase()));

  if (words.length === 0) {
    const compact = name.replace(/[^A-Za-z0-9]/g, "");
    return compact ? compact.slice(0, 3).toUpperCase() : "•";
  }
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words
    .slice(0, 4)
    .map((word) => word[0].toUpperCase())
    .join("");
}

/**
 * Resolve a publisher name to its wordmark. Unknown names are set in the
 * monogram style with derived initials, so a new source never leaves a gap in
 * the band — it just gets a plainer mark until someone gives it a real one.
 */
export function sourceWordmark(name: string): SourceWordmark {
  const known = MARKS[name];
  if (known) return { ...known, full: name };

  return {
    lines: [sourceInitials(name)],
    style: "mono",
    full: name,
    domain: "",
  };
}

/** Everything the band can show, in a stable order. */
export function knownWordmarks(): string[] {
  return Object.keys(MARKS);
}
