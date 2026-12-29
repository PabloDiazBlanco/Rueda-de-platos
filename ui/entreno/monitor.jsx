// ---------- ui/entreno/monitor.jsx ----------
// El monitor del gimnasio, que está siempre en la oficina, sentado en su silla (las piernas las tapa la mesa): gorra mostaza y silbato. Es parte del dibujo
// del gimnasio, no el muñeco de nadie: por eso sus colores son los del gimnasio y no cambia con lo que elija cada uno (ui/avatar/).
//
// Como el muñeco, se dibuja con los pies en (0, 0), en unidades del plano.
import React from "react";
import { TEMA_GIMNASIO } from "./gimnasio-tema.js";

// El monitor, sentado. Con `saluda`, el brazo levantado (el mapa lo mueve un poco al hablar).
export function Monitor({ saluda = false }) {
  const C = TEMA_GIMNASIO;
  return (
    <>
      <rect x="-7.5" y="-22" width="15" height="14" rx="6" fill={C.cojinOsc} />
      <rect x="-10.2" y="-20" width="4.2" height="10" rx="2.1" fill={C.cojinOsc} />
      <circle cx="-8.1" cy="-9.5" r="2.3" fill={C.piel} />
      {saluda ? (
        // El brazo se mueve con la animación fdSaluda (ui/entreno/gimnasio-dibujo.jsx); el mapa solo lo
        // levanta si no hay que reducir el movimiento.
        <g data-saluda="" style={{ transformBox: "fill-box", transformOrigin: "30% 100%", animation: "fdSaluda 0.4s ease-in-out 6 alternate" }}>
          <rect x="7" y="-32" width="4.4" height="14" rx="2.2" fill={C.cojinOsc} />
          <circle cx="9.2" cy="-33" r="2.4" fill={C.piel} />
        </g>
      ) : (
        <>
          <rect x="6" y="-20" width="4.2" height="10" rx="2.1" fill={C.cojinOsc} />
          <circle cx="8.1" cy="-9.5" r="2.3" fill={C.piel} />
        </>
      )}
      <line x1="0" y1="-21" x2="2" y2="-14" stroke={C.mostaza} strokeWidth="0.8" />
      <circle cx="2.3" cy="-13.4" r="1.6" fill={C.metal} />
      <circle cx="0" cy="-30" r="8.6" fill={C.piel} />
      <circle cx="-3.1" cy="-29.4" r="1.15" fill={C.tinta} />
      <circle cx="3.1" cy="-29.4" r="1.15" fill={C.tinta} />
      <path d="M-2.4,-25.8 Q0,-23.6 2.4,-25.8" stroke={C.tinta} strokeWidth="1" fill="none" strokeLinecap="round" />
      <path d="M-9.2,-31 Q-9,-40.5 0,-40.5 Q9,-40.5 9.2,-31 Z" fill={C.mostaza} />
      <rect x="-1" y="-40.5" width="2" height="2" rx="1" fill={C.mostaza} />
      <path d="M2,-31.4 Q10,-32 14,-29.6 Q9,-28.6 2,-29.6 Z" fill={C.mostazaOsc} />
    </>
  );
}
