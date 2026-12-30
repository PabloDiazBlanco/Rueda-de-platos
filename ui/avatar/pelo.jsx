// ---------- ui/avatar/pelo.jsx ----------
// Los peinados del muñeco: ocho cortes por cuatro tipos de pelo (logica/avatar.js). Cada uno son dos trazos, lo que va por detrás de la cabeza y lo que va
// por delante, y la goma. Los dibujos son los del boceto; el moño, la coleta y la cresta ondulados, y la cresta rizada y la afro, están rehechos, porque allí
// salían bolas sueltas que no parecían pelo.
//
// Con rizos el pelo son muchas bolas (hasta treinta), pero van juntas en un solo trazo: el muñeco se mueve en cada fotograma del gimnasio, y así el navegador
// lleva dos piezas y no treinta. Para que al juntarlas no queden huecos donde se pisan, **todos los contornos van en el sentido de las agujas del reloj**.
import React from "react";
import { DETALLE, fuerzaDelRapado } from "./tema.js";

// ---------- Las piezas de un trazo ----------
const n = (v) => Math.round(v * 100) / 100;
const bola = ([x, y, r]) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 1 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 1 ${n(-2 * r)} 0Z`;
const bolas = (lista) => lista.map(bola).join("");
const caja = (x, y, ancho, alto) => `M${n(x)} ${n(y)}h${n(ancho)}v${n(alto)}h${n(-ancho)}Z`;
const enGrados = (grados, radio, cy) => [Math.cos((grados * Math.PI) / 180) * radio, cy - Math.sin((grados * Math.PI) / 180) * radio];
const aLosDosLados = (lista) => [-1, 1].flatMap((lado) => lista.map(([x, y, r]) => [lado * x, y, r]));

// ---------- Los tipos ----------
// Cómo de grandes son los rizos, y desde qué altura asoman también por delante: los pequeños, solo arriba del todo, o saldría un bulto suelto en la frente.
// Con el pelo liso no hay ninguno.
const RIZOS = { ondulado: { r: 1.7, asoma: -35 }, rizado: { r: 2.6, asoma: -34 }, afro: { r: 3.5, asoma: -34 } };

// La cabeza es un círculo de 8,6 con el centro en -30 (muneco.jsx): los rizos van alrededor, de una oreja a la otra.
function corona(r) {
  const cuantos = Math.round(20 / r) + 2;
  return Array.from({ length: cuantos }, (_, i) => [...enGrados(4 + (172 * i) / (cuantos - 1), 8.3 + r * 0.45, -30), r]);
}
function rizosDeDelante({ r, asoma }) {
  const arriba = corona(r).filter(([, y]) => y < asoma).map(([x, y]) => [x * 0.93, y + 0.7, r * 0.85]);
  const flequillo = r > 2 ? [-5.2, -2, 1.5, 4.8].map((x, i) => [x, -35.7 + (i % 2) * 0.5, r * 0.55]) : [];
  return bolas([...arriba, ...flequillo]);
}

// ---------- Los cortes ----------
const FLEQUILLO_RECTO = "M-8.9-30.3Q-9.5-39.8 0-39.9Q9.5-39.8 8.9-30.3Q7.2-34.9 1-34.8Q-5-34.9-8.9-30.3Z";
const FLEQUILLO_DE_LADO = "M-8.9-29.8Q-9.7-39.8 0-39.9Q9.7-39.8 8.9-29.8Q8-35 3-35.2Q-1-33.4-5-35Q-8-34-8.9-29.8Z";

// El pelo que tapa la cabeza, que llevan todos menos el rapado y la cresta.
function casquete(flequillo, rizo) {
  return rizo ? { detras: bolas(corona(rizo.r)), delante: flequillo + rizosDeDelante(rizo) } : { detras: "", delante: flequillo };
}

// La melena, larga hasta `y`: lisa, dos caídas rectas; con rizos, una fila de bolas a cada lado y el relleno de en medio.
function caida(y, tipo, rizo) {
  if (!rizo) return `M-9.9-31Q-10.8-41 0-41Q10.8-41 9.9-31L10.7 ${y}Q8 ${y + 2.5} 5 ${y}L-5 ${y}Q-8 ${y + 2.5}-10.7 ${y}Z`;
  const x = 9.3 + rizo.r * 0.35 + (tipo === "afro" ? 1.2 : 0), paso = rizo.r * 1.05;
  const lado = Array.from({ length: Math.floor((y + 31) / paso) + 1 }, (_, i) => [x, -31 + i * paso, paso]);
  return caja(-9.5, -33, 19, y + 34) + bolas(aLosDosLados(lado));
}

const COLETA = {
  liso: "M7.4-35Q15.5-34 13.8-24.5Q12.6-20 9.4-22Q11.4-28 7.6-30.6Z",
  ondulado: "M7.4-35.2Q12.2-37 13.2-33.4Q16.2-31.6 14.4-28.8Q16-25.8 13.2-23.8Q11.6-20.6 9-22.2Q11-24 10-26.2Q11.6-28.4 9.8-30Q8.6-30 7.6-30.6Z",
};
const mechonDeColeta = (r) => bolas([[10, -34.5, r + 0.3], [12.7, -32, r + 0.4], [13.7, -28.3, r + 0.3], [13, -24.7, r]]);

const MONO = {
  liso: bola([0, -42.6, 4.4]),
  ondulado: bolas([[0, -42.8, 3.8], ...[-15, 20, 55, 90, 125, 160, 195].map((grados) => [...enGrados(grados, 3.2, -42.8), 1.7])]),
};
const monoDeRizos = (r) => bolas([[0, -43.5, 3.4], [-3, -42.3, r], [3, -42.3, r], [-1.7, -45.5, r * 0.9], [1.8, -45.5, r * 0.9]]);

const TRENZAS = bolas(aLosDosLados([[9.8, -27.5, 2.5], [10.5, -23.8, 2.4], [10.5, -20.2, 2.2], [10.3, -17, 1.7]]));

const CRESTA = {
  liso: "M-4.5-37.2L-3.8-44.5L-1.3-41L0-46L1.3-41L3.8-44.5L4.5-37.2Q0-35.3-4.5-37.2Z",
  ondulado: "M-4.8-37Q-7-40.4-4.6-43Q-4-41.6-2.8-41.8Q-3.2-45.6 0.6-46.6Q0.2-44.2 1.4-43.2Q3.4-43.4 4.2-45Q6.8-41.6 4.8-37Q0-35.2-4.8-37Z",
  rizado: bolas([[-3.3, -38.4, 2.4], [0, -38, 2.4], [3.3, -38.4, 2.4], [-2.7, -41.7, 2.5], [2.7, -41.7, 2.5], [0, -41.6, 2.4], [0, -44.3, 2.4]]),
  afro: bolas([[-4, -38.4, 3.1], [0, -38.2, 3.1], [4, -38.4, 3.1], [-3.7, -42.2, 3.4], [3.7, -42.2, 3.4], [0, -42.6, 3.2], [0, -45.6, 3.3]]),
};

const goma = (x, y, ancho, alto) => ({ x, y, width: ancho, height: alto, rx: Math.min(ancho, alto) / 2 });

// Cada corte: con el tipo y sus rizos, lo que va detrás, lo que va delante y las gomas.
const CORTES = {
  // Sigue el borde de la cabeza y deja ver la piel (cuánta, en tema.js, «El rapado»): pelo de unos milímetros.
  rapado: () => ({ detras: "", delante: "M-8.57-30.7A8.6 8.6 0 0 1 8.57-30.7Q6-35.8 0-35.8Q-6-35.8-8.57-30.7Z", dejaVerLaPiel: true }),
  corto: (tipo, rizo) => casquete(FLEQUILLO_RECTO, rizo),
  "media-melena": (tipo, rizo) => conDetras(casquete(FLEQUILLO_DE_LADO, rizo), caida(-20.5, tipo, rizo)),
  melena: (tipo, rizo) => conDetras(casquete(FLEQUILLO_DE_LADO, rizo), caida(-13.5, tipo, rizo)),
  coleta: (tipo, rizo) => conDetras(casquete(FLEQUILLO_DE_LADO, rizo), COLETA[tipo] || mechonDeColeta(rizo.r), [goma(7, -36, 3, 4)]),
  mono: (tipo, rizo) => conDetras(casquete(FLEQUILLO_DE_LADO, rizo), MONO[tipo] || monoDeRizos(rizo.r), [goma(-3, -40.6, 6, 1.7)]),
  // Una trenza es igual con cualquier pelo: el tipo se ve arriba.
  trenzas: (tipo, rizo) => conDetras(casquete(FLEQUILLO_RECTO, rizo), TRENZAS, [goma(-11.9, -18.7, 3, 1.2), goma(8.9, -18.7, 3, 1.2)]),
  cresta: (tipo) => ({ detras: "", delante: CRESTA[tipo] }),
};
function conDetras(peinado, mas, gomas) {
  return { ...peinado, detras: peinado.detras + mas, gomas };
}

// Se calcula una vez cada peinado: la pantalla para elegirlo los enseña todos a la vez, y se vuelve a pintar con cada toque.
const hechos = new Map();
export function peinadoDe(corte, tipo) {
  const clave = `${corte} ${tipo}`;
  if (!hechos.has(clave)) hechos.set(clave, CORTES[corte](tipo, RIZOS[tipo]));
  return hechos.get(clave);
}

export const PeloDeDetras = ({ peinado, tono }) => (peinado.detras ? <path d={peinado.detras} fill={tono} /> : null);

export const PeloDeDelante = ({ peinado, tono, colorPelo, piel }) => (
  <>
    <path d={peinado.delante} fill={tono} opacity={peinado.dejaVerLaPiel ? fuerzaDelRapado(colorPelo, piel) : undefined} />
    {(peinado.gomas || []).map((medidas) => <rect key={medidas.x} {...medidas} fill={DETALLE.goma} />)}
  </>
);
