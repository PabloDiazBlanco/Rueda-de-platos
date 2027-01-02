// ---------- ui/catalogo/plato-repartido.jsx ----------
// El plato visto de cerca: una porción por cada cosa que puede salir, tan grande como lo que sale. En las carpetas que van en %, los puntos del borde se
// arrastran: cada uno le quita a un vecino lo que le da al otro, así que la suma no se mueve de 100 (logica/platos.js, «Los puntos del plato»).
//
// El plato se puede girar: el punto de arriba separa el último del primero y, al moverlo, el plato gira con él en vez de dejar un hueco. El giro es solo de
// la vista y se olvida al salir.
import React, { useEffect, useRef, useState } from "react";
import { moverPunto, puntoQueSeMueve } from "platos";
import { t } from "i18n";
import { FUENTE_TEXTO } from "../estilos.js";
import { MESA, SIN_NADA, porcionDe } from "./tema.js";

const CENTRO = 150;
const PLATO = 146; // el radio del plato
const COMIDA = 121; // hasta dónde llega lo de dentro
const DEDO = 22; // lo que se toca de cada punto
// Lo que no se puede escribir en línea. Con «reducir movimiento» el plato sale ya en su sitio.
const ESTILOS = `
  .plato-punto { cursor: grab; outline: none; }
  .plato-punto:focus-visible .plato-punto-foco { stroke: var(--green-dark); }
  @media (prefers-reduced-motion: no-preference) {
    .plato-de-cerca { animation: plato-se-acerca 320ms cubic-bezier(.2,.8,.3,1) both; }
    @keyframes plato-se-acerca { from { transform: scale(.72); opacity: .35; } to { transform: none; opacity: 1; } }
  }
`;

const enRadianes = (grados) => ((grados - 90) * Math.PI) / 180; // 0 es arriba, y se cuenta como el reloj
const enElBorde = (grados, radio) => [CENTRO + radio * Math.cos(enRadianes(grados)), CENTRO + radio * Math.sin(enRadianes(grados))];
function trazo(desde, hasta) {
  const [x1, y1] = enElBorde(desde, COMIDA);
  const [x2, y2] = enElBorde(hasta, COMIDA);
  return `M${CENTRO},${CENTRO} L${x1},${y1} A${COMIDA},${COMIDA} 0 ${hasta - desde > 180 ? 1 : 0} 1 ${x2},${y2} Z`;
}

// Dónde y cómo de grande va lo de dentro de una porción: cuanto más estrecha, más cerca del borde y más pequeño. Por debajo del 4 % ya no cabe nada, y
// del 6 %, el número: los dos están en la lista.
function medidas(fraccion, medio) {
  if (fraccion > 0.999) return { radio: 0, lado: 74, letra: 16 };
  // Abajo del plato, algo más adentro: el número queda del lado del borde.
  const abajo = Math.max(0, Math.sin(enRadianes(medio)));
  const radio = COMIDA * (0.74 - 0.38 * Math.min(fraccion, 0.6) - 0.07 * abajo);
  const ancho = 2 * radio * Math.sin(Math.min(fraccion, 0.5) * Math.PI);
  const letra = fraccion < 0.06 ? 0 : Math.min(16, 10 + fraccion * 20);
  // El número va siempre debajo del dibujo, así que en una porción tumbada (a las 3 o a las 9) los dos se reparten su ancho.
  const tumbada = Math.abs(Math.cos(enRadianes(medio)));
  return { radio, letra, lado: Math.max(12, Math.min(60, ancho * 0.72, (ancho * 0.86) / Math.max(tumbada, 0.05) - letra)) };
}

function Porcion({ porcion, desde, fraccion, color, onTocar }) {
  const hasta = desde + fraccion * 360;
  const { radio, lado, letra } = medidas(fraccion, (desde + hasta) / 2);
  const [x, y] = enElBorde((desde + hasta) / 2, radio);
  const alto = lado + (letra ? letra + 1 : 0);
  return (
    <g onClick={onTocar && (() => onTocar(porcion.id))} style={onTocar && { cursor: "pointer" }}>
      {fraccion > 0.999
        ? <circle cx={CENTRO} cy={CENTRO} r={COMIDA} fill={color} />
        : <path d={trazo(desde, hasta)} fill={color} stroke={MESA.plato} strokeWidth="5" strokeLinejoin="round" />}
      {fraccion >= 0.04 && porcion.dibujo && porcion.dibujo({ tamano: lado, x: x - lado / 2, y: y - alto / 2 })}
      {!!letra && (
        <text x={x} y={porcion.dibujo ? y + alto / 2 - 1 : y} textAnchor="middle" fontFamily={FUENTE_TEXTO} fontSize={letra} fontWeight="700" fill="var(--ink)">
          {porcion.texto}
        </text>
      )}
    </g>
  );
}

// Un punto del borde. Para quien va con teclado o con lector de pantalla es un deslizador: las flechas lo mueven de 1 en 1, y con RePág y AvPág, de 5 en 5.
const TECLAS = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 };
function Punto({ grados, partes, k, porciones, onCoger, onTecla, idioma }) {
  const antes = (k - 1 + partes.length) % partes.length;
  const [x, y] = enElBorde(grados, COMIDA);
  const decir = (i) => `${porciones[i].nombre} ${partes[i]} %`;
  return (
    <g
      className="plato-punto" role="slider" tabIndex={0} aria-label={t(idioma, "platos.punto", { a: porciones[antes].nombre, b: porciones[k].nombre })}
      aria-valuemin={0} aria-valuemax={partes[antes] + partes[k]} aria-valuenow={partes[antes]} aria-valuetext={`${decir(antes)}, ${decir(k)}`}
      onPointerDown={(e) => onCoger(e, k)}
      onKeyDown={(e) => { if (TECLAS[e.key]) { e.preventDefault(); onTecla(k, TECLAS[e.key]); } }}
    >
      <circle cx={x} cy={y} r={DEDO} fill="transparent" />
      <circle className="plato-punto-foco" cx={x} cy={y} r="13.5" fill="none" stroke="transparent" strokeWidth="2.5" />
      <circle cx={x} cy={y} r="10" fill="var(--mustard)" stroke={MESA.plato} strokeWidth="3.5" />
    </g>
  );
}

// El gesto: cuánto ha girado el dedo alrededor del centro desde que cogió el punto, en %. Se suma vuelta a vuelta, para que pasar por arriba no dé un salto.
function useArrastre({ partes, giro, setGiro, onPartes }) {
  const caja = useRef(null);
  const gesto = useRef(null);
  // El dedo que se posa en un punto es del punto, y el que se posa en otro sitio del plato baja la página. Tendría que bastar con `touch-action: none` en el
  // punto, pero dentro de un SVG Chromium no le hace caso: se quedaba el dedo a los pocos píxeles (`pointercancel`). Y React apunta los `touchstart` como
  // pasivos, que no pueden evitar nada.
  useEffect(() => {
    const svg = caja.current;
    const alPosar = (e) => { if (e.target.closest(".plato-punto")) e.preventDefault(); };
    svg.addEventListener("touchstart", alPosar, { passive: false });
    return () => svg.removeEventListener("touchstart", alPosar);
  }, []);
  function angulo(e) {
    const { left, top, width, height } = caja.current.getBoundingClientRect();
    return (Math.atan2(e.clientY - top - height / 2, e.clientX - left - width / 2) * 180) / Math.PI;
  }
  function coger(e, k) {
    if (e.button !== 0 || gesto.current) return;
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    caja.current.setPointerCapture(e.pointerId);
    gesto.current = { dedo: e.pointerId, k, punto: null, alCoger: partes, giroAlCoger: giro, ultimo: angulo(e), girado: 0, partes };
  }
  function mover(e) {
    const g = gesto.current;
    if (!g || g.dedo !== e.pointerId) return;
    const ahora = angulo(e);
    g.girado += ((ahora - g.ultimo + 540) % 360) - 180;
    g.ultimo = ahora;
    const cuanto = Math.round(g.girado / 3.6);
    if (g.punto === null) {
      if (!cuanto) return;
      g.punto = puntoQueSeMueve(g.alCoger, g.k, Math.sign(cuanto));
    }
    const r = moverPunto(g.alCoger, g.punto, cuanto);
    if (g.punto === 0) setGiro(g.giroAlCoger + r.movido * 3.6);
    if (r.partes.join() === g.partes.join()) return;
    g.partes = r.partes;
    onPartes(r.partes, { sigue: true });
  }
  function soltar(e) {
    const g = gesto.current;
    if (!g || g.dedo !== e.pointerId) return;
    gesto.current = null;
    if (g.partes !== g.alCoger) onPartes(g.partes, { sigue: false });
  }
  const conTecla = (k, cuanto) => {
    const r = moverPunto(partes, k, cuanto);
    if (!r.movido) return;
    if (k === 0) setGiro(giro + r.movido * 3.6);
    onPartes(r.partes, { sigue: false });
  };
  return { caja, coger, conTecla, gestos: { onPointerMove: mover, onPointerUp: soltar, onPointerCancel: soltar } };
}

// - `porciones`: `[{ id, nombre, parte, texto, dibujo, sinNada }]`, en el sentido del reloj desde arriba. `parte`, lo que ocupa (un % o unas veces);
//   `texto`, lo que se lee dentro; `dibujo({ tamano, x, y })`; `sinNada`, el hueco que no llena nadie.
// - `onPartes(partes, { sigue })`: con él se puede repartir arrastrando (las partes tienen que sumar 100). `sigue`: el dedo aún no se ha levantado.
// - `onTocar(id)`: tocar una porción. Solo es un atajo: lo mismo está en la lista de debajo, que es la que se oye.
export function PlatoRepartido({ porciones, onPartes, onTocar, etiqueta, idioma }) {
  const [giro, setGiro] = useState(0);
  const partes = porciones.map((p) => p.parte);
  const { caja, coger, conTecla, gestos } = useArrastre({ partes, giro, setGiro, onPartes });
  const suma = partes.reduce((s, p) => s + p, 0) || 1;
  const inicios = partes.map((_, i) => giro + (partes.slice(0, i).reduce((s, p) => s + p, 0) * 360) / suma);
  return (
    <div style={{ display: "flex", justifyContent: "center", padding: "4px 0" }}>
      <style>{ESTILOS}</style>
      <svg
        ref={caja} className="plato-de-cerca" viewBox="0 0 300 300" role="group" aria-label={etiqueta} {...gestos}
        style={{ width: "min(300px, 100%)", height: "auto", display: "block", overflow: "visible", filter: "drop-shadow(0 6px 14px rgba(31,77,56,0.16))", userSelect: "none", WebkitUserSelect: "none" }}
      >
        <circle cx={CENTRO} cy={CENTRO} r={PLATO} fill={MESA.plato} stroke={MESA.borde} strokeWidth="1.5" />
        <g aria-hidden="true">
          {porciones.map((porcion, i) => partes[i] > 0 && (
            <Porcion
              key={porcion.id} porcion={porcion} desde={inicios[i]} fraccion={partes[i] / suma} color={porcion.sinNada ? SIN_NADA : porcionDe(i, porciones.length)}
              onTocar={porcion.sinNada ? undefined : onTocar}
            />
          ))}
        </g>
        {onPartes && partes.length > 1 && partes.map((_, k) => (
          <Punto key={porciones[k].id} grados={inicios[k]} partes={partes} k={k} porciones={porciones} onCoger={coger} onTecla={conTecla} idioma={idioma} />
        ))}
      </svg>
    </div>
  );
}
