// ---------- ui/comun/calendario-30.jsx ----------
// Los días seguidos en redondo, en semanas de lunes a domingo, cada uno con el color de lo que pasó: los últimos 30 días del sueño y de los pasos y, en
// el entreno, los de un mes. Sustituye a las gráficas de línea de 30 días: con un círculo por día se ve de un vistazo qué días de la semana fallan, y
// cualquiera de ellos se puede tocar para corregirlo.
//
// El color nunca va solo: cada círculo lleva el número del día, su `nombre` dice el dato a un lector de pantalla y debajo está la leyenda.
//
// Cómo se usa, en documentacion/navegacion.md («Las piezas comunes»).
import React from "react";
import { FUENTE_TEXTO } from "../estilos.js";
import { DIAS_CORTOS } from "../entreno/comun.jsx";

const REJILLA = { display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", justifyItems: "center" };
const CALLADO = { fontFamily: FUENTE_TEXTO, fontSize: 12, lineHeight: 1.35, color: "var(--ink-soft)" };

// Un día sin dato es un círculo vacío, no uno del color más bajo: no haberlo apuntado no es haber dormido o andado poco.
function Circulo({ dia, elegido, hoy }) {
  const conDato = !!dia.fondo;
  const raya = hoy ? "2px solid var(--green)" : conDato ? "none" : "1px solid var(--line)";
  return (
    <span
      aria-hidden="true"
      style={{
        display: "grid", placeItems: "center", boxSizing: "border-box", width: 36, height: 36, borderRadius: "50%", border: raya,
        background: dia.fondo || "transparent", color: conDato ? dia.color : "var(--ink-soft)", fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: conDato || hoy ? 700 : 400,
        boxShadow: elegido ? "0 0 0 2px var(--card), 0 0 0 4px var(--green)" : undefined,
      }}
    >
      {Number(dia.fecha.slice(8))}
    </span>
  );
}

// El círculo mide 36 px y se toca en 44 de alto y toda su columna de ancho: por eso no hay hueco entre las semanas.
function Dia({ dia, elegido, hoy, onDia }) {
  const caja = { display: "grid", placeItems: "center", width: "100%", height: 44, padding: 0 };
  const circulo = <Circulo dia={dia} elegido={elegido} hoy={hoy} />;
  if (!onDia || dia.quieto) return <span role="img" aria-label={dia.nombre} style={caja}>{circulo}</span>;
  return (
    <button type="button" onClick={() => onDia(dia.fecha)} aria-label={dia.nombre} aria-pressed={elegido === undefined ? undefined : elegido} style={{ ...caja, border: "none", borderRadius: 12, background: "none" }}>
      {circulo}
    </button>
  );
}

// - `dias`: días seguidos, `[{ fecha: "AAAA-MM-DD", nombre, fondo, color, quieto }]`. `nombre` es lo que lee un lector de pantalla («lunes, 28 de diciembre:
//   6 h 15»). `fondo` y `color`, los del círculo y su número; sin `fondo`, el día está vacío. `quieto`: ese no se toca.
// - `onDia(fecha)`: al tocar uno. Sin él, ninguno se toca.
// - `elegido`: la fecha marcada, o `null` si se puede elegir y no hay ninguna. Si al tocar se abre una hoja, no se pasa.
// - `hoy`: la fecha que lleva el aro.
// - `leyenda`: `[{ color, texto }]`, debajo.
// - `inicioSemana`: 1 (lunes, lo de siempre) o 0 (domingo), como el ajuste del entreno.
// - `etiqueta`: de qué son los días, para los lectores de pantalla.
export function Calendario30({ dias, onDia, elegido, hoy, leyenda, inicioSemana = 1, etiqueta, idioma }) {
  const iniciales = DIAS_CORTOS[idioma] || DIAS_CORTOS.es; // empiezan en lunes
  const cabecera = inicioSemana === 0 ? [iniciales[6], ...iniciales.slice(0, 6)] : iniciales;
  const hueco = dias.length ? (new Date(dias[0].fecha + "T12:00:00").getDay() - inicioSemana + 7) % 7 : 0;
  return (
    <div>
      <div aria-hidden="true" style={{ ...REJILLA, ...CALLADO, marginBottom: 3 }}>{cabecera.map((d, i) => <span key={i}>{d}</span>)}</div>
      <div role="group" aria-label={etiqueta} style={REJILLA}>
        {hueco > 0 && <span style={{ gridColumn: `span ${hueco}` }} />}
        {dias.map((d) => <Dia key={d.fecha} dia={d} onDia={onDia} hoy={d.fecha === hoy} elegido={elegido === undefined ? undefined : d.fecha === elegido} />)}
      </div>
      {leyenda && (
        <ul style={{ ...CALLADO, display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "6px 12px", margin: "10px 0 0", padding: 0, listStyle: "none" }}>
          {leyenda.map((l) => (
            <li key={l.texto} style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span aria-hidden="true" style={{ flexShrink: 0, width: 13, height: 13, borderRadius: "50%", background: l.color }} />
              {l.texto}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
