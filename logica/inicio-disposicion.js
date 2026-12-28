// ---------- Qué hay en el inicio, y en qué orden ----------
// Lo guardado y lo que se pinta no son lo mismo. En la cuenta está el orden que eligió la persona (`apariencia.orden`, logica/apariencia-operaciones.js),
// que puede ser de otra versión de la app: con iconos que esta copia no conoce, o sin los que han nacido después. Aquí se lee y se saca lo que toca
// pintar. Leer nunca cambia lo guardado: lo que no se entiende no se pinta, pero sigue ahí.
//
// `catalogo`: lo que tiene la app (ui/marco/navegacion.js).
// - `iconos`: cada icono por su clave, con `acceso` si es un acceso directo y `carpeta` si es una carpeta.
// - `inicio` y `barra`: las claves de serie, en orden.
// - `seVe(clave)`: si se le enseña a esta persona (Período, no a todas).

export const MAXIMO_EN_LA_BARRA = 5;

const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const lista = (x) => (Array.isArray(x) ? x : []);

// `orden`: lo guardado, `{ ventanas: [[claves], …], barra: [claves] }`, o cualquier otra cosa. Devuelve lo mismo, limpio y con todo lo que tiene que estar:
// - un icono repetido sale una sola vez, donde aparece primero;
// - los iconos y las carpetas no se pueden quitar, así que uno que falta es nuevo: va a la barra si es de ella y cabe, y si no, al final de la última
//   ventana. Un acceso directo que falta es que se ha quitado, y no vuelve;
// - las carpetas no van en la barra, donde caben cinco: lo que no puede estar ahí pasa también al final;
// - sin nada guardado, o si no se entiende nada, lo de serie.
export function disposicion(orden, { iconos, inicio, barra, seVe }) {
  const deSerie = { ventanas: [inicio.filter(seVe)], barra: barra.filter(seVe) };
  if (!esObjeto(orden)) return deSerie;

  const propias = new Set([...inicio, ...barra]);
  const vistas = new Set();
  const seConoce = (clave) => Object.prototype.hasOwnProperty.call(iconos, clave) && (propias.has(clave) || !!iconos[clave].acceso);
  const limpia = (claves) => lista(claves).filter((clave) => {
    if (vistas.has(clave) || !seConoce(clave)) return false;
    vistas.add(clave);
    return true;
  }).filter(seVe);

  const ventanas = lista(orden.ventanas).map(limpia).filter((claves) => claves.length);
  const guardadasEnLaBarra = limpia(orden.barra);
  if (!vistas.size) return deSerie;

  const esCarpeta = (clave) => !!iconos[clave].carpeta;
  const puedenEstar = guardadasEnLaBarra.filter((clave) => !esCarpeta(clave));
  const enLaBarra = puedenEstar.slice(0, MAXIMO_EN_LA_BARRA);
  const alFinal = [...guardadasEnLaBarra.filter(esCarpeta), ...puedenEstar.slice(MAXIMO_EN_LA_BARRA)];
  const nuevas = [...propias].filter((clave) => seVe(clave) && !vistas.has(clave) && !iconos[clave].acceso);
  for (const clave of nuevas) (barra.includes(clave) && enLaBarra.length < MAXIMO_EN_LA_BARRA ? enLaBarra : alFinal).push(clave);
  const ultima = [...(ventanas.pop() || []), ...alFinal];
  return { ventanas: [...ventanas, ultima].filter((claves) => claves.length), barra: enLaBarra };
}
