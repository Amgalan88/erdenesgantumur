import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import CardFace from "./CardFace";
import type { CardViewModel } from "./content";
import { cropMarkLines, type PrintGeometry, type TrimSlot } from "./geometry";

export function FitWidth({
  widthMm,
  heightMm,
  maxScale = 1.7,
  children,
}: {
  widthMm: number;
  heightMm: number;
  maxScale?: number;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const natural = (widthMm * 96) / 25.4;
      const avail = el.clientWidth;
      if (avail > 0 && natural > 0) setScale(Math.min(maxScale, avail / natural));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [widthMm, maxScale]);

  return (
    <div ref={ref} style={{ width: "100%" }}>
      <div style={{ height: ((heightMm * 96) / 25.4) * scale, overflow: "hidden" }}>
        <div style={{ width: `${widthMm}mm`, height: `${heightMm}mm`, transform: `scale(${scale})`, transformOrigin: "top left" }}>
          {children}
        </div>
      </div>
    </div>
  );
}

function Marks({ geometry, slots }: { geometry: PrintGeometry; slots: TrimSlot[] }) {
  const lines = cropMarkLines(geometry, slots);
  if (!lines.length) return null;
  return (
    <svg viewBox={`0 0 ${geometry.pageWidth} ${geometry.pageHeight}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
      {lines.map((line, index) => (
        <line key={index} x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} stroke="#1c2430" strokeWidth={0.18} />
      ))}
    </svg>
  );
}

export function PrintPageFrame({
  geometry,
  side,
  view,
  qrSvg,
  showTrim = false,
}: {
  geometry: PrintGeometry;
  side: "front" | "back";
  view: CardViewModel;
  qrSvg: string;
  showTrim?: boolean;
}) {
  const slots = side === "front" ? geometry.slots : geometry.backSlots;
  return (
    <div
      data-print-page={side}
      style={{
        width: `${geometry.pageWidth}mm`,
        height: `${geometry.pageHeight}mm`,
        position: "relative",
        background: "#fff",
        overflow: "hidden",
      }}
    >
      {slots.map((slot, index) => (
        <div key={`${side}-${index}`} style={{ position: "absolute", left: `${slot.x - geometry.bleed}mm`, top: `${slot.y - geometry.bleed}mm` }}>
          <CardFace side={side} view={view} widthMm={geometry.cardWidth} heightMm={geometry.cardHeight} bleedMm={geometry.bleed} qrSvg={qrSvg} />
        </div>
      ))}
      <Marks geometry={geometry} slots={slots} />
      {showTrim &&
        slots.map((slot, index) => (
          <div
            key={`trim-${side}-${index}`}
            style={{
              position: "absolute",
              left: `${slot.x}mm`,
              top: `${slot.y}mm`,
              width: `${geometry.cardWidth}mm`,
              height: `${geometry.cardHeight}mm`,
              boxShadow: "inset 0 0 0 0.25mm rgba(243,112,33,0.85)",
              pointerEvents: "none",
            }}
          />
        ))}
    </div>
  );
}
