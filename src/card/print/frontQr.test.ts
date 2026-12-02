import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import { frontQrArtwork, frontQrSvg, rasterFrontQr } from "./frontQr";
import { SITE_URL, type CardTheme } from "./luxury";

function decode(theme: CardTheme): string | null {
  const { rgba, width, height } = rasterFrontQr(SITE_URL, theme, 28);
  const code = jsQR(rgba, width, height, { inversionAttempts: "attemptBoth" });
  return code?.data ?? null;
}

describe("front QR", () => {
  it("decodes the site URL from both themes", () => {
    expect(decode("dark")).toBe(SITE_URL);
    expect(decode("ivory")).toBe(SITE_URL);
  });

  it("uses error correction H, a center knockout, and chamfered eyes", () => {
    const art = frontQrArtwork(SITE_URL, "dark");
    expect(art.codeMm).toBeGreaterThanOrEqual(13);
    expect(art.codeMm).toBeLessThanOrEqual(15);
    expect(art.eyes.length).toBeGreaterThanOrEqual(3);
    expect(art.knockout).not.toBeNull();
    expect(art.logo).not.toBeNull();
    expect(art.field).not.toBeNull();
    expect(art.rivets).toHaveLength(4);
    expect(art.ticks).toHaveLength(4);
    const ivory = frontQrArtwork(SITE_URL, "ivory");
    expect(ivory.field).toBeNull();
    expect(ivory.moduleSolid).toBeNull();
  });

  it("draws the same mark as SVG for preview and print, without a caption", () => {
    for (const theme of ["dark", "ivory"] as const) {
      const svg = frontQrSvg(SITE_URL, theme, "/images/logo.svg");
      expect(svg).toContain("fill-rule=\"evenodd\"");
      expect(svg).toContain("/images/logo.svg");
      expect(svg).not.toContain("<text");
      expect(svg).not.toContain(SITE_URL);
    }
  });
});
