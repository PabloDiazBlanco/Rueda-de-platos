// ---------- ui/premium/recetas.jsx ----------
// Las ideas de «¿Qué cocino?» (boceto 54 de local/ideas/menu-estetica/elegidos/): la primera abierta, con sus ingredientes dibujados y sus pasos, y las demás
// plegadas, que dicen de un vistazo si hay que comprar algo. Cada una se abre y se cierra tocando su nombre.
//
// Solo enseña lo que ha contestado la función: `{ nombre, porque, ingredientes: [{ nombre, cantidad, gramos, id, comprar }], pasos }`. Lo que hay que comprar va
// en una notita, como las de la compra.
import React, { useId, useState } from "react";
import { ChevronDown, ChevronUp, Plus } from "lucide-react";
import { getFood } from "macros";
import { t } from "i18n";
import { BotonSecundario } from "../comun/botones.jsx";
import { temaNevera } from "../despensa/tema.js";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";
import { DibujoDeAlimento } from "./escena-cocina.jsx";

const TARJETA = { position: "relative", marginBottom: 12, borderRadius: 20, overflow: "hidden", background: "var(--card)", fontFamily: FUENTE_TEXTO };

// Lo que se puede guardar como plato cerrado: los ingredientes que son alimentos del catálogo y traen gramos.
const composicionDe = (receta, data) => receta.ingredientes
  .filter((i) => i.id && i.gramos && getFood(data, i.id))
  .map((i) => ({ foodId: i.id, gramos: i.gramos }));

// `onGuardar({ nombre, composicion })`: abre el editor de platos con la receta puesta.
export function Recetas({ recetas, data, onGuardar, idioma }) {
  const [abiertas, setAbiertas] = useState([0]);
  const alternar = (i) => setAbiertas((v) => (v.includes(i) ? v.filter((x) => x !== i) : [...v, i]));
  return recetas.map((receta, i) => <Receta key={i} receta={receta} abierta={abiertas.includes(i)} onAlternar={() => alternar(i)} data={data} onGuardar={onGuardar} idioma={idioma} />);
}

function Receta({ receta, abierta, onAlternar, data, onGuardar, idioma }) {
  const id = useId();
  const tema = temaNevera();
  const conDibujo = receta.ingredientes.filter((i) => !i.comprar && i.id && getFood(data, i.id));
  const aComprar = receta.ingredientes.filter((i) => i.comprar).map((i) => i.nombre.toLocaleLowerCase(idioma));
  const Flecha = abierta ? ChevronUp : ChevronDown;
  const composicion = composicionDe(receta, data);
  // El nombre está siempre en el mismo sitio del árbol, abierta o plegada: si fuera otro botón, al tocarlo se perdería el foco.
  return (
    <article style={TARJETA}>
      {abierta && (
        <div aria-hidden="true" style={{ display: "flex", justifyContent: "center", gap: 7, minHeight: 60, padding: "13px 14px 11px", borderBottom: `5px solid ${tema.tablaCanto}`, background: tema.tabla }}>
          {conDibujo.slice(0, 4).map((i, k) => <DibujoDeAlimento key={k} food={getFood(data, i.id)} tamano={60} />)}
        </div>
      )}
      <div style={{ display: "flex", alignItems: abierta ? "flex-start" : "center", gap: 12, minHeight: abierta ? undefined : 62, boxSizing: "border-box", padding: abierta ? "15px 17px 0" : "13px 15px" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 style={{ margin: 0, fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: abierta ? 23 : 17.5, lineHeight: 1.2, color: "var(--green-dark)", overflowWrap: "anywhere" }}>
            <button type="button" aria-expanded={abierta} aria-describedby={abierta ? undefined : id} onClick={onAlternar} style={{ padding: 0, border: "none", background: "none", font: "inherit", color: "inherit", textAlign: "left", cursor: "pointer" }}>
              {receta.nombre}
              {/* Se toca en toda la tarjeta plegada; abierta, en la tabla y el nombre. */}
              <span style={{ position: "absolute", inset: abierta ? "0 0 auto" : 0, height: abierta ? 124 : undefined }} />
            </button>
          </h3>
          {!abierta && (
            <div id={id} style={{ marginTop: 2, fontSize: 12.5, lineHeight: 1.35, color: "var(--ink-soft)" }}>
              {aComprar.length ? t(idioma, "queCocino.comprarEsto", { que: aComprar.join(", ") }) : t(idioma, "queCocino.sinComprar")}
            </div>
          )}
        </div>
        {!abierta && <span aria-hidden="true" style={{ display: "flex", flexShrink: 0, gap: 2 }}>{conDibujo.slice(0, 2).map((i, k) => <DibujoDeAlimento key={k} food={getFood(data, i.id)} tamano={29} />)}</span>}
        <Flecha size={abierta ? 18 : 16} color="var(--ink-soft)" aria-hidden="true" style={{ flexShrink: 0, marginTop: abierta ? 6 : 0 }} />
      </div>
      {abierta && <PorDentro receta={receta} composicion={composicion} data={data} onGuardar={onGuardar} tema={tema} idioma={idioma} />}
    </article>
  );
}

// Lo de una idea abierta: por qué, sus ingredientes dibujados, los pasos y, si se puede, guardarla.
function PorDentro({ receta, composicion, data, onGuardar, tema, idioma }) {
  return (
    <div style={{ padding: "0 17px 17px" }}>
      {receta.porque && <p style={{ margin: "6px 0 0", fontSize: 13.5, lineHeight: 1.4, color: "var(--ink-soft)" }}>{receta.porque}</p>}
      <ul aria-label={t(idioma, "queCocino.ingredientes")} style={{ display: "flex", flexWrap: "wrap", rowGap: 10, margin: "13px -6px 10px", padding: 0, listStyle: "none" }}>
        {receta.ingredientes.map((ing, k) => <Ingrediente key={k} ing={ing} food={ing.id && getFood(data, ing.id)} tema={tema} idioma={idioma} />)}
      </ul>
      <ol aria-label={t(idioma, "queCocino.pasos")} style={{ margin: 0, padding: 0, listStyle: "none" }}>
        {receta.pasos.map((paso, k) => (
          <li key={k} style={{ display: "flex", alignItems: "flex-start", gap: 11, padding: "7px 0", fontSize: 14, lineHeight: 1.4, color: "var(--ink)" }}>
            <span aria-hidden="true" style={{ display: "grid", placeItems: "center", flexShrink: 0, minWidth: 24, height: 24, borderRadius: 12, background: "var(--green-soft)", color: "var(--green-dark)", fontSize: 12.5, fontWeight: 700 }}>{k + 1}</span>
            <span style={{ flex: 1, minWidth: 0, paddingTop: 2, overflowWrap: "anywhere" }}>{paso}</span>
          </li>
        ))}
      </ol>
      {composicion.length > 0 && (
        <BotonSecundario relleno onClick={() => onGuardar({ nombre: receta.nombre, composicion })} style={{ width: "100%", marginTop: 11, borderRadius: 14, fontSize: 14 }}>
          {t(idioma, "suggestMeals.guardarComoCerrado")}
        </BotonSecundario>
      )}
    </div>
  );
}

function Ingrediente({ ing, food, tema, idioma }) {
  return (
    // De cuatro en cuatro; con la letra grande, los que quepan sin partir ninguna palabra (`min-content`).
    <li style={{ boxSizing: "border-box", width: "25%", minWidth: "min-content", maxWidth: "100%", padding: "0 3px", textAlign: "center", fontSize: 12.5, lineHeight: 1.25, color: "var(--ink)", overflowWrap: "break-word" }}>
      <span aria-hidden="true" style={{ display: "grid", placeItems: "center", height: 48, marginBottom: 4 }}>
        {ing.comprar ? (
          <span style={{ display: "grid", placeItems: "center", width: 42, height: 42, background: tema.notas[1], boxShadow: `0 2px 5px ${tema.sombraNota}`, transform: "rotate(-4deg)", color: tema.tintaNota }}><Plus size={17} strokeWidth={2.6} /></span>
        ) : <DibujoDeAlimento food={food || { name: ing.nombre }} tamano={44} />}
      </span>
      {ing.nombre}{" "}
      {ing.cantidad && <span style={{ display: "block", fontSize: 12, color: "var(--ink-soft)" }}>{ing.cantidad}</span>}{" "}
      {ing.comprar && <span style={{ display: "block", fontSize: 12, fontWeight: 700, color: tema.tintaNota }}>{t(idioma, "queCocino.comprar")}</span>}
    </li>
  );
}
