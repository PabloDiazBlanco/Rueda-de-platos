// Lo que comparten las dos pruebas del muñeco (avatar.spec.mjs y avatar-elegir.spec.mjs). No es una prueba.
import { expect, LLEGA_EN } from "./ayudas-app.mjs";

export const enPantalla = (pagina) => pagina.getByRole("main");
// El que se ve en grande en «Tu avatar»; los demás de esa pantalla son las opciones.
export const elegido = (pagina) => pagina.getByRole("img", { name: /^Tu avatar: / });
export const muneco = (donde) => donde.locator("[data-cuerpo]");
export const piezas = (donde, color) => muneco(donde).locator(`[fill="${color}"], [stroke="${color}"]`);

// Lo que distingue a cada uno, contado a mano sobre los dibujos (ui/avatar/): los colores de la piel, el pelo y la ropa, y si lleva gafas.
const PIEL = { clara: "#f0c5a0", morena: "#b67c52", "muy-oscura": "#583624" };
const PELO = { negro: "#2b211d", azul: "#4c78b8", rosa: "#e58bac" };
const ROPA = { verde: "#2f6b4f", rojo: "#c2452d", azul: "#3b86c8" };
const GAFAS = "#26282a";
const CON_PELO_DETRAS = ["media-melena", "melena", "coleta", "mono", "trenzas"]; // con rizos, también el corto
const MANGA_LARGA = ["sudadera", "chaqueta"];

// Se ve ese muñeco, y uno solo. De piel, la cabeza y las dos manos, y los brazos si no los tapa la manga; de la ropa, el cuerpo y las dos mangas, y la
// capucha de la sudadera; de pelo, lo de delante y lo que asoma por detrás; de las gafas, los dos cristales y el puente.
export async function seVe(donde, { piel, corte, tipo, colorPelo, cara, ropa, colorRopa }) {
  const detras = CON_PELO_DETRAS.includes(corte) || (corte === "corto" && tipo !== "liso");
  await expect(muneco(donde)).toHaveCount(1);
  await expect(piezas(donde, PIEL[piel])).toHaveCount(MANGA_LARGA.includes(ropa) ? 3 : 5, { timeout: LLEGA_EN });
  await expect(piezas(donde, PELO[colorPelo])).toHaveCount(detras ? 2 : 1, { timeout: LLEGA_EN });
  await expect(piezas(donde, ROPA[colorRopa])).toHaveCount(ropa === "sudadera" ? 4 : 3, { timeout: LLEGA_EN });
  await expect(piezas(donde, GAFAS)).toHaveCount(cara.includes("gafas") ? 3 : 0, { timeout: LLEGA_EN });
}
