// ---------- ui/comun/mas-menos.jsx ----------
// Un número entre un − y un +, que también se escribe: se toca y sale el teclado de números del móvil, con la coma o el punto del idioma. Para los
// gramos de un alimento, las veces por semana o, junto a `LineaArrastrable`, para afinar lo que da la línea.
//
// Cómo se usa, en documentacion/navegacion.md («Las piezas comunes»).
import React, { useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { t } from "i18n";
import { FUENTE_TEXTO, FUENTE_TITULOS, SOLO_LECTOR } from "../estilos.js";
import { alPaso, decimalesDe, elMedio, entre, leerNumero, numeroEditable, redondear, siguientePaso } from "./numeros.js";

// Se toca en 44 px, aunque el círculo que se ve sea más pequeño. En el límite se apaga sin `disabled`, que le quitaría el foco a quien va con teclado.
function Boton({ icono: Icono, nombre, tope, onClick, fondo }) {
  return (
    <button
      type="button" aria-label={nombre} aria-disabled={tope || undefined} onClick={tope ? undefined : onClick}
      style={{ display: "grid", placeItems: "center", flexShrink: 0, width: 44, height: 44, padding: 0, border: "none", borderRadius: "50%", background: "none", color: "var(--green-dark)", opacity: tope ? 0.4 : 1 }}
    >
      <span style={{ display: "grid", placeItems: "center", width: 34, height: 34, borderRadius: "50%", background: fondo }}>
        <Icono size={16} strokeWidth={3} aria-hidden="true" />
      </span>
    </button>
  );
}

const ancho = (cifras) => `calc(${Math.max(cifras, 1)}ch + 4px)`;
// Lo que ocupa el número más largo que puede salir: el límite o el de justo antes, que lleva decimales (de 1 a 10 de 0,25 en 0,25, «9,75»).
const cifrasDelMayor = (max, decimales) =>
  Number.isFinite(max) ? Math.max(...[max, max - 10 ** -decimales].map((n) => numeroEditable(n, "es", decimales).length)) : 0;

// - `valor`: el número, o `null` si está sin contestar (sale «—», y el primer toque en cualquiera de los dos botones pone `empiezaEn`; si no se
//   dice, el medio). `onCambio(numero)`, también mientras se escribe, y siempre con algo que se puede guardar.
// - `min`, `max` y `paso`. Lo escrito se queda como está aunque no caiga en un paso (183 g, de 5 en 5), con los `decimales` del paso si no se
//   dicen otros; con `soloPasos`, va al más cercano (junto a una línea, que no puede ponerse en otro sitio).
//   Con `max`, el sitio del número más largo está reservado, y ni el − ni el + se mueven debajo del dedo.
// - `etiqueta`: qué número es, para los lectores de pantalla («Cantidad de arroz»). `unidad`: «g», «%».
// - `grande`: el número con la letra de los títulos. `fondo`: el de los círculos, siempre una variable del tema.
export function MasMenos({ valor = null, onCambio, min = 0, max = Infinity, paso = 1, decimales = decimalesDe(paso), soloPasos, empiezaEn, etiqueta, unidad, grande, fondo = "var(--paper)", idioma }) {
  const limites = { min, max, paso };
  const [escrito, setEscrito] = useState(null); // lo tecleado, tal cual; `null` cuando no se está escribiendo
  const [dicho, setDicho] = useState({}); // lo último que se ha dicho en voz alta, y de qué número era
  const alEntrar = useRef(valor); // lo que había al ponerse a escribir: es lo que queda si se borra y no se escribe nada
  const sinContestar = valor === null;
  const texto = escrito ?? (sinContestar ? "" : numeroEditable(valor, idioma, decimales));

  function mover(sentido) {
    const nuevo = sinContestar ? empiezaEn ?? elMedio(limites) : siguientePaso(valor, sentido, limites);
    setEscrito(null); // en un iPhone, tocar el botón no saca de la casilla
    alEntrar.current = nuevo;
    setDicho({ de: nuevo, texto: numeroEditable(nuevo, idioma, decimales) + (unidad ? ` ${unidad}` : "") });
    if (nuevo !== valor) onCambio(nuevo);
  }
  // Se avisa a cada tecla y no al salir: en un iPhone se puede tocar «Guardar» sin haber salido de la casilla.
  function escribir(nuevoTexto) {
    setEscrito(nuevoTexto);
    const limpio = nuevoTexto.trim();
    const leido = leerNumero(unidad && limpio.endsWith(unidad) ? limpio.slice(0, -unidad.length) : limpio, decimales); // «183 g», pegado
    const ajustado = leido === null ? alEntrar.current : soloPasos ? alPaso(leido, limites) : entre(redondear(leido, decimales), min, max);
    if (ajustado !== valor) onCambio(ajustado);
  }
  function teclas(e) {
    if (e.key === "Enter") e.currentTarget.blur();
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    mover(e.key === "ArrowUp" ? 1 : -1);
  }

  const letra = { fontFamily: grande ? FUENTE_TITULOS : FUENTE_TEXTO, fontSize: grande ? 22 : 16, fontWeight: grande ? 400 : 700, color: grande ? "var(--green-dark)" : "var(--ink)" };
  const enFila = { display: "inline-flex", alignItems: "baseline", gap: 4 };
  return (
    <div role="group" aria-label={etiqueta} style={{ display: "inline-flex", alignItems: "center", flexShrink: 0 }}>
      <Boton icono={Minus} nombre={t(idioma, "piezas.menos", { nombre: etiqueta })} tope={!sinContestar && valor <= min} onClick={() => mover(-1)} fondo={fondo} />
      <label style={{ ...letra, display: "inline-grid", justifyItems: "center", minWidth: 56, padding: "0 2px", cursor: "text" }}>
        <span aria-hidden="true" style={{ ...enFila, height: 0, visibility: "hidden" }}>
          <span style={{ width: ancho(cifrasDelMayor(max, decimales)) }} />
          {unidad && <span>{unidad}</span>}
        </span>
        <span style={enFila}>
          <input
            type="text" inputMode={decimales ? "decimal" : "numeric"} autoComplete="off" enterKeyHint="done" aria-label={etiqueta}
            value={texto} placeholder="—"
            onFocus={(e) => { alEntrar.current = valor; e.currentTarget.select(); }}
            onChange={(e) => escribir(e.target.value)}
            onBlur={() => setEscrito(null)} onKeyDown={teclas}
            style={{ ...letra, width: ancho(texto.length), height: 44, padding: 0, border: "none", borderRadius: 6, background: "none", textAlign: "center" }}
          />
          {unidad && <span aria-hidden="true">{unidad}</span>}
        </span>
      </label>
      <Boton icono={Plus} nombre={t(idioma, "piezas.mas", { nombre: etiqueta })} tope={!sinContestar && valor >= max} onClick={() => mover(1)} fondo={fondo} />
      <span aria-live="polite" style={SOLO_LECTOR}>{dicho.de === valor ? dicho.texto : ""}</span>
    </div>
  );
}
