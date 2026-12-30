// ---------- logica/gestos.js ----------
// Las cuentas de los gestos con los que se abre y se cierra el buscador de apps (ui/inicio/panel-buscar.jsx): deslizar un dedo y girar la rueda del ratón.
// Aquí solo se decide si lo que se ha hecho es ese gesto; quién lo escucha y cuándo vale, en ui/comun/deslizar.js.

// Lo que hay que recorrer (px), y siempre el doble a lo alto que a lo ancho: lo demás es un temblor, o pasar de ventana de lado.
export const RECORRIDO = 60;
const vaRecto = (x, y) => Math.abs(y) >= RECORRIDO && Math.abs(y) >= 2 * Math.abs(x);

// Hacia dónde se ha deslizado un dedo: "arriba", "abajo" o null. Solo cuenta de dónde sale y dónde está: quien se arrepiente y vuelve no ha deslizado nada.
export function sentidoDelGesto(inicio, ahora) {
  const y = ahora.y - inicio.y;
  if (!vaRecto(ahora.x - inicio.x, y)) return null;
  return y < 0 ? "arriba" : "abajo";
}

// Por dónde empieza a moverse un dedo: "alto", "lado", o null si todavía no se sabe. Con 6 px: un iPhone avisa de cada uno, y el primero puede ser un temblor;
// un Android, a partir de 8, y para entonces hay que tenerlo decidido. En diagonal justa, a lo alto, que es lo que hace Chrome.
export const SE_HA_MOVIDO = 6;
export function porDondeEmpieza(inicio, ahora) {
  const [x, y] = [Math.abs(ahora.x - inicio.x), Math.abs(ahora.y - inicio.y)];
  if (Math.max(x, y) < SE_HA_MOVIDO) return null;
  return y >= x ? "alto" : "lado";
}

// ---------- La rueda ----------
// Una rueda da un salto grande por muesca, y dos dedos en un panel táctil, muchos pequeños que siguen llegando un buen rato después de soltar (la
// inercia). Por eso se suma, y por eso, después de abrir o de cerrar algo, no se vuelve a contar hasta que lleva un momento quieta: si no, la inercia
// volvería a abrir lo que se acaba de cerrar.
export const RUEDA_QUIETA = 200; // ms sin girar
// Lo que mide cada `deltaMode`, en px: píxeles, líneas (un ratón en Firefox: tres por muesca) y páginas.
const EN_PX = [1, 20, 400];

// La cuenta es `{ x, y, cuando, gastada }`. Gastada: hasta que no pare, no cuenta nada.
export const ruedaGastada = (cuando) => ({ x: 0, y: 0, cuando, gastada: true });

// `giro`: el evento `wheel`. Devuelve la cuenta nueva y si con esto se abre: girar hacia abajo es lo que traería a la vista lo que sigue, como deslizar un
// dedo hacia arriba. Con Control no se gira, se amplía la página.
export function sumarRueda(cuenta, { deltaX, deltaY, deltaMode, ctrlKey, timeStamp }) {
  const sigue = timeStamp - cuenta.cuando < RUEDA_QUIETA;
  if (ctrlKey || (sigue && cuenta.gastada)) return { cuenta: ruedaGastada(timeStamp), abre: false };
  const x = (sigue ? cuenta.x : 0) + deltaX * EN_PX[deltaMode];
  const y = (sigue ? cuenta.y : 0) + deltaY * EN_PX[deltaMode];
  const abre = y > 0 && vaRecto(x, y);
  return { cuenta: abre ? ruedaGastada(timeStamp) : { x, y, cuando: timeStamp, gastada: false }, abre };
}
