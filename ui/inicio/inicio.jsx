// ---------- ui/inicio/inicio.jsx ----------
// El inicio: donde abre la app y a donde lleva la casita de la cabecera. Los iconos de cada cosa, tres carpetas con lo de cada área y dos accesos
// directos. Qué hay y en qué orden lo dice `apariencia` (ui/estado/apariencia.js); aquí solo se pinta. La cabecera, la barra de abajo y el fondo los
// pone app.jsx, como en todas las pantallas; aquí, el color de los nombres, que depende del fondo.
import React, { useState } from "react";
import { destinoMenuDeHoy } from "menu-en-uso";
import { leerMenuEnUso } from "../estado/menu-en-uso.js";
import { DE_SERIE, conCandado, iconosDe } from "../marco/navegacion.js";
import { CarpetaAbierta, CarpetaCerrada } from "./carpeta.jsx";
import { pintura } from "./fondos.js";
import { Icono } from "./icono.jsx";

// `empezar(destino)`: abre una pantalla desde cero, con la de la que cuelga debajo. `avisos`: qué puntos rojos hay (`{ despensa }`).
export function InicioView({ empezar, apariencia, perfil, premium, avisos, menuCompleto, menuSimple, idioma }) {
  const [abierta, setAbierta] = useState(null); // { carpeta, boton }
  const { letra, sombra, borde, detras } = pintura(apariencia.fondo);
  const marcasDe = (icono) => ({ aviso: !!avisos[icono.aviso], candado: conCandado(icono, premium) });
  const dentroDe = (carpeta) => iconosDe(DE_SERIE.carpetas[carpeta.clave], perfil);
  const ir = ({ destino, menuDeHoy }) =>
    empezar(menuDeHoy ? destinoMenuDeHoy({ apuntado: leerMenuEnUso(), completo: menuCompleto, simple: menuSimple }) : destino);
  function cerrar() {
    abierta.boton.focus({ preventScroll: true });
    setAbierta(null);
  }

  return (
    <>
      {/* Lo que no se puede escribir en línea: el toque, y cómo crece la carpeta desde su icono. Con «reducir movimiento», aparece sin más. */}
      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          .icono-inicio > span:first-child { transition: transform 150ms; }
          .icono-inicio:active > span:first-child { transform: scale(0.94); }
          .velo-carpeta { animation: carpeta-velo 180ms ease-out; }
          .hoja-carpeta { animation: carpeta-crece 220ms cubic-bezier(0.2, 0.85, 0.25, 1); }
        }
        @keyframes carpeta-velo { from { background-color: transparent; } }
        @keyframes carpeta-crece { from { opacity: 0; transform: translate(var(--desde-x), var(--desde-y)) scale(0.2); } }
      `}</style>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "17px 0", alignItems: "start", maxWidth: 420, margin: "0 auto", color: letra, textShadow: sombra }}>
        {iconosDe(apariencia.inicio.ventanas.flat(), perfil).map((icono) => (icono.carpeta ? (
          <CarpetaCerrada key={icono.clave} carpeta={icono} iconos={dentroDe(icono)} marcasDe={marcasDe} fondo={detras} idioma={idioma} onAbrir={(e) => setAbierta({ carpeta: icono, boton: e.currentTarget })} />
        ) : (
          <Icono key={icono.clave} icono={icono} marcas={marcasDe(icono)} fondo={detras} borde={borde} idioma={idioma} onClick={() => ir(icono)} />
        )))}
      </div>
      {abierta && <CarpetaAbierta carpeta={abierta.carpeta} iconos={dentroDe(abierta.carpeta)} marcasDe={marcasDe} boton={abierta.boton} idioma={idioma} onCerrar={cerrar} onIr={ir} />}
    </>
  );
}
