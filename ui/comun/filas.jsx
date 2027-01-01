// ---------- ui/comun/filas.jsx ----------
// Las filas agrupadas de toda la app, como en los ajustes de un móvil: grupos de filas, y cada fila lleva una sola cosa: entra en otro sitio, se
// enciende o se apaga, se elige entre varias opciones, hace algo al tocarla o enseña un dato. Todas se pueden tocar en 44 px de alto. Nacieron en
// Ajustes, que las sigue exportando (ui/ajustes/filas.jsx) y les añade lo de su buscador. Cómo se usan, en documentacion/navegacion.md («Las piezas
// comunes»).
import React, { createContext, useContext, useId } from "react";
import { Check, ChevronDown, ChevronRight, ChevronUp } from "lucide-react";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";

// ---------- La caja de una fila ----------
const CajaSencilla = ({ children, style }) => <div className="fila-ajuste" style={style}>{children}</div>;

// Quien necesite otra caja para todas las filas de dentro la pone aquí: Ajustes, la que sabe traer a la vista la fila que se ha buscado. Así estas
// piezas no saben nada de su buscador. Recibe `ajuste`, `style` y `children`.
export const CajaDeFila = createContext(CajaSencilla);

// Una fila cualquiera. Las de abajo la usan; suelta, para las que llevan algo propio. `ajuste`: la clave de la fila en el buscador de Ajustes; fuera
// de él no hace nada.
export function Fila(props) {
  const Caja = useContext(CajaDeFila);
  return <Caja {...props} />;
}

// ---------- El grupo ----------
// Lo que no se puede escribir en línea: la raya entre filas, el foco por dentro (por fuera lo cortaría el borde del grupo) y el cambio del interruptor,
// que con «reducir movimiento» va de golpe.
const ESTILOS = `
  .fila-ajuste ~ .fila-ajuste { border-top: 1px solid var(--line); }
  .fila-ajuste :focus-visible, .fila-ajuste:focus-visible { outline-offset: -3px; }
  @media (prefers-reduced-motion: no-preference) {
    .interruptor, .interruptor > span { transition: background-color 180ms, transform 180ms; }
  }
`;
const LETRA = { fontFamily: FUENTE_TEXTO, fontSize: 14.5, lineHeight: 1.35, color: "var(--ink)" };
const TITULO = { margin: "2px 0 7px 3px", fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 17, color: "var(--green-dark)" };
const ROTULO = { margin: "2px 0 8px 5px", fontFamily: FUENTE_TEXTO, fontWeight: 700, fontSize: 13.5, color: "var(--ink-soft)" };

// Dentro de un grupo sin caja, las filas no se meten hacia dentro: van de lado a lado de la hoja.
const SinCaja = createContext(false);

// - `titulo`, con la letra de los títulos, o `rotulo`, más callado, para una pantalla con varios grupos seguidos («Sobre ti», «Lo que comes»).
// - `pie`: una explicación debajo.
// - `sinCaja`: las filas sin tarjeta alrededor, para dentro de una hoja, que ya es una.
export function Grupo({ titulo, rotulo, pie, sinCaja, children }) {
  return (
    <section style={{ ...LETRA, marginBottom: 18 }}>
      <style>{ESTILOS}</style>
      {(titulo || rotulo) && <h2 style={titulo ? TITULO : ROTULO}>{titulo || rotulo}</h2>}
      <div style={sinCaja ? undefined : { background: "var(--card)", border: "1px solid var(--line)", borderRadius: 16, overflow: "hidden" }}>
        <SinCaja.Provider value={!!sinCaja}>{children}</SinCaja.Provider>
      </div>
      {pie && <p style={{ margin: "7px 4px 0", fontSize: 12.5, lineHeight: 1.45, color: "var(--ink-soft)" }}>{pie}</p>}
    </section>
  );
}
// El círculo de la izquierda de una fila, con un icono o un dibujo. `fondo` y `color`, siempre variables del tema. `cuadrado`: con las esquinas
// redondas, para un dibujo que en un círculo se cortaría. Solo adorna: lo que dice la fila está en su título.
export function Circulo({ children, fondo = "var(--green-soft)", color = "var(--green-dark)", lado = 44, cuadrado }) {
  return (
    <span aria-hidden="true" style={{ display: "grid", placeItems: "center", flexShrink: 0, width: lado, height: lado, borderRadius: cuadrado ? "27%" : "50%", overflow: "hidden", background: fondo, color }}>
      {children}
    </span>
  );
}

// ---------- Las filas ----------
const estiloDeFila = {
  display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 50, padding: "8px 14px", border: "none", background: "none",
  font: "inherit", color: "inherit", textAlign: "left", textDecoration: "none",
};
const estiloDeAyuda = { display: "block", marginTop: 2, fontSize: 12.5, lineHeight: 1.4, color: "var(--ink-soft)" };
// Con un dibujo delante hace falta más aire; y sin caja, nada a los lados.
const useLados = () => (useContext(SinCaja) ? 0 : 14);
function useEstiloDeFila(conAire) {
  return { ...estiloDeFila, padding: `${conAire ? 12 : 8}px ${useLados()}px` };
}
// Lo que va debajo de una fila sin formar parte de ella: cómo va, o qué ha fallado.
const Debajo = ({ children }) => <div style={{ padding: `0 ${useLados()}px 12px` }}>{children}</div>;

// El nombre y, debajo, lo que haga falta saber. En un botón, un lector de pantalla lee el nombre y deja la ayuda para después (`idTitulo`, `idAyuda`).
// `destacada`: el nombre en negrita, para las filas con dibujo.
const Textos = ({ titulo, ayuda, idTitulo, idAyuda, color, destacada, children }) => (
  <span style={{ flex: "1 1 0", minWidth: 0 }}>
    <span id={idTitulo} style={{ color, fontWeight: color || destacada ? 700 : undefined }}>{titulo}</span>
    {ayuda && <span id={idAyuda} style={estiloDeAyuda}>{ayuda}</span>}
    {children}
  </span>
);
const Flecha = () => <ChevronRight size={18} color="var(--ink-soft)" aria-hidden="true" style={{ flexShrink: 0 }} />;

// Un texto suelto, sin nada que tocar. `estado`: cambia solo (un lector de pantalla lo dice); `error`: algo ha fallado.
export function Nota({ children, estado, error }) {
  return <p role={error ? "alert" : estado ? "status" : undefined} style={{ margin: 0, fontSize: 12.5, lineHeight: 1.45, color: error ? "var(--rust)" : estado ? "var(--green-dark)" : "var(--ink-soft)" }}>{children}</p>;
}
export const FilaTexto = ({ children }) => <Fila style={{ padding: `11px ${useLados()}px`, fontSize: 13, lineHeight: 1.5 }}>{children}</Fila>;

// Lleva a otra pantalla o, con `href`, a una página aparte. `icono`: un adorno delante (un `Circulo`); `valor`: lo que hay puesto ahora. `children`: algo
// más debajo de la ayuda (los días que se entrena, una barra); va dentro de un botón, así que solo `span` y dibujos, nada que se toque.
export function FilaEntra({ ajuste, icono, titulo, ayuda, valor, destacada, href, onClick, children }) {
  const Caja = href ? "a" : "button";
  const estilo = useEstiloDeFila(destacada);
  return (
    <Fila ajuste={ajuste}>
      <Caja {...(href ? { href, target: "_blank", rel: "noopener" } : { type: "button", onClick })} style={estilo}>
        {icono}
        <Textos titulo={titulo} ayuda={ayuda} destacada={destacada}>{children}</Textos>
        {valor && <span style={{ fontSize: 14, color: "var(--ink-soft)" }}>{valor}</span>}
        <Flecha />
      </Caja>
    </Fila>
  );
}

// Enseña un dato y no se toca: el nombre, lo de debajo y, a la derecha, `valor` en negrita (con su `unidad`, más suave) o lo que se le ponga dentro
// (un `MasMenos`, un botón). Con la letra muy grande, lo de la derecha baja de línea en vez de aplastar el nombre.
export function FilaDato({ ajuste, icono, titulo, ayuda, valor, unidad, destacada, children }) {
  const lados = useLados();
  return (
    <Fila ajuste={ajuste} style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px 12px", minHeight: 50, padding: `${icono ? 12 : 8}px ${lados}px` }}>
      <span style={{ display: "flex", alignItems: "center", gap: 12, flex: "1 1 8em", minWidth: 0 }}>
        {icono}
        <Textos titulo={titulo} ayuda={ayuda} destacada={destacada} />
      </span>
      {valor !== undefined && <span style={{ fontWeight: 700 }}>{valor}{unidad && <span style={{ color: "var(--ink-soft)" }}> {unidad}</span>}</span>}
      {children}
    </Fila>
  );
}

// Hace algo al tocarla. `color`: verde lo que no borra nada, óxido lo que sí. `children`: lo que sale debajo; si es la propia fila la que lo enseña y
// lo esconde, `desplegada` dice cómo está.
export function FilaAccion({ ajuste, icono, titulo, ayuda, color = "var(--green-dark)", ocupada, desplegada, onClick, children }) {
  const id = useId();
  const Punta = desplegada ? ChevronUp : ChevronDown;
  const estilo = useEstiloDeFila(!!icono);
  return (
    <Fila ajuste={ajuste}>
      <button
        type="button" aria-labelledby={id} aria-describedby={ayuda ? id + "ayuda" : undefined} aria-expanded={desplegada}
        aria-disabled={ocupada || undefined} onClick={ocupada ? undefined : onClick}
        style={{ ...estilo, opacity: ocupada ? 0.6 : 1 }}
      >
        {icono}
        <Textos titulo={titulo} ayuda={ayuda} idTitulo={id} idAyuda={id + "ayuda"} color={color} />
        {desplegada !== undefined && <Punta size={18} aria-hidden="true" />}
      </button>
      {children && <Debajo>{children}</Debajo>}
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
export function FilaInterruptor({ ajuste, icono, titulo, ayuda, activo, ocupada, destacada, onCambio, children }) {
  const id = useId();
  const estilo = useEstiloDeFila(!!icono);
  return (
    <Fila ajuste={ajuste}>
      <button
        type="button" role="switch" aria-checked={!!activo} aria-labelledby={id} aria-describedby={ayuda ? id + "ayuda" : undefined}
        aria-disabled={ocupada || undefined} onClick={ocupada ? undefined : () => onCambio(!activo)}
        style={{ ...estilo, opacity: ocupada ? 0.6 : 1 }}
      >
        {icono}
        <Textos titulo={titulo} ayuda={ayuda} idTitulo={id} idAyuda={id + "ayuda"} destacada={destacada} />
        <Interruptor activo={!!activo} />
      </button>
      {children && <Debajo>{children}</Debajo>}
    </Fila>
  );
}

// Unas pocas opciones, todas a la vista: `opciones` son `[valor, texto]`. Si no caben al lado del nombre, bajan.
export function FilaOpciones({ ajuste, titulo, opciones, valor, onCambio }) {
  const id = useId();
  const lados = useLados();
  return (
    <Fila ajuste={ajuste} style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "6px 12px", padding: `7px ${lados}px` }}>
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
  const lados = useLados();
  return (
    <Fila ajuste={ajuste} style={{ display: "flex", alignItems: "center", gap: 12, padding: `4px ${lados}px` }}>
      <label htmlFor={id} style={{ flex: "1 1 auto" }}>{titulo}</label>
      <select id={id} value={valor} onChange={(e) => onCambio(e.target.value)} style={{ minHeight: 44, padding: "0 6px", border: "none", borderRadius: 8, background: "none", color: "var(--ink-soft)" }}>
        {opciones.map(([v, texto]) => <option key={v} value={v}>{texto}</option>)}
      </select>
    </Fila>
  );
}

// Una de una lista a la vista (los idiomas): la elegida lleva la marca. `icono`: delante; `lengua`: en qué idioma está escrita.
export function FilaElegible({ ajuste, icono, titulo, lengua, elegida, onClick }) {
  const estilo = useEstiloDeFila(false);
  return (
    <Fila ajuste={ajuste}>
      <button type="button" aria-pressed={elegida} lang={lengua} onClick={onClick} style={estilo}>
        {icono}
        <span style={{ flex: 1, fontWeight: elegida ? 700 : undefined }}>{titulo}</span>
        {elegida && <Check size={19} strokeWidth={2.6} color="var(--green)" aria-hidden="true" />}
      </button>
    </Fila>
  );
}
