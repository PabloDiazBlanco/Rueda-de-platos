// ---------- ui/inicio/medida.js ----------
// Cuántas filas de iconos caben en el inicio y, con eso, sus páginas (`enPaginas`, logica/inicio-disposicion.js). El inicio nunca se alarga hacia abajo:
// lo que no cabe pasa a la página de al lado.
//
// Se mide todo lo que no son los iconos, y nunca la propia pista: **ninguna de estas medidas cambia según quepan más o menos filas**. Si no, sería una
// rueda sin fin: cuando no cabe ni una, a la pista se le da el alto de una; medida entonces, diría que sí cabe; y vuelta a empezar.
// - El alto es el de la pantalla **con la barra de direcciones del navegador a la vista** (la `sonda`, de `100svh`), que no cambia al esconderse esa
//   barra a mitad de uso. Se pinta con el de verdad (`100dvh`, Shell): como mucho queda un hueco abajo.
// - La cabecera, el aviso de la política, los puntos y el pie (la barra y la pastilla del entreno) se miden de verdad: con la letra grande crecen.
//   Los márgenes van por dentro de esas cajas, para que también cuenten.
// - Todas las filas miden lo de la del nombre más alto: uno de dos líneas no puede hacer que en una página quepa una menos que en otra.
import { useLayoutEffect, useState } from "react";
import { enPaginas, filasQueCaben, iconosPorPagina } from "inicio-disposicion";

export const HUECO_ENTRE_FILAS = 17;
// Lo que la pista deja alrededor de los iconos, porque recorta lo que se sale de ella: el punto rojo y el marco del foco.
export const AIRE = { arriba: 10, abajo: 6 };

const SIN_MEDIR = { filas: 1000 }; // todos en una página: la primera pintada solo sirve para medirlos, y no se llega a ver
const altoDe = ({ current: caja }) => (caja ? caja.getBoundingClientRect().height : 0);

// La página entera, mientras se está en el inicio (sus reglas, en Shell). Con todo a la vista, no se mueve. Si no cabe ni una fila (`filas` es 0) se
// desplaza como cualquier otra, y lo que se trae a la vista con el teclado no se queda detrás de la cabecera ni del pie. Los dos márgenes, justos: con el
// de arriba de todas las pantallas (118 px, Shell) queda tan poco sitio que el navegador cree que el icono no cabe, y no mueve nada.
function useSinDesplazar({ filas, cabecera, pie }) {
  const quieta = filas > 0;
  useLayoutEffect(() => {
    const { classList, style } = document.documentElement;
    const clases = quieta ? ["en-el-inicio", "inicio-quieto"] : ["en-el-inicio"];
    classList.add(...clases);
    if (!quieta) Object.assign(style, { scrollPaddingTop: `${cabecera}px`, scrollPaddingBottom: `${pie}px` });
    return () => {
      classList.remove(...clases);
      Object.assign(style, { scrollPaddingTop: "", scrollPaddingBottom: "" });
    };
  }, [quieta, cabecera, pie]);
}

// ¿Se está en el inicio y la página no se desplaza? Lo dice lo que hay puesto, y no la clase: los navegadores que no conocen `dvh` no la cumplen (Shell), y ahí
// un dedo a lo alto sigue siendo para moverla.
export const laPaginaEstaQuieta = () => getComputedStyle(document.documentElement).overflowY === "hidden";

// `ventanas`: las de `useOrdenar` (ui/estado/ordenar.js). `cajas`: dónde está cada pieza (`{ sonda, cabecera, aviso, pista, puntos, pie }`, de `useRef`). Devuelve las páginas y
// cuántos iconos lleva cada una; `forma`, que cambia solo si cambia el reparto; lo que mide una fila (`fila`) y lo que hay de ancho (`ancho`).
export function usePaginas(ventanas, cajas) {
  const [medida, setMedida] = useState(SIN_MEDIR);
  const porPagina = iconosPorPagina(medida.filas);
  const paginas = enPaginas(ventanas, porPagina);
  const forma = paginas.map(({ ventana, claves }) => [ventana, ...claves].join(" ")).join("/");
  useSinDesplazar(medida);

  // La primera cuenta, antes de que se pinte nada. Después, cada vez que algo de eso cambia de tamaño. Con otro reparto se empieza de nuevo, porque los
  // iconos que cambian de página son otros botones; y al abrir la app, cuando llega el pie, que se monta después que los iconos.
  useLayoutEffect(() => {
    const { sonda, cabecera, aviso, pista, puntos, pie } = cajas;
    const iconos = [...pista.current.querySelectorAll("[data-icono]")]; // no la × de quitar, que va encima
    function medir() {
      const fila = Math.max(...iconos.map((icono) => icono.getBoundingClientRect().height));
      const alto = altoDe(sonda) - [cabecera, aviso, puntos, pie].reduce((suma, caja) => suma + altoDe(caja), AIRE.arriba + AIRE.abajo);
      const nueva = { filas: filasQueCaben({ alto, fila, hueco: HUECO_ENTRE_FILAS }), fila, cabecera: altoDe(cabecera), pie: altoDe(pie), ancho: pista.current.clientWidth };
      setMedida((antes) => (Object.keys(nueva).every((k) => antes[k] === nueva[k]) ? antes : nueva));
    }
    medir();
    const vigia = new ResizeObserver(medir);
    [...Object.values(cajas).map((caja) => caja.current).filter(Boolean), ...iconos].forEach((caja) => vigia.observe(caja));
    return () => vigia.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `cajas` es nueva en cada pintada, pero las cajas son siempre las mismas
  }, [forma, cajas.pie.current]);

  return { paginas, porPagina, forma, fila: medida.fila, ancho: medida.ancho };
}
