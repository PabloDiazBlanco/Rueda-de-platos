// ---------- Qué hay en el inicio, y en qué orden ----------
// Lo guardado y lo que se pinta no son lo mismo. En la cuenta está el orden que eligió la persona (`apariencia.orden`, logica/apariencia-operaciones.js),
// que puede ser de otra versión de la app: con iconos que esta copia no conoce, o sin los que han nacido después. Aquí se lee, se saca lo que toca pintar
// y se hace cada movimiento. Leer nunca cambia lo guardado, y mover solo cambia de sitio lo que se mueve: lo que no se entiende no se pinta, pero sigue ahí.
//
// `catalogo`: lo que tiene la app (ui/marco/navegacion.js).
// - `iconos`: cada icono por su clave, con `acceso` si es un acceso directo y `carpeta` si es una carpeta.
// - `inicio` y `barra`: las claves de serie, en orden.
// - `seVe(clave)`: si se le enseña a esta persona (Período, no a todas).
//
// Y tampoco es lo mismo una ventana que una página: la ventana es donde la persona puso el icono, y la página, lo que cabe en su pantalla. Una ventana
// se parte en las páginas que hagan falta (`enPaginas`), y ese reparto no se guarda: en otro móvil caben otros, y descolocaría los del primero.
import { iguales } from "sincro-sellos";

export const MAXIMO_EN_LA_BARRA = 5;
// Las que añade la persona. Páginas puede haber más, si alguna se llena.
export const MAXIMO_DE_VENTANAS = 5;
const COLUMNAS = 4;

const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const lista = (x) => (Array.isArray(x) ? x : []);
const esClave = (x) => typeof x === "string" && x !== "";

// ¿Sabe esta copia qué es? Un icono de dentro de una carpeta no se puede poner en el inicio: ahí es como si no se conociera.
const seConoce = ({ iconos, inicio, barra }, clave) => Object.prototype.hasOwnProperty.call(iconos, clave) && (inicio.includes(clave) || barra.includes(clave) || !!iconos[clave].acceso);
const sePinta = (catalogo, clave) => seConoce(catalogo, clave) && catalogo.seVe(clave);
const queSePintan = (catalogo, claves) => claves.filter((clave) => sePinta(catalogo, clave));

// Lo guardado con todo en su sitio, **también lo que no se pinta**. De aquí salen lo que se ve (`disposicion`) y lo que se guarda al mover algo: si se
// guardara lo que se ve, mover un icono borraría los que esta copia no conoce, y Período a quien hoy no lo tiene. `orden`: `{ ventanas: [[claves], …],
// barra: [claves] }`, o cualquier otra cosa. Cada ventana conserva su puesto, aunque esté vacía.
// - una clave repetida se queda una sola vez, donde aparece primero;
// - los iconos y las carpetas no se pueden quitar, así que uno que falta es nuevo: va a la barra si es de ella y cabe, y si no, al final de la última
//   ventana que se ve. Un acceso directo que falta es que se ha quitado, y no vuelve;
// - las carpetas no van en la barra, donde caben cinco: lo que no puede estar ahí pasa también al final;
// - sin nada guardado, o si no se entiende nada, lo de serie.
export function ordenEntero(orden, catalogo) {
  const { iconos, inicio, barra } = catalogo;
  const guardado = esObjeto(orden) ? orden : {};
  const puestas = new Set();
  const sinRepetir = (claves) => lista(claves).filter((clave) => esClave(clave) && !puestas.has(clave) && !!puestas.add(clave));
  const ventanas = lista(guardado.ventanas).map(sinRepetir);
  const enLaBarra = sinRepetir(guardado.barra);
  if (![...puestas].some((clave) => seConoce(catalogo, clave))) {
    return { ...guardado, ventanas: [[...inicio, ...(ventanas[0] || [])], ...ventanas.slice(1)], barra: [...barra, ...enLaBarra] };
  }

  const seVen = queSePintan(catalogo, enLaBarra);
  const caben = seVen.filter((clave) => !iconos[clave].carpeta).slice(0, MAXIMO_EN_LA_BARRA);
  const sobran = seVen.filter((clave) => !caben.includes(clave));
  const nuevas = [...inicio, ...barra].filter((clave) => !puestas.has(clave) && sePinta(catalogo, clave) && !iconos[clave].acceso);
  const nuevasEnLaBarra = nuevas.filter((clave) => barra.includes(clave)).slice(0, MAXIMO_EN_LA_BARRA - caben.length);
  const alFinal = [...sobran.filter((clave) => iconos[clave].carpeta), ...sobran.filter((clave) => !iconos[clave].carpeta), ...nuevas.filter((clave) => !nuevasEnLaBarra.includes(clave))];
  const conAlgo = ventanas.map((claves) => queSePintan(catalogo, claves).length > 0).lastIndexOf(true);
  const ultima = conAlgo < 0 ? Math.max(0, ventanas.length - 1) : conAlgo;
  ventanas[ultima] = [...(ventanas[ultima] || []), ...alFinal];
  return { ...guardado, ventanas, barra: [...enLaBarra.filter((clave) => !sobran.includes(clave)), ...nuevasEnLaBarra] };
}

// Lo que se pinta: `{ ventanas: [{ ventana, claves }, …], barra: [claves] }`. `ventana` es el puesto que tiene **en lo guardado**, que no es el que ocupa
// aquí: una que se queda vacía (la que solo tiene Período, para quien no lo ve) no se pinta, y sin ese número no se sabría cuál es la que se está viendo.
export function disposicion(orden, catalogo) {
  const entero = ordenEntero(orden, catalogo);
  const ventanas = entero.ventanas.map((claves, ventana) => ({ ventana, claves: queSePintan(catalogo, claves) }));
  const conAlgo = ventanas.filter(({ claves }) => claves.length);
  return { ventanas: conAlgo.length ? conAlgo : ventanas.slice(-1), barra: queSePintan(catalogo, entero.barra) };
}

// ---------- Las páginas ----------

// Cuántas filas caben enteras en ese alto, con un hueco entre cada dos. **Puede ser ninguna**: con el móvil tumbado y un entreno en curso no hay sitio.
export const filasQueCaben = ({ alto, fila, hueco }) => Math.max(0, Math.floor((alto + hueco) / (fila + hueco)));

// Cuántos iconos lleva una página. Si no cabe ni una fila se pinta una, y entonces la pantalla se desplaza: si no, a esos iconos no se llegaría.
export const iconosPorPagina = (filas) => COLUMNAS * Math.max(1, filas);

// `ventanas`: las de `disposicion`. Cada una, en las páginas que haga falta, en orden: `[{ ventana, claves }, …]`. Dos ventanas no comparten página, y una
// vacía (la que se acaba de añadir) es una página vacía.
export function enPaginas(ventanas, porPagina) {
  return ventanas.flatMap(({ ventana, claves }) =>
    Array.from({ length: Math.max(1, Math.ceil(claves.length / porPagina)) }, (_, i) => ({ ventana, claves: claves.slice(i * porPagina, (i + 1) * porPagina) })));
}

// En qué página se está. Se recuerda por su primer icono, `{ ventana, icono }`, y no por su número, porque en qué número cae cambia al girar el móvil o al
// salir la pastilla del entreno. Es donde esté ese icono; si ya no está en ninguna, la primera de su ventana; y si tampoco, la primera de todas.
export function paginaDe(paginas, recuerdo) {
  if (!recuerdo) return 0;
  const delIcono = paginas.findIndex(({ claves }) => claves.includes(recuerdo.icono));
  return Math.max(0, delIcono < 0 ? paginas.findIndex(({ ventana }) => ventana === recuerdo.ventana) : delIcono);
}

// ---------- Ordenar ----------
// Cada movimiento sale de lo guardado y va **por clave**: qué icono y delante de cuál, nunca en qué puesto. Lo guardado tiene además lo que no se ve, así
// que el tercero que se ve no es el tercero guardado; y si mientras tanto llega el orden de otro aparato, el movimiento se hace sobre el nuevo.
//
// Todos devuelven `{ orden }`, cómo queda; `{ motivo }`, si no se puede (`carpeta`: no van en la barra; `llena`: ya hay cinco; `vacia`: se quedaría sin
// ninguno), o `{}`, si no cambia nada: entonces no se escribe. En `orden`, la ventana que se ha quedado vacía sigue en su puesto, para que mientras se
// arrastra un icono las demás no cambien de número: se quita al guardarlo (`sinVentanasVacias`).

const estaPuesto = ({ ventanas, barra }, clave) => barra.includes(clave) || ventanas.some((claves) => claves.includes(clave));
const sin = (claves, clave) => claves.filter((c) => c !== clave);
const quitado = (entero, clave) => ({ ...entero, ventanas: entero.ventanas.map((claves) => sin(claves, clave)), barra: sin(entero.barra, clave) });
// Delante de `antesDe`, o al final si no está.
function ponerEn(claves, clave, antesDe) {
  const i = claves.indexOf(antesDe);
  return i < 0 ? [...claves, clave] : [...claves.slice(0, i), clave, ...claves.slice(i)];
}

// Con un icono que no se ve, no está vacía.
export const sinVentanasVacias = (orden) => ({ ...orden, ventanas: orden.ventanas.filter((claves) => claves.length) });
const cambio = (antes, despues) => (iguales(sinVentanasVacias(antes), sinVentanasVacias(despues)) ? {} : { orden: despues });

function enLaBarra(entero, catalogo, icono, antesDe) {
  if (catalogo.iconos[icono].carpeta) return { motivo: "carpeta" };
  const resto = quitado(entero, icono);
  if (queSePintan(catalogo, resto.barra).length >= MAXIMO_EN_LA_BARRA) return { motivo: "llena" };
  return cambio(entero, { ...resto, barra: ponerEn(resto.barra, icono, antesDe) });
}

// Si la ventana no existe, es la que se acaba de añadir, que solo está en la pantalla. Con cinco ya (las habrá puesto otro aparato), va a la última.
function enUnaVentana(entero, catalogo, icono, { ventana, antesDe }) {
  const resto = quitado(entero, icono);
  if (entero.barra.includes(icono) && !queSePintan(catalogo, resto.barra).length) return { motivo: "vacia" };
  const { ventanas } = resto;
  const cabeOtra = ventanas.filter((claves) => queSePintan(catalogo, claves).length).length < MAXIMO_DE_VENTANAS;
  const deEse = ventanas.findIndex((claves) => claves.includes(antesDe));
  const cual = deEse < 0 ? Math.min(ventana, cabeOtra ? ventanas.length : ventanas.length - 1) : deEse;
  const nuevas = cual < ventanas.length ? ventanas : [...ventanas, []];
  return cambio(entero, { ...resto, ventanas: nuevas.map((claves, i) => (i === cual ? ponerEn(claves, icono, antesDe) : claves)) });
}

const poner = (entero, catalogo, icono, destino) => (destino.barra ? enLaBarra(entero, catalogo, icono, destino.antesDe) : enUnaVentana(entero, catalogo, icono, destino));

// `destino`: `{ ventana, antesDe }` o `{ barra: true, antesDe }`. Sin `antesDe`, o si ya no está ahí, al final.
export function mover(orden, catalogo, icono, destino) {
  const entero = ordenEntero(orden, catalogo);
  return icono !== destino.antesDe && sePinta(catalogo, icono) && estaPuesto(entero, icono) ? poner(entero, catalogo, icono, destino) : {};
}

// Cada uno, al sitio del otro.
export function intercambiar(orden, catalogo, uno, otro) {
  const entero = ordenEntero(orden, catalogo);
  if (uno === otro || ![uno, otro].every((clave) => sePinta(catalogo, clave) && estaPuesto(entero, clave))) return {};
  const aLaBarra = (clave, porLa) => !!catalogo.iconos[clave].carpeta && entero.barra.includes(porLa);
  if (aLaBarra(uno, otro) || aLaBarra(otro, uno)) return { motivo: "carpeta" };
  const pareja = new Map([[uno, otro], [otro, uno]]);
  const cambiados = (claves) => claves.map((clave) => pareja.get(clave) || clave);
  return cambio(entero, { ...entero, ventanas: entero.ventanas.map(cambiados), barra: cambiados(entero.barra) });
}

// Los accesos directos son lo único que se pone y se quita. Lo demás solo se mueve: así nada se queda sin forma de llegar.
const esAcceso = (catalogo, clave) => sePinta(catalogo, clave) && !!catalogo.iconos[clave].acceso;

export function ponerAcceso(orden, catalogo, acceso, destino) {
  const entero = ordenEntero(orden, catalogo);
  return esAcceso(catalogo, acceso) && !estaPuesto(entero, acceso) ? poner(entero, catalogo, acceso, destino) : {};
}

export function quitarAcceso(orden, catalogo, acceso) {
  const entero = ordenEntero(orden, catalogo);
  if (!esAcceso(catalogo, acceso)) return {};
  const resto = quitado(entero, acceso);
  return entero.barra.includes(acceso) && !queSePintan(catalogo, resto.barra).length ? { motivo: "vacia" } : cambio(entero, resto);
}

export function accesosSinPoner(orden, catalogo) {
  const entero = ordenEntero(orden, catalogo);
  return Object.keys(catalogo.iconos).filter((clave) => esAcceso(catalogo, clave) && !estaPuesto(entero, clave));
}

// ---------- A qué sitio de los que se ven ----------

// Delante de cuál va un icono para quedarse en el sitio de `otro`, con `claves` las que se ven de esa ventana (o de la barra). Si viene de delante, al
// irse los demás corren un puesto: hay que ponerlo detrás de `otro`, que es delante del siguiente. Si viene de detrás o de otra ventana, delante de él.
export function antesDeOcupar(claves, icono, otro) {
  const desde = claves.indexOf(icono);
  const hasta = claves.indexOf(otro);
  return desde >= 0 && desde < hasta ? claves[hasta + 1] ?? null : otro;
}

// Y para quedarse el último de una página. Si no está llena, al final de su ventana. Si lo está, en el sitio del último, que pasa a la siguiente.
export function antesDeAlFinal(paginas, cual, icono, porPagina) {
  const { ventana, claves } = paginas[cual];
  if (claves.length < porPagina) return null;
  return antesDeOcupar(paginas.filter((pagina) => pagina.ventana === ventana).flatMap((pagina) => pagina.claves), icono, claves[claves.length - 1]);
}

// Lo que tiene debajo el icono que se arrastra: `{ barra: true, icono }`, `{ barra: true }` (su hueco), `{ pagina, icono }` o `{ pagina }` (después del
// último). Devuelve a dónde iría si se soltara ahí, para `soltar`. `barra`: la que se ve.
export function destinoEn({ barra: enEsa, icono: otro, pagina }, icono, { paginas, porPagina, barra }) {
  if (enEsa) return otro ? { barra: true, antesDe: antesDeOcupar(barra, icono, otro), por: otro } : { barra: true };
  const { ventana } = paginas[pagina];
  if (!otro) return { ventana, antesDe: antesDeAlFinal(paginas, pagina, icono, porPagina) };
  return { ventana, antesDe: antesDeOcupar(paginas.filter((p) => p.ventana === ventana).flatMap((p) => p.claves), icono, otro) };
}

// Como `mover`; pero con la barra llena no hay dónde meterlo, y se cambia por el que tiene debajo (`destino.por`).
export function soltar(orden, catalogo, icono, destino) {
  const hecho = mover(orden, catalogo, icono, destino);
  return hecho.motivo === "llena" && destino.por ? intercambiar(orden, catalogo, icono, destino.por) : hecho;
}

// `reparto`: `{ paginas, porPagina }`, lo que se ve.
export const llevarAVentana = (orden, catalogo, icono, { paginas, porPagina }, cual) =>
  mover(orden, catalogo, icono, { ventana: paginas[cual].ventana, antesDe: antesDeAlFinal(paginas, cual, icono, porPagina) });
