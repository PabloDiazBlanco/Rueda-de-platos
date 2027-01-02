// ---------- El menú en uso ----------
// Hay dos menús, el completo y el simple, y cada uno tiene su lista de la compra. La pantalla de Compra abre directamente la del último que se
// ha usado, sin preguntar, y ofrece la del otro si existe. Aquí se decide cuál es cuál. Módulo de lógica pura, sin imports: lo que se apunta en
// el aparato lo lee y lo escribe ui/estado/menu-en-uso.js.

const hayMenu = (m) => !!m && Array.isArray(m.menu) && m.menu.length > 0;
// Cuándo se generó, en milisegundos. Sin esa fecha (menús muy viejos, o que no están en su historial) cuenta como el más antiguo.
const generadoEn = (m) => Date.parse((m.fecha && m.fecha.generatedAt) || "") || 0;

// `apuntado`: el último que se abrió, se generó o del que se miró la lista en este aparato («completo», «simple» o null si no hay nada apuntado).
// `completo` y `simple`: lo que da useMenu (`{ menu, fecha }`).
// Devuelve `{ enUso, otro }` con sus nombres, o null donde no haya menú. Manda lo apuntado; si ese menú ya no existe, o no hay nada apuntado
// (un aparato nuevo), el último que se generó, y si empatan, el completo.
export function menuEnUso({ apuntado, completo, simple }) {
  const existentes = [["completo", completo], ["simple", simple]]
    .filter(([, m]) => hayMenu(m))
    .sort(([, a], [, b]) => generadoEn(b) - generadoEn(a))
    .map(([nombre]) => nombre);
  const enUso = existentes.includes(apuntado) ? apuntado : existentes[0] || null;
  return { enUso, otro: existentes.find((nombre) => nombre !== enUso) || null };
}

// A dónde llevan «Menús» y «Menú de hoy»: a la pantalla del menú en uso, que ya se abre en el día en que se está. Si no hay ninguno, a la última que
// se abrió (quien ha elegido el simple y aún no lo ha generado vuelve a él) o, en un aparato nuevo, a la del completo.
export const PANTALLA_DE = { completo: "menu", simple: "menu-simple" };
export const destinoMenuDeHoy = (menus) => PANTALLA_DE[menuEnUso(menus).enUso || menus.apuntado] || PANTALLA_DE.completo;
