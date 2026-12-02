import { describe, expect, it } from "vitest";
import { buildVCard, escapeVCard, foldLine, normalizeTel, photoTypeToken, vcardFilename } from "./vcard";

describe("normalizeTel", () => {
  it("adds the Mongolia country code to 8-digit numbers", () => {
    expect(normalizeTel("8801-9166")).toBe("+97688019166");
    expect(normalizeTel("8520-5258")).toBe("+97685205258");
    expect(normalizeTel("+976 9908 4178")).toBe("+97699084178");
  });

  it("returns empty for blank input", () => {
    expect(normalizeTel("  ")).toBe("");
    expect(normalizeTel("abc")).toBe("");
  });
});

describe("buildVCard", () => {
  const card = buildVCard({
    fullName: "Эрдэнэс Ган Төмөр ХХК",
    jobTitle: "Магнетит нунтаг үйлдвэрлэгч",
    company: "Эрдэнэс, Ган; Төмөр",
    phones: ["8801-9166", "8520-5258", ""],
    email: "erdenesgantumur@gmail.com",
    website: "https://www.erdenesgantumur.mn",
    cardUrl: "https://www.erdenesgantumur.mn/card/erdenes-gan-tumur",
    address: "Дархан-Уул аймаг\nОрхон сум",
    photoBase64: "A".repeat(180),
    photoType: "JPEG",
  });

  it("uses CRLF and the vCard 3 envelope", () => {
    expect(card.startsWith("BEGIN:VCARD\r\nVERSION:3.0\r\n")).toBe(true);
    expect(card.endsWith("\r\nEND:VCARD\r\n")).toBe(true);
    expect(card).toContain("FN:Эрдэнэс Ган Төмөр ХХК");
    expect(card).toContain("TEL;TYPE=VOICE:+97688019166");
    expect(card).toContain("TEL;TYPE=VOICE:+97685205258");
    expect(card).toContain("EMAIL;TYPE=INTERNET:erdenesgantumur@gmail.com");
  });

  it("escapes commas, semicolons, and newlines", () => {
    expect(card).toContain("ORG:Эрдэнэс\\, Ган\\; Төмөр");
    expect(card).toContain("ADR;TYPE=WORK:;;Дархан-Уул аймаг\\nОрхон сум;;;;");
    expect(escapeVCard("a\\b")).toBe("a\\\\b");
  });

  it("folds the photo line to 75 octets", () => {
    const physical = card.split("\r\n");
    expect(physical.some((line) => line.startsWith("PHOTO;ENCODING=b;TYPE=JPEG:"))).toBe(true);
    for (const line of physical) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    const unfolded = physical
      .map((line, index) => (index > 0 && line.startsWith(" ") ? line.slice(1) : line))
      .join("");
    expect(unfolded).toContain(`PHOTO;ENCODING=b;TYPE=JPEG:${"A".repeat(180)}`);
  });

  it("omits the photo when there is no payload", () => {
    const plain = buildVCard({ fullName: "Болд", phones: ["99084178"] });
    expect(plain).not.toContain("PHOTO");
    expect(plain).toContain("TEL;TYPE=VOICE:+97699084178");
  });
});

describe("foldLine and photo types", () => {
  it("leaves short lines untouched", () => {
    expect(foldLine("FN:Bold")).toBe("FN:Bold");
  });

  it("maps mime types and rejects svg", () => {
    expect(photoTypeToken("image/jpeg")).toBe("JPEG");
    expect(photoTypeToken("image/png; charset=binary")).toBe("PNG");
    expect(photoTypeToken("image/svg+xml")).toBeNull();
  });

  it("builds a safe download name from the slug", () => {
    expect(vcardFilename("erdenes-gan-tumur")).toBe("erdenes-gan-tumur.vcf");
    expect(vcardFilename("../x")).toBe("x.vcf");
  });
});
