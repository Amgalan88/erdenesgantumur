import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { supabase } from "../lib/supabase";
import { asCard, type BusinessCard } from "./model";
import { STATIC_CARD, resolveDefaultRoute, resolvePublicCard } from "./fallback";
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

function Loading({ body }: { body: string }) {
  return (
    <div style={shell}>
      <div style={{ fontFamily: "var(--font-brand)", fontWeight: 800, fontSize: 18, letterSpacing: "0.04em" }}>{body}</div>
    </div>
  );
}

export function CardRedirect() {
  const nav = useNavigate();
  const [card, setCard] = useState<BusinessCard | null>(null);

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
        const next = resolveDefaultRoute(error, data?.slug);
        if (next.redirectTo) nav(next.redirectTo, { replace: true });
        else setCard(next.card);
      }, () => {
        if (!cancelled) setCard(STATIC_CARD);
      });
    return () => {
      cancelled = true;
    };
  }, [nav]);

  if (card) return <PublicCardView card={card} />;
  return <Loading body="Ачааллаж байна…" />;
}

export default function PublicCardPage() {
  const { slug = "" } = useParams();
  const [search] = useSearchParams();
  const demo = search.get("demo");
  const [card, setCard] = useState<BusinessCard | null>(null);

  useEffect(() => {
    let cancelled = false;
    setCard(null);

    async function load() {
      if (import.meta.env.DEV && demo === "1") {
        if (!cancelled) setCard(STATIC_CARD);
        return;
      }
      try {
        const { data, error } = await supabase
          .from("business_cards")
          .select("*")
          .eq("slug", slug)
          .eq("is_published", true)
          .maybeSingle();
        if (cancelled) return;
        const row = data ? asCard(data as Record<string, unknown>) : null;
        setCard(resolvePublicCard(row, error));
      } catch {
        if (!cancelled) setCard(STATIC_CARD);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [slug, demo]);

  if (!card) return <Loading body="Ачааллаж байна…" />;
  return <PublicCardView card={card} />;
}
