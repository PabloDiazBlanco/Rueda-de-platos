// ---------- ui/menu/plato.jsx ----------
// Un plato visto desde arriba con lo que lleva la comida: los alimentos del catálogo, con su dibujo de la despensa; los de cada persona, con su emoji o el de
// su carpeta. Solo adorna: la lista con sus gramos está siempre al lado, o el nombre de la comida debajo.
import React from "react";
import { FOODS_SEED } from "datos-iniciales";
import { dibujoPropio } from "nevera";
import { getFood } from "macros";
import { IconoAlimento } from "../despensa/dibujos.jsx";
import { emojiDe } from "../despensa/piezas.jsx";

// Dónde va cada cosa según cuántas haya: `[x, y, lado]`, en un plato de 200 con el centro en 100.
const SITIOS = [
  [],
  [[100, 100, 92]],
  [[66, 100, 70], [134, 100, 70]],
  [[100, 64, 64], [64, 124, 64], [136, 124, 64]],
  [[68, 68, 58], [132, 68, 58], [68, 132, 58], [132, 132, 58]],
  [[100, 54, 50], [148, 88, 50], [130, 142, 50], [70, 142, 50], [52, 88, 50]],
];
const CABEN = SITIOS.length - 1;

function Alimento({ food, x, y, lado, suave }) {
  const dibujo = dibujoPropio(food, FOODS_SEED);
  return (
    <g opacity={suave ? 0.25 : undefined}>
      {dibujo
        ? <IconoAlimento dibujo={dibujo} tamano={lado} x={x - lado / 2} y={y - lado / 2} />
        : <text x={x} y={y} fontSize={lado * 0.72} textAnchor="middle" dominantBaseline="central">{emojiDe(food)}</text>}
    </g>
  );
}

// `alimentos`: los de `alimentosDeLaComida` (logica/menu-dia.js). `lado`: lo que mide, en cualquier medida de CSS.
export function PlatoDeComida({ data, alimentos, lado }) {
  const con = alimentos.map((a) => ({ ...a, food: getFood(data, a.foodId) })).filter((a) => a.food).slice(0, CABEN);
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" style={{ display: "block", flexShrink: 0, width: lado, height: "auto", aspectRatio: "1", filter: "drop-shadow(0 2px 4px var(--borde-flotante))" }}>
      <circle cx="100" cy="100" r="97" fill="var(--card)" stroke="var(--line)" strokeWidth="2" />
      <circle cx="100" cy="100" r="80" fill="var(--paper)" fillOpacity="0.45" stroke="var(--line)" strokeOpacity="0.6" strokeWidth="1.5" />
      {con.map((a, i) => {
        const [x, y, hueco] = SITIOS[con.length][i];
        return <Alimento key={a.clave} food={a.food} x={x} y={y} lado={hueco} suave={a.estado === "noComido"} />;
      })}
    </svg>
  );
}
