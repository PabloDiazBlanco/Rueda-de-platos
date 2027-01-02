// ---------- ui/cuerpo/andando.jsx ----------
// El muñeco de cada persona, andando de lado: el que avanza por el camino de Pasos. El de siempre (ui/avatar/) mira de frente y no se puede girar, así que
// este es otro dibujo, con sus mismas opciones (logica/avatar.js) y sus mismos colores (ui/avatar/tema.js). Una opción nueva del avatar necesita aquí la suya.
//
// Se dibuja en 72 × 100, mirando a la derecha y con los pies en 96. La cabeza es un círculo de 15 con el centro en (38, 24).
import React from "react";
import { esElDeAntes } from "avatar";
import { DETALLE, DE_ANTES, PECAS, PIEL, ROPA, fuerzaDelRapado, tonoDePelo } from "../avatar/tema.js";

const X = 38, Y = 24;

// ---------- El pelo ----------
// Cada corte son varios trazos, unos encima de otros. Los rizos van juntos en uno, que son muchas bolas, pero no con la forma lisa de debajo: al juntarlos
// quedarían huecos donde se pisan, porque no todos los contornos giran hacia el mismo lado.
const n = (v) => Math.round(v * 100) / 100;
const bola = ([x, y, r]) => `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;
const bolas = (lista) => lista.map(bola).join("");
const RIZOS = { ondulado: 2.9, rizado: 4.5, afro: 6.1 };

// Los rizos siguen la cabeza desde la frente hasta la nuca (los grados, desde la derecha y hacia arriba).
function corona(r, desde = 42, hasta = 214, radio = 13 + r * 0.55) {
  const cuantos = Math.round(((hasta - desde) * 0.26) / r) + 1;
  return Array.from({ length: cuantos }, (_, i) => {
    const a = ((desde + ((hasta - desde) * i) / (cuantos - 1)) * Math.PI) / 180;
    return [X + Math.cos(a) * radio, Y - Math.sin(a) * radio, r];
  });
}
const RAPADO = "M51 17.5A15 15 0 1 0 26.5 33.6Q31.5 31 31.5 26Q33 20 39 18.5Q46 18.5 51 17.5Z";
const CASQUETE = "M52.8 19Q50 7.4 38 7.4Q21.8 7.8 21.4 25Q21.6 32.6 26.5 36.4Q31.6 33 31.4 27Q32.4 20.6 38.5 17.6Q46 20 52.8 19Z";
const casquete = (r) => (r ? [CASQUETE, bolas(corona(r))] : [CASQUETE]);

// Lo que cae por la espalda, hasta `y`.
function caida(y, r) {
  const lisa = `M23.5 15Q17 27 18.4 ${y}Q24 ${y + 4} 30.5 ${y}Q33 38 32 26Z`;
  if (!r) return [lisa];
  const filas = Array.from({ length: Math.ceil((y - 26) / r) + 1 }, (_, i) => 26 + i * r);
  return [lisa, bolas(filas.flatMap((alto, i) => [[20.5 - (i % 2), alto, r], [26.5 + (i % 2), alto, r]]))];
}
const COLETA = "M25 13.5Q10.5 12 9 26Q8.2 34.5 14 39.5Q14.6 29 25 22Z";
const CRESTA = {
  liso: "M50.5 15L53 4.5L46.5 7.5L43-2.5L38 4.5L31-2L29.5 7L20.5 4.5L23.4 18.5Q36 9.5 50.5 15Z",
  ondulado: "M50.5 15Q55 9 51.5 4.5Q49.5 7.5 46.8 6.5Q48 1 42.5-2.5Q42 2.5 38.5 3.5Q37-1 31.5-1.5Q32.5 4 29.5 6Q25.5 3 20.5 5.5Q21 12 23.4 18.5Q36 9.5 50.5 15Z",
};
const PEINADOS = {
  rapado: () => ({ pelo: [RAPADO], dejaVerLaPiel: true }),
  corto: (r) => ({ pelo: casquete(r) }),
  "media-melena": (r) => ({ pelo: [...caida(43, r), ...casquete(r)] }),
  melena: (r) => ({ pelo: [...caida(56, r), ...casquete(r)] }),
  coleta: (r) => ({ pelo: [...casquete(r), COLETA, r ? bolas([[18.5, 14, r + 0.6], [13.4, 18.5, r + 0.8], [11.4, 25, r + 0.6], [12.6, 31.5, r]]) : ""], goma: [21, 13, 4, 8] }),
  mono: (r) => ({ pelo: [...casquete(r), r ? bolas([[25, 4, 6.4], [20, 6.6, r], [29.5, 2.6, r], [22.6, 0, r * 0.9], [27.6, -2, r * 0.9]]) : bola([25, 4, 7.6])], goma: [22.5, 8.6, 9, 3] }),
  trenzas: (r) => ({ pelo: [...casquete(r), bolas([[26, 35.5, 4.4], [24.6, 42, 4.2], [24.2, 48.4, 3.9], [24.8, 54.6, 3]])], goma: [21.4, 51, 6, 2.2] }),
  cresta: (r, tipo) => ({ pelo: [CRESTA[tipo] || bolas([...corona(r * 0.9, 42, 156, 16.5), ...corona(r * 0.9, 56, 140, 21.5)])] }),
};

function Pelo({ corte, tipo, color, goma, opacidad }) {
  const peinado = PEINADOS[corte](RIZOS[tipo] || 0, tipo);
  const [x, y, ancho, alto] = peinado.goma || [];
  return (
    <>
      {peinado.pelo.map((d, i) => <path key={i} d={d} fill={color} opacity={peinado.dejaVerLaPiel ? opacidad : undefined} />)}
      {peinado.goma && <rect x={x} y={y} width={ancho} height={alto} rx={Math.min(ancho, alto) / 2} fill={goma} />}
    </>
  );
}

// ---------- La cara ----------
function Cara({ cara, colorPelo, piel, pelo, mofletes }) {
  const lleva = (cosa) => cara.includes(cosa), C = DETALLE;
  const boca = lleva("barba") && ["negro", "castano-oscuro"].includes(colorPelo) ? C.bocaClara : C.tinta;
  return (
    <>
      {lleva("barba") && <path d="M26.2 32.6Q31.5 27.5 37.5 30Q44 27.5 52.4 28.2Q51.4 39.4 39 39.6Q29.5 39.6 26.2 32.6Z" fill={pelo} />}
      <circle cx="40.5" cy="29.5" r="2.7" fill={mofletes || C.colorete} opacity={mofletes ? 0.55 : lleva("colorete") ? 0.8 : 0.25} />
      {lleva("pecas") && [[38.8, 28.6], [41, 27.6], [40, 30.6], [42.6, 29.8]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="0.6" fill={PECAS[piel]} />)}
      {lleva("sombra") && <ellipse cx="45.4" cy="22.2" rx="3.4" ry="2.6" fill={C.sombra} opacity="0.75" />}
      <circle cx="45.4" cy="24" r="2.1" fill={C.tinta} />
      <circle cx="46.1" cy="23.3" r="0.7" fill={C.brillo} />
      {lleva("raya") && <path d="M42.4 22.2Q45 20 48.8 21.4" stroke={C.raya} strokeWidth="1.2" fill="none" strokeLinecap="round" />}
      {lleva("labios") ? <path d="M43.6 32.6Q46 30.6 47.6 31.6Q49 30.6 50.2 31.8Q48 36 43.6 32.6Z" fill={C.labios} /> : <path d="M43 32.4q4 2 6.4-1" stroke={boca} strokeWidth="1.7" fill="none" strokeLinecap="round" />}
      {lleva("bigote") && <path d="M41.6 31Q45.4 27.4 51.8 29.8Q47 31.6 41.6 31Z" fill={pelo} />}
      {lleva("gafas") && <path d="M40.4 24H32.6M50.4 24a5 5 0 1 1-10 0a5 5 0 1 1 10 0" stroke={C.montura} strokeWidth="1.5" fill={C.cristal} fillOpacity="0.2" />}
    </>
  );
}

// ---------- La ropa ----------
const MANGA = { camiseta: "corta", sudadera: "larga", tirantes: "ninguna", chaqueta: "larga" };
const TORSO = { x: 23, y: 40, width: 24, height: 29, rx: 11 };
const trazoDe = (ancho) => ({ strokeWidth: ancho, fill: "none", strokeLinecap: "round", strokeLinejoin: "round" });

// El brazo de delante, un poco más claro que el cuerpo, y el de detrás, un poco más oscuro: sin eso, con manga larga, se perderían encima.
function Brazo({ trazo, hombro, mano: [x, y], manga, piel, color, luz }) {
  return (
    <>
      <path d={trazo} stroke={manga === "larga" ? color : piel} {...trazoDe(7.5)} />
      {manga === "corta" && <path d={hombro} stroke={color} {...trazoDe(8)} />}
      {manga !== "ninguna" && <path d={manga === "larga" ? trazo : hombro} stroke={luz ? DETALLE.costura : DETALLE.pliegue} strokeOpacity={luz ? 0.1 : 0.16} {...trazoDe(manga === "larga" ? 7.5 : 8)} />}
      <circle cx={x} cy={y} r="4" fill={piel} />
    </>
  );
}
function Prenda({ ropa, color, piel, cuello }) {
  const costura = { stroke: cuello || DETALLE.costura, strokeOpacity: cuello ? 1 : 0.75, fill: "none", strokeLinecap: "round" };
  if (ropa === "tirantes") return <path d="M28 41.5Q35 38.5 44.5 42.5Q43 50.5 37.5 50.5Q31 50.5 28 41.5Z" fill={piel} />;
  if (ropa === "chaqueta") return <path d="M34 41.5L42 46.5L46 42.5M42 46.5Q43.6 57 42.4 68" {...costura} strokeWidth="1.5" />;
  if (ropa === "camiseta") return <path d="M32.5 41.5Q39 46.5 45 42.4" {...costura} strokeWidth="2" />;
  // La capucha cae por la espalda.
  return <><path d="M24.5 46Q21 38.5 29 39Q35 42.5 44 42" stroke={color} {...trazoDe(4)} fill={color} /><path d="M24.5 46Q21 38.5 29 39Q35 42.5 44 42" stroke={DETALLE.pliegue} strokeOpacity="0.2" {...trazoDe(4)} /></>;
}

// Lo que no es de ahora: el muñeco de antes lleva manga larga, su cuello y sus colores (ui/avatar/de-antes.jsx).
function vestir(aspecto) {
  if (esElDeAntes(aspecto)) return { piel: DE_ANTES.piel, pelo: DE_ANTES.pelo, color: DE_ANTES.camiseta, manga: "larga", cuello: DE_ANTES.cuello, pantalon: DE_ANTES.pantalon, mofletes: DE_ANTES.mofletes };
  return { piel: PIEL[aspecto.piel], pelo: tonoDePelo(aspecto.colorPelo, aspecto.piel), color: ROPA[aspecto.colorRopa], manga: MANGA[aspecto.ropa], pantalon: DETALLE.pantalon };
}

// `aspecto`: el que da `aspectoPuesto`. No dice nada a un lector de pantalla: lo que cuenta el dibujo está escrito debajo.
export function Andando({ aspecto, alto }) {
  const { piel, pelo, color, manga, cuello, pantalon, mofletes } = vestir(aspecto);
  const brazo = { manga, piel, color };
  return (
    <svg width={alto * 0.72} height={alto} viewBox="0 0 72 100" aria-hidden="true" style={{ display: "block", overflow: "visible" }}>
      <ellipse cx="36" cy="96" rx="24" ry="3.5" fill={DETALLE.suelo} opacity="0.18" />
      <path d="M33 64 24 78 14 86" stroke={pantalon} {...trazoDe(9)} />
      <path d="M33 64 24 78 14 86" stroke={DETALLE.pliegue} strokeOpacity="0.18" {...trazoDe(9)} />
      <path d="M8 80l10 9" stroke={DETALLE.zapatilla} {...trazoDe(8)} />
      <Brazo trazo="M29 48 20 60" hombro="M29 48 25.6 52.6" mano={[19, 62]} {...brazo} />
      <path d="M36 64l10 12 3 14" stroke={pantalon} {...trazoDe(9)} />
      <path d="M48 93h11" stroke={DETALLE.zapatilla} {...trazoDe(8)} />
      <rect {...TORSO} fill={color} />
      <Prenda ropa={aspecto.ropa} color={color} piel={piel} cuello={cuello} />
      <Brazo trazo="M35 48 43 58 52 55" hombro="M35 48 39 53" mano={[54, 54]} luz {...brazo} />
      <circle cx={X} cy={Y} r="15" fill={piel} />
      <Pelo corte={aspecto.corte} tipo={aspecto.tipo} color={pelo} goma={DETALLE.goma} opacidad={fuerzaDelRapado(aspecto.colorPelo, aspecto.piel)} />
      <circle cx="33" cy="26.5" r="2.9" fill={piel} />
      <circle cx="33" cy="26.5" r="1.4" fill={DETALLE.pliegue} opacity="0.14" />
      <Cara cara={aspecto.cara} colorPelo={aspecto.colorPelo} piel={aspecto.piel} pelo={pelo} mofletes={mofletes} />
    </svg>
  );
}
