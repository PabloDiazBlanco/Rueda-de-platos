// ---------- Qué hay en el inicio, y en qué orden ----------
// Lo guardado y lo que se pinta no son lo mismo. En la cuenta está el orden que eligió la persona (`apariencia.orden`, logica/apariencia-operaciones.js),
// que puede ser de otra versión de la app: con iconos que esta copia no conoce, o sin los que han nacido después. Aquí se lee y se saca lo que toca
// pintar. Leer nunca cambia lo guardado: lo que no se entiende no se pinta, pero sigue ahí.
//
// `catalogo`: lo que tiene la app (ui/marco/navegacion.js).
// - `iconos`: cada icono por su clave, con `acceso` si es un acceso directo y `carpeta` si es una carpeta.
// - `inicio` y `barra`: las claves de serie, en orden.
// - `seVe(clave)`: si se le enseña a esta persona (Período, no a todas).
//
// Y tampoco es lo mismo una ventana que una página: la ventana es donde la persona puso el icono, y la página, lo que cabe en su pantalla. Una ventana
// se parte en las páginas que hagan falta (`enPaginas`), y ese reparto no se guarda: en otro móvil caben otros, y descolocaría los del primero.

export const MAXIMO_EN_LA_BARRA = 5;
const COLUMNAS = 4;

const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const lista = (x) => (Array.isArray(x) ? x : []);

// `orden`: lo guardado, `{ ventanas: [[claves], …], barra: [claves] }`, o cualquier otra cosa. Devuelve lo que se pinta, limpio y con todo lo que tiene que
// estar: `{ ventanas: [{ ventana, claves }, …], barra: [claves] }`. `ventana` es el puesto que tiene **en lo guardado**, que no es el que ocupa aquí: una que
// se queda vacía (la que solo tiene Período, para quien no lo ve) no se pinta, y sin ese número no se sabría cuál es la que se está viendo.
// - un icono repetido sale una sola vez, donde aparece primero;
// - los iconos y las carpetas no se pueden quitar, así que uno que falta es nuevo: va a la barra si es de ella y cabe, y si no, al final de la última
//   ventana. Un acceso directo que falta es que se ha quitado, y no vuelve;
// - las carpetas no van en la barra, donde caben cinco: lo que no puede estar ahí pasa también al final;
// - sin nada guardado, o si no se entiende nada, lo de serie.
export function disposicion(orden, { iconos, inicio, barra, seVe }) {
  const deSerie = { ventanas: [{ ventana: 0, claves: inicio.filter(seVe) }], barra: barra.filter(seVe) };
  if (!esObjeto(orden)) return deSerie;

  const propias = new Set([...inicio, ...barra]);
  const vistas = new Set();
  const seConoce = (clave) => Object.prototype.hasOwnProperty.call(iconos, clave) && (propias.has(clave) || !!iconos[clave].acceso);
  const limpia = (claves) => lista(claves).filter((clave) => {
    if (vistas.has(clave) || !seConoce(clave)) return false;
    vistas.add(clave);
    return true;
  }).filter(seVe);

  const guardadas = lista(orden.ventanas);
  const ventanas = guardadas.map((claves, ventana) => ({ ventana, claves: limpia(claves) })).filter(({ claves }) => claves.length);
  const guardadasEnLaBarra = limpia(orden.barra);
  if (!vistas.size) return deSerie;

  const esCarpeta = (clave) => !!iconos[clave].carpeta;
  const puedenEstar = guardadasEnLaBarra.filter((clave) => !esCarpeta(clave));
  const enLaBarra = puedenEstar.slice(0, MAXIMO_EN_LA_BARRA);
  const alFinal = [...guardadasEnLaBarra.filter(esCarpeta), ...puedenEstar.slice(MAXIMO_EN_LA_BARRA)];
  const nuevas = [...propias].filter((clave) => seVe(clave) && !vistas.has(clave) && !iconos[clave].acceso);
  for (const clave of nuevas) (barra.includes(clave) && enLaBarra.length < MAXIMO_EN_LA_BARRA ? enLaBarra : alFinal).push(clave);
  // Si no queda ninguna a la vista, lo nuevo va a la última de las guardadas.
  const ultima = ventanas.pop() || { ventana: Math.max(0, guardadas.length - 1), claves: [] };
  return { ventanas: [...ventanas, { ...ultima, claves: [...ultima.claves, ...alFinal] }], barra: enLaBarra };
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
