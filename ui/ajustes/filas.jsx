// ---------- ui/ajustes/filas.jsx ----------
// Las piezas con las que se hacen todos los apartados de Ajustes, como en los ajustes de un móvil: grupos de filas. Cada fila lleva una sola cosa:
// entra en otro sitio, se enciende o se apaga, se elige entre varias opciones o hace algo al tocarla. Todas se pueden tocar en 44 px de alto.
//
// `ajuste`: la clave con la que el buscador encuentra esa fila (`AJUSTES`, ui/ajustes/indice.js). La fila que se ha buscado se trae a la vista,
// con el foco puesto, y se resalta un momento.
import React, { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, ChevronRight, ChevronUp } from "lucide-react";
import { useRecordado } from "../comun/recordado.js";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";

const DURA_EL_RESALTADO = 2200;

// ---------- El apartado y la fila que se ha buscado ----------
const AjusteBuscado = createContext(null);

// Lo que envuelve a la portada y a cada apartado. `params.ajuste`: el que se ha tocado en el buscador. Solo se trae a la vista una vez: al volver
// atrás desde otra pantalla, esta queda por donde iba.
export function Apartado({ params, children }) {
  const [llevado, setLlevado] = useRecordado("ajusteLlevado", false);
  const [buscado] = useState(() => (!llevado && params && params.ajuste) || null);
  useEffect(() => { setLlevado(true); }, [setLlevado]);
  return (
    <AjusteBuscado.Provider value={buscado}>
      {/* Lo que no se puede escribir en línea: la raya entre filas, el foco por dentro (por fuera lo cortaría el borde del grupo) y los cambios de
          color y de sitio, que con «reducir movimiento» van de golpe. */}
      <style>{`
        .fila-ajuste ~ .fila-ajuste { border-top: 1px solid var(--line); }
        .fila-ajuste :focus-visible, .fila-ajuste:focus-visible { outline-offset: -3px; }
        .fila-ajuste.buscada { background: var(--mustard-soft); }
        @media (prefers-reduced-motion: no-preference) {
          .fila-ajuste { transition: background-color 500ms; }
          .interruptor, .interruptor > span { transition: background-color 180ms, transform 180ms; }
        }
      `}</style>
      <div style={{ maxWidth: 480, fontFamily: FUENTE_TEXTO, fontSize: 14.5, lineHeight: 1.35, color: "var(--ink)" }}>{children}</div>
    </AjusteBuscado.Provider>
  );
}

// Dónde se pone el foco: en lo que se toca de esa fila y, si hay varias opciones, en la elegida. En un campo de escribir no, porque en un móvil
// saldría el teclado encima: ahí, en la fila.
const quienRecibeElFoco = (fila) =>
  fila.querySelector('[aria-pressed="true"], [aria-checked="true"]') || fila.querySelector("button, a, select") || fila;

// Una fila cualquiera. Las de abajo la usan; suelta, para las que llevan algo propio.
export function Fila({ ajuste, children, style }) {
  const caja = useRef(null);
  const esLaBuscada = useContext(AjusteBuscado) === ajuste && !!ajuste;
  const [resaltada, setResaltada] = useState(esLaBuscada);
  useEffect(() => {
    if (!esLaBuscada) return undefined;
    // Después de que la pantalla nueva se coloque arriba del todo y su título coja el foco (useNavegacion y Header).
    const llevar = setTimeout(() => {
      caja.current.scrollIntoView({ block: "center" });
      quienRecibeElFoco(caja.current).focus({ preventScroll: true });
    });
    const apagar = setTimeout(() => setResaltada(false), DURA_EL_RESALTADO);
    return () => {
      clearTimeout(llevar);
      clearTimeout(apagar);
    };
  }, [esLaBuscada]);
  return (
    <div ref={caja} data-ajuste={ajuste} tabIndex={esLaBuscada ? -1 : undefined} className={resaltada ? "fila-ajuste buscada" : "fila-ajuste"} style={style}>
      {children}
    </div>
  );
}

// ---------- El grupo ----------
export function Grupo({ titulo, pie, children }) {
  return (
    <section style={{ marginBottom: 18 }}>
      {titulo && <h2 style={{ margin: "2px 0 7px 3px", fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 17, color: "var(--green-dark)" }}>{titulo}</h2>}
      <div style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 16, overflow: "hidden" }}>{children}</div>
      {pie && <p style={{ margin: "7px 4px 0", fontSize: 12.5, lineHeight: 1.45, color: "var(--ink-soft)" }}>{pie}</p>}
    </section>
  );
}

// ---------- Las filas ----------
const estiloDeFila = {
  display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 50, padding: "8px 14px", border: "none", background: "none",
  font: "inherit", color: "inherit", textAlign: "left", textDecoration: "none",
};
const estiloDeAyuda = { display: "block", marginTop: 2, fontSize: 12.5, lineHeight: 1.4, color: "var(--ink-soft)" };
// Lo que va debajo de una fila sin formar parte de ella: cómo va, o qué ha fallado.
const margenDebajo = { padding: "0 14px 12px" };

// El nombre y, debajo, lo que haga falta saber. En un botón, un lector de pantalla lee el nombre y deja la ayuda para después (`idTitulo`, `idAyuda`).
const Textos = ({ titulo, ayuda, idTitulo, idAyuda, color }) => (
  <span style={{ flex: "1 1 0", minWidth: 0 }}>
    <span id={idTitulo} style={{ color, fontWeight: color ? 700 : undefined }}>{titulo}</span>
    {ayuda && <span id={idAyuda} style={estiloDeAyuda}>{ayuda}</span>}
  </span>
);
const Flecha = () => <ChevronRight size={18} color="var(--ink-soft)" aria-hidden="true" style={{ flexShrink: 0 }} />;

// Un texto suelto, sin nada que tocar. `estado`: cambia solo (un lector de pantalla lo dice); `error`: algo ha fallado.
export function Nota({ children, estado, error }) {
  return <p role={error ? "alert" : estado ? "status" : undefined} style={{ margin: 0, fontSize: 12.5, lineHeight: 1.45, color: error ? "var(--rust)" : estado ? "var(--green-dark)" : "var(--ink-soft)" }}>{children}</p>;
}
export const FilaTexto = ({ children }) => <Fila style={{ padding: "11px 14px", fontSize: 13, lineHeight: 1.5 }}>{children}</Fila>;

// Lleva a otra pantalla o, con `href`, a una página aparte. `icono`: un adorno delante; `valor`: lo que hay puesto ahora.
export function FilaEntra({ ajuste, icono, titulo, ayuda, valor, href, onClick }) {
  const Caja = href ? "a" : "button";
  return (
    <Fila ajuste={ajuste}>
      <Caja {...(href ? { href, target: "_blank", rel: "noopener" } : { type: "button", onClick })} style={estiloDeFila}>
        {icono}
        <Textos titulo={titulo} ayuda={ayuda} />
        {valor && <span style={{ fontSize: 14, color: "var(--ink-soft)" }}>{valor}</span>}
        <Flecha />
      </Caja>
    </Fila>
  );
}

// Hace algo al tocarla. `color`: verde lo que no borra nada, óxido lo que sí. `children`: lo que sale debajo; si es la propia fila la que lo enseña y
// lo esconde, `desplegada` dice cómo está.
export function FilaAccion({ ajuste, titulo, ayuda, color = "var(--green-dark)", ocupada, desplegada, onClick, children }) {
  const id = useId();
  const Punta = desplegada ? ChevronUp : ChevronDown;
  return (
    <Fila ajuste={ajuste}>
      <button
        type="button" aria-labelledby={id} aria-describedby={ayuda ? id + "ayuda" : undefined} aria-expanded={desplegada}
        aria-disabled={ocupada || undefined} onClick={ocupada ? undefined : onClick}
        style={{ ...estiloDeFila, opacity: ocupada ? 0.6 : 1 }}
      >
        <Textos titulo={titulo} ayuda={ayuda} idTitulo={id} idAyuda={id + "ayuda"} color={color} />
        {desplegada !== undefined && <Punta size={18} aria-hidden="true" />}
      </button>
      {children && <div style={margenDebajo}>{children}</div>}
    </Fila>
  );
}

// El interruptor de la app, y el único. Encendido se nota en tres cosas, y solo una es el color: la bola está a la derecha y lleva la marca.
const Interruptor = ({ activo }) => (
  <span
    className="interruptor"
    style={{
      flexShrink: 0, width: 46, height: 26, padding: 2, borderRadius: 9, border: `1px solid ${activo ? "var(--green-dark)" : "var(--ink-soft)"}`,
      background: activo ? "var(--green)" : "var(--line)",
    }}
  >
    <span
      style={{
        display: "grid", placeItems: "center", width: 20, height: 20, borderRadius: 6, background: "var(--card)", color: "var(--green-dark)",
        border: activo ? "none" : "1px solid var(--ink-soft)", transform: activo ? "translateX(20px)" : undefined,
      }}
    >
      {activo && <Check size={14} strokeWidth={3} aria-hidden="true" />}
    </span>
  </span>
);

// Se enciende y se apaga tocando en cualquier sitio de la fila.
export function FilaInterruptor({ ajuste, titulo, ayuda, activo, ocupada, onCambio, children }) {
  const id = useId();
  return (
    <Fila ajuste={ajuste}>
      <button
        type="button" role="switch" aria-checked={!!activo} aria-labelledby={id} aria-describedby={ayuda ? id + "ayuda" : undefined}
        aria-disabled={ocupada || undefined} onClick={ocupada ? undefined : () => onCambio(!activo)}
        style={{ ...estiloDeFila, opacity: ocupada ? 0.6 : 1 }}
      >
        <Textos titulo={titulo} ayuda={ayuda} idTitulo={id} idAyuda={id + "ayuda"} />
        <Interruptor activo={!!activo} />
      </button>
      {children && <div style={margenDebajo}>{children}</div>}
    </Fila>
  );
}

// Unas pocas opciones, todas a la vista: `opciones` son `[valor, texto]`. Si no caben al lado del nombre, bajan.
export function FilaOpciones({ ajuste, titulo, opciones, valor, onCambio }) {
  const id = useId();
  return (
    <Fila ajuste={ajuste} style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "6px 12px", padding: "7px 14px" }}>
      <span id={id} style={{ flex: "1 1 auto" }}>{titulo}</span>
      <div role="group" aria-labelledby={id} style={{ display: "flex", border: "1px solid var(--line)", borderRadius: 10, overflow: "hidden" }}>
        {opciones.map(([v, texto]) => {
          const elegida = v === valor;
          return (
            <button
              key={v} type="button" aria-pressed={elegida} onClick={() => onCambio(v)}
              style={{
                minWidth: 52, minHeight: 44, padding: "0 14px", border: "none", fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: 700,
                background: elegida ? "var(--green)" : "none", color: elegida ? "#fff" : "var(--ink-soft)",
              }}
            >
              {texto}
            </button>
          );
        })}
      </div>
    </Fila>
  );
}

// Muchas opciones: la lista del propio móvil.
export function FilaLista({ ajuste, titulo, opciones, valor, onCambio }) {
  const id = useId();
  return (
    <Fila ajuste={ajuste} style={{ display: "flex", alignItems: "center", gap: 12, padding: "4px 14px" }}>
      <label htmlFor={id} style={{ flex: "1 1 auto" }}>{titulo}</label>
      <select id={id} value={valor} onChange={(e) => onCambio(e.target.value)} style={{ minHeight: 44, padding: "0 6px", border: "none", borderRadius: 8, background: "none", color: "var(--ink-soft)" }}>
        {opciones.map(([v, texto]) => <option key={v} value={v}>{texto}</option>)}
      </select>
    </Fila>
  );
}

// Una de una lista a la vista (los idiomas): la elegida lleva la marca. `icono`: delante; `lengua`: en qué idioma está escrita.
export function FilaElegible({ ajuste, icono, titulo, lengua, elegida, onClick }) {
  return (
    <Fila ajuste={ajuste}>
      <button type="button" aria-pressed={elegida} lang={lengua} onClick={onClick} style={estiloDeFila}>
        {icono}
        <span style={{ flex: 1, fontWeight: elegida ? 700 : undefined }}>{titulo}</span>
        {elegida && <Check size={19} strokeWidth={2.6} color="var(--green)" aria-hidden="true" />}
      </button>
    </Fila>
  );
}
