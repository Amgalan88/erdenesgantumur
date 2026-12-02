import { supabase } from "../lib/supabase";
import { isValidSlug, slugify } from "../lib/slug";

export const CARD_BUCKET = "card-images";
export const DEFAULT_LOGO = "/images/logo.svg";

export interface SocialLink {
  label: string;
  url: string;
}

export interface BusinessCard {
  id: string;
  slug: string;
  full_name: string;
  job_title: string | null;
  company: string | null;
  phone: string | null;
  extra_phones: string[];
  email: string | null;
  website: string | null;
  address: string | null;
  map_url: string | null;
  photo_path: string | null;
  logo_path: string | null;
  socials: SocialLink[];
  is_published: boolean;
  is_default: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CardFormState {
  slug: string;
  full_name: string;
  job_title: string;
  company: string;
  phone: string;
  extra_phones: string;
  email: string;
  website: string;
  address: string;
  map_url: string;
  socials: SocialLink[];
  is_published: boolean;
  is_default: boolean;
  photo_path: string | null;
  logo_path: string | null;
}

export function emptyForm(): CardFormState {
  return {
    slug: "",
    full_name: "",
    job_title: "",
    company: "Эрдэнэс Ган Төмөр ХХК",
    phone: "",
    extra_phones: "",
    email: "",
    website: "https://www.erdenesgantumur.mn",
    address: "",
    map_url: "",
    socials: [],
    is_published: false,
    is_default: false,
    photo_path: null,
    logo_path: null,
  };
}

export function formFromCard(card: BusinessCard): CardFormState {
  return {
    slug: card.slug,
    full_name: card.full_name,
    job_title: card.job_title ?? "",
    company: card.company ?? "",
    phone: card.phone ?? "",
    extra_phones: (card.extra_phones ?? []).join("\n"),
    email: card.email ?? "",
    website: card.website ?? "",
    address: card.address ?? "",
    map_url: card.map_url ?? "",
    socials: card.socials.map((s) => ({ ...s })),
    is_published: card.is_published,
    is_default: card.is_default,
    photo_path: card.photo_path,
    logo_path: card.logo_path,
  };
}

export function parseSocials(value: unknown): SocialLink[] {
  if (!Array.isArray(value)) return [];
  const links: SocialLink[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const label = String((item as { label?: unknown }).label ?? "").trim();
    const url = String((item as { url?: unknown }).url ?? "").trim();
    if (!label || !url) continue;
    links.push({ label, url });
  }
  return links.slice(0, 12);
}

export function parsePhoneList(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(/[\n,;]+/)) {
    const phone = part.trim();
    if (!phone || seen.has(phone)) continue;
    seen.add(phone);
    out.push(phone);
  }
  return out.slice(0, 12);
}

export function asCard(row: Record<string, unknown>): BusinessCard {
  return {
    id: String(row.id),
    slug: String(row.slug),
    full_name: String(row.full_name ?? ""),
    job_title: (row.job_title as string | null) ?? null,
    company: (row.company as string | null) ?? null,
    phone: (row.phone as string | null) ?? null,
    extra_phones: Array.isArray(row.extra_phones) ? row.extra_phones.map(String) : [],
    email: (row.email as string | null) ?? null,
    website: (row.website as string | null) ?? null,
    address: (row.address as string | null) ?? null,
    map_url: (row.map_url as string | null) ?? null,
    photo_path: (row.photo_path as string | null) ?? null,
    logo_path: (row.logo_path as string | null) ?? null,
    socials: parseSocials(row.socials),
    is_published: Boolean(row.is_published),
    is_default: Boolean(row.is_default),
    created_at: row.created_at as string | undefined,
    updated_at: row.updated_at as string | undefined,
  };
}

export function cardPhones(card: Pick<BusinessCard, "phone" | "extra_phones">): string[] {
  return parsePhoneList([card.phone ?? "", ...(card.extra_phones ?? [])].join("\n"));
}

export function safeHttpUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withProto);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function displayUrl(value: string | null | undefined): string {
  const safe = safeHttpUrl(value);
  if (!safe) return value?.trim() ?? "";
  try {
    const url = new URL(safe);
    return `${url.host}${url.pathname === "/" ? "" : url.pathname}`.replace(/\/$/, "");
  } catch {
    return safe;
  }
}

export function mapLink(card: Pick<BusinessCard, "address" | "map_url">): string | null {
  return safeHttpUrl(card.map_url) ?? (card.address?.trim()
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(card.address.trim())}`
    : null);
}

export function mapEmbedSrc(card: Pick<BusinessCard, "address" | "map_url">): string | null {
  const query = card.address?.trim() || card.map_url?.trim();
  if (!query) return null;
  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&hl=mn&z=14&output=embed`;
}

export function isStoredImage(path: string | null | undefined): path is string {
  return !!path && !path.startsWith("/") && !path.startsWith("http://") && !path.startsWith("https://") && !path.startsWith("blob:") && !path.startsWith("data:");
}

export function cardImageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("/") || path.startsWith("http://") || path.startsWith("https://") || path.startsWith("blob:") || path.startsWith("data:")) {
    return path;
  }
  return supabase.storage.from(CARD_BUCKET).getPublicUrl(path).data.publicUrl;
}

export function suggestSlug(name: string, current: string, touched: boolean): string {
  if (touched) return current;
  return slugify(name);
}

export interface CardWritePayload {
  slug: string;
  full_name: string;
  job_title: string | null;
  company: string | null;
  phone: string | null;
  extra_phones: string[];
  email: string | null;
  website: string | null;
  address: string | null;
  map_url: string | null;
  socials: SocialLink[];
  is_published: boolean;
  is_default: boolean;
  photo_path: string | null;
  logo_path: string | null;
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function payloadFromForm(
  form: CardFormState,
  images: { photo_path: string | null; logo_path: string | null },
): { payload: CardWritePayload } | { error: string } {
  const fullName = form.full_name.trim();
  if (!fullName) return { error: "Нэр оруулна уу." };
  const slug = form.slug.trim();
  if (!isValidSlug(slug)) {
    return { error: "Холбоос буруу байна. Зөвхөн жижиг латин үсэг, тоо, зураас ашиглана. Жишээ: erdenes-gan-tumur" };
  }
  const phone = emptyToNull(form.phone);
  const extra = parsePhoneList(form.extra_phones).filter((item) => item !== phone);
  const socials = form.socials
    .map((item) => ({ label: item.label.trim(), url: item.url.trim() }))
    .filter((item) => item.label && item.url)
    .slice(0, 12);
  for (const item of socials) {
    if (!safeHttpUrl(item.url)) return { error: `Сошиал холбоос буруу байна: ${item.label}` };
  }
  if (form.website.trim() && !safeHttpUrl(form.website)) return { error: "Вэбсайтын хаяг буруу байна." };
  if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    return { error: "И-мэйл буруу байна." };
  }
  return {
    payload: {
      slug,
      full_name: fullName,
      job_title: emptyToNull(form.job_title),
      company: emptyToNull(form.company),
      phone,
      extra_phones: extra,
      email: emptyToNull(form.email)?.toLowerCase() ?? null,
      website: form.website.trim() ? safeHttpUrl(form.website) : null,
      address: emptyToNull(form.address),
      map_url: form.map_url.trim() ? safeHttpUrl(form.map_url) : null,
      socials,
      is_published: form.is_published,
      is_default: form.is_default,
      photo_path: images.photo_path,
      logo_path: images.logo_path,
    },
  };
}
