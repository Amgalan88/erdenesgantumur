import { describe, expect, it } from "vitest";
import { cropMarkLines, printGeometry, type PrintGeometry, type TrimSlot } from "./geometry";

const sizes = ["90x50", "85x55"] as const;

function overlaps(a: TrimSlot, b: TrimSlot, w: number, h: number): boolean {
  return a.x < b.x + w - 0.05 && b.x < a.x + w - 0.05 && a.y < b.y + h - 0.05 && b.y < a.y + h - 0.05;
}

function insidePage(slot: TrimSlot, g: PrintGeometry): boolean {
  return slot.x >= -0.01 && slot.y >= -0.01 && slot.x + g.cardWidth <= g.pageWidth + 0.01 && slot.y + g.cardHeight <= g.pageHeight + 0.01;
}

function lineHitsTrim(line: { x1: number; y1: number; x2: number; y2: number }, slot: TrimSlot, w: number, h: number): boolean {
  const minX = Math.min(line.x1, line.x2);
  const maxX = Math.max(line.x1, line.x2);
  const minY = Math.min(line.y1, line.y2);
  const maxY = Math.max(line.y1, line.y2);
  const ix = Math.min(maxX, slot.x + w) - Math.max(minX, slot.x);
  const iy = Math.min(maxY, slot.y + h) - Math.max(minY, slot.y);
  return ix > 0.05 && iy > 0.05;
}

describe("printGeometry", () => {
  it("prints one 90×50 mm card at exact trim size", () => {
    const g = printGeometry({ size: "90x50", layout: "single", bleed: false, crops: false });
    expect(g.pageWidth).toBe(90);
    expect(g.pageHeight).toBe(50);
    expect(g.slots).toEqual([{ x: 0, y: 0 }]);
    expect(g.bleed).toBe(0);
  });

  it("adds 3 mm bleed on every side of a single card", () => {
    const g = printGeometry({ size: "90x50", layout: "single", bleed: true, crops: false });
    expect(g.pageWidth).toBe(96);
    expect(g.pageHeight).toBe(56);
    expect(g.slots[0]).toEqual({ x: 3, y: 3 });
  });

  it("adds bleed and crop-mark margin on the 85×55 mm card", () => {
    const g = printGeometry({ size: "85x55", layout: "single", bleed: true, crops: true });
    expect(g.pageWidth).toBe(85 + 14);
    expect(g.pageHeight).toBe(55 + 14);
    expect(g.slots[0]).toEqual({ x: 7, y: 7 });
    expect(cropMarkLines(g)).toHaveLength(8);
  });

  it("places 10 cards on A4 without overlapping trims", () => {
    for (const size of sizes) {
      for (const bleed of [false, true]) {
        for (const crops of [false, true]) {
          const g = printGeometry({ size, layout: "sheet", bleed, crops });
          expect(g.pageWidth).toBe(210);
          expect(g.pageHeight).toBe(297);
          expect(g.slots).toHaveLength(10);
          expect(g.backSlots).toHaveLength(10);
          for (const slot of [...g.slots, ...g.backSlots]) expect(insidePage(slot, g)).toBe(true);
          for (let i = 0; i < g.slots.length; i += 1) {
            for (let j = i + 1; j < g.slots.length; j += 1) {
              expect(overlaps(g.slots[i], g.slots[j], g.cardWidth, g.cardHeight)).toBe(false);
            }
          }
          const frontXs = g.slots.map((slot) => slot.x).sort((a, b) => a - b);
          const backXs = g.backSlots.map((slot) => slot.x).sort((a, b) => a - b);
          expect(backXs).toEqual(frontXs);
          expect(g.backSlots[0].x).toBeCloseTo(g.pageWidth - g.slots[0].x - g.cardWidth, 2);
          expect(g.backSlots[0].y).toBe(g.slots[0].y);
        }
      }
    }
  });

  it("keeps crop marks outside the trim", () => {
    const cases = [
      printGeometry({ size: "90x50", layout: "single", bleed: true, crops: true }),
      printGeometry({ size: "85x55", layout: "sheet", bleed: true, crops: true }),
      printGeometry({ size: "90x50", layout: "sheet", bleed: false, crops: true }),
    ];
    for (const g of cases) {
      const lines = cropMarkLines(g);
      if (g.cropMark <= 0) {
        expect(lines).toHaveLength(0);
        continue;
      }
      expect(lines.length).toBeGreaterThan(0);
      for (const line of lines) {
        for (const slot of g.slots) {
          expect(lineHitsTrim(line, slot, g.cardWidth, g.cardHeight)).toBe(false);
        }
        for (const value of [line.x1, line.x2]) {
          expect(value).toBeGreaterThanOrEqual(-0.01);
          expect(value).toBeLessThanOrEqual(g.pageWidth + 0.01);
        }
        for (const value of [line.y1, line.y2]) {
          expect(value).toBeGreaterThanOrEqual(-0.01);
          expect(value).toBeLessThanOrEqual(g.pageHeight + 0.01);
        }
      }
    }
  });
});
