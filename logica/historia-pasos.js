// ---------- logica/historia-pasos.js ----------
// Las cuentas del «atrás» del navegador (el gesto del móvil, el botón ◁ de Android y la flecha del navegador). El navegador solo avisa a la
// página si hay entradas suyas en la historia, así que la app mantiene una por cada cosa que se puede deshacer: los pasos de la pila
// (logica/pila-navegacion.js) y las ventanas abiertas (ui/comun/atras.js). Cada entrada lleva solo un número, y nunca dice qué pantalla es:
// una ventana que se cierra con su × dejaría una entrada falsa; con números, solo hay que cuadrar la cuenta.
//
// La regla que lo sostiene: **nunca se crea una entrada sin un toque de la persona.** Chrome se salta, al volver atrás, las páginas que crean
// entradas sin que nadie las haya tocado, y después de un «atrás» el toque de antes ya no cuenta. Una sola entrada mal creada marca todas las
// de la página, y el siguiente «atrás» saca de la app se esté donde se esté
// (chromium.googlesource.com, docs/history_manipulation_intervention.md). Moverse por las que ya existen (`history.go`) sí se puede siempre.
//
// Aquí solo están las cuentas: quien llama al navegador y escucha es ui/estado/historia.js. Sin imports.
//
// - `quiere`: cuántas entradas hacen falta ahora.
// - `esta`: en cuál se está.
// - `cima`: la más alta que existe. Las de por delante se aprovechan, porque son solo números y valen para cualquier cosa.
// - `tocado`: si la persona ha tocado la página desde su último «atrás» (o desde que se cargó).
// - `destino`: a cuál va el `history.go` que está en marcha, o null.
// - `repetido`: ese `history.go` ya es el segundo intento.
// - `escrita`: se ha dado por hecho un `history.go` que no contestaba (`alVencer`), y su respuesta puede llegar tarde.
export const CUENTAS_INICIALES = { quiere: 0, esta: 0, cima: 0, tocado: false, destino: null, repetido: false, escrita: false };

// Al cargar la página: el número que trae la entrada en la que se está (tras recargar, la historia conserva los suyos).
export const cuentasAlAbrir = (paso) => ({ ...CUENTAS_INICIALES, esta: paso || 0, cima: paso || 0 });

// Lo siguiente que hay que hacer para que `esta` llegue a `quiere`.
export function queHacer({ quiere, esta, cima, tocado, destino }) {
  if (destino !== null) return { hacer: "esperar" };
  if (quiere === esta) return { hacer: "nada" };
  if (quiere < esta) return { hacer: "ir", a: quiere };
  if (cima > esta) return { hacer: "ir", a: Math.min(quiere, cima) };
  return { hacer: tocado ? "crear" : "esperar" };
}

// Las teclas que Chrome no cuenta como un toque de la persona.
const TECLAS_QUE_NO_CUENTAN = ["Escape", "Alt", "AltGraph", "Control", "Shift", "Meta"];
export const esToque = (evento) => evento.type !== "keydown" || !TECLAS_QUE_NO_CUENTAN.includes(evento.key);

export const alTocar = (cuentas) => ({ ...cuentas, tocado: true, escrita: false });
export const alPedirIr = (cuentas, a) => ({ ...cuentas, destino: a });
// Crear una entrada borra las que había por delante.
export const alCrear = (cuentas) => ({ ...cuentas, esta: cuentas.esta + 1, cima: cuentas.esta + 1 });

// Ha cambiado la entrada (`popstate`). `paso`: su número, o null si no lleva. Contesta las cuentas nuevas y, además:
// - `atras`: es un «atrás» de la persona. Se deshace **una** cosa, sea cual sea el salto (con el botón apretado se puede saltar varias).
// - `numerar`: la entrada es de un cambio de «#» (un aviso, o la dirección tocada a mano), que crea una sin número: hay que ponérselo. Lleva el
//   siguiente, como cualquier otra, aunque no haya nada más que deshacer: sobra una, y se quita sola al cuadrar. Con el número de la de debajo
//   habría dos iguales, los saltos se quedarían cortos y su respuesta parecería un «atrás» de la persona.
// Un «atrás» puede llegar al mismo número en el que se estaba: el que escribe `alVencer` puede ser el de la entrada de debajo.
export function alLlegar(cuentas, paso) {
  if (paso === null) return { cuentas: { ...alCrear(cuentas), tocado: false, destino: null }, atras: false, numerar: true };
  const llegado = { ...cuentas, esta: paso, cima: Math.max(cuentas.cima, paso), destino: null, repetido: false, escrita: false };
  const esLaPedida = paso === cuentas.destino || (cuentas.escrita && paso === cuentas.esta);
  if (esLaPedida) return { cuentas: llegado, atras: false, numerar: false };
  return { cuentas: { ...llegado, tocado: false }, atras: paso <= cuentas.esta, numerar: false };
}

// El `history.go` no ha contestado a tiempo: la historia está recortada, o lo ha anulado otro «atrás» casi a la vez. `paso` es el número de la
// entrada en la que se está **de verdad**, y manda sobre lo que se había pedido: dar por creada una entrada que no existe haría que el «atrás»
// siguiente sacara de la app con un formulario a medias.
// - De más (`paso` > `quiere`): se escribe ese número en la entrada (`escribir`) y no se insiste.
// - De menos: se intenta una vez más, por si las de delante siguen ahí; si tampoco, se dan por perdidas y se crearán con el próximo toque.
export function alVencer(cuentas, paso) {
  const { quiere, cima, repetido } = cuentas;
  if (paso > quiere) return { cuentas: { ...cuentas, esta: quiere, cima: quiere, destino: null, repetido: false, escrita: true }, escribir: true };
  return { cuentas: { ...cuentas, esta: paso, cima: repetido ? paso : cima, destino: null, repetido: !repetido }, escribir: false };
}
