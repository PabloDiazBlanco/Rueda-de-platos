// ---------- ui/catalogo/dibujos.jsx ----------
// El dibujo de un plato en la pestaña Platos: el del alimento que lleva, envasado, como en la despensa. Los del catálogo base tienen el suyo; los que
// añade la gente, su emoji o el de su carpeta (ui/despensa/piezas.jsx). Uno compuesto (un desayuno, un plato cerrado) lleva el de su primer alimento.
import React from "react";
import { FOODS_SEED } from "datos-iniciales";
import { getFood } from "macros";
import { dibujoPropio } from "nevera";
import { IconoAlimento } from "../despensa/dibujos.jsx";
import { emojiDe } from "../despensa/piezas.jsx";

const filasDe = (plato) => (Array.isArray(plato.composicion) ? plato.composicion : []);
// Los alimentos de un plato que siguen en el catálogo, en su orden.
export function alimentosDe(data, plato) {
  const ids = plato.foodId ? [plato.foodId] : filasDe(plato).map((f) => f.foodId);
  return ids.map((id) => getFood(data, id)).filter(Boolean);
}

// El emoji va dentro de un SVG para que se coloque igual que un dibujo, también dentro de otro dibujo (`x`, `y`).
function Emoji({ texto, tamano, x, y }) {
  return (
    <svg x={x} y={y} width={tamano} height={tamano} viewBox="0 0 48 48" aria-hidden="true" style={x === undefined ? { display: "block", flexShrink: 0 } : undefined}>
      <text x="24" y="26" fontSize="32" textAnchor="middle" dominantBaseline="middle">{texto}</text>
    </svg>
  );
}

// `food`: el alimento, o null si el plato no tiene ninguno (un plato vacío). `x` e `y`, solo dentro de otro SVG.
export function DibujoAlimento({ food, tamano, x, y }) {
  if (!food) return <Emoji texto="🍽️" tamano={tamano} x={x} y={y} />;
  const dibujo = dibujoPropio(food, FOODS_SEED);
  return dibujo ? <IconoAlimento dibujo={dibujo} tamano={tamano} x={x} y={y} /> : <Emoji texto={emojiDe(food)} tamano={tamano} x={x} y={y} />;
}

export const DibujoPlato = ({ data, plato, ...resto }) => <DibujoAlimento food={alimentosDe(data, plato)[0] || null} {...resto} />;

// Los dos o tres primeros, montados uno sobre otro: un grupo, o lo que lleva un plato completo.
// Sin ninguno, un plato vacío.
export function DibujosJuntos({ foods, tamano, max = 3 }) {
  if (!foods.length) return <DibujoAlimento food={null} tamano={tamano} />;
  return (
    <span aria-hidden="true" style={{ display: "inline-flex", flexShrink: 0 }}>
      {foods.slice(0, max).map((food, i) => (
        <span key={i} style={{ marginLeft: i ? -tamano * 0.28 : 0 }}><DibujoAlimento food={food} tamano={tamano} /></span>
      ))}
    </span>
  );
}
