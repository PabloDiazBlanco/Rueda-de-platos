// ---------- ui/premium/escena-cocina.jsx ----------
// La cocina de «¿Qué cocino?» vista de frente (boceto 53 de local/ideas/menu-estetica/elegidos/): la sartén en el fuego y, delante, la tabla con lo que hay en
// casa, que es lo que se va a usar. Con «Usar lo que hay en casa» apagado, la tabla está vacía. Lo demás es decorado y no se toca.
//
// No es la misma que la de mientras piensa (cocinando.jsx), que está vista desde quien cocina y se mueve; comparten los colores (ui/despensa/tema.js).
import React from "react";
import { FOODS_SEED } from "datos-iniciales";
import { dibujoPropio, formaDe } from "nevera";
import { IconoAlimento } from "../despensa/dibujos.jsx";
import { temaNevera } from "../despensa/tema.js";

// El dibujo de un alimento del catálogo o, si es uno del usuario, el de lo que se le parece por su nombre. `food` puede ser solo `{ name }` (la sal de una
// receta).
export const DibujoDeAlimento = ({ food, ...resto }) => <IconoAlimento dibujo={dibujoPropio(food, FOODS_SEED)} forma={formaDe(food)} {...resto} />;

export const CABEN_EN_LA_TABLA = 7;
const FILAS = [0, 1, 2, 3], LADRILLOS = [0, 1, 2, 3, 4, 5, 6, 7];

function Pared({ tema }) {
  return (
    <>
      <rect width="358" height="286" fill={tema.pared} />
      <rect y="44" width="358" height="112" fill={tema.azulejo} />
      <g stroke={tema.juntas} strokeWidth="2">
        {FILAS.map((j) => <path key={j} d={`M0,${44 + j * 28}H358`} />)}
        {FILAS.map((j) => LADRILLOS.map((i) => <path key={`${j}-${i}`} d={`M${i * 52 + (j % 2 ? 26 : 0)},${44 + j * 28}v28`} />))}
      </g>
      <path d="M118,0h122l22,34H96Z" fill={tema.cuerpo} />
      <rect x="90" y="34" width="178" height="13" rx="4" fill={tema.cuerpoOscuro} />
      <path d="M110,47H248L276,156H82Z" fill={tema.luz} opacity="0.5" />
      <rect x="22" y="66" width="60" height="5" rx="2" fill={tema.maderaOscura} />
      <IconoAlimento dibujo="f_aove" x={28} y={28} tamano={40} />
      <rect x="278" y="66" width="60" height="5" rx="2" fill={tema.maderaOscura} />
      <IconoAlimento dibujo="f_choco85" x={288} y={28} tamano={40} />
    </>
  );
}

function Fuego({ tema }) {
  return (
    <>
      <rect y="156" width="358" height="130" fill={tema.encimera} />
      <path d="M96,164H262L280,206H78Z" fill={tema.vitro} />
      <ellipse cx="179" cy="185" rx="74" ry="14" fill="none" stroke={tema.aroVitro} strokeWidth="2" />
      <g fill="none" stroke={tema.vapor} strokeWidth="5" strokeLinecap="round" opacity="0.85">
        {[[150, 128], [180, 120], [210, 128]].map(([x, y]) => <path key={x} d={`M${x},${y} q-9,-12 0,-23 t0,-23`} />)}
      </g>
      <path d="M240,164l78,-18" stroke={tema.mango} strokeWidth="11" strokeLinecap="round" />
      <path d="M112,160h134q-4,32 -30,34h-74q-26,-2 -30,-34Z" fill={tema.sarten} />
      <ellipse cx="179" cy="160" rx="67" ry="15" fill={tema.sartenBorde} />
      <ellipse cx="179" cy="161" rx="59" ry="11.5" fill={tema.sartenDentro} />
      <path d="M146,158q4,-10 18,-8q14,-6 24,2q12,4 4,11q-10,8 -24,5q-20,2 -22,-10Z" fill={tema.clara} />
      <ellipse cx="168" cy="157" rx="9" ry="5.5" fill={tema.yema} />
      <g strokeWidth="5" strokeLinecap="round" fill="none">
        <path d="M200,152q8,-4 14,1M205,163q8,-4 14,1M136,168q8,-3 12,1" stroke={tema.pimientoRojo} />
        <path d="M194,168q8,-3 13,1M218,157q6,-2 9,2" stroke={tema.pimientoVerde} />
      </g>
      <ellipse cx="135" cy="157" rx="9" ry="5" fill={tema.pimientoRojo} />
      <ellipse cx="135" cy="157" rx="6" ry="3" fill={tema.tomateDentro} />
    </>
  );
}

// `foods`: lo que se pone en la tabla; lo que no cabe, no sale. `etiqueta`: lo que dice para quien no la ve.
export function EscenaCocina({ foods, etiqueta }) {
  const tema = temaNevera();
  return (
    <svg viewBox="0 0 358 286" role="img" aria-label={etiqueta} style={{ display: "block", width: "100%", borderRadius: 22, boxShadow: "0 0 0 1px var(--line)" }}>
      <Pared tema={tema} />
      <Fuego tema={tema} />
      <rect x="16" y="222" width="326" height="50" rx="13" fill={tema.tablaCanto} />
      <rect x="16" y="219" width="326" height="48" rx="13" fill={tema.tabla} />
      <circle cx="328" cy="243" r="5" fill={tema.tablaCanto} />
      {foods.slice(0, CABEN_EN_LA_TABLA).map((food, i) => <DibujoDeAlimento key={food.id} food={food} x={24 + i * 42} y={214} tamano={40} />)}
    </svg>
  );
}
