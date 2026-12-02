import { describe, expect, it } from "vitest";
import { buildVCard } from "../lib/vcard";
import type { BusinessCard } from "./model";
import { STATIC_CARD, isMissingCardsTable, resolveDefaultRoute, resolvePublicCard } from "./fallback";

const dbCard: BusinessCard = {
  ...STATIC_CARD,
  id: "db-1",
  slug: "bold",
  full_name: "Болд",
  phone: "99112233",
  extra_phones: [],
};

describe("resolvePublicCard", () => {
  it("uses the database row when the query succeeds", () => {
    expect(resolvePublicCard(dbCard, null)).toBe(dbCard);
  });

  it("falls back when the table is missing, the query errors, or no row comes back", () => {
    expect(resolvePublicCard(null, { code: "PGRST205", message: "Could not find the table 'public.business_cards' in the schema cache" })).toBe(STATIC_CARD);
    expect(resolvePublicCard(null, { message: "fetch failed" })).toBe(STATIC_CARD);
    expect(resolvePublicCard(null, null)).toBe(STATIC_CARD);
  });
});

describe("resolveDefaultRoute", () => {
  it("redirects to the published default slug", () => {
    expect(resolveDefaultRoute(null, "bold")).toEqual({ redirectTo: "/card/bold", card: null });
  });

  it("renders the static card instead of redirecting when nothing is published", () => {
    expect(resolveDefaultRoute({ code: "42P01" }, null).card).toBe(STATIC_CARD);
    expect(resolveDefaultRoute(null, null).redirectTo).toBeNull();
  });
});

describe("isMissingCardsTable", () => {
  it("recognizes a missing relation and ignores other failures", () => {
    expect(isMissingCardsTable({ code: "PGRST205", message: "Could not find the table 'public.business_cards' in the schema cache" })).toBe(true);
    expect(isMissingCardsTable({ code: "42P01", message: 'relation "public.business_cards" does not exist' })).toBe(true);
    expect(isMissingCardsTable({ code: "42501", message: "permission denied for table business_cards" })).toBe(false);
    expect(isMissingCardsTable(null)).toBe(false);
  });
});

describe("static card contact file", () => {
  it("builds a vCard from the seeded company details", () => {
    const vcf = buildVCard({
      fullName: STATIC_CARD.full_name,
      jobTitle: STATIC_CARD.job_title,
      company: STATIC_CARD.company,
      phones: [STATIC_CARD.phone ?? "", ...STATIC_CARD.extra_phones],
      email: STATIC_CARD.email,
      website: STATIC_CARD.website,
      cardUrl: "https://www.erdenesgantumur.mn/card/erdenes-gan-tumur",
      address: STATIC_CARD.address,
    });
    expect(vcf).toContain("FN:Эрдэнэс Ган Төмөр ХХК");
    expect(vcf).toContain("TEL;TYPE=VOICE:+97688019166");
    expect(vcf).toContain("TEL;TYPE=VOICE:+97685205258");
    expect(vcf).toContain("TEL;TYPE=VOICE:+97699084178");
    expect(vcf).toContain("EMAIL;TYPE=INTERNET:erdenesgantumur@gmail.com");
    expect(STATIC_CARD.logo_path).toBe("/images/logo.svg");
    expect(STATIC_CARD.address).toContain("Дархан-Уул");
  });
});
