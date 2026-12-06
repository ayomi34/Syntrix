import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { sourceInitials, sourceMark } from "../src/lib/source-marks.ts";
import { TRUSTED_SOURCES } from "../src/lib/constants.ts";

/**
 * Tests for the source logo marks.
 *
 * The marquee is fed publisher names from the database, so every name that
 * ships in TRUSTED_SOURCES must resolve, and unknown names must still produce
 * something readable rather than an empty tile.
 */

describe("sourceMark", () => {
  test("resolves every trusted publisher to a usable mark", () => {
    for (const name of TRUSTED_SOURCES) {
      const mark = sourceMark(name);
      assert.ok(mark.glyph.length > 0, `${name} has no glyph`);
      assert.ok(mark.glyph.length <= 4, `${name} glyph too long: ${mark.glyph}`);
      assert.ok(mark.name.length > 0, `${name} has no wordmark`);
      assert.equal(mark.full, name);
    }
  });

  test("keeps the acronym instead of the long official title", () => {
    const nbs = sourceMark("National Bureau of Statistics (NBS)");
    assert.equal(nbs.glyph, "NBS");
    assert.equal(nbs.name, "NBS");
    assert.equal(nbs.domain, "nigerianstat.gov.ng");

    assert.equal(sourceMark("World Bank").name, "World Bank");
  });

  test("falls back to initials for an unmapped publisher", () => {
    const mark = sourceMark("Federal Ministry of Health");
    assert.equal(mark.glyph, "FMH");
    assert.equal(mark.name, "Federal Ministry of Health");
    assert.equal(mark.domain, "");
  });
});

describe("sourceInitials", () => {
  test("skips connective words", () => {
    assert.equal(sourceInitials("Ministry of Finance and Budget"), "MFB");
  });

  test("caps at four letters", () => {
    assert.equal(sourceInitials("One Two Three Four Five Six"), "OTTF");
  });

  test("handles single words and punctuation", () => {
    assert.equal(sourceInitials("Reuters"), "REU");
    assert.equal(sourceInitials("  (Parenthetical)  "), "PAR");
  });
});
