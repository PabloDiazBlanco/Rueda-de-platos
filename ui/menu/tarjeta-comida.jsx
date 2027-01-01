// ---------- ui/menu/tarjeta-comida.jsx ----------
// Una comida en grande: su plato, lo que lleva con sus gramos, las kcal con sus macros y, debajo, lo que se puede hacer con ella. La usan los dos menús; el
// simple, sin cantidades. Aquí solo se pinta: qué está marcado y qué se puede marcar lo decide MenuView (ui/menu/menu-completo.jsx).
import React from "react";
import { Check } from "lucide-react";
import { t } from "i18n";
import { formatoNumero } from "../comun/numeros.js";
import { BotonPrincipal, BotonSecundario, BotonTexto } from "../comun/botones.jsx";
import { MacroPill } from "../comun/tarjetas.jsx";
import { conMiles } from "./cifras.js";
import { PlatoDeComida } from "./plato.jsx";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";

const TONOS = {
  verde: { color: "var(--green-dark)", background: "var(--green-soft)" },
  mostaza: { color: "var(--mustard-dark)", background: "var(--mustard-soft)" },
  cafe: { color: "var(--coffee)", background: "var(--coffee-soft)" },
  gris: { color: "var(--ink-soft)", background: "var(--paper)" },
};
function Pastilla({ texto, tono, pequena }) {
  return <span style={{ ...TONOS[tono], flexShrink: 0, padding: pequena ? "3px 8px" : "5px 10px", borderRadius: 20, fontSize: pequena ? 11.5 : 12.5, fontWeight: 700 }}>{texto}</span>;
}

// Un alimento: el nombre y, debajo, los gramos. Lo cambiado con «Cambié algo» se ve: lo que no se comió, tachado; lo demás, con su etiqueta.
function Alimento({ alimento, primero, conCantidades, idioma }) {
  const { nombre, gramos, nota, estado } = alimento;
  const noComido = estado === "noComido";
  const etiqueta = { cambiado: "menuDia.cambiado", deMas: "menuDia.deMas", noComido: "menuDia.noComido" }[estado] || (nota && "menu.nota." + nota);
  const conGramos = conCantidades && gramos !== null && !noComido;
  return (
    <li style={{ padding: "7px 0", borderTop: primero ? "none" : "1px solid var(--line)", fontSize: 14.5, lineHeight: 1.25 }}>
      <span style={{ display: "block", color: nombre ? "var(--ink)" : "var(--rust)", textDecoration: noComido ? "line-through" : undefined, overflowWrap: "anywhere" }}>{nombre || t(idioma, "plato.faltaAlimento")}</span>
      {(conGramos || (conCantidades && etiqueta)) && (
        <span style={{ display: "block", marginTop: 2, fontSize: 14 }}>
          {conGramos && <b>{formatoNumero(gramos, idioma, 0)} g</b>}
          {conCantidades && etiqueta && <span style={{ fontSize: 12, color: estado === "deMas" ? "var(--green)" : "var(--mustard-dark)" }}>{conGramos ? " · " : ""}{t(idioma, etiqueta)}</span>}
        </span>
      )}
    </li>
  );
}

// El plato a la izquierda y la lista a la derecha; con la letra muy grande, la lista baja. Si se puede abrir, todo ello es el botón.
function Contenido({ data, alimentos, conCantidades, apagada, onAbrir, nombre, idioma }) {
  const dentro = (
    <>
      <span style={{ flex: "0 0 auto", width: "clamp(104px, 42%, 148px)" }}><PlatoDeComida data={data} alimentos={alimentos} lado="100%" /></span>
      <ul style={{ flex: "1 1 8.5em", minWidth: 0, margin: 0, padding: 0, listStyle: "none" }}>
        {alimentos.map((a, i) => <Alimento key={a.clave} alimento={a} primero={i === 0} conCantidades={conCantidades} idioma={idioma} />)}
      </ul>
    </>
  );
  const estilo = { display: "flex", alignItems: "center", flexWrap: "wrap", gap: "10px 16px", width: "100%", opacity: apagada ? 0.42 : 1 };
  if (!onAbrir) return <div style={estilo}>{dentro}</div>;
  return (
    <div style={{ position: "relative" }}>
      <div style={estilo}>{dentro}</div>
      {/* Encima y no alrededor: una lista dentro de un botón se leería toda seguida, como si fuera su nombre. */}
      <button type="button" onClick={onAbrir} aria-label={t(idioma, "menuDia.verComida", { comida: nombre })} aria-haspopup="dialog" style={{ position: "absolute", inset: "-4px -6px", border: "none", borderRadius: 14, background: "none" }} />
    </div>
  );
}

// El nombre del plato, si la comida es uno entero que se abre en lo que lleva. Si en la lista ya sale con ese nombre (no lleva nada apuntado), no se repite.
export function platoDe(meal, alimentos) {
  const plato = meal.closedDish || meal.item || null;
  return alimentos.some((a) => a.nombre === plato) ? null : plato;
}

const PASTILLAS = [["prot", "prot", "prot"], ["fat", "grasa", "grasa"], ["carb", "carb", "carb"]];

// - `pastilla`: `{ texto, tono }` arriba a la derecha («Ahora toca», «Hecha», «Mañana»), o null. `etiquetas`: otras más pequeñas, debajo del nombre.
// - `plato`: el nombre del plato, si la comida es uno entero (una hamburguesa, unas tostadas). `cerrado`: se distingue con su color, como siempre.
// - `totales`: las kcal y los macros, o null si no se enseñan o no se saben. `apagada`: no se hizo.
// - `onAbrir`: abre su detalle; sin él no se toca. `children`: lo de debajo (`Acciones`, `Marcada`).
export function TarjetaComida({ data, comida, alimentos, conCantidades, pastilla, etiquetas = [], plato, cerrado, totales, apagada, onAbrir, children, idioma }) {
  const nombre = t(idioma, "mealType." + comida.mealType);
  return (
    <section aria-label={nombre} style={{ padding: "16px 17px 17px", borderRadius: 20, background: "var(--card)", boxShadow: "0 2px 10px var(--borde-flotante)", fontFamily: FUENTE_TEXTO }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: plato || etiquetas.length ? 4 : 10 }}>
        <h3 style={{ margin: 0, fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 24, lineHeight: 1.2, color: "var(--green-dark)" }}>{nombre}</h3>
        {pastilla && <Pastilla {...pastilla} />}
      </div>
      {(plato || etiquetas.length > 0) && (
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
          {plato && <span style={{ fontSize: 14, fontWeight: cerrado ? 700 : 400, color: cerrado ? "var(--rust)" : "var(--ink-soft)" }}>{plato}</span>}
          {etiquetas.map((e) => <Pastilla key={e.texto} {...e} pequena />)}
        </div>
      )}
      <Contenido data={data} alimentos={alimentos} conCantidades={conCantidades} apagada={apagada} onAbrir={onAbrir} nombre={nombre} idioma={idioma} />
      {totales && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
          <span style={{ fontSize: 17, fontWeight: 700 }}>{conMiles(totales.kcal, idioma)} <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>kcal</span></span>
          <span style={{ display: "flex", gap: 6 }}>
            {PASTILLAS.map(([clave, letra, color]) => (
              <MacroPill key={clave} label={t(idioma, "macro.letra." + letra)} value={Math.round(totales[clave])} color={`var(--macro-${color}-texto)`} bg={`var(--macro-${color}-suave)`} />
            ))}
          </span>
        </div>
      )}
      {children}
    </section>
  );
}

// Lo de debajo de la comida de hoy, sin marcar.
export function Acciones({ onHecha, onCambieAlgo, idioma }) {
  const estilo = { flex: "1 1 9em", minHeight: 46, borderRadius: 14, fontSize: 14 };
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 13 }}>
      <BotonPrincipal onClick={onHecha} style={{ ...estilo, width: "auto" }}><Check size={16} strokeWidth={3} aria-hidden="true" /> {t(idioma, "menuDia.hecha")}</BotonPrincipal>
      <BotonSecundario relleno onClick={onCambieAlgo} style={estilo}>{t(idioma, "cambieAlgo.boton")}</BotonSecundario>
    </div>
  );
}

// Y marcada: qué se contestó, «Deshacer» si aún se puede y qué pasó con la despensa.
export function Marcada({ texto, hecha, onDeshacer, nota, idioma }) {
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, marginTop: 13, padding: "0 13px", borderRadius: 14, background: hecha ? "var(--green-soft)" : "var(--paper)" }}>
        {hecha && <span aria-hidden="true" style={{ display: "grid", placeItems: "center", flexShrink: 0, width: 26, height: 26, borderRadius: "50%", background: "var(--green)", color: "#fff" }}><Check size={15} strokeWidth={3} /></span>}
        <span role="status" style={{ flex: 1, fontSize: 14, fontWeight: 700, color: hecha ? "var(--green-dark)" : "var(--ink)" }}>{texto}</span>
        {onDeshacer && <BotonTexto holgado onClick={onDeshacer} style={{ fontSize: 13.5, textDecoration: "underline" }}>{t(idioma, "menu.deshacer")}</BotonTexto>}
      </div>
      {nota && <p style={{ margin: "8px 0 0", fontSize: 12.5, lineHeight: 1.4, color: "var(--ink-soft)" }}>{nota}</p>}
    </>
  );
}
