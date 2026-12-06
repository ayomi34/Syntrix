/**
 * Logos for the data sources shown on the landing page.
 *
 * The marks live as image files in `public/sources` so the band can show the
 * agencies' real crests. Publisher names arrive from the database as free
 * text, so each one is matched to a logo by keyword and anything unmatched
 * simply drops out of the band rather than rendering a blank slot.
 */

export type SourceLogo = {
  /** Logo file name in `public/sources` (without extension). */
  key: string;
  /** Full publisher name, for the accessible label. */
  full: string;
  /** Text baked into the logo, used for the image width calculation. */
  alt: string;
};

const LOGOS: { key: string; match: string[]; alt: string }[] = [
  {
    key: "nbs",
    match: ["national bureau of statistics", "nbs"],
    alt: "National Bureau of Statistics",
  },
  {
    key: "cbn",
    match: ["central bank of nigeria", "cbn"],
    alt: "Central Bank of Nigeria",
  },
  {
    key: "npc",
    match: ["national population commission", "npc"],
    alt: "National Population Commission",
  },
  {
    key: "nimet",
    match: ["meteorological", "nimet"],
    alt: "Nigerian Meteorological Agency",
  },
  { key: "fao", match: ["food and agriculture organization", "fao"], alt: "FAO" },
  { key: "jamb", match: ["joint admissions", "jamb"], alt: "JAMB" },
  {
    key: "waec",
    match: ["west african examinations", "waec"],
    alt: "West African Examinations Council",
  },
  { key: "frsc", match: ["road safety", "frsc"], alt: "Federal Road Safety Corps" },
  { key: "unicef", match: ["unicef"], alt: "UNICEF" },
  { key: "worldbank", match: ["world bank"], alt: "World Bank" },
];

/** Every logo the band can show, in the order it appears. */
export const SOURCE_LOGOS: SourceLogo[] = LOGOS.map((logo) => ({
  key: logo.key,
  full: logo.alt,
  alt: logo.alt,
}));

/** Map a publisher name to its logo key, or null when we have no mark. */
export function sourceLogoKey(name: string): string | null {
  const needle = name.toLowerCase();
  for (const logo of LOGOS) {
    if (logo.match.some((token) => needle.includes(token))) return logo.key;
  }
  return null;
}

/** Resolve a publisher name to its logo, or null when we have no mark. */
export function sourceLogo(name: string): SourceLogo | null {
  const key = sourceLogoKey(name);
  if (!key) return null;
  const logo = LOGOS.find((entry) => entry.key === key)!;
  return { key, full: name, alt: logo.alt };
}
