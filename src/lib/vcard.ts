// vCard 3.0 (.vcf). Мөр 75 октетоор хугардаг. Зураг байвал PHOTO талбарт сууна.

export interface VCardInput {
  fullName: string;
  jobTitle?: string | null;
  company?: string | null;
  phones?: string[];
  email?: string | null;
  website?: string | null;
  cardUrl?: string | null;
  address?: string | null;
  photoBase64?: string | null;
  photoType?: string | null;
}

export function escapeVCard(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\n|\r/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function utf8Length(value: string): number {
  return new TextEncoder().encode(value).length;
}

/** RFC 6350-style fold at 75 octets. Continuation lines start with a space. */
export function foldLine(line: string): string {
  if (utf8Length(line) <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let currentBytes = 0;
  let budget = 75;
  for (const ch of line) {
    const bytes = utf8Length(ch);
    if (current && currentBytes + bytes > budget) {
      parts.push(current);
      current = ch;
      currentBytes = bytes;
      budget = 74;
    } else {
      current += ch;
      currentBytes += bytes;
    }
  }
  if (current) parts.push(current);
  return parts.map((part, index) => (index === 0 ? part : ` ${part}`)).join("\r\n");
}

/** Монгол 8 оронтой дугаарыг +976 болгоно. Хоосон бол хоосон мөр. */
export function normalizeTel(phone: string): string {
  const trimmed = phone.trim();
  if (!trimmed) return "";
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  if (hasPlus) return `+${digits}`;
  if (digits.startsWith("976") && digits.length >= 11) return `+${digits}`;
  if (digits.length === 8) return `+976${digits}`;
  return `+${digits}`;
}

export function photoTypeToken(mime: string): string | null {
  switch (mime.toLowerCase().split(";")[0].trim()) {
    case "image/jpeg":
    case "image/jpg":
      return "JPEG";
    case "image/png":
      return "PNG";
    case "image/webp":
      return "WEBP";
    case "image/gif":
      return "GIF";
    default:
      return null;
  }
}

export function buildVCard(input: VCardInput): string {
  const lines: string[] = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `FN:${escapeVCard(input.fullName.trim())}`,
    `N:;${escapeVCard(input.fullName.trim())};;;`,
  ];
  if (input.company?.trim()) lines.push(`ORG:${escapeVCard(input.company.trim())}`);
  if (input.jobTitle?.trim()) lines.push(`TITLE:${escapeVCard(input.jobTitle.trim())}`);
  for (const phone of input.phones ?? []) {
    const tel = normalizeTel(phone);
    if (tel) lines.push(`TEL;TYPE=VOICE:${tel}`);
  }
  if (input.email?.trim()) lines.push(`EMAIL;TYPE=INTERNET:${escapeVCard(input.email.trim())}`);
  if (input.website?.trim()) lines.push(`URL:${escapeVCard(input.website.trim())}`);
  if (input.cardUrl?.trim()) lines.push(`URL:${escapeVCard(input.cardUrl.trim())}`);
  if (input.address?.trim()) {
    lines.push(`ADR;TYPE=WORK:;;${escapeVCard(input.address.trim())};;;;`);
  }
  if (input.photoBase64 && input.photoType) {
    lines.push(`PHOTO;ENCODING=b;TYPE=${input.photoType}:${input.photoBase64}`);
  }
  lines.push("END:VCARD");
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

export function vcardFilename(slug: string): string {
  const safe = slug.replace(/[^a-z0-9-]/gi, "") || "contact";
  return `${safe}.vcf`;
}

export function downloadVCard(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/vcard;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".vcf") ? filename : `${filename}.vcf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Зургийг vCard PHOTO болгоно. SVG болон хэт том файлыг алгасна. */
export async function imageUrlToPhoto(
  url: string,
): Promise<{ base64: string; type: string } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const type = photoTypeToken(blob.type);
    if (!type || blob.size > 1_200_000) return null;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return { base64: btoa(binary), type };
  } catch {
    return null;
  }
}
