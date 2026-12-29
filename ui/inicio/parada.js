// ---------- ui/inicio/parada.js ----------
// Que la pista de las páginas del inicio se pare donde toca, aunque los iconos se recoloquen (el móvil gira, llega un cambio de otro aparato) mientras se
// estaba moviendo.
//
// Colocarla de golpe no para el movimiento que ya llevara, el de un punto o el del dedo al soltarla: sigue, y la deja entre dos páginas, o en otra que no
// ha elegido nadie. Tampoco lo para colocarla dos veces, ni quitarle un momento el movimiento suave. Así que se la deja acabar: mientras tanto no se
// apunta por dónde pasa (`espera`) y, cada vez que se para (`scrollend`), se la vuelve a poner en su página.
//
// Hay navegadores que no avisan de que se ha parado (Safari, hasta hace poco): ahí no se espera a nada, y es el navegador quien decide dónde acaba.
import { useEffect, useRef } from "react";

const avisaAlPararse = () => "onscrollend" in window;
const CALMA = 300; // ms. Al soltar el dedo se para varias veces seguidas, y la última puede ser en otra página

export function useParada(pista) {
  const seMueve = useRef(false);
  const espera = useRef(null); // la página en la que tiene que acabar, si se ha recolocado mientras se movía
  const reloj = useRef(null);
  const ponerla = (pagina) => pista.current.scrollTo({ left: pista.current.children[pagina].offsetLeft, behavior: "instant" });

  useEffect(() => {
    const { current: caja } = pista;
    function alPararse() {
      seMueve.current = false;
      if (espera.current === null) return;
      ponerla(espera.current); // si ya está ahí, no hace nada
      clearTimeout(reloj.current);
      reloj.current = setTimeout(() => { espera.current = null; }, CALMA);
    }
    caja.addEventListener("scrollend", alPararse); // React 18 no tiene `onScrollEnd`
    return () => caja.removeEventListener("scrollend", alPararse);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `ponerla` es nueva en cada pintada, pero solo usa `pista`
  }, []);

  return {
    espera,
    empieza: () => { seMueve.current = avisaAlPararse(); },
    recolocar: (pagina) => {
      clearTimeout(reloj.current);
      if (seMueve.current) espera.current = pagina;
      ponerla(pagina);
    },
  };
}
