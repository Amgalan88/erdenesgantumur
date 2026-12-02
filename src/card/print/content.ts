import QRCode from "qrcode";
import { STATIC_CARD } from "../fallback";
import { displayUrl, safeHttpUrl } from "../model";
import { escapeVCard, normalizeTel } from "../../lib/vcard";
import type { CardSizeId, PrintLayout } from "./geometry";

export const CARD_PUBLIC_URL = `https://www.erdenesgantumur.mn/card/${STATIC_CARD.slug}`;
export const DEFAULT_LOGO_SRC = STATIC_CARD.logo_path || "/images/logo.svg";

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
  size: CardSizeId;
  bleed: boolean;
  crops: boolean;
  layout: PrintLayout;
}

export interface CardViewModel {
  fullName: string;
  jobTitle: string;
  company: string;
  phones: string[];
  email: string;
  websiteLabel: string;
  address: string;
  logoSrc: string;
  photoSrc: string | null;
  qrValue: string | null;
  qrCaption: string;
  qrBoxMm: number;
  showCompany: boolean;
  headerTitle: string;
  headerSub: string;
}

export function defaultPrintForm(): PrintForm {
  return {
    fullName: STATIC_CARD.full_name,
    jobTitle: STATIC_CARD.job_title ?? "",
    company: STATIC_CARD.company ?? "",
    phones: [STATIC_CARD.phone ?? "", ...STATIC_CARD.extra_phones].map((phone) => phone.trim()).filter(Boolean),
    email: STATIC_CARD.email ?? "",
    website: STATIC_CARD.website ?? "",
    address: STATIC_CARD.address ?? "",
    photoDataUrl: null,
    logoDataUrl: null,
    qrEnabled: true,
    qrMode: "card",
    qrCustomUrl: "",
    size: "90x50",
    bleed: false,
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

export function qrPayload(form: PrintForm): string | null {
  if (!form.qrEnabled) return null;
  if (form.qrMode === "card") return CARD_PUBLIC_URL;
  if (form.qrMode === "url") return safeHttpUrl(form.qrCustomUrl);
  return vcardQrText(form);
}

export function qrBoxMm(value: string): number {
  if (value.startsWith("BEGIN:VCARD")) {
    const modules = qrModuleSize(value, "L");
    return Math.max(18, Math.min(22, Math.round(modules * 0.42 * 10) / 10));
  }
  return 16.5;
}

export function qrCaption(mode: QrMode): string {
  if (mode === "vcard") return "VCARD";
  if (mode === "url") return "ХОЛБООС";
  return "КАРТ";
}

export function cardView(form: PrintForm): CardViewModel {
  const phones = cleanPhones(form.phones);
  const company = form.company.trim();
  const fullName = form.fullName.trim() || company || "Нэр";
  const showCompany = !!company && !sameParty(company, fullName);
  const websiteHref = safeHttpUrl(form.website);
  const websiteLabel = websiteHref ? displayUrl(websiteHref) : form.website.trim();
  const qrValue = qrPayload(form);
  return {
    fullName,
    jobTitle: form.jobTitle.trim(),
    company,
    phones,
    email: form.email.trim(),
    websiteLabel,
    address: form.address.trim(),
    logoSrc: form.logoDataUrl || DEFAULT_LOGO_SRC,
    photoSrc: form.photoDataUrl,
    qrValue,
    qrCaption: qrCaption(form.qrMode),
    qrBoxMm: qrValue ? qrBoxMm(qrValue) : 0,
    showCompany,
    headerTitle: showCompany ? company : "ERDENES GAN TUMUR LLC",
    headerSub: showCompany ? "ERDENES GAN TUMUR LLC" : "DARKHAN-UUL · MONGOLIA",
  };
}

export function pdfFilename(form: PrintForm): string {
  const size = form.size === "85x55" ? "85x55" : "90x50";
  const layout = form.layout === "sheet" ? "a4" : "card";
  return `erdenes-gan-tumur-${layout}-${size}.pdf`;
}
