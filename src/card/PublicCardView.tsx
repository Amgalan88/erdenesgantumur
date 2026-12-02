import { useEffect, useState, type ReactNode } from "react";
import { Download, Globe, Mail, MapPin, Phone, Share2 } from "lucide-react";
import type { BusinessCard } from "./model";
import { cardImageUrl, cardPhones, DEFAULT_LOGO, displayUrl, mapEmbedSrc, mapLink, safeHttpUrl } from "./model";
import { buildVCard, downloadVCard, imageUrlToPhoto, normalizeTel, vcardFilename } from "../lib/vcard";

const C = {
  navy: "#0b1f3a",
  navyDeep: "#07162b",
  blue: "#2f6bff",
  blueSoft: "#9db8ff",
  orange: "#f37021",
  bg: "#f4f6fa",
  ink: "#0f1b2d",
  muted: "#5b6b82",
  line: "rgba(15,27,45,0.08)",
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = (parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "");
  return letters.toUpperCase() || "ЭГ";
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

function QrCode({ url }: { url: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let cancelled = false;
    import("qrcode").then((mod) => {
      const qr = mod.default;
      return qr.toString(url, {
        type: "svg",
        margin: 1,
        width: 196,
        color: { dark: C.navy, light: "#ffffff" },
        errorCorrectionLevel: "M",
      });
    }).then((markup) => {
      if (!cancelled) setSvg(markup);
    }).catch(() => {
      if (!cancelled) setSvg("");
    });
    return () => {
      cancelled = true;
    };
  }, [url]);

  return (
    <div
      role="img"
      aria-label="Нэрийн хуудасны QR код"
      data-card-qr
      style={{ width: 196, height: 196, background: "#fff" }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

function ContactRow({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div style={{ display: "flex", gap: 14, padding: "14px 0", borderTop: `1px solid ${C.line}` }}>
      <div
        aria-hidden
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          background: "rgba(47,107,255,0.1)",
          color: C.blue,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontFamily: "var(--font-brand)", fontWeight: 700, fontSize: 10, letterSpacing: "0.16em", color: C.muted, marginBottom: 3 }}>
          {label}
        </div>
        <div style={{ fontSize: 15, color: C.ink, lineHeight: 1.45, overflowWrap: "anywhere" }}>{children}</div>
      </div>
    </div>
  );
}

const linkStyle = { color: C.ink, fontWeight: 600, textDecoration: "none" } as const;

export default function PublicCardView({ card }: { card: BusinessCard }) {
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const phones = cardPhones(card);
  const website = safeHttpUrl(card.website);
  const maps = mapLink(card);
  const embed = mapEmbedSrc(card);
  const photo = cardImageUrl(card.photo_path);
  const logo = cardImageUrl(card.logo_path) ?? DEFAULT_LOGO;
  const pageUrl = `${window.location.origin}/card/${card.slug}`;
  const showCompany = !!card.company && card.company.trim().toLowerCase() !== card.full_name.trim().toLowerCase();
  const socials = card.socials
    .map((item) => ({ ...item, href: safeHttpUrl(item.url) }))
    .filter((item): item is { label: string; url: string; href: string } => !!item.href);

  useEffect(() => {
    const previous = document.title;
    document.title = `${card.full_name} — Нэрийн хуудас`;
    return () => {
      document.title = previous;
    };
  }, [card.full_name]);

  async function saveContact() {
    setSaving(true);
    setNotice(null);
    try {
      const photoData = photo ? await imageUrlToPhoto(photo) : null;
      const body = buildVCard({
        fullName: card.full_name,
        jobTitle: card.job_title,
        company: card.company,
        phones,
        email: card.email,
        website,
        cardUrl: pageUrl,
        address: card.address,
        photoBase64: photoData?.base64,
        photoType: photoData?.type,
      });
      downloadVCard(vcardFilename(card.slug), body);
      setNotice(photoData ? "Холбоо барих мэдээлэл, зурагтайгаар хадгалагдлаа." : "Холбоо барих мэдээлэл хадгалагдлаа.");
    } finally {
      setSaving(false);
    }
  }

  async function share() {
    const payload = { title: card.full_name, text: card.job_title || card.company || card.full_name, url: pageUrl };
    if (typeof navigator.share === "function") {
      try {
        await navigator.share(payload);
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    const ok = await copyText(pageUrl);
    setNotice(ok ? "Холбоос хуулагдлаа." : "Холбоосыг хуулж чадсангүй.");
  }

  return (
    <div style={{ minHeight: "100vh", background: C.bg, color: C.ink, fontFamily: "var(--font-body)" }}>
      <style>{"[data-card-qr] svg{width:100%;height:auto;display:block}"}</style>
      <header style={{ background: C.navyDeep, color: "#fff" }}>
        <div style={{ maxWidth: 480, margin: "0 auto", padding: "18px 20px 72px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <a href="/" style={{ display: "flex", alignItems: "center", gap: 10, color: "#fff", textDecoration: "none", minWidth: 0 }}>
            <img src={logo} alt="" width={36} height={36} style={{ display: "block", borderRadius: 6, background: "#fff" }} />
            <span style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontFamily: "var(--font-brand)", fontWeight: 800, fontSize: 13, letterSpacing: "0.03em", lineHeight: 1.2 }}>
                ЭРДЭНЭС ГАН ТӨМӨР
              </span>
              <span style={{ display: "block", marginTop: 3, fontFamily: "var(--font-brand)", fontWeight: 600, fontSize: 9, letterSpacing: "0.16em", color: C.blueSoft }}>
                НЭРИЙН ХУУДАС
              </span>
            </span>
          </a>
        </div>
      </header>

      <main style={{ maxWidth: 480, margin: "-52px auto 0", padding: "0 16px 40px" }}>
        <div style={{ position: "relative" }}>
          <div style={{ display: "flex", justifyContent: "center", position: "relative", zIndex: 1 }}>
            {photo ? (
              <img
                src={photo}
                alt={card.full_name}
                width={104}
                height={104}
                style={{ width: 104, height: 104, borderRadius: "50%", objectFit: "cover", border: "4px solid #fff", boxShadow: "0 8px 24px rgba(11,31,58,0.18)", background: "#dde3ec" }}
              />
            ) : (
              <div
                aria-hidden
                style={{
                  width: 104,
                  height: 104,
                  borderRadius: "50%",
                  border: "4px solid #fff",
                  boxShadow: "0 8px 24px rgba(11,31,58,0.18)",
                  background: C.navy,
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: "var(--font-brand)",
                  fontWeight: 800,
                  fontSize: 28,
                }}
              >
                {initials(card.full_name)}
              </div>
            )}
          </div>
        <article style={{ background: "#fff", borderRadius: 22, boxShadow: "0 18px 50px rgba(11,31,58,0.12)", overflow: "hidden", marginTop: -52 }}>
          <div style={{ height: 8, background: `linear-gradient(90deg, ${C.blue}, ${C.orange})` }} />
          <div style={{ padding: "64px 22px 8px", textAlign: "center" }}>
            <h1 style={{ fontFamily: "var(--font-brand)", fontWeight: 800, fontSize: 22, lineHeight: 1.25, margin: "0 0 6px", letterSpacing: "-0.02em", textWrap: "balance" }}>
              {card.full_name}
            </h1>
            {card.job_title && (
              <p style={{ margin: 0, color: C.blue, fontWeight: 700, fontSize: 15 }}>{card.job_title}</p>
            )}
            {showCompany && (
              <p style={{ margin: "6px 0 0", color: C.muted, fontSize: 14 }}>{card.company}</p>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 22 }}>
              <button
                type="button"
                onClick={saveContact}
                disabled={saving}
                style={primaryBtn}
              >
                <Download size={16} />
                {saving ? "Бэлдэж байна…" : "Хадгалах"}
              </button>
              <button type="button" onClick={share} style={ghostBtn}>
                <Share2 size={16} />
                Хуваалцах
              </button>
            </div>
            {notice && (
              <p role="status" style={{ margin: "12px 0 0", fontSize: 13, color: C.blue, fontWeight: 600 }}>{notice}</p>
            )}
          </div>

          <div style={{ padding: "8px 22px 6px" }}>
            {phones.length > 0 && (
              <ContactRow icon={<Phone size={16} />} label="УТАС">
                <span style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {phones.map((phone) => {
                    const tel = normalizeTel(phone);
                    return tel ? (
                      <a key={phone} href={`tel:${tel}`} style={linkStyle}>{phone}</a>
                    ) : (
                      <span key={phone}>{phone}</span>
                    );
                  })}
                </span>
              </ContactRow>
            )}
            {card.email && (
              <ContactRow icon={<Mail size={16} />} label="И-МЭЙЛ">
                <a href={`mailto:${card.email}`} style={linkStyle}>{card.email}</a>
              </ContactRow>
            )}
            {website && (
              <ContactRow icon={<Globe size={16} />} label="ВЭБСАЙТ">
                <a href={website} style={linkStyle} target="_blank" rel="noopener noreferrer">{displayUrl(website)}</a>
              </ContactRow>
            )}
            {card.address && (
              <ContactRow icon={<MapPin size={16} />} label="ХАЯГ">
                {maps ? (
                  <a href={maps} style={linkStyle} target="_blank" rel="noopener noreferrer">{card.address}</a>
                ) : (
                  card.address
                )}
              </ContactRow>
            )}
          </div>

          {embed && (
            <div style={{ padding: "8px 22px 0" }}>
              <iframe
                title="Хаягийн газрын зураг"
                src={embed}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                style={{ width: "100%", height: 180, border: 0, borderRadius: 12, background: "#e7edf5" }}
              />
            </div>
          )}

          {socials.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: "16px 22px 0" }}>
              {socials.map((item) => (
                <a
                  key={`${item.label}-${item.href}`}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    border: `1px solid ${C.line}`,
                    borderRadius: 999,
                    padding: "8px 12px",
                    fontSize: 13,
                    fontWeight: 700,
                    color: C.navy,
                    textDecoration: "none",
                    fontFamily: "var(--font-brand)",
                  }}
                >
                  {item.label}
                </a>
              ))}
            </div>
          )}

          <div style={{ padding: "22px 22px 26px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
            <div style={{ padding: 10, borderRadius: 16, border: `1px solid ${C.line}` }}>
              <QrCode url={pageUrl} />
            </div>
            <p style={{ margin: "12px 0 0", fontSize: 13, color: C.muted, maxWidth: 260, lineHeight: 1.5 }}>
              QR кодыг уншуулж нэрийн хуудсыг нээнэ үү
            </p>
          </div>
        </article>
        </div>

        <p style={{ textAlign: "center", marginTop: 18, display: "flex", justifyContent: "center", gap: 14, flexWrap: "wrap" }}>
          <a href="/card/print" style={{ color: C.blue, fontSize: 13, fontWeight: 700, textDecoration: "none" }}>Хэвлэх хувилбар</a>
          <a href="/" style={{ color: C.muted, fontSize: 13, textDecoration: "none" }}>← erdenesgantumur.mn</a>
        </p>
      </main>
    </div>
  );
}

const primaryBtn = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  minHeight: 48,
  border: 0,
  borderRadius: 12,
  background: C.blue,
  color: "#fff",
  fontFamily: "var(--font-brand)",
  fontWeight: 800,
  fontSize: 14,
  cursor: "pointer",
} as const;

const ghostBtn = {
  ...primaryBtn,
  background: "#fff",
  color: C.navy,
  border: `1px solid ${C.line}`,
} as const;
