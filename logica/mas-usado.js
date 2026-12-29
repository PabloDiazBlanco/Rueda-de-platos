// ---------- logica/mas-usado.js ----------
// «Lo más usado»: los iconos que más se abren, para ponerlos a mano arriba del buscador de apps (ui/inicio/panel-buscar.jsx). Solo las cuentas; dónde se
// guarda, que es en el aparato y nada más, en ui/estado/mas-usado.js.
//
// Lo guardado: cuántas veces se ha abierto cada icono cada día, `{ "2026-12-28": { compra: 3, "a-menu-hoy": 1 } }`. Por días, y no una sola cuenta, para
// que lo de hace un mes deje de contar. Lo que no se entienda (otra forma, un número que no lo es) se da por no guardado: se vuelve a llenar solo.
import { sumarDias } from "entreno-calculo";

const DIAS = 14; // con el de hoy
const EN_LA_FILA = 4;
// Con menos no hay fila: el primer día saldrían uno o dos iconos sueltos, que no ahorran nada.
const MINIMO = 3;

// Los que se cuentan. Las carpetas no son un sitio. Y **Período, nunca**: que se abre a menudo es un dato de salud, y esto se queda escrito en el aparato,
// donde lo puede leer cualquiera que lo coja.
export const seCuenta = (icono) => !icono.carpeta && !icono.soloMujer;

// Los días que cuentan, `[dia, [[clave, veces], ...]]`. Los nombres de los iconos no se buscan nunca con `cuentas[clave]`: hay uno que se llama
// «constructor», y eso, en cualquier objeto de JavaScript, ya es otra cosa.
function recientes(usos, hoy) {
  const desde = sumarDias(hoy, 1 - DIAS);
  return Object.entries(usos || {})
    .filter(([dia]) => dia >= desde && dia <= hoy)
    .map(([dia, cuentas]) => [dia, Object.entries(cuentas || {}).filter(([, veces]) => Number.isInteger(veces) && veces > 0)]);
}

// Lo guardado, con una vez más de `clave` hoy y sin los días que ya no cuentan.
export function apuntarUso(usos, clave, hoy) {
  const dias = new Map(recientes(usos, hoy));
  const deHoy = new Map(dias.get(hoy));
  deHoy.set(clave, (deHoy.get(clave) || 0) + 1);
  dias.set(hoy, [...deHoy]);
  return Object.fromEntries([...dias].map(([dia, cuentas]) => [dia, Object.fromEntries(cuentas)]));
}

// Dos iconos que llevan al mismo sitio son el mismo a estos efectos (Peso y «Apuntar mi peso»). «Menú de hoy» no: su `destino` escrito es el de cuando no
// hay menú, y lo normal es que lleve a otra pantalla que Menús.
const sitioDe = (icono) => (icono.menuDeHoy ? icono.clave : icono.destino);

// La fila: los más abiertos de `iconos` (los de ahora mismo, en el orden de la app), o ninguno si son menos de tres sitios. A igualdad, el que se abrió
// hace menos; si no, el primero en la app.
export function masUsados(usos, { hoy, iconos }) {
  const total = new Map(); // de cada clave, { veces, ultimo }
  for (const [dia, cuentas] of recientes(usos, hoy)) {
    for (const [clave, n] of cuentas) {
      const { veces, ultimo } = total.get(clave) || { veces: 0, ultimo: dia };
      total.set(clave, { veces: veces + n, ultimo: dia > ultimo ? dia : ultimo });
    }
  }
  const abiertos = iconos.filter((icono) => seCuenta(icono) && total.has(icono.clave)).sort((a, b) => {
    const [deA, deB] = [total.get(a.clave), total.get(b.clave)];
    return deB.veces - deA.veces || deB.ultimo.localeCompare(deA.ultimo);
  });
  const sitios = abiertos.map(sitioDe);
  const distintos = abiertos.filter((icono, i) => sitios.indexOf(sitioDe(icono)) === i);
  return distintos.length < MINIMO ? [] : distintos.slice(0, EN_LA_FILA);
}
