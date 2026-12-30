// ---------- ui/avatar/ropa.jsx ----------
// Lo que lleva puesto el muñeco de cintura para arriba, con sus brazos: la manga es lo que más distingue una prenda de otra. Las piernas, iguales para todos,
// en muneco.jsx.
import React from "react";
import { DETALLE, PIEL, ROPA } from "./tema.js";

const { costura, pliegue } = DETALLE;

// Hasta dónde llega la manga: a la mano, corta o sin manga.
const MANGA = { camiseta: "corta", sudadera: "larga", tirantes: "ninguna", chaqueta: "larga" };

function Brazo({ x, manga, piel, color }) {
  return (
    <>
      <rect x={x} y="-20" width="4.2" height="10" rx="2.1" fill={manga === "larga" ? color : piel} />
      {manga === "corta" && <rect x={x - 0.2} y="-20.4" width="4.6" height="5" rx="2.1" fill={color} />}
    </>
  );
}

const CAPUCHA = "M-5-21.5Q0-16.5 5-21.5";

const PRENDA = {
  camiseta: () => <path d="M-3.5-22Q0-18.5 3.5-22" stroke={costura} strokeOpacity="0.7" strokeWidth="1.3" fill="none" />,
  // La capucha sale un poco de los hombros. Va primero en el color de la prenda: solo con la sombra, que es medio transparente, ahí se vería el suelo.
  sudadera: ({ color }) => (
    <>
      <path d={CAPUCHA} stroke={color} strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d={CAPUCHA} stroke={pliegue} strokeOpacity="0.2" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M-1.2-18.5v3M1.2-18.5v3" stroke={costura} strokeWidth="0.7" />
      <rect x="-4" y="-13.5" width="8" height="3.6" rx="1.6" fill={pliegue} fillOpacity="0.13" />
    </>
  ),
  tirantes: ({ piel }) => <path d="M-4.2-22.1Q-3.5-17.5 0-17.5Q3.5-17.5 4.2-22.1Z" fill={piel} />,
  chaqueta: () => <path d="M0-21.5V-8.5M-6-17h4M2-17h4M-3.5-22L0-18.5 3.5-22" stroke={costura} strokeWidth="0.9" fill="none" />,
};

export function Ropa({ ropa, colorRopa, piel }) {
  const color = ROPA[colorRopa], dePiel = PIEL[piel], manga = MANGA[ropa], Prenda = PRENDA[ropa];
  return (
    <>
      <rect x="-7.5" y="-22" width="15" height="14" rx="6" fill={color} />
      <Brazo x={-10.2} manga={manga} piel={dePiel} color={color} />
      <Brazo x={6} manga={manga} piel={dePiel} color={color} />
      <circle cx="-8.1" cy="-9.5" r="2.3" fill={dePiel} />
      <circle cx="8.1" cy="-9.5" r="2.3" fill={dePiel} />
      <Prenda color={color} piel={dePiel} />
    </>
  );
}
