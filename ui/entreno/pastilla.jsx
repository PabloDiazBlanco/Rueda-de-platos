// ---------- ui/entreno/pastilla.jsx ----------
// «● Entreno en curso · Torso · 34:12 ›» (diseño, §3.6): mientras hay una sesión abierta y minimizada,
// esta pastilla queda fija justo encima de la barra de abajo (o abajo del todo en las pantallas que no
// tienen barra), para volver a la sesión con un toque. En el inicio no flota: va en el pie, encima de la
// barra. Es el equivalente a la flecha ˅ de las apps de las capturas: se puede consultar el menú o la
// despensa sin perder el entreno.
// Capa 31, encima de la barra (30); en el inicio, la del pie, que es 30. Siempre debajo de la carpeta
// abierta y los paneles (45) y de los modales (50).
import React, { useState, useEffect } from "react";
import { ChevronRight } from "lucide-react";
import { t } from "i18n";
import { duracionEfectiva } from "entreno-calculo";
import { FUENTE_TEXTO, FUENTE_MONO } from "../estilos.js";
import { ALTO_BARRA, useEscribiendo } from "../marco/barra-inferior.jsx";
import { reloj } from "./comun.jsx";

// Lo que ocupa la pastilla (con su margen): app.jsx lo suma al hueco que <main> deja abajo.
export const ALTO_PASTILLA = 56;

const flotando = (hayBarra) => ({
  position: "fixed", left: 12, right: 12, margin: "0 auto", zIndex: 31, bottom: `calc(${hayBarra ? ALTO_BARRA : 12}px + env(safe-area-inset-bottom))`,
});
// En el inicio no flota: va en su sitio encima de la barra (`PIE_DEL_INICIO`), y con la letra grande suben las dos.
const EN_EL_PIE = { width: "calc(100% - 24px)", margin: "0 auto 12px" };

export function PastillaEntreno({ entreno, idioma, hayBarra, enElPie }) {
  const [ahora, setAhora] = useState(Date.now());
  const escribiendo = useEscribiendo();
  const s = entreno.borrador;
  const visible = !!s && !entreno.sesionVisible;
  useEffect(() => {
    if (!visible) return undefined;
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [visible]);
  if (!visible || escribiendo) return null;

  const texto = [t(idioma, "entreno.pastilla.enCurso"), s.nombre].filter(Boolean).join(" · ");
  return (
    <button
      onClick={entreno.mostrarSesion}
      aria-label={`${t(idioma, "entreno.pastilla.volver")}: ${texto}`}
      style={{
        ...(enElPie ? EN_EL_PIE : flotando(hayBarra)), maxWidth: 420,
        height: 46, display: "flex", alignItems: "center", gap: 8, padding: "0 12px 0 14px", boxSizing: "border-box",
        borderRadius: 15, border: "none", background: "var(--green)", color: "#fff", cursor: "pointer",
        boxShadow: "0 6px 18px rgba(31,77,56,0.25)", fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: 700,
      }}
    >
      <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--mustard)", flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0, textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{texto}</span>
      <span style={{ fontFamily: FUENTE_MONO, fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>{reloj(duracionEfectiva(s, ahora))}</span>
      <ChevronRight size={18} />
    </button>
  );
}
