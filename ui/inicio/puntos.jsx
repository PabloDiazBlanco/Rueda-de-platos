// ---------- ui/inicio/puntos.jsx ----------
// Los puntos de debajo de los iconos: uno por página, y el de la que se ve, más largo. Si no caben (muchas páginas en un móvil estrecho), «3 de 7» entre
// dos flechas. Siempre en una línea.
//
// **Su sitio está siempre, también con una sola página**, que es cuando no hay nada que enseñar: si apareciera con la segunda, cabría una fila menos y
// haría falta otra página más. Por lo mismo, al ordenar, «+ Añadir» y «+ Ventana» salen aquí, a los lados: así no quitan alto y ningún icono cambia de página.
import React from "react";
import { AppWindow, ChevronLeft, ChevronRight, Zap } from "lucide-react";
import { t } from "i18n";
import { FUENTE_TEXTO, SOLO_LECTOR } from "../estilos.js";
import { FUERZA_DEL_PUNTO } from "./fondos.js";
import { ANCHO_DE_LADO, BotonDeLado } from "./ordenar.jsx";
import { useNoPerderElFoco } from "./pagina.js";

const LADO = 44; // lo que hace falta para acertar con el dedo
const boton = { width: LADO, height: LADO, flexShrink: 0, display: "grid", placeItems: "center", padding: 0, border: "none", background: "none", color: "inherit" };

function Punto({ etiqueta, puesto, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-label={etiqueta} aria-current={puesto ? "true" : undefined} style={boton}>
      <span data-marca="punto" style={{ width: puesto ? 20 : 8, height: 8, borderRadius: 4, background: "currentColor", opacity: puesto ? 1 : FUERZA_DEL_PUNTO }} />
    </button>
  );
}

// En la primera y en la última, una de las dos no lleva a ningún sitio. Se apaga sin `disabled`: con él, quien la acaba de pulsar perdería el foco.
function Flecha({ etiqueta, apagada, onClick, children }) {
  return <button type="button" onClick={apagada ? undefined : onClick} aria-label={etiqueta} aria-disabled={apagada || undefined} style={{ ...boton, opacity: apagada ? 0.35 : 1 }}>{children}</button>;
}

// `caja`: su `useRef`, para medirla. `irA(pagina)`: `usePagina` (pagina.js). El color es el de los nombres. `ordenar`: con un icono elegido, tocar un punto o
// una flecha lo lleva a esa página. `children`: lo que flota encima.
export function Puntos({ caja, cuantas, actual, ancho, irA, ordenar, children, idioma }) {
  const { activo, elegido } = ordenar;
  const caben = cuantas * LADO <= ancho - (activo ? 2 * ANCHO_DE_LADO : 0);
  const pagina = (n, clave = "inicio.pagina") => t(idioma, clave, { n: n + 1, total: cuantas });
  const ir = (n) => { if (!elegido || !ordenar.tocarPagina(n)) irA(n); };
  // Al de la página que se ve; o, si ahora hay flechas, a la que lleve a algún sitio.
  const delFoco = useNoPerderElFoco(`${cuantas} ${caben} ${ordenar.cabeOtra}`, () => caja.current.querySelector("[aria-current]") || caja.current.querySelector("button:not([aria-disabled])"));
  return (
    <div ref={caja} {...delFoco} style={{ position: "relative", flexShrink: 0, height: LADO, display: "flex", justifyContent: "center" }}>
      {activo && <BotonDeLado data-anadir="" dibujo={Zap} texto={t(idioma, "inicio.ordenar.anadir")} nombre={t(idioma, "ajustes.inicio.acceso")} onClick={ordenar.abrirHoja} />}
      {cuantas > 1 && (
        <div role="group" aria-label={t(idioma, "inicio.paginas")} style={{ display: "flex", justifyContent: "center", alignItems: "center" }}>
          {caben ? Array.from({ length: cuantas }, (_, n) => <Punto key={n} etiqueta={pagina(n, elegido ? "inicio.ordenar.aPagina" : undefined)} puesto={n === actual} onClick={() => ir(n)} />) : (
            <>
              <Flecha etiqueta={t(idioma, elegido ? "inicio.ordenar.aLaAnterior" : "inicio.paginaAnterior")} apagada={actual === 0} onClick={() => ir(actual - 1)}><ChevronLeft size={22} aria-hidden="true" /></Flecha>
              <span aria-hidden="true" style={{ minWidth: 64, textAlign: "center", whiteSpace: "nowrap", fontFamily: FUENTE_TEXTO, fontSize: 14, fontWeight: 700 }}>{pagina(actual, "inicio.paginaCorta")}</span>
              <Flecha etiqueta={t(idioma, elegido ? "inicio.ordenar.aLaSiguiente" : "inicio.paginaSiguiente")} apagada={actual === cuantas - 1} onClick={() => ir(actual + 1)}><ChevronRight size={22} aria-hidden="true" /></Flecha>
            </>
          )}
          {/* A quien no ve la pista moverse se le dice dónde está cada vez que cambia. */}
          <span role="status" style={SOLO_LECTOR}>{pagina(actual)}</span>
        </div>
      )}
      {activo && <BotonDeLado dibujo={AppWindow} texto={t(idioma, "inicio.ordenar.ventana")} nombre={t(idioma, "ajustes.inicio.ventana")} onClick={ordenar.cabeOtra ? ordenar.anadirVentana : null} />}
      {children}
    </div>
  );
}
