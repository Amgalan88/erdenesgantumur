import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";
import { FitWidth, PrintPageFrame } from "./PrintFrames";
import { BRAND } from "./brand";
import { LUX, qrMatrix, type CardTheme } from "./luxury";
import {
  cardView,
  defaultPrintForm,
  pdfFilename,
  type PrintForm,
  type QrMode,
} from "./content";
import { CARD_SIZES, printGeometry, type CardSizeId, type PrintLayout } from "./geometry";

const inputStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  border: "1px solid rgba(15,27,45,0.14)",
  background: "#fff",
  color: BRAND.ink,
  borderRadius: 10,
  padding: "12px 12px",
  fontSize: 16,
  fontFamily: "var(--font-body)",
  outline: "none",
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label style={{ display: "block" }}>
      <span style={{ display: "block", marginBottom: 6, fontFamily: "var(--font-brand)", fontWeight: 700, fontSize: 11, letterSpacing: "0.14em", color: BRAND.muted }}>
        {label}
      </span>
      {children}
    </label>
  );
}

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (value: boolean) => void; label: string; hint?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        width: "100%",
        textAlign: "left",
        background: "#fff",
        border: "1px solid rgba(15,27,45,0.1)",
        borderRadius: 12,
        padding: "12px 14px",
        cursor: "pointer",
      }}
    >
      <span
        aria-hidden
        style={{
          width: 42,
          height: 24,
          borderRadius: 99,
          background: checked ? BRAND.blue : "#d5dbe6",
          position: "relative",
          flexShrink: 0,
        }}
      >
        <span style={{ position: "absolute", top: 3, left: checked ? 21 : 3, width: 18, height: 18, borderRadius: 99, background: "#fff", transition: "left .15s" }} />
      </span>
      <span>
        <span style={{ display: "block", fontWeight: 700, fontSize: 14, color: BRAND.ink }}>{label}</span>
        {hint && <span style={{ display: "block", marginTop: 2, fontSize: 12, color: BRAND.muted, lineHeight: 1.4 }}>{hint}</span>}
      </span>
    </button>
  );
}

function Choice<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      {options.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            aria-pressed={active}
            style={{
              borderRadius: 999,
              border: `1px solid ${active ? BRAND.blue : "rgba(15,27,45,0.14)"}`,
              background: active ? BRAND.navy : "#fff",
              color: active ? "#fff" : BRAND.ink,
              padding: "8px 14px",
              fontFamily: "var(--font-brand)",
              fontWeight: 700,
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function useQrSvg(value: string | null): string {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    if (!value) {
      setSvg("");
      return;
    }
    let cancelled = false;
    const matrix = qrMatrix(value);
    const level = value.startsWith("BEGIN:VCARD") ? "L" : "Q";
    const version = matrix.size === 29 && level === "Q" ? 3 : undefined;
    import("qrcode")
      .then((mod) =>
        mod.default.toString(value, {
          type: "svg",
          margin: 4,
          errorCorrectionLevel: level,
          version,
          color: { dark: LUX.charcoal, light: LUX.cream },
        }),
      )
      .then((markup) => {
        if (!cancelled) setSvg(markup);
      })
      .catch(() => {
        if (!cancelled) setSvg("");
      });
    return () => {
      cancelled = true;
    };
  }, [value]);
  return svg;
}

async function readLocalImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Зөвхөн зураг оруулна уу.");
  if (file.size > 6_000_000) throw new Error("Зураг 6MB-аас бага байх ёстой.");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Зургийг уншиж чадсангүй."));
    reader.readAsDataURL(file);
  });
}

function PreviewCard({ title, meta, children }: { title: string; meta: string; children: ReactNode }) {
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
        <div style={{ fontFamily: "var(--font-brand)", fontWeight: 800, fontSize: 13, letterSpacing: "0.08em" }}>{title}</div>
        <div style={{ fontSize: 12, color: BRAND.muted }}>{meta}</div>
      </div>
      <div style={{ background: "#e7edf6", borderRadius: 16, padding: 14 }}>{children}</div>
    </div>
  );
}

export default function PrintCardPage() {
  const [form, setForm] = useState<PrintForm>(defaultPrintForm);
  const [imageError, setImageError] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const view = useMemo(() => cardView(form), [form]);
  const geometry = useMemo(
    () => printGeometry({ size: form.size, layout: form.layout, bleed: form.bleed, crops: form.crops }),
    [form.size, form.layout, form.bleed, form.crops],
  );
  const cardPreview = useMemo(
    () => printGeometry({
      size: form.size,
      layout: "single",
      bleed: form.bleed,
      crops: form.layout === "single" && form.crops,
    }),
    [form.size, form.layout, form.bleed, form.crops],
  );
  const qrSvg = useQrSvg(view.qrValue);
  const showSheet = form.layout === "sheet";

  useEffect(() => {
    const previous = document.title;
    document.title = "Хэвлэмэл нэрийн хуудас — Эрдэнэс Ган Төмөр";
    return () => {
      document.title = previous;
    };
  }, []);

  const patch = (partial: Partial<PrintForm>) => setForm((current) => ({ ...current, ...partial }));

  async function onImage(kind: "photo" | "logo", file: File | null) {
    setImageError(null);
    if (!file) {
      patch(kind === "photo" ? { photoDataUrl: null } : { logoDataUrl: null });
      return;
    }
    try {
      const data = await readLocalImage(file);
      patch(kind === "photo" ? { photoDataUrl: data } : { logoDataUrl: data });
    } catch (error) {
      setImageError(error instanceof Error ? error.message : "Зураг оруулж чадсангүй.");
    }
  }

  function printCards() {
    window.print();
  }

  async function downloadPdf() {
    setPdfBusy(true);
    setPdfError(null);
    try {
      const [{ buildCardPdf, loadBrandFonts }, { rasterizeBox }] = await Promise.all([import("./pdf"), import("./raster")]);
      const fonts = await loadBrandFonts();
      const bytes = await buildCardPdf(form, {
        fonts,
        loadImage: (src) => rasterizeBox(src, 704, 690),
      });
      const copy = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(copy).set(bytes);
      const blob = new Blob([copy], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = pdfFilename(form);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      setPdfError(error instanceof Error ? error.message : "PDF үүсгэж чадсангүй.");
    } finally {
      setPdfBusy(false);
    }
  }

  const sizeLabel = `${CARD_SIZES[form.size].label}${geometry.bleed ? ` + ${geometry.bleed} мм bleed` : ""}`;
  const actions = (
    <div className="print-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <button type="button" onClick={printCards} style={primaryBtn}>Хэвлэх</button>
      <button type="button" onClick={downloadPdf} disabled={pdfBusy} style={{ ...primaryBtn, background: BRAND.navy, opacity: pdfBusy ? 0.7 : 1 }}>
        {pdfBusy ? "Бэлдэж байна…" : "PDF татах"}
      </button>
    </div>
  );

  return (
    <div style={{ minHeight: "100vh", background: BRAND.bg, color: BRAND.ink, fontFamily: "var(--font-body)" }}>
      <style>{`
        .card-qr svg,.card-front-qr svg{width:100%;height:100%;display:block}
        .print-root{display:none}
        @page{size:${geometry.pageWidth}mm ${geometry.pageHeight}mm;margin:0}
        @media print{
          .no-print{display:none !important}
          .print-root{display:block !important}
          html,body{margin:0 !important;padding:0 !important;background:#fff !important}
          .print-page{break-after:page;page-break-after:always}
          .print-page:last-child{break-after:auto;page-break-after:auto}
          *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
        }
        @media (max-width: 800px){
          .print-actions{position:sticky;bottom:0;z-index:5;background:#fff;padding:12px;margin:0 -16px;border-top:1px solid rgba(15,27,45,0.08);box-shadow:0 -8px 24px rgba(11,31,58,0.06)}
        }
      `}</style>

      <div className="no-print">
        <header style={{ background: BRAND.navyDeep, color: "#fff" }}>
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 md:px-6">
            <a href="/" style={{ display: "flex", alignItems: "center", gap: 10, color: "#fff", textDecoration: "none" }}>
              <img src="/images/logo.svg" alt="" width={36} height={36} style={{ background: "#fff", borderRadius: 6 }} />
              <span>
                <span style={{ display: "block", fontFamily: "var(--font-brand)", fontWeight: 800, fontSize: 14, letterSpacing: "0.04em" }}>ЭРДЭНЭС ГАН ТӨМӨР</span>
                <span style={{ display: "block", marginTop: 2, fontSize: 11, letterSpacing: "0.14em", color: BRAND.blueSoft, fontFamily: "var(--font-brand)", fontWeight: 700 }}>ХЭВЛЭМЭЛ НЭРИЙН ХУУДАС</span>
              </span>
            </a>
            <Link to="/card" style={{ color: BRAND.blueSoft, fontSize: 13, fontWeight: 700, textDecoration: "none" }}>Дижитал хуудас</Link>
          </div>
        </header>

        <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] lg:items-start md:px-6">
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <h1 style={{ margin: 0, fontFamily: "var(--font-brand)", fontWeight: 800, fontSize: 28, letterSpacing: "-0.02em", lineHeight: 1.15 }}>Хэвлэх нэрийн хуудас</h1>
              <p style={{ margin: "8px 0 0", color: BRAND.muted, fontSize: 14, lineHeight: 1.55 }}>
                Нэр, албан тушаалаа доорх талбарт бичнэ. Байгууллага дээд хэсэгт, нэр том, албан тушаал түүний доор хэвлэгдэнэ. Өгөгдлийн сан шаардлагагүй.
              </p>
            </div>

            <div style={panel}>
              <div style={sectionLabel}>ЗАГВАР</div>
              <Choice<CardTheme>
                value={form.theme}
                onChange={(theme) => patch({ theme })}
                options={[
                  { id: "dark", label: "A · Бараан" },
                  { id: "ivory", label: "B · Зааны яс" },
                ]}
              />
            </div>

            <div style={panel}>
              <div style={{ fontFamily: "var(--font-brand)", fontWeight: 800, fontSize: 15, letterSpacing: "-0.01em", marginBottom: 4 }}>Нэр, албан тушаал</div>
              <p style={{ margin: "0 0 14px", color: BRAND.muted, fontSize: 13, lineHeight: 1.45 }}>
                Хоосон үлдээвэл картан дээр «Нэр Овог», «Албан тушаал» харагдана. Урт нэр 82 мм-т багтахаар жижгэрнэ.
              </p>
              <Field label="НЭР">
                <input
                  style={inputStyle}
                  value={form.fullName}
                  placeholder="Нэр Овог"
                  autoComplete="name"
                  aria-label="Нэр"
                  onChange={(e) => patch({ fullName: e.target.value })}
                />
              </Field>
              <div style={{ marginTop: 12 }}>
                <Field label="АЛБАН ТУШААЛ">
                  <input
                    style={inputStyle}
                    value={form.jobTitle}
                    placeholder="Албан тушаал"
                    autoComplete="organization-title"
                    aria-label="Албан тушаал"
                    onChange={(e) => patch({ jobTitle: e.target.value })}
                  />
                </Field>
              </div>
            </div>

            <div style={panel}>
              <Field label="БАЙГУУЛЛАГА">
                <input style={inputStyle} value={form.company} onChange={(e) => patch({ company: e.target.value })} />
              </Field>
              <div style={{ marginTop: 12 }}>
                <div style={{ fontFamily: "var(--font-brand)", fontWeight: 700, fontSize: 11, letterSpacing: "0.14em", color: BRAND.muted, marginBottom: 6 }}>УТАС</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {form.phones.map((phone, index) => (
                    <div key={index} style={{ display: "flex", gap: 8 }}>
                      <input
                        style={inputStyle}
                        inputMode="tel"
                        aria-label={`Утас ${index + 1}`}
                        value={phone}
                        onChange={(e) => {
                          const phones = form.phones.slice();
                          phones[index] = e.target.value;
                          patch({ phones });
                        }}
                      />
                      <button
                        type="button"
                        aria-label="Утас хасах"
                        onClick={() => patch({ phones: form.phones.filter((_, i) => i !== index) })}
                        style={iconBtn}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <button type="button" onClick={() => patch({ phones: [...form.phones, ""] })} style={ghostBtn}>Утас нэмэх</button>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 12 }}>
                <Field label="И-МЭЙЛ">
                  <input style={inputStyle} inputMode="email" value={form.email} onChange={(e) => patch({ email: e.target.value })} />
                </Field>
                <Field label="ВЭБСАЙТ">
                  <input style={inputStyle} inputMode="url" value={form.website} onChange={(e) => patch({ website: e.target.value })} />
                </Field>
              </div>
              <div style={{ marginTop: 12 }}>
                <Field label="ХАЯГ">
                  <textarea style={{ ...inputStyle, minHeight: 72, resize: "vertical" }} value={form.address} onChange={(e) => patch({ address: e.target.value })} />
                </Field>
              </div>
            </div>

            <div style={panel}>
              <ImageField label="ЛОГО" fileLabel="Лого солих" src={form.logoDataUrl || "/images/logo.svg"} onChange={(file) => onImage("logo", file)} onClear={form.logoDataUrl ? () => patch({ logoDataUrl: null }) : undefined} />
              {imageError && <p style={{ margin: "8px 0 0", color: "#b3361f", fontSize: 13 }}>{imageError}</p>}
              <p style={{ margin: "8px 0 0", color: BRAND.muted, fontSize: 12 }}>Зураг зөвхөн энэ төхөөрөмж дээр үлдэнэ. Сервер лүү илгээгдэхгүй.</p>
            </div>

            <div style={{ ...panel, display: "flex", flexDirection: "column", gap: 12 }}>
              <Toggle checked={form.qrEnabled} onChange={(qrEnabled) => patch({ qrEnabled })} label="QR код" hint="Уншуулахад нэрийн хуудас, холбоос эсвэл vCard нээгдэнэ." />
              {form.qrEnabled && (
                <>
                  <Choice<QrMode>
                    value={form.qrMode}
                    onChange={(qrMode) => patch({ qrMode })}
                    options={[
                      { id: "card", label: "Нэрийн хуудас" },
                      { id: "url", label: "Өөрийн холбоос" },
                      { id: "vcard", label: "vCard" },
                    ]}
                  />
                  {form.qrMode === "card" && <p style={{ margin: 0, fontSize: 13, color: BRAND.muted, overflowWrap: "anywhere" }}>{view.qrValue}</p>}
                  {form.qrMode === "url" && (
                    <Field label="QR ХОЛБООС">
                      <input style={inputStyle} inputMode="url" placeholder="https://" value={form.qrCustomUrl} onChange={(e) => patch({ qrCustomUrl: e.target.value })} />
                    </Field>
                  )}
                  {form.qrMode === "vcard" && (
                    <p style={{ margin: 0, fontSize: 13, color: BRAND.muted, lineHeight: 1.45 }}>
                      QR дээр нэр, утас, и-мэйл, вэб орно. Урт хаяг уншигдахгүй тул хасагдана.
                    </p>
                  )}
                  {form.qrMode === "url" && form.qrCustomUrl.trim() && !view.qrValue && (
                    <p style={{ margin: 0, fontSize: 13, color: "#b3361f" }}>Холбоос http эсвэл https байх ёстой.</p>
                  )}
                </>
              )}
            </div>

            <div style={{ ...panel, display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <div style={sectionLabel}>ХЭМЖЭЭ</div>
                <Choice<CardSizeId>
                  value={form.size}
                  onChange={(size) => patch({ size })}
                  options={[
                    { id: "90x50", label: "90×50 мм" },
                    { id: "85x55", label: "85×55 мм" },
                  ]}
                />
              </div>
              <div>
                <div style={sectionLabel}>ХУУДАС</div>
                <Choice<PrintLayout>
                  value={form.layout}
                  onChange={(layout) => patch({ layout })}
                  options={[
                    { id: "single", label: "Нэг хуудас, нэг карт" },
                    { id: "sheet", label: "A4 дээр 10 карт" },
                  ]}
                />
              </div>
              <Toggle checked={form.bleed} onChange={(bleed) => patch({ bleed })} label="3 мм bleed" hint="Хэвлэх цех эргэн тойрныг тайрахад өнгө дутуу гарахгүй." />
              <Toggle checked={form.crops} onChange={(crops) => patch({ crops })} label="Тайрах тэмдэг" hint="Хэвлэх цехийн тайрах шугам." />
              {geometry.note && <p style={{ margin: 0, fontSize: 13, color: BRAND.navy, lineHeight: 1.45 }}>{geometry.note}</p>}
              <p style={{ margin: 0, fontSize: 12, color: BRAND.muted, lineHeight: 1.45 }}>
                Хэвлэх цонхонд захын зайг None болгож, толгой ба хөлийг унтраана. A4-ийн ар тал урт ирмэгээр эргэхэд нүүртэйгээ таарна.
              </p>
              {actions}
              {pdfError && <p role="alert" style={{ margin: 0, color: "#b3361f", fontSize: 13 }}>{pdfError}</p>}
              <button type="button" onClick={() => { setForm(defaultPrintForm()); setImageError(null); }} style={{ ...ghostBtn, alignSelf: "flex-start" }}>
                Анхны мэдээлэл
              </button>
            </div>
          </section>

          <section className="lg:sticky lg:top-4" style={{ display: "flex", flexDirection: "column", gap: 16 }} data-testid="card-preview">
            <PreviewCard title="НҮҮР" meta={sizeLabel}>
              <FitWidth widthMm={cardPreview.pageWidth} heightMm={cardPreview.pageHeight}>
                <PrintPageFrame geometry={cardPreview} side="front" view={view} qrSvg={qrSvg} showTrim={cardPreview.bleed > 0 || cardPreview.cropMark > 0} />
              </FitWidth>
            </PreviewCard>
            <PreviewCard title="АР" meta={view.qrValue ? "QR-тай" : "QR-гүй"}>
              <FitWidth widthMm={cardPreview.pageWidth} heightMm={cardPreview.pageHeight}>
                <PrintPageFrame geometry={cardPreview} side="back" view={view} qrSvg={qrSvg} showTrim={cardPreview.bleed > 0 || cardPreview.cropMark > 0} />
              </FitWidth>
            </PreviewCard>
            {showSheet && (
              <>
                <PreviewCard title="A4 · НҮҮР" meta="10 ширхэг">
                  <FitWidth widthMm={geometry.pageWidth} heightMm={geometry.pageHeight} maxScale={1}>
                    <PrintPageFrame geometry={geometry} side="front" view={view} qrSvg={qrSvg} showTrim={geometry.bleed > 0} />
                  </FitWidth>
                </PreviewCard>
                <PreviewCard title="A4 · АР" meta="Урт ирмэгээр эргэнэ">
                  <FitWidth widthMm={geometry.pageWidth} heightMm={geometry.pageHeight} maxScale={1}>
                    <PrintPageFrame geometry={geometry} side="back" view={view} qrSvg={qrSvg} showTrim={geometry.bleed > 0} />
                  </FitWidth>
                </PreviewCard>
              </>
            )}
          </section>
        </main>
      </div>

      <div className="print-root">
        <div className="print-page">
          <PrintPageFrame geometry={geometry} side="front" view={view} qrSvg={qrSvg} />
        </div>
        <div className="print-page">
          <PrintPageFrame geometry={geometry} side="back" view={view} qrSvg={qrSvg} />
        </div>
      </div>
    </div>
  );
}

function ImageField({
  label,
  fileLabel,
  src,
  round,
  onChange,
  onClear,
}: {
  label: string;
  fileLabel: string;
  src: string | null;
  round?: boolean;
  onChange: (file: File | null) => void;
  onClear?: () => void;
}) {
  return (
    <div>
      <div style={sectionLabel}>{label}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {src ? (
          <img src={src} alt="" style={{ width: 52, height: 52, objectFit: "cover", borderRadius: round ? 99 : 8, background: "#fff", border: "1px solid rgba(15,27,45,0.08)" }} />
        ) : (
          <div style={{ width: 52, height: 52, borderRadius: round ? 99 : 8, background: "#e7edf6" }} />
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label style={{ ...ghostBtn, display: "inline-flex", width: "fit-content" }}>
            {fileLabel}
            <input
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                onChange(file);
                e.target.value = "";
              }}
            />
          </label>
          {onClear && (
            <button type="button" onClick={onClear} style={{ background: "none", border: 0, padding: 0, color: BRAND.muted, fontSize: 12, cursor: "pointer", textAlign: "left" }}>
              Логог буцаах
            </button>
          )}
          {round && src && (
            <button type="button" onClick={() => onChange(null)} style={{ background: "none", border: 0, padding: 0, color: BRAND.muted, fontSize: 12, cursor: "pointer", textAlign: "left" }}>
              Зургийг арилгах
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const panel: CSSProperties = {
  background: "#fff",
  border: "1px solid rgba(15,27,45,0.08)",
  borderRadius: 16,
  padding: 16,
};

const sectionLabel: CSSProperties = {
  fontFamily: "var(--font-brand)",
  fontWeight: 700,
  fontSize: 11,
  letterSpacing: "0.14em",
  color: BRAND.muted,
  marginBottom: 8,
};

const primaryBtn: CSSProperties = {
  flex: 1,
  minHeight: 48,
  border: 0,
  borderRadius: 12,
  background: BRAND.blue,
  color: "#fff",
  fontFamily: "var(--font-brand)",
  fontWeight: 800,
  fontSize: 15,
  cursor: "pointer",
};

const ghostBtn: CSSProperties = {
  border: "1px solid rgba(15,27,45,0.14)",
  background: "#fff",
  color: BRAND.navy,
  borderRadius: 10,
  padding: "8px 12px",
  fontFamily: "var(--font-brand)",
  fontWeight: 700,
  fontSize: 13,
  cursor: "pointer",
};

const iconBtn: CSSProperties = {
  width: 46,
  borderRadius: 10,
  border: "1px solid rgba(15,27,45,0.14)",
  background: "#fff",
  color: BRAND.ink,
  fontSize: 22,
  cursor: "pointer",
  flexShrink: 0,
};
