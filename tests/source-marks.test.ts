import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { SOURCE_LOGOS, sourceLogo, sourceLogoKey } from "../src/lib/source-marks.ts";

/**
 * Tests for the source logos.
 *
 * The band shows ten image marks, so the things that can silently break are a
 * missing file on disk and a publisher that no longer maps to its mark.
 */

const SOURCES_DIR = join(process.cwd(), "public", "sources");

describe("SOURCE_LOGOS", () => {
  test("shows all ten agencies", () => {
    assert.equal(SOURCE_LOGOS.length, 10);
    assert.deepEqual(
      SOURCE_LOGOS.map((logo) => logo.key),
      ["nbs", "cbn", "npc", "nimet", "fao", "jamb", "waec", "frsc", "unicef", "worldbank"]
    );
  });

  test("every logo file exists on disk", () => {
    for (const logo of SOURCE_LOGOS) {
      const file = join(SOURCES_DIR, `${logo.key}.png`);
      assert.ok(existsSync(file), `missing logo file: ${file}`);
    }
  });

  test("no two logos share a key", () => {
    const keys = SOURCE_LOGOS.map((logo) => logo.key);
    assert.equal(new Set(keys).size, keys.length);
  });
});

describe("sourceLogo", () => {
  test("matches the official publisher names from the database", () => {
    assert.equal(sourceLogoKey("National Bureau of Statistics (NBS)"), "nbs");
    assert.equal(sourceLogoKey("Central Bank of Nigeria (CBN)"), "cbn");
    assert.equal(sourceLogoKey("National Population Commission (NPC)"), "npc");
    assert.equal(sourceLogoKey("Nigerian Meteorological Agency (NiMet)"), "nimet");
    assert.equal(sourceLogoKey("Federal Road Safety Corps (FRSC)"), "frsc");
    assert.equal(sourceLogoKey("World Bank"), "worldbank");
    assert.equal(sourceLogoKey("UNICEF"), "unicef");
  });

  test("matches bare acronyms and lower case", () => {
    assert.equal(sourceLogoKey("nbs"), "nbs");
    assert.equal(sourceLogoKey("JAMB"), "jamb");
    assert.equal(sourceLogoKey("West African Examinations Council"), "waec");
  });

  test("returns null for a publisher with no mark", () => {
    assert.equal(sourceLogo("Federal Ministry of Health"), null);
  });

  test("keeps the full name for the accessible label", () => {
    const logo = sourceLogo("Central Bank of Nigeria (CBN)");
    assert.ok(logo);
    assert.equal(logo.full, "Central Bank of Nigeria (CBN)");
    assert.equal(logo.key, "cbn");
  });
});
