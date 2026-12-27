// Borrar un alimento que está dentro de un plato (petición de Pablo, dic-2026): la app pregunta qué hacer con el plato. Con un solo aparato:
// un plato cerrado con dos alimentos y otro con uno solo; cambiarlo por otro con las mismas calorías; no poder quitar el único de un plato; y
// un plato al que ya le faltaba uno (de antes), que lo dice en el catálogo y en su editor en vez de enseñar un identificador interno.
import { test, expect, crearCuentaVerificada, entrar, hacerAlta, enLaApp, irA, boton, filaCon, botonIcono, leerClave, escribirClave, DATOS, LLEGA_EN } from "./ayudas-app.mjs";

const HUEVO = "Huevo entero (crudo)";
const TOMATE = "Tomate (crudo)";
const PLATO = "Ej: Salmón";

async function abrirPlatosCerrados(pagina) {
  await irA(pagina, "Mis comidas");
  await pagina.getByRole("button", { name: /^Comidas especiales/ }).click();
  await boton(pagina, "Platos cerrados").click();
}

// Un plato cerrado con sus alimentos: [[nombre, gramos], ...].
async function crearPlato(pagina, nombre, alimentos) {
  await boton(pagina, "Añadir plato cerrado").click();
  await pagina.getByPlaceholder(PLATO).fill(nombre);
  for (const [alimento, gramos] of alimentos) {
    await boton(pagina, "Añadir ingrediente").click();
    await pagina.locator("select").filter({ has: pagina.locator("option", { hasText: "— Elige un alimento —" }) }).last().selectOption({ label: alimento });
    await pagina.getByPlaceholder("g", { exact: true }).last().fill(String(gramos));
  }
  await boton(pagina, "Guardar").click();
  await expect(pagina.getByPlaceholder(PLATO)).toBeHidden();
}

// Pulsa la papelera de un alimento (Alimentos → buscarlo).
async function borrarAlimento(pagina, nombre) {
  await irA(pagina, "Alimentos");
  await pagina.getByPlaceholder(/Buscar/).fill(nombre);
  await botonIcono(filaCon(pagina, new RegExp(nombre.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$"), "trash2"), "trash2").click();
}

test("Borrar un alimento de un plato: cambiarlo por otro, no dejar un plato vacío, y marcar al que ya le falta", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  const a = await (await aparatos.abrir("A")).pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  const datos = () => leerClave(cuenta.uid, DATOS);
  const composicion = async (nombre) => ((await datos()).ingredients.find((i) => i.name === nombre)?.composicion || []);
  const idDe = async (nombre) => (await datos()).foods.find((f) => f.name === nombre)?.id;

  // 1. Dos platos con tomate: uno con huevo y otro solo de tomate.
  await abrirPlatosCerrados(a);
  await crearPlato(a, "Revuelto", [[HUEVO, 150], [TOMATE, 100]]);
  await crearPlato(a, "Tomate solo", [[TOMATE, 200]]);
  await expect.poll(async () => (await composicion("Tomate solo")).length, { timeout: LLEGA_EN }).toBe(1);
  const { foods } = await datos();
  const tomate = foods.find((f) => f.name === TOMATE);
  const huevo = foods.find((f) => f.name === HUEVO);

  // 2. Borrar el tomate: dice en qué platos está, y como en uno es lo único que hay, no se ofrece quitarlo. Cancelar no hace nada.
  await borrarAlimento(a, TOMATE);
  await expect(a.getByText("Este alimento está en: Revuelto, Tomate solo. ¿Qué hacemos?")).toBeVisible();
  await expect(a.getByText(/^En Tomate solo no hay ningún otro alimento/)).toBeVisible();
  await expect(boton(a, "Quitarlo de los platos")).toHaveCount(0);
  await boton(a, "Cancelar").click();
  expect(await idDe(TOMATE)).toBe(tomate.id);

  // 3. Cambiarlo por el huevo: enseña los gramos que dan las mismas calorías, y así quedan.
  const gramos = (g) => Math.max(1, Math.round((g * tomate.kcal) / huevo.kcal));
  await botonIcono(filaCon(a, /Tomate \(crudo\)$/, "trash2"), "trash2").click();
  await boton(a, "Cambiarlo por otro").click();
  await a.getByPlaceholder("Buscar en tu catálogo").fill("huevo entero");
  await a.getByRole("button", { name: /Huevo entero \(crudo\)/ }).click();
  await expect(a.getByText(`Revuelto: 100 g → ${gramos(100)} g`)).toBeVisible();
  await expect(a.getByText(`Tomate solo: 200 g → ${gramos(200)} g`)).toBeVisible();
  await boton(a, "Cambiar y eliminar").click();
  await expect.poll(() => idDe(TOMATE), { timeout: LLEGA_EN }).toBeUndefined();
  expect((await composicion("Revuelto")).map((f) => [f.foodId, f.gramos])).toEqual([[huevo.id, 150], [huevo.id, gramos(100)]]);
  expect((await composicion("Tomate solo")).map((f) => [f.foodId, f.gramos])).toEqual([[huevo.id, gramos(200)]]);

  // 4. Un plato de antes al que ya le falta un alimento: lo dicen su tarjeta y su editor, sin ningún identificador.
  const guardado = await datos();
  await escribirClave(cuenta.uid, DATOS, {
    ...guardado,
    ingredients: guardado.ingredients.map((i) => (i.name === "Revuelto" ? { ...i, composicion: [i.composicion[0], { ...i.composicion[1], foodId: "f_que_ya_no_esta" }] } : i)),
  });
  await a.reload();
  await enLaApp(a);
  await abrirPlatosCerrados(a);
  await expect(filaCon(a, "Revuelto", "pencil")).toContainText("Falta un alimento");
  await expect(filaCon(a, "Tomate solo", "pencil")).not.toContainText("Falta un alimento");
  await botonIcono(filaCon(a, "Revuelto", "pencil"), "pencil").click();
  await expect(a.getByText("El alimento que había aquí se borró. Elige otro o quita esta fila.")).toHaveCount(1);
  await expect(a.getByText(/f_que_ya_no_esta/)).toHaveCount(0);
});

test("Borrar un alimento de un plato que lleva más cosas: quitarlo", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  const a = await (await aparatos.abrir("A")).pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  await abrirPlatosCerrados(a);
  await crearPlato(a, "Revuelto", [[HUEVO, 150], [TOMATE, 100]]);
  await borrarAlimento(a, TOMATE);
  await boton(a, "Quitarlo de los platos").click();
  await expect.poll(async () => {
    const d = await leerClave(cuenta.uid, DATOS);
    const plato = d.ingredients.find((i) => i.name === "Revuelto");
    return { sigue: d.foods.some((f) => f.name === TOMATE), gramos: plato && plato.composicion.map((f) => f.gramos) };
  }, { timeout: LLEGA_EN }).toEqual({ sigue: false, gramos: [150] });
});
