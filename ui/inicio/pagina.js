// ---------- ui/inicio/pagina.js ----------
// En qué página del inicio se está, y cómo se pasa a otra. La pista se desplaza sola (es el navegador, con `scroll-snap`: aquí no hay ningún gesto), y
// de por dónde va se sabe la página.
//
// Se recuerda por su primer icono (`paginaDe`, logica/inicio-disposicion.js), y dura lo que el paso (ui/comun/recordado.js): al volver al inicio se está
// donde se estaba. **Solo se apunta cuando la persona cambia de página**, nunca cuando los iconos se recolocan solos porque el móvil gira o sale la
// pastilla del entreno: entonces se enseña la página en la que ha caído ese icono, y al girar otra vez se vuelve a la de antes.
import { useLayoutEffect, useRef } from "react";
import { paginaDe } from "inicio-disposicion";
import { useRecordado } from "../comun/recordado.js";
import { botonDe } from "./icono.jsx";

const entre = (minimo, n, maximo) => Math.min(maximo, Math.max(minimo, n));

// Con otro reparto, un icono que cambia de página es otro botón. Si el de antes tenía el foco, se perdería: a quien va con el teclado y amplía la pantalla,
// el tabulador lo devolvería al principio. Aquí se le da al nuevo, y la pista va a su página, para que se vea.
function useNoPerderElFoco(forma) {
  const conFoco = useRef(null);
  useLayoutEffect(() => {
    if (!conFoco.current || document.activeElement !== document.body) return;
    const elNuevo = botonDe(conFoco.current);
    if (elNuevo) elNuevo.focus();
  }, [forma]);
  return {
    onFocus: (e) => { conFoco.current = e.target.dataset.icono || null; },
    onBlur: () => { conFoco.current = null; }, // al quitar el botón, React no avisa: por eso aquí sigue el que lo tenía
  };
}

// `pista`: su `useRef`. Lo demás, de `usePaginas` (medida.js).
export function usePagina(pista, { paginas, forma, ancho }) {
  const [recuerdo, recordar] = useRecordado("pagina", null);
  const actual = paginaDe(paginas, recuerdo);
  const anchoPuesto = useRef(null); // con cuál se colocó la pista la última vez
  // A cuál va la pista mientras se mueve sola, por un punto o una flecha. La página cambia al pulsar, y no según va pasando por las de en medio: así dos
  // pulsaciones seguidas son dos páginas, y un lector de pantalla dice solo la última.
  const pedida = useRef(null);
  const yaNoVaSola = () => { pedida.current = null; };

  // Los iconos se han recolocado, o es la primera vez: a la página que toca, de golpe.
  useLayoutEffect(() => {
    const { current: caja } = pista;
    anchoPuesto.current = caja.clientWidth;
    yaNoVaSola();
    caja.scrollTo({ left: caja.children[actual].offsetLeft, behavior: "instant" });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- al cambiar solo `actual` es que la pista ya ha ido: colocarla cortaría su movimiento
  }, [forma, ancho]);
  const delFoco = useNoPerderElFoco(forma);

  const ponerEn = (pagina) => { if (pagina !== actual) recordar({ ventana: paginas[pagina].ventana, icono: paginas[pagina].claves[0] || null }); };
  function alDesplazarse() {
    const { current: caja } = pista;
    // Al girar el móvil, el navegador mueve la pista antes de que se recoloque: eso no lo ha hecho la persona.
    if (caja.clientWidth !== anchoPuesto.current) return;
    const donde = entre(0, Math.round(caja.scrollLeft / caja.clientWidth), paginas.length - 1);
    if (donde === pedida.current) yaNoVaSola();
    if (pedida.current === null) ponerEn(donde);
  }
  function irA(pagina) {
    const { current: caja } = pista;
    const destino = entre(0, pagina, paginas.length - 1);
    if (destino === actual) return;
    pedida.current = destino;
    ponerEn(destino);
    caja.scrollTo({ left: caja.children[destino].offsetLeft });
  }

  return {
    actual, irA,
    // Lo que la pista escucha. Quien la mueve con el dedo, con la rueda o con el tabulador manda sobre lo que se había pedido.
    deLaPista: {
      onScroll: alDesplazarse, onPointerDown: yaNoVaSola, onWheel: yaNoVaSola,
      onFocus: (e) => { yaNoVaSola(); delFoco.onFocus(e); }, onBlur: delFoco.onBlur,
    },
  };
}
