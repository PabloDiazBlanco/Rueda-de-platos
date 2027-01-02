// ---------- ui/servido/piezas.jsx ----------
// El dibujo de cada pieza servida: qué forma lleva y con qué colores. Las claves son las de PIEZAS (logica/servido.js), que decide cuál toca
// a cada alimento; validacion/ comprueba que no falte ni sobre ninguna. Una pieza nueva: su entrada allí, sus colores en tema.js y su línea aquí.
import React from "react";
import { COMIDA as C } from "./tema.js";
import { bolitas, crema, granos, hojas, macarrones, migas, nido, noquis, palitos, puntos, ramilletes, redondear, serie, trozos } from "./montones.jsx";
import {
  aguacates, aros, bollos, esparragos, filete, fresas, gajos, galletas, gambas, hamburguesas, huevos, lomo, lonchas, mantequilla, nachos, onzas,
  punado, quesos, rebanadas, rodajas, rodajasDeEmbutido, salchichas, sardinas, setas, tirasDePollo, tortilla, tortitas, tostadas,
} from "./sueltos.jsx";
import { Cuenco, Taza, Vaso } from "./vajilla.jsx";

// Un poco de varias cosas, para lo que es una mezcla (una menestra, una macedonia): cada parte en su rincón.
const mezcla = (r, partes) => partes.map(([x, y, tamano, pintar], i) => <g key={i} transform={`translate(${redondear(x * r)} ${redondear(y * r)})`}>{pintar(r * tamano)}</g>);

// ---------- Lo que va por encima ----------

// El aceite, en gotas por el plato: las del boceto.
const GOTAS = [[0, 6, 3.4], [8, 0, 2.2], [-58, 16, 2.6], [46, 16, 3], [54, 8, 1.8], [-20, 50, 2.4], [30, -50, 2.2], [-46, -40, 2]];
const gotas = ({ r }, c) => GOTAS.slice(0, Math.max(3, Math.round(r / 7.5))).map(([x, y, t]) => (
  <g key={`${x},${y}`}><circle cx={x} cy={y} r={t} fill={c.gota} opacity="0.85" /><circle cx={x - t * 0.3} cy={y - t * 0.3} r={t * 0.3} fill={c.luz} /></g>
));

const rallado = ({ r }, c) => puntos(Math.max(8, Math.round((r * r) / 16)), r, 0.84).map(({ i, x, y }) => (
  <path key={i} transform={`translate(${x} ${y}) rotate(${i * 59})`} d="M-5.5,0 Q0,-2.4 5.5,0.6" fill="none" stroke={c.tonos[i % 3]} strokeWidth="2.7" strokeLinecap="round" style={{ filter: `drop-shadow(0 0.6px 0 ${c.borde})` }} />
));

const espolvoreado = ({ r }, c, t) => puntos(Math.round(r * 1.1), r, 0.9).map(({ i, x, y }) => (
  <ellipse key={i} cx={x} cy={y} rx={t * (i % 3 ? 1 : 1.4)} ry={t * 0.8} transform={`rotate(${i * 37} ${x} ${y})`} fill={c.tonos[i % 3]} opacity="0.9" />
));

// ---------- Cada pieza ----------
export const DIBUJOS_SERVIDOS = {
  pollo: (m) => tirasDePollo(m, C.pollo),
  filete: (m) => filete(m, C.filete),
  hamburguesa: (m) => hamburguesas(m, C.hamburguesa),
  hamburguesaClara: (m) => hamburguesas(m, C.hamburguesaClara),
  picada: (m) => migas(m, C.picada),
  picadaClara: (m) => migas(m, C.picadaClara),
  salmon: (m) => lomo(m, C.salmon),
  pescado: (m) => lomo(m, C.pescado),
  atun: (m) => migas(m, C.atun, { t: 8.5 }),
  sardinas: (m) => sardinas(m, C.sardinas),
  gambas: (m) => gambas(m, C.gambas),
  huevo: (m) => huevos(m, C.huevo),
  tortilla: (m) => tortilla(m, C.tortilla),
  salchicha: (m) => salchichas(m, C.salchicha),
  tofu: (m) => trozos(m, C.tofu, { ancho: 9.5, alto: 8.5, redondez: 2.4 }),
  fiambre: (m) => lonchas(m, C.fiambre),
  jamon: (m) => lonchas(m, C.jamon),
  embutido: (m) => rodajasDeEmbutido(m, C.embutido),
  queso: (m) => quesos(m, C.queso),
  quesoRallado: (m) => rallado(m, C.quesoRallado),

  arroz: (m) => granos(m, C.arroz),
  granoDorado: (m) => granos(m, C.granoDorado),
  pasta: (m) => macarrones(m, C.pasta),
  espaguetis: (m) => nido(m, C.espaguetis),
  gnocchi: (m) => noquis(m, C.gnocchi),
  patata: (m) => trozos(m, C.patata),
  boniato: (m) => trozos(m, C.boniato, { ancho: 11, alto: 8.5, redondez: 4 }),
  patatasFritas: (m) => palitos(m, C.patatasFritas, { ancho: 5.6, luz: C.patatasFritas.luz, n: Math.round(m.r / 2.3) }),
  garbanzos: (m) => bolitas(m, C.garbanzos, { t: 5.2, ovalo: 0.92 }),
  alubias: (m) => bolitas(m, C.alubias, { t: 6.4, ovalo: 0.62 }),
  lentejas: (m) => bolitas(m, C.lentejas, { t: 4, ovalo: 0.72 }),
  tostada: (m) => tostadas(m, C.tostada),
  bollo: (m) => bollos(m, C.bollo),
  barra: (m) => rebanadas(m, C.barra),
  tortitas: (m) => tortitas(m, C.tortitas),
  cereales: (m) => bolitas(m, C.cereales, { t: 5.6 }),
  cerealesClaros: (m) => bolitas(m, C.cerealesClaros, { t: 5.4, ovalo: 0.6 }),

  ensalada: (m) => hojas(m, C.hojas, C.tomate),
  espinacas: (m) => hojas(m, C.hojasOscuras),
  tomate: (m) => rodajas(m, C.tomate, "tomate"),
  pimiento: (m) => palitos(m, C.pimiento, { ancho: 7, curva: -16, n: Math.max(3, Math.round(m.r / 5)) }),
  cebolla: (m) => aros(m, C.cebolla),
  zanahoria: (m) => rodajas(m, C.zanahoria, "zanahoria"),
  calabacin: (m) => rodajas(m, C.calabacin, "calabacin"),
  brocoli: (m) => ramilletes(m, C.brocoli),
  judiasVerdes: (m) => palitos(m, C.judiasVerdes, { ancho: 5.4, curva: 6 }),
  esparragos: (m) => esparragos(m, C.esparragos),
  setas: (m) => setas(m, C.setas),
  guisantes: (m) => bolitas(m, C.guisantes, { t: 4.6 }),
  maiz: (m) => bolitas(m, C.maiz, { t: 3.8, ovalo: 0.85 }),
  verduras: ({ r }) => mezcla(r, [
    [-0.42, -0.3, 0.58, (k) => ramilletes({ r: k }, C.brocoli)],
    [0.46, -0.26, 0.5, (k) => rodajas({ r: k, n: 4 }, C.zanahoria, "zanahoria")],
    [0.04, 0.46, 0.5, (k) => bolitas({ r: k }, C.guisantes, { t: 4.6 })],
  ]),
  aguacate: (m) => aguacates(m, C.aguacate),
  pure: (m) => crema(m, C.pure),
  pureClaro: (m) => crema(m, C.pureClaro),
  sopa: (m) => <Cuenco pieza="sopa" r={m.r} />,
  gazpacho: (m) => <Cuenco pieza="gazpacho" r={m.r} />,

  manzana: (m) => gajos(m, C.manzana),
  pera: (m) => gajos(m, C.pera),
  platano: (m) => rodajas(m, C.platano, "platano"),
  naranja: (m) => rodajas(m, C.naranja, "naranja"),
  kiwi: (m) => rodajas(m, C.kiwi, "kiwi"),
  fresas: (m) => fresas(m, C.fresas),
  uvas: (m) => bolitas(m, C.uvas, { t: 6.4 }),
  arandanos: (m) => bolitas(m, C.arandanos, { t: 4.8 }),
  sandia: (m) => trozos(m, C.sandia, { ancho: 9.5, alto: 8.5, redondez: 2.6 }),
  melon: (m) => trozos(m, C.melon, { ancho: 9.5, alto: 8.5, redondez: 3 }),
  fruta: ({ r }) => mezcla(r, [
    [-0.42, -0.3, 0.56, (k) => rodajas({ r: k, n: 3 }, C.platano, "platano")],
    [0.44, -0.28, 0.54, (k) => fresas({ r: k, n: 3 }, C.fresas)],
    [0.02, 0.44, 0.52, (k) => rodajas({ r: k, n: 2 }, C.kiwi, "kiwi")],
  ]),

  yogur: (m) => crema(m, C.yogur),
  cottage: (m) => migas(m, C.cottage, { t: 6 }),
  leche: (m) => <Vaso pieza="leche" r={m.r} />,
  cafe: (m) => <Taza pieza="cafe" r={m.r} />,
  infusion: (m) => <Taza pieza="infusion" r={m.r} />,
  zumo: (m) => <Vaso pieza="zumo" r={m.r} />,
  agua: (m) => <Vaso pieza="agua" r={m.r} />,
  cerveza: (m) => <Vaso pieza="cerveza" r={m.r} />,
  vino: (m) => <Vaso pieza="vino" r={m.r} />,

  aceite: (m) => gotas(m, C.aceite),
  semillas: (m) => espolvoreado(m, C.semillas, 1.6),
  polvo: (m) => espolvoreado(m, C.polvo, 1.3),
  mantequilla: (m) => mantequilla(m, C.mantequilla),
  anacardos: (m) => punado(m, C.anacardos, "anacardos"),
  pistachos: (m) => punado(m, C.pistachos, "pistachos"),
  frutosSecos: (m) => punado(m, C.frutosSecos, "frutosSecos"),
  aceitunas: (m) => punado(m, C.aceitunas, "aceitunas"),
  chocolate: (m) => onzas(m, C.chocolate),
  galletas: (m) => galletas(m, C.galletas),
  nachos: (m) => nachos(m, C.nachos),
  guacamole: (m) => crema(m, C.guacamole),
  hummus: (m) => crema(m, C.hummus),
  salsa: (m) => crema(m, C.salsa),
  salsaClara: (m) => crema(m, C.salsaClara),
  miel: (m) => crema(m, C.miel),
  mermelada: (m) => crema(m, C.mermelada),
  cremaDeCacahuete: (m) => crema(m, C.cremaDeCacahuete),

  // Sin saber qué es: un montoncito neutro con una hoja, que dice «comida» sin decir cuál.
  generico: (m) => (
    <>
      {migas(m, C.generico, { t: 8 })}
      {serie(2, (i) => <path key={i} transform={`translate(${i * 7 - 3} ${-m.r * 0.3}) rotate(${i * 70 - 50})`} d="M0,0 Q5,-9 0,-15 Q-5,-9 0,0Z" fill={C.generico.hoja} />)}
    </>
  ),
};

// Una pieza en su sitio. En un plato llano, lo que es una salsa va en su cuenquito.
export function PiezaServida({ pieza, x, y, r, largo = 0, n = 1, enCuenco = false }) {
  const dibujo = DIBUJOS_SERVIDOS[pieza] || DIBUJOS_SERVIDOS.generico;
  return <g transform={`translate(${x} ${y})`}>{enCuenco ? <Cuenco pieza={pieza} r={r} /> : dibujo({ r, largo, n })}</g>;
}
