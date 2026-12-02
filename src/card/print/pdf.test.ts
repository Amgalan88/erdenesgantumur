import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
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

function hexChars(hex: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < hex.length; i += 4) out.push(hex.slice(i, i + 4).toUpperCase());
  return out;
}

function pdfShownText(raw: string): string[] {
  const maps: Map<string, string>[] = [];
  for (const block of raw.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    const map = new Map<string, string>();
    for (const pair of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
      map.set(pair[1].toUpperCase().padStart(4, "0"), hexChars(pair[2]).map((unit) => String.fromCharCode(Number.parseInt(unit, 16))).join(""));
    }
    if (map.size) maps.push(map);
  }
  return [...raw.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)].flatMap((show) => {
    const glyphs = hexChars(show[1]);
    return maps.map((map) => glyphs.map((glyph) => map.get(glyph) ?? "").join(""));
  });
}

describe("buildCardPdf", () => {
  it("writes a 90×50 mm front and back with embedded Mongolian text", async () => {
    const bytes = await buildCardPdf(defaultPrintForm(), { fonts });
    expect(Buffer.from(bytes.subarray(0, 5)).toString()).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getPage(0).getWidth()).toBeCloseTo(mm(96), 1);
    expect(doc.getPage(0).getHeight()).toBeCloseTo(mm(56), 1);
    const raw = pdfStreams(bytes);
    expect(raw).toContain("Montserrat");
    expect(/042[Dd]|Эрдэнэс/.test(raw)).toBe(true);
    expect(raw).not.toContain("КАРТ");
  });

  it("prints a person's name and title and no QR caption", async () => {
    const bytes = await buildCardPdf(
      { ...defaultPrintForm(), fullName: "Болд Бат", jobTitle: "Захирал" },
      { fonts },
    );
    const shown = pdfShownText(pdfStreams(bytes));
    expect(shown).toContain("Болд Бат");
    expect(shown).toContain("Захирал");
    expect(shown).toContain("МАГНЕТИТ БҮТЭЭГДЭХҮҮН ҮЙЛДВЭРЛЭГЧ");
    expect(shown.some((line) => /КАРТ|VCARD|ХОЛБООС/.test(line))).toBe(false);
  });

  it("decodes the front QR and the unchanged back QR for both themes", async () => {
    const dir = mkdtempSync(join(tmpdir(), "card-pdf-"));
    for (const theme of ["dark", "ivory"] as const) {
      const bytes = await buildCardPdf({ ...defaultPrintForm(), fullName: "Болд Бат", jobTitle: "Захирал", theme }, { fonts });
      const pdf = join(dir, `${theme}.pdf`);
      writeFileSync(pdf, bytes);
      execFileSync("pdftoppm", ["-png", "-r", "360", pdf, join(dir, theme)], { stdio: "ignore" });
      const read = (page: number) => {
        try {
          return execFileSync("zbarimg", ["-q", "--raw", join(dir, `${theme}-${page}.png`)], { encoding: "utf8" }).trim();
        } catch (error) {
          return String((error as { stdout?: string }).stdout ?? "").trim();
        }
      };
      expect(read(1)).toBe("https://www.erdenesgantumur.mn");
      expect(read(2)).toBe("https://www.erdenesgantumur.mn");
    }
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
