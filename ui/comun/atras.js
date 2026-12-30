// ---------- ui/comun/atras.js ----------
// Lo que se cierra con «atrás» (el gesto del móvil, el botón ◁ de Android, la flecha del navegador) y con Escape: una ventana, una hoja, el
// interior de la nevera, el entreno en curso, un paso del alta. Un registro compartido, como a-medias.js y bloqueo-scroll.js: cada pieza se
// apunta mientras está abierta, y «atrás» cierra **la última en abrirse**. Las cajas comunes (`ModalShell`, `CapaCompleta`, `HojaInferior`,
// `MarcoPanel`) lo hacen ellas solas: una ventana nueva ya se cierra así sin que quien la escriba se acuerde.
//
// Va aparte de a-medias.js: aquel dice qué se perdería y este qué se cierra. Una hoja que solo enseña algo está aquí y no allí.
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";

let siguiente = 1;
let piezas = []; // de la primera en abrirse a la última
const oyentes = new Set();
function cambiar(nuevas) {
  piezas = nuevas;
  oyentes.forEach((avisar) => avisar());
}

// - `cerrar`: lo mismo que su botón de cerrar o de volver. Si la pieza no se deja (está borrando algo), basta con que no haga nada: sigue
//   apuntada, y el «atrás» no cuenta.
// - `activo`: si ahora mismo hay algo que cerrar. Una pieza que tarda en desaparecer se da de baja al empezar a cerrarse.
// - `hayCambios`: cerrarla perdería algo, así que antes se pregunta («¿Salir sin guardar?», ui/comun/salir-sin-guardar.jsx). La × y tocar fuera
//   siguen sin preguntar.
// - `cuantas`: cuántos «atrás» se come (los pasos avanzados del alta). La pregunta, ninguno: vive sobre el de lo que protege.
export function useAtras(cerrar, { activo = true, hayCambios = false, cuantas = 1 } = {}) {
  // El turno se coge al pintar y no en un efecto: los efectos de React van de hijo a padre, y si dos piezas se abren a la vez (una hoja y la
  // ventana que lleva dentro) ganaría la de debajo.
  const orden = useMemo(() => (activo ? siguiente++ : 0), [activo]);
  // En una referencia: `cerrar` casi siempre es una función escrita en línea, y que cambie en cada pintado no mueve a la pieza de sitio.
  const ahora = useRef(null);
  useEffect(() => { ahora.current = { cerrar, hayCambios }; });
  useEffect(() => {
    if (!activo) return undefined;
    const pieza = { orden, cuantas, ahora };
    cambiar([...piezas, pieza].sort((a, b) => a.orden - b.orden));
    return () => cambiar(piezas.filter((p) => p !== pieza));
  }, [activo, orden, cuantas]);
}

// Cierra la última pieza abierta. Si perdería algo, no la cierra: llama a `preguntar(cerrar)`. Devuelve si había alguna.
export function cerrarLaUltima(preguntar) {
  const ultima = piezas[piezas.length - 1];
  if (!ultima) return false;
  const { cerrar, hayCambios } = ultima.ahora.current;
  if (hayCambios) preguntar(cerrar);
  else cerrar();
  return true;
}

// ¿Hay algo abierto ahora mismo? Para quien lo pregunta en un gesto y no al pintar.
export const hayAlgoAbierto = () => piezas.length > 0;

const escuchar = (avisar) => {
  oyentes.add(avisar);
  return () => oyentes.delete(avisar);
};
const sumarPasos = () => piezas.reduce((suma, p) => suma + p.cuantas, 0);
// Cuántos «atrás» hacen falta para cerrar todo lo abierto.
export const usePasosAbiertos = () => useSyncExternalStore(escuchar, sumarPasos);
