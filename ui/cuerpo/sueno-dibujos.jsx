// ---------- ui/cuerpo/sueno-dibujos.jsx ----------
// Los dibujos de Sueño: el cielo con su arco de 0 a 14 horas, la luna y las cinco caras (colores, en tema.js). El arco se arrastra para decir cuánto se ha
// dormido y, con la noche ya apuntada, se queda quieto y la luna marca las horas.
import React, { useRef } from "react";
import { DESLIZADOR_SUENO_MIN as MIN, DESLIZADOR_SUENO_MAX as MAX } from "cuerpo-diario";
import { FUENTE_TEXTO } from "../estilos.js";
import { CIELO, CARAS } from "./tema.js";

// ---------- Las caras ----------
const BOCAS = ["M15 33Q24 24 33 33", "M16 32Q24 27 32 32", "M16 31H32", "M16 29Q24 36 32 29", "M14 27Q24 41 34 27Z"];
export function Cara({ k, lado = 42 }) {
  return (
    <svg width={lado} height={lado} viewBox="0 0 48 48" aria-hidden="true" style={{ display: "block", flexShrink: 0 }}>
      <circle cx={24} cy={24} r={22} fill={CARAS[k]} />
      <circle cx={17} cy={20} r={2.8} fill="#fff" />
      <circle cx={31} cy={20} r={2.8} fill="#fff" />
      <path d={BOCAS[k]} stroke="#fff" strokeWidth={3.2} fill={k === 4 ? "#fff" : "none"} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ---------- La luna y las estrellas ----------
const LUNA = "M38 30A17 17 0 1 1 20 8a14 14 0 0 0 18 22z";
export const Luna = ({ lado = 30 }) => <svg width={lado} height={lado} viewBox="0 0 48 48" aria-hidden="true"><path d={LUNA} fill={CIELO.luna} /></svg>;
const ESTRELLAS = [[30, 40, 1], [92, 22, 0.8], [330, 30, 1.2], [362, 84, 0.8], [20, 120, 0.8], [256, 14, 0.7]];

// ---------- El arco ----------
// Medio círculo de izquierda (0 h) a derecha (14 h), con las 7 h recomendadas justo arriba.
const ANCHO = 390, ALTO = 262, CX = 195, CY = 196, RADIO = 138;
const punto = (horas, radio = RADIO) => {
  const a = Math.PI * (1 - (Math.min(MAX, Math.max(MIN, horas)) - MIN) / (MAX - MIN));
  return [CX + radio * Math.cos(a), CY - radio * Math.sin(a)];
};
const trazo = (horas) => `M${punto(MIN).join(" ")}A${RADIO} ${RADIO} 0 0 1 ${punto(horas).join(" ")}`;

// Las horas del sitio del dedo, al cuarto más cercano. Por debajo del arco cuenta como la punta de ese lado.
function horasDelDedo(e, svg) {
  const caja = svg.getBoundingClientRect();
  const x = (e.clientX - caja.left) * (ANCHO / caja.width) - CX, y = CY - (e.clientY - caja.top) * (ALTO / caja.height);
  const parte = y <= 0 ? Number(x > 0) : 1 - Math.atan2(y, x) / Math.PI;
  return Math.round((MIN + parte * (MAX - MIN)) * 4) / 4;
}

const Estrella = ({ x, y, tamano }) => <path transform={`translate(${x} ${y}) scale(${tamano})`} d="M0-5 1.3-1.3 5 0 1.3 1.3 0 5-1.3 1.3-5 0-1.3-1.3z" fill={CIELO.estrella} />;
// `alFinal`: acaba en `x`, para que lo largo crezca hacia dentro y no se salga por la derecha en un móvil estrecho.
const Letra = ({ x, y, color, negrita, alFinal, children }) => <text x={x} y={y} textAnchor={alFinal ? "end" : "middle"} fontFamily={FUENTE_TEXTO} fontSize={13} fontWeight={negrita ? 700 : 400} fill={color}>{children}</text>;

// La bola se arrastra; el resto del arco solo se toca. Si el arco entero cogiera el dedo, quien baja la página pasando por encima cambiaría las horas sin querer.
// Lo que coge el dedo es una caja normal puesta encima, y no el dibujo: dentro de un `svg`, `touch-action` no vale en todas partes (en un `<g>`, nunca), y sin él
// el navegador se queda el gesto para mover la página y la bola se suelta al primer movimiento. Con el ratón no se nota: se prueba con toques.
const AGARRE = 64;
function Agarre({ horas, onHoras, svg }) {
  const [x, y] = punto(horas);
  const mover = (e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) onHoras(horasDelDedo(e, svg.current)); };
  return (
    <div
      className="arco-agarre" onPointerDown={(e) => { if (e.button === 0) e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={mover}
      style={{ position: "absolute", left: x - AGARRE / 2, top: y - AGARRE / 2, width: AGARRE, height: AGARRE, borderRadius: "50%", cursor: "grab", touchAction: "none", WebkitTapHighlightColor: "transparent" }}
    />
  );
}
function Bola({ horas }) {
  const [x, y] = punto(horas);
  return (
    <g>
      <circle className="arco-foco" cx={x} cy={y} r={23} fill="none" stroke={CIELO.marcaTexto} strokeWidth={3} opacity={0} />
      <circle cx={x} cy={y} r={18} fill="#fff" />
      <circle cx={x} cy={y} r={8} fill={CIELO.azul} />
    </g>
  );
}
function LunaEnElArco({ horas }) {
  const [x, y] = punto(horas);
  return (
    <>
      <circle cx={x} cy={y} r={21} fill={CIELO.ladoOscuro} />
      <path transform={`translate(${x - 17} ${y - 17}) scale(.72)`} d={LUNA} fill={CIELO.luna} />
    </>
  );
}

// `onHoras(horas)`: se puede mover; sin él, está quieto. `textos`: `{ min, max, recomendado }`, los del arco. Es solo el dibujo: con el teclado y con un lector
// de pantalla, las horas se cambian en el `range` que pone la pantalla encima (sueno.jsx).
export function Arco({ horas, recomendado, textos, onHoras }) {
  const svg = useRef(null);
  const dibujo = (
    <svg ref={svg} width={ANCHO} height={ALTO} viewBox={`0 0 ${ANCHO} ${ALTO}`} aria-hidden="true" style={{ display: "block" }}>
      {ESTRELLAS.map(([x, y, tamano]) => <Estrella key={x} x={x} y={y} tamano={tamano} />)}
      <g onClick={onHoras ? (e) => onHoras(horasDelDedo(e, svg.current)) : undefined} style={{ cursor: onHoras ? "pointer" : undefined, WebkitTapHighlightColor: "transparent" }}>
        {onHoras && <path d={trazo(MAX)} stroke="transparent" strokeWidth={46} fill="none" strokeLinecap="round" />}
        <path d={trazo(MAX)} stroke={CIELO.arco} strokeWidth={20} fill="none" strokeLinecap="round" />
        <path d={trazo(horas)} stroke={CIELO.luna} strokeWidth={20} fill="none" strokeLinecap="round" />
        <path d={`M${punto(recomendado, RADIO - 10).join(" ")}L${punto(recomendado, RADIO + 14).join(" ")}`} stroke={CIELO.marca} strokeWidth={4} strokeLinecap="round" />
        {onHoras ? <Bola horas={horas} /> : <LunaEnElArco horas={horas} />}
      </g>
      <Letra x={CX} y={CY - RADIO - 27} color={CIELO.marcaTexto} negrita>{textos.recomendado}</Letra>
      {onHoras && <Letra x={57} y={232} color={CIELO.limites}>{textos.min}</Letra>}
      {onHoras && <Letra x={360} y={232} color={CIELO.limites} alFinal>{textos.max}</Letra>}
    </svg>
  );
  return <div style={{ position: "relative", width: ANCHO }}>{dibujo}{onHoras && <Agarre horas={horas} onHoras={onHoras} svg={svg} />}</div>;
}
