// ---------- ui/peso/pesadas.jsx ----------
// «Tus pesadas»: cuántas van y cuántas faltan, en círculos, con el día y nunca con los kilos. Mientras no se acaba el plazo, la pantalla no enseña si el
// peso sube o baja (ui/peso/seguimiento.jsx).
import React from "react";
import { Check } from "lucide-react";
import { circulosDePesadas, formatFechaCorta } from "peso";
import { t } from "i18n";
import { SOLO_LECTOR } from "../estilos.js";
import { fechaDia } from "../entreno/comun.jsx";
import { ConDato, HUECO, Tarjeta } from "../cuerpo/piezas.jsx";
import { BANO } from "../cuerpo/tema.js";

const diaDelMes = (fecha) => Number(fecha.slice(8));
const motivoDe = (e, idioma) => (e.motivo && e.motivo !== "Sin especificar" ? ` (${t(idioma, "motivo." + e.motivo).toLowerCase()})` : "");
const rara = (e, idioma) => t(idioma, "pesoView.fueraDeLoNormal", { dia: diaDelMes(e.fecha), fecha: formatFechaCorta(e.fecha, idioma), motivo: motivoDe(e, idioma) });

const FONDO = { hecha: BANO.verde, rara: BANO.rara };
const BORDE = { hoy: BANO.verde, falta: BANO.falta };

function Circulo({ estado, entrada, esHoy, idioma }) {
  const dice = entrada ? fechaDia(entrada.fecha + "T12:00:00", idioma) + ": " + (estado === "rara" ? rara(entrada, idioma) : t(idioma, "pesoView.apuntada")) : t(idioma, "pesoView.hoySinApuntar");
  return (
    <li aria-hidden={estado === "falta" || undefined} style={{ textAlign: "center", fontSize: 12, lineHeight: 1.3, color: "var(--ink-soft)" }}>
      {estado !== "falta" && <span style={SOLO_LECTOR}>{dice}</span>}
      <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 30, height: 30, margin: "0 auto 5px", borderRadius: "50%", background: FONDO[estado], border: BORDE[estado] && `2px dashed ${BORDE[estado]}`, color: "#fff" }}>
        {estado === "hecha" && <Check size={17} strokeWidth={2.5} />}
        {estado === "rara" && <b style={{ fontSize: 16, color: "var(--ink)" }}>!</b>}
      </span>
      <span aria-hidden="true" style={esHoy ? { color: "var(--ink)", fontWeight: 700 } : undefined}>{esHoy ? t(idioma, "pesoView.hoy") : entrada && diaDelMes(entrada.fecha)}</span>
    </li>
  );
}

// «Llevas 5 de 9. En 10 días verás cómo ha ido tu peso.» Si ya ha pasado el plazo y falta la segunda pesada, lo que falta es esa pesada.
function cuandoSeVe({ quedan, pausa }, idioma) {
  if (pausa) return t(idioma, "pesoView.quedaranDias", { n: quedan });
  if (quedan === 0) return t(idioma, "pesoView.faltaUna");
  return quedan === 1 ? t(idioma, "pesoView.loVerasManana") : t(idioma, "pesoView.loVeras", { n: quedan });
}

// `ciclo`: lo que da `comoVaElCiclo`; `semanas`: las del plazo elegido.
export function TusPesadas({ entradas, ciclo, semanas, hoy, idioma }) {
  const circulos = circulosDePesadas(entradas, ciclo.esperadas, hoy);
  // Hasta nueve caben en una fila de un móvil de 360 px; con doce (tres por semana, cuatro semanas), dos filas de seis.
  const columnas = circulos.length <= 9 ? circulos.length : ciclo.esperadas > 9 ? ciclo.esperadas / 2 : 9;
  const frase = ciclo.empezado
    ? <><ConDato texto={t(idioma, "pesoView.llevas", { dato: HUECO })} dato={t(idioma, "pesoView.llevasDe", { n: entradas.length, total: ciclo.esperadas })} /> {cuandoSeVe(ciclo, idioma)}</>
    : t(idioma, "pesoView.primeraPesada", { n: semanas });
  return (
    <Tarjeta titulo={t(idioma, "pesoView.tusPesadas")} frase={frase}>
      <ol style={{ display: "grid", gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))`, rowGap: 12, margin: 0, padding: 0, listStyle: "none" }}>
        {circulos.map((c, i) => <Circulo key={i} {...c} idioma={idioma} />)}
      </ol>
      {entradas.filter((e) => e.atipico).map((e) => (
        <p key={e.id} aria-hidden="true" style={{ margin: "13px 0 0", fontSize: 13, lineHeight: 1.45, color: "var(--ink-soft)" }}><b style={{ color: BANO.raraTexto }}>!</b> {rara(e, idioma)}</p>
      ))}
    </Tarjeta>
  );
}
