import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { BRAND, SPEC, hexToRgb } from "./brand";
import { cardView, type CardViewModel, type PrintForm } from "./content";
import { cropMarkLines, printGeometry, type PrintGeometry, type TrimSlot } from "./geometry";

const PT = 72 / 25.4;

export interface BrandFonts {
  regular: Uint8Array;
  semibold: Uint8Array;
  bold: Uint8Array;
}

export interface PdfAssets {
  fonts: BrandFonts;
  loadImage?: (src: string, sizePx: number, shape: "rounded" | "circle") => Promise<Uint8Array | null>;
}

interface Fonts {
  regular: PDFFont;
  semibold: PDFFont;
  bold: PDFFont;
}

interface Images {
  logo: PDFImage | null;
  photo: PDFImage | null;
}

function paint(hex: string) {
  const c = hexToRgb(hex);
  return rgb(c.r, c.g, c.b);
}

function clean(text: string): string {
  return text.replace(/[\u0000-\u001f]/g, " ").replace(/ +/g, " ").trim();
}

class Pen {
  constructor(
    private page: PDFPage,
    private pageHeightMm: number,
  ) {}

  private pt(mm: number): number {
    return mm * PT;
  }

  private y(fromTopMm: number): number {
    return (this.pageHeightMm - fromTopMm) * PT;
  }

  rect(x: number, y: number, w: number, h: number, hex: string) {
    if (w <= 0 || h <= 0) return;
    this.page.drawRectangle({
      x: this.pt(x),
      y: this.y(y + h),
      width: this.pt(w),
      height: this.pt(h),
      color: paint(hex),
    });
  }

  text(font: PDFFont, text: string, x: number, baselineFromTop: number, sizeMm: number, hex: string) {
    const value = clean(text);
    if (!value) return;
    this.page.drawText(value, {
      font,
      size: this.pt(sizeMm),
      x: this.pt(x),
      y: this.y(baselineFromTop),
      color: paint(hex),
    });
  }

  width(font: PDFFont, text: string, sizeMm: number): number {
    const value = clean(text);
    if (!value) return 0;
    return font.widthOfTextAtSize(value, this.pt(sizeMm)) / PT;
  }

  image(img: PDFImage, x: number, y: number, w: number, h: number) {
    this.page.drawImage(img, {
      x: this.pt(x),
      y: this.y(y + h),
      width: this.pt(w),
      height: this.pt(h),
    });
  }

  line(x1: number, y1: number, x2: number, y2: number) {
    this.page.drawLine({
      start: { x: this.pt(x1), y: this.y(y1) },
      end: { x: this.pt(x2), y: this.y(y2) },
      thickness: 0.4,
      color: rgb(0.11, 0.14, 0.18),
    });
  }
}

function wrap(pen: Pen, font: PDFFont, text: string, sizeMm: number, maxWidth: number): string[] {
  const value = clean(text);
  if (!value) return [];
  const lines: string[] = [];
  let line = "";
  for (const word of value.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (pen.width(font, next, sizeMm) <= maxWidth) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    if (pen.width(font, word, sizeMm) <= maxWidth) {
      line = word;
      continue;
    }
    let chunk = "";
    for (const ch of word) {
      const trial = chunk + ch;
      if (chunk && pen.width(font, trial, sizeMm) > maxWidth) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk = trial;
      }
    }
    line = chunk;
  }
  if (line) lines.push(line);
  return lines;
}

function fitLines(pen: Pen, font: PDFFont, text: string, maxWidth: number, maxSize: number, minSize: number, maxLines: number) {
  let size = maxSize;
  while (size > minSize + 0.01) {
    const lines = wrap(pen, font, text, size, maxWidth);
    if (lines.length <= maxLines) return { lines, size };
    size = Math.round((size - 0.12) * 100) / 100;
  }
  return { lines: wrap(pen, font, text, minSize, maxWidth).slice(0, maxLines), size: minSize };
}

function drawLines(pen: Pen, font: PDFFont, lines: string[], x: number, top: number, size: number, hex: string): number {
  let cursor = top;
  for (const line of lines) {
    pen.text(font, line, x, cursor + size * 0.72, size, hex);
    cursor += size * 1.18;
  }
  return cursor;
}

function drawQr(pen: Pen, value: string, x: number, y: number, size: number) {
  const level = value.startsWith("BEGIN:VCARD") ? "L" : "M";
  const qr = QRCode.create(value, { errorCorrectionLevel: level });
  const count = qr.modules.size;
  const cell = size / count;
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (!qr.modules.get(row, col)) continue;
      pen.rect(x + col * cell, y + row * cell, cell + 0.015, cell + 0.015, BRAND.navy);
    }
  }
}

function drawFront(pen: Pen, slot: TrimSlot, geometry: PrintGeometry, view: CardViewModel, fonts: Fonts, images: Images) {
  const bleed = geometry.bleed;
  const x = slot.x;
  const y = slot.y;
  const w = geometry.cardWidth;
  const h = geometry.cardHeight;
  pen.rect(x - bleed, y - bleed, w + bleed * 2, h + bleed * 2, BRAND.navy);
  pen.rect(x - bleed, y + h - SPEC.bar, w + bleed * 2, SPEC.bar + bleed, BRAND.orange);
  pen.rect(x - bleed, y + h - SPEC.bar, bleed + 26, SPEC.bar + bleed, BRAND.blue);

  const pad = SPEC.pad;
  const contentX = x + pad;
  const contentW = w - pad * 2;
  const headerTop = y + 3.8;
  if (images.logo) pen.image(images.logo, contentX, headerTop, SPEC.logo, SPEC.logo);

  const photo = images.photo ? SPEC.photo : 0;
  const textX = contentX + SPEC.logo + 2.8;
  const textW = Math.max(20, contentW - SPEC.logo - 2.8 - (photo ? photo + 2.2 : 0));
  const title = fitLines(pen, fonts.bold, view.headerTitle, textW, 2.45, 1.7, 2);
  const sub = fitLines(pen, fonts.semibold, view.headerSub, textW, 1.7, 1.3, 1);
  const titleBlock = title.lines.length * title.size * 1.18 + 0.55 + sub.size * 1.18;
  const textTop = headerTop + Math.max(0, (SPEC.logo - titleBlock) / 2);
  let cursor = drawLines(pen, fonts.bold, title.lines, textX, textTop, title.size, BRAND.white);
  cursor += 0.45;
  drawLines(pen, fonts.semibold, sub.lines, textX, cursor, sub.size, BRAND.blueSoft);
  if (images.photo) pen.image(images.photo, x + w - pad - photo, headerTop, photo, photo);

  const name = fitLines(pen, fonts.bold, view.fullName, contentW, 4.9, 3.15, 2);
  const job = view.jobTitle ? fitLines(pen, fonts.semibold, view.jobTitle, contentW, 2.6, 2.05, 2) : null;
  const company = view.showCompany ? fitLines(pen, fonts.semibold, view.company, contentW, 2.35, 1.9, 2) : null;
  let block = name.lines.length * name.size * 1.18;
  if (job) block += 1.05 + job.lines.length * job.size * 1.18;
  if (company) block += 0.65 + company.lines.length * company.size * 1.18;
  const spaceTop = headerTop + SPEC.logo + 1.6;
  const spaceBottom = y + h - SPEC.bar - 2.6;
  let nameTop = spaceTop + Math.max(0, (spaceBottom - spaceTop - block) / 2);
  if (nameTop + block > spaceBottom) nameTop = Math.max(spaceTop, spaceBottom - block);
  cursor = drawLines(pen, fonts.bold, name.lines, contentX, nameTop, name.size, BRAND.white);
  if (job) {
    cursor += 0.85;
    cursor = drawLines(pen, fonts.semibold, job.lines, contentX, cursor, job.size, BRAND.blueSoft);
  }
  if (company) {
    cursor += 0.5;
    drawLines(pen, fonts.semibold, company.lines, contentX, cursor, company.size, "#d5deee");
  }
}

function drawBack(pen: Pen, slot: TrimSlot, geometry: PrintGeometry, view: CardViewModel, fonts: Fonts, images: Images) {
  const bleed = geometry.bleed;
  const x = slot.x;
  const y = slot.y;
  const w = geometry.cardWidth;
  const h = geometry.cardHeight;
  pen.rect(x - bleed, y - bleed, w + bleed * 2, h + bleed * 2, BRAND.white);
  pen.rect(x - bleed, y - bleed, w + bleed * 2, bleed + SPEC.headerBand, BRAND.navy);
  pen.rect(x - bleed, y + SPEC.headerBand, w + bleed * 2, SPEC.accent, BRAND.orange);

  const pad = SPEC.pad;
  const logoTop = y + SPEC.headerBand - 1.9 - SPEC.backLogo;
  if (images.logo) pen.image(images.logo, x + pad, logoTop, SPEC.backLogo, SPEC.backLogo);
  const hx = x + pad + SPEC.backLogo + 2.4;
  const hw = Math.max(24, w - pad - 3.2 - SPEC.backLogo - 2.4);
  const header = view.company || view.fullName;
  const subText = view.websiteLabel || "DARKHAN-UUL · MONGOLIA";
  const headerTitle = fitLines(pen, fonts.bold, header, hw, 2.55, 1.8, 1);
  const headerSub = fitLines(pen, fonts.semibold, subText, hw, 1.6, 1.25, 1);
  const block = headerTitle.size * 1.18 + 0.4 + headerSub.size * 1.18;
  const textTop = logoTop + Math.max(0, (SPEC.backLogo - block) / 2);
  let cursor = drawLines(pen, fonts.bold, headerTitle.lines, hx, textTop, headerTitle.size, BRAND.white);
  cursor += 0.25;
  drawLines(pen, fonts.semibold, headerSub.lines, hx, cursor, headerSub.size, BRAND.blueSoft);

  const bodyTop = y + SPEC.headerBand + SPEC.accent + 1.7;
  const bodyBottom = y + h - 2.6;
  const bodyH = Math.max(8, bodyBottom - bodyTop);
  const qr = view.qrValue ? view.qrBoxMm : 0;
  const textW = Math.max(24, w - pad - 3.2 - (qr ? qr + SPEC.backGap : 0));
  const rows: { label: string; value: string }[] = [];
  if (view.phones.length) rows.push({ label: "УТАС", value: view.phones.join(" · ") });
  if (view.email) rows.push({ label: "И-МЭЙЛ", value: view.email });
  if (view.address) rows.push({ label: "ХАЯГ", value: view.address });

  const prepared = rows.map((row) => ({
    label: row.label,
    lines: wrap(pen, fonts.semibold, row.value, 2.2, textW),
  }));
  const rowHeight = (lines: string[]) => 1.45 + 0.35 + Math.max(1, lines.length) * 2.2 * 1.22;
  const gap = 1.45;
  const stack = prepared.reduce((sum, row) => sum + rowHeight(row.lines), 0) + gap * Math.max(0, prepared.length - 1);
  let top = bodyTop + Math.max(0, (bodyH - (prepared.length ? stack : 3)) / 2);
  if (!prepared.length) {
    pen.text(fonts.regular, "Холбоо барих мэдээлэл оруулна уу", x + pad, top + 2.2, 2.1, BRAND.muted);
  }
  for (const row of prepared) {
    pen.text(fonts.bold, row.label, x + pad, top + 1.45 * 0.72, 1.45, BRAND.muted);
    drawLines(pen, fonts.semibold, row.lines, x + pad, top + 1.7, 2.2, BRAND.ink);
    top += rowHeight(row.lines) + gap;
  }

  if (view.qrValue) {
    const qrX = x + w - 3.2 - qr;
    const qrBlock = qr + 2.1;
    const qrTop = bodyTop + Math.max(0, (bodyH - qrBlock) / 2);
    drawQr(pen, view.qrValue, qrX, qrTop, qr);
    const caption = view.qrCaption;
    const captionW = pen.width(fonts.bold, caption, 1.35);
    pen.text(fonts.bold, caption, qrX + Math.max(0, (qr - captionW) / 2), qrTop + qr + 0.7 + 1.35 * 0.72, 1.35, BRAND.muted);
  }
}

function addSide(
  doc: PDFDocument,
  geometry: PrintGeometry,
  side: "front" | "back",
  view: CardViewModel,
  fonts: Fonts,
  images: Images,
) {
  const page = doc.addPage([geometry.pageWidth * PT, geometry.pageHeight * PT]);
  const pen = new Pen(page, geometry.pageHeight);
  const slots = side === "front" ? geometry.slots : geometry.backSlots;
  for (const slot of slots) {
    if (side === "front") drawFront(pen, slot, geometry, view, fonts, images);
    else drawBack(pen, slot, geometry, view, fonts, images);
  }
  for (const mark of cropMarkLines(geometry, slots)) pen.line(mark.x1, mark.y1, mark.x2, mark.y2);
}

async function fetchFont(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Фонт ачаалагдсангүй.");
  return new Uint8Array(await response.arrayBuffer());
}

export async function loadBrandFonts(): Promise<BrandFonts> {
  const [regularMod, semiMod, boldMod] = await Promise.all([
    import("./fonts/Montserrat-Regular.ttf?url"),
    import("./fonts/Montserrat-SemiBold.ttf?url"),
    import("./fonts/Montserrat-Bold.ttf?url"),
  ]);
  const [regular, semibold, bold] = await Promise.all([
    fetchFont(regularMod.default),
    fetchFont(semiMod.default),
    fetchFont(boldMod.default),
  ]);
  return { regular, semibold, bold };
}

export async function buildCardPdf(form: PrintForm, assets: PdfAssets): Promise<Uint8Array> {
  const view = cardView(form);
  const geometry = printGeometry({
    size: form.size,
    layout: form.layout,
    bleed: form.bleed,
    crops: form.crops,
  });
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fonts: Fonts = {
    regular: await doc.embedFont(assets.fonts.regular, { subset: true }),
    semibold: await doc.embedFont(assets.fonts.semibold, { subset: true }),
    bold: await doc.embedFont(assets.fonts.bold, { subset: true }),
  };
  const images: Images = { logo: null, photo: null };
  if (assets.loadImage) {
    const logoPng = await assets.loadImage(view.logoSrc, 640, "rounded");
    if (logoPng) images.logo = await doc.embedPng(logoPng);
    if (view.photoSrc) {
      const photoPng = await assets.loadImage(view.photoSrc, 640, "circle");
      if (photoPng) images.photo = await doc.embedPng(photoPng);
    }
  }

  addSide(doc, geometry, "front", view, fonts, images);
  addSide(doc, geometry, "back", view, fonts, images);
  doc.setTitle(`Нэрийн хуудас — ${view.fullName}`);
  doc.setAuthor(view.company || "Эрдэнэс Ган Төмөр ХХК");
  doc.setSubject("Хэвлэмэл нэрийн хуудас");
  doc.setLanguage("mn");
  return doc.save();
}
