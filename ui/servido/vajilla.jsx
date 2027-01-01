// ---------- ui/servido/vajilla.jsx ----------
// En qué se sirve: el plato llano, el hondo, el bol, la taza, el vaso y el cuenquito de las salsas. Y lo que llena el fondo del bol y del
// plato hondo. Todo centrado en (0, 0), en las unidades de logica/servido.js (el plato mide 98 de radio).
import React from "react";
import { COMIDA, FONDOS, VAJILLA as V } from "./tema.js";

const Loza = () => <><circle r="98" fill={V.loza} /><circle r="97" fill="none" stroke={V.borde} strokeWidth="2" /></>;

export const RECIPIENTES = {
  llano: () => <><Loza /><circle r="80" fill={V.interior} stroke={V.bordeInterior} strokeWidth="1.5" /></>,
  // El hondo se distingue por su pared en sombra, más oscura arriba (la luz viene de arriba y no llega).
  hondo: () => (
    <>
      <Loza />
      <circle r="78" fill={V.hondo} stroke={V.borde} strokeWidth="1.5" />
      <circle cy="3" r="71" fill={V.hondoFondo} />
    </>
  ),
  bol: () => <><Loza /><circle r="78" fill={V.azul} /><circle r="71" fill={V.bolInterior} /></>,
  taza: () => <><Loza /><circle r="66" fill={V.interior} stroke={V.bordeInterior} strokeWidth="1.5" /></>,
  vaso: () => <><Loza /><circle r="66" fill={V.interior} stroke={V.bordeInterior} strokeWidth="1.5" /></>,
};

// El yogur, la leche, la crema o el caldo. Un guiso sin crema lleva su caldo (`guiso`).
export function Fondo({ pieza, r }) {
  const c = FONDOS[pieza] || FONDOS.guiso;
  const k = r / 68;
  return (
    <>
      <circle r={r} fill={c.base} stroke={c.onda} strokeWidth="1.5" />
      <g fill="none" stroke={c.onda} strokeWidth={5 * k} strokeLinecap="round">
        <path d={`M${-48 * k},${-12 * k} Q${-20 * k},${-34 * k} ${8 * k},${-14 * k} T${50 * k},${-8 * k}`} />
        <path d={`M${-30 * k},${30 * k} Q${-8 * k},${14 * k} ${12 * k},${28 * k} T${40 * k},${26 * k}`} />
      </g>
    </>
  );
}

// El cuenquito de una salsa, con lo suyo dentro.
export function Cuenco({ pieza, r }) {
  const c = COMIDA[pieza] && COMIDA[pieza].crema ? COMIDA[pieza] : { crema: (FONDOS[pieza] || FONDOS.guiso).base, onda: (FONDOS[pieza] || FONDOS.guiso).onda };
  const L = COMIDA.cuenco;
  return (
    <g transform={`scale(${Math.round((r / 20) * 100) / 100})`}>
      <circle cy="2.2" r="20.6" fill={V.sombraDentro} />
      <circle r="20" fill={L.loza} stroke={L.borde} strokeWidth="1.3" />
      <circle r="17.2" fill="none" stroke={L.raya} strokeWidth="1.8" />
      <circle r="15.2" fill={c.crema} />
      <path d="M-8.5,1.5 Q-7,-8 1.5,-7.4 Q9,-6.4 8,0.6 Q6,6.4 0.4,4.6" fill="none" stroke={c.onda} strokeWidth="3.2" strokeLinecap="round" />
      {c.trozo && <g fill={c.trozo}><circle cx="-7" cy="7" r="1.7" /><circle cx="6.5" cy="8" r="1.4" /><circle cx="10" cy="-5" r="1.4" /></g>}
    </g>
  );
}

// Una taza vista desde arriba, con su asa.
export function Taza({ pieza, r }) {
  const c = COMIDA[pieza];
  return (
    <g transform={`scale(${Math.round((r / 30) * 100) / 100})`}>
      <circle cy="3" r="30.5" fill={V.sombraDentro} />
      <path d="M24,-9 Q43,-13 42,2 Q40,15 24,10" fill="none" stroke={V.borde} strokeWidth="9" strokeLinecap="round" />
      <path d="M24,-9 Q43,-13 42,2 Q40,15 24,10" fill="none" stroke={V.loza} strokeWidth="6" strokeLinecap="round" />
      <circle r="30" fill={V.loza} stroke={V.borde} strokeWidth="1.5" />
      <circle r="24.5" fill={c.liquido} />
      <circle r="21" fill={c.espuma} />
      {pieza === "cafe"
        ? <path d="M0,12 Q-14,2 -9,-7 Q-4,-12 0,-5 Q4,-12 9,-7 Q14,2 0,12Z" fill={c.dibujo} />
        : <path d="M-12,-5 Q-4,-13 7,-10" fill="none" stroke={c.dibujo} strokeWidth="3.4" strokeLinecap="round" />}
    </g>
  );
}

// Un vaso visto desde arriba: lo que se ve es el cristal y lo que lleva dentro.
export function Vaso({ pieza, r }) {
  const c = COMIDA[pieza];
  return (
    <g transform={`scale(${Math.round((r / 30) * 100) / 100})`}>
      <circle cy="3" r="29.5" fill={V.sombraDentro} />
      <circle r="29" fill={V.cristal} stroke={V.cristalBorde} strokeWidth="2" />
      <circle r="24" fill={c.liquido} stroke={c.borde} strokeWidth="1.5" />
      {pieza === "cerveza" && <circle r="20" fill={c.luz} />}
      <path d="M-15,-7 Q-11,-16 0,-17.5" fill="none" stroke={c.luz} strokeWidth="4" strokeLinecap="round" />
      <path d="M-26,7 Q-23,16 -16,21" fill="none" stroke={V.brillo} strokeWidth="2.2" strokeLinecap="round" />
    </g>
  );
}
