// ---------- ui/inicio/parada.js ----------
// Que la pista de las páginas del inicio se pare donde toca, aunque los iconos se recoloquen (el móvil gira, llega un cambio de otro aparato) mientras se
// estaba moviendo.
//
// Colocarla de golpe no para el movimiento que ya llevara, el de un punto o el del dedo al soltarla: sigue, y la deja entre dos páginas, o en otra que no
// ha elegido nadie. Tampoco lo para colocarla dos veces, ni quitarle un momento el movimiento suave. Así que se la deja acabar: mientras tanto no se
// apunta por dónde pasa (`espera`) y, cada vez que se para (`scrollend`), se la vuelve a poner en su página.
//
// Se espera hasta que lleva un rato quieta (`CALMA`), y no hasta que avise de que se ha parado: al soltar el dedo avisa varias veces, y la última puede ser
// en otra página; y al estrecharse la pantalla no avisa ninguna, porque Chrome corta el movimiento sin decirlo. Si mientras se espera los iconos se
// recolocan otra vez, vale la página de ahora: la de antes puede ser otra, o ya no existir.
//
// Hay navegadores que no avisan nunca (Safari, hasta hace poco): ahí no se espera a nada, y es el navegador quien decide dónde acaba.
import { useEffect, useRef } from "react";

const avisaAlPararse = () => "onscrollend" in window;
const CALMA = 1000; // ms. De sobra: mientras se mueve hay un `scroll` en cada fotograma, pero un móvil lento puede tardar en pintar el giro

export function useParada(pista) {
  const seMueve = useRef(false);
  const espera = useRef(null); // la página en la que tiene que acabar, si se ha recolocado mientras se movía
  const reloj = useRef(null);
  const ponerla = (pagina) => pista.current.scrollTo({ left: pista.current.children[pagina].offsetLeft, behavior: "instant" });
  function contarLaCalma() {
    clearTimeout(reloj.current);
    reloj.current = setTimeout(() => { seMueve.current = false; espera.current = null; }, CALMA);
  }

  useEffect(() => {
    const { current: caja } = pista;
    function alPararse() {
      seMueve.current = false;
      if (espera.current !== null) ponerla(espera.current); // si ya está ahí, no hace nada
    }
    caja.addEventListener("scrollend", alPararse); // React 18 no tiene `onScrollEnd`
    return () => caja.removeEventListener("scrollend", alPararse);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `ponerla` es nueva en cada pintada, pero solo usa `pista`
  }, []);

  return {
    espera,
    empieza: () => {
      seMueve.current = avisaAlPararse();
      if (espera.current !== null) contarLaCalma();
    },
    recolocar: (pagina) => {
      if (seMueve.current || espera.current !== null) {
        espera.current = pagina;
        contarLaCalma();
      }
      ponerla(pagina);
    },
  };
}
