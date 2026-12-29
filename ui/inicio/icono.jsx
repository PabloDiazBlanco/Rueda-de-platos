// ---------- ui/inicio/icono.jsx ----------
// Un icono del inicio: su cuadrado de color con el dibujo, el nombre debajo y, si toca, el punto rojo o el candado. Las dos marcas son adornos: a
// quien usa lector de pantalla se lo dice el nombre del botón («¿Qué tengo?, hay algo que se acaba»). La carpeta cerrada (ui/inicio/carpeta.jsx)
// usa las mismas piezas.
import React from "react";
import { t } from "i18n";
import { FUENTE_TEXTO } from "../estilos.js";
import { Dibujo, DibujoCandado } from "./dibujos.jsx";
import { COLOR_AVISO, COLOR_ICONO, SOMBRA } from "./tema.js";

export const LADO = 62;

// El nombre tal como se lee en voz alta. Algunos llevan un guion opcional, para partirse por donde toca, que ahí sobra.
export function nombreHablado(etiqueta, { carpeta, acceso, candado, aviso }, idioma) {
  return [
    t(idioma, etiqueta).replace(/\u00AD/g, ""),
    carpeta && t(idioma, "inicio.carpeta"),
    acceso && t(idioma, "inicio.accesoDirecto"),
    candado && t(idioma, "inicio.esPremium"),
    aviso && t(idioma, "inicio.seAcaba"),
  ].filter(Boolean).join(", ");
}

// `fondo`: el color de lo que hay detrás, para el borde que separa el punto del icono.
export function PuntoRojo({ fondo, fuera = 5 }) {
  return <span data-marca="aviso" style={{ position: "absolute", top: -fuera, right: -fuera, width: 16, height: 16, boxSizing: "border-box", borderRadius: "50%", background: COLOR_AVISO, border: `2.5px solid ${fondo}` }} />;
}

// `fuera`: cuánto asoma por la derecha; `debajo`, por abajo (donde el nombre está pegado al dibujo, menos, para no taparlo).
export function Candado({ size = 22, fuera = 5, debajo = fuera }) {
  return (
    <span
      data-marca="candado"
      style={{
        position: "absolute", right: -fuera, bottom: -debajo, width: size, height: size, boxSizing: "border-box", borderRadius: "50%",
        background: "var(--mustard)", border: "2px solid var(--card)", color: "var(--ink)", display: "grid", placeItems: "center",
      }}
    >
      <DibujoCandado size={Math.round(size * 0.55)} />
    </span>
  );
}

// El botón: lo de arriba (`children`) y el nombre debajo. Por su `clave` se le encuentra para devolverle el foco (`botonDe`): el inicio puede haberlo
// cambiado de página, y entonces es otro. `orden`: lo que cambia mientras se ordenan los iconos (`deIcono`, ui/estado/ordenar.js).
export const botonDe = (clave) => document.querySelector(`.pista-inicio [data-icono="${clave}"]`);
export function BotonDelInicio({ clave, etiqueta, marcas, orden, idioma, onClick, children, ...resto }) {
  return (
    <button
      type="button"
      className="icono-inicio"
      data-icono={clave}
      onClick={onClick}
      aria-label={nombreHablado(etiqueta, marcas, idioma)}
      {...resto}
      {...orden}
      style={{
        display: "flex", flexDirection: "column", alignItems: "center", gap: 6, width: "100%", minWidth: 0, padding: 0, border: "none", background: "none",
        fontFamily: FUENTE_TEXTO, fontSize: 12, fontWeight: 600, lineHeight: 1.15, textAlign: "center", color: "inherit",
        textShadow: "inherit", // la de los fondos oscuros: el navegador se la quita a los botones
      }}
    >
      <span style={{ position: "relative", display: "block" }}>{children}</span>
      <span>{t(idioma, etiqueta)}</span>
    </button>
  );
}

export const CuadroDeColor = ({ dibujo, lado, radio, size, grosor, sombra, ...resto }) => (
  <span {...resto} style={{ width: lado, height: lado, borderRadius: radio, background: COLOR_ICONO[dibujo], color: "#fff", display: "grid", placeItems: "center", boxShadow: sombra }}>
    <Dibujo nombre={dibujo} size={size} grosor={grosor} />
  </span>
);

// `icono`: el de `iconosDe` (ui/marco/navegacion.js). `marcas`: las de `marcasDe` (el mismo archivo). `fondo`: el de `PuntoRojo`. `borde`: la raya que lo separa de un
// fondo oscuro (`pintura`, ui/inicio/fondos.js), si hace falta.
export function Icono({ icono, marcas, fondo, borde, orden, idioma, onClick }) {
  return (
    <BotonDelInicio clave={icono.clave} etiqueta={icono.etiqueta} marcas={marcas} orden={orden} idioma={idioma} onClick={onClick}>
      <CuadroDeColor data-cuadro="" dibujo={icono.dibujo} lado={LADO} radio={18} size={43} sombra={borde ? `${borde}, ${SOMBRA.icono}` : SOMBRA.icono} />
      {marcas.aviso && <PuntoRojo fondo={fondo} />}
      {marcas.candado && <Candado />}
    </BotonDelInicio>
  );
}
