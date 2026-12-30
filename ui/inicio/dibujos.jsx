// ---------- ui/inicio/dibujos.jsx ----------
// Los dibujos de los iconos del inicio y de las barras de abajo («Mis dibujos», del boceto): de línea, hechos para esta app. Cada uno se pinta de
// dos maneras: con las piezas algo rellenas, sobre el color de su icono, o solo con la línea, en las barras de las áreas. Las formas, en trazos.js.
import React from "react";
import { DIBUJOS, GIRO } from "./trazos.js";

const RELLENO = { medio: "rgba(255,255,255,0.34)", suave: "rgba(255,255,255,0.16)", nada: "none" };

function Pieza({ forma, fill }) {
  if (typeof forma === "string") return <path d={forma} fill={fill} />;
  if (forma.length === 3) return <circle cx={forma[0]} cy={forma[1]} r={forma[2]} fill={fill} />;
  const [x, y, width, height, rx] = forma;
  return <rect x={x} y={y} width={width} height={height} rx={rx} fill={fill} />;
}

// La línea es del color del texto de donde está. Es un adorno: el nombre lo dice el botón que lo lleva.
export function Dibujo({ nombre, size, grosor = 2.6, soloLinea }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} stroke="currentColor" strokeWidth={grosor} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: "block", flexShrink: 0 }}>
      <g transform={GIRO[nombre]}>
        {DIBUJOS[nombre].map(([relleno, forma], i) => <Pieza key={i} forma={forma} fill={soloLinea ? "none" : RELLENO[relleno]} />)}
      </g>
    </svg>
  );
}

const CASITA = "M4 11l8-7 8 7v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19zM9.5 20.5V14h5v6.5";
export const DibujoCasita = () => (
  <svg viewBox="0 0 24 24" width={21} height={21} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={CASITA} />
  </svg>
);

export const DibujoCandado = ({ size = 12 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" aria-hidden="true">
    <rect x="5" y="11" width="14" height="9" rx="2" fill="currentColor" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);
