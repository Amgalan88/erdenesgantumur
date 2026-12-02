import {
  PDFDocument,
  PDFDict,
  PDFName,
  PDFOperator,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type PDFRef,
  clip,
  endPath,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
} from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { hexToRgb } from "./brand";
import { cardView, type CardViewModel, type PrintForm } from "./content";
import { cropMarkLines, printGeometry, type PrintGeometry, type TrimSlot } from "./geometry";
import {
  FOIL_STOPS,
  LUX,
  baselineFromTop,
  contactBlocks,
  faceLayout,
  fitTrackedSize,
  palette,
  qrMatrix,
} from "./luxury";

const PT = 72 / 25.4;

export interface BrandFonts {
  regular: Uint8Array;
  semibold: Uint8Array;
  bold: Uint8Array;
}

export interface PdfAssets {
  fonts: BrandFonts;
  loadImage?: (src: string) => Promise<Uint8Array | null>;
}

interface Fonts {
  regular: PDFFont;
  semibold: PDFFont;
  bold: PDFFont;
}

function paint(hex: string) {
  const c = hexToRgb(hex);
  return rgb(c.r, c.g, c.b);
}

function clean(text: string): string {
  return text.replace(/[\u0000-\u001f]/g, " ").replace(/ +/g, " ").trim();
}

class Pen {
  private foilFn: PDFRef | null = null;
  private foilSeq = 0;

  constructor(
    private page: PDFPage,
    private doc: PDFDocument,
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

  text(font: PDFFont, text: string, x: number, baselineFromTopMm: number, sizeMm: number, hex: string, trackingEm = 0) {
    const value = clean(text);
    if (!value) return;
    if (trackingEm) this.page.pushOperators(PDFOperator.of("Tc" as never, [trackingEm.toFixed(4)]));
    this.page.drawText(value, {
      font,
      size: this.pt(sizeMm),
      x: this.pt(x),
      y: this.y(baselineFromTopMm),
      color: paint(hex),
    });
    if (trackingEm) this.page.pushOperators(PDFOperator.of("Tc" as never, ["0"]));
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
      thickness: 0.35,
      color: rgb(0.12, 0.13, 0.15),
    });
  }

  foil(x: number, y: number, w: number, h: number) {
    if (w <= 0 || h <= 0) return;
    const xPt = this.pt(x);
    const yPt = this.y(y + h);
    const wPt = this.pt(w);
    const hPt = this.pt(h);
    const name = this.shading(xPt, yPt + hPt / 2, xPt + wPt, yPt + hPt / 2);
    this.page.pushOperators(
      pushGraphicsState(),
      rectangle(xPt, yPt, wPt, hPt),
      clip(),
      endPath(),
      PDFOperator.of("sh" as never, [PDFName.of(name)]),
      popGraphicsState(),
    );
  }

  private shading(x0: number, y0: number, x1: number, y1: number): string {
    const fn = this.functionRef();
    const shading = this.doc.context.obj({
      Type: "Shading",
      ShadingType: 2,
      ColorSpace: "DeviceRGB",
      Coords: [x0, y0, x1, y1],
      Function: fn,
      Extend: [true, true],
    });
    const ref = this.doc.context.register(shading);
    const resources = this.page.node.normalizedEntries().Resources;
    let dict = resources.lookupMaybe(PDFName.of("Shading"), PDFDict);
    if (!dict) {
      dict = this.doc.context.obj({});
      resources.set(PDFName.of("Shading"), dict);
    }
    this.foilSeq += 1;
    const key = `Fo${this.foilSeq}`;
    dict.set(PDFName.of(key), ref);
    return key;
  }

  private functionRef(): PDFRef {
    if (this.foilFn) return this.foilFn;
    const functions = [];
    const bounds: number[] = [];
    const encode: number[] = [];
    for (let i = 0; i < FOIL_STOPS.length - 1; i += 1) {
      functions.push(
        this.doc.context.obj({
          FunctionType: 2,
          Domain: [0, 1],
          C0: rgbParts(FOIL_STOPS[i].hex),
          C1: rgbParts(FOIL_STOPS[i + 1].hex),
          N: 1,
        }),
      );
      if (i < FOIL_STOPS.length - 2) bounds.push(FOIL_STOPS[i + 1].t);
      encode.push(0, 1);
    }
    const fn = this.doc.context.obj({
      FunctionType: 3,
      Domain: [0, 1],
      Functions: functions,
      Bounds: bounds,
      Encode: encode,
    });
    this.foilFn = this.doc.context.register(fn);
    return this.foilFn;
  }
}

function rgbParts(hex: string): number[] {
  const c = hexToRgb(hex);
  return [c.r, c.g, c.b];
}

function measure(pen: Pen, font: PDFFont) {
  return (text: string, sizeMm: number) => pen.width(font, text, sizeMm);
}

function drawQr(pen: Pen, value: string, x: number, y: number, size: number) {
  const matrix = qrMatrix(value);
  const units = matrix.size + matrix.quiet * 2;
  const cell = size / units;
  pen.rect(x, y, size, size, LUX.cream);
  const inset = matrix.quiet * cell;
  for (let row = 0; row < matrix.size; row += 1) {
    for (let col = 0; col < matrix.size; col += 1) {
      if (!matrix.get(row, col)) continue;
      pen.rect(x + inset + col * cell, y + inset + row * cell, cell + 0.012, cell + 0.012, LUX.charcoal);
    }
  }
}

function drawFront(pen: Pen, slot: TrimSlot, geometry: PrintGeometry, view: CardViewModel, fonts: Fonts, logo: PDFImage | null) {
  const box = faceLayout(geometry.cardWidth, geometry.cardHeight);
  const colors = palette(view.theme);
  const x = slot.x;
  const y = slot.y;
  const bleed = geometry.bleed;
  pen.rect(x - bleed, y - bleed, geometry.cardWidth + bleed * 2, geometry.cardHeight + bleed * 2, colors.bg);
  const foil = (item: { x: number; y: number; w: number; h: number }) => pen.foil(x + item.x, y + item.y, item.w, item.h);
  foil(box.topRule);
  if (logo) pen.image(logo, x + box.logo.x, y + box.logo.y, box.logo.w, box.logo.h);

  if (view.companyLine) {
    const size = fitTrackedSize(view.companyLine, box.company.w, box.company.max, box.company.min, box.company.tracking, measure(pen, fonts.semibold));
    const line = Math.max(size * 1.2, 2.2);
    const top = box.logo.y + (box.logo.h - line) / 2;
    pen.text(fonts.semibold, view.companyLine, x + box.company.x, y + baselineFromTop(top, size, line), size, colors.text, box.company.tracking);
  }

  const nameSize = fitTrackedSize(view.fullName, box.name.w, box.name.size, box.name.min, box.name.tracking, measure(pen, fonts.semibold));
  pen.text(
    fonts.semibold,
    view.fullName,
    x + box.name.x,
    y + baselineFromTop(box.name.y, nameSize, box.name.h),
    nameSize,
    colors.text,
    box.name.tracking,
  );

  const titleSize = fitTrackedSize(view.jobTitle, box.title.w, box.title.size, box.title.min, box.title.tracking, measure(pen, fonts.regular));
  pen.text(
    fonts.regular,
    view.jobTitle,
    x + box.title.x,
    y + baselineFromTop(box.title.y, titleSize, box.title.h),
    titleSize,
    colors.gold,
    box.title.tracking,
  );

  foil(box.accent);
  const taglineSize = fitTrackedSize(view.tagline, box.tagline.w, box.tagline.size, box.tagline.min, box.tagline.tracking, measure(pen, fonts.semibold));
  pen.text(
    fonts.semibold,
    view.tagline,
    x + box.tagline.x,
    y + baselineFromTop(box.tagline.y, taglineSize, box.tagline.h),
    taglineSize,
    colors.gold,
    box.tagline.tracking,
  );
  foil(box.bottomRule);
}

function drawBack(pen: Pen, slot: TrimSlot, geometry: PrintGeometry, view: CardViewModel, fonts: Fonts) {
  const box = faceLayout(geometry.cardWidth, geometry.cardHeight);
  const colors = palette(view.theme);
  const x = slot.x;
  const y = slot.y;
  const bleed = geometry.bleed;
  pen.rect(x - bleed, y - bleed, geometry.cardWidth + bleed * 2, geometry.cardHeight + bleed * 2, colors.bg);
  const foil = (item: { x: number; y: number; w: number; h: number }) => pen.foil(x + item.x, y + item.y, item.w, item.h);
  foil(box.backTop);
  foil(box.vRule);
  foil(box.backBottom);

  const blocks = contactBlocks({
    phones: view.phones,
    email: view.email,
    website: view.websiteLabel,
    addressLines: view.addressLines,
  });
  for (const block of blocks) {
    pen.text(fonts.semibold, block.label, x + box.columnX, y + baselineFromTop(block.labelY, 1.45, 1.7), 1.45, colors.label, 0.18);
    const font = block.regular ? fonts.regular : fonts.semibold;
    block.lines.forEach((line, index) => {
      const top = block.valueY + index * 2.7;
      const size = fitTrackedSize(line, box.columnW, 2.2, 1.45, 0, measure(pen, font));
      pen.text(font, line, x + box.columnX, y + baselineFromTop(top, size, 2.7), size, colors.text, 0);
    });
  }

  if (view.qrValue) drawQr(pen, view.qrValue, x + box.qr.x, y + box.qr.y, box.qr.size);
}

function addSide(
  doc: PDFDocument,
  geometry: PrintGeometry,
  side: "front" | "back",
  view: CardViewModel,
  fonts: Fonts,
  logo: PDFImage | null,
) {
  const page = doc.addPage([geometry.pageWidth * PT, geometry.pageHeight * PT]);
  const pen = new Pen(page, doc, geometry.pageHeight);
  const slots = side === "front" ? geometry.slots : geometry.backSlots;
  for (const slot of slots) {
    if (side === "front") drawFront(pen, slot, geometry, view, fonts, logo);
    else drawBack(pen, slot, geometry, view, fonts);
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
  let logo: PDFImage | null = null;
  if (assets.loadImage) {
    const png = await assets.loadImage(view.logoSrc);
    if (png) logo = await doc.embedPng(png);
  }

  addSide(doc, geometry, "front", view, fonts, logo);
  addSide(doc, geometry, "back", view, fonts, logo);
  doc.setTitle(`Нэрийн хуудас — ${view.fullName}`);
  doc.setAuthor(view.company || "Эрдэнэс Ган Төмөр ХХК");
  doc.setSubject("Хэвлэмэл нэрийн хуудас");
  doc.setLanguage("mn");
  return doc.save();
}
