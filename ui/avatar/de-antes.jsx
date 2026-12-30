// ---------- ui/avatar/de-antes.jsx ----------
// El muñeco de FitDraft hasta que se pudo elegir (octubre a diciembre de 2026), tal cual. Lo sigue viendo quien lo tenía y no lo ha cambiado: el de ahora no
// es igual (la manga corta, el brillo de los ojos, los colores), y a nadie se le cambia el suyo sin que lo toque. Qué cuentas son, en logica/avatar.js, «Los de antes».
// Los dos se distinguen solo por el pelo, con coleta o corto.
import React from "react";
import { DE_ANTES as C } from "./tema.js";

const Pelo = ({ conColeta }) => (conColeta ? (
  <>
    <path d="M-8.8,-30 Q-9.6,-39.6 0,-39.8 Q9.6,-39.6 8.8,-30 Q8,-35 3,-35.2 Q-1,-33.2 -5,-35 Q-8,-34 -8.8,-30 Z" fill={C.pelo} />
    <path d="M7.4,-35 Q15,-34 13.4,-25 Q12.4,-21 9.6,-22.6 Q11.4,-28 7.6,-30.6 Z" fill={C.pelo} />
    <rect x="6.6" y="-35.4" width="3" height="4" rx="1.4" fill={C.goma} />
  </>
) : (
  <path d="M-8.8,-30.5 Q-9.4,-39.6 0,-39.8 Q9.4,-39.6 8.8,-30.5 Q7,-34.8 1,-34.6 Q-5,-34.8 -8.8,-30.5 Z" fill={C.pelo} />
));

export function MunecoDeAntes({ corte }) {
  return (
    <>
      <ellipse cx="0" cy="0" rx="9" ry="3" fill="#000" opacity="0.15" />
      <g data-pierna="a">
        <rect x="-5.6" y="-10" width="4.6" height="9" rx="2" fill={C.pantalon} />
        <rect x="-6.4" y="-2.6" width="6" height="3.4" rx="1.7" fill={C.zapatilla} />
      </g>
      <g data-pierna="b">
        <rect x="1" y="-10" width="4.6" height="9" rx="2" fill={C.pantalon} />
        <rect x="0.4" y="-2.6" width="6" height="3.4" rx="1.7" fill={C.zapatilla} />
      </g>
      <g data-cuerpo="">
        <rect x="-7.5" y="-22" width="15" height="14" rx="6" fill={C.camiseta} />
        <rect x="-10.2" y="-20" width="4.2" height="10" rx="2.1" fill={C.camiseta} />
        <rect x="6" y="-20" width="4.2" height="10" rx="2.1" fill={C.camiseta} />
        <circle cx="-8.1" cy="-9.5" r="2.3" fill={C.piel} />
        <circle cx="8.1" cy="-9.5" r="2.3" fill={C.piel} />
        <path d="M-3.5,-22 Q0,-18.5 3.5,-22" stroke={C.cuello} strokeWidth="1.4" fill="none" />
        <circle cx="0" cy="-30" r="8.6" fill={C.piel} />
        <circle cx="-3.1" cy="-29.4" r="1.15" fill={C.tinta} />
        <circle cx="3.1" cy="-29.4" r="1.15" fill={C.tinta} />
        <path d="M-2.2,-25.6 Q0,-24 2.2,-25.6" stroke={C.tinta} strokeWidth="1" fill="none" strokeLinecap="round" />
        <circle cx="-5.4" cy="-26.8" r="1.4" fill={C.mofletes} opacity="0.55" />
        <circle cx="5.4" cy="-26.8" r="1.4" fill={C.mofletes} opacity="0.55" />
        <Pelo conColeta={corte === "coleta"} />
      </g>
    </>
  );
}
