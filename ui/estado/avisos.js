// ---------- ui/estado/avisos.js ----------
// Lleva a la pantalla de la que habla el aviso (notificación push) que se acaba de pulsar. Lo dice el service worker (sw.js,
// `notificationclick`) de dos maneras: en la «#» de la dirección, si ha tenido que abrir la app, o con un mensaje, si ya estaba
// abierta y solo la ha puesto delante. A qué pantalla va cada uno, en logica/buzon-avisos.js (`destinoDeAviso`).
import { useEffect, useState } from "react";
import { avisoDeLaDireccion } from "buzon-avisos";

// `listo`: la app ya se ve (con los datos cargados y el alta hecha). Hasta entonces, el aviso espera: quien lo pulsa con la sesión
// cerrada llega a su pantalla después de entrar. `abrir({ aviso, dia })` se llama una vez por cada aviso pulsado.
export function useAvisoPulsado(listo, abrir) {
  const [pulsado, setPulsado] = useState(() => avisoDeLaDireccion(window.location.hash));

  // Se quita de la dirección nada más leerlo: si no, recargar (o abrir la app otra vez donde se dejó) volvería a esa pantalla.
  // Solo la «#» de un aviso: el resto de la dirección, como `?emulador=1`, se queda.
  useEffect(() => {
    if (avisoDeLaDireccion(window.location.hash)) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return undefined;
    const alLlegar = ({ data }) => {
      if (data && data.tipo === "aviso-pulsado") setPulsado({ aviso: data.aviso, dia: data.dia });
    };
    navigator.serviceWorker.addEventListener("message", alLlegar);
    return () => navigator.serviceWorker.removeEventListener("message", alLlegar);
  }, []);

  useEffect(() => {
    if (!listo || !pulsado) return;
    setPulsado(null);
    abrir(pulsado);
  }, [listo, pulsado, abrir]);
}
