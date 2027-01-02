// ---------- ui/menu/arriba.jsx ----------
// Lo de arriba de la pantalla del menú, igual en los dos: pasar del completo al simple, «Menú nuevo» y «⋯»; la pregunta de si te quedas con el menú (solo el
// completo, que es el que toca la despensa), y lo que sale cuando aún no hay ninguno.
import React from "react";
import { Ellipsis, Shuffle } from "lucide-react";
import { t } from "i18n";
import { PANTALLA_DE } from "menu-en-uso";
import { BotonPrincipal } from "../comun/botones.jsx";
import { FONDO_SUAVE } from "./cifras.js";
import { PlatoDeComida } from "./plato.jsx";
import { FUENTE_TEXTO } from "../estilos.js";

const LETRA = { fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: 700 };
const SUAVE = { ...LETRA, minHeight: 44, border: "none", borderRadius: 22, background: FONDO_SUAVE, color: "var(--green-dark)" };

// Dos pantallas distintas, cada una con su menú: elegir la otra es ir a ella, sin dejar esta debajo (`irA`), para que «atrás» no vaya de una a otra.
function CompletoOSimple({ cual, irA, idioma }) {
  return (
    <div role="group" aria-label={t(idioma, "menuDia.cual")} style={{ display: "flex", padding: 3, borderRadius: 13, background: "var(--line)" }}>
      {["completo", "simple"].map((nombre) => {
        const puesto = nombre === cual;
        return (
          <button
            key={nombre} type="button" aria-pressed={puesto} onClick={puesto ? undefined : () => irA(PANTALLA_DE[nombre])}
            style={{
              ...LETRA, minHeight: 38, padding: "0 12px", border: "none", borderRadius: 10, background: puesto ? "var(--card)" : "none",
              color: puesto ? "var(--green-dark)" : "var(--ink-soft)", boxShadow: puesto ? "0 1px 3px var(--borde-flotante)" : "none",
            }}
          >
            {t(idioma, "menuDia." + nombre)}
          </button>
        );
      })}
    </div>
  );
}

// `onNuevo`: null si no hay menú (entonces el botón es el grande de `SinMenu`).
export function BarraDelMenu({ cual, irA, onNuevo, generando, onMas, idioma }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
      <CompletoOSimple cual={cual} irA={irA} idioma={idioma} />
      <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
        {onNuevo && (
          <button type="button" onClick={onNuevo} disabled={!!generando} style={{ ...SUAVE, padding: "0 13px", opacity: generando ? 0.6 : 1 }}>{t(idioma, "menuDia.nuevo")}</button>
        )}
        <button type="button" onClick={onMas} aria-label={t(idioma, "menuDia.mas")} aria-haspopup="dialog" style={{ ...SUAVE, display: "grid", placeItems: "center", width: 44, padding: 0 }}>
          <Ellipsis size={20} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

// Mientras el menú es un borrador. Confirmado no sale nada: para volver atrás está «Quitar la confirmación», en «⋯».
export function SinConfirmar({ onConfirmar, idioma }) {
  return (
    <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "10px 12px", marginBottom: 16, padding: "12px 10px 12px 15px", borderRadius: 18, background: "var(--mustard-soft)", fontFamily: FUENTE_TEXTO }}>
      <div style={{ flex: "1 1 10em", minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>{t(idioma, "menuDia.confirmar.titulo")}</div>
        <div style={{ marginTop: 2, fontSize: 12.5, lineHeight: 1.35, color: "var(--ink-soft)" }}>{t(idioma, "menuDia.confirmar.texto")}</div>
      </div>
      <BotonPrincipal onClick={onConfirmar} style={{ width: "auto", minHeight: 44, padding: "9px 15px", borderRadius: 14, fontSize: 13.5 }}>{t(idioma, "menuDia.confirmar.boton")}</BotonPrincipal>
    </div>
  );
}

export function SinMenu({ onGenerar, idioma }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, padding: "30px 20px 24px", borderRadius: 20, background: "var(--card)", textAlign: "center", fontFamily: FUENTE_TEXTO, fontSize: 14, color: "var(--ink-soft)" }}>
      <PlatoDeComida alimentos={[]} lado={120} />
      <p style={{ margin: 0, lineHeight: 1.5 }}>{t(idioma, "menu.sinMenuTodavia")}</p>
      <BotonPrincipal onClick={onGenerar} style={{ borderRadius: 14 }}><Shuffle size={16} aria-hidden="true" /> {t(idioma, "menu.generarPrimero")}</BotonPrincipal>
    </div>
  );
}
