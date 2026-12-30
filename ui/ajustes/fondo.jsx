// ---------- ui/ajustes/fondo.jsx ----------
// Ajustes › Pantalla de inicio › Fondo: los ocho, en pequeño, y si llevan dibujitos. Se aplica al tocarlo.
import React from "react";
import { t } from "i18n";
import { FUENTE_TEXTO } from "../estilos.js";
import { FONDOS, pintura } from "../inicio/fondos.js";
import { COLOR_ICONO } from "../inicio/tema.js";
import { Apartado, Fila, FilaInterruptor, Grupo } from "./filas.jsx";

const DE_MUESTRA = ["menu", "compra", "informes", "periodo"]; // los colores de los cuatro iconos de la miniatura

export function FondoView({ apariencia, params, idioma }) {
  const { fondo, cambiarFondo } = apariencia;
  return (
    <Apartado params={params}>
      {/* Con el teclado, en cuál se está: un marco oscuro y blanco por dentro de la miniatura. Por fuera no hay sitio, porque el verde de la elegida
          llega casi a la de al lado; y así se ven los dos cuando es la misma, y ninguno toca el nombre. */}
      <style>{`
        .opcion-fondo:focus-visible { outline: none; }
        .opcion-fondo:focus-visible > :first-child::after {
          content: ""; position: absolute; inset: 0; border-radius: inherit;
          outline: 3px solid var(--ink); outline-offset: -3px; box-shadow: inset 0 0 0 5px var(--card);
        }
      `}</style>
      <Grupo>
        <Fila ajuste="fondo" style={{ padding: "14px 10px" }}>
          <div role="group" aria-label={t(idioma, "ajustes.fondo")} style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "14px 6px" }}>
            {Object.keys(FONDOS).map((cual) => (
              <Opcion key={cual} nombre={t(idioma, "ajustes.fondo." + cual)} background={pintura({ cual, dibujos: false }).background} elegida={cual === fondo.cual} onClick={() => cambiarFondo({ cual })} />
            ))}
          </div>
        </Fila>
      </Grupo>
      <Grupo>
        <FilaInterruptor ajuste="dibujos" titulo={t(idioma, "ajustes.fondo.dibujos")} activo={fondo.dibujos} onCambio={(dibujos) => cambiarFondo({ dibujos })} />
      </Grupo>
    </Apartado>
  );
}

// El inicio en pequeño: la cabecera, cuatro iconos y la barra, sobre su fondo.
function Opcion({ nombre, background, elegida, onClick }) {
  const banda = { position: "absolute", left: 0, right: 0, background: "var(--green-dark)" };
  return (
    <button
      type="button" className="opcion-fondo" aria-pressed={elegida} onClick={onClick}
      style={{
        display: "flex", flexDirection: "column", alignItems: "center", gap: 7, minWidth: 0, padding: 0, border: "none", background: "none",
        fontFamily: FUENTE_TEXTO, fontSize: 12, fontWeight: elegida ? 700 : 600, color: elegida ? "var(--green-dark)" : "inherit",
      }}
    >
      <span
        style={{
          position: "relative", display: "grid", gridTemplateColumns: "repeat(2, 18px)", gap: 7, justifyContent: "center", alignContent: "start", width: "100%",
          height: 126, paddingTop: 34, borderRadius: 13, overflow: "hidden", background, boxShadow: "inset 0 0 0 1px var(--line)",
          outline: elegida ? "3px solid var(--green)" : "none", outlineOffset: 2,
          forcedColorAdjust: "none", // el contraste alto de Windows pondría los suyos, y las ocho miniaturas saldrían iguales
        }}
      >
        <span style={{ ...banda, top: 0, height: 23 }} />
        {DE_MUESTRA.map((dibujo) => <span key={dibujo} style={{ height: 18, borderRadius: 5, background: COLOR_ICONO[dibujo] }} />)}
        <span style={{ ...banda, bottom: 0, height: 19 }} />
      </span>
      <span>{nombre}</span>
    </button>
  );
}
