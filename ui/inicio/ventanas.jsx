// ---------- ui/inicio/ventanas.jsx ----------
// La pista de las ventanas del inicio: sus páginas, una al lado de otra, que se pasan con el dedo, con los puntos o con el teclado (el tabulador lleva al
// primer icono de la siguiente, y la pista va detrás). Cuántas hay y qué lleva cada una, en medida.js; en cuál se está, en pagina.js.
//
// El desplazamiento es del navegador, con ajuste (`scroll-snap`), y no hay código de gestos. La pista va de lado a lado de la pantalla, para que los
// iconos entren y salgan por el borde, y no lleva fondo: el del inicio está detrás de todo y no se mueve con ella.
//
// Con una sola página, que es lo que ve quien no ha tocado nada, no hay puntos ni nada que diga que hay páginas.
import React, { useRef } from "react";
import { t } from "i18n";
import { AIRE, HUECO_ENTRE_FILAS, usePaginas } from "./medida.js";
import { usePagina } from "./pagina.js";
import { Puntos, cabenLosPuntos } from "./puntos.jsx";

const SIN_CAJA = { current: null };

// `ventanas`: las de `disposicion`. `marco`: lo que rodea a los iconos, `{ cabecera, aviso }` de `useRef` y `pie`, el propio elemento (app.jsx). `letra` y `sombra`: las de los nombres
// (`pintura`, fondos.js). `pintar(claves)`: los iconos de una página.
export function Ventanas({ ventanas, marco: { cabecera = SIN_CAJA, aviso = SIN_CAJA, pie } = {}, letra, sombra, pintar, idioma }) {
  const [sonda, pista, puntos] = [useRef(null), useRef(null), useRef(null)];
  const reparto = usePaginas(ventanas, { sonda, cabecera, aviso, pista, puntos, pie: { current: pie } });
  const { paginas, fila, ancho } = reparto;
  const { actual, irA, deLaPista } = usePagina(pista, reparto);
  const nombre = (n) => (paginas.length > 1 ? { role: "group", "aria-label": t(idioma, "inicio.pagina", { n: n + 1, total: paginas.length }) } : null);

  return (
    <div style={{ flex: "1 0 auto", display: "flex", flexDirection: "column", color: letra, textShadow: sombra }}>
      {/* Lo que no se puede escribir en línea: la barra de desplazamiento escondida (para eso están los puntos), el movimiento, que con «reducir
          movimiento» es de golpe, y la medida con su reserva para los navegadores que no conocen `svh`. */}
      <style>{`
        .pista-inicio { scrollbar-width: none; }
        .pista-inicio::-webkit-scrollbar { display: none; }
        @media (prefers-reduced-motion: no-preference) { .pista-inicio { scroll-behavior: smooth; } }
        .sonda-inicio { height: 100vh; height: 100svh; }
      `}</style>
      <div ref={sonda} className="sonda-inicio" aria-hidden="true" style={{ position: "fixed", top: 0, left: 0, width: 1, visibility: "hidden", pointerEvents: "none" }} />
      <div
        ref={pista}
        className="pista-inicio"
        {...deLaPista}
        style={{ position: "relative", flex: "1 0 auto", display: "flex", overflowX: "auto", overflowY: "hidden", scrollSnapType: "x mandatory", overscrollBehaviorX: "contain" }}
      >
        {paginas.map(({ claves }, n) => (
          <div key={n} {...nombre(n)} style={{ flex: "0 0 100%", boxSizing: "border-box", padding: `${AIRE.arriba}px var(--margen) ${AIRE.abajo}px`, scrollSnapAlign: "start", scrollSnapStop: "always" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gridAutoRows: fila, gap: `${HUECO_ENTRE_FILAS}px 0`, alignItems: "start", maxWidth: 420, margin: "0 auto" }}>
              {pintar(claves)}
            </div>
          </div>
        ))}
      </div>
      <Puntos caja={puntos} cuantas={paginas.length} actual={actual} caben={cabenLosPuntos(paginas.length, ancho)} irA={irA} idioma={idioma} />
    </div>
  );
}
