// ---------- ui/inicio/carpeta.jsx ----------
// Una carpeta del inicio: cerrada, un cuadrado de papel con sus cuatro primeros iconos en pequeño; abierta, una hoja con todos. La hoja se cierra
// tocando fuera, con «atrás» y con Escape (ui/comun/atras.js), y no se queda abierta debajo de la pantalla a la que se va: el inicio se monta de
// nuevo al volver.
import React, { useEffect, useRef } from "react";
import { t } from "i18n";
import { useAtras } from "../comun/atras.js";
import { useBloqueoScroll } from "../comun/bloqueo-scroll.js";
import { FUENTE_TITULOS } from "../estilos.js";
import { BotonDelInicio, CuadroDeColor, Icono, LADO, PuntoRojo } from "./icono.jsx";
import { COLOR_CARPETA, SOMBRA } from "./tema.js";

const MINIATURAS = 4;
// Lo de detrás de una carpeta abierta se desenfoca: su título cae sobre los nombres de los iconos, y letra sobre letra no se lee.
const DESENFOQUE = "blur(7px)";

// `iconos`: los de dentro. `marcasDe(icono)`: `{ aviso, candado }`. La carpeta lleva el punto rojo si lo lleva alguno de los suyos.
export function CarpetaCerrada({ carpeta, iconos, marcasDe, fondo, orden, idioma, onAbrir }) {
  const aviso = iconos.some((icono) => marcasDe(icono).aviso);
  return (
    <BotonDelInicio clave={carpeta.clave} etiqueta={carpeta.etiqueta} marcas={{ carpeta: true, aviso }} idioma={idioma} onClick={onAbrir} aria-haspopup="dialog" orden={orden}>
      <span
        data-cuadro=""
        style={{
          width: LADO, height: LADO, boxSizing: "border-box", borderRadius: 19, background: "var(--card)", border: `1px solid ${COLOR_CARPETA.borde}`,
          boxShadow: SOMBRA.carpeta, display: "grid", gridTemplateColumns: "22px 22px", gridAutoRows: 22, gap: 4, placeContent: "center",
        }}
      >
        {iconos.slice(0, MINIATURAS).map((icono) => <CuadroDeColor key={icono.clave} dibujo={icono.dibujo} lado={22} radio={7} size={16} grosor={2.8} />)}
      </span>
      {aviso && <PuntoRojo fondo={fondo} fuera={4} />}
    </BotonDelInicio>
  );
}

// El tabulador da vueltas dentro de la hoja: lo de detrás está tapado.
function darLaVuelta(e, hoja) {
  if (e.key !== "Tab") return;
  const botones = [...hoja.querySelectorAll("button")];
  const [salida, entrada] = e.shiftKey ? [botones[0], botones[botones.length - 1]] : [botones[botones.length - 1], botones[0]];
  if (document.activeElement !== salida && !(e.shiftKey && document.activeElement === hoja)) return;
  e.preventDefault();
  entrada.focus();
}

// `boton`: el de la carpeta, de donde crece la hoja.
export function CarpetaAbierta({ carpeta, iconos, marcasDe, boton, idioma, onCerrar, onIr }) {
  const hoja = useRef(null);
  useAtras(onCerrar);
  useBloqueoScroll();
  useEffect(() => { hoja.current.focus({ preventScroll: true }); }, []);
  const { left, top, width } = boton.getBoundingClientRect();
  const origen = { "--desde-x": `${left + width / 2 - window.innerWidth / 2}px`, "--desde-y": `${top + LADO / 2 - window.innerHeight / 2}px` };

  return (
    <div
      className="velo-carpeta"
      onClick={onCerrar}
      style={{
        position: "fixed", inset: 0, zIndex: 45, display: "flex", overflowY: "auto", overscrollBehavior: "contain", padding: "16px 17px 36px",
        background: COLOR_CARPETA.velo, WebkitBackdropFilter: DESENFOQUE, backdropFilter: DESENFOQUE,
      }}
    >
      <div
        ref={hoja}
        className="hoja-carpeta"
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-carpeta"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => darLaVuelta(e, hoja.current)}
        style={{ ...origen, width: "100%", maxWidth: 286, margin: "auto", outline: "none" }}
      >
        <h2 id="titulo-carpeta" style={{ margin: "0 0 12px", textAlign: "center", fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 26, color: "#fff" }}>{t(idioma, carpeta.etiqueta)}</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "18px 0", alignItems: "start", padding: "24px 10px 26px", borderRadius: 34, background: COLOR_CARPETA.hoja }}>
          {iconos.map((icono) => <Icono key={icono.clave} icono={icono} marcas={marcasDe(icono)} fondo={COLOR_CARPETA.hoja} idioma={idioma} onClick={() => onIr(icono)} />)}
        </div>
      </div>
    </div>
  );
}
