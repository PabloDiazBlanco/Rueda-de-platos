// ---------- ui/avatar/cara.jsx ----------
// La cara del muñeco: los ojos, la boca y los mofletes, que llevan todos, y lo que cada uno se haya puesto (logica/avatar.js, «cara»), que se puede llevar a la
// vez. El orden es el de las capas: la barba debajo de la boca, y las gafas encima de todo.
import React from "react";
import { DETALLE, PECAS } from "./tema.js";

const LADOS = [-1, 1];
const C = DETALLE;

// En una barba oscura la boca de siempre no se vería.
const BARBA_OSCURA = ["negro", "castano-oscuro"];
const SITIO_PECAS = [[4.4, -27.6], [5.6, -27.9], [5, -26.7], [6.3, -27]];

function Ojos({ lleva }) {
  return LADOS.map((lado) => (
    <React.Fragment key={lado}>
      {lleva("sombra") && <ellipse cx={lado * 3.1} cy="-30.2" rx="2" ry="1.5" fill={C.sombra} opacity="0.75" />}
      <circle cx={lado * 3.1} cy="-29.2" r="1.2" fill={C.tinta} />
      <circle cx={lado * 3.1 + 0.4} cy="-29.6" r="0.4" fill={C.brillo} />
      {lleva("raya") && <path d={`M${lado * 1.7}-30.3Q${lado * 3.2}-31.3 ${lado * 5.2}-30.7`} stroke={C.raya} strokeWidth="0.7" fill="none" strokeLinecap="round" />}
    </React.Fragment>
  ));
}

function Boca({ lleva, colorPelo }) {
  if (lleva("labios")) return <path d="M-2.2-25.5Q-1-26.3 0-25.8Q1-26.3 2.2-25.5Q0-23.2-2.2-25.5Z" fill={C.labios} />;
  const color = lleva("barba") && BARBA_OSCURA.includes(colorPelo) ? C.bocaClara : C.tinta;
  return <path d="M-2.3-25.5Q0-23.5 2.3-25.5" stroke={color} strokeWidth="0.9" fill="none" strokeLinecap="round" />;
}

function Mofletes({ lleva, piel }) {
  return LADOS.map((lado) => (
    <React.Fragment key={lado}>
      <circle cx={lado * 5.6} cy="-26.9" r="1.6" fill={C.colorete} opacity={lleva("colorete") ? 0.8 : 0.25} />
      {lleva("pecas") && SITIO_PECAS.map(([x, y]) => <circle key={x} cx={lado * x} cy={y} r="0.32" fill={PECAS[piel]} />)}
    </React.Fragment>
  ));
}

const Gafas = () => (
  <>
    {LADOS.map((lado) => <circle key={lado} cx={lado * 3.3} cy="-29.2" r="2.5" fill={C.cristal} fillOpacity="0.18" stroke={C.montura} strokeWidth="0.8" />)}
    <path d="M-0.8-29.4h1.6" stroke={C.montura} strokeWidth="0.8" />
  </>
);

// `tono`: el del pelo, ya elegido para esa piel (`tonoDePelo`), que es también el de la barba y el bigote.
export function Cara({ cara, colorPelo, piel, tono }) {
  const lleva = (cosa) => cara.includes(cosa);
  return (
    <>
      {lleva("barba") && <path d="M-8.5-29Q-8.6-20.6 0-20.5Q8.6-20.6 8.5-29Q6.5-26.5 3.6-27Q0-28-3.6-27Q-6.5-26.5-8.5-29Z" fill={tono} />}
      <Ojos lleva={lleva} />
      <Boca lleva={lleva} colorPelo={colorPelo} />
      {lleva("bigote") && <path d="M0-27.2Q-2.6-28-3.9-25.9Q-1.5-25.8 0-26.4Q1.5-25.8 3.9-25.9Q2.6-28 0-27.2Z" fill={tono} />}
      <Mofletes lleva={lleva} piel={piel} />
      {lleva("gafas") && <Gafas />}
    </>
  );
}
