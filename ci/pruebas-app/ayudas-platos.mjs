// Lo que hacen las pruebas de la app en la pestaña Platos (ui/catalogo/): tocar una fila, rellenar la hoja de un plato y los grupos de proteína. Los
// números van en casillas entre un − y un +, que se encuentran por su nombre («Gramos de Tomate», «Plato 1 · Peso»).
import { expect, boton, irA } from "./ayudas-app.mjs";

const literal = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const numero = (pagina, nombre) => pagina.getByRole("textbox", { name: nombre, exact: true });
// La fila de un plato o de un grupo en su lista: su nombre, y detrás los gramos, las kcal o el aviso. Tocarla abre su hoja o, en un grupo, lo despliega.
export const filaPlato = (pagina, nombre) => pagina.getByRole("main").getByRole("button", { name: new RegExp(`^${literal(nombre)}( |$)`) }).first();
const NOMBRE = "Ej: Salmón";

// Con el buscador de alimentos abierto, elige uno del catálogo por su nombre entero.
export async function elegirAlimento(pagina, alimento) {
  await pagina.getByPlaceholder("Buscar en tu catálogo").fill(alimento);
  await pagina.getByRole("button", { name: new RegExp(literal(alimento)) }).click();
}

// Rellena una hoja recién abierta y la guarda. `alimentos`: `[[nombre, gramos], ...]`, en un plato que se compone; `alimento`, el de uno suelto.
export async function guardarPlatoNuevo(pagina, nombre, { alimentos = [], alimento, gramos, peso } = {}) {
  await pagina.getByPlaceholder(NOMBRE).fill(nombre);
  for (const [cual, cuanto] of alimentos) {
    await boton(pagina, "Añadir alimento").click();
    await elegirAlimento(pagina, cual);
    await pagina.getByRole("textbox", { name: /^Gramos de / }).last().fill(String(cuanto));
  }
  if (alimento) {
    await boton(pagina, "elegir").click();
    await elegirAlimento(pagina, alimento);
  }
  if (gramos !== undefined) await numero(pagina, "Cantidad").fill(String(gramos));
  if (peso !== undefined) await numero(pagina, "Cuánto sale en el grupo").fill(String(peso));
  await boton(pagina, "Listo").click();
  await expect(boton(pagina, "Listo")).toHaveCount(0);
}

// Platos → Cerrados → «Añadir», un plato con sus alimentos.
export async function crearPlatoCerrado(pagina, nombre, alimentos) {
  await boton(pagina, "Añadir").click();
  await guardarPlatoNuevo(pagina, nombre, { alimentos });
  await expect(filaPlato(pagina, nombre)).toBeVisible();
}

// Platos → Proteínas, con un grupo desplegado.
export async function abrirGrupo(pagina, nombre) {
  const fila = filaPlato(pagina, nombre);
  if ((await fila.getAttribute("aria-expanded")) !== "true") await fila.click();
  await expect(boton(pagina, "Añadir al grupo")).toBeVisible();
}
// Un grupo nuevo con las veces que trae (2 cada 2 semanas). Sale ya desplegado.
export async function crearGrupo(pagina, nombre) {
  await boton(pagina, "Crear grupo").click();
  await pagina.getByPlaceholder("Ej: Carne picada").fill(nombre);
  await boton(pagina, "Guardar").click();
  await expect(filaPlato(pagina, nombre)).toHaveAttribute("aria-expanded", "true");
}
export const abrirProteinas = (pagina) => irA(pagina, "Proteínas");
