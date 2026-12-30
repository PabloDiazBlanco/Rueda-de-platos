// Lo que comparten las pruebas del buscador de apps (buscador.spec.mjs, buscador-detalles.spec.mjs y, por sus candados, inicio.spec.mjs). No es una prueba.
import { expect } from "./ayudas-app.mjs";
import { arrastrar } from "./ayudas-ventanas.mjs";

export const CON_DEDO = { isMobile: true, hasTouch: true };
export const panel = (a) => a.getByRole("dialog", { name: "Buscar en la app", exact: true });
export const campo = (a) => panel(a).getByRole("searchbox", { name: "Buscar en la app" });
export const resultados = (a) => panel(a).locator("button:not(form button)");
export const abierto = (a) => expect(panel(a)).toBeVisible();
// Si fuera a abrirse, ya lo habría hecho.
export const noSeAbre = async (a) => { await a.waitForTimeout(400); await expect(panel(a)).toHaveCount(0); };

export const [ABAJO, ARRIBA] = [[190, 560], [196, 330]]; // de un punto del medio de la pantalla a otro, casi en vertical
export const deslizar = (a) => arrastrar(a, ABAJO, ARRIBA);
