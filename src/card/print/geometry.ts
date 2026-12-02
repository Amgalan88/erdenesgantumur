export const BLEED_MM = 3;
export const CROP_MARK_MM = 4;
export const CROP_GAP_MM = 1.2;
export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;
const SHEET_COLS = 2;
const SHEET_ROWS = 5;
const SHEET_COUNT = SHEET_COLS * SHEET_ROWS;

export type CardSizeId = "90x50" | "85x55";
export type PrintLayout = "single" | "sheet";

export const CARD_SIZES: Record<CardSizeId, { width: number; height: number; label: string }> = {
  "90x50": { width: 90, height: 50, label: "90×50 мм" },
  "85x55": { width: 85, height: 55, label: "85×55 мм" },
};

export interface TrimSlot {
  x: number;
  y: number;
}

export interface MarkLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PrintGeometry {
  pageWidth: number;
  pageHeight: number;
  cardWidth: number;
  cardHeight: number;
  bleed: number;
  cropMark: number;
  slots: TrimSlot[];
  backSlots: TrimSlot[];
  /** A4 багтаалт bleed эсвэл тайрах тэмдгийг богиносгосон үед. */
  note: string | null;
}

export function roundMm(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatMm(value: number): string {
  const rounded = roundMm(value);
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function printGeometry(opts: {
  size: CardSizeId;
  layout: PrintLayout;
  bleed: boolean;
  crops: boolean;
}): PrintGeometry {
  const card = CARD_SIZES[opts.size];
  if (opts.layout === "single") return singleGeometry(card.width, card.height, opts.bleed, opts.crops);
  return sheetGeometry(card.width, card.height, opts.bleed, opts.crops);
}

function singleGeometry(cardWidth: number, cardHeight: number, wantBleed: boolean, wantCrops: boolean): PrintGeometry {
  const bleed = wantBleed ? BLEED_MM : 0;
  const cropMark = wantCrops ? CROP_MARK_MM : 0;
  const gap = wantCrops && !wantBleed ? CROP_GAP_MM : 0;
  const inset = roundMm(bleed + gap + cropMark);
  const slots = [{ x: inset, y: inset }];
  return {
    pageWidth: roundMm(cardWidth + inset * 2),
    pageHeight: roundMm(cardHeight + inset * 2),
    cardWidth,
    cardHeight,
    bleed,
    cropMark,
    slots,
    backSlots: slots.map((slot) => ({ ...slot })),
    note: null,
  };
}

function sheetGeometry(cardWidth: number, cardHeight: number, wantBleed: boolean, wantCrops: boolean): PrintGeometry {
  const freeW = A4_WIDTH_MM - SHEET_COLS * cardWidth;
  const freeH = A4_HEIGHT_MM - SHEET_ROWS * cardHeight;
  const requestedBleed = wantBleed ? BLEED_MM : 0;
  const requestedCrop = wantCrops ? CROP_MARK_MM : 0;
  const bleedSteps = steps(requestedBleed);
  const cropSteps = steps(requestedCrop);

  let chosen: { bleed: number; crop: number; gutterX: number; gutterY: number; marginX: number; marginY: number } | null = null;
  let bestRank = -1;

  for (const bleed of bleedSteps) {
    for (const crop of cropSteps) {
      const fit = fitSheet(freeW, freeH, bleed, crop);
      if (!fit) continue;
      const bleedScore = requestedBleed ? bleed / requestedBleed : 1;
      const cropScore = requestedCrop ? crop / requestedCrop : 1;
      const rank = bleedScore * cropScore * 100 + bleed + crop;
      if (rank > bestRank) {
        bestRank = rank;
        chosen = { bleed, crop, ...fit };
      }
    }
  }

  if (!chosen) {
    chosen = {
      bleed: 0,
      crop: 0,
      gutterX: 0,
      gutterY: 0,
      marginX: roundMm(freeW / 2),
      marginY: roundMm(freeH / 2),
    };
  }

  const slots = placeSlots(cardWidth, cardHeight, chosen.marginX, chosen.marginY, chosen.gutterX, chosen.gutterY);
  const backSlots = slots.map((slot) => ({
    x: roundMm(A4_WIDTH_MM - slot.x - cardWidth),
    y: slot.y,
  }));

  return {
    pageWidth: A4_WIDTH_MM,
    pageHeight: A4_HEIGHT_MM,
    cardWidth,
    cardHeight,
    bleed: chosen.bleed,
    cropMark: chosen.crop,
    slots,
    backSlots,
    note: sheetNote(wantBleed ? BLEED_MM : 0, chosen.bleed, wantCrops ? CROP_MARK_MM : 0, chosen.crop),
  };
}

function steps(max: number): number[] {
  const out: number[] = [];
  for (let value = max; value >= 0; value -= 0.5) out.push(roundMm(value));
  if (out[out.length - 1] !== 0) out.push(0);
  return out;
}

function fitSheet(freeW: number, freeH: number, bleed: number, crop: number): { gutterX: number; gutterY: number; marginX: number; marginY: number } | null {
  const gap = crop > 0 && bleed === 0 ? CROP_GAP_MM : 0;
  const marginNeed = bleed + crop + gap;
  const innerMark = crop === 0 ? 0 : Math.min(crop, 1.5) * 2;
  const computedGutter = 2 * bleed + innerMark + (crop > 0 && bleed === 0 ? CROP_GAP_MM : 0);
  const gutterNeed = computedGutter === 0 ? 2 : computedGutter;
  const needW = 2 * marginNeed + (SHEET_COLS - 1) * gutterNeed;
  const needH = 2 * marginNeed + (SHEET_ROWS - 1) * gutterNeed;
  if (needW > freeW + 0.05 || needH > freeH + 0.05) return null;

  const gutterX = gutterNeed;
  const gutterY = gutterNeed;
  const marginX = (freeW - (SHEET_COLS - 1) * gutterX) / 2;
  const marginY = (freeH - (SHEET_ROWS - 1) * gutterY) / 2;
  if (marginX + 0.01 < marginNeed || marginY + 0.01 < marginNeed) return null;
  return {
    gutterX: roundMm(gutterX),
    gutterY: roundMm(gutterY),
    marginX: roundMm(marginX),
    marginY: roundMm(marginY),
  };
}

function placeSlots(cardWidth: number, cardHeight: number, marginX: number, marginY: number, gutterX: number, gutterY: number): TrimSlot[] {
  const slots: TrimSlot[] = [];
  for (let row = 0; row < SHEET_ROWS; row += 1) {
    for (let col = 0; col < SHEET_COLS; col += 1) {
      slots.push({
        x: roundMm(marginX + col * (cardWidth + gutterX)),
        y: roundMm(marginY + row * (cardHeight + gutterY)),
      });
    }
  }
  return slots;
}

function sheetNote(requestedBleed: number, bleed: number, requestedCrop: number, crop: number): string | null {
  const parts: string[] = [];
  if (requestedBleed > bleed) parts.push(`bleed ${formatMm(bleed)} мм`);
  if (requestedCrop > crop) parts.push(crop <= 0 ? "тайрах тэмдэг багтахгүй" : `тайрах тэмдэг ${formatMm(crop)} мм`);
  if (!parts.length) return null;
  return `A4 дээр 10 карт багтаахын тулд ${parts.join(", ")} болгож багтаалаа.`;
}

function neighborGap(slots: TrimSlot[], slot: TrimSlot, cardWidth: number, cardHeight: number, dir: "left" | "right" | "up" | "down"): number | null {
  let best: number | null = null;
  for (const other of slots) {
    if (other === slot) continue;
    let gap: number | null = null;
    if (dir === "left" && Math.abs(other.y - slot.y) < 0.3 && other.x < slot.x) gap = slot.x - (other.x + cardWidth);
    if (dir === "right" && Math.abs(other.y - slot.y) < 0.3 && other.x > slot.x) gap = other.x - (slot.x + cardWidth);
    if (dir === "up" && Math.abs(other.x - slot.x) < 0.3 && other.y < slot.y) gap = slot.y - (other.y + cardHeight);
    if (dir === "down" && Math.abs(other.x - slot.x) < 0.3 && other.y > slot.y) gap = other.y - (slot.y + cardHeight);
    if (gap != null && gap >= -0.05 && (best == null || gap < best)) best = gap;
  }
  return best;
}

/** Тайрах тэмдэг trim-ээс гадагш, bleed-ийн гадна талд. */
export function cropMarkLines(geometry: PrintGeometry, slots: TrimSlot[] = geometry.slots): MarkLine[] {
  if (geometry.cropMark <= 0) return [];
  const start = geometry.bleed > 0 ? geometry.bleed : CROP_GAP_MM;
  const lines: MarkLine[] = [];

  const available = (edgeSpace: number, gap: number | null) => {
    const limit = gap == null ? edgeSpace : Math.min(edgeSpace, gap / 2);
    return Math.min(geometry.cropMark, limit - start);
  };

  const push = (x1: number, y1: number, x2: number, y2: number) => {
    if (Math.abs(x2 - x1) + Math.abs(y2 - y1) < 0.8) return;
    lines.push({ x1: roundMm(x1), y1: roundMm(y1), x2: roundMm(x2), y2: roundMm(y2) });
  };

  for (const slot of slots) {
    const right = slot.x + geometry.cardWidth;
    const bottom = slot.y + geometry.cardHeight;
    const lenLeft = available(slot.x, neighborGap(slots, slot, geometry.cardWidth, geometry.cardHeight, "left"));
    const lenRight = available(geometry.pageWidth - right, neighborGap(slots, slot, geometry.cardWidth, geometry.cardHeight, "right"));
    const lenUp = available(slot.y, neighborGap(slots, slot, geometry.cardWidth, geometry.cardHeight, "up"));
    const lenDown = available(geometry.pageHeight - bottom, neighborGap(slots, slot, geometry.cardWidth, geometry.cardHeight, "down"));

    push(slot.x - start - lenLeft, slot.y, slot.x - start, slot.y);
    push(slot.x, slot.y - start - lenUp, slot.x, slot.y - start);
    push(right + start, slot.y, right + start + lenRight, slot.y);
    push(right, slot.y - start - lenUp, right, slot.y - start);
    push(slot.x - start - lenLeft, bottom, slot.x - start, bottom);
    push(slot.x, bottom + start, slot.x, bottom + start + lenDown);
    push(right + start, bottom, right + start + lenRight, bottom);
    push(right, bottom + start, right, bottom + start + lenDown);
  }

  return lines;
}

export function sheetCount(): number {
  return SHEET_COUNT;
}
