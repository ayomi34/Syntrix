/**
 * Brand marks for the data sources shown on the landing page.
 *
 * Each publisher gets a short wordmark (what fits in a logo band) and a
 * monogram (what fills the tile next to it). Names that arrive from the
 * database are free text, so anything unmapped falls back to initials derived
 * from the name rather than breaking the row.
 */

export type SourceMark = {
  /** 1–3 character monogram for the tile. */
  glyph: string;
  /** Short wordmark shown beside the tile. */
  name: string;
  /** Full publisher name, for the accessible label. */
  full: string;
  /** Official site, used as the link target. */
  domain: string;
};

const MARKS: Record<string, Omit<SourceMark, "full">> = {
  "National Bureau of Statistics (NBS)": {
    glyph: "NBS",
    name: "NBS",
    domain: "nigerianstat.gov.ng",
  },
  "Central Bank of Nigeria (CBN)": {
    glyph: "CBN",
    name: "CBN",
    domain: "cbn.gov.ng",
  },
  "National Population Commission (NPC)": {
    glyph: "NPC",
    name: "NPC",
    domain: "nationalpopulation.gov.ng",
  },
  "Nigerian Meteorological Agency (NiMet)": {
    glyph: "NM",
    name: "NiMet",
    domain: "nimet.gov.ng",
  },
  "Federal Ministry of Agriculture and Food Security": {
    glyph: "FMA",
    name: "Agriculture",
    domain: "fmard.gov.ng",
  },
  "Tertiary Education Trust Fund (TETFund)": {
    glyph: "TET",
    name: "TETFund",
    domain: "tetfund.gov.ng",
  },
  "Universal Basic Education Commission (UBEC)": {
    glyph: "UBEC",
    name: "UBEC",
    domain: "ubec.gov.ng",
  },
  "Nigerian Communications Commission (NCC)": {
    glyph: "NCC",
    name: "NCC",
    domain: "ncc.gov.ng",
  },
  "Nigerian Electricity Regulatory Commission (NERC)": {
    glyph: "NERC",
    name: "NERC",
    domain: "nerc.gov.ng",
  },
  "Federal Road Safety Corps (FRSC)": {
    glyph: "FRSC",
    name: "FRSC",
    domain: "frsc.gov.ng",
  },
  "Nigerian Upstream Petroleum Regulatory Commission (NUPRC)": {
    glyph: "NP",
    name: "NUPRC",
    domain: "nuprc.gov.ng",
  },
  "National Emergency Management Agency (NEMA)": {
    glyph: "NEMA",
    name: "NEMA",
    domain: "nema.gov.ng",
  },
  "World Bank": { glyph: "WB", name: "World Bank", domain: "worldbank.org" },
  UNICEF: { glyph: "UN", name: "UNICEF", domain: "unicef.org" },
  "World Health Organization (WHO)": {
    glyph: "WHO",
    name: "WHO",
    domain: "who.int",
  },
  "Demographic and Health Surveys (DHS) Program": {
    glyph: "DHS",
    name: "DHS",
    domain: "dhsprogram.com",
  },
  "Food and Agriculture Organization (FAO)": {
    glyph: "FAO",
    name: "FAO",
    domain: "fao.org",
  },
};

/** Words that carry no identity in an acronym. */
const STOPWORDS = new Set(["of", "and", "the", "for", "in", "on"]);

/**
 * Initials for a publisher we have no mark for: the first letter of each
 * significant word, longest form first. "Federal Ministry of Health" → "FMH".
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

/** Resolve a publisher name to its mark, falling back to derived initials. */
export function sourceMark(name: string): SourceMark {
  const known = MARKS[name];
  if (known) return { ...known, full: name };

  return {
    glyph: sourceInitials(name),
    name,
    full: name,
    domain: "",
  };
}
