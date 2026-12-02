import BusinessCards from "../erp/pages/BusinessCards";
import { C, fonts } from "../erp/ui";
import { DEMO_CARD } from "./demoCard";

const items = ["Хяналтын самбар", "Ирсэн / явсан бичиг", "Бичиг баримт", "Тайлан", "Roadmap", "Нэрийн хуудас"];

/** Локал урьдчилсан харагдац. Production build-д ордоггүй (import.meta.env.DEV). */
export default function CardsPreview() {
  return (
    <div style={{ display: "flex", minHeight: "100vh", background: C.bg }}>
      <aside
        style={{
          width: 240,
          background: C.dark,
          color: C.light,
          display: "flex",
          flexDirection: "column",
          padding: "24px 0",
          position: "sticky",
          top: 0,
          height: "100vh",
        }}
      >
        <div style={{ padding: "0 24px 24px" }}>
          <div style={{ fontFamily: fonts.display, fontWeight: 800, fontSize: 14, letterSpacing: "0.05em" }}>ЭРДЭНЭС ГАН ТӨМӨР</div>
          <div style={{ fontFamily: fonts.mono, fontSize: 9, color: C.accent, letterSpacing: "0.18em", marginTop: 4 }}>ДОТООД СИСТЕМ</div>
        </div>
        <nav style={{ flex: 1 }}>
          {items.map((label) => {
            const active = label === "Нэрийн хуудас";
            return (
              <div
                key={label}
                style={{
                  padding: "11px 24px",
                  fontFamily: fonts.body,
                  fontSize: 14,
                  color: active ? C.light : "rgba(245,243,239,0.6)",
                  background: active ? "rgba(201,125,46,0.18)" : "transparent",
                  borderLeft: active ? `3px solid ${C.accent}` : "3px solid transparent",
                }}
              >
                {label}
              </div>
            );
          })}
        </nav>
        <div style={{ padding: "16px 24px 0", borderTop: "1px solid rgba(245,243,239,0.1)" }}>
          <div style={{ fontFamily: fonts.body, fontSize: 13, color: C.light }}>Админ</div>
          <div style={{ fontFamily: fonts.mono, fontSize: 9, color: C.accent, letterSpacing: "0.14em", marginTop: 2 }}>СУПЕР АДМИН</div>
        </div>
      </aside>
      <main style={{ flex: 1, padding: "32px 40px", overflowX: "auto" }}>
        <BusinessCards previewRows={[DEMO_CARD]} />
      </main>
    </div>
  );
}
