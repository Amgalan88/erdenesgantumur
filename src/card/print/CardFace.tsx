import { useLayoutEffect, useState } from "react";
import type { CardViewModel } from "./content";
import { frontQrSvg } from "./frontQr";
import { FOIL, contactBlocks, faceLayout, fitTrackedSize, palette, type Box } from "./luxury";

const faceFont = "Montserrat, var(--font-brand), sans-serif";

function measureCss(text: string, sizeMm: number, weight: number): number {
  if (typeof document === "undefined") return text.length * sizeMm * 0.56;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return text.length * sizeMm * 0.56;
  const px = (sizeMm * 96) / 25.4;
  ctx.font = `${weight} ${px}px Montserrat, sans-serif`;
  return (ctx.measureText(text).width * 25.4) / 96;
}

function useFit(text: string, maxMm: number, maxSize: number, minSize: number, tracking: number, weight: number): number {
  const [size, setSize] = useState(maxSize);
  useLayoutEffect(() => {
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      setSize(fitTrackedSize(text, maxMm, maxSize, minSize, tracking, (value, next) => measureCss(value, next, weight)));
    };
    const ready = document.fonts?.load?.(`${weight} 16px Montserrat`);
    if (ready) ready.then(run).catch(run);
    else run();
    return () => {
      cancelled = true;
    };
  }, [text, maxMm, maxSize, minSize, tracking, weight]);
  return size;
}

function Foil({ bleed, box }: { bleed: number; box: Box }) {
  return (
    <div
      style={{
        position: "absolute",
        left: `${bleed + box.x}mm`,
        top: `${bleed + box.y}mm`,
        width: `${box.w}mm`,
        height: `${box.h}mm`,
        background: FOIL,
      }}
    />
  );
}

function Front({ view, bleed, width, height }: { view: CardViewModel; bleed: number; width: number; height: number }) {
  const box = faceLayout(width, height);
  const colors = palette(view.theme);
  const nameSize = useFit(view.fullName, box.name.w, box.name.size, box.name.min, box.name.tracking, 600);
  const titleSize = useFit(view.jobTitle, box.title.w, box.title.size, box.title.min, box.title.tracking, 400);
  const companySize = useFit(view.companyLine, box.company.w, box.company.max, box.company.min, box.company.tracking, 600);
  const taglineSize = useFit(view.tagline, box.tagline.w, box.tagline.size, box.tagline.min, box.tagline.tracking, 600);
  const companyLine = Math.max(companySize * 1.2, 2.2);
  const companyTop = box.logo.y + (box.logo.h - companyLine) / 2;

  return (
    <div style={{ width: "100%", height: "100%", background: colors.bg, color: colors.text, position: "relative", fontFamily: faceFont }}>
      <Foil bleed={bleed} box={box.topRule} />
      <img
        src={view.logoSrc}
        alt=""
        style={{
          position: "absolute",
          left: `${bleed + box.logo.x}mm`,
          top: `${bleed + box.logo.y}mm`,
          width: `${box.logo.w}mm`,
          height: `${box.logo.h}mm`,
          objectFit: "contain",
          display: "block",
        }}
      />
      {view.companyLine && (
        <div
          style={{
            position: "absolute",
            left: `${bleed + box.company.x}mm`,
            top: `${bleed + companyTop}mm`,
            width: `${box.company.w}mm`,
            fontWeight: 600,
            fontSize: `${companySize}mm`,
            lineHeight: `${companyLine}mm`,
            letterSpacing: `${box.company.tracking}em`,
            color: colors.text,
            whiteSpace: "nowrap",
            overflow: "hidden",
          }}
        >
          {view.companyLine}
        </div>
      )}
      <div
        style={{
          position: "absolute",
          left: `${bleed + box.name.x}mm`,
          top: `${bleed + box.name.y}mm`,
          width: `${box.name.w}mm`,
          height: `${box.name.h}mm`,
          fontWeight: 600,
          fontSize: `${nameSize}mm`,
          lineHeight: `${box.name.h}mm`,
          letterSpacing: `${box.name.tracking}em`,
          color: colors.text,
          whiteSpace: "nowrap",
          overflow: "hidden",
        }}
      >
        {view.fullName}
      </div>
      <div
        style={{
          position: "absolute",
          left: `${bleed + box.title.x}mm`,
          top: `${bleed + box.title.y}mm`,
          width: `${box.title.w}mm`,
          height: `${box.title.h}mm`,
          fontWeight: 400,
          fontSize: `${titleSize}mm`,
          lineHeight: `${box.title.h}mm`,
          letterSpacing: `${box.title.tracking}em`,
          color: colors.gold,
          whiteSpace: "nowrap",
          overflow: "hidden",
        }}
      >
        {view.jobTitle}
      </div>
      <Foil bleed={bleed} box={box.accent} />
      <div
        style={{
          position: "absolute",
          left: `${bleed + box.tagline.x}mm`,
          top: `${bleed + box.tagline.y}mm`,
          width: `${box.tagline.w}mm`,
          height: `${box.tagline.h}mm`,
          fontWeight: 600,
          fontSize: `${taglineSize}mm`,
          lineHeight: `${box.tagline.h}mm`,
          letterSpacing: `${box.tagline.tracking}em`,
          paddingLeft: `${box.tagline.tracking}em`,
          color: colors.gold,
          textAlign: "center",
          whiteSpace: "nowrap",
          overflow: "hidden",
        }}
      >
        {view.tagline}
      </div>
      {view.qrValue && (
        <div
          className="card-front-qr"
          style={{
            position: "absolute",
            left: `${bleed + box.frontQr.x}mm`,
            top: `${bleed + box.frontQr.y}mm`,
            width: `${box.frontQr.size}mm`,
            height: `${box.frontQr.size}mm`,
          }}
          dangerouslySetInnerHTML={{ __html: frontQrSvg(view.qrValue, view.theme, view.logoSrc) }}
        />
      )}
      <Foil bleed={bleed} box={box.bottomRule} />
    </div>
  );
}

function Back({ view, bleed, width, height, qrSvg }: { view: CardViewModel; bleed: number; width: number; height: number; qrSvg: string }) {
  const box = faceLayout(width, height);
  const colors = palette(view.theme);
  const blocks = contactBlocks({
    phones: view.phones,
    email: view.email,
    website: view.websiteLabel,
    addressLines: view.addressLines,
  });

  return (
    <div style={{ width: "100%", height: "100%", background: colors.bg, color: colors.text, position: "relative", fontFamily: faceFont }}>
      <Foil bleed={bleed} box={box.backTop} />
      <Foil bleed={bleed} box={box.vRule} />
      <Foil bleed={bleed} box={box.backBottom} />
      {blocks.map((block) => (
        <div key={block.label}>
          <div
            style={{
              position: "absolute",
              left: `${bleed + box.columnX}mm`,
              top: `${bleed + block.labelY}mm`,
              width: `${box.columnW}mm`,
              fontWeight: 600,
              fontSize: "1.45mm",
              lineHeight: "1.7mm",
              letterSpacing: "0.18em",
              color: colors.label,
            }}
          >
            {block.label}
          </div>
          <div
            style={{
              position: "absolute",
              left: `${bleed + box.columnX}mm`,
              top: `${bleed + block.valueY}mm`,
              width: `${box.columnW}mm`,
              fontWeight: block.regular ? 400 : 600,
              fontSize: "2.2mm",
              lineHeight: "2.7mm",
              color: colors.text,
              whiteSpace: "pre-line",
            }}
          >
            {block.lines.join("\n")}
          </div>
        </div>
      ))}
      {view.qrValue && (
        <div
          className="card-qr"
          style={{
            position: "absolute",
            left: `${bleed + box.qr.x}mm`,
            top: `${bleed + box.qr.y}mm`,
            width: `${box.qr.size}mm`,
            height: `${box.qr.size}mm`,
            background: "#E8E6E0",
          }}
          dangerouslySetInnerHTML={qrSvg ? { __html: qrSvg } : undefined}
        />
      )}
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
      {side === "front" ? (
        <Front view={view} bleed={bleedMm} width={widthMm} height={heightMm} />
      ) : (
        <Back view={view} bleed={bleedMm} width={widthMm} height={heightMm} qrSvg={qrSvg} />
      )}
    </div>
  );
}
