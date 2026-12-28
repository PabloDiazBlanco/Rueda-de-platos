// ---------- ui/informes/mes.jsx ----------
// Lo que comparten los dos informes de un mes, el de nutrición (nutricion.jsx) y el de entreno (entreno.jsx): el mes con sus flechas, el apartado,
// la fila «etiqueta · valor» y la hoja con la gráfica entera.
//
// Criterio de gráficas (26-oct-2026; local/ideas/esteticas/09-graficas.html): verde = lo tuyo, mostaza = la
// referencia, la grasa en oliva (ya no en mostaza); el botón verde «Gráfica» abre en una hoja la gráfica
// entera, donde tocar escribe el valor en una línea fija; y el reparto por músculo es el mapa corporal.
import React, { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { sumarMeses } from "entreno-calculo";
import { t } from "i18n";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";
import { nombreMes, HojaInferior } from "../entreno/comun.jsx";
import { BotonGrafica, Linea, Lectura } from "../cuerpo/graficas.jsx";

const flecha = { width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", background: "none", border: "none", cursor: "pointer", color: "var(--green-dark)" };

// `actual`: el mes de hoy. Más allá no se puede ir: todavía no hay nada.
export function SelectorMes({ mes, setMes, actual, idioma }) {
  const enElActual = mes >= actual;
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", maxWidth: 480, marginBottom: 14 }}>
      <button onClick={() => setMes(sumarMeses(mes, -1))} aria-label={t(idioma, "entreno.historial.mesAnterior")} style={flecha}><ChevronLeft size={20} /></button>
      <h2 style={{ margin: 0, fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 19, color: "var(--green-dark)" }}>{nombreMes(mes, idioma)}</h2>
      <button onClick={() => setMes(sumarMeses(mes, 1))} disabled={enElActual} aria-label={t(idioma, "entreno.historial.mesSiguiente")} style={{ ...flecha, opacity: enElActual ? 0.3 : 1, cursor: enElActual ? "default" : "pointer" }}><ChevronRight size={20} /></button>
    </div>
  );
}

// `titulo`: el primero no lo lleva, porque diría lo mismo que la cabecera. `onGrafica`: si se pasa, el botón verde «Gráfica» junto al título (criterio de gráficas).
export function Apartado({ titulo, children, onGrafica, idioma }) {
  return (
    <section style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, padding: "16px 18px", marginBottom: 14, maxWidth: 480 }}>
      {(titulo || onGrafica) && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 8, margin: "0 0 10px" }}>
          {titulo && <h3 style={{ flex: 1, margin: 0, fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 18, color: "var(--green-dark)" }}>{titulo}</h3>}
          {onGrafica && <BotonGrafica onClick={onGrafica} idioma={idioma} />}
        </div>
      )}
      {children}
    </section>
  );
}

export function Fila({ etiqueta, valor }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, padding: "8px 0", borderTop: "1px solid var(--line)" }}>
      <span style={{ fontFamily: FUENTE_TEXTO, fontSize: 13, color: "var(--ink-soft)" }}>{etiqueta}</span>
      <span style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: 700, color: "var(--ink)", textAlign: "right" }}>{valor}</span>
    </div>
  );
}

// Un recuadro verde suave con una frase que resume o compara.
export function Resumido({ children, arriba = 10 }) {
  return (
    <div style={{ marginTop: arriba, background: "var(--green-soft)", borderRadius: 8, padding: "10px 12px", fontFamily: FUENTE_TEXTO, fontSize: 13, color: "var(--ink)", lineHeight: 1.5 }}>
      {children}
    </div>
  );
}

// Lo que se dice cuando no hay cifras que enseñar, o por qué.
export function Nota({ children, tam = 13, color = "var(--ink-soft)", ...resto }) {
  return <div {...resto} style={{ fontFamily: FUENTE_TEXTO, fontSize: tam, color, lineHeight: 1.5 }}>{children}</div>;
}

// La gráfica entera de un apartado, en una hoja inferior, con la lectura al tocar.
export function HojaGrafica({ titulo, datos, unidad, dec, barras, idioma, onCerrar, minimo = null, maximo = null }) {
  const [lectura, setLectura] = useState(null);
  return (
    <HojaInferior titulo={titulo} onCerrar={onCerrar} idioma={idioma}>
      <Linea datos={datos} unidad={unidad} dec={dec} barras={barras} onLeer={setLectura} idioma={idioma} alto={150} minimo={minimo} maximo={maximo} />
      <Lectura texto={lectura} idioma={idioma} />
    </HojaInferior>
  );
}
