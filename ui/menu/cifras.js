// ---------- ui/menu/cifras.js ----------
// Dos cosas pequeñas que comparten las piezas del menú, sin JSX.
//
// Las kcal como se escriben en los bocetos: sin decimales y con el punto de los miles también en las de cuatro cifras (1.800). El formato del español
// lo deja para las de cinco, y «1800» al lado de «12.500» se leería distinto en cada sitio.
import { localeDe } from "../comun/numeros.js";

export const conMiles = (n, idioma) => new Intl.NumberFormat(localeDe(idioma), { maximumFractionDigits: 0, useGrouping: "always" }).format(Math.round(Number(n) || 0));

// El fondo de los botones que no son el principal (las flechas, «Menú nuevo», «⋯»): apenas más oscuro que el papel, como en los bocetos. Sale de mezclar dos del
// tema; un navegador que no sepa mezclar (de antes de 2023) los deja sin fondo, y se siguen viendo.
export const FONDO_SUAVE = "color-mix(in srgb, var(--line) 45%, var(--paper))";
