import type { CardViewModel } from "./content";
import { BRAND, SPEC } from "./brand";

const faceFont = "Montserrat, var(--font-brand), sans-serif";

function nameSizeMm(name: string, cardWidth: number): number {
  const budget = cardWidth - SPEC.pad * 2;
  if (name.length * 0.56 * 4.9 <= budget) return 4.9;
  if (name.length * 0.52 * 4.2 <= budget) return 4.2;
  return 3.5;
}

function Logo({ src, size }: { src: string; size: number }) {
  return (
    <img
      src={src}
      alt=""
      style={{
        width: `${size}mm`,
        height: `${size}mm`,
        objectFit: "cover",
        background: BRAND.white,
        borderRadius: "1.1mm",
        display: "block",
        flexShrink: 0,
      }}
    />
  );
}

function Front({ view, bleed, width }: { view: CardViewModel; bleed: number; width: number }) {
  const nameSize = nameSizeMm(view.fullName, width);
  return (
    <div style={{ width: "100%", height: "100%", background: BRAND.navy, color: BRAND.white, position: "relative", fontFamily: faceFont }}>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: `${bleed + SPEC.bar}mm`, background: BRAND.orange }} />
      <div style={{ position: "absolute", left: 0, bottom: 0, width: `${bleed + 26}mm`, height: `${bleed + SPEC.bar}mm`, background: BRAND.blue }} />
      <div
        style={{
          position: "absolute",
          left: `${bleed + SPEC.pad}mm`,
          right: `${bleed + SPEC.pad}mm`,
          top: `${bleed + 3.8}mm`,
          bottom: `${bleed + SPEC.bar + 2.6}mm`,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "2.8mm" }}>
          <Logo src={view.logoSrc} size={SPEC.logo} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: "2.45mm", letterSpacing: "0.04em", lineHeight: 1.15 }}>{view.headerTitle}</div>
            <div style={{ marginTop: "0.55mm", fontWeight: 600, fontSize: "1.7mm", letterSpacing: "0.12em", color: BRAND.blueSoft, lineHeight: 1.2 }}>
              {view.headerSub}
            </div>
          </div>
          {view.photoSrc && (
            <img
              src={view.photoSrc}
              alt=""
              style={{
                width: `${SPEC.photo}mm`,
                height: `${SPEC.photo}mm`,
                borderRadius: "50%",
                objectFit: "cover",
                border: "0.35mm solid rgba(255,255,255,0.85)",
                flexShrink: 0,
              }}
            />
          )}
        </div>
        <div style={{ flex: 1, minHeight: "2mm" }} />
        <div style={{ fontWeight: 800, fontSize: `${nameSize}mm`, lineHeight: 1.12, letterSpacing: "-0.02em" }}>{view.fullName}</div>
        {view.jobTitle && (
          <div style={{ marginTop: "1.15mm", fontWeight: 600, fontSize: "2.6mm", color: BRAND.blueSoft, lineHeight: 1.25 }}>{view.jobTitle}</div>
        )}
        {view.showCompany && (
          <div style={{ marginTop: "0.7mm", fontWeight: 600, fontSize: "2.35mm", color: "rgba(255,255,255,0.86)", lineHeight: 1.25 }}>{view.company}</div>
        )}
      </div>
    </div>
  );
}

function Contact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontWeight: 700, fontSize: "1.5mm", letterSpacing: "0.16em", color: BRAND.muted, lineHeight: 1 }}>{label}</div>
      <div style={{ marginTop: "0.35mm", fontWeight: 600, fontSize: "2.25mm", lineHeight: 1.28, color: BRAND.ink, overflowWrap: "anywhere" }}>{value}</div>
    </div>
  );
}

function Back({ view, bleed, qrSvg }: { view: CardViewModel; bleed: number; qrSvg: string }) {
  const header = view.company || view.fullName;
  const sub = view.websiteLabel || "DARKHAN-UUL · MONGOLIA";
  const rows = [
    view.phones.length ? { label: "УТАС", value: view.phones.join(" · ") } : null,
    view.email ? { label: "И-МЭЙЛ", value: view.email } : null,
    view.address ? { label: "ХАЯГ", value: view.address } : null,
  ].filter((row): row is { label: string; value: string } => !!row);

  return (
    <div style={{ width: "100%", height: "100%", background: BRAND.white, color: BRAND.ink, position: "relative", fontFamily: faceFont }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 0,
          height: `${bleed + SPEC.headerBand}mm`,
          background: BRAND.navy,
          display: "flex",
          alignItems: "flex-end",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "2.4mm", width: "100%", padding: `0 ${bleed + SPEC.pad}mm 2mm`, boxSizing: "border-box" }}>
          <Logo src={view.logoSrc} size={SPEC.backLogo} />
          <div style={{ minWidth: 0 }}>
            <div style={{ color: BRAND.white, fontWeight: 800, fontSize: "2.55mm", letterSpacing: "0.02em", lineHeight: 1.15 }}>{header}</div>
            <div style={{ marginTop: "0.4mm", color: BRAND.blueSoft, fontWeight: 600, fontSize: "1.6mm", letterSpacing: "0.08em", lineHeight: 1.2 }}>{sub}</div>
          </div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: `${bleed + SPEC.headerBand}mm`, height: `${SPEC.accent}mm`, background: BRAND.orange }} />
      <div
        style={{
          position: "absolute",
          left: `${bleed + SPEC.pad}mm`,
          right: `${bleed + 3.2}mm`,
          top: `${bleed + SPEC.headerBand + SPEC.accent + 1.6}mm`,
          bottom: `${bleed + 2.8}mm`,
          display: "flex",
          alignItems: "center",
          gap: `${SPEC.backGap}mm`,
        }}
      >
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: "1.55mm" }}>
          {rows.length === 0 && <div style={{ fontSize: "2.2mm", color: BRAND.muted }}>Холбоо барих мэдээлэл оруулна уу</div>}
          {rows.map((row) => (
            <Contact key={row.label} label={row.label} value={row.value} />
          ))}
        </div>
        {view.qrValue && (
          <div style={{ width: `${view.qrBoxMm}mm`, flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: "0.6mm" }}>
            <div
              className="card-qr"
              style={{ width: `${view.qrBoxMm}mm`, height: `${view.qrBoxMm}mm`, background: BRAND.white }}
              dangerouslySetInnerHTML={qrSvg ? { __html: qrSvg } : undefined}
            />
            <div style={{ fontSize: "1.35mm", fontWeight: 700, letterSpacing: "0.14em", color: BRAND.muted }}>{view.qrCaption}</div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function CardFace({
  side,
  view,
  widthMm,
  heightMm,
  bleedMm,
  qrSvg,
}: {
  side: "front" | "back";
  view: CardViewModel;
  widthMm: number;
  heightMm: number;
  bleedMm: number;
  qrSvg: string;
}) {
  const width = widthMm + bleedMm * 2;
  const height = heightMm + bleedMm * 2;
  return (
    <div style={{ width: `${width}mm`, height: `${height}mm`, position: "relative", overflow: "hidden" }}>
      {side === "front" ? <Front view={view} bleed={bleedMm} width={widthMm} /> : <Back view={view} bleed={bleedMm} qrSvg={qrSvg} />}
    </div>
  );
}
