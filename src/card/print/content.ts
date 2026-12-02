import QRCode from "qrcode";
import { STATIC_CARD } from "../fallback";
import { displayUrl, safeHttpUrl } from "../model";
import { escapeVCard, normalizeTel } from "../../lib/vcard";
import type { CardSizeId, PrintLayout } from "./geometry";
import { DEFAULT_ADDRESS, NAME_PLACEHOLDER, QR_MM, SITE_URL, TAGLINE, TITLE_PLACEHOLDER, addressLines, type CardTheme } from "./luxury";

export const CARD_PUBLIC_URL = `https://www.erdenesgantumur.mn/card/${STATIC_CARD.slug}`;
export const DEFAULT_LOGO_SRC = STATIC_CARD.logo_path || "/images/logo.svg";
export { SITE_URL };

export type QrMode = "card" | "url" | "vcard";

export interface PrintForm {
  fullName: string;
  jobTitle: string;
  company: string;
  phones: string[];
  email: string;
  website: string;
  address: string;
  photoDataUrl: string | null;
  logoDataUrl: string | null;
  qrEnabled: boolean;
  qrMode: QrMode;
  qrCustomUrl: string;
  theme: CardTheme;
  size: CardSizeId;
  bleed: boolean;
  crops: boolean;
  layout: PrintLayout;
}

export interface CardViewModel {
  theme: CardTheme;
  fullName: string;
  jobTitle: string;
  company: string;
  companyLine: string;
  tagline: string;
  phones: string[];
  email: string;
  websiteLabel: string;
  address: string;
  addressLines: string[];
  logoSrc: string;
  photoSrc: string | null;
  qrValue: string | null;
  qrBoxMm: number;
}

export function defaultPrintForm(): PrintForm {
  return {
    fullName: "",
    jobTitle: "",
    company: STATIC_CARD.company ?? "",
    phones: [STATIC_CARD.phone ?? "", ...STATIC_CARD.extra_phones].map((phone) => phone.trim()).filter(Boolean),
    email: STATIC_CARD.email ?? "",
    website: STATIC_CARD.website ?? "",
    address: DEFAULT_ADDRESS,
    photoDataUrl: null,
    logoDataUrl: null,
    qrEnabled: true,
    qrMode: "url",
    qrCustomUrl: SITE_URL,
    theme: "dark",
    size: "90x50",
    bleed: true,
    crops: false,
    layout: "single",
  };
}

export function cleanPhones(phones: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of phones) {
    const phone = raw.trim();
    if (!phone || seen.has(phone)) continue;
    seen.add(phone);
    out.push(phone);
    if (out.length >= 8) break;
  }
  return out;
}

export function sameParty(a: string, b: string): boolean {
  const norm = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");
  return norm(a) === norm(b);
}

function vcardLines(fields: { fullName: string; company?: string; jobTitle?: string; phones: string[]; email?: string; website?: string | null }): string {
  const lines = ["BEGIN:VCARD", "VERSION:3.0", `FN:${escapeVCard(fields.fullName)}`];
  if (fields.company && !sameParty(fields.company, fields.fullName)) lines.push(`ORG:${escapeVCard(fields.company)}`);
  if (fields.jobTitle?.trim()) lines.push(`TITLE:${escapeVCard(fields.jobTitle.trim())}`);
  for (const phone of fields.phones) {
    const tel = normalizeTel(phone);
    if (tel) lines.push(`TEL:${tel}`);
  }
  if (fields.email?.trim()) lines.push(`EMAIL:${fields.email.trim()}`);
  if (fields.website) lines.push(`URL:${fields.website}`);
  lines.push("END:VCARD");
  return lines.join("\n");
}

/** QR дээрх богино vCard. Урт хаяг багтахгүй — 50 мм дээр модуль хэт жижгэрнэ. */
export function vcardQrText(form: Pick<PrintForm, "fullName" | "jobTitle" | "company" | "phones" | "email" | "website">): string {
  const fullName = form.fullName.trim() || form.company.trim() || "Холбоо барих";
  const phones = cleanPhones(form.phones);
  const website = safeHttpUrl(form.website);
  const candidates = [
    vcardLines({ fullName, company: form.company, jobTitle: form.jobTitle, phones, email: form.email, website }),
    vcardLines({ fullName, company: form.company, phones, email: form.email, website }),
    vcardLines({ fullName, phones, email: form.email, website }),
    vcardLines({ fullName, phones: phones.slice(0, 2), email: form.email }),
  ];
  return candidates.find((value) => qrModuleSize(value, "L") <= 53) ?? candidates[candidates.length - 1];
}

export function qrModuleSize(value: string, level: "L" | "M"): number {
  return QRCode.create(value, { errorCorrectionLevel: level }).modules.size;
}

function bareOrigin(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if ((url.pathname === "/" || url.pathname === "") && !url.search && !url.hash) return url.origin;
  } catch {
    return value;
  }
  return value.replace(/\/$/, "");
}

export function qrPayload(form: PrintForm): string | null {
  if (!form.qrEnabled) return null;
  if (form.qrMode === "card") return CARD_PUBLIC_URL;
  if (form.qrMode === "url") return bareOrigin(safeHttpUrl(form.qrCustomUrl));
  return vcardQrText(form);
}

export function qrBoxMm(_value?: string): number {
  return QR_MM;
}

export function cardView(form: PrintForm): CardViewModel {
  const phones = cleanPhones(form.phones);
  const company = form.company.trim();
  const enteredName = form.fullName.trim();
  const enteredTitle = form.jobTitle.trim();
  const websiteHref = safeHttpUrl(form.website);
  const websiteLabel = websiteHref ? displayUrl(websiteHref) : form.website.trim();
  const qrValue = qrPayload(form);
  const lines = addressLines(form.address);
  return {
    theme: form.theme,
    fullName: enteredName || NAME_PLACEHOLDER,
    jobTitle: enteredTitle || TITLE_PLACEHOLDER,
    company,
    companyLine: company.toLocaleUpperCase("mn"),
    tagline: TAGLINE.toLocaleUpperCase("mn"),
    phones,
    email: form.email.trim(),
    websiteLabel,
    address: form.address.trim(),
    addressLines: lines,
    logoSrc: form.logoDataUrl || DEFAULT_LOGO_SRC,
    photoSrc: form.photoDataUrl,
    qrValue,
    qrBoxMm: qrValue ? QR_MM : 0,
  };
}

export function pdfFilename(form: PrintForm): string {
  const size = form.size === "85x55" ? "85x55" : "90x50";
  const layout = form.layout === "sheet" ? "a4" : "card";
  return `erdenes-gan-tumur-${layout}-${size}.pdf`;
}
