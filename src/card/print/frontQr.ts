import QRCode from "qrcode";
import { hexToRgb } from "./brand";
import {
  FOIL_STOPS,
  FRONT_QR_CODE_MM,
  FRONT_QR_GAP_MM,
  FRONT_QR_OUTER_MM,
  FRONT_QR_STROKE_MM,
  FRONT_QR_TICK_MM,
  LUX,
  QR_QUIET,
  type CardTheme,
} from "./luxury";

export interface Pt {
  x: number;
  y: number;
}

export interface FrontQrArtwork {
  outerMm: number;
  codeMm: number;
  /** Дан модуль. Харанхуй загварт алтан хавтан дээрх хонхорхой. */
  modules: Pt[][];
  /** Боолт хэлбэрийн нүд: гадна хүрээ, гэрэлт нүх, төв. */
  eyes: { outer: Pt[]; hole: Pt[]; core: Pt[] }[];
  /** Алтан хавтан. Зааны ясан дээр хоосон — модуль нь өөрөө бараан. */
  field: Pt[] | null;
  frame: { outer: Pt[]; inner: Pt[] };
  knockout: Pt[] | null;
  logo: { x: number; y: number; w: number; h: number } | null;
  rivets: { x: number; y: number; r: number }[];
  ticks: { x1: number; y1: number; x2: number; y2: number }[];
  /** Модулийн өнгө. Харанхуй загварт нэг өнгө, зааны ясан дээр сойз. */
  moduleSolid: string | null;
  moduleStops: { t: number; hex: string }[];
  plateStops: { t: number; hex: string }[];
  frameStops: { t: number; hex: string }[];
  bg: string;
  tick: string;
  rivet: string;
  moduleAxis: { x1: number; y1: number; x2: number; y2: number };
  frameAxis: { x1: number; y1: number; x2: number; y2: number };
}

/** Хавтангийн алт. Хамгийн бараан зогсоол ч нүүрсэн дээр хангалттай ялгарна. */
const PLATE_STOPS = [
  { t: 0, hex: "#F3E2B8" },
  { t: 0.42, hex: "#E8C56A" },
  { t: 1, hex: "#E0B75A" },
];

const NAVY_STOPS = [
  { t: 0, hex: "#16304A" },
  { t: 0.42, hex: "#07162B" },
  { t: 0.7, hex: "#0E2240" },
  { t: 1, hex: "#0B1F3A" },
];

/** Alignment-pattern төвүүд, QR хувилбар 1–10. */
const ALIGNMENT: number[][] = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

const PAD = FRONT_QR_TICK_MM + FRONT_QR_STROKE_MM + FRONT_QR_GAP_MM;

export function chamferRect(x: number, y: number, w: number, h: number, cut: number): Pt[] {
  const k = Math.max(0, Math.min(cut, w / 2 - 0.001, h / 2 - 0.001));
  if (k <= 0.001) {
    return [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ];
  }
  return [
    { x: x + k, y },
    { x: x + w - k, y },
    { x: x + w, y: y + k },
    { x: x + w, y: y + h - k },
    { x: x + w - k, y: y + h },
    { x: x + k, y: y + h },
    { x, y: y + h - k },
    { x, y: y + k },
  ];
}

function sample(stops: { t: number; hex: string }[], u: number): string {
  const t = Math.min(1, Math.max(0, u));
  let i = 0;
  while (i < stops.length - 2 && stops[i + 1].t < t) i += 1;
  const a = stops[i];
  const b = stops[i + 1];
  const span = b.t - a.t || 1;
  const f = (t - a.t) / span;
  const ca = hexToRgb(a.hex);
  const cb = hexToRgb(b.hex);
  const mix = (p: number, q: number) => Math.round((p + (q - p) * f) * 255);
  return `#${[mix(ca.r, cb.r), mix(ca.g, cb.g), mix(ca.b, cb.b)].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

function createMatrix(value: string) {
  try {
    return QRCode.create(value, { errorCorrectionLevel: "H" });
  } catch {
    return QRCode.create(value, { errorCorrectionLevel: "Q" });
  }
}

function overlaps(row: number, col: number, size: number, boxes: { row: number; col: number; size: number }[]): boolean {
  return boxes.some((box) => row < box.row + box.size && row + size > box.row && col < box.col + box.size && col + size > box.col);
}

export function frontQrArtwork(value: string, theme: CardTheme): FrontQrArtwork {
  const qr = createMatrix(value);
  const n = qr.modules.size;
  const quiet = QR_QUIET;
  const cell = FRONT_QR_CODE_MM / (n + quiet * 2);
  const bg = theme === "ivory" ? LUX.cream : LUX.charcoal;
  const moduleSolid = theme === "ivory" ? null : LUX.charcoal;

  const finders = [
    { row: 0, col: 0, size: 7 },
    { row: 0, col: n - 7, size: 7 },
    { row: n - 7, col: 0, size: 7 },
  ];
  const alignments: { row: number; col: number; size: number }[] = [];
  for (const row of ALIGNMENT[qr.version] ?? []) {
    for (const col of ALIGNMENT[qr.version] ?? []) {
      const box = { row: row - 2, col: col - 2, size: 5 };
      if (box.row < 0 || box.col < 0 || box.row + 5 > n || box.col + 5 > n) continue;
      if (overlaps(box.row, box.col, 5, finders)) continue;
      alignments.push(box);
    }
  }
  const knockSize = n >= 33 ? 7 : n >= 25 ? 5 : 0;
  const knockout = knockSize
    ? { row: Math.floor((n - knockSize) / 2), col: Math.floor((n - knockSize) / 2), size: knockSize }
    : null;
  if (knockout && (overlaps(knockout.row, knockout.col, knockout.size, finders) || overlaps(knockout.row, knockout.col, knockout.size, alignments))) {
    knockout.size = 0;
  }

  const at = (col: number, row: number, span: number, chamfer: number) => {
    const x = PAD + (quiet + col) * cell;
    const y = PAD + (quiet + row) * cell;
    return chamferRect(x, y, span * cell, span * cell, chamfer * cell);
  };

  const modules: Pt[][] = [];
  const functional = (row: number, col: number) =>
    overlaps(row, col, 1, finders) || overlaps(row, col, 1, alignments) || (knockout !== null && knockout.size > 0 && overlaps(row, col, 1, [knockout]));

  for (let row = 0; row < n; row += 1) {
    for (let col = 0; col < n; col += 1) {
      if (!qr.modules.get(row, col) || functional(row, col)) continue;
      const timing = (row === 6 && col > 7 && col < n - 8) || (col === 6 && row > 7 && row < n - 8);
      modules.push(at(col, row, 1, timing ? 0.14 : 0.3));
    }
  }
  const eyes = [
    ...finders.map((eye) => ({
      outer: at(eye.col, eye.row, 7, 0.62),
      hole: at(eye.col + 1, eye.row + 1, 5, 0.28),
      core: at(eye.col + 2, eye.row + 2, 3, 0.5),
    })),
    ...alignments.map((eye) => ({
      outer: at(eye.col, eye.row, 5, 0.42),
      hole: at(eye.col + 1, eye.row + 1, 3, 0.22),
      core: at(eye.col + 2, eye.row + 2, 1, 0.16),
    })),
  ];

  const plate = FRONT_QR_TICK_MM;
  const plateSize = FRONT_QR_OUTER_MM - plate * 2;
  const cut = 1.05;
  const frame = {
    outer: chamferRect(plate, plate, plateSize, plateSize, cut),
    inner: chamferRect(plate + FRONT_QR_STROKE_MM, plate + FRONT_QR_STROKE_MM, plateSize - FRONT_QR_STROKE_MM * 2, plateSize - FRONT_QR_STROKE_MM * 2, Math.max(0.45, cut - FRONT_QR_STROKE_MM)),
  };

  const rivetR = 0.15;
  const rivets = [0, 1, 2, 3].map((corner) => {
    const right = corner === 1 || corner === 2;
    const bottom = corner === 2 || corner === 3;
    const x = (right ? plate + plateSize : plate) + (right ? -1 : 1) * (cut / 2);
    const y = (bottom ? plate + plateSize : plate) + (bottom ? -1 : 1) * (cut / 2);
    return { x, y, r: rivetR };
  });

  const mid = FRONT_QR_OUTER_MM / 2;
  const tickEnd = FRONT_QR_TICK_MM;
  const far = FRONT_QR_OUTER_MM - FRONT_QR_TICK_MM;
  const ticks = [
    { x1: mid, y1: 0, x2: mid, y2: tickEnd },
    { x1: mid, y1: far, x2: mid, y2: FRONT_QR_OUTER_MM },
    { x1: 0, y1: mid, x2: tickEnd, y2: mid },
    { x1: far, y1: mid, x2: FRONT_QR_OUTER_MM, y2: mid },
  ];

  let knockPath: Pt[] | null = null;
  let logo: FrontQrArtwork["logo"] = null;
  if (knockout && knockout.size > 0) {
    knockPath = at(knockout.col, knockout.row, knockout.size, 0.35);
    const inset = cell * 0.85;
    const x = PAD + (quiet + knockout.col) * cell + inset;
    const y = PAD + (quiet + knockout.row) * cell + inset;
    const side = knockout.size * cell - inset * 2;
    logo = { x, y, w: side, h: side };
  }

  return {
    outerMm: FRONT_QR_OUTER_MM,
    codeMm: FRONT_QR_CODE_MM,
    modules,
    eyes,
    field: theme === "dark" ? chamferRect(PAD, PAD, FRONT_QR_CODE_MM, FRONT_QR_CODE_MM, cell * 0.8) : null,
    frame,
    knockout: knockPath,
    logo,
    rivets,
    ticks,
    moduleSolid,
    moduleStops: NAVY_STOPS,
    plateStops: PLATE_STOPS,
    frameStops: FOIL_STOPS,
    bg,
    tick: theme === "ivory" ? "#8A4F14" : "#E8C56A",
    rivet: "#E8C56A",
    moduleAxis: { x1: PAD, y1: PAD, x2: PAD + FRONT_QR_CODE_MM, y2: PAD + FRONT_QR_CODE_MM * 0.24 },
    frameAxis: { x1: plate, y1: plate + plateSize / 2, x2: plate + plateSize, y2: plate + plateSize / 2 },
  };
}

function pathD(loops: Pt[][]): string {
  return loops
    .map((loop) => `${loop.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join("")}Z`)
    .join("");
}

function stops(id: string, list: { t: number; hex: string }[], axis: FrontQrArtwork["moduleAxis"]): string {
  const marks = list
    .map((stop) => `<stop offset="${(stop.t * 100).toFixed(1)}%" stop-color="${stop.hex}"/>`)
    .join("");
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${axis.x1.toFixed(3)}" y1="${axis.y1.toFixed(3)}" x2="${axis.x2.toFixed(3)}" y2="${axis.y2.toFixed(3)}">${marks}</linearGradient>`;
}

function xml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

/** Урьдчилан харах болон хэвлэх. Вектор, тайлбаргүй. */
export function frontQrSvg(value: string, theme: CardTheme, logoHref?: string | null): string {
  const art = frontQrArtwork(value, theme);
  const id = `fq-${theme}`;
  const logo =
    art.logo && logoHref
      ? `<clipPath id="${id}-logo"><path d="${pathD([chamferRect(art.logo.x, art.logo.y, art.logo.w, art.logo.h, art.logo.w * 0.14)])}"/></clipPath><image href="${xml(logoHref)}" x="${art.logo.x.toFixed(3)}" y="${art.logo.y.toFixed(3)}" width="${art.logo.w.toFixed(3)}" height="${art.logo.h.toFixed(3)}" clip-path="url(#${id}-logo)" preserveAspectRatio="xMidYMid meet"/>`
      : "";
  const moduleFill = art.moduleSolid ?? `url(#${id}-mod)`;
  const eyes = art.eyes
    .map((eye) => `<path d="${pathD([eye.outer, eye.hole])}" fill="${moduleFill}" fill-rule="evenodd"/><path d="${pathD([eye.core])}" fill="${moduleFill}"/>`)
    .join("");
  const field = art.field ? `<path d="${pathD([art.field])}" fill="url(#${id}-plate)"/>` : "";
  const knock = art.knockout ? `<path d="${pathD([art.knockout])}" fill="${art.bg}"/>` : "";
  const rivets = art.rivets.map((dot) => `<circle cx="${dot.x.toFixed(3)}" cy="${dot.y.toFixed(3)}" r="${dot.r.toFixed(3)}" fill="${art.rivet}"/>`).join("");
  const ticks = art.ticks
    .map((line) => `<line x1="${line.x1.toFixed(3)}" y1="${line.y1.toFixed(3)}" x2="${line.x2.toFixed(3)}" y2="${line.y2.toFixed(3)}" stroke="${art.tick}" stroke-width="0.12"/>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${art.outerMm} ${art.outerMm}" width="100%" height="100%" shape-rendering="geometricPrecision">${stops(`${id}-plate`, PLATE_STOPS, art.moduleAxis)}${stops(`${id}-mod`, art.moduleStops, art.moduleAxis)}${stops(`${id}-frame`, art.frameStops, art.frameAxis)}${field}<path d="${pathD([art.frame.outer, art.frame.inner])}" fill="url(#${id}-frame)" fill-rule="evenodd"/>${ticks}${rivets}<path d="${pathD(art.modules)}" fill="${moduleFill}"/>${eyes}${knock}${logo}</svg>`;
}

function paint(data: Uint8ClampedArray, width: number, x: number, y: number, hex: string) {
  if (x < 0 || y < 0 || x >= width) return;
  const height = data.length / 4 / width;
  if (y >= height) return;
  const c = hexToRgb(hex);
  const i = (y * width + x) * 4;
  data[i] = Math.round(c.r * 255);
  data[i + 1] = Math.round(c.g * 255);
  data[i + 2] = Math.round(c.b * 255);
  data[i + 3] = 255;
}

function inside(loop: Pt[], x: number, y: number): boolean {
  let odd = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i];
    const b = loop[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
  }
  return odd;
}

function fillLoop(data: Uint8ClampedArray, width: number, loop: Pt[], colorAt: (x: number, y: number) => string, scale: number, ox: number, oy: number) {
  const pts = loop.map((p) => ({ x: ox + p.x * scale, y: oy + p.y * scale }));
  const minX = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.x))));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(...pts.map((p) => p.x))));
  const minY = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.y))));
  const maxY = Math.min(data.length / 4 / width - 1, Math.ceil(Math.max(...pts.map((p) => p.y))));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (!inside(pts, x + 0.5, y + 0.5)) continue;
      const mx = (x + 0.5 - ox) / scale;
      const my = (y + 0.5 - oy) / scale;
      paint(data, width, x, y, colorAt(mx, my));
    }
  }
}

/** Шалгалтад зориулсан растер. Логоны оронд төвийн цоолборыг будна. */
export function rasterFrontQr(value: string, theme: CardTheme, ppm = 28): { rgba: Uint8ClampedArray; width: number; height: number } {
  const art = frontQrArtwork(value, theme);
  const pad = Math.round(ppm * 1.2);
  const side = Math.ceil(art.outerMm * ppm);
  const width = side + pad * 2;
  const height = width;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const bgAt = () => art.bg;
  for (let i = 0; i < rgba.length; i += 4) {
    const c = hexToRgb(art.bg);
    rgba[i] = Math.round(c.r * 255);
    rgba[i + 1] = Math.round(c.g * 255);
    rgba[i + 2] = Math.round(c.b * 255);
    rgba[i + 3] = 255;
  }
  const brush = (stops: { t: number; hex: string }[], axis: FrontQrArtwork["moduleAxis"]) => (x: number, y: number) => {
    const dx = axis.x2 - axis.x1;
    const dy = axis.y2 - axis.y1;
    const len = dx * dx + dy * dy || 1;
    const u = ((x - axis.x1) * dx + (y - axis.y1) * dy) / len;
    return sample(stops, u);
  };
  fillLoop(rgba, width, art.frame.outer, brush(art.frameStops, art.frameAxis), ppm, pad, pad);
  fillLoop(rgba, width, art.frame.inner, bgAt, ppm, pad, pad);
  if (art.field) fillLoop(rgba, width, art.field, brush(PLATE_STOPS, art.moduleAxis), ppm, pad, pad);
  for (const line of art.ticks) {
    const steps = Math.ceil(Math.hypot(line.x2 - line.x1, line.y2 - line.y1) * ppm);
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const x = Math.round(pad + (line.x1 + (line.x2 - line.x1) * t) * ppm);
      const y = Math.round(pad + (line.y1 + (line.y2 - line.y1) * t) * ppm);
      paint(rgba, width, x, y, art.tick);
      paint(rgba, width, x + 1, y, art.tick);
    }
  }
  for (const dot of art.rivets) {
    const cx = pad + dot.x * ppm;
    const cy = pad + dot.y * ppm;
    const r = dot.r * ppm;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y += 1) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x += 1) {
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) paint(rgba, width, x, y, art.rivet);
      }
    }
  }
  const moduleColor = art.moduleSolid ? () => art.moduleSolid as string : brush(art.moduleStops, art.moduleAxis);
  for (const loop of art.modules) fillLoop(rgba, width, loop, moduleColor, ppm, pad, pad);
  const holeColor = art.field ? brush(PLATE_STOPS, art.moduleAxis) : bgAt;
  for (const eye of art.eyes) {
    fillLoop(rgba, width, eye.outer, moduleColor, ppm, pad, pad);
    fillLoop(rgba, width, eye.hole, holeColor, ppm, pad, pad);
    fillLoop(rgba, width, eye.core, moduleColor, ppm, pad, pad);
  }
  if (art.knockout) fillLoop(rgba, width, art.knockout, bgAt, ppm, pad, pad);
  return { rgba, width, height };
}
