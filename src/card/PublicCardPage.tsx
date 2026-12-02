import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { supabase } from "../lib/supabase";
import { asCard, type BusinessCard } from "./model";
import PublicCardView from "./PublicCardView";

const shell = {
  minHeight: "100vh",
  background: "#0b1f3a",
  color: "#fff",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 24,
  textAlign: "center" as const,
  fontFamily: "var(--font-body)",
};

function Status({ title, body }: { title: string; body: string }) {
  return (
    <div style={shell}>
      <div style={{ maxWidth: 360 }}>
        <div style={{ fontFamily: "var(--font-brand)", fontWeight: 800, fontSize: 22, marginBottom: 8 }}>{title}</div>
        <p style={{ margin: "0 0 18px", color: "#c9d2de", lineHeight: 1.6 }}>{body}</p>
        <a href="/" style={{ color: "#9db8ff", fontWeight: 700, textDecoration: "none" }}>Нүүр хуудас</a>
      </div>
    </div>
  );
}

export function CardRedirect() {
  const nav = useNavigate();
  const [missing, setMissing] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (import.meta.env.DEV && new URLSearchParams(window.location.search).get("demo") === "1") {
      nav("/card/erdenes-gan-tumur?demo=1", { replace: true });
      return;
    }
    let cancelled = false;
    supabase
      .from("business_cards")
      .select("slug")
      .eq("is_published", true)
      .eq("is_default", true)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) setFailed(true);
        else if (!data?.slug) setMissing(true);
        else nav(`/card/${data.slug}`, { replace: true });
      });
    return () => {
      cancelled = true;
    };
  }, [nav]);

  if (failed) {
    return <Status title="Ачаалж чадсангүй" body="Мэдээлэл ачаалахад алдаа гарлаа. Дараа дахин оролдоно уу." />;
  }
  if (missing) {
    return <Status title="Нэрийн хуудас алга" body="Нийтэлсэн үндсэн карт одоогоор байхгүй байна." />;
  }
  return <Status title="Ачааллаж байна…" body="Нэрийн хуудас руу шилжиж байна." />;
}

export default function PublicCardPage() {
  const { slug = "" } = useParams();
  const [search] = useSearchParams();
  const demo = search.get("demo");
  const [card, setCard] = useState<BusinessCard | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    setState("loading");
    setCard(null);

    async function load() {
      if (import.meta.env.DEV && demo === "1") {
        const { DEMO_CARD } = await import("./demoCard");
        if (cancelled) return;
        if (DEMO_CARD.slug === slug) {
          setCard(DEMO_CARD);
          setState("ready");
        } else {
          setState("missing");
        }
        return;
      }
      const { data, error } = await supabase
        .from("business_cards")
        .select("*")
        .eq("slug", slug)
        .eq("is_published", true)
        .maybeSingle();
      if (cancelled) return;
      if (error) {
        setState("error");
        return;
      }
      if (!data) {
        setState("missing");
        return;
      }
      setCard(asCard(data as Record<string, unknown>));
      setState("ready");
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [slug, demo]);

  if (state === "loading") return <Status title="Ачааллаж байна…" body="Нэрийн хуудсыг нээж байна." />;
  if (state === "error") {
    return <Status title="Ачаалж чадсангүй" body="Мэдээлэл ачаалахад алдаа гарлаа. Дараа дахин оролдоно уу." />;
  }
  if (state === "missing" || !card) {
    return <Status title="Олдсонгүй" body="Энэ нэрийн хуудас байхгүй эсвэл нийтлээгүй байна." />;
  }
  return <PublicCardView card={card} />;
}
