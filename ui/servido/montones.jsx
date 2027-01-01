// ---------- ui/servido/montones.jsx ----------
// Lo que se sirve en un montón: el arroz, la pasta, los garbanzos, la patata, la ensalada, un puré... Cada forma se dibuja centrada en
// (0, 0) con el radio que le dé logica/servido.js. El grano no crece con el montón: con más gramos hay **más** granos, que es lo que pasa en un
// plato de verdad (un arroz con los granos más gordos parecería otra comida).
//
// Sin azar: los granos se reparten en espiral (el ángulo de las pipas de un girasol, que llena un círculo sin dejar huecos ni hacer filas) y
// cada uno gira según su número, así que el mismo plato sale siempre igual.
import React from "react";

const ANGULO = 2.39996;
export const redondear = (x) => Math.round(x * 10) / 10;
export const serie = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const tonoDe = (tonos, i) => tonos[(i * 7 + (i >> 2)) % tonos.length];

// `n` puntos repartidos por un círculo de radio `r`, algo aplastado (se mira desde arriba, pero no del todo). De atrás adelante, para que lo
// de delante tape a lo de detrás.
export function puntos(n, r, aplastado = 0.9) {
  return serie(n, (i) => {
    const lejos = r * Math.sqrt((i + 0.5) / n);
    return { i, x: redondear(Math.cos(i * ANGULO) * lejos), y: redondear(Math.sin(i * ANGULO) * lejos * aplastado) };
  }).sort((a, b) => a.y - b.y);
}

// Cuántas cosas de radio `t` hacen falta para cubrir un montón de radio `r`. `apretado`, cuántas capas se notan.
const cuantas = (r, t, apretado = 1) => Math.max(3, Math.round(((r * r) / (t * t)) * 0.8 * apretado));

// La sombra de debajo, que le da altura al montón.
const Base = ({ r, color, baja = 4 }) => <ellipse cx="0" cy={baja} rx={r + 1} ry={r * 0.9} fill={color} />;

// Arroz, quinoa, cuscús: un montón liso con los granos por encima.
export function granos({ r }, c) {
  return (
    <>
      <Base r={r} color={c.sombra} />
      <ellipse cx="0" cy="0" rx={r} ry={r * 0.86} fill={c.base} />
      {puntos(cuantas(r, 5.6), r * 0.84, 0.84).map(({ i, x, y }) => (
        <ellipse key={i} cx={x} cy={y} rx="3.6" ry="1.5" transform={`rotate(${i * 47} ${x} ${y})`} fill={i % 3 ? c.grano : c.granoOscuro} stroke={c.borde} strokeWidth="0.5" />
      ))}
    </>
  );
}

// Garbanzos, cereales, guisantes, arándanos: bolitas amontonadas. `t`, su radio; `ovalo`, lo que se aplastan (las alubias).
export function bolitas({ r }, c, { t = 5, ovalo = 1, brillo = false } = {}) {
  return puntos(cuantas(r, t, 1.25), r - t * 0.8).map(({ i, x, y }) => (
    <g key={i} transform={`translate(${x} ${y}) rotate(${i * 53})`}>
      <ellipse cx="0" cy="0" rx={t} ry={redondear(t * ovalo)} fill={tonoDe(c.tonos, i)} stroke={c.borde} strokeWidth="0.7" />
      {brillo && <ellipse cx={-t * 0.3} cy={-t * 0.3} rx={t * 0.28} ry={t * 0.2} fill={c.tonos[0]} stroke="none" opacity="0.5" style={{ filter: "brightness(1.9)" }} />}
    </g>
  ));
}

// Patata, boniato, tofu, sandía: trozos con la esquina redonda y la cara de arriba más clara.
export function trozos({ r }, c, { ancho = 13, alto = 8, redondez = 6, cara = c.luz || c.cara, carne = c.carne || c.canto } = {}) {
  return puntos(Math.max(3, Math.round((r * r) / (ancho * alto) * 0.95)), r - alto * 1.05, 0.88).map(({ i, x, y }) => (
    <g key={i} transform={`translate(${x} ${y}) rotate(${((i * 31) % 90) - 40})`}>
      <rect x={-ancho} y={-alto} width={ancho * 2} height={alto * 2} rx={redondez} fill={c.borde} />
      <rect x={-ancho + 1.6} y={-alto + 1.2} width={ancho * 2 - 3.2} height={alto * 2 - 4} rx={redondez * 0.85} fill={carne} />
      <rect x={-ancho + 4.5} y={-alto + 3} width={ancho * 2 - 12} height={alto * 0.5} rx={alto * 0.25} fill={cara} />
    </g>
  ));
}

// Macarrones: tubos cortos, con el hueco a la vista en una punta.
export function macarrones({ r }, c) {
  return (
    <>
      <Base r={r * 0.9} color={c.sombra} />
      {puntos(cuantas(r, 7.4), r - 7, 0.86).map(({ i, x, y }) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${(i * 67) % 180})`}>
          <rect x="-10" y="-4.6" width="20" height="9.2" rx="4" fill={tonoDe(c.tonos, i)} stroke={c.borde} strokeWidth="1" />
          <path d="M-5,-1.6 H5" stroke={c.tonos[2]} strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="8.6" cy="0" rx="1.9" ry="3.2" fill={c.hueco} opacity="0.75" />
        </g>
      ))}
    </>
  );
}

// Espaguetis: un nido, a vueltas.
export function nido({ r }, c) {
  const vueltas = Math.max(4, Math.round(r / 4.6));
  return (
    <>
      <Base r={r} color={c.sombra} />
      <ellipse cx="0" cy="0" rx={r} ry={r * 0.88} fill={c.tonos[1]} />
      {serie(vueltas, (i) => {
        const a = r * (0.97 - i / (vueltas + 0.6));
        return (
          <g key={i} transform={`rotate(${i * 38}) translate(${i % 2 ? 1.5 : -1.5} 0)`}>
            <ellipse cx="0" cy="0" rx={redondear(a)} ry={redondear(a * 0.78)} fill="none" stroke={c.sombra} strokeWidth="4.4" />
            <ellipse cx="0" cy="0" rx={redondear(a)} ry={redondear(a * 0.78)} fill="none" stroke={tonoDe(c.tonos, i)} strokeWidth="3" />
          </g>
        );
      })}
      <path d={`M${r * 0.5},${r * 0.62} q${r * 0.35},${r * 0.05} ${r * 0.52},${-r * 0.22}`} fill="none" stroke={c.tonos[0]} strokeWidth="3" strokeLinecap="round" />
    </>
  );
}

// Ñoquis: con las rayas del tenedor.
export function noquis({ r }, c) {
  return puntos(cuantas(r, 8.6), r - 8, 0.88).map(({ i, x, y }) => (
    <g key={i} transform={`translate(${x} ${y}) rotate(${((i * 41) % 110) - 55})`}>
      <ellipse cx="0" cy="0.8" rx="10.5" ry="7.6" fill={c.borde} />
      <ellipse cx="0" cy="-0.2" rx="9.6" ry="6.5" fill={c.masa} />
      <path d="M-4.5,-4 Q-3,0 -4.5,4 M0,-5 Q1.5,0 0,4.8 M4.5,-4 Q6,0 4.5,4" fill="none" stroke={c.raya} strokeWidth="1.5" strokeLinecap="round" />
    </g>
  ));
}

// Carne picada, atún, cottage: trocitos desiguales, pegados unos a otros.
export function migas({ r }, c, { t = 6.5 } = {}) {
  return (
    <>
      {c.sombra && <Base r={r * 0.9} color={c.sombra} baja={3} />}
      {puntos(cuantas(r, t, 1.3), r - t * 0.8, 0.88).map(({ i, x, y }) => (
        <path
          key={i}
          transform={`translate(${x} ${y}) rotate(${i * 61}) scale(${redondear(t * (i % 3 ? 1 : 1.2)) / 10})`}
          d="M-10,-1 Q-9,-9 -1,-8 Q8,-10 10,-2 Q11,6 3,8 Q-3,11 -7,6 Q-11,4 -10,-1Z"
          fill={tonoDe(c.tonos, i)}
          stroke={c.borde || c.sombra}
          strokeWidth="0.9"
        />
      ))}
    </>
  );
}

// Hojas: la ensalada (con su tomate) y las espinacas.
export function hojas({ r }, tonos, tomate = null) {
  const rojos = tomate ? corro(Math.max(1, Math.min(5, Math.round(r / 11)))) : [];
  return (
    <>
      {puntos(Math.max(5, Math.round((r * r) / 100)), r - 9, 0.95).map(({ i }) => i).sort((a, b) => b - a).map((i) => {
        const total = Math.max(5, Math.round((r * r) / 100));
        const lejos = (r - 9) * Math.sqrt((i + 0.3) / total);
        return (
          <path
            key={i}
            transform={`translate(${redondear(Math.cos(i * ANGULO) * lejos)} ${redondear(Math.sin(i * ANGULO) * lejos * 0.95)}) rotate(${i * 63})`}
            d="M-13,0 Q-8,-12 2,-9 Q14,-7 13,2 Q8,12 -2,9 Q-12,9 -13,0Z"
            fill={tonos[i % tonos.length]}
          />
        );
      })}
      {rojos.map(([x, y], i) => (
        <g key={`t${i}`} transform={`translate(${redondear(x * r * 0.42)} ${redondear(y * r * 0.42)})`}>
          <circle r="8" fill={tomate.piel} />
          <circle r="5.4" fill={tomate.carne} />
        </g>
      ))}
    </>
  );
}

// Brócoli: ramilletes, con su tallo.
export function ramilletes({ r }, c) {
  const u = 12.5;
  return puntos(Math.max(2, Math.round((r * r) / (u * u) * 0.75)), r - u, 0.9).map(({ i, x, y }) => (
    <g key={i} transform={`translate(${x} ${y}) rotate(${((i * 47) % 70) - 35})`}>
      <path d="M-4,3 L-3,15 Q0,17 3,15 L4,3Z" fill={c.tallo} />
      <circle cx="-7" cy="0" r="7" fill={c.tonos[i % 3]} />
      <circle cx="7" cy="0" r="7" fill={c.tonos[i % 3]} />
      <circle cx="0" cy="-5" r="8.5" fill={c.tonos[(i + 1) % 3]} />
      <g fill={c.luz}>
        <circle cx="-7.5" cy="-2" r="1.8" /><circle cx="-1.5" cy="-8" r="2.1" /><circle cx="6.5" cy="-2.5" r="1.8" /><circle cx="3" cy="-4" r="1.5" />
      </g>
    </g>
  ));
}

// Judías verdes, tiras de pimiento y patatas fritas: palitos cruzados. `curva`, lo que se doblan.
export function palitos({ r }, c, { ancho = 6, curva = 0, n = Math.round(r / 2.6), luz = null } = {}) {
  return serie(n, (i) => {
    const y = redondear(((i + 0.5) / n - 0.5) * 2 * (r - ancho));
    const medio = redondear(Math.sqrt(Math.max(r * r * 0.3, r * r - y * y)) * 0.84);
    const d = `M${-medio},0 Q0,${curva * (i % 2 ? 1 : 0.7)} ${medio},0`;
    return (
      <g key={i} transform={`translate(${((i * 5) % 7) - 3} ${y}) rotate(${((i * 37) % 44) - 22})`} fill="none" strokeLinecap="round">
        {c.borde && <path d={d} stroke={c.borde} strokeWidth={ancho + 2} />}
        <path d={d} stroke={c.tonos ? tonoDe(c.tonos, i) : c.carne} strokeWidth={ancho} />
        {luz && <path d={d} stroke={luz} strokeWidth={ancho * 0.3} transform={`translate(0 ${-ancho * 0.2})`} />}
      </g>
    );
  });
}

// Puré, hummus: una cucharada extendida, con la onda de la cuchara.
export function crema({ r }, c) {
  const k = r / 30;
  return (
    <g transform={`scale(${k})`}>
      <path d="M-29,3 Q-31,-16 -13,-23 Q4,-31 19,-22 Q33,-12 29,6 Q26,24 6,27 Q-25,29 -29,3Z" fill={c.borde} />
      <path d="M-27,1 Q-28,-16 -12,-21 Q4,-28 18,-20 Q30,-11 27,4 Q24,20 5,23 Q-23,25 -27,1Z" fill={c.crema} />
      <path d="M-17,4 Q-18,-12 -2,-13 Q14,-13 14,-1 Q13,10 1,10 Q-8,9 -7,2 Q-5,-4 2,-3" fill="none" stroke={c.onda} strokeWidth="5" strokeLinecap="round" />
    </g>
  );
}

// ---------- Cuántos sueltos caben ----------
// Dónde va cada uno de `n` sueltos (rodajas, huevos, galletas), en un círculo de radio 1: de uno a cinco, en corro; a partir de seis, uno en
// medio. `tamanoDelCorro`, el radio de cada uno para que entre todos llenen el círculo montándose un poco.
export function corro(n) {
  if (n === 1) return [[0, 0]];
  const fuera = n > 5 ? n - 1 : n;
  const inicio = n === 2 ? Math.PI : -Math.PI / 2;
  const anillo = serie(fuera, (i) => [Math.cos(inicio + (i * 2 * Math.PI) / fuera), Math.sin(inicio + (i * 2 * Math.PI) / fuera)]);
  return n > 5 ? [[0, 0], ...anillo] : anillo;
}
const PARTE = [1, 0.6, 0.56, 0.52, 0.47, 0.43, 0.4, 0.38, 0.36];
export const tamanoDelCorro = (n) => PARTE[Math.min(n, PARTE.length) - 1];

// Pinta `n` sueltos en corro; `pintar(radio, i)` dibuja uno, centrado. De atrás adelante.
export function enCorro({ r, n }, pintar) {
  const u = r * tamanoDelCorro(n);
  return corro(n)
    .map(([x, y], i) => ({ i, x: redondear(x * (r - u)), y: redondear(y * (r - u) * 0.95) }))
    .sort((a, b) => a.y - b.y)
    .map(({ i, x, y }) => <g key={i} transform={`translate(${x} ${y})`}>{pintar(u, i)}</g>);
}
