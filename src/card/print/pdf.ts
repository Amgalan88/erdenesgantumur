import {
  PDFDocument,
  PDFDict,
  PDFName,
  PDFOperator,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type PDFRef,
  appendBezierCurve,
  clip,
  clipEvenOdd,
  closePath,
  endPath,
  fill,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  setFillingRgbColor,
  setLineWidth,
  setStrokingRgbColor,
  stroke,
} from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { hexToRgb } from "./brand";
import { chamferRect, frontQrArtwork, type Pt } from "./frontQr";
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
  trackedWidth,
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
  private shadeFns = new Map<string, PDFRef>();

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
    // PDF-ийн Tc нь цэгийн хэмжээтэй. CSS-ийн em-тэй тааруулж фонтын хэмжээгээр үржүүлнэ.
    const spacing = trackingEm * this.pt(sizeMm);
    if (trackingEm) this.page.pushOperators(PDFOperator.of("Tc" as never, [spacing.toFixed(4)]));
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

  private loops(paths: Pt[][], x: number, y: number) {
    const ops = [];
    for (const loop of paths) {
      loop.forEach((point, index) => {
        const op = index === 0 ? moveTo : lineTo;
        ops.push(op(this.pt(x + point.x), this.y(y + point.y)));
      });
      ops.push(closePath());
    }
    return ops;
  }

  private paintRgb(hex: string) {
    const c = hexToRgb(hex);
    return setFillingRgbColor(c.r, c.g, c.b);
  }

  fillShape(paths: Pt[][], x: number, y: number, hex: string) {
    this.page.pushOperators(this.paintRgb(hex), ...this.loops(paths, x, y), fill());
  }

  punchShape(paths: Pt[][], x: number, y: number, hex: string) {
    this.page.pushOperators(this.paintRgb(hex), ...this.loops(paths, x, y), PDFOperator.of("f*" as never, []));
  }

  shadeShape(paths: Pt[][], x: number, y: number, stops: { t: number; hex: string }[], axis: { x1: number; y1: number; x2: number; y2: number }) {
    const fn = this.stopsRef(stops);
    const name = this.bindShade(fn, this.pt(x + axis.x1), this.y(y + axis.y1), this.pt(x + axis.x2), this.y(y + axis.y2));
    this.page.pushOperators(
      pushGraphicsState(),
      ...this.loops(paths, x, y),
      clipEvenOdd(),
      endPath(),
      PDFOperator.of("sh" as never, [PDFName.of(name)]),
      popGraphicsState(),
    );
  }

  clipDraw(paths: Pt[][], x: number, y: number, draw: () => void) {
    this.page.pushOperators(pushGraphicsState(), ...this.loops(paths, x, y), clip(), endPath());
    draw();
    this.page.pushOperators(popGraphicsState());
  }

  dot(x: number, y: number, r: number, hex: string) {
    const k = 0.551784;
    const cx = this.pt(x);
    const cy = this.y(y);
    const cr = this.pt(r);
    this.page.pushOperators(
      this.paintRgb(hex),
      moveTo(cx + cr, cy),
      appendBezierCurve(cx + cr, cy + k * cr, cx + k * cr, cy + cr, cx, cy + cr),
      appendBezierCurve(cx - k * cr, cy + cr, cx - cr, cy + k * cr, cx - cr, cy),
      appendBezierCurve(cx - cr, cy - k * cr, cx - k * cr, cy - cr, cx, cy - cr),
      appendBezierCurve(cx + k * cr, cy - cr, cx + cr, cy - k * cr, cx + cr, cy),
      closePath(),
      fill(),
    );
  }

  hairline(x1: number, y1: number, x2: number, y2: number, widthMm: number, hex: string) {
    const c = hexToRgb(hex);
    this.page.pushOperators(
      pushGraphicsState(),
      setStrokingRgbColor(c.r, c.g, c.b),
      setLineWidth(this.pt(widthMm)),
      moveTo(this.pt(x1), this.y(y1)),
      lineTo(this.pt(x2), this.y(y2)),
      stroke(),
      popGraphicsState(),
    );
  }

  private stopsRef(stops: { t: number; hex: string }[]): PDFRef {
    const key = stops.map((stop) => `${stop.t}${stop.hex}`).join("|");
    const cached = this.shadeFns.get(key);
    if (cached) return cached;
    const functions = [];
    const bounds: number[] = [];
    const encode: number[] = [];
    for (let i = 0; i < stops.length - 1; i += 1) {
      functions.push(
        this.doc.context.obj({
          FunctionType: 2,
          Domain: [0, 1],
          C0: rgbParts(stops[i].hex),
          C1: rgbParts(stops[i + 1].hex),
          N: 1,
        }),
      );
      if (i < stops.length - 2) bounds.push(stops[i + 1].t);
      encode.push(0, 1);
    }
    const fn = this.doc.context.register(
      this.doc.context.obj({ FunctionType: 3, Domain: [0, 1], Functions: functions, Bounds: bounds, Encode: encode }),
    );
    this.shadeFns.set(key, fn);
    return fn;
  }

  private bindShade(fn: PDFRef, x0: number, y0: number, x1: number, y1: number): string {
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
    const key = `Fq${this.foilSeq}`;
    dict.set(PDFName.of(key), ref);
    return key;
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
  const taglineWidth = trackedWidth(view.tagline, taglineSize, box.tagline.tracking, measure(pen, fonts.semibold));
  const taglineX = box.tagline.x + Math.max(0, (box.tagline.w - taglineWidth) / 2);
  pen.text(
    fonts.semibold,
    view.tagline,
    x + taglineX,
    y + baselineFromTop(box.tagline.y, taglineSize, box.tagline.h),
    taglineSize,
    colors.gold,
    box.tagline.tracking,
  );
  foil(box.bottomRule);
  if (view.qrValue) drawFrontQr(pen, view.qrValue, view.theme, x + box.frontQr.x, y + box.frontQr.y, logo);
}

function drawFrontQr(pen: Pen, value: string, theme: CardViewModel["theme"], x: number, y: number, logo: PDFImage | null) {
  const art = frontQrArtwork(value, theme);
  if (art.field) pen.shadeShape([art.field], x, y, art.plateStops, art.moduleAxis);
  pen.shadeShape([art.frame.outer, art.frame.inner], x, y, art.frameStops, art.frameAxis);
  for (const line of art.ticks) pen.hairline(x + line.x1, y + line.y1, x + line.x2, y + line.y2, 0.12, art.tick);
  for (const dot of art.rivets) pen.dot(x + dot.x, y + dot.y, dot.r, art.rivet);
  if (art.moduleSolid) pen.fillShape(art.modules, x, y, art.moduleSolid);
  else pen.shadeShape(art.modules, x, y, art.moduleStops, art.moduleAxis);
  for (const eye of art.eyes) {
    if (art.moduleSolid) {
      pen.punchShape([eye.outer, eye.hole], x, y, art.moduleSolid);
      pen.fillShape([eye.core], x, y, art.moduleSolid);
    } else {
      pen.shadeShape([eye.outer, eye.hole], x, y, art.moduleStops, art.moduleAxis);
      pen.shadeShape([eye.core], x, y, art.moduleStops, art.moduleAxis);
    }
  }
  if (art.knockout) pen.fillShape([art.knockout], x, y, art.bg);
  const mark = art.logo;
  if (logo && mark) {
    const clip = chamferRect(mark.x, mark.y, mark.w, mark.h, mark.w * 0.14);
    pen.clipDraw([clip], x, y, () => pen.image(logo, x + mark.x, y + mark.y, mark.w, mark.h));
  }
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
