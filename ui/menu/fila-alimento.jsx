// ---------- ui/menu/fila-alimento.jsx ----------
// Un alimento en la hoja de una comida y en «Cambié algo»: su dibujo de la despensa (o su emoji), el nombre, una línea debajo y, a la derecha, lo que se puede
// hacer con él. Lo que se ha cambiado va sobre un fondo de color, y su estructura es siempre
// la misma: si al resaltarse se montara otra, la casilla en la que se escribe perdería el foco.
import React from "react";
import { MacroPill } from "../comun/tarjetas.jsx";
import { MarcaAlimento } from "../despensa/piezas.jsx";
import { t } from "i18n";
import { FUENTE_TEXTO } from "../estilos.js";

const FONDOS = { mostaza: "var(--mustard-soft)", verde: "var(--green-soft)" };

// - `food`: el del catálogo, para su dibujo; sin él, el de una ensalada (es casi siempre una verdura sin alimento). `sinDibujo`: la fila de un plato entero.
// - `tono`: «mostaza» (cambiado) o «verde» (de más). `apagado`: no se comió. `clave`: para encontrar la fila y llevarle el foco (`enfocarFila`).
// - `derecha`: los botones. Con la letra muy grande, bajan debajo del nombre. `debajo`: otra línea, a todo el ancho.
export function FilaAlimento({ clave, food, sinDibujo, titulo, sub, derecha, debajo, tono, apagado, primera }) {
  return (
    <li
      tabIndex={-1} data-fila={clave}
      style={{ margin: "0 -12px", padding: "0 12px", borderRadius: 14, background: FONDOS[tono], fontFamily: FUENTE_TEXTO, outlineOffset: -2 }}
    >
      <div style={{ padding: "8px 0", borderTop: `1px solid ${primera || tono ? "transparent" : "var(--line)"}` }}>
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "2px 8px" }}>
          {!sinDibujo && (
            <span aria-hidden="true" style={{ display: "grid", placeItems: "center", flexShrink: 0, width: 40, height: 44 }}>
              {food ? <MarcaAlimento food={food} tamano={26} apagado={apagado} /> : <span style={{ fontSize: 26, opacity: apagado ? 0.5 : 1 }}>🥗</span>}
            </span>
          )}
          <div style={{ flex: "1 1 6.5em", minWidth: 0 }}>
            <div style={{ fontSize: 15, lineHeight: 1.25, fontWeight: tono || sinDibujo ? 700 : 400, color: apagado ? "var(--ink-soft)" : "var(--ink)", textDecoration: apagado ? "line-through" : undefined, overflowWrap: "anywhere" }}>{titulo}</div>
            {sub && <div style={{ marginTop: 2, fontSize: 12, lineHeight: 1.35, color: "var(--ink-soft)" }}>{sub}</div>}
          </div>
          {derecha && <div style={{ display: "flex", alignItems: "center", flexShrink: 0, gap: 4, marginLeft: "auto" }}>{derecha}</div>}
        </div>
        {debajo}
      </div>
    </li>
  );
}

// Al desaparecer el botón que se ha pulsado («volver», «Deshacer»), el foco pasa a su fila: si no, con teclado o lector de pantalla se iría al principio de la página.
export const enfocarFila = (caja, clave) => {
  const fila = caja && [...caja.querySelectorAll("[data-fila]")].find((f) => f.dataset.fila === clave);
  if (fila) fila.focus();
};

const PASTILLAS = [["prot", "prot", "prot"], ["fat", "grasa", "grasa"], ["carb", "carb", "carb"]];

// Los tres macros, en sus pastillas.
export function PastillasDeMacros({ macros, idioma }) {
  return (
    <span style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {PASTILLAS.map(([clave, letra, color]) => (
        <MacroPill key={clave} label={t(idioma, "macro.letra." + letra)} value={Math.round(macros[clave])} color={`var(--macro-${color}-texto)`} bg={`var(--macro-${color}-suave)`} />
      ))}
    </span>
  );
}
