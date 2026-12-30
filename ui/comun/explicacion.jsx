// ---------- ui/comun/explicacion.jsx ----------
// La explicación de una pantalla: una nota arriba del todo que dice una sola cosa. Se quita con su × y vuelve con el «?» de la cabecera. La pinta
// app.jsx en todas las pantallas que tienen una, así que ninguna pone la suya. Un aviso de salud, de privacidad o de seguridad no va nunca aquí: se
// podría quitar. Ese se queda escrito en su pantalla (documentacion/navegacion.md, «Las explicaciones»).
import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { t } from "i18n";
import { FUENTE_TEXTO } from "../estilos.js";

// `texto`: la clave de lo que dice. `traidas`: las veces que se ha pedido con el «?» (useExplicacion, explicaciones-vistas.js). Con cada una se sube
// hasta ella, porque la cabecera está a mano también al final de una lista larga, y se lleva el foco al texto para que un lector de pantalla lo lea.
// Se sube de golpe, sin animación, y el borde dice cuál es también a quien ya la tenía delante.
export function Explicacion({ texto, traidas, onQuitar, idioma }) {
  const parrafo = useRef(null);
  useEffect(() => {
    if (!traidas) return;
    window.scrollTo(0, 0);
    parrafo.current.focus({ preventScroll: true });
  }, [traidas]);
  return (
    <div
      role="note"
      style={{
        display: "flex", alignItems: "flex-start", maxWidth: 640, marginBottom: 14, paddingLeft: 14, borderRadius: 14, background: "var(--mustard-soft)",
        border: `1.5px solid ${traidas ? "var(--mustard-dark)" : "transparent"}`,
      }}
    >
      <p ref={parrafo} tabIndex={-1} style={{ flex: 1, minWidth: 0, margin: 0, padding: "12px 0", outline: "none", fontFamily: FUENTE_TEXTO, fontSize: 13, lineHeight: 1.45 }}>
        {t(idioma, texto)}
      </p>
      <button
        type="button"
        onClick={onQuitar}
        aria-label={t(idioma, "explicacion.quitar")}
        style={{ flexShrink: 0, display: "grid", placeItems: "center", width: 44, height: 44, padding: 0, border: "none", background: "none", color: "var(--ink-soft)" }}
      >
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
