import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { defaultPrintForm } from "./content";
import { buildCardPdf, type BrandFonts } from "./pdf";

const dir = dirname(fileURLToPath(import.meta.url));

const fonts: BrandFonts = {
  regular: new Uint8Array(readFileSync(join(dir, "fonts/Montserrat-Regular.ttf"))),
  semibold: new Uint8Array(readFileSync(join(dir, "fonts/Montserrat-SemiBold.ttf"))),
  bold: new Uint8Array(readFileSync(join(dir, "fonts/Montserrat-Bold.ttf"))),
};

const mm = (value: number) => (value * 72) / 25.4;

function pdfStreams(bytes: Uint8Array): string {
  const raw = Buffer.from(bytes).toString("latin1");
  const parts = [raw];
  const pattern = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  for (const match of raw.matchAll(pattern)) {
    try {
      parts.push(inflateSync(Buffer.from(match[1], "latin1")).toString("latin1"));
    } catch {
      // not a flate stream
    }
  }
  return parts.join("\n");
}

describe("buildCardPdf", () => {
  it("writes a 90×50 mm front and back with embedded Mongolian text", async () => {
    const bytes = await buildCardPdf(defaultPrintForm(), { fonts });
    expect(Buffer.from(bytes.subarray(0, 5)).toString()).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getPage(0).getWidth()).toBeCloseTo(mm(90), 1);
    expect(doc.getPage(0).getHeight()).toBeCloseTo(mm(50), 1);
    const raw = pdfStreams(bytes);
    expect(raw).toContain("Montserrat");
    expect(/042[Dd]|Эрдэнэс/.test(raw)).toBe(true);
  });

  it("uses the bleed page size and an A4 sheet", async () => {
    const bleed = await buildCardPdf({ ...defaultPrintForm(), bleed: true, crops: true }, { fonts });
    const bleedDoc = await PDFDocument.load(bleed);
    expect(bleedDoc.getPage(0).getWidth()).toBeCloseTo(mm(104), 1);
    expect(bleedDoc.getPage(0).getHeight()).toBeCloseTo(mm(64), 1);

    const sheet = await buildCardPdf({ ...defaultPrintForm(), size: "85x55", layout: "sheet" }, { fonts });
    const sheetDoc = await PDFDocument.load(sheet);
    expect(sheetDoc.getPageCount()).toBe(2);
    expect(sheetDoc.getPage(0).getWidth()).toBeCloseTo(mm(210), 1);
    expect(sheetDoc.getPage(0).getHeight()).toBeCloseTo(mm(297), 1);
  });
});
