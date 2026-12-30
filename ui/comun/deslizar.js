// ---------- ui/comun/deslizar.js ----------
// Los gestos del buscador de apps (ui/estado/buscador.js, ui/inicio/panel-buscar.jsx): un dedo que se desliza a lo alto, y la rueda del ratón. Si lo hecho es
// ese gesto lo dice logica/gestos.js; aquí se escucha.
//
// **Se cumple al soltar el dedo, y nunca antes.** Una entrada en la historia del navegador solo vale si la crea un toque (ui/estado/historia.js), y para el
// navegador el toque es soltar: abierto a mitad del gesto, el buscador se quedaría sin la suya y «atrás» saldría de la app. Además, si el móvil se queda con
// el dedo (una llamada, su propio gesto desde el borde), manda `pointercancel` y no se abre nada.
//
// Para que el navegador deje soltar, y no se quede él con el dedo para desplazar la página, donde se hace el gesto lleva `touch-action: pan-x pinch-zoom`
// (Shell, ui/marco/cabecera.jsx): pasar de ventana de lado y ampliar con dos dedos siguen siendo suyos. Con la pantalla ampliada no lo lleva, porque hace falta
// un dedo para moverse por ella, y entonces tampoco hay gesto. Donde está esa regla hace falta también `useSinImpulso`.
import { useEffect, useLayoutEffect, useRef } from "react";
import { porDondeEmpieza, ruedaGastada, sentidoDelGesto, sumarRueda } from "gestos";

// ¿Está la pantalla ampliada con dos dedos? Un pelo de margen: al volver a como estaba, algún navegador se queda en 1,0001.
export const estaAmpliada = () => !!window.visualViewport && window.visualViewport.scale > 1.01;

// Lo deja escrito en la página (`html.ampliada`), que es lo que miran esas reglas de `touch-action`.
export function useMarcaDeAmpliada() {
  useEffect(() => {
    const ventana = window.visualViewport;
    if (!ventana) return undefined;
    const marcar = () => document.documentElement.classList.toggle("ampliada", estaAmpliada());
    marcar();
    ventana.addEventListener("resize", marcar);
    return () => ventana.removeEventListener("resize", marcar);
  }, []);
}

// Lo que se llama desde una escucha que no se cambia en cada pintada.
function useLoDeAhora(cosas) {
  const ahora = useRef(cosas);
  useLayoutEffect(() => { ahora.current = cosas; });
  return ahora;
}

// Llama a `alDeslizar` cuando un dedo se desliza hacia `sentido` («arriba», «abajo»). `puede(evento)`: si vale empezar ahí y ahora; se pregunta otra vez al
// soltar, por si entretanto se ha abierto algo. Un segundo dedo lo anula. El ratón no desliza: para él está la rueda.
export function useDeslizar(sentido, alDeslizar, puede) {
  const ahora = useLoDeAhora({ alDeslizar, puede });
  useEffect(() => {
    let dedo = null; // { id, x, y }
    const alPulsar = (e) => {
      const empieza = e.isPrimary && e.pointerType !== "mouse" && ahora.current.puede(e);
      dedo = empieza ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
    };
    const alSoltar = (e) => {
      const de = dedo;
      dedo = null;
      if (!de || de.id !== e.pointerId || !ahora.current.puede(e)) return;
      if (sentidoDelGesto(de, { x: e.clientX, y: e.clientY }) === sentido) ahora.current.alDeslizar();
    };
    const alPerderlo = () => { dedo = null; };
    const escuchas = [["pointerdown", alPulsar], ["pointerup", alSoltar], ["pointercancel", alPerderlo]];
    escuchas.forEach(([que, funcion]) => document.addEventListener(que, funcion));
    return () => escuchas.forEach(([que, funcion]) => document.removeEventListener(que, funcion));
  }, [sentido, ahora]);
}

// Lo que se desplaza a lo alto dentro de `caja`, si `pieza` está en ello: una carpeta, una ventana o la lista del buscador, abiertas encima.
function seDesplazaPorDentro(pieza, caja) {
  for (let e = pieza; e && e !== caja; e = e.parentElement) {
    if (e.scrollHeight > e.clientHeight && /auto|scroll/.test(getComputedStyle(e).overflowY)) return true;
  }
  return false;
}

// **El impulso.** Al soltar un dedo que va deprisa, Chrome cuenta con que la página siga deslizándose un rato, también donde `touch-action` no la deja moverse.
// Mientras tanto, hasta un segundo largo, gasta el primer toque en pararla: quien abre el buscador y toca enseguida una app tendría que tocarla dos veces. No
// pasa si la página se queda con el movimiento (`preventDefault`), y soltar el dedo sigue contando como un toque.
//
// Va en `caja`, la que lleva esa regla. Solo con un dedo que empieza a lo alto: de lado se pasa de ventana, con dos se amplía, y **lo que se abre encima se
// desplaza como siempre**. Se decide una vez por gesto, como el navegador: quien empieza a lo alto y se tuerce no pasa de ventana. `puede()`: si la página no
// se desplaza ahora; sin él, no se escucha, porque una escucha así retrasa el desplazamiento de lo que tiene dentro.
export function useSinImpulso(caja, puede) {
  const ahora = useLoDeAhora({ puede });
  const hayQueMirar = !!puede;
  useEffect(() => {
    if (!hayQueMirar) return undefined;
    const donde = caja.current;
    let dedo = null; // { x, y, empieza }
    const alPoner = (e) => {
      const [{ clientX: x, clientY: y }] = e.touches;
      const vale = e.touches.length === 1 && !estaAmpliada() && ahora.current.puede() && !seDesplazaPorDentro(e.target, donde);
      dedo = vale ? { x, y, empieza: null } : null;
    };
    const alMover = (e) => {
      if (e.touches.length > 1) dedo = null; // el segundo puede estar fuera de `caja`, y entonces no se le ha visto llegar
      if (!dedo) return;
      const [{ clientX: x, clientY: y }] = e.touches;
      dedo.empieza = dedo.empieza || porDondeEmpieza(dedo, { x, y });
      if (dedo.empieza === "alto" && e.cancelable) e.preventDefault();
    };
    donde.addEventListener("touchstart", alPoner, { passive: true });
    donde.addEventListener("touchmove", alMover, { passive: false });
    return () => {
      donde.removeEventListener("touchstart", alPoner);
      donde.removeEventListener("touchmove", alMover);
    };
  }, [caja, hayQueMirar, ahora]);
}

// Llama a `alGirar` cuando se gira la rueda hacia abajo (o se deslizan dos dedos en un panel táctil). Mientras no se pueda (`puede(evento)`), se da por gastada: lo
// que siga llegando de antes no cuenta al llegar al inicio ni al cerrar algo.
export function useRueda(alGirar, puede) {
  const ahora = useLoDeAhora({ alGirar, puede });
  useEffect(() => {
    let cuenta = ruedaGastada(performance.now());
    const girar = (e) => {
      const giro = ahora.current.puede(e) ? sumarRueda(cuenta, e) : { cuenta: ruedaGastada(e.timeStamp), abre: false };
      cuenta = giro.cuenta;
      if (giro.abre) ahora.current.alGirar();
    };
    window.addEventListener("wheel", girar, { passive: true });
    return () => window.removeEventListener("wheel", girar);
  }, [ahora]);
}
