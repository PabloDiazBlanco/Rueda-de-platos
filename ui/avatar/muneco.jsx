// ---------- ui/avatar/muneco.jsx ----------
// El muñeco de cada persona: el cuerpo y el orden de las capas. Qué opciones hay y cuál toca pintar, en logica/avatar.js; el pelo, la cara y la ropa, en sus
// archivos de esta carpeta.
//
// Se dibuja con los pies en (0, 0), en unidades del plano del gimnasio (unas 40 de alto, más lo que levante el pelo). El mapa (ui/entreno/gimnasio.jsx) lo
// hace andar sin pasar por React: busca dentro `data-pierna="a"`, `data-pierna="b"` y `data-cuerpo`, y los mueve. **Todo lo que va de cintura para arriba, el
// pelo de detrás también, tiene que estar dentro de `data-cuerpo`**, o se quedaría quieto mientras lo demás se balancea.
import React from "react";
import { esElDeAntes } from "avatar";
import { Cara } from "./cara.jsx";
import { MunecoDeAntes } from "./de-antes.jsx";
import { peinadoDe, PeloDeDelante, PeloDeDetras } from "./pelo.jsx";
import { Ropa } from "./ropa.jsx";
import { DETALLE, PIEL, tonoDePelo } from "./tema.js";

const Pierna = ({ cual, x }) => (
  <g data-pierna={cual}>
    <rect x={x} y="-10" width="4.6" height="9" rx="2" fill={DETALLE.pantalon} />
    <rect x={x < 0 ? -6.5 : 0.3} y="-2.8" width="6.2" height="3.6" rx="1.8" fill={DETALLE.zapatilla} stroke={DETALLE.suela} strokeWidth="0.3" />
  </g>
);

// `aspecto`: el que da `aspectoPuesto` o, para enseñar una opción sin guardarla, uno con todos sus campos.
export function Muneco({ aspecto }) {
  if (esElDeAntes(aspecto)) return <MunecoDeAntes corte={aspecto.corte} />;
  const { piel, colorPelo } = aspecto, peinado = peinadoDe(aspecto.corte, aspecto.tipo), tono = tonoDePelo(colorPelo, piel);
  return (
    <>
      <ellipse cx="0" cy="0" rx="9" ry="3" fill={DETALLE.suelo} opacity="0.15" />
      <Pierna cual="a" x={-5.6} />
      <Pierna cual="b" x={1} />
      <g data-cuerpo="">
        <PeloDeDetras peinado={peinado} tono={tono} />
        <Ropa ropa={aspecto.ropa} colorRopa={aspecto.colorRopa} piel={piel} />
        <circle cx="0" cy="-30" r="8.6" fill={PIEL[piel]} />
        <Cara cara={aspecto.cara} colorPelo={colorPelo} piel={piel} tono={tono} />
        <PeloDeDelante peinado={peinado} tono={tono} colorPelo={colorPelo} piel={piel} />
      </g>
    </>
  );
}

// ---------- Encuadrado ----------
// Qué trozo se ve. El de antes, en el retrato, se encuadra más de cerca, como siempre; los de ahora necesitan sitio para un moño o un pelo afro.
const ENCUADRES = {
  retrato: "-16 -49 32 32", // la cabeza y un poco de los hombros
  busto: "-17 -50 34 42", // hasta donde llega la melena más larga: en el retrato, una melena y una media melena casi no se distinguen
  cara: "-12 -41.5 24 24", // de cerca, para que se vean unas pecas
  entero: "-19 -50 38 53",
};
const RETRATO_DE_ANTES = "-13 -43 26 26";

// El dibujo suelto, sin el gimnasio. No dice nada a un lector de pantalla: el nombre va en lo que lo lleva dentro.
export const Encuadrado = ({ aspecto, que, alto }) => {
  const viewBox = que === "retrato" && esElDeAntes(aspecto) ? RETRATO_DE_ANTES : ENCUADRES[que], [, , ancho, altura] = viewBox.split(" ");
  return <svg viewBox={viewBox} width={(alto * ancho) / altura} height={alto} aria-hidden="true"><Muneco aspecto={aspecto} /></svg>;
};

// En un círculo de `lado` píxeles: en Ajustes y en Perfil.
export const Retrato = ({ aspecto, lado }) => (
  <span aria-hidden="true" style={{ display: "grid", flexShrink: 0, width: lado, height: lado, borderRadius: "50%", overflow: "hidden", background: "var(--green-soft)" }}>
    <Encuadrado aspecto={aspecto} que="retrato" alto={lado} />
  </span>
);
