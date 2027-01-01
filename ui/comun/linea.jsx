// ---------- ui/comun/linea.jsx ----------
// La línea que se arrastra para elegir un número (cómo de duro fue un entreno, cuántas horas). Por debajo es el `range` del navegador: las flechas
// del teclado, Inicio y Fin, y los lectores de pantalla ya funcionan solos. No enseña el número: al lado va `MasMenos`, o lo que pinte la pantalla.
//
// `valor: null` es «sin contestar»: no hay bola ni nada relleno, y un lector de pantalla lo dice. Así no parece elegido lo que nadie ha tocado.
//
// Cómo se usa, en documentacion/navegacion.md («Las piezas comunes»).
import React, { useRef } from "react";
import { t } from "i18n";
import { FUENTE_TEXTO } from "../estilos.js";
import { alPaso, decimalesDe, elMedio, entre, numeroEditable } from "./numeros.js";

const BOLA = 28;

// Lo que no se puede escribir en línea: las partes del `range`, que cada navegador llama a su manera.
const CARRIL = "height: 8px; border: none; border-radius: 4px; background: var(--relleno);";
const LA_BOLA = `box-sizing: border-box; width: ${BOLA}px; height: ${BOLA}px; border: 8px solid var(--green); border-radius: 50%; background: var(--card); box-shadow: 0 1px 4px rgba(0,0,0,0.25);`;
const ESTILOS = `
  .linea-arrastrable { -webkit-appearance: none; appearance: none; display: block; width: 100%; height: 44px; margin: 0; padding: 0; border: none; background: none; cursor: pointer; touch-action: pan-y; }
  .linea-arrastrable::-webkit-slider-runnable-track { ${CARRIL} }
  .linea-arrastrable::-moz-range-track { ${CARRIL} }
  .linea-arrastrable::-webkit-slider-thumb { -webkit-appearance: none; margin-top: ${(8 - BOLA) / 2}px; ${LA_BOLA} }
  .linea-arrastrable::-moz-range-thumb { ${LA_BOLA} }
  .linea-arrastrable.sin-contestar::-webkit-slider-thumb { opacity: 0; }
  .linea-arrastrable.sin-contestar::-moz-range-thumb { opacity: 0; }
  .linea-arrastrable:focus-visible { outline: 2px solid var(--green-dark); outline-offset: 2px; border-radius: 10px; }
`;

// El verde llega al centro de la bola, que no recorre la línea entera: se queda media bola antes de cada punta.
function relleno(valor, min, max) {
  if (valor === null) return "var(--line)";
  const parte = entre((valor - min) / (max - min), 0, 1);
  const hasta = `calc(${BOLA / 2}px + ${parte} * (100% - ${BOLA}px))`;
  return `linear-gradient(to right, var(--green) ${hasta}, var(--line) ${hasta})`;
}

// El número del sitio que se ha tocado. El clic de un lector de pantalla o de un programa no lo dice (`detail` 0): vale el de la bola escondida.
function dondeSeToca(e, limites) {
  const linea = e.currentTarget;
  if (e.type === "click" && e.detail === 0) return Number(linea.value);
  const { left, width } = linea.getBoundingClientRect();
  const parte = entre((e.clientX - left - BOLA / 2) / (width - BOLA), 0, 1);
  return alPaso(limites.min + parte * (limites.max - limites.min), limites);
}

// - `valor`: el número, o `null` si está sin contestar. `onCambio(numero)`, en cada movimiento.
// - `min`, `max` y `paso`: los dos límites tienen que caer en un paso (de 1 a 10 de 0,25 en 0,25), porque el navegador los cuenta desde `min`.
// - `etiqueta`: qué se elige, para los lectores de pantalla. `decir(numero)`: cómo se lee el número, si no basta con él («7 horas y media»).
// - `extremos`: los dos textos de debajo, `["1 · Muy fácil", "10 · Al límite"]`.
// - `empiezaEn`: desde dónde se mueve con el teclado si está sin contestar; si no se dice, el medio.
export function LineaArrastrable({ valor = null, onCambio, min, max, paso = 1, empiezaEn, etiqueta, decir, extremos, idioma }) {
  const alTocar = useRef(undefined); // lo que había al posar el dedo o pulsar en ella; `undefined`, si no se está tocando
  const sinContestar = valor === null;
  const leido = decir || ((n) => numeroEditable(n, idioma, decimalesDe(paso)));
  // Tocar donde espera la bola escondida no la mueve (y en algún navegador, puede que tampoco tocar en otro sitio), así que no hay aviso de ningún
  // cambio; pero sí es una respuesta: la del sitio tocado, que la bola no se ve. Cuenta solo si se ha pulsado aquí, no al soltar encima lo de otro sitio.
  function alSoltar(e) {
    if (sinContestar && alTocar.current !== undefined && e.button === 0) onCambio(dondeSeToca(e, { min, max, paso }));
    alTocar.current = undefined;
  }
  // El dedo que baja la página pasando por encima la mueve al posarse. Cuando el navegador ve que era para bajar, quita el toque: vuelve lo de antes.
  function alQuitarse() {
    if (alTocar.current !== undefined && alTocar.current !== valor) onCambio(alTocar.current);
    alTocar.current = undefined;
  }
  return (
    <div>
      <style>{ESTILOS}</style>
      <input
        type="range" className={sinContestar ? "linea-arrastrable sin-contestar" : "linea-arrastrable"}
        min={min} max={max} step={paso} value={valor ?? empiezaEn ?? elMedio({ min, max, paso })}
        aria-label={etiqueta} aria-valuetext={sinContestar ? t(idioma, "piezas.sinContestar") : leido(valor)}
        onChange={(e) => onCambio(Number(e.target.value))}
        // El clic es para los lectores de pantalla: con el dedo, Chrome no lo manda en una línea así, y por eso lo demás se mira al soltar.
        onClick={(e) => { if (sinContestar) onCambio(dondeSeToca(e, { min, max, paso })); }}
        onPointerDown={() => { alTocar.current = valor; }} onPointerUp={alSoltar} onPointerCancel={alQuitarse}
        style={{ "--relleno": relleno(valor, min, max) }}
      />
      {extremos && (
        <div aria-hidden="true" style={{ display: "flex", justifyContent: "space-between", gap: 12, fontFamily: FUENTE_TEXTO, fontSize: 12.5, lineHeight: 1.35, color: "var(--ink-soft)" }}>
          <span>{extremos[0]}</span>
          <span style={{ textAlign: "right" }}>{extremos[1]}</span>
        </div>
      )}
    </div>
  );
}
