import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { C, fonts, Label, inputStyle, Btn, Card, PageTitle } from "../ui";
import { Modal } from "./Documents";
import { compressImage } from "../media";
import {
  CARD_BUCKET,
  type BusinessCard,
  type CardFormState,
  type SocialLink,
  asCard,
  cardImageUrl,
  emptyForm,
  formFromCard,
  isStoredImage,
  payloadFromForm,
  suggestSlug,
} from "../../card/model";
import { MIGRATION_MISSING_MN, isMissingCardsTable } from "../../card/fallback";

const SOCIAL_PRESETS = ["Facebook", "Instagram", "LinkedIn", "YouTube", "X"];

function useObjectUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function messageFromError(error: { message: string; code?: string }) {
  if (error.code === "23505") return "Ийм холбоос аль хэдийн байна.";
  if (/permission|row-level|42501/i.test(error.message)) return "Энэ үйлдлийг хийх эрхгүй байна.";
  return error.message;
}

async function uploadImage(cardId: string, kind: "photo" | "logo", file: File) {
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
    throw new Error("Зөвхөн JPEG, PNG, WEBP, GIF зураг оруулна.");
  }
  const prepared = await compressImage(file);
  const ext = (prepared.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${cardId}/${kind}-${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(CARD_BUCKET).upload(path, prepared, {
    contentType: prepared.type || "image/jpeg",
    cacheControl: "3600",
    upsert: false,
  });
  if (error) throw error;
  return path;
}

async function removeStored(path: string | null) {
  if (!isStoredImage(path)) return;
  await supabase.storage.from(CARD_BUCKET).remove([path]);
}

export default function BusinessCards({ previewRows }: { previewRows?: BusinessCard[] }) {
  const preview = previewRows != null;
  const { can, profile } = useAuth();
  const canView = preview || can("cards", "view");
  const canCreate = preview || can("cards", "create");
  const canEdit = preview || can("cards", "edit");

  const [rows, setRows] = useState<BusinessCard[]>(previewRows ?? []);
  const [loading, setLoading] = useState(!preview);
  const [needsMigration, setNeedsMigration] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<BusinessCard | null>(null);
  const [form, setForm] = useState<CardFormState>(emptyForm);
  const [slugTouched, setSlugTouched] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [clearPhoto, setClearPhoto] = useState(false);
  const [clearLogo, setClearLogo] = useState(false);
  const [busy, setBusy] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);

  async function load() {
    if (preview) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.from("business_cards").select("*").order("created_at", { ascending: true });
      if (isMissingCardsTable(error)) {
        setNeedsMigration(true);
        setErr(null);
        setRows([]);
        return;
      }
      setNeedsMigration(false);
      setErr(error ? messageFromError(error) : null);
      setRows(((data as Record<string, unknown>[]) ?? []).map(asCard));
    } catch {
      setNeedsMigration(false);
      setErr("Мэдээлэл ачаалахад алдаа гарлаа.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm());
    setSlugTouched(false);
    setPhotoFile(null);
    setLogoFile(null);
    setClearPhoto(false);
    setClearLogo(false);
    setErr(null);
    setShowForm(true);
  }

  function openEdit(card: BusinessCard) {
    setEditing(card);
    setForm(formFromCard(card));
    setSlugTouched(true);
    setPhotoFile(null);
    setLogoFile(null);
    setClearPhoto(false);
    setClearLogo(false);
    setErr(null);
    setShowForm(true);
  }

  function setName(value: string) {
    setForm((prev) => ({ ...prev, full_name: value, slug: suggestSlug(value, prev.slug, slugTouched) }));
  }

  async function save() {
    const built = payloadFromForm(form, {
      photo_path: clearPhoto ? null : form.photo_path,
      logo_path: clearLogo ? null : form.logo_path,
    });
    if ("error" in built) {
      setErr(built.error);
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      if (preview) {
        const id = editing?.id ?? crypto.randomUUID();
        let photo = built.payload.photo_path;
        let logo = built.payload.logo_path;
        if (photoFile) photo = URL.createObjectURL(photoFile);
        if (logoFile) logo = URL.createObjectURL(logoFile);
        const next: BusinessCard = {
          ...(editing ?? { id, created_at: new Date().toISOString() }),
          ...built.payload,
          id,
          photo_path: photo,
          logo_path: logo,
        };
        setRows((prev) => {
          const without = prev.filter((row) => row.id !== id);
          const cleared = next.is_default ? without.map((row) => ({ ...row, is_default: false })) : without;
          return [...cleared, next].sort((a, b) => a.full_name.localeCompare(b.full_name, "mn"));
        });
        setNotice("Урьдчилсан харагдацад хадгаллаа. Серверт бичигдээгүй.");
        setShowForm(false);
        return;
      }

      let id = editing?.id;
      if (!id) {
        const { data, error } = await supabase
          .from("business_cards")
          .insert({ ...built.payload, created_by: profile?.id ?? null })
          .select("*")
          .single();
        if (error) throw error;
        const created = asCard(data as Record<string, unknown>);
        setEditing(created);
        id = created.id;
      }

      let photo = built.payload.photo_path;
      let logo = built.payload.logo_path;
      if (photoFile) {
        const uploaded = await uploadImage(id, "photo", photoFile);
        if (isStoredImage(editing?.photo_path) && editing.photo_path !== uploaded) await removeStored(editing.photo_path);
        photo = uploaded;
      } else if (clearPhoto) {
        await removeStored(editing?.photo_path ?? null);
      }
      if (logoFile) {
        const uploaded = await uploadImage(id, "logo", logoFile);
        if (isStoredImage(editing?.logo_path) && editing.logo_path !== uploaded) await removeStored(editing.logo_path);
        logo = uploaded;
      } else if (clearLogo) {
        await removeStored(editing?.logo_path ?? null);
      }

      const patch = { ...built.payload, photo_path: photo, logo_path: logo };
      const { data: updated, error } = await supabase.from("business_cards").update(patch).eq("id", id).select("id");
      if (error) throw error;
      if (!updated?.length) throw new Error("Энэ үйлдлийг хийх эрхгүй байна.");
      setNotice("Нэрийн хуудас хадгалагдлаа.");
      setShowForm(false);
      await load();
    } catch (error) {
      setErr(messageFromError(error as { message: string; code?: string }));
    } finally {
      setBusy(false);
    }
  }

  async function togglePublished(card: BusinessCard) {
    if (!canEdit) return;
    if (preview) {
      setRows((prev) => prev.map((row) => (row.id === card.id ? { ...row, is_published: !row.is_published } : row)));
      return;
    }
    const { data, error } = await supabase.from("business_cards").update({ is_published: !card.is_published }).eq("id", card.id).select("id");
    if (error || !data?.length) setErr(error ? messageFromError(error) : "Энэ үйлдлийг хийх эрхгүй байна.");
    else load();
  }

  async function remove(card: BusinessCard) {
    if (!canEdit) return;
    if (!confirm(`"${card.full_name}" нэрийн хуудсыг устгах уу?`)) return;
    if (preview) {
      setRows((prev) => prev.filter((row) => row.id !== card.id));
      return;
    }
    const { data, error } = await supabase.from("business_cards").delete().eq("id", card.id).select("id");
    if (error || !data?.length) {
      setErr(error ? messageFromError(error) : "Энэ үйлдлийг хийх эрхгүй байна.");
      return;
    }
    await removeStored(card.photo_path);
    await removeStored(card.logo_path);
    setNotice("Устгалаа.");
    load();
  }

  async function copyLink(slug: string) {
    const url = `${window.location.origin}/card/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Нийтийн холбоос хуулагдлаа.");
    } catch {
      setNotice(url);
    }
  }

  const photoObjectUrl = useObjectUrl(photoFile);
  const logoObjectUrl = useObjectUrl(logoFile);
  const photoPreview = photoObjectUrl ?? (clearPhoto ? null : cardImageUrl(form.photo_path));
  const logoPreview = logoObjectUrl ?? (clearLogo ? null : cardImageUrl(form.logo_path));

  if (!canView) {
    return (
      <div>
        <PageTitle title="Нэрийн хуудас" sub="Хандалт" />
        <Card>Энэ хэсгийг үзэх эрхгүй байна.</Card>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 12 }}>
        <PageTitle title="Нэрийн хуудас" sub="Нийтийн холбоо барих" />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 24 }}>
          <Link to="/card/print" style={{ ...inputStyle, width: "auto", textDecoration: "none", fontFamily: fonts.display, fontWeight: 700, fontSize: 13, letterSpacing: "0.06em", padding: "10px 14px" }}>
            ХЭВЛЭХ ХУВИЛБАР
          </Link>
          {canCreate && !needsMigration && <Btn onClick={openCreate}>+ НЭРИЙН ХУУДАС</Btn>}
        </div>
      </div>
      {notice && <div style={{ marginBottom: 12, fontFamily: fonts.body, color: "#2e7d32", fontSize: 14 }}>{notice}</div>}
      {needsMigration && (
        <Card>
          <div style={{ fontFamily: fonts.body, fontSize: 15, color: C.dark, lineHeight: 1.6 }}>{MIGRATION_MISSING_MN}</div>
          <Link to="/card/print" style={{ display: "inline-block", marginTop: 12, color: C.accent, fontFamily: fonts.display, fontWeight: 700, fontSize: 14 }}>
            Хэвлэмэл нэрийн хуудас бэлдэх →
          </Link>
        </Card>
      )}
      {err && !showForm && !needsMigration && <div style={{ marginBottom: 12, fontFamily: fonts.body, color: "#b3361f", fontSize: 14 }}>{err}</div>}

      {!needsMigration && <Card style={{ padding: 0, overflow: "auto" }}>
        {loading ? (
          <div style={{ padding: 24, fontFamily: fonts.mono, color: C.muted }}>Ачааллаж байна…</div>
        ) : rows.length === 0 ? (
          <div style={{ padding: 24, fontFamily: fonts.body, color: C.muted }}>Нэрийн хуудас алга. Шинээр үүсгэнэ үү.</div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: fonts.body, fontSize: 14 }}>
            <thead>
              <tr style={{ background: "#faf8f4" }}>
                {["Нэр", "Холбоос", "Төлөв", ""].map((heading) => (
                  <th key={heading} style={th}>{heading.toUpperCase()}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} style={{ borderTop: `1px solid ${C.line}` }}>
                  <td style={td}>
                    <div style={{ fontWeight: 700, color: C.dark }}>{row.full_name}</div>
                    <div style={{ color: C.muted, fontSize: 12, marginTop: 2 }}>{row.job_title || row.company || "—"}</div>
                  </td>
                  <td style={td}>
                    <a href={`/card/${row.slug}`} target="_blank" rel="noopener noreferrer" style={{ color: C.accent }}>
                      /card/{row.slug}
                    </a>
                    {row.is_default && <div style={{ fontFamily: fonts.mono, fontSize: 9, letterSpacing: "0.12em", color: C.accent, marginTop: 4 }}>ҮНДСЭН · /card</div>}
                  </td>
                  <td style={td}>
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => togglePublished(row)}
                      style={{
                        border: `1px solid ${C.line}`,
                        background: row.is_published ? "rgba(46,125,50,0.12)" : "transparent",
                        color: row.is_published ? "#2e7d32" : C.muted,
                        borderRadius: 99,
                        padding: "4px 10px",
                        fontSize: 12,
                        cursor: canEdit ? "pointer" : "default",
                      }}
                    >
                      {row.is_published ? "Нийтэлсэн" : "Нуусан"}
                    </button>
                  </td>
                  <td style={{ ...td, whiteSpace: "nowrap", textAlign: "right" }}>
                    <button type="button" onClick={() => copyLink(row.slug)} style={textBtn}>Холбоос</button>
                    {canEdit && <button type="button" onClick={() => openEdit(row)} style={textBtn}>Засах</button>}
                    {canEdit && <button type="button" onClick={() => remove(row)} style={{ ...textBtn, color: "#b3361f" }}>Устгах</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>}

      {showForm && (
        <Modal title={editing ? "Нэрийн хуудас засах" : "Шинэ нэрийн хуудас"} onClose={() => setShowForm(false)} maxWidth={680}>
          {err && <div style={{ marginBottom: 12, color: "#b3361f", fontFamily: fonts.body, fontSize: 14 }}>{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
            <Field label="Нэр">
              <input value={form.full_name} onChange={(e) => setName(e.target.value)} style={inputStyle} required />
            </Field>
            <Field label="Албан тушаал">
              <input value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} style={inputStyle} />
            </Field>
            <Field label="Компани">
              <input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} style={inputStyle} />
            </Field>
            <Field label="Холбоос (slug)">
              <input
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setForm({ ...form, slug: e.target.value.toLowerCase() });
                }}
                style={inputStyle}
                spellCheck={false}
                autoCapitalize="off"
              />
            </Field>
          </div>
          <div style={{ fontSize: 12, color: C.muted, marginTop: -8, marginBottom: 14, fontFamily: fonts.body }}>
            Жижиг латин үсэг, тоо, зураас. Жишээ: erdenes-gan-tumur. /card/ энэ холбоосоор нээгдэнэ.
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
            <Field label="Утас">
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} style={inputStyle} placeholder="8801-9166" />
            </Field>
            <Field label="И-мэйл">
              <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} style={inputStyle} inputMode="email" />
            </Field>
          </div>
          <Field label="Нэмэлт утас (мөр бүрээр)">
            <textarea value={form.extra_phones} onChange={(e) => setForm({ ...form, extra_phones: e.target.value })} style={{ ...inputStyle, minHeight: 72 }} />
          </Field>
          <Field label="Вэбсайт">
            <input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} style={inputStyle} placeholder="https://" />
          </Field>
          <Field label="Хаяг">
            <textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} style={{ ...inputStyle, minHeight: 72 }} />
          </Field>
          <Field label="Газрын зургийн холбоос">
            <input value={form.map_url} onChange={(e) => setForm({ ...form, map_url: e.target.value })} style={inputStyle} placeholder="https://maps.google.com/..." />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" style={{ marginBottom: 16 }}>
            <ImagePick
              label="Зураг"
              preview={photoPreview}
              onPick={(file) => {
                setPhotoFile(file);
                setClearPhoto(false);
              }}
              onClear={() => {
                setPhotoFile(null);
                setClearPhoto(true);
              }}
              inputRef={photoInput}
            />
            <ImagePick
              label="Лого"
              preview={logoPreview}
              onPick={(file) => {
                setLogoFile(file);
                setClearLogo(false);
              }}
              onClear={() => {
                setLogoFile(null);
                setClearLogo(true);
              }}
              inputRef={logoInput}
            />
          </div>

          <Label>Сошиал холбоос</Label>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 10 }}>
            {form.socials.map((item, index) => (
              <SocialRow
                key={index}
                item={item}
                onChange={(next) => setForm({ ...form, socials: form.socials.map((row, i) => (i === index ? next : row)) })}
                onRemove={() => setForm({ ...form, socials: form.socials.filter((_, i) => i !== index) })}
              />
            ))}
          </div>
          <Btn
            variant="ghost"
            onClick={() => setForm({ ...form, socials: [...form.socials, { label: "Facebook", url: "" }] })}
            disabled={form.socials.length >= 12}
          >
            + Холбоос нэмэх
          </Btn>

          <div style={{ display: "flex", gap: 18, marginTop: 18, flexWrap: "wrap" }}>
            <Check label="Нийтлэх" checked={form.is_published} onChange={(v) => setForm({ ...form, is_published: v })} />
            <Check label="Үндсэн карт (/card)" checked={form.is_default} onChange={(v) => setForm({ ...form, is_default: v })} />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 22 }}>
            <Btn variant="ghost" onClick={() => setShowForm(false)}>Болих</Btn>
            <Btn onClick={save} disabled={busy || (!editing && !canCreate) || (!!editing && !canEdit)}>
              {busy ? "Хадгалж байна…" : "Хадгалах"}
            </Btn>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: fonts.body, fontSize: 14, color: C.dark }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ width: 18, height: 18, accentColor: C.accent }} />
      {label}
    </label>
  );
}

function SocialRow({
  item,
  onChange,
  onRemove,
}: {
  item: SocialLink;
  onChange: (next: SocialLink) => void;
  onRemove: () => void;
}) {
  const preset = SOCIAL_PRESETS.includes(item.label) ? item.label : "Бусад";
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <select
        value={preset}
        onChange={(e) => onChange({ ...item, label: e.target.value === "Бусад" ? "" : e.target.value })}
        style={{ ...inputStyle, width: 140, flex: "0 0 140px" }}
      >
        {SOCIAL_PRESETS.map((name) => <option key={name}>{name}</option>)}
        <option>Бусад</option>
      </select>
      {preset === "Бусад" && (
        <input
          value={item.label}
          onChange={(e) => onChange({ ...item, label: e.target.value })}
          placeholder="Нэр"
          style={{ ...inputStyle, width: 140, flex: "0 0 140px" }}
        />
      )}
      <input
        value={item.url}
        onChange={(e) => onChange({ ...item, url: e.target.value })}
        placeholder="https://"
        style={{ ...inputStyle, flex: "1 1 180px", width: "auto" }}
      />
      <Btn variant="danger" onClick={onRemove}>✕</Btn>
    </div>
  );
}

function ImagePick({
  label,
  preview,
  onPick,
  onClear,
  inputRef,
}: {
  label: string;
  preview: string | null;
  onPick: (file: File) => void;
  onClear: () => void;
  inputRef: { current: HTMLInputElement | null };
}) {
  return (
    <div>
      <Label>{label}</Label>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {preview ? (
          <img src={preview} alt="" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 6, background: "#fff", border: `1px solid ${C.line}` }} />
        ) : (
          <div style={{ width: 64, height: 64, borderRadius: 6, background: "#f3f0ea", border: `1px solid ${C.line}` }} />
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onPick(file);
              e.target.value = "";
            }}
          />
          <Btn variant="ghost" onClick={() => inputRef.current?.click()}>Зураг сонгох</Btn>
          {preview && <button type="button" onClick={onClear} style={{ ...textBtn, textAlign: "left" }}>Хасах</button>}
        </div>
      </div>
    </div>
  );
}

const th = {
  padding: "11px 14px",
  textAlign: "left" as const,
  fontFamily: fonts.mono,
  fontSize: 9,
  letterSpacing: "0.12em",
  color: C.accent,
  borderBottom: `1px solid ${C.line}`,
};

const td = { padding: "12px 14px", verticalAlign: "top" as const };

const textBtn = {
  background: "transparent",
  border: 0,
  color: C.dark,
  fontFamily: fonts.body,
  fontSize: 13,
  cursor: "pointer",
  padding: "4px 8px",
};
