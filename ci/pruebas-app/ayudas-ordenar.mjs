// Lo que comparten las pruebas de ordenar el inicio (ordenar.spec.mjs, ordenar-gestos.spec.mjs y ordenar-paginas.spec.mjs). No es una prueba.
import { expect, irAAjuste, boton, leerClave, escribirClave, pendientesEnLaCola, DATOS, LLEGA_EN } from "./ayudas-app.mjs";
import { iconosPorPagina, losDeLaBarra } from "./ayudas-ventanas.mjs";

export const LISTO = "Listo";
export const HUECO = "Poner aquí, en la barra de abajo";
export const ACCESO = "Añadir un acceso directo";
export const VENTANA = "Añadir una ventana";
export const CARPETAS_NO = "Las carpetas no pueden ir en la barra de abajo.";

export const titulo = (a) => a.getByRole("banner").getByRole("heading", { level: 1 });
export const copias = (a) => a.locator("[data-copia]");
export const elegidos = (a) => a.locator('[aria-pressed="true"]');
export const ordenando = (a) => expect(boton(a, LISTO)).toBeVisible();
export const sinOrdenar = async (a) => { await expect(boton(a, LISTO)).toHaveCount(0); await expect(a.locator("[data-orden]")).toHaveCount(0); };
export const empezar = async (a, como = "Ordenar los iconos") => { await irAAjuste(a, "Pantalla de inicio"); await boton(a, como).click(); await ordenando(a); };
export const dice = (a, texto) => expect(a.getByRole("main").getByRole("status").filter({ hasText: texto })).toHaveCount(1);
export const sonLasPaginas = (a, ...paginas) => expect.poll(() => iconosPorPagina(a)).toEqual(paginas);
export const esLaBarra = (a, claves) => expect.poll(() => losDeLaBarra(a)).toBe(claves);

// El orden guardado en la nube. `ponerOrden`: lo escribe ahí, como lo dejaría la persona, y espera a verlo. Cada ventana y la barra, en un texto.
export const orden = async (cuenta) => ((await leerClave(cuenta.uid, DATOS)).apariencia || {}).orden;
export const seGuarda = (cuenta, ventanas, barra) => expect.poll(() => orden(cuenta), { timeout: LLEGA_EN }).toEqual({ ventanas: ventanas.map((v) => v.split(" ")), barra: barra.split(" ") });
export async function ponerOrden(cuenta, a, ventanas, barra, perfil = {}) {
  const datos = await leerClave(cuenta.uid, DATOS);
  const puesto = { ventanas: ventanas.map((v) => v.split(" ")), barra: barra.split(" ") };
  await escribirClave(cuenta.uid, DATOS, { ...datos, perfil: { ...datos.perfil, ...perfil }, apariencia: { ...datos.apariencia, orden: puesto } });
  await expect.poll(() => losDeLaBarra(a), { timeout: LLEGA_EN }).toBe(barra);
  await expect.poll(async () => (await iconosPorPagina(a)).join(" "), { timeout: LLEGA_EN }).toBe(ventanas.join(" "));
}
export const nadaPendiente = (a) => expect.poll(() => pendientesEnLaCola(a), { timeout: LLEGA_EN }).toEqual([]);

// Dónde poner el dedo: en el icono, por arriba; o en el centro exacto de su cuadro.
export const centro = async (pieza) => { const { x, y, width } = await pieza.boundingBox(); return [x + width / 2, y + 25]; };
export const enMedio = async (pieza) => { const { x, y, width, height } = await pieza.locator("[data-cuadro]").boundingBox(); return [x + width / 2, y + height / 2]; };
// El centro del círculo rojo que quita ese acceso directo.
export const enLaEquis = async (a, clave) => {
  const { x, y, width, height } = await a.locator(`[data-celda="${clave}"] button:not([data-icono]) svg`).boundingBox();
  return [x + width / 2, y + height / 2];
};
