// ---------- ui/menu/lista-compra-piezas.jsx ----------
// Lo que comparten las dos listas de la compra, la del Menú completo (lista-compra-neta.jsx) y la del simple (lista-compra-simple.jsx): elegir de
// qué semana, los grupos con sus filas y casillas, lo que se dice cuando no hay nada que comprar y el botón «Compartir», que manda lo pendiente
// como texto o como imagen (BotonCompartir, ui/comun/compartir.jsx).
//
// Ninguna de las dos cuenta los días anteriores a generar el menú: la regla, en logica/menu-fechas.js.
import React from "react";
import { diasDeLaCompra } from "menu-fechas";
import { t } from "i18n";
import { BotonCompartir } from "../comun/compartir.jsx";
import { fechaDelMenuCorta } from "./fecha-menu.jsx";
import { FUENTE_TEXTO } from "../estilos.js";

// Gramos en kg a partir de 1 kg (con un decimal), en g por debajo — así se ha escrito siempre la
// lista de la compra.
export function formatoCantidad(gramos) {
  const kg = gramos / 1000;
  return kg >= 1 ? `${Math.round(kg * 10) / 10} kg` : `${Math.round(gramos)} g`;
}

const nombreAlcance = (alcance, idioma) => (alcance === "todo" ? t(idioma, "listaCompra.cicloCompleto") : t(idioma, "menu.semana", { n: alcance }));

// De qué es la lista: «Semana 1», «Semana 2» o «Ciclo completo», con sus fechas si el menú las tiene. Empiezan en el primer día que
// cuenta: por eso no vale `semanaConFechas` (fecha-menu.jsx), que dice la semana entera al compartir el menú.
function etiquetaAlcance(alcance, fecha, idioma) {
  const nombre = nombreAlcance(alcance, idioma);
  const dias = diasDeLaCompra(fecha, alcance);
  return dias ? `${nombre} · ${fechaDelMenuCorta(dias.desde, idioma)} – ${fechaDelMenuCorta(dias.hasta, idioma)}` : nombre;
}

// Lo que se dice cuando no hay nada que comprar: que ya se tiene todo o que esa semana ya había pasado al hacer el menú, que es otra cosa
// («no hace falta comprar nada» parecería que está todo en casa).
export function textoSinCompra(fecha, alcance, idioma) {
  const dias = diasDeLaCompra(fecha, alcance);
  return dias && dias.pasada ? t(idioma, "listaCompra.semanaPasada", { n: alcance }) : t(idioma, "listaCompra.todoEnCasa");
}

// Una semana del ciclo o el ciclo entero. Debajo, sus fechas y, solo si se ha quitado algún día, que no se cuentan los de antes del menú: sin
// decirlo parecería que falta comida.
function SelectorAlcance({ alcance, setAlcance, fecha, idioma }) {
  const dias = diasDeLaCompra(fecha, alcance);
  return (
    <>
      <div style={{ display: "flex", gap: 8, marginBottom: dias ? 6 : 12 }}>
        {[1, 2, "todo"].map((w) => (
          <button
            key={w}
            onClick={() => setAlcance(w)}
            aria-pressed={alcance === w}
            style={{
              flex: 1, padding: "7px 8px", borderRadius: 8, border: "1px solid var(--line)",
              background: alcance === w ? "var(--green-dark)" : "var(--card)",
              color: alcance === w ? "#fff" : "var(--ink)",
              fontFamily: FUENTE_TEXTO, fontSize: 12, fontWeight: 700,
            }}
          >
            {nombreAlcance(w, idioma)}
          </button>
        ))}
      </div>
      {dias && (
        <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11.5, color: "var(--ink-soft)", marginBottom: 12, lineHeight: 1.45 }}>
          <div>{etiquetaAlcance(alcance, fecha, idioma)}</div>
          {dias.recortada && <div>{t(idioma, "listaCompra.sinDiasAnteriores")}</div>}
        </div>
      )}
    </>
  );
}

// El armazón de una lista: arriba, de qué semana; después, `aviso`; y las filas (`children`) con su `resumen` encima, o por qué no hay ninguna.
// `secciones`: lo que se comparte, `[{ titulo, lineas: [{ texto, detalle }] }]`, igual en texto que en imagen. Con null no hay botón.
export function MarcoLista({ alcance, setAlcance, fecha, aviso, vacia, resumen, secciones, idioma, children }) {
  const documento = () => ({
    titulo: t(idioma, "listaCompra.titulo"),
    subtitulo: etiquetaAlcance(alcance, fecha, idioma),
    casillas: true,
    vacio: textoSinCompra(fecha, alcance, idioma),
    secciones,
  });
  return (
    <>
      <SelectorAlcance alcance={alcance} setAlcance={setAlcance} fecha={fecha} idioma={idioma} />
      {aviso}
      {vacia ? (
        <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 13, color: "var(--ink-soft)" }}>{textoSinCompra(fecha, alcance, idioma)}</p>
      ) : (
        <>
          <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11.5, color: "var(--ink-soft)", marginBottom: 10 }}>{resumen}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>{children}</div>
        </>
      )}
      {secciones && (
        <div style={{ marginTop: 16 }}>
          <BotonCompartir construirDocumento={documento} nombreArchivo="lista-compra.png" idioma={idioma} />
        </div>
      )}
    </>
  );
}

// Un grupo de la lista: su dibujo (un emoji o un icono), su nombre y sus filas.
export function GrupoLista({ dibujo, nombre, color = "var(--green-dark)", children }) {
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4, fontSize: 13 }}>
        {dibujo}
        <span style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, fontWeight: 700, color, textTransform: "uppercase", letterSpacing: 0.5 }}>{nombre}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>{children}</div>
    </div>
  );
}

// Una fila: el nombre, lo que haya debajo y a la derecha y, si se puede tachar (`onCambiar`), su casilla.
export function FilaLista({ nombre, debajo, derecha, tachada = false, onCambiar }) {
  const Caja = onCambiar ? "label" : "div";
  return (
    <Caja
      style={{
        display: "flex", alignItems: "center", gap: 9, padding: "6px 8px", borderRadius: 7, fontFamily: FUENTE_TEXTO,
        background: tachada ? "var(--paper)" : "transparent", cursor: onCambiar ? "pointer" : "default",
      }}
    >
      {onCambiar && <input type="checkbox" checked={tachada} onChange={onCambiar} />}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 13, color: tachada ? "var(--ink-soft)" : "var(--ink)", textDecoration: tachada ? "line-through" : "none" }}>{nombre}</span>
        {debajo && <span style={{ display: "block", fontSize: 10.5, color: "var(--ink-soft)", marginTop: 1 }}>{debajo}</span>}
      </span>
      {derecha && <span style={{ fontSize: 12, fontWeight: 700, color: tachada ? "var(--green-dark)" : "var(--ink)", whiteSpace: "nowrap" }}>{derecha}</span>}
    </Caja>
  );
}
