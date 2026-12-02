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
    expect(form.address).toContain("Дархан-Уул аймаг, Орхон сум,");
    expect(form.address).toContain("2-р баг, Их булгийн хөндий 1-106 тоот");
    expect(form.qrMode).toBe("url");
    expect(form.qrCustomUrl).toBe("https://www.erdenesgantumur.mn");
    expect(form.logoDataUrl).toBeNull();
    expect(form.qrEnabled).toBe(true);
  });
});

describe("qrPayload", () => {
  it("defaults to the company site and still offers the public card URL", () => {
    const form = defaultPrintForm();
    expect(qrPayload(form)).toBe("https://www.erdenesgantumur.mn");
    expect(qrPayload({ ...form, qrMode: "card" })).toBe(CARD_PUBLIC_URL);
    expect(CARD_PUBLIC_URL).toBe("https://www.erdenesgantumur.mn/card/erdenes-gan-tumur");
    expect(qrBoxMm(CARD_PUBLIC_URL)).toBe(18);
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
  it("prints a person's name and title, and the company as a header line", () => {
    const view = cardView(defaultPrintForm());
    expect(view.logoSrc).toBe("/images/logo.svg");
    expect(view.companyLine).toBe("ЭРДЭНЭС ГАН ТӨМӨР ХХК");

    const person = cardView({
      ...defaultPrintForm(),
      fullName: "Болд Бат",
      jobTitle: "Захирал",
      theme: "ivory",
    });
    expect(person.fullName).toBe("Болд Бат");
    expect(person.jobTitle).toBe("Захирал");
    expect(person.theme).toBe("ivory");
    expect(person.companyLine).toBe("ЭРДЭНЭС ГАН ТӨМӨР ХХК");
  });
});
