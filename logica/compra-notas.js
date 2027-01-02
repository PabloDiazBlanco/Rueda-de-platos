// ---------- Las notas de la compra (lógica) ----------
// La lista de la compra se enseña como notas pegadas en la nevera, una por carpeta (ui/menu/nevera-compra.jsx). Aquí, lo que se decide sin pintar
// nada: el orden dentro de una nota, qué carpetas están acabadas, en qué columna va cada una y cuánto queda. Módulo de lógica pura, sin imports.
//
// Una nota es `{ clave, filas, … }` y una fila, `{ clave, nombre, tachada, falta, … }`; lo demás que lleven (el título, qué hace tocarla) viaja sin mirarse.

// Una fila tachada con `falta` se compró, pero no llega: lo comprado en una semana sale tachado también en la otra, y allí puede hacer falta más. No está
// hecha: si no, la semana 2 diría «Todo listo» sin haber comprado nada para ella.
const hecha = (f) => !!f.tachada && !f.falta;

// Lo hecho, al final de su nota y en el mismo orden: lo que falta queda siempre arriba, que es lo que se busca en el súper.
export const tachadasAlFinal = (filas) => [...filas.filter((f) => !hecha(f)), ...filas.filter(hecha)];

const acabada = ({ filas }) => filas.length > 0 && filas.every(hecha);

// Las que se ven en la nevera y las que pasan a «Listas», abajo. Una `fija` («Limpieza y casa») no se va nunca, porque es también el sitio donde se
// apunta: acabada, pasa a «Listas» lo suyo y ella se queda vacía.
export function separarAcabadas(notas) {
  const acabadas = notas.filter(acabada);
  const enLaNevera = notas.filter((n) => n.fija || !acabada(n)).map((n) => (acabada(n) ? { ...n, filas: [] } : n));
  return { enLaNevera: enLaNevera.map((n) => ({ ...n, filas: tachadasAlFinal(n.filas) })), acabadas };
}

// Cuánto queda, contando todas las notas: `{ quedan, hechas, total }`.
export function cuentaDeLaCompra(notas) {
  const filas = notas.flatMap((n) => n.filas);
  const hechas = filas.filter(hecha).length;
  return { quedan: filas.length - hechas, hechas, total: filas.length };
}

// Lo que ocupa una nota, a ojo y en píxeles: el imán con su título y una línea por cosa, más alta si su nombre no cabe en un renglón de media nevera.
// No hace falta que sea exacto: solo sirve para que las dos columnas acaben parecidas.
const ALTO_TITULO = 74, ALTO_FILA = 39, ALTO_RENGLON = 19, LETRAS_POR_RENGLON = 13;
export function altoDeNota({ filas }) {
  return filas.reduce((alto, { nombre }) => {
    const renglones = Math.ceil(String(nombre || "").length / LETRAS_POR_RENGLON);
    return alto + Math.max(ALTO_FILA, renglones * ALTO_RENGLON + 6);
  }, ALTO_TITULO);
}

// Reparte las notas en columnas: cada una, en la que vaya más corta (y si empatan, en la de la izquierda). Así no quedan huecos sin cambiar el orden
// de las carpetas más de lo necesario. Siempre devuelve `columnas` listas, aunque alguna esté vacía.
export function repartirNotas(notas, columnas) {
  const listas = Array.from({ length: columnas }, () => ({ alto: 0, notas: [] }));
  notas.forEach((nota) => {
    const corta = listas.reduce((mejor, c) => (c.alto < mejor.alto ? c : mejor));
    corta.notas.push(nota);
    corta.alto += altoDeNota(nota);
  });
  return listas.map((c) => c.notas);
}

// El nombre de un alimento en dos partes: «Arroz basmati (crudo, Hacendado)» → «Arroz basmati» y «(crudo, Hacendado)». En una nota, que es estrecha, lo del
// paréntesis va debajo y más pequeño: no se quita, porque puede ser lo que distingue a dos. Solo el último: «Yogur (0%) natural (Hacendado)» es un yogur natural.
export function partirNombre(nombre) {
  const [, principal, resto] = /^(.*\S)\s*(\([^()]*\))$/s.exec(String(nombre || "").trim()) || [];
  return principal ? { principal, resto } : { principal: String(nombre || ""), resto: null };
}
