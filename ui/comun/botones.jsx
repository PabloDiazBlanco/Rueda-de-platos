// ---------- ui/comun/botones.jsx ----------
// Los botones de la app: el principal (uno por pantalla u hoja, en verde), el secundario y el que es solo texto. Nacieron en el entreno, que los
// sigue exportando (ui/entreno/comun.jsx). Cómo se usan, en documentacion/navegacion.md («Las piezas comunes»).
import React from "react";
import { FUENTE_TEXTO } from "../estilos.js";

export function BotonPrincipal({ children, onClick, disabled, style, ...resto }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      {...resto}
      style={{
        display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", minHeight: 48,
        background: "var(--green)", color: "#fff", border: "none", borderRadius: 10, padding: "12px 16px",
        fontFamily: FUENTE_TEXTO, fontSize: 15, fontWeight: 700, opacity: disabled ? 0.5 : 1,
        cursor: disabled ? "default" : "pointer", ...style,
      }}
    >
      {children}
    </button>
  );
}

// `peligro`: quita o borra algo. `relleno`: con fondo y sin borde, para ponerlo al lado del principal en el pie de una hoja («Cancelar», «Quitar»).
export function BotonSecundario({ children, onClick, peligro, relleno, style, ...resto }) {
  return (
    <button
      onClick={onClick}
      {...resto}
      style={{
        display: "flex", alignItems: "center", justifyContent: "center", gap: 6, minHeight: relleno ? 48 : 44,
        background: relleno ? "var(--paper)" : "transparent", color: peligro ? "var(--rust)" : "var(--green-dark)",
        border: relleno ? "none" : `1px solid ${peligro ? "var(--rust-soft)" : "var(--line)"}`, borderRadius: 10, padding: "9px 14px",
        fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: 700, cursor: "pointer", ...style,
      }}
    >
      {children}
    </button>
  );
}

// Botón solo de texto (acciones terciarias, enlaces dentro de una pantalla). `holgado`: se toca en 44 px de alto; en lo nuevo, siempre que no vaya
// dentro de una frase.
export function BotonTexto({ children, onClick, color = "var(--green-dark)", holgado, style, ...resto }) {
  return (
    <button
      onClick={onClick}
      {...resto}
      style={{
        background: "none", border: "none", padding: "6px 0", minHeight: holgado ? 44 : undefined, cursor: "pointer", display: "inline-flex",
        alignItems: "center", gap: 5, fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: 700, color, ...style,
      }}
    >
      {children}
    </button>
  );
}
