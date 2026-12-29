// ---------- ui/inicio/puntos.jsx ----------
// Los puntos de debajo de los iconos: uno por página, y el de la que se ve, más largo. Si no caben (muchas páginas en un móvil estrecho), «3 de 7» entre
// dos flechas. Siempre en una línea.
//
// **Su sitio está siempre, también con una sola página**, que es cuando no hay nada que enseñar: si apareciera con la segunda, cabría una fila menos y
// haría falta otra página más.
import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { t } from "i18n";
import { FUENTE_TEXTO, SOLO_LECTOR } from "../estilos.js";
import { FUERZA_DEL_PUNTO } from "./fondos.js";
import { useNoPerderElFoco } from "./pagina.js";

const LADO = 44; // lo que hace falta para acertar con el dedo
const boton = { width: LADO, height: LADO, flexShrink: 0, display: "grid", placeItems: "center", padding: 0, border: "none", background: "none", color: "inherit" };

export const cabenLosPuntos = (cuantas, ancho) => cuantas * LADO <= ancho;

function Punto({ etiqueta, puesto, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-label={etiqueta} aria-current={puesto ? "true" : undefined} style={boton}>
      <span data-marca="punto" style={{ width: puesto ? 20 : 8, height: 8, borderRadius: 4, background: "currentColor", opacity: puesto ? 1 : FUERZA_DEL_PUNTO }} />
    </button>
  );
}

// En la primera y en la última, una de las dos no lleva a ningún sitio. Se apaga sin `disabled`: con él, quien la acaba de pulsar perdería el foco.
function Flecha({ etiqueta, apagada, onClick, children }) {
  return <button type="button" onClick={onClick} aria-label={etiqueta} aria-disabled={apagada || undefined} style={{ ...boton, opacity: apagada ? 0.35 : 1 }}>{children}</button>;
}

// `caja`: su `useRef`, para medirla. `caben`: `cabenLosPuntos`. `irA(pagina)`: `usePagina` (pagina.js). El color es el de los nombres.
export function Puntos({ caja, cuantas, actual, caben, irA, idioma }) {
  const pagina = (n) => t(idioma, "inicio.pagina", { n: n + 1, total: cuantas });
  // Al de la página que se ve; o, si ahora hay flechas, a la que lleve a algún sitio.
  const delFoco = useNoPerderElFoco(`${cuantas} ${caben}`, () => caja.current.querySelector("[aria-current]") || caja.current.querySelector("button:not([aria-disabled])"));
  return (
    <div ref={caja} style={{ position: "relative", flexShrink: 0, height: LADO }}>
      {cuantas > 1 && (
        <div role="group" aria-label={t(idioma, "inicio.paginas")} {...delFoco} style={{ display: "flex", justifyContent: "center", alignItems: "center" }}>
          {caben ? Array.from({ length: cuantas }, (_, n) => <Punto key={n} etiqueta={pagina(n)} puesto={n === actual} onClick={() => irA(n)} />) : (
            <>
              <Flecha etiqueta={t(idioma, "inicio.paginaAnterior")} apagada={actual === 0} onClick={() => irA(actual - 1)}><ChevronLeft size={22} aria-hidden="true" /></Flecha>
              <span aria-hidden="true" style={{ minWidth: 64, textAlign: "center", whiteSpace: "nowrap", fontFamily: FUENTE_TEXTO, fontSize: 14, fontWeight: 700 }}>{t(idioma, "inicio.paginaCorta", { n: actual + 1, total: cuantas })}</span>
              <Flecha etiqueta={t(idioma, "inicio.paginaSiguiente")} apagada={actual === cuantas - 1} onClick={() => irA(actual + 1)}><ChevronRight size={22} aria-hidden="true" /></Flecha>
            </>
          )}
          {/* A quien no ve la pista moverse se le dice dónde está cada vez que cambia. */}
          <span role="status" style={SOLO_LECTOR}>{pagina(actual)}</span>
        </div>
      )}
    </div>
  );
}
