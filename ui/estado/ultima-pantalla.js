// ---------- ui/estado/ultima-pantalla.js ----------
// La última pantalla visitada de cada área ({ fooddraft: "despensa", cuerpo: "perfil-peso", ... }), para que al tocar un área en el menú lateral se
// vuelva adonde se estaba. Es una comodidad del dispositivo (como la vista elegida de la despensa), no un dato de la cuenta: va en localStorage
// y, si falla, no pasa nada. Solo la usa el menú lateral: se quita con él.
import { useEffect, useState } from "react";
import { DESTINOS_NAV, barraDe, barraPorClave } from "../marco/navegacion.js";

const CLAVE = "fooddraft:ultima-pantalla";
const PERIODO = "cuerpo-periodo";

function leer() {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE) || "{}");
    return guardado && typeof guardado === "object" ? guardado : {};
  } catch (e) {
    return {};
  }
}

function guardar(ultimas) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(ultimas));
  } catch (e) {
    // sin localStorage, el área solo se recuerda mientras la app esté abierta
  }
}

// `destino`: la pantalla en la que se está, o null en la de abrir la app, que no la ha elegido nadie. `periodoRetirado`: con el permiso del
// período retirado, el aparato olvida también que lo último que se abrió en Cuerpo fue eso, y no lo vuelve a apuntar.
// Devuelve la función que dice a qué pantalla lleva un área: la última visitada en ella o, si no hay, su primera pestaña.
export function useUltimaPantalla(destino, periodoRetirado) {
  const [ultimas, setUltimas] = useState(leer);
  useEffect(() => {
    const area = destino && barraDe(destino);
    setUltimas((antes) => {
      const conEsta = area ? { ...antes, [area]: destino } : antes;
      const siguiente = periodoRetirado ? Object.fromEntries(Object.entries(conEsta).filter(([, d]) => d !== PERIODO)) : conEsta;
      guardar(siguiente);
      return siguiente;
    });
  }, [destino, periodoRetirado]);

  return (clave) => {
    // La recordada solo vale si sigue siendo de esa área: un destino que ya no existe (como `entreno-ajustes`, que pasó a ser una sección de
    // Ajustes) dejaría la pantalla en blanco.
    const recordada = ultimas[clave];
    return recordada in DESTINOS_NAV && barraDe(recordada) === clave ? recordada : barraPorClave(clave).pestanas[0].destino;
  };
}
