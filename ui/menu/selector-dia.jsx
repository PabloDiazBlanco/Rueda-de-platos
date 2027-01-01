// ---------- ui/menu/selector-dia.jsx ----------
// El día que se ve en el menú y cómo se cambia: su nombre en grande entre dos flechas, y la hoja con los catorce días, que se abre al tocarlo. Un solo día a
// la vez (documentacion/menu.md): con la semana entera apilada no se veía a qué día se refería cada cosa. Lo usan los dos menús.
import React from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { DAYS } from "comun";
import { t } from "i18n";
import { fechaDelDia } from "menu-fechas";
import { diaDeAlLado } from "menu-dia";
import { HojaInferior } from "../comun/hoja.jsx";
import { FONDO_SUAVE } from "./cifras.js";
import { semanaConFechas } from "./fecha-menu.jsx";
import { TituloDeHoja } from "./titulo-hoja.jsx";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";

// El día de la semana de hoy con el nombre del modelo de datos (DAYS empieza en lunes; getDay, en domingo).
export function diaDeHoy(fecha = new Date()) {
  return DAYS[(fecha.getDay() + 6) % 7];
}

// «Viernes 1», o «Viernes» si el menú no tiene fecha. `corto`: «Vie 1».
export function nombreDelDia(dia, fecha, idioma, corto) {
  return t(idioma, (corto ? "menu.diaCorto." : "dia.") + dia) + (fecha ? ` ${Number(fecha.slice(8))}` : "");
}

function Flecha({ icono: Icono, nombre, onClick }) {
  return (
    <button
      type="button" aria-label={nombre} aria-disabled={onClick ? undefined : true} onClick={onClick || undefined}
      style={{ display: "grid", placeItems: "center", flexShrink: 0, width: 44, height: 44, padding: 0, border: "none", borderRadius: "50%", background: FONDO_SUAVE, color: "var(--green)", opacity: onClick ? 1 : 0.4 }}
    >
      <Icono size={22} aria-hidden="true" />
    </button>
  );
}

// `irADia(semana, dia)`. `subtitulo`: lo que se dice de ese día. Cambia solo al pasar de día, y entonces un lector de pantalla lo lee.
export function CabeceraDelDia({ semana, dia, fecha, subtitulo, irADia, onVerDias, idioma }) {
  const a = (sentido) => {
    const otro = diaDeAlLado(semana, dia, sentido);
    return otro && (() => irADia(otro.semana, otro.dia));
  };
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 12 }}>
      <Flecha icono={ChevronLeft} nombre={t(idioma, "menuDia.diaAntes")} onClick={a(-1)} />
      <div style={{ flex: 1, minWidth: 0, textAlign: "center" }}>
        <h2 style={{ margin: 0, fontWeight: 400, fontSize: 25, lineHeight: 1.15 }}>
          <button
            type="button" onClick={onVerDias} aria-haspopup="dialog" title={t(idioma, "menuDia.verDias")}
            style={{ minHeight: 44, margin: "-6px 0 -8px", padding: "0 8px", border: "none", background: "none", font: "inherit", fontFamily: FUENTE_TITULOS, color: "var(--green-dark)" }}
          >
            <span aria-live="polite">{nombreDelDia(dia, fecha, idioma)}</span> <ChevronDown size={15} aria-hidden="true" style={{ verticalAlign: "1px" }} />
          </button>
        </h2>
        <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 13, lineHeight: 1.35, color: "var(--ink-soft)" }}>{subtitulo}</div>
      </div>
      <Flecha icono={ChevronRight} nombre={t(idioma, "menuDia.diaDespues")} onClick={a(1)} />
    </div>
  );
}

// Un día de la hoja. El de hoy lleva un punto mostaza (la referencia, como en las gráficas) y lo dice: el color solo no basta.
function Dia({ dia, fecha, puesto, deHoy, onClick, idioma }) {
  return (
    <button
      type="button" aria-pressed={puesto} onClick={onClick}
      aria-label={nombreDelDia(dia, fecha, idioma) + (deHoy ? ` (${t(idioma, "menu.dia.hoy")})` : "")}
      style={{
        position: "relative", minWidth: 0, minHeight: 58, padding: "6px 0 10px", border: "none", borderRadius: 14, overflow: "hidden", fontFamily: FUENTE_TEXTO, fontSize: 12.5,
        background: puesto ? "var(--green)" : "var(--paper)", color: puesto ? "#fff" : "var(--ink)",
      }}
    >
      {t(idioma, "menu.diaCorto." + dia)}
      {fecha && <b style={{ display: "block", marginTop: 2, fontSize: 16 }}>{Number(fecha.slice(8))}</b>}
      {deHoy && <span aria-hidden="true" style={{ position: "absolute", left: "50%", bottom: 5, width: 5, height: 5, marginLeft: -2.5, borderRadius: "50%", background: "var(--mustard)" }} />}
    </button>
  );
}

// Los días de las dos semanas, para saltar a uno. `children`: lo que se cuenta de la semana que se ve (sus medias de sal, azúcares y fibra).
export function HojaDeDias({ inicio, semana, dia, esHoy, irADia, onCerrar, children, idioma }) {
  return (
    <HojaInferior titulo={t(idioma, "menuDia.queDia")} cabecera={<TituloDeHoja>{t(idioma, "menuDia.queDia")}</TituloDeHoja>} onCerrar={onCerrar} idioma={idioma}>
      {[1, 2].map((s) => (
        <section key={s} style={{ marginBottom: 16 }}>
          <h3 style={{ margin: "0 0 8px", fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: 700, color: "var(--ink-soft)" }}>{semanaConFechas(t(idioma, "menu.semana", { n: s }), inicio, s, idioma)}</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 4 }}>
            {DAYS.map((d) => (
              <Dia
                key={d} dia={d} fecha={fechaDelDia(inicio, s, d)} puesto={s === semana && d === dia} deHoy={esHoy(s, d)}
                onClick={() => { irADia(s, d); onCerrar(); }} idioma={idioma}
              />
            ))}
          </div>
        </section>
      ))}
      {children}
    </HojaInferior>
  );
}
