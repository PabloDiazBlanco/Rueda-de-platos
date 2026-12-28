// ---------- logica/pila-navegacion.js ----------
// Por dónde se ha ido pasando: la lista de pantallas que hay debajo de la que se ve, para que la flecha y el «atrás» del móvil deshagan los
// pasos de uno en uno. Cada paso es:
// - `destino` y `params`: la pantalla y los datos con que se abrió (qué rutina, qué día).
// - `recuerdo`: lo que la propia pantalla ha apuntado para volver a como estaba (la búsqueda, los filtros, el mes). Va aparte de `params`: así,
//   tocar otra vez la pestaña en la que ya se está sigue sin hacer nada, aunque se haya filtrado algo entretanto.
// - `scroll`: por dónde iba la página al salir de ella.
//
// El primer paso es la base, donde abre la app, y no se quita nunca. No se guarda en ningún sitio: al recargar se empieza en ella.
// Todas las funciones devuelven una lista nueva, o **la misma** si no hay que moverse: con eso sabe quien llama (ui/estado/navegacion.js) que no
// tiene nada que hacer ni que preguntar. Quién cuelga de quién lo dice ui/marco/navegacion.js y llega en `antepasados`. Sin imports.

// De la ficha de un ejercicio se va a un entreno, de ahí a otra ficha, y así sin fin. Pasado este tope se olvida el más antiguo después de la base.
export const TOPE_DE_PASOS = 20;

const crearPaso = (destino, params) => ({ destino, params: params || null, recuerdo: null, scroll: 0 });
export const pasoActual = (pila) => pila[pila.length - 1];
export const pilaInicial = (destino) => [crearPaso(destino, null)];

const mismoPaso = (a, b) => a.destino === b.destino && JSON.stringify(a.params) === JSON.stringify(b.params);
const mismaPila = (a, b) => a.length === b.length && a.every((paso, i) => mismoPaso(paso, b[i]));
const cambiarElUltimo = (pila, cambios) => [...pila.slice(0, -1), { ...pasoActual(pila), ...cambios }];

// Una pestaña, un icono del inicio o un aviso pulsado: se olvida lo recorrido y debajo queda de dónde cuelga la pantalla. Así la barra de abajo
// no deja un rastro de diez pestañas que recorrer hacia atrás, que es lo habitual en Android. `deNuevo`: aunque ya se esté ahí (el aviso lleva a
// su día un menú que se dejó en otro).
// La casita lleva a la propia base: es quitar todo lo que tiene encima, y no abrirla otra vez.
export function empezar(pila, destino, params, antepasados, { deNuevo = false } = {}) {
  if (destino === pila[0].destino) return alInicio(pila);
  const nueva = [pila[0], ...antepasados.map((d) => crearPaso(d, null)), crearPaso(destino, params)];
  return mismaPila(pila, nueva) && !deNuevo ? pila : nueva;
}

// Un enlace dentro de una pantalla: un paso más.
export function entrar(pila, destino, params) {
  const paso = crearPaso(destino, params);
  if (mismoPaso(pasoActual(pila), paso)) return pila;
  const nueva = [...pila, paso];
  return nueva.length > TOPE_DE_PASOS ? [nueva[0], ...nueva.slice(2)] : nueva;
}

export const volver = (pila) => (pila.length > 1 ? pila.slice(0, -1) : pila);

// La propia pantalla, al terminar (guardar una rutina, borrar un entreno): se corta hasta ese destino, que vuelve como estaba, o con los `params`
// nuevos si los hay. Si no está debajo (se llegó por otro lado), como `empezar`.
export function volverA(pila, destino, params, antepasados) {
  const i = pila.map((paso) => paso.destino).lastIndexOf(destino);
  if (i < 0) return empezar(pila, destino, params, antepasados);
  const cortada = pila.slice(0, i + 1);
  if (params && !mismoPaso(cortada[i], crearPaso(destino, params))) return [...cortada.slice(0, -1), crearPaso(destino, params)];
  return cortada.length === pila.length ? pila : cortada;
}

export const alInicio = (pila) => (pila.length > 1 ? [pila[0]] : pila);

// Lo que la pantalla de ahora quiere recordar, sin moverse de ella.
export const anotar = (pila, datos) => cambiarElUltimo(pila, { recuerdo: { ...pasoActual(pila).recuerdo, ...datos } });
export const conScroll = (pila, scroll) => cambiarElUltimo(pila, { scroll });
