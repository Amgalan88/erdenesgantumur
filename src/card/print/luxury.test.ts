import { describe, expect, it } from "vitest";
import { defaultPrintForm, cardView } from "./content";
import { contactBlocks, faceLayout, fitTrackedSize, qrMatrix, SITE_URL } from "./luxury";

describe("luxury layout", () => {
  it("keeps the spec positions and puts the company beside the logo", () => {
    const box = faceLayout(90, 50);
    expect(box.logo).toMatchObject({ x: 4, y: 6.5, w: 11, h: 10.78 });
    expect(box.name).toMatchObject({ x: 4, y: 20, w: 82, size: 6.4 });
    expect(box.title).toMatchObject({ x: 4, y: 29.2, size: 2.3, tracking: 0.12 });
    expect(box.accent).toMatchObject({ x: 4, y: 35.2, w: 16 });
    expect(box.tagline).toMatchObject({ x: 4, y: 37.85, w: 82, h: 2.4, size: 1.85, tracking: 0.32 });
    expect(box.tagline.y).toBeGreaterThan(box.accent.y + box.accent.h);
    expect(box.tagline.y + box.tagline.h).toBeLessThan(box.bottomRule.y);
    expect(box.tagline.x).toBeGreaterThanOrEqual(4);
    expect(box.tagline.x + box.tagline.w).toBeLessThanOrEqual(86);
    expect(box.qr).toEqual({ x: 64.5, y: 16, size: 18 });
    expect(box.company.x).toBeGreaterThan(box.logo.x + box.logo.w);
    expect(box.company.y).toBe(box.logo.y);
  });

  it("stacks the back contacts on the spec rows", () => {
    const blocks = contactBlocks({
      phones: ["8801-9166", "8520-5258", "9908-4178"],
      email: "erdenesgantumur@gmail.com",
      website: "www.erdenesgantumur.mn",
      addressLines: ["Дархан-Уул аймаг, Орхон сум,", "2-р баг, Их булгийн хөндий 1-106 тоот"],
    });
    expect(blocks.map((block) => [block.label, block.labelY, block.valueY])).toEqual([
      ["УТАС", 7, 9.3],
      ["И-МЭЙЛ", 19.5, 21.8],
      ["ВЭБ", 26.6, 28.9],
      ["ХАЯГ", 33.7, 36],
    ]);
  });

  it("shrinks a long name to fit 82 mm and keeps a short name at 6.4", () => {
    const measure = (text: string, size: number) => text.length * size * 0.62;
    expect(fitTrackedSize("Болд", 82, 6.4, 3.5, -0.01, measure)).toBe(6.4);
    const longName = "Бат-Эрдэнэс Мөнхбаяр Төмөрбаатар";
    const fitted = fitTrackedSize(longName, 82, 6.4, 3.5, -0.01, measure);
    expect(fitted).toBeLessThan(6.4);
    expect(fitted).toBeGreaterThanOrEqual(3.5);
  });

  it("draws the site QR as version 3 with a 4-module quiet zone", () => {
    const matrix = qrMatrix(SITE_URL);
    expect(matrix.size).toBe(29);
    expect(matrix.quiet).toBe(4);
  });
});

describe("cardView luxury defaults", () => {
  it("shows placeholders, the company in the header, and the site QR", () => {
    const form = defaultPrintForm();
    expect(form.fullName).toBe("");
    expect(form.jobTitle).toBe("");
    expect(form.theme).toBe("dark");
    expect(form.bleed).toBe(true);
    expect(form.address).toBe("Дархан-Уул аймаг, Орхон сум,\n2-р баг, Их булгийн хөндий 1-106 тоот");
    const view = cardView(form);
    expect(view.fullName).toBe("Нэр Овог");
    expect(view.jobTitle).toBe("Албан тушаал");
    expect(view.companyLine).toBe("ЭРДЭНЭС ГАН ТӨМӨР ХХК");
    expect(view.tagline).toBe("МАГНЕТИТ БҮТЭЭГДЭХҮҮН ҮЙЛДВЭРЛЭГЧ");
    expect(view.websiteLabel).toBe("www.erdenesgantumur.mn");
    expect(view.qrValue).toBe(SITE_URL);
    expect(view.qrBoxMm).toBe(18);
    expect(view.addressLines).toEqual(["Дархан-Уул аймаг, Орхон сум,", "2-р баг, Их булгийн хөндий 1-106 тоот"]);
  });
});
