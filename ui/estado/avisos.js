// ---------- ui/estado/avisos.js ----------
// Lleva a la pantalla de la que habla el aviso (notificación push) que se acaba de pulsar. Lo dice el service worker (sw.js,
// `notificationclick`) de dos maneras: en la «#» de la dirección, si ha tenido que abrir la app, o con un mensaje, si ya estaba
// abierta y solo la ha puesto delante. A qué pantalla va cada uno, en logica/buzon-avisos.js (`destinoDeAviso`).
//
// El mensaje lo recibe index.html, no este hook: puede llegar con la página cargando o en la pantalla de entrar, cuando la app aún no
// está montada. Lo deja en `window.avisoPulsado` y avisa con el evento «aviso-pulsado».
import { useEffect, useRef, useState } from "react";
import { avisoDeLaDireccion } from "buzon-avisos";

// Lo que se espera a que se cierre lo que hubiera a medias. Pasado ese rato, quien lo pulsó ya está a otra cosa, y cambiarle de
// pantalla al cerrar una ventana sería un salto sin motivo.
const ESPERA_MAX_MS = 10 * 60 * 1000;
const conHora = (aviso) => aviso && { ...aviso, hora: Date.now() };
const delMensaje = () => conHora(window.avisoPulsado || null);
const deLaDireccion = (almohadilla = window.location.hash) => conHora(avisoDeLaDireccion(almohadilla));

// Al usarlo, y no antes, se borra de donde estaba: si no, recargar volvería a esa pantalla; y si se borrara nada más leerlo, se
// perdería al recargar para actualizar la app. Eso protege solo al que abrió la app, que sigue en la dirección. El que llega con la app ya abierta
// se pierde si se recarga antes de atenderlo, venga en un mensaje o en la «#» (que la historia de la app quita de la dirección al momento).
// De la dirección se borra solo la «#» de un aviso: el resto (`?emulador=1`) se queda.
function olvidar() {
  window.avisoPulsado = null;
  if (deLaDireccion()) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
}

// `listo`: la app ya se ve (con los datos cargados y el alta hecha) y no hay nada a medio escribir (ui/comun/a-medias.js). Hasta
// entonces, el aviso espera: quien lo pulsa con la sesión cerrada llega a su pantalla después de entrar. `abrir({ aviso, dia })` se
// llama una vez por cada aviso pulsado; si se pulsan dos mientras se espera, vale el último. Devuelve la función que olvida el que
// espera, para cuando la persona se va ella a otra pantalla: si no, al irse de lo que tenía a medias acabaría en la del aviso.
export function useAvisoPulsado(listo, abrir) {
  const [pulsado, setPulsado] = useState(() => delMensaje() || deLaDireccion());
  // El último atendido. Con el estado no basta: `abrir` cambia de pantalla, y si es dentro de un toque (cerrar lo que había a medias), React pinta
  // ese cambio antes que el `setPulsado(null)`. El aviso seguiría ahí, se atendería otra vez, y así sin fin: la página se quedaba congelada.
  const atendido = useRef(null);

  useEffect(() => {
    const alPulsar = () => setPulsado(delMensaje());
    // Por si el navegador lleva a la dirección del aviso la ventana que ya había, en vez de abrir otra. La «#» se mira en el propio cambio: de la
    // dirección ya la ha quitado la historia de la app (ui/estado/historia.js).
    const alCambiarLaDireccion = (e) => {
      const { hash } = new URL(e.newURL);
      setPulsado((antes) => deLaDireccion(hash) || antes);
    };
    window.addEventListener("aviso-pulsado", alPulsar);
    window.addEventListener("hashchange", alCambiarLaDireccion);
    return () => {
      window.removeEventListener("aviso-pulsado", alPulsar);
      window.removeEventListener("hashchange", alCambiarLaDireccion);
    };
  }, []);

  useEffect(() => {
    if (!listo || !pulsado || atendido.current === pulsado) return;
    atendido.current = pulsado;
    olvidar();
    setPulsado(null);
    if (Date.now() - pulsado.hora > ESPERA_MAX_MS) return;
    // Los campos que se guardan al salir de ellos (los pasos, los gramos de la despensa) guardan ahora lo que se estuviera escribiendo.
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    abrir(pulsado);
  }, [listo, pulsado, abrir]);

  return () => {
    olvidar();
    setPulsado(null);
  };
}
