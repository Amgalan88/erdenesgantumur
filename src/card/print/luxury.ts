import QRCode from "qrcode";

/** Сайтын theme. Хуучин navy/orange/blue палитрыг энэ картад ашиглахгүй. */
export const LUX = {
  charcoal: "#0D1117",
  cream: "#E8E6E0",
  gold: "#C97D2E",
  taupe: "#8B8878",
} as const;

export const FOIL =
  "linear-gradient(90deg, #F3E2B8 0%, #E8C56A 22%, #C97D2E 50%, #8A4F14 78%, #E0B75A 100%)";

export const FOIL_STOPS: { t: number; hex: string }[] = [
  { t: 0, hex: "#F3E2B8" },
  { t: 0.22, hex: "#E8C56A" },
  { t: 0.5, hex: "#C97D2E" },
  { t: 0.78, hex: "#8A4F14" },
  { t: 1, hex: "#E0B75A" },
];

export const NAME_PLACEHOLDER = "Нэр Овог";
export const TITLE_PLACEHOLDER = "Албан тушаал";
/** Нүүрний доод хэсгийн жижиг шошго. Хоёр загвар дээр алтан өнгө. */
export const TAGLINE = "Магнетит бүтээгдэхүүн үйлдвэрлэгч";
export const DEFAULT_ADDRESS = "Дархан-Уул аймаг, Орхон сум,\n2-р баг, Их булгийн хөндий 1-106 тоот";
export const SITE_URL = "https://www.erdenesgantumur.mn";
export const QR_MM = 18;
export const QR_QUIET = 4;

export type CardTheme = "dark" | "ivory";

export interface CardPalette {
  bg: string;
  text: string;
  gold: string;
  label: string;
}

export function palette(theme: CardTheme): CardPalette {
  if (theme === "ivory") {
    return { bg: LUX.cream, text: LUX.charcoal, gold: LUX.gold, label: LUX.taupe };
  }
  return { bg: LUX.charcoal, text: LUX.cream, gold: LUX.gold, label: LUX.taupe };
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FaceLayout {
  contentW: number;
  topRule: Box;
  logo: Box;
  /** Компанийн нэр логоны баруун талд, нүүрний дээд хэсэгт. */
  company: { x: number; y: number; w: number; h: number; max: number; min: number; tracking: number };
  name: { x: number; y: number; w: number; h: number; size: number; min: number; tracking: number };
  title: { x: number; y: number; w: number; h: number; size: number; min: number; tracking: number };
  /** Нэр, албан тушаалын доор, доод фольгын дээр. Spec-ийн жижиг tracked мөр. */
  tagline: { x: number; y: number; w: number; h: number; size: number; min: number; tracking: number };
  accent: Box;
  bottomRule: Box;
  backTop: Box;
  backBottom: Box;
  columnX: number;
  columnW: number;
  vRule: Box;
  qr: { x: number; y: number; size: number };
}

const COMPANY_GAP = 3.2;

/** Trim-ийн зүүн дээдээс. 90×50 дээр spec-ийн мм. Өөр хэмжээнд баруун/доод ирмэгийг дагана. */
export function faceLayout(cardWidth: number, cardHeight: number): FaceLayout {
  const dx = cardWidth - 90;
  const dy = cardHeight - 50;
  const contentW = Math.max(40, cardWidth - 8);
  const logo: Box = { x: 4, y: 6.5, w: 11, h: 10.78 };
  const companyX = logo.x + logo.w + COMPANY_GAP;
  const companyW = Math.max(20, cardWidth - 4 - companyX);
  return {
    contentW,
    topRule: { x: 4, y: 4, w: contentW, h: 0.2 },
    logo,
    company: { x: companyX, y: logo.y, w: companyW, h: logo.h, max: 3.4, min: 1.7, tracking: 0.18 },
    name: { x: 4, y: 20, w: contentW, h: 7.2, size: 6.4, min: 3.5, tracking: -0.01 },
    title: { x: 4, y: 29.2, w: contentW, h: 2.8, size: 2.3, min: 1.5, tracking: 0.12 },
    accent: { x: 4, y: 35.2, w: Math.min(16, contentW), h: 0.25 },
    bottomRule: { x: 4, y: 45.8 + dy, w: contentW, h: 0.2 },
    tagline: { x: 4, y: 37.85 + dy, w: contentW, h: 2.4, size: 1.85, min: 1.25, tracking: 0.32 },
    backTop: { x: 4, y: 4, w: contentW, h: 0.2 },
    backBottom: { x: 4, y: 45.8 + dy, w: contentW, h: 0.2 },
    columnX: 4,
    columnW: Math.max(28, 54 + dx),
    vRule: { x: 60 + dx, y: 7, w: 0.2, h: 36 },
    qr: { x: 64.5 + dx, y: 16, size: QR_MM },
  };
}

export function trackedWidth(
  text: string,
  sizeMm: number,
  trackingEm: number,
  measure: (text: string, sizeMm: number) => number,
): number {
  const value = text.replace(/\s+/g, " ").trim();
  if (!value) return 0;
  const glyphs = Array.from(value).length;
  return measure(value, sizeMm) + Math.max(0, glyphs - 1) * sizeMm * trackingEm;
}

export function fitTrackedSize(
  text: string,
  maxMm: number,
  maxSize: number,
  minSize: number,
  trackingEm: number,
  measure: (text: string, sizeMm: number) => number,
): number {
  let size = maxSize;
  while (size > minSize + 0.01) {
    if (trackedWidth(text, size, trackingEm, measure) <= maxMm) return Math.round(size * 100) / 100;
    size = Math.round((size - 0.06) * 100) / 100;
  }
  return minSize;
}

/** CSS мөрний дээд ирмэгээс Montserrat-ийн baseline (hhea ascent 968/1000). */
export function baselineFromTop(topMm: number, sizeMm: number, lineMm: number): number {
  return topMm + (lineMm - sizeMm) / 2 + sizeMm * 0.968;
}

export interface ContactBlock {
  label: string;
  lines: string[];
  regular: boolean;
  labelY: number;
  valueY: number;
}

const LABEL_H = 1.7;
const LABEL_GAP = 0.6;
const VALUE_LH = 2.7;
const BLOCK_GAP = 2.1;

/** 3 утас, нэг мөр и-мэйл/вэб, 2 мөр хаяг дээр spec-ийн y-тэй таарна. */
export function contactBlocks(fields: {
  phones: string[];
  email: string;
  website: string;
  addressLines: string[];
}): ContactBlock[] {
  const items: { label: string; lines: string[]; regular: boolean }[] = [];
  if (fields.phones.length) items.push({ label: "УТАС", lines: fields.phones, regular: false });
  if (fields.email) items.push({ label: "И-МЭЙЛ", lines: [fields.email], regular: false });
  if (fields.website) items.push({ label: "ВЭБ", lines: [fields.website], regular: false });
  if (fields.addressLines.length) items.push({ label: "ХАЯГ", lines: fields.addressLines, regular: true });

  let y = 7;
  const round = (value: number) => Math.round(value * 100) / 100;
  return items.map((item) => {
    const labelY = round(y);
    const valueY = round(y + LABEL_H + LABEL_GAP);
    y = valueY + item.lines.length * VALUE_LH + BLOCK_GAP;
    return { ...item, labelY, valueY };
  });
}

export function addressLines(address: string): string[] {
  return address
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function qrMatrix(value: string): { size: number; quiet: number; get: (row: number, col: number) => boolean } {
  const vcard = value.startsWith("BEGIN:VCARD");
  let qr;
  if (!vcard) {
    try {
      qr = QRCode.create(value, { errorCorrectionLevel: "Q", version: 3 });
    } catch {
      qr = QRCode.create(value, { errorCorrectionLevel: "Q" });
    }
  } else {
    qr = QRCode.create(value, { errorCorrectionLevel: "L" });
  }
  return {
    size: qr.modules.size,
    quiet: QR_QUIET,
    get: (row, col) => Boolean(qr.modules.get(row, col)),
  };
}
