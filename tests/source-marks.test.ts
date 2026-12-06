import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { sourceInitials, sourceWordmark, knownWordmarks } from "../src/lib/source-marks.ts";
import { TRUSTED_SOURCES } from "../src/lib/constants.ts";

/**
 * Tests for the source wordmarks.
 *
 * The band is fed publisher names from the database, so every name that ships
 * in TRUSTED_SOURCES must resolve to typeset text, and unknown names must
 * still produce a readable mark rather than an empty slot.
 */

describe("sourceWordmark", () => {
  test("resolves every trusted publisher to typeset text", () => {
    for (const name of TRUSTED_SOURCES) {
      const mark = sourceWordmark(name);
      assert.ok(mark.lines.length > 0, `${name} has no lines`);
      for (const line of mark.lines) {
        assert.ok(line.trim().length > 0, `${name} has an empty line`);
      }
      assert.ok(
        ["bold", "track", "stack", "mono"].includes(mark.style),
        `${name} has an unknown style: ${mark.style}`
      );
      assert.equal(mark.full, name);
    }
  });

  test("uses the publisher's own name, not a long official title", () => {
    const nbs = sourceWordmark("National Bureau of Statistics (NBS)");
    assert.deepEqual(nbs.lines, ["NBS"]);
    assert.equal(nbs.style, "mono");
    assert.equal(nbs.domain, "nigerianstat.gov.ng");
    assert.equal(nbs.note, "Statistics");

    assert.deepEqual(sourceWordmark("World Bank").lines, ["World Bank"]);
  });

  test("stacks the long institutional titles onto two lines", () => {
    const mark = sourceWordmark("Federal Ministry of Agriculture and Food Security");
    assert.equal(mark.style, "stack");
    assert.equal(mark.lines.length, 2);
    assert.equal(mark.note, "Federal Ministry");
  });

  test("falls back to a plain monogram for an unmapped publisher", () => {
    const mark = sourceWordmark("Federal Ministry of Health");
    assert.deepEqual(mark.lines, ["FMH"]);
    assert.equal(mark.style, "mono");
    assert.equal(mark.domain, "");
  });

  test("every hand-written mark is reachable from the trusted list", () => {
    const trusted = new Set<string>(TRUSTED_SOURCES);
    for (const name of knownWordmarks()) {
      assert.ok(trusted.has(name), `${name} is not in TRUSTED_SOURCES`);
    }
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
