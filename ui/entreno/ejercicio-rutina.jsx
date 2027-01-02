// ---------- ui/entreno/ejercicio-rutina.jsx ----------
// Un ejercicio en el editor de una rutina (ui/entreno/editor-rutina.jsx): una fila con su nombre, cuántas series lleva y su ⋮. Con todos abiertos, seis
// ejercicios eran tres pantallas de casillas; plegados se ve la rutina entera, y las casillas salen al tocar el que se quiere cambiar. Lo que ya lleva
// puesto (la nota, la superserie) se ve sin abrirlo.
import React, { useState } from "react";
import { Link2, MoreVertical, Plus } from "lucide-react";
import { t } from "i18n";
import { camposDeTipo, LETRA_SERIE } from "entreno-ejercicios";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";
import { BotonTexto, nombreDe } from "./comun.jsx";
import { aTexto, columnasDe, deTexto, etiquetasSeries } from "./fila-serie.jsx";
import { textoDescanso } from "./descanso.jsx";

// El número o la letra de cada serie, sobre el color de su tipo.
const CHAPA = {
  normal: { background: "var(--green-soft)", color: "var(--green-dark)" },
  calentamiento: { background: "var(--mustard-soft)", color: "var(--mustard-dark)" },
  fallo: { background: "var(--rust-soft)", color: "var(--rust)" },
  drop: { background: "var(--berry-soft)", color: "var(--berry)" },
};

// «3 series», «3 series + calentamiento», «3 series + 2 de calentamiento». El calentamiento no cuenta como serie en ningún sitio de la app.
function textoSeries(series, idioma) {
  const calentar = series.filter((s) => s.tipo === "calentamiento").length;
  const n = series.length - calentar;
  const deTrabajo = t(idioma, n === 1 ? "entreno.comun.serie1" : "entreno.comun.nSeries", { n });
  if (!calentar) return deTrabajo;
  return t(idioma, calentar === 1 ? "entreno.rutinas.conCalentamiento" : "entreno.rutinas.conCalentamientos", { series: deTrabajo, n: calentar });
}

// Una casilla (kilos, repeticiones...) con su propio texto mientras se teclea: si no, «62,» perdería la coma.
function Casilla({ campo, valor, tipo, ajustes, idioma, onCambio, etiqueta }) {
  const [texto, setTexto] = useState(() => aTexto(campo, valor, tipo, ajustes, idioma));
  return (
    <input
      value={texto}
      inputMode={campo === "reps" ? "numeric" : "decimal"}
      autoComplete="off"
      aria-label={etiqueta}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setTexto(e.target.value);
        const v = deTexto(campo, e.target.value, tipo, ajustes);
        if (v !== undefined) onCambio(v);
      }}
      style={{
        width: "100%", minWidth: 0, height: 44, padding: "0 4px", border: "1px solid var(--line)", borderRadius: 12, background: "var(--card)", color: "var(--ink)",
        textAlign: "center", fontFamily: FUENTE_TEXTO, fontSize: 16, fontWeight: 700, scrollMarginBottom: 100,
      }}
    />
  );
}

// Las series, con su cabecera. Tocar el número de una abre la hoja de su tipo, la misma que en el entreno, que también la quita.
function Series({ series, tipo, pareja, ajustes, idioma, onCambiarSerie, onTipo }) {
  const campos = camposDeTipo(tipo);
  const columnas = columnasDe(campos, tipo, ajustes, { pareja, lados: t(idioma, "entreno.rutinas.repeticiones") });
  const etiquetas = etiquetasSeries(series);
  const rejilla = { display: "grid", gridTemplateColumns: `44px ${campos.map(() => "minmax(0, 1fr)").join(" ")}`, gap: 9, alignItems: "center", marginTop: 8 };
  return (
    <>
      <div aria-hidden="true" style={{ ...rejilla, marginTop: 4, marginBottom: -3, fontSize: 12.5, color: "var(--ink-soft)", textAlign: "center" }}>
        <span />
        {columnas.map((c) => <span key={c}>{c}</span>)}
      </div>
      {series.map((sr, j) => (
        <div key={sr.idPantalla} style={rejilla}>
          <button
            type="button" onClick={() => onTipo(sr)} aria-label={t(idioma, "entreno.sesion.tipoSerieDe", { serie: etiquetas[j] })}
            style={{ height: 44, padding: 0, border: "none", borderRadius: 12, fontSize: 15, fontWeight: 700, ...(CHAPA[sr.tipo] || CHAPA.normal) }}
          >
            {LETRA_SERIE[sr.tipo] || etiquetas[j]}
          </button>
          {campos.map((c, k) => (
            <Casilla key={c} campo={c} valor={sr[c]} tipo={tipo} ajustes={ajustes} idioma={idioma} etiqueta={`${columnas[k]} · ${etiquetas[j]}`} onCambio={(v) => onCambiarSerie(sr, { [c]: v })} />
          ))}
        </div>
      ))}
    </>
  );
}

// El descanso, en una pastilla que lo dice entero: en el entreno es un reloj, pero aquí hay sitio. Sin el cero de delante, como se dice («2:00»).
function PastillaDescanso({ segundos, onClick, idioma }) {
  const tiempo = textoDescanso(segundos, idioma);
  return (
    <button
      type="button" onClick={onClick} aria-label={t(idioma, "entreno.descanso.boton", { t: tiempo })}
      style={{ minHeight: 44, margin: "-4px 0", padding: 0, border: "none", background: "none" }}
    >
      <span style={{ display: "block", padding: "8px 13px", borderRadius: 999, background: "var(--green-soft)", color: "var(--green-dark)", fontSize: 13.5, fontWeight: 700 }}>
        {segundos === 0 ? tiempo : t(idioma, "entreno.rutinas.descansoDe", { t: tiempo.replace(/^0(?=\d:)/, "") })}
      </span>
    </button>
  );
}

// El borde dice dos cosas: verde, el que está abierto; y la franja mostaza, que va en superserie (como en el entreno).
const bordes = (abierto, grupo) => {
  const borde = abierto ? "2px solid var(--green)" : "1px solid var(--line)";
  return { border: borde, borderLeft: grupo ? "5px solid var(--mustard)" : borde };
};

// - `re`: el ejercicio de la rutina; `grupo`: el de su superserie (`grupoDe`), o null; `posicion`: cuál es en la rutina.
// - `onAbrir`: plegar o desplegar. `onMenu`, `onDescanso` y `onTipo(serie)` abren una hoja, que es de la pantalla.
export function EjercicioRutina({ re, grupo, posicion, abierto, entreno, idioma, onAbrir, onMenu, onDescanso, onTipo, onCambiarSerie, onAnadirSerie }) {
  const ejercicio = entreno.ejercicioDe(re.ejercicioId) || {};
  const casillas = `rutina-${re.idPantalla}`;
  return (
    <section style={{ ...bordes(abierto, grupo), background: "var(--card)", borderRadius: 18, marginBottom: grupo && posicion < grupo.fin ? 4 : 10, fontFamily: FUENTE_TEXTO, color: "var(--ink)" }}>
      <div style={{ display: "flex", alignItems: "center", paddingRight: 4 }}>
        {/* La imagen de cada ejercicio, cuando la haya, va aquí, delante de los textos: la fila ya es un `flex` y el nombre se encoge solo. */}
        <button
          type="button" onClick={onAbrir} aria-expanded={abierto} aria-controls={abierto ? casillas : undefined}
          style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 12, minHeight: 62, padding: "11px 4px 11px 14px", border: "none", borderRadius: 18, background: "none", color: "inherit", font: "inherit", textAlign: "left" }}
        >
          <span style={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}>
            {grupo && (
              <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 700, color: "var(--mustard-dark)" }}>
                <Link2 size={12} aria-hidden="true" /> {t(idioma, "entreno.superserie.etiqueta", { n: grupo.numero })}
              </span>
            )}
            <span style={{ display: "block", fontSize: 15.5, fontWeight: 700, overflowWrap: "anywhere" }}>{nombreDe(entreno, re.ejercicioId, idioma)}</span>
            <span style={{ display: "block", fontSize: 13, color: "var(--ink-soft)" }}>{textoSeries(re.series, idioma)}</span>
            {re.nota && <span style={{ display: "block", fontFamily: FUENTE_TITULOS, fontStyle: "italic", fontSize: 13.5, color: "var(--mustard-dark)", overflowWrap: "anywhere" }}>{t(idioma, "entreno.rutinas.notaDe", { nota: re.nota })}</span>}
          </span>
        </button>
        <button
          type="button" onClick={onMenu} aria-label={`${t(idioma, "entreno.sesion.opcionesEjercicio")}: ${nombreDe(entreno, re.ejercicioId, idioma)}`}
          style={{ display: "grid", placeItems: "center", flexShrink: 0, width: 44, height: 44, padding: 0, border: "none", background: "none", color: "var(--ink-soft)" }}
        >
          <MoreVertical size={20} aria-hidden="true" />
        </button>
      </div>
      {abierto && (
        <div id={casillas} style={{ padding: "0 15px 11px" }}>
          <Series series={re.series} tipo={ejercicio.tipo || "peso_reps"} pareja={!!ejercicio.pareja} ajustes={entreno.ajustes} idioma={idioma} onCambiarSerie={onCambiarSerie} onTipo={onTipo} />
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0 12px", marginTop: 9 }}>
            <BotonTexto holgado onClick={onAnadirSerie} style={{ fontSize: 14 }}><Plus size={14} strokeWidth={3} aria-hidden="true" /> {t(idioma, "entreno.sesion.anadirSerie")}</BotonTexto>
            <PastillaDescanso segundos={re.descansoSeg ?? entreno.descansoInicial(re.ejercicioId)} onClick={onDescanso} idioma={idioma} />
          </div>
        </div>
      )}
    </section>
  );
}
