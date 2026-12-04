import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  signupSchema,
  profileUpdateSchema,
  datasetUploadSchema,
  postSchema,
  projectSchema,
  organisationSchema,
  validateDatasetFile,
  validateSubmissionFile,
} from "../src/lib/validation.ts";
import {
  formatNaira,
  formatNumber,
  formatFileSize,
  formatNigerianPhone,
  isValidNigerianPhone,
} from "../src/lib/format.ts";

/**
 * Tests for the input validation and formatting that every write path in the
 * platform depends on. A form that accepts bad input ends up in the database
 * and shows up as broken statistics later, so the rules are pinned here.
 */

function file(name: string, size: number): File {
  return new File([new Uint8Array(Math.min(size, 1))], name);
}

describe("signupSchema", () => {
  const valid = {
    fullName: "Ada Lovelace",
    username: "ada_lovelace",
    email: "member@example.com",
    password: "correct1horse",
    country: "Nigeria",
  };

  test("accepts a well-formed signup", () => {
    const result = signupSchema.safeParse(valid);
    assert.equal(result.success, true);
  });

  test("rejects a short password", () => {
    const result = signupSchema.safeParse({ ...valid, password: "abc" });
    assert.equal(result.success, false);
  });

  test("rejects a password with no number", () => {
    const result = signupSchema.safeParse({ ...valid, password: "onlyletters" });
    assert.equal(result.success, false);
  });

  test("rejects a missing country", () => {
    const result = signupSchema.safeParse({ ...valid, country: "" });
    assert.equal(result.success, false);
  });

  test("rejects a malformed email", () => {
    const result = signupSchema.safeParse({ ...valid, email: "not-an-email" });
    assert.equal(result.success, false);
  });

  test("rejects a username with spaces", () => {
    const result = signupSchema.safeParse({ ...valid, username: "ada lovelace" });
    assert.equal(result.success, false);
  });
});

describe("profileUpdateSchema", () => {
  test("accepts an ordinary profile update", () => {
    const result = profileUpdateSchema.safeParse({
      fullName: "Ada Lovelace",
      username: "ada_lovelace",
      professionalTitle: "Data Scientist",
      bio: "I work on public health data.",
      country: "Nigeria",
      skills: ["Python", "SQL"],
    });
    assert.equal(result.success, true);
  });

  test("rejects a website that is not a URL", () => {
    const result = profileUpdateSchema.safeParse({
      fullName: "Ada Lovelace",
      username: "ada_lovelace",
      country: "Nigeria",
      website: "example",
    });
    assert.equal(result.success, false);
  });

  test("rejects a username with capital letters", () => {
    const result = profileUpdateSchema.safeParse({
      fullName: "Ada Lovelace",
      username: "AdaLovelace",
      country: "Nigeria",
    });
    assert.equal(result.success, false);
  });
});

describe("datasetUploadSchema", () => {
  test("accepts a complete submission", () => {
    const result = datasetUploadSchema.safeParse({
      title: "Nigeria Labour Force Survey 2024",
      description: "Quarterly household labour market indicators for Nigeria.",
      category: "economy_finance",
      sourceName: "National Bureau of Statistics",
      licence: "CC BY 4.0",
      geographicCoverage: "Nigeria",
    });
    assert.equal(result.success, true);
  });

  test("rejects an unknown category", () => {
    const result = datasetUploadSchema.safeParse({
      title: "A dataset",
      description: "With a description.",
      category: "astrology",
      sourceName: "Someone",
      licence: "CC0",
      geographicCoverage: "Nigeria",
    });
    assert.equal(result.success, false);
  });
});

describe("postSchema", () => {
  test("rejects an empty post", () => {
    const result = postSchema.safeParse({ category: "discussion", title: "", body: "" });
    assert.equal(result.success, false);
  });

  test("accepts a real post", () => {
    const result = postSchema.safeParse({
      title: "Cleaning the NLFS extract",
      body: "Here is the pipeline I used to tidy the 2024 labour force extract.",
      category: "discussion",
    });
    assert.equal(result.success, true);
  });
});

describe("projectSchema and organisationSchema", () => {
  test("reject a project with no title", () => {
    const result = projectSchema.safeParse({
      title: "",
      summary: "Something",
      visibility: "public",
    });
    assert.equal(result.success, false);
  });

  test("reject an organisation with no name", () => {
    const result = organisationSchema.safeParse({
      name: "",
      category: "technology",
      country: "Nigeria",
    });
    assert.equal(result.success, false);
  });
});

describe("file validation", () => {
  test("accepts a CSV dataset", () => {
    assert.equal(validateDatasetFile(file("data.csv", 1024)), null);
  });

  test("rejects an executable dataset file", () => {
    const message = validateDatasetFile(file("payload.exe", 1024));
    assert.ok(message);
    assert.match(message, /Unsupported file type/);
  });

  test("rejects an empty dataset file", () => {
    const message = validateDatasetFile(file("data.csv", 0));
    assert.ok(message);
    assert.match(message, /empty/i);
  });

  test("rejects a non-CSV competition submission", () => {
    const message = validateSubmissionFile(file("entry.xlsx", 1024));
    assert.ok(message);
    assert.match(message, /CSV/);
  });

  test("accepts a CSV competition submission", () => {
    assert.equal(validateSubmissionFile(file("entry.csv", 1024)), null);
  });
});

describe("formatting", () => {
  test("formats naira with the correct separators", () => {
    assert.equal(formatNaira(1500000), "₦1,500,000.00");
    assert.equal(formatNaira(null), "None");
  });

  test("formats counts with thousands separators", () => {
    assert.equal(formatNumber(15388000), "15,388,000");
    assert.equal(formatNumber(null), "None");
  });

  test("formats file sizes in human units", () => {
    assert.equal(formatFileSize(512), "512 B");
    assert.equal(formatFileSize(2048), "2.0 KB");
    assert.equal(formatFileSize(5 * 1024 * 1024), "5.0 MB");
    assert.equal(formatFileSize(12 * 1024 * 1024), "12 MB");
  });

  test("normalises Nigerian phone numbers", () => {
    assert.equal(formatNigerianPhone("08031234567"), "+2348031234567");
    assert.equal(formatNigerianPhone("+2348031234567"), "+2348031234567");
    assert.equal(formatNigerianPhone("+234 803 123 4567"), "+2348031234567");
  });

  test("recognises a valid Nigerian mobile number", () => {
    assert.equal(isValidNigerianPhone("08031234567"), true);
    assert.equal(isValidNigerianPhone("+2348031234567"), true);
    assert.equal(isValidNigerianPhone("12345"), false);
    assert.equal(isValidNigerianPhone("0803123456"), false);
  });
});
