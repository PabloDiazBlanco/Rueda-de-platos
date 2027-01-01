// ---------- ui/servido/plato-servido.jsx ----------
// El plato servido de una comida, dibujado: el del menú (en grande y en pequeño, sobre la línea del día) y el de «Cambié algo», que cambia
// según lo que se marca. Qué lleva, de qué tamaño y dónde lo decide logica/servido.js; aquí solo se pinta. Sin imágenes: SVG y los colores de
// ui/servido/tema.js. No se mueve, así que no hay nada que quitar con «reducir movimiento».
import React, { useMemo } from "react";
import { platoServido } from "servido";
import { PiezaServida } from "./piezas.jsx";
import { Fondo, RECIPIENTES } from "./vajilla.jsx";
import { VAJILLA } from "./tema.js";

// Lo que no se comió: casi transparente y con una línea de puntos alrededor, para que se vea el hueco que deja.
function Quitado({ x = 0, y = 0, r, largo = 0, children }) {
  return (
    <>
      <g opacity="0.2">{children}</g>
      <rect x={x - r - largo} y={y - r * 0.95} width={(r + largo) * 2} height={r * 1.9} rx={r * 0.95} fill="none" stroke={VAJILLA.quitado} strokeWidth="2" strokeDasharray="5 5" />
    </>
  );
}

const conHueco = (cosa, dibujo) => (cosa.quitado ? <Quitado key={cosa.clave} {...cosa}>{dibujo}</Quitado> : <React.Fragment key={cosa.clave}>{dibujo}</React.Fragment>);

// `alimentos`: los de `alimentosDeComida(data, meal, { cambios, extras })` (logica/servido.js). `nombre`: el del plato, si tiene. `tamano`, en
// px. `etiqueta`: lo que dice un lector de pantalla; sin ella el dibujo no se lee, porque al lado está la lista con los mismos alimentos.
export function PlatoServido({ alimentos, nombre = "", tamano = 148, etiqueta = null, style }) {
  const plato = useMemo(() => platoServido(alimentos, { nombre }), [alimentos, nombre]);
  const Recipiente = RECIPIENTES[plato.recipiente];
  const fondo = plato.fondo || (plato.recipiente === "hondo" && plato.piezas.length ? { clave: "caldo", pieza: "guiso", r: 66 } : null);
  const lectura = etiqueta ? { role: "img", "aria-label": etiqueta } : { "aria-hidden": true };
  return (
    <svg
      width={tamano}
      height={tamano}
      viewBox="-100 -100 200 200"
      {...lectura}
      style={{ display: "block", flexShrink: 0, overflow: "visible", filter: `drop-shadow(0 ${tamano / 40}px ${tamano / 22}px ${VAJILLA.sombra})`, ...style }}
    >
      <Recipiente />
      {fondo && conHueco(fondo, <Fondo pieza={fondo.pieza} r={fondo.r} />)}
      {[...plato.piezas, ...plato.encima, ...plato.bebidas].map((c) => conHueco(c, <PiezaServida {...c} enCuenco={c.enCuenco && plato.recipiente === "llano"} />))}
    </svg>
  );
}
