import { describe, expect, it } from "vitest";
import { STATIC_CARD } from "../fallback";
import {
  CARD_PUBLIC_URL,
  cardView,
  cleanPhones,
  defaultPrintForm,
  qrBoxMm,
  qrModuleSize,
  qrPayload,
  vcardQrText,
} from "./content";

describe("defaultPrintForm", () => {
  it("prefills the static company card without a database", () => {
    const form = defaultPrintForm();
    expect(form.fullName).toBe("");
    expect(form.jobTitle).toBe("");
    expect(form.company).toBe(STATIC_CARD.company);
    expect(form.phones).toEqual(["8801-9166", "8520-5258", "9908-4178"]);
    expect(form.email).toBe("erdenesgantumur@gmail.com");
    expect(form.address).toContain("Дархан-Уул");
    expect(form.logoDataUrl).toBeNull();
    expect(form.qrEnabled).toBe(true);
  });
});

describe("qrPayload", () => {
  it("points the card QR at the public /card URL", () => {
    const form = defaultPrintForm();
    expect(qrPayload(form)).toBe(CARD_PUBLIC_URL);
    expect(CARD_PUBLIC_URL).toBe("https://www.erdenesgantumur.mn/card/erdenes-gan-tumur");
    expect(qrBoxMm(CARD_PUBLIC_URL)).toBeGreaterThanOrEqual(16);
  });

  it("uses a custom http(s) URL and rejects other schemes", () => {
    const form = { ...defaultPrintForm(), qrMode: "url" as const, qrCustomUrl: "example.com/contact" };
    expect(qrPayload(form)).toBe("https://example.com/contact");
    expect(qrPayload({ ...form, qrCustomUrl: "javascript:alert(1)" })).toBeNull();
  });

  it("builds a scannable vCard that keeps Mongolian text and phones", () => {
    const form = defaultPrintForm();
    const text = vcardQrText(form);
    expect(text).toContain("FN:Эрдэнэс Ган Төмөр ХХК");
    expect(text).toContain("TEL:+97688019166");
    expect(text).toContain("erdenesgantumur@gmail.com");
    expect(text).not.toContain("Их булгийн");
    const modules = qrModuleSize(text, "L");
    expect(modules * 0.4).toBeLessThanOrEqual(22.5);
    expect(qrPayload({ ...form, qrMode: "vcard" })).toBe(text);
  });

  it("hides the QR when the toggle is off and drops blank phones", () => {
    expect(qrPayload({ ...defaultPrintForm(), qrEnabled: false })).toBeNull();
    expect(cleanPhones([" 8801-9166 ", "", "8801-9166", "9908-4178"])).toEqual(["8801-9166", "9908-4178"]);
  });
});

describe("cardView", () => {
  it("keeps a blank name off the card and falls back to the company", () => {
    const view = cardView(defaultPrintForm());
    expect(view.fullName).toBe("Эрдэнэс Ган Төмөр ХХК");
    expect(view.jobTitle).toBe("");
    expect(view.showCompany).toBe(false);
    expect(view.logoSrc).toBe("/images/logo.svg");
    expect(view.websiteLabel).toContain("erdenesgantumur.mn");
    expect(view.headerTitle).toBe("ERDENES GAN TUMUR LLC");
  });

  it("prints a person's name and title without repeating a matching company", () => {
    const person = cardView({
      ...defaultPrintForm(),
      fullName: "Болд Бат",
      jobTitle: "Захирал",
      company: "Эрдэнэс Ган Төмөр ХХК",
    });
    expect(person.fullName).toBe("Болд Бат");
    expect(person.jobTitle).toBe("Захирал");
    expect(person.showCompany).toBe(true);
    expect(person.headerTitle).toBe("Эрдэнэс Ган Төмөр ХХК");

    const same = cardView({ ...defaultPrintForm(), fullName: "Эрдэнэс Ган Төмөр ХХК", jobTitle: "Захирал" });
    expect(same.showCompany).toBe(false);
    expect(same.jobTitle).toBe("Захирал");

    const blank = cardView({ ...defaultPrintForm(), fullName: "  ", company: "", jobTitle: "Захирал" });
    expect(blank.fullName).toBe("");
    expect(blank.jobTitle).toBe("Захирал");
  });
});
