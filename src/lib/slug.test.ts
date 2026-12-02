import { describe, expect, it } from "vitest";
import { isValidSlug, slugify } from "./slug";

describe("slugify", () => {
  it("transliterates the company name into ASCII", () => {
    expect(slugify("Эрдэнэс Ган Төмөр")).toBe("erdenes-gan-tomor");
  });

  it("lowercases Latin and collapses punctuation", () => {
    expect(slugify("  Hello---World!! ")).toBe("hello-world");
    expect(slugify("ёстой")).toBe("yostoi");
  });

  it("drops path segments and spaces", () => {
    expect(slugify("../../Etc Pass")).toBe("etc-pass");
    expect(slugify("---")).toBe("");
  });

  it("caps length at 80 characters", () => {
    expect(slugify("a".repeat(120)).length).toBe(80);
  });
});

describe("isValidSlug", () => {
  it("accepts the seeded brand slug and generated slugs", () => {
    expect(isValidSlug("erdenes-gan-tumur")).toBe(true);
    expect(isValidSlug(slugify("Эрдэнэс Ган Төмөр"))).toBe(true);
    expect(isValidSlug("a1")).toBe(true);
  });

  it("rejects Cyrillic, empty, doubled hyphens, and edges", () => {
    expect(isValidSlug("")).toBe(false);
    expect(isValidSlug("Эрдэнэс")).toBe(false);
    expect(isValidSlug("-bad")).toBe(false);
    expect(isValidSlug("a--b")).toBe(false);
    expect(isValidSlug("Bad Slug")).toBe(false);
    expect(isValidSlug("../etc")).toBe(false);
  });
});
