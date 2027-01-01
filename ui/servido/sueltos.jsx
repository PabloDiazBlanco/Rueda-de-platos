// ---------- ui/servido/sueltos.jsx ----------
// Lo que se sirve entero o se cuenta: un filete, los huevos, las rebanadas, las rodajas de tomate, la fruta cortada. Cada forma se dibuja
// centrada en (0, 0): `r` es su radio (en lo alargado, la mitad de su alto), `largo` lo que se estira a cada lado y `n` cuántas unidades hay.
// Lo decide logica/servido.js; aquí solo se pinta. Los dibujos están hechos a una medida fija y se escalan con `a`.
import React from "react";
import { corro, enCorro, redondear, serie } from "./montones.jsx";

// Un dibujo hecho para un radio `hecho`, llevado a `r`.
const a = (r, hecho, dibujo, giro = 0) => <g transform={`${giro ? `rotate(${giro}) ` : ""}scale(${redondear((r / hecho) * 100) / 100})`}>{dibujo}</g>;

// Unas al lado de otras, en fila, cada una algo girada (las tiras de pollo, las salchichas).
function enFila({ largo, r, n }, medio, pintar) {
  const ancho = largo + r - medio;
  const paso = n > 1 ? (ancho * 2) / (n - 1) : 0;
  return serie(n, (i) => (
    <g key={i} transform={`translate(${redondear(-ancho + paso * i + (n > 1 ? 0 : ancho))} ${redondear(Math.abs(i - (n - 1) / 2) * 1.6 - 2)}) rotate(${redondear((i - (n - 1) / 2) * 4 - 5)})`}>{pintar(i)}</g>
  ));
}

// ---------- Carne, pescado y huevos ----------

// Pechuga a la plancha, en tiras: las del boceto. Con más gramos, más tiras.
export function tirasDePollo({ r, largo, n }, c) {
  const u = Math.min(11, (largo + r) / n + 2);
  return enFila({ r, largo, n }, u, () => (
    <g transform={`scale(${redondear((u / 9.5) * 100) / 100} ${redondear((r / 21) * 100) / 100})`}>
      <rect x="-9" y="-20" width="19" height="41" rx="9" fill={c.borde} />
      <rect x="-7" y="-19" width="15" height="38" rx="7.5" fill={c.carne} />
      <path d="M-7,-9 L8,-14 M-7,2 L8,-3 M-7,13 L8,8" stroke={c.marca} strokeWidth="2.6" strokeLinecap="round" opacity="0.75" />
    </g>
  ));
}

// Un lomo de pescado. El salmón y el blanco son la misma pieza con otros colores.
export function lomo({ r, largo }, c) {
  const k = `scale(${redondear(((largo + r) / 54) * 100) / 100} ${redondear((r / 24) * 100) / 100})`;
  return (
    <g transform={`rotate(-6) ${k}`}>
      <path d="M-54,4 Q-50,-24 -8,-26 Q46,-26 54,-4 Q50,22 2,22 Q-50,24 -54,4Z" fill={c.borde} />
      <path d="M-49,2 Q-44,-20 -8,-21 Q42,-21 48,-5 Q44,16 2,16 Q-44,18 -49,2Z" fill={c.carne} />
      {c.tostado && <path d="M-44,-3 Q-36,-17 -8,-18 Q36,-18 43,-7 Q20,-12 -6,-11 Q-30,-11 -44,-3Z" fill={c.tostado} opacity="0.75" />}
      <path d="M-28,-18 Q-16,0 -28,15 M-8,-20 Q6,-2 -8,16 M14,-20 Q28,-2 14,16" stroke={c.veta} strokeWidth="3.4" fill="none" strokeLinecap="round" />
    </g>
  );
}

// Filete de ternera o cerdo, con su tira de grasa y las marcas de la plancha.
export function filete({ r, largo }, c) {
  const k = `scale(${redondear(((largo + r) / 42) * 100) / 100} ${redondear((r / 26) * 100) / 100})`;
  return (
    <g transform={`rotate(-8) ${k}`}>
      <path d="M-42,2 Q-42,-22 -16,-25 Q8,-28 26,-20 Q44,-11 42,6 Q38,24 12,24 Q-6,22 -18,25 Q-40,24 -42,2Z" fill={c.borde} />
      <path d="M-39,0 Q-38,-20 -15,-22 Q8,-25 25,-17 Q41,-9 39,4 Q35,20 12,20 Q-6,18 -18,21 Q-37,20 -39,0Z" fill={c.grasa} />
      <path d="M-36,1 Q-34,-14 -14,-17 Q8,-20 24,-13 Q37,-7 36,4 Q32,18 12,17 Q-6,15 -18,18 Q-34,17 -36,1Z" fill={c.carne} />
      <path d="M-24,-10 L-12,13 M-8,-14 L4,12 M8,-14 L20,12" stroke={c.marca} strokeWidth="3.4" strokeLinecap="round" opacity="0.8" />
      <path d="M-28,-4 Q-26,-9 -20,-11" stroke={c.luz} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </g>
  );
}

export const hamburguesas = (m, c) => enCorro(m, (u, i) => a(u, 25, (
  <>
    <ellipse cx="0" cy="2.5" rx="25" ry="22.5" fill={c.borde} />
    <ellipse cx="0" cy="-0.5" rx="24" ry="21" fill={c.carne} />
    <path d="M-14,-12 L14,-17 M-19,-1 L19,-7 M-16,10 L17,4" stroke={c.marca} strokeWidth="3.2" strokeLinecap="round" opacity="0.7" />
    <path d="M-17,-8 Q-14,-14 -7,-16.5" stroke={c.luz} strokeWidth="2.4" fill="none" strokeLinecap="round" />
  </>
), i * 24 - 6));

export function sardinas({ r, largo, n }, c) {
  const alto = Math.min(9, (r * 1.9) / n);
  return serie(n, (i) => (
    <g key={i} transform={`translate(${i % 2 ? 3 : -3} ${redondear((i - (n - 1) / 2) * alto * 1.75)}) rotate(${i % 2 ? -5 : -9}) scale(${redondear(((largo + r) / 40) * 100) / 100} ${redondear((alto / 9) * 100) / 100})`}>
      <path d="M26,0 L39,-8 Q36,0 39,8Z" fill={c.lomo} />
      <path d="M-38,1 Q-26,-10 2,-9 Q20,-7 29,0 Q18,9 0,9 Q-26,10 -38,1Z" fill={c.vientre} />
      <path d="M-38,1 Q-26,-10 2,-9 Q20,-7 29,0 Q6,-3 -38,1Z" fill={c.lomo} />
      <path d="M-20,4 Q0,6 18,3" stroke={c.brillo} strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <circle cx="-30" cy="-0.5" r="1.7" fill={c.ojo} />
    </g>
  ));
}

export const gambas = (m, c) => enCorro({ ...m, r: m.r }, (u, i) => a(Math.max(u, 9), 12, (
  <>
    <path d="M9,-7 Q-2,-14 -9,-5 Q-13,5 -3,10" fill="none" stroke={c.raya} strokeWidth="9" strokeLinecap="round" />
    <path d="M9,-7 Q-2,-14 -9,-5 Q-13,5 -3,10" fill="none" stroke={c.carne} strokeWidth="6.6" strokeLinecap="round" />
    <path d="M3,-12.5 L2,-7 M-4.5,-11 L-2.5,-6 M-11,-4.5 L-6,-3.5 M-10.5,3 L-6,1.5" stroke={c.raya} strokeWidth="1.5" strokeLinecap="round" />
    <path d="M-3,10 L-5,16 M-3,10 L3,15" stroke={c.raya} strokeWidth="3" strokeLinecap="round" />
  </>
), i * 70));

// Huevos fritos: con 120 g, dos. Uno solo llenaría todo su círculo y se vería más grande que cada uno de los dos: se encoge un poco.
export const huevos = (m, c) => enCorro(m, (u, i) => a(m.n === 1 ? u * 0.9 : u, 24, (
  <>
    <path d="M-23,2 Q-26,-13 -12,-18 Q0,-27 11,-19 Q26,-15 23,0 Q25,14 11,18 Q0,26 -11,19 Q-23,17 -23,2Z" fill={c.clara} stroke={c.borde} strokeWidth="1.8" />
    <circle cx="0" cy="-1" r="9.6" fill={c.yema} />
    <path d="M-5.5,-4 Q-3.5,-7.5 0.5,-7.8" stroke={c.luz} strokeWidth="2.4" fill="none" strokeLinecap="round" />
  </>
), i * 75));

// Tortilla francesa, doblada.
export function tortilla({ r, largo }, c) {
  return a(r, 24, (
    <>
      <path d="M-32,6 Q-34,-20 0,-23 Q34,-20 32,6 Q30,20 0,20 Q-30,20 -32,6Z" fill={c.borde} />
      <path d="M-30,4 Q-31,-18 0,-20.5 Q31,-18 30,4 Q28,15 0,15.5 Q-28,15 -30,4Z" fill={c.masa} />
      <path d="M-27,8 Q0,-1 27,8" stroke={c.marca} strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M-20,-9 Q-12,-15 -2,-15.5" stroke={c.luz} strokeWidth="3.2" fill="none" strokeLinecap="round" />
      <ellipse cx="12" cy="-7" rx="5" ry="2.6" fill={c.marca} opacity="0.45" /><ellipse cx="-3" cy="-5" rx="3.4" ry="1.9" fill={c.marca} opacity="0.4" />
    </>
  ), largo ? -6 : 0);
}

export function salchichas({ r, largo, n }, c) {
  const alto = Math.min(9, (r * 1.9) / n);
  const medio = largo + r - alto;
  return serie(n, (i) => (
    <g key={i} transform={`translate(0 ${redondear((i - (n - 1) / 2) * alto * 1.9)}) rotate(-7)`} strokeLinecap="round" fill="none">
      <path d={`M${-medio},2 Q0,-5 ${medio},2`} stroke={c.borde} strokeWidth={alto * 2} />
      <path d={`M${-medio},1.5 Q0,-5.5 ${medio},1.5`} stroke={c.carne} strokeWidth={alto * 2 - 3} />
      <path d={`M${-medio * 0.5},3 l4,-7 M-2,1 l4,-7 M${medio * 0.45},3 l4,-7`} stroke={c.marca} strokeWidth="2" />
      <path d={`M${-medio * 0.8},-3 Q${-medio * 0.4},-6 0,-6.5`} stroke={c.luz} strokeWidth="1.8" />
    </g>
  ));
}

// ---------- Embutido y queso ----------

// Lonchas dobladas, una sobre otra: el pavo y el jamón.
export const lonchas = ({ r, largo, n }, c) => enFila({ r, largo, n }, r * 0.85, () => a(r, 20, (
  <>
    <path d="M-17,8 Q-20,-10 -8,-16 Q0,-21 8,-15 Q20,-9 17,9 Q10,20 3,13 Q-3,8 -7,15 Q-14,19 -17,8Z" fill={c.borde} />
    <path d="M-14.5,6 Q-17,-9 -7,-13.5 Q0,-18 7,-12.5 Q17,-7 14.5,7 Q9,15 3.5,9.5 Q-3,4 -8,11 Q-13,14 -14.5,6Z" fill={c.carne} />
    <path d="M-9,1 Q-8,-8 0,-10 M3,2 Q4,-5 10,-5" stroke={c.luz} strokeWidth="2.6" fill="none" strokeLinecap="round" />
  </>
)));

// Rodajas de lomo o de chorizo, con sus motas de grasa.
export const rodajasDeEmbutido = (m, c) => enCorro(m, (u, i) => a(u, 12, (
  <>
    <circle r="12" fill={c.borde} /><circle r="10" fill={c.carne} />
    <g fill={c.grasa}><circle cx="-4" cy="-3" r="1.9" /><circle cx="3.5" cy="-5" r="1.3" /><circle cx="4.5" cy="2.5" r="1.8" /><circle cx="-2.5" cy="4.5" r="1.5" /></g>
  </>
), i * 50));

// Queso: cuñas con agujeros.
export const quesos = (m, c) => enCorro(m, (u, i) => a(u, 14, (
  <>
    <path d="M-14,8 L11,-12 Q16,-3 13,9Z" fill={c.borde} stroke={c.borde} strokeWidth="2.5" strokeLinejoin="round" />
    <path d="M-11,6.5 L10,-9.5 Q13.5,-2 11.3,7.2Z" fill={c.cara} stroke={c.cara} strokeWidth="1.5" strokeLinejoin="round" />
    <circle cx="5" cy="2" r="2.5" fill={c.hueco} /><circle cx="7.5" cy="-4" r="1.5" fill={c.hueco} /><circle cx="-2.5" cy="4" r="1.5" fill={c.hueco} />
  </>
), [-8, 32, -40, 14][i % 4]));

// ---------- Pan y dulces ----------

// Una rebanada de molde tostada, en triángulo: las del boceto.
const TRIANGULO = (c) => (
  <>
    <path d="M-34,26 L0,-30 L34,26Z" fill={c.corteza} stroke={c.corteza} strokeWidth="9" strokeLinejoin="round" />
    <path d="M-27,22 L0,-22 L27,22Z" fill={c.miga} stroke={c.miga} strokeWidth="4" strokeLinejoin="round" />
    <g fill={c.poro}><circle cx="-10" cy="13" r="2" /><circle cx="6" cy="2" r="1.8" /><circle cx="12" cy="15" r="1.6" /><circle cx="-2" cy="-9" r="1.5" /></g>
  </>
);
export function tostadas({ r, largo, n }, c) {
  const ancho = largo + r;
  const u = Math.min(r * 0.98, ancho * (n === 1 ? 1 : 1.25 / (1 + (n - 1) * 0.45)));
  return enFila({ r: ancho - u, largo: u * 0.14, n }, 0, (i) => a(u, 33, TRIANGULO(c), i % 2 ? 12 : -9));
}

// Un bollo de hamburguesa, con su sésamo.
export const bollos = (m, c) => enCorro(m, (u) => a(u, 28, (
  <>
    <ellipse cx="0" cy="3" rx="28" ry="25" fill={c.borde} />
    <ellipse cx="0" cy="-0.5" rx="27" ry="24" fill={c.corteza} />
    <path d="M-20,-5 Q-16,-18 -2,-19.5" stroke={c.luz} strokeWidth="5" fill="none" strokeLinecap="round" />
    <g fill={c.sesamo}>
      {[[-7, -7, 20], [5, -13, -20], [13, -4, 40], [2, 1, 0], [-13, 5, -35], [9, 10, 25], [-3, 12, -10]].map(([x, y, g]) => <ellipse key={x} cx={x} cy={y} rx="2.6" ry="1.4" transform={`rotate(${g} ${x} ${y})`} />)}
    </g>
  </>
)));

// Rebanadas de barra, en diagonal.
export const rebanadas = ({ r, largo, n }, c) => enFila({ r, largo, n }, Math.min(r * 0.6, (largo + r) / n + 4), () => a(r, 22, (
  <g transform="rotate(14)">
    <ellipse cx="0" cy="0" rx="13.5" ry="22" fill={c.corteza} />
    <ellipse cx="-0.5" cy="-0.5" rx="10.5" ry="18.5" fill={c.miga} />
    <g fill={c.poro}><circle cx="-3" cy="-8" r="2.1" /><circle cx="3.5" cy="-1" r="1.8" /><circle cx="-2" cy="7" r="2.3" /><circle cx="3" cy="11" r="1.3" /></g>
  </g>
)));

export const tortitas = (m, c) => enCorro(m, (u, i) => a(u, 20, (
  <>
    <circle r="20" fill={c.borde} /><circle r="17.8" cy="-0.6" fill={c.masa} />
    <g fill={c.poro}>{corro(7).map(([x, y], k) => <circle key={k} cx={redondear(x * 11)} cy={redondear(y * 11)} r={k % 2 ? 2 : 2.7} />)}</g>
  </>
), i * 33));

export const galletas = (m, c) => enCorro(m, (u, i) => a(u, 14, (
  <>
    <circle r="14" fill={c.borde} /><circle r="12.4" cy="-0.5" fill={c.masa} />
    <g fill={c.trozo}><circle cx="-5" cy="-4" r="2.2" /><circle cx="4" cy="-6" r="1.7" /><circle cx="5.5" cy="3" r="2.3" /><circle cx="-3" cy="5" r="1.9" /></g>
  </>
), i * 47));

export const onzas = (m, c) => enCorro(m, (u, i) => a(u, 12, (
  <>
    <rect x="-10.5" y="-9" width="21" height="19.5" rx="2.4" fill={c.borde} />
    <rect x="-10.5" y="-10.5" width="21" height="19" rx="2.4" fill={c.cara} />
    <rect x="-7" y="-7.2" width="14" height="12.4" rx="1.6" fill="none" stroke={c.luz} strokeWidth="1.8" />
  </>
), [-12, 9, -5, 16, 4, -18][i % 6]));

// ---------- Verdura y fruta en rodajas ----------

// Tomate, naranja, kiwi, pepino, zanahoria, plátano: la misma rodaja, con lo de dentro distinto.
const DENTRO = {
  tomate: (c) => (
    <>
      <circle r="11.4" fill={c.piel} /><circle r="9.6" fill={c.carne} />
      {serie(4, (i) => <g key={i} transform={`rotate(${i * 90 + 20})`}><path d="M1.6,1.6 Q7.5,0.6 7,5 Q5,8 1.6,1.6Z" fill={c.celda} /><circle cx="5" cy="3.9" r="0.9" fill={c.pepita} /></g>)}
    </>
  ),
  naranja: (c) => (
    <>
      <circle r="11.4" fill={c.borde} /><circle r="9.5" fill={c.gajo} />
      {serie(8, (i) => <path key={i} transform={`rotate(${i * 45})`} d="M0,-1.4 L3,-7.4 Q0,-9.2 -3,-7.4Z" fill={c.carne} stroke={c.carne} strokeWidth="0.9" strokeLinejoin="round" />)}
    </>
  ),
  kiwi: (c) => (
    <>
      <circle r="11.4" fill={c.borde} /><circle r="10.2" fill={c.carne} /><ellipse rx="3.6" ry="2.7" fill={c.centro} />
      {serie(10, (i) => <ellipse key={i} cx="0" cy="-5.6" rx="0.75" ry="1.5" transform={`rotate(${i * 36})`} fill={c.pepita} />)}
    </>
  ),
  calabacin: (c) => (
    <>
      <circle r="11.4" fill={c.borde} /><circle r="9.7" fill={c.carne} /><circle r="5.2" fill={c.centro} />
      {serie(6, (i) => <ellipse key={i} cx="0" cy="-3.6" rx="0.8" ry="1.5" transform={`rotate(${i * 60})`} fill={c.pepita} />)}
    </>
  ),
  zanahoria: (c) => <><circle r="11.4" fill={c.borde} /><circle r="9.9" fill={c.carne} /><circle r="4.4" fill={c.centro} /></>,
  platano: (c) => (
    <>
      <circle r="11.4" fill={c.borde} /><circle r="9.4" fill={c.carne} />
      <g fill={c.pepita}><circle cx="-2.4" cy="0.6" r="1.25" /><circle cx="2.2" cy="1.6" r="1.25" /><circle cx="0.4" cy="-2.6" r="1.25" /></g>
    </>
  ),
};
export const rodajas = (m, c, cual) => enCorro(m, (u, i) => a(u, 11.4, DENTRO[cual](c), i * 29));

// Aros de cebolla.
export const aros = ({ r }, c) => enCorro({ r, n: Math.max(3, Math.min(7, Math.round(r / 5))) }, (u, i) => a(u, 12, (
  <g fill="none">
    <ellipse rx="10.5" ry="9" stroke={c.tonos[i % 3]} strokeWidth="3.2" />
    <ellipse rx="7.4" ry="6.2" stroke={c.dentro} strokeWidth="2.6" />
    <ellipse rx="4.4" ry="3.5" stroke={c.tonos[(i + 1) % 3]} strokeWidth="1.8" />
  </g>
), i * 40));

// Gajos de manzana o de pera, con la piel por fuera: los del boceto.
export const gajos = (m, c) => enCorro(m, (u, i) => a(u, 13.5, (
  <>
    <path d="M-15,-7 Q0,-20 15,-7 Q13,12 0,13 Q-13,12 -15,-7Z" fill={c.piel} />
    <path d="M-11,-5 Q0,-13 11,-5 Q9,8 0,9 Q-9,8 -11,-5Z" fill={c.carne} />
    <g fill={c.pepita}><ellipse cx="-2.6" cy="0" rx="1.1" ry="1.9" transform="rotate(14 -2.6 0)" /><ellipse cx="2.6" cy="0" rx="1.1" ry="1.9" transform="rotate(-14 2.6 0)" /></g>
  </>
), [-18, 12, 34, -38, 6, -8, 26, -26][i % 8]));

// Medio aguacate, con su hueso.
export const aguacates = (m, c) => enCorro(m, (u, i) => a(u, 22, (
  <>
    <path d="M0,-23 Q8,-22 10,-10 Q19,-1 17,9 Q13,22 0,22 Q-13,22 -17,9 Q-19,-1 -10,-10 Q-8,-22 0,-23Z" fill={c.piel} />
    <path d="M0,-20 Q5.8,-19 7.6,-8.5 Q16,0 14.2,8.6 Q11,19 0,19 Q-11,19 -14.2,8.6 Q-16,0 -7.6,-8.5 Q-5.8,-19 0,-20Z" fill={c.carne} />
    <path d="M0,-16 Q3.4,-15 5,-6.5 Q12.4,0.6 11,8 Q8.4,15.6 0,15.6 Q-8.4,15.6 -11,8 Q-12.4,0.6 -5,-6.5 Q-3.4,-15 0,-16Z" fill={c.centro} />
    <circle cy="5.5" r="6.6" fill={c.hueso} />
    <path d="M-3.6,3.4 Q-2.6,0.8 0.2,0.6" stroke={c.luz} strokeWidth="1.8" fill="none" strokeLinecap="round" />
  </>
), i % 2 ? 24 : -18));

export const fresas = (m, c) => enCorro(m, (u, i) => a(Math.max(u, 7), 11, (
  <>
    <path d="M0,12 Q-11,4 -9.5,-4 Q-6,-9 0,-7.5 Q6,-9 9.5,-4 Q11,4 0,12Z" fill={c.carne} />
    <g fill={c.pepita}>{[[-5, -2], [0, 0], [5, -2], [-3, 4], [3, 4], [0, 7.5]].map(([x, y]) => <ellipse key={`${x},${y}`} cx={x} cy={y} rx="0.85" ry="1.3" />)}</g>
    <path d="M-7,-6 L-3,-7 L-3.5,-11 L0,-8 L3.5,-11 L3,-7 L7,-6 L2.5,-4 L0,-2 L-2.5,-4Z" fill={c.hoja} />
  </>
), [0, 40, -35, 75, -70, 20, -15, 55, -50][i % 9]));

export const setas = (m, c) => enCorro(m, (u, i) => a(Math.max(u, 8), 12, (
  <>
    <path d="M-3.4,0 L-4,11 Q0,13.5 4,11 L3.4,0Z" fill={c.carne} stroke={c.borde} strokeWidth="1.3" />
    <path d="M-12,1 Q-12,-11 0,-11.5 Q12,-11 12,1 Q6,4.5 0,3 Q-6,4.5 -12,1Z" fill={c.carne} stroke={c.borde} strokeWidth="1.5" />
    <path d="M-7,0 Q0,-5 7,0" stroke={c.laminas} strokeWidth="1.8" fill="none" strokeLinecap="round" />
  </>
), [-15, 30, -50, 60, 10, -30, 80, -75][i % 8]));

export const esparragos = ({ r, largo, n }, c) => serie(n, (i) => {
  const alto = Math.min(7, (r * 2) / n);
  return (
    <g key={i} transform={`translate(0 ${redondear((i - (n - 1) / 2) * alto * 1.15)}) rotate(${i % 2 ? -4 : 3}) scale(${redondear(((largo + r) / 38) * 100) / 100} ${redondear((alto / 6.4) * 100) / 100})`}>
      <rect x="-37" y="-3.1" width="58" height="6.2" rx="2.6" fill={c.tallo} />
      <path d="M19,-3.4 Q30,-5.5 38,0 Q30,5.5 19,3.4Z" fill={c.punta} />
      <path d="M-24,-2.4 l4,3 M-8,-2.4 l4,3 M7,-2.4 l4,3" stroke={c.marca} strokeWidth="1.5" strokeLinecap="round" />
    </g>
  );
});

// ---------- Picoteo ----------

export const nachos = ({ r }, c) => enCorro({ r, n: Math.max(3, Math.min(8, Math.round(r / 4.4))) }, (u, i) => a(u, 11, (
  <>
    <path d="M-10,7.5 L0,-9.5 L10,7.5Z" fill={c.borde} stroke={c.borde} strokeWidth="4" strokeLinejoin="round" />
    <path d="M-8.6,6.2 L0,-8 L8.6,6.2Z" fill={c.masa} stroke={c.masa} strokeWidth="2" strokeLinejoin="round" />
    <g fill={c.punto}><circle cx="-3" cy="3" r="1" /><circle cx="2.6" cy="0" r="1" /><circle cx="0.6" cy="5" r="0.8" /></g>
  </>
), i * 52));

// Frutos secos: cada uno con su forma, a puñados. Con más gramos, más.
const FRUTO = {
  anacardos: (c) => <><path d="M-6,-3 Q0,-9 6,-3 Q8,3 3,4.5 Q2,-1 -2,0 Q-7,2 -6,-3Z" fill={c.carne} stroke={c.borde} strokeWidth="1.4" strokeLinejoin="round" /></>,
  pistachos: (c) => <><ellipse rx="7" ry="5" fill={c.cascara} stroke={c.borde} strokeWidth="1.2" /><path d="M-5.6,-1 Q0,-4.4 5.8,-1 Q0,2.4 -5.6,-1Z" fill={c.grano} /></>,
  frutosSecos: (c) => <><path d="M-7.5,0 Q-3,-5.6 3,-4.4 Q7,-2.6 8,0 Q7,2.6 3,4.4 Q-3,5.6 -7.5,0Z" fill={c.carne} stroke={c.borde} strokeWidth="1.1" /><path d="M-4,0 H4.5 M-2.5,-2 H3.5 M-2.5,2 H3.5" stroke={c.raya} strokeWidth="0.8" strokeLinecap="round" /></>,
  aceitunas: (c) => <><ellipse rx="6.4" ry="5.2" fill={c.carne} stroke={c.borde} strokeWidth="1.2" /><circle cx="4" r="1.9" fill={c.hueco} /></>,
};
export const punado = ({ r }, c, cual) => {
  const n = Math.max(3, Math.round((r * r) / 32));
  return serie(n, (i) => {
    const lejos = (r - 5) * Math.sqrt((i + 0.4) / n);
    return <g key={i} transform={`translate(${redondear(Math.cos(i * 2.4) * lejos)} ${redondear(Math.sin(i * 2.4) * lejos * 0.9)}) rotate(${i * 71})`}>{FRUTO[cual](c)}</g>;
  });
};

export const mantequilla = ({ r }, c) => a(r, 11, (
  <g transform="rotate(-10)">
    <rect x="-11" y="-5" width="22" height="14" rx="2.4" fill={c.borde} /><rect x="-10" y="-4" width="20" height="11.5" rx="2" fill={c.canto} /><rect x="-10" y="-8" width="20" height="11.5" rx="2" fill={c.cara} />
  </g>
));
