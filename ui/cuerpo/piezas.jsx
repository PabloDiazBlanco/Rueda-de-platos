// ---------- ui/cuerpo/piezas.jsx ----------
// Las piezas que comparten Sueño, Pasos y Peso: el dibujo de arriba, de lado a lado y por detrás de las esquinas de la cabecera; la tarjeta con su título y su
// frase; las barras de la semana, y «Júntalo con otra cosa», que lleva al constructor.
import React from "react";
import { ChevronRight, Minus, Plus } from "lucide-react";
import { t } from "i18n";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";
import { DIAS_CORTOS } from "../entreno/comun.jsx";

// ---------- El dibujo de arriba ----------
// Sube por detrás de las esquinas redondas de la cabecera (26 px) saltándose el aire de arriba de <main> (20 px), pero solo si es lo primero de la pantalla:
// con un aviso o una explicación encima, los taparía. El aviso de la política siempre tiene su sitio en <main>, y está vacío casi siempre: de ahí `:empty`.
const ESTILOS = `
  .cuerpo-escena { position: relative; overflow: hidden; margin: 0 calc(-1 * var(--margen)) 16px; }
  main > div:empty + .con-escena > .cuerpo-escena { margin-top: -46px; }
  @media (min-width: 560px) { .cuerpo-escena { margin-left: 0; margin-right: 0; border-radius: 20px; } main > div:empty + .con-escena > .cuerpo-escena { border-radius: 0 0 20px 20px; } }
`;
// La pantalla entera: una columna del ancho de un móvil, centrada en un ordenador.
export const Columna = ({ children }) => <div className="con-escena" style={{ maxWidth: 480, margin: "0 auto" }}><style>{ESTILOS}</style>{children}</div>;
export const Escena = ({ alto, fondo, children }) => <div className="cuerpo-escena" style={{ height: alto, background: fondo }}>{children}</div>;
// Un dibujo pensado para 390 px de ancho, centrado: en un móvil más estrecho se pierden los bordes, que no llevan nada, y no se encoge lo que se toca.
export const centrado = (ancho = 390) => ({ position: "absolute", left: `calc(50% - ${ancho / 2}px)`, width: ancho });

// ---------- Las tarjetas ----------
// Una frase traducida con un dato en negrita: se pide con `HUECO` en el sitio del dato, t(idioma, "clave", { dato: HUECO }).
export const HUECO = "\u0001";
export function ConDato({ texto, dato }) {
  const [antes, despues = ""] = texto.split(HUECO);
  return <>{antes}<b style={{ color: "var(--ink)" }}>{dato}</b>{despues}</>;
}

// La forma de una frase según cuántas son: «Ninguna noche…», «1 noche…», «5 noches…». Es el final de su clave.
export const cuantas = (n) => (n === 0 ? "ninguna" : n === 1 ? "una" : "varias");

export function Tarjeta({ titulo, frase, children }) {
  return (
    <section style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 18, padding: 15, marginBottom: 12, fontFamily: FUENTE_TEXTO }}>
      {titulo && <h2 style={{ margin: 0, fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 20, lineHeight: 1.2, color: "var(--green-dark)" }}>{titulo}</h2>}
      {frase && <p style={{ margin: "4px 0 15px", fontSize: 13, lineHeight: 1.4, color: "var(--ink-soft)" }}>{frase}</p>}
      {children}
    </section>
  );
}

// ---------- La semana en barras ----------
const LETRA_DIA = { fontFamily: FUENTE_TEXTO, fontSize: 12, lineHeight: 1.35, color: "var(--ink-soft)" };
const Raya = ({ color, style }) => <span aria-hidden="true" style={{ borderTop: `2.5px dashed ${color}`, ...style }} />;

// Cada día entero es un botón, con su barra, su inicial y su número: una barra baja sola no se podría acertar con el dedo.
// - `dias`: `[{ fecha, nombre, alto, encima, debajo }]`. `nombre`, lo que lee un lector de pantalla; `alto`, el de la barra, o `null` sin dato; `encima`, algo
//   justo sobre la barra (la cara); `debajo`, el número.
// - `raya`: `{ alto, color, texto, encima }`, la referencia, por detrás de las barras o por `encima`; `medida`: en qué van los números, si hace falta decirlo.
export function Semana({ dias, hoy, onDia, etiqueta, alto, color, colorHoy = color, raya, medida, idioma }) {
  const iniciales = DIAS_CORTOS[idioma] || DIAS_CORTOS.es;
  return (
    <>
      <div style={{ position: "relative" }}>
        {raya && <Raya color={raya.color} style={{ position: "absolute", left: 0, right: 0, top: alto - raya.alto, zIndex: raya.encima ? 1 : undefined, pointerEvents: "none" }} />}
        <div role="group" aria-label={etiqueta} style={{ position: "relative", display: "flex", justifyContent: "space-between" }}>
          {dias.map((d) => (
            <button key={d.fecha} type="button" onClick={() => onDia(d.fecha)} aria-label={d.nombre}
              style={{ flex: "1 1 0", minWidth: 0, padding: 0, border: "none", borderRadius: 10, background: "none", ...LETRA_DIA }}>
              <span style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: alto }}>
                {d.encima}
                <span style={{ width: 30, maxWidth: "80%", height: d.alto ?? 4, marginTop: 5, borderRadius: d.alto === null ? 2 : "10px 10px 4px 4px", background: d.alto === null ? "var(--line)" : color, opacity: d.fecha === hoy || d.alto === null ? 1 : 0.78 }} />
              </span>
              <span style={{ display: "block", marginTop: 7, color: d.fecha === hoy ? colorHoy : undefined, fontWeight: d.fecha === hoy ? 700 : 400 }}>{iniciales[(new Date(d.fecha + "T12:00:00").getDay() + 6) % 7]}</span>
              <b style={{ display: "block", marginTop: 2, color: "var(--ink)" }}>{d.debajo}</b>
            </button>
          ))}
        </div>
      </div>
      {(raya || medida) && (
        <div style={{ ...LETRA_DIA, display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "4px 12px", marginTop: 12 }}>
          {raya && <span style={{ display: "flex", alignItems: "center", gap: 7 }}><Raya color={raya.color} style={{ width: 20 }} />{raya.texto}</span>}
          {medida && <span>{medida}</span>}
        </div>
      )}
    </>
  );
}

// ---------- «Júntalo con otra cosa» ----------
export function Juntar({ texto, dibujo, fondo, color, onClick, idioma }) {
  return (
    <button type="button" onClick={onClick}
      style={{ display: "flex", alignItems: "center", gap: 13, width: "100%", padding: "13px 15px", border: "none", borderRadius: 18, background: fondo, fontFamily: FUENTE_TEXTO, color: "var(--ink)", textAlign: "left" }}>
      <span aria-hidden="true" style={{ display: "grid", placeItems: "center", flexShrink: 0, width: 46, height: 46, borderRadius: "50%", background: color }}>{dibujo}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <b style={{ display: "block", fontSize: 15 }}>{t(idioma, "cuerpo.juntar")}</b>
        <span style={{ display: "block", marginTop: 3, fontSize: 12.5, lineHeight: 1.4, color: "var(--ink-soft)" }}>{texto}</span>
      </span>
      <ChevronRight size={18} color="var(--ink-soft)" aria-hidden="true" />
    </button>
  );
}

// ---------- Los botones redondos ----------
// Más grandes que los de `MasMenos` (ui/comun/mas-menos.jsx): aquí son lo principal de la pantalla. En el límite se apagan sin `disabled`, que le quitaría
// el foco a quien va con teclado.
export function BotonRedondo({ mas, nombre, tope, onClick, fondo = "var(--green-soft)", color = "var(--green-dark)" }) {
  const Icono = mas ? Plus : Minus;
  return (
    <button type="button" aria-label={nombre} aria-disabled={tope || undefined} onClick={tope ? undefined : onClick}
      style={{ display: "grid", placeItems: "center", flexShrink: 0, width: 52, height: 52, padding: 0, border: "none", borderRadius: "50%", background: fondo, color, opacity: tope ? 0.4 : 1 }}>
      <Icono size={22} strokeWidth={3} aria-hidden="true" />
    </button>
  );
}
