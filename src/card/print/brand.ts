/** Нийтийн сайт болон /card-тай ижил брэнд. */
export const BRAND = {
  navy: "#0b1f3a",
  navyDeep: "#07162b",
  blue: "#2f6bff",
  blueSoft: "#9db8ff",
  orange: "#f37021",
  bg: "#f4f6fa",
  ink: "#0f1b2d",
  muted: "#5b6b82",
  white: "#ffffff",
} as const;

/** Нүүр, ар талын мм хэмжээс. HTML болон PDF хоёулаа үүнийг ашиглана. */
export const SPEC = {
  pad: 4.2,
  logo: 9.4,
  photo: 12.6,
  bar: 2.3,
  headerBand: 11.2,
  accent: 0.7,
  backLogo: 6.6,
  backGap: 2.4,
} as const;

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const n = hex.replace("#", "");
  return {
    r: Number.parseInt(n.slice(0, 2), 16) / 255,
    g: Number.parseInt(n.slice(2, 4), 16) / 255,
    b: Number.parseInt(n.slice(4, 6), 16) / 255,
  };
}
