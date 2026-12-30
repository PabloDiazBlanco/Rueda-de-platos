// ---------- ui/avatar/editor.jsx ----------
// «Tu avatar»: el muñeco en grande y, debajo, lo que se puede cambiar. Se guarda al tocarlo, como cualquier ajuste, y se ve en el momento. Qué opciones hay, en
// logica/avatar.js; aquí nada las separa por género ni mira el perfil, y ningún texto dice que se parezca a nadie: es un dibujo.
//
// Quien sigue con el muñeco de antes lo ve arriba con su dibujo de siempre, y en las opciones, como quedaría cada una: mirar no cambia nada.
import React, { useState } from "react";
import { Check } from "lucide-react";
import { alAzar, conCosaDeLaCara, OPCIONES, tieneTipo } from "avatar";
import { t, tSinCortes } from "i18n";
import { useRecordado } from "../comun/recordado.js";
import { FUENTE_TEXTO, SOLO_LECTOR } from "../estilos.js";
import { Encuadrado } from "./muneco.jsx";
import { ESCENARIO, PIEL, ROPA, tonoDePelo } from "./tema.js";

const APARTADOS = ["piel", "corte", "tipo", "colorPelo", "cara", "ropa"];

// Cómo se dice una opción en voz alta.
const nombreDe = (campo, opcion, idioma) => tSinCortes(idioma, `avatar.${campo}.${opcion}`);

// El muñeco entero, dicho con palabras: lo que oye quien no ve el dibujo.
const comoEs = (aspecto, idioma) => Object.keys(OPCIONES).filter((campo) => campo !== "tipo" || tieneTipo(aspecto.corte))
  .flatMap((campo) => [aspecto[campo]].flat().map((opcion) => nombreDe(campo, opcion, idioma))).join(", ");

// `apariencia`: lo que da useApariencia (ui/estado/apariencia.js).
export function AvatarView({ apariencia, idioma }) {
  const { aspecto, cambiarAspecto } = apariencia;
  const [elegido, setElegido] = useRecordado("apartado", "corte");
  const [recienSorteado, setRecienSorteado] = useState(false);
  // Rapado no se nota si es liso o rizado, así que ese apartado no sale. Lo que hubiera elegido se queda guardado, y vuelve con cualquier otro corte.
  const apartados = APARTADOS.filter((cual) => cual !== "tipo" || tieneTipo(aspecto.corte));
  const apartado = apartados.includes(elegido) ? elegido : "corte";
  const Opciones = PANELES[apartado];
  const cambiar = (cambios, sorteado = false) => {
    setRecienSorteado(sorteado);
    cambiarAspecto(cambios);
  };
  const sortear = () => {
    const nuevo = alAzar(Math.random);
    // Si estaba en el tipo y sale rapado, pasa al corte y se queda ahí. Si no, al tocar otra vez volvería al tipo, y parecería un parpadeo.
    if (apartado === "tipo" && !tieneTipo(nuevo.corte)) setElegido("corte");
    cambiar(nuevo, true);
  };
  return (
    <div style={{ maxWidth: 480, fontFamily: FUENTE_TEXTO, color: "var(--ink)" }}>
      <div style={{ position: "relative", marginBottom: 12 }}>
        <div role="img" aria-label={`${t(idioma, "avatar.titulo")}: ${comoEs(aspecto, idioma)}`} style={estiloEscenario}>
          <Encuadrado aspecto={aspecto} que="entero" alto={196} />
        </div>
        <button type="button" onClick={sortear} style={estiloAlAzar}>{t(idioma, "avatar.alAzar")}</button>
      </div>
      {/* Con las demás, el botón que se ha tocado ya dice que está puesto. Con «Al azar» cambia todo, y sin esto un lector de pantalla no diría nada. */}
      <p role="status" style={SOLO_LECTOR}>{recienSorteado ? comoEs(aspecto, idioma) : ""}</p>

      <div role="group" aria-label={t(idioma, "avatar.apartados")} style={{ display: "flex", flexWrap: "wrap", marginBottom: 13 }}>
        {apartados.map((cual) => (
          <button key={cual} type="button" aria-pressed={cual === apartado} onClick={() => setElegido(cual)} style={estiloApartado(cual === apartado)}>
            {t(idioma, "avatar.apartado." + cual)}
          </button>
        ))}
      </div>
      <Opciones aspecto={aspecto} cambiar={cambiar} idioma={idioma} />
    </div>
  );
}

// ---------- Los apartados ----------
const PANELES = {
  piel: (p) => <Colores {...p} campo="piel" colorDe={(opcion) => PIEL[opcion]} />,
  corte: (p) => <Tarjetas {...p} campo="corte" encuadre="busto" />,
  tipo: (p) => <Tarjetas {...p} campo="tipo" encuadre="busto" />,
  // El tono que tendrá de verdad con esa piel: hay parejas en las que el pelo se aclara o se oscurece para que se vea (tema.js).
  colorPelo: (p) => <Colores {...p} campo="colorPelo" colorDe={(opcion) => tonoDePelo(opcion, p.aspecto.piel)} />,
  cara: (p) => <Tarjetas {...p} campo="cara" encuadre="cara" />,
  ropa: (p) => (
    <>
      <Tarjetas {...p} campo="ropa" encuadre="entero" />
      <Colores {...p} campo="colorRopa" colorDe={(opcion) => ROPA[opcion]} />
    </>
  ),
};

// Una tarjeta por opción, con el muñeco como quedaría. En la cara, que admite varias, cada una enseña solo lo suyo, y tocar una puesta la quita.
function Tarjetas({ campo, encuadre, aspecto, cambiar, idioma }) {
  const varias = campo === "cara";
  const puesta = (opcion) => (varias ? aspecto.cara.includes(opcion) : aspecto[campo] === opcion);
  const tocar = (opcion) => cambiar({ [campo]: varias ? conCosaDeLaCara(aspecto.cara, opcion) : opcion });
  return (
    <div role="group" aria-label={t(idioma, "avatar.apartado." + campo)} style={estiloTarjetas}>
      {OPCIONES[campo].map((opcion) => (
        <button key={opcion} type="button" aria-pressed={puesta(opcion)} aria-label={nombreDe(campo, opcion, idioma)} onClick={() => tocar(opcion)} style={estiloTarjeta(puesta(opcion))}>
          <Encuadrado aspecto={{ ...aspecto, [campo]: varias ? [opcion] : opcion }} que={encuadre} alto={60} />
          <span>{t(idioma, `avatar.${campo}.${opcion}`)}</span>
          {puesta(opcion) && <Marca style={{ top: 5, right: 5 }} />}
        </button>
      ))}
    </div>
  );
}

// Un redondel por color. No lleva el nombre escrito, porque el color ya se ve; sí lo lleva para quien no lo ve («Piel muy oscura»).
function Colores({ campo, colorDe, aspecto, cambiar, idioma }) {
  return (
    <div role="group" aria-label={t(idioma, "avatar.apartado." + campo)} style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 14, padding: "14px 4px" }}>
      {/* Con el teclado, en cuál se está: un marco oscuro y blanco por dentro, como el de los fondos (ui/ajustes/fondo.jsx). Uno solo no se vería sobre
          el pelo negro o la piel muy clara, y por fuera está el borde del elegido. */}
      <style>{`
        .color-avatar:focus-visible { outline: none; }
        .color-avatar:focus-visible::before {
          content: ""; position: absolute; inset: 0; border-radius: 50%;
          outline: 3px solid var(--ink); outline-offset: -3px; box-shadow: inset 0 0 0 5px var(--card);
        }
      `}</style>
      {OPCIONES[campo].map((opcion) => {
        const puesto = aspecto[campo] === opcion;
        return (
          <button
            key={opcion} type="button" className="color-avatar" aria-pressed={puesto} aria-label={nombreDe(campo, opcion, idioma)} onClick={() => cambiar({ [campo]: opcion })}
            style={{ ...estiloColor, background: colorDe(opcion), boxShadow: `0 0 0 3px var(--card), 0 0 0 ${puesto ? "6px var(--green)" : "4px var(--line)"}` }}
          >
            {puesto && <Marca style={{ right: -6, bottom: -6 }} />}
          </button>
        );
      })}
    </div>
  );
}

// Que lo elegido no se note solo por el color del borde.
const Marca = ({ style }) => (
  <span aria-hidden="true" style={{ ...estiloMarca, ...style }}><Check size={11} strokeWidth={4} /></span>
);

// ---------- Los estilos ----------
const estiloEscenario = {
  display: "grid", placeItems: "center", height: 214, borderRadius: 20, border: "1px solid var(--line)", overflow: "hidden",
  background: `linear-gradient(${ESCENARIO.pared} 74%, ${ESCENARIO.suelo} 74%)`,
};
const estiloAlAzar = {
  position: "absolute", top: 10, right: 10, minHeight: 44, padding: "0 16px", border: "1px solid var(--line)", borderRadius: 22,
  background: "var(--card)", color: "var(--ink)", fontSize: 13.5, fontWeight: 700,
};
// Con la letra grande, los que no caben bajan a otra línea.
const estiloApartado = (elegido) => ({
  flex: "1 0 auto", minWidth: 44, minHeight: 44, padding: "0 5px", border: "none", borderBottom: `3px solid ${elegido ? "var(--green)" : "var(--line)"}`,
  background: "none", color: elegido ? "var(--green-dark)" : "var(--ink-soft)", fontSize: 13, fontWeight: 700,
});
// Cuatro por fila. Con la letra del móvil muy grande, las que quepan sin partir ninguna palabra: por eso no es una cuadrícula, que habría que medir en `em`, y
// esa letra no los cambia. Todas en negrita, también las que no están puestas: si no, elegir una la ensancharía, y podría cambiar cuántas caben.
const estiloTarjetas = { display: "flex", flexWrap: "wrap", gap: 8, fontSize: 11.5 };
const estiloTarjeta = (puesta) => ({
  position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, flex: "1 1 calc(25% - 6px)", boxSizing: "border-box", minWidth: "min-content",
  padding: "7px 6px 8px", border: "none", borderRadius: 14,
  background: puesta ? "var(--green-soft)" : "var(--card)", boxShadow: puesta ? "inset 0 0 0 2.5px var(--green)" : "inset 0 0 0 1px var(--line)",
  color: puesta ? "var(--green-dark)" : "var(--ink)", fontSize: "inherit", fontWeight: 700, lineHeight: 1.2,
});
// `forcedColorAdjust`: el contraste alto de Windows cambia los colores de los botones por los suyos, y aquí el color es lo que se elige.
const estiloColor = { position: "relative", width: 44, height: 44, padding: 0, border: "none", borderRadius: "50%", forcedColorAdjust: "none" };
const estiloMarca = {
  position: "absolute", display: "grid", placeItems: "center", width: 18, height: 18, borderRadius: "50%", background: "var(--green)", color: "#fff", boxShadow: "0 0 0 2px var(--card)",
};
