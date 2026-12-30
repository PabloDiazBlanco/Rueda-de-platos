// ---------- ui/inicio/inicio.jsx ----------
// El inicio: donde abre la app y a donde lleva la casita de la cabecera. Los iconos de cada cosa, tres carpetas con lo de cada área y dos accesos
// directos. Qué hay y en qué orden lo dice `ordenar` (ui/estado/ordenar.js), que es también lo que se hace con ellos al ordenarlos; aquí solo se pinta. En
// qué página va cada uno, en ventanas.jsx. La cabecera, la barra de abajo y el fondo los pone app.jsx, como en todas las pantallas; aquí, el color de los
// nombres, que depende del fondo.
import React, { useState } from "react";
import { DE_SERIE, iconosDe, marcasDe } from "../marco/navegacion.js";
import { AnadirAcceso } from "./anadir-acceso.jsx";
import { useArrastre } from "./arrastre.js";
import { CarpetaAbierta, CarpetaCerrada } from "./carpeta.jsx";
import { pintura } from "./fondos.js";
import { Icono, LADO, botonDe } from "./icono.jsx";
import { Celda, EstiloDeOrdenar } from "./ordenar.jsx";
import { Ventanas } from "./ventanas.jsx";

// Lo que se puede tocar la × por fuera del cuadro: a 320 px, hasta el de al lado hay 11, y entre filas, 17 (`HUECO_ENTRE_FILAS`, medida.js).
const FUERA = { izquierda: 11, arriba: 16 };

// `irAlIcono(icono)`: abre lo suyo (app.jsx). `avisos`: qué puntos rojos hay (`{ despensa }`). `marco`: el de `Ventanas`.
export function InicioView({ marco, irAlIcono, ordenar, apariencia, perfil, premium, avisos, idioma }) {
  const [abierta, setAbierta] = useState(null); // { carpeta, boton }
  const { letra, sombra, borde, detras } = pintura(apariencia.fondo);
  useArrastre(ordenar);
  const marcas = (icono) => marcasDe(icono, { avisos, premium });
  const dentroDe = (carpeta) => iconosDe(DE_SERIE.carpetas[carpeta.clave], perfil);
  // El foco vuelve a la carpeta. Si con ella abierta se ha girado el móvil, puede haber caído en otra página: la pista va a esa.
  function cerrar() {
    botonDe(abierta.carpeta.clave).focus();
    setAbierta(null);
  }
  const pintar = (claves) => iconosDe(claves, perfil).map((icono, i, { length }) => {
    const comunes = { fondo: detras, idioma, orden: ordenar.deIcono(icono, i + 1, length) };
    return (
      <Celda key={icono.clave} icono={icono} lado={LADO} fuera={FUERA} ordenar={ordenar} idioma={idioma}>
        {icono.carpeta
          ? <CarpetaCerrada {...comunes} carpeta={icono} iconos={dentroDe(icono)} marcasDe={marcas} onAbrir={(e) => setAbierta({ carpeta: icono, boton: e.currentTarget })} />
          : <Icono {...comunes} icono={icono} marcas={marcas(icono)} borde={borde} onClick={() => irAlIcono(icono)} />}
      </Celda>
    );
  });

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
      <EstiloDeOrdenar oscuro={!!borde} />
      <Ventanas ordenar={ordenar} marco={marco} letra={letra} sombra={sombra} pintar={pintar} idioma={idioma} />
      {ordenar.hoja && <AnadirAcceso accesos={ordenar.sinPoner} onElegir={ordenar.anadirAcceso} onCerrar={ordenar.cerrarHoja} idioma={idioma} />}
      {abierta && <CarpetaAbierta carpeta={abierta.carpeta} iconos={dentroDe(abierta.carpeta)} marcasDe={marcas} boton={abierta.boton} idioma={idioma} onCerrar={cerrar} onIr={irAlIcono} />}
    </>
  );
}
