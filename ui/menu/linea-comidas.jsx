// ---------- ui/menu/linea-comidas.jsx ----------
// Las comidas del día en una línea: la que se ve, más grande y con su aro mostaza, y las otras en pequeño. El trozo de línea que sale de una hecha va en verde,
// así que de un vistazo se ve hasta dónde se ha llegado. Son también los botones para pasar de una a otra sin arrastrar, y con las flechas del teclado.
import React, { useRef } from "react";
import { Check } from "lucide-react";
import { estaHecha } from "comida-real";
import { marcadaYa } from "menu-dia";
import { t } from "i18n";
import { conMiles } from "./cifras.js";
import { PlatoDeComida } from "./plato.jsx";
import { FUENTE_TEXTO } from "../estilos.js";

const ALTO = 86; // lo que ocupa el plato grande con su aro: las pequeñas se centran en él, y la línea pasa por su mitad

// Con cinco comidas en un móvil estrecho no caben los de cuatro.
const medidas = (cuantas) => (cuantas > 4 ? { grande: 62, pequeno: 46 } : { grande: 76, pequeno: 58 });

const Marca = () => (
  <span aria-hidden="true" style={{ position: "absolute", right: -7, bottom: -5, display: "grid", placeItems: "center", width: 22, height: 22, borderRadius: "50%", background: "var(--green)", color: "#fff" }}>
    <Check size={13} strokeWidth={3.2} />
  </span>
);

// Cada comida: `{ comida, alimentos, registro, kcal }` (`registro` y `kcal`, null en el Menú simple). `onPasar(sentido)`: a la de al lado, también la de otro día.
export function LineaDeComidas({ data, comidas, elegida, onElegir, onPasar, idioma }) {
  const caja = useRef(null);
  const { grande, pequeno } = medidas(comidas.length);
  // El foco va con la comida elegida: al pasar de día, los botones son otros.
  const alPulsar = (e) => {
    const sentido = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!sentido || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    onPasar(sentido);
    requestAnimationFrame(() => { if (caja.current) caja.current.querySelector('[aria-current="true"]').focus({ preventScroll: true }); });
  };
  const estado = (registro) => {
    if (estaHecha(registro)) return `, ${t(idioma, "menuDia.hecha")}`;
    return marcadaYa(registro) ? `, ${t(idioma, "menuDia.noHecha")}` : "";
  };
  return (
    <div ref={caja} role="group" aria-label={t(idioma, "menuDia.comidas")} onKeyDown={alPulsar} style={{ display: "flex", alignItems: "flex-start", marginBottom: 12, fontFamily: FUENTE_TEXTO }}>
      {comidas.map(({ comida, alimentos, registro, kcal }, i) => {
        const suya = comida.id === elegida;
        const nombre = t(idioma, "mealType." + comida.mealType);
        return (
          <button
            key={comida.id} type="button" aria-current={suya ? "true" : undefined} onClick={() => onElegir(comida.id)}
            aria-label={nombre + (kcal === null ? "" : `, ${t(idioma, "menu.kcal", { n: conMiles(kcal, idioma) })}`) + estado(registro)}
            style={{ position: "relative", flex: "1 1 0", minWidth: 0, padding: 0, border: "none", background: "none", fontSize: 13, color: "var(--ink-soft)" }}
          >
            {i < comidas.length - 1 && (
              <span aria-hidden="true" style={{ position: "absolute", left: "50%", top: ALTO / 2 - 2, width: "100%", height: 4, background: estaHecha(registro) ? "var(--green)" : "var(--line)" }} />
            )}
            <span style={{ position: "relative", display: "grid", placeItems: "center", height: ALTO }}>
              <span style={{ position: "relative", borderRadius: "50%", background: "var(--card)", boxShadow: suya ? "0 0 0 4px var(--mustard)" : "none" }}>
                <PlatoDeComida data={data} alimentos={alimentos} nombre={comida.closedDish || comida.item} lado={suya ? grande : pequeno} />
                {estaHecha(registro) && <Marca />}
              </span>
            </span>
            <span style={{ display: "block", padding: "0 2px", lineHeight: 1.2, fontWeight: suya ? 700 : 400, color: suya ? "var(--green-dark)" : undefined, overflowWrap: "anywhere" }}>{nombre}</span>
            {kcal !== null && <span style={{ display: "block", marginTop: 2, fontSize: 12 }}>{conMiles(kcal, idioma)}</span>}
          </button>
        );
      })}
    </div>
  );
}
