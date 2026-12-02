import { describe, expect, it } from "vitest";
import { emptyForm, payloadFromForm } from "./model";

describe("payloadFromForm", () => {
  it("rejects a slug that is not lowercase ASCII", () => {
    const form = { ...emptyForm(), full_name: "Болд", slug: "Болд" };
    const result = payloadFromForm(form, { photo_path: null, logo_path: null });
    expect("error" in result).toBe(true);
  });

  it("accepts the seeded slug and splits extra phones", () => {
    const form = {
      ...emptyForm(),
      full_name: "Эрдэнэс Ган Төмөр ХХК",
      slug: "erdenes-gan-tumur",
      phone: "8801-9166",
      extra_phones: "8520-5258\n9908-4178\n8801-9166",
      email: "erdenesgantumur@gmail.com",
      website: "www.erdenesgantumur.mn",
      is_published: true,
      is_default: true,
    };
    const result = payloadFromForm(form, { photo_path: "/images/logo.svg", logo_path: null });
    if ("error" in result) throw new Error(result.error);
    expect(result.payload.slug).toBe("erdenes-gan-tumur");
    expect(result.payload.extra_phones).toEqual(["8520-5258", "9908-4178"]);
    expect(result.payload.website).toBe("https://www.erdenesgantumur.mn/");
    expect(result.payload.is_published).toBe(true);
  });

  it("rejects a javascript URL in a social link", () => {
    const form = {
      ...emptyForm(),
      full_name: "Болд",
      slug: "bold",
      socials: [{ label: "Facebook", url: "javascript:alert(1)" }],
    };
    const result = payloadFromForm(form, { photo_path: null, logo_path: null });
    expect("error" in result).toBe(true);
  });
});
