import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router";
import App from "./app/App.tsx";
import { AuthProvider } from "./lib/auth.tsx";
import ErpApp from "./erp/ErpApp.tsx";
import "./styles/index.css";

const PublicCardPage = lazy(() => import("./card/PublicCardPage.tsx"));
const CardRedirect = lazy(() => import("./card/PublicCardPage.tsx").then((m) => ({ default: m.CardRedirect })));
const PrintCardPage = lazy(() => import("./card/print/PrintCardPage.tsx"));
const CardsPreview = import.meta.env.DEV ? lazy(() => import("./card/CardsPreview.tsx")) : null;

function CardFallback() {
  return (
    <div style={{ minHeight: "100vh", background: "#0b1f3a", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--font-brand)", letterSpacing: "0.08em" }}>
      Ачааллаж байна…
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <AuthProvider>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/card/print" element={<Suspense fallback={<CardFallback />}><PrintCardPage /></Suspense>} />
        <Route path="/card" element={<Suspense fallback={<CardFallback />}><CardRedirect /></Suspense>} />
        <Route path="/card/:slug" element={<Suspense fallback={<CardFallback />}><PublicCardPage /></Suspense>} />
        {import.meta.env.DEV && CardsPreview ? (
          <Route path="/__preview/cards" element={<Suspense fallback={<CardFallback />}><CardsPreview /></Suspense>} />
        ) : null}
        <Route path="/app/*" element={<ErpApp />} />
      </Routes>
    </AuthProvider>
  </BrowserRouter>,
);
