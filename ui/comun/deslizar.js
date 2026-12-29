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
// un dedo para moverse por ella, y entonces tampoco hay gesto.
import { useEffect, useLayoutEffect, useRef } from "react";
import { ruedaGastada, sentidoDelGesto, sumarRueda } from "gestos";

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
