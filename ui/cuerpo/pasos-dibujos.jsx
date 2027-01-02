// ---------- ui/cuerpo/pasos-dibujos.jsx ----------
// El paisaje de Pasos (colores, en tema.js): el muñeco de la persona avanza por el camino hacia su bandera, que es lo que suele andar. Nunca es una meta que
// ponga la app: sin días para saberlo, no hay bandera.
import React from "react";
import { FUENTE_TEXTO } from "../estilos.js";
import { Andando } from "./andando.jsx";
import { Escena, centrado } from "./piezas.jsx";
import { PASEO as C } from "./tema.js";

const Arbol = ({ x, y, tamano, copa = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${tamano})`} fill={C.copas[copa]}>
    <rect x="-4" y="-24" width="8" height="26" rx="3" fill={C.tronco} />
    <circle cy="-44" r="24" /><circle cx="-15" cy="-32" r="15" /><circle cx="15" cy="-32" r="15" />
  </g>
);
const Casa = ({ x, y, tamano, cual }) => (
  <g transform={`translate(${x} ${y}) scale(${tamano})`}>
    <rect x="-24" y="-38" width="48" height="38" rx="3" fill={C.casas[cual][0]} />
    <path d="M-30-36 0-62 30-36z" fill={C.casas[cual][1]} />
    <rect x="-6" y="-20" width="12" height="20" rx="2" fill={C.tronco} />
    <rect x="-19" y="-30" width="9" height="9" rx="2" fill={C.ventana} /><rect x="10" y="-30" width="9" height="9" rx="2" fill={C.ventana} />
  </g>
);
const Bandera = ({ x, texto }) => {
  const ancho = Math.max(54, texto.length * 8 + 16);
  return (
    <g transform={`translate(${x} 226)`}>
      <path d="M0 0v-62" stroke={C.tronco} strokeWidth="4" strokeLinecap="round" />
      <path d="M1-62h30l-8 9.5 8 9.5H1z" fill={C.bandera} />
      <rect x={1 - ancho / 2} y="-88" width={ancho} height="21" rx="10.5" fill={C.barra} />
      <text x="1" y="-73" textAnchor="middle" fontFamily={FUENTE_TEXTO} fontWeight="700" fontSize="13" fill={C.tinta}>{texto}</text>
    </g>
  );
};

// El camino va de 46 a 352: la bandera queda a tres cuartos, para que también se vea cuánto se ha pasado de ella. Sin bandera no se sabe qué es mucho para esa
// persona, así que el camino entero son 10.000, y nadie lo lee en ninguna parte.
const DESDE = 46, LARGO = 306, SIN_BANDERA = 10000;
const ESTILOS = `
  @media (prefers-reduced-motion: no-preference) { .paseo-muneco { transition: transform 600ms ease-out; } .paseo-andado { transition: stroke-dashoffset 600ms ease-out; } }
`;

// `pasos`: los del día, o 0 si no hay; `sueles`, o null; `numero(n)`: cómo se escribe.
export function Paseo({ pasos, sueles, aspecto, numero }) {
  const parte = (v) => Math.min(1, v / (sueles ? sueles * 1.35 : SIN_BANDERA));
  const avance = parte(pasos) * LARGO;
  return (
    <Escena alto={272} fondo={C.fondo}>
      <style>{ESTILOS}</style>
      <svg width="390" height="272" viewBox="0 0 390 272" aria-hidden="true" style={{ ...centrado(), top: 0, overflow: "visible" }}>
        <circle cx="64" cy="82" r="24" fill={C.sol} />
        <g fill={C.nube} opacity=".85"><ellipse cx="206" cy="72" rx="30" ry="10" /><ellipse cx="222" cy="64" rx="18" ry="11" /><ellipse cx="330" cy="98" rx="24" ry="8" /></g>
        {/* De -60 a 450: en un móvil ancho o en un ordenador, el dibujo sigue por los lados. */}
        <path d="M-60 196L0 178Q80 128 170 168T390 142L450 150V272H-60z" fill={C.monteLejos} />
        <path d="M-60 204L0 206Q120 168 240 198T390 186L450 196V272H-60z" fill={C.monteCerca} />
        <Casa x={118} y={200} tamano={0.78} cual={0} /><Casa x={168} y={204} tamano={0.62} cual={1} />
        <Arbol x={28} y={214} tamano={0.9} /><Arbol x={214} y={208} tamano={0.62} copa={1} /><Arbol x={368} y={210} tamano={0.86} />
        <rect x="-60" y="214" width="510" height="58" fill={C.camino} /><path d="M-60 215h510" stroke={C.bordeCamino} strokeWidth="3" />
        {sueles && <Bandera x={DESDE + parte(sueles) * LARGO} texto={numero(sueles)} />}
        <path d={`M${DESDE} 256h${LARGO}`} stroke={C.barra} strokeWidth="9" strokeLinecap="round" />
        {avance > 0 && <path className="paseo-andado" d={`M${DESDE} 256h${LARGO}`} stroke={C.naranja} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${LARGO} ${LARGO * 2}`} style={{ strokeDashoffset: LARGO - avance }} />}
      </svg>
      <div className="paseo-muneco" style={{ ...centrado(), top: 138, transform: `translateX(${DESDE + avance - 38}px)` }}><Andando aspecto={aspecto} alto={106} /></div>
    </Escena>
  );
}

// La zapatilla de «Júntalo con otra cosa», en blanco sobre el naranja.
export const Zapatilla = () => (
  <svg width="34" height="20" viewBox="0 0 120 70" aria-hidden="true" style={{ transform: "rotate(-8deg)" }}>
    <path d="M8 50V18c10 8 22 6 28-6 16 17 34 24 58 27 14 2 20 8 20 18v1H8z" fill="#fff" />
    <path d="M8 50V18c10 8 22 6 28-6l8 8c-6 12-20 22-36 24z" fill={C.sombraZapatilla} />
    <path d="M50 26l-7 8M60 32l-7 8M71 36l-6 8" stroke={C.naranja} strokeWidth="4" strokeLinecap="round" />
    <rect x="5" y="52" width="111" height="12" rx="6" fill={C.barra} />
  </svg>
);
