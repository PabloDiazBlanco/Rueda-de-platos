// ---------- ui/comun/a-medias.js ----------
// Saber si hay algo a medio escribir que se perdería al cambiar de pantalla: una ventana de editar abierta, una rutina sin guardar,
// unas recetas recién pedidas. Lo usan dos: el aviso (notificación) que se acaba de pulsar, que cambia de pantalla desde fuera de la app y
// espera a que no quede nada (ui/estado/avisos.js), y la navegación, que antes de salir pregunta «¿Salir sin guardar?» (ui/estado/navegacion.js).
//
// Lo dice cada pieza mientras lo tiene, con un contador compartido como el de bloqueo-scroll.js. Las ventanas (`ModalShell`,
// `CapaCompleta`) lo dicen ellas solas, salvo las que solo enseñan algo (`soloVer`): así, una ventana nueva queda protegida aunque quien
// la escriba no se acuerde. Una pantalla con un formulario propio usa `useAMedias` o `useSinGuardar`.
import { useEffect, useState, useSyncExternalStore } from "react";

let cuantas = 0;
const oyentes = new Set();
function sumar(n) {
  cuantas += n;
  oyentes.forEach((avisar) => avisar());
}

// Mientras el componente esté montado (y `activo`), hay algo a medias.
export function useAMedias(activo = true) {
  useEffect(() => {
    if (!activo) return undefined;
    sumar(1);
    return () => sumar(-1);
  }, [activo]);
}

// Para un formulario que sigue en pantalla después de guardar: a medias si `valores` no es lo de cuando se abrió. Devuelve la
// función que hay que llamar al guardar, para que lo de ahora sea lo guardado.
export function useSinGuardar(valores) {
  const ahora = JSON.stringify(valores);
  const [guardado, setGuardado] = useState(ahora);
  useAMedias(ahora !== guardado);
  return () => setGuardado(ahora);
}

// ¿Ha cambiado `valores` desde que se abrió la ventana? Lo que mira la pregunta «¿Salir sin guardar?» (`hayCambios`, ui/comun/ventana.js).
export function useHaCambiado(valores) {
  const ahora = JSON.stringify(valores);
  const [alAbrir] = useState(ahora);
  return ahora !== alAbrir;
}

const escuchar = (avisar) => {
  oyentes.add(avisar);
  return () => oyentes.delete(avisar);
};
export const hayAlgoAMedias = () => cuantas > 0;
export const useHayAlgoAMedias = () => useSyncExternalStore(escuchar, hayAlgoAMedias);
