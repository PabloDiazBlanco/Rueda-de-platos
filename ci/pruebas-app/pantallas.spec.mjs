// Cada pantalla en su sitio (inicio nuevo, parte 1b; documentacion/navegacion.md): Compra, Informes, Perfil, Pasos, Platos, Catálogo y Ayuda,
// recorridas como lo haría una persona. Lo que hace cada una por dentro lo prueban los demás archivos; aquí, que se llega a todo, que enseña lo
// suyo y que se vuelve a donde se estaba.
import { test, expect, crearCuentaVerificada, entrar, hacerAlta, enLaApp, icono, irA, boton, estoyEnLaSemana, noCruzarMedianoche } from "./ayudas-app.mjs";

const jueves = (pagina) => pagina.getByRole("button", { name: /^Jueves( \(hoy\))?$/ });
const LISTA = "🛒 Lista de la compra";
const titulo = (pagina, nombre) => pagina.getByRole("main").getByRole("heading", { name: nombre, exact: true });
const pestana = (pagina, nombre) => icono(pagina.getByRole("navigation"), nombre);
const enLaPestana = (pagina, nombre) => expect(pestana(pagina, nombre)).toHaveAttribute("aria-current", "page");
const tarjeta = (pagina, nombre) => pagina.getByRole("main").getByRole("button", { name: new RegExp(`^${nombre}`) });

async function cuentaNueva(aparatos) {
  const cuenta = await crearCuentaVerificada();
  const a = await (await aparatos.abrir("A", { viewport: { width: 375, height: 812 } })).pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  return a;
}

test("Compra: abre la lista del último menú usado, y al volver el menú está en el mismo día", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const a = await cuentaNueva(aparatos);

  // 1. Sin ningún menú: lo dice y lleva a ellos. «Limpieza y casa» está siempre, y lo apuntado ahí sale en la lista del Menú completo.
  await irA(a, "Compra");
  await expect(a.getByText(/^Todavía no hay ningún menú/)).toBeVisible();
  await tarjeta(a, "Limpieza y casa").click();
  await boton(a, "+ Lavavajillas").click();
  await boton(a, "← Compra").click();
  await boton(a, "Ir a Menús").click();
  await enLaPestana(a, "Menús");

  // 2. El Menú completo, por el jueves de la semana 2. Su botón abre esa semana, y al volver sigue en ese jueves.
  await irA(a, "Menú completo");
  await boton(a, "Generar menú (2 semanas)").click();
  await expect(boton(a, LISTA)).toBeVisible();
  await estoyEnLaSemana(a, "Semana 1");
  await boton(a, "Semana 2").click();
  await jueves(a).click();
  await boton(a, LISTA).click();
  await enLaPestana(a, "Compra");
  await expect(titulo(a, "Menú completo")).toBeVisible();
  await expect(a.getByText(/^Semana 2 · /)).toBeVisible();
  await expect(a.getByRole("checkbox", { name: "Lavavajillas" })).toBeVisible();
  await expect(boton(a, "Ver la del Menú simple")).toHaveCount(0); // aún no hay
  await boton(a, "← Menú completo").click();
  await expect(boton(a, "Semana 2")).toHaveAttribute("aria-pressed", "true");
  await expect(jueves(a)).toHaveAttribute("aria-pressed", "true");

  // 3. Con el simple generado, Compra abre la suya; se puede pasar a la del otro, y esa es la que queda para la próxima vez, también al recargar.
  //    Desde la pestaña, la semana es la de hoy (la 1), no la que se estaba mirando.
  await irA(a, "Menú simple");
  await boton(a, "Generar menú (2 semanas)").click();
  await expect(boton(a, LISTA)).toBeVisible();
  await pestana(a, "Compra").click();
  await expect(titulo(a, "Menú simple")).toBeVisible();
  await boton(a, "Ver la del Menú completo").click();
  await expect(titulo(a, "Menú completo")).toBeVisible();
  await expect(a.getByText(/^Semana 1 · /)).toBeVisible();
  await pestana(a, "Catálogo").click();
  await pestana(a, "Compra").click();
  await expect(titulo(a, "Menú completo")).toBeVisible();
  await expect(boton(a, "Ver la del Menú simple")).toBeVisible();

  // 4. Cada menú tiene su semana elegida: no se pierde al mirar la lista del otro, ni pasa de una a otra. También después de entrar en «Limpieza y
  //    casa» y volver, que es cuando podría salir una elección anterior.
  const elegida = (nombre) => expect(boton(a, nombre)).toHaveAttribute("aria-pressed", "true");
  const verLaOtra = async (nombre) => {
    await boton(a, `Ver la del ${nombre}`).click();
    await expect(titulo(a, nombre)).toBeVisible();
  };
  await boton(a, "Ciclo completo").click();
  await verLaOtra("Menú simple");
  await elegida("Semana 1");
  await boton(a, "Semana 2").click();
  await verLaOtra("Menú completo");
  await elegida("Ciclo completo");
  await tarjeta(a, "Limpieza y casa").click();
  await boton(a, "← Compra").click();
  await elegida("Ciclo completo");
  await boton(a, "Semana 1").click();
  await verLaOtra("Menú simple");
  await elegida("Semana 2");
  await verLaOtra("Menú completo");
  await elegida("Semana 1");

  // 5. Abrir un menú, sin generarlo ni mirar su lista, ya lo deja como el último usado.
  await irA(a, "Menú simple");
  await expect(boton(a, LISTA)).toBeVisible();
  await pestana(a, "Compra").click();
  await expect(titulo(a, "Menú simple")).toBeVisible();
  await irA(a, "Menú completo");
  await expect(boton(a, LISTA)).toBeVisible();
  await pestana(a, "Compra").click();
  await expect(titulo(a, "Menú completo")).toBeVisible();

  // 6. Lo que la app ya no usa se borra del aparato al abrirla.
  const DE_ANTES = ["fooddraft:resumen-lado", "fooddraft:ultima-pantalla"];
  await a.evaluate((claves) => claves.forEach((clave) => localStorage.setItem(clave, "algo")), DE_ANTES);
  await a.reload();
  await enLaApp(a);
  expect(await a.evaluate((claves) => claves.filter((clave) => localStorage.getItem(clave) !== null), DE_ANTES)).toEqual([]);

  await aparatos.comprobarAlFinal();
});

test("Informes, Perfil, Platos, Catálogo, Pasos y Ayuda: se llega a todo y se vuelve", async ({ aparatos }) => {
  const a = await cuentaNueva(aparatos);
  // Toca una tarjeta de la pantalla en la que se está, comprueba que enseña lo suyo y vuelve con la flecha.
  const verYVolver = async (nombre, loSuyo, raiz) => {
    await tarjeta(a, nombre).click();
    await expect(loSuyo.first()).toBeVisible();
    await boton(a, `← ${raiz}`).click();
    await expect(tarjeta(a, nombre)).toBeVisible();
  };

  // 1. Platos: la mesa, con sus nueve partes. Cada una lleva a la suya, y se vuelve a la mesa. Debajo, Combinaciones y «¿Qué cocino?».
  await irA(a, "Platos");
  for (const [parte, suya] of [
    ["Proteínas", "Proteínas"], ["Hidratos", "Hidratos"], ["Verduras", "Verduras"], ["Grasas", "Grasas"], ["Desayunos", "Desayuno"], ["Media mañana", "Media mañana"],
    ["Meriendas", "Merienda"], ["Cerrados", "Platos cerrados"], ["Especiales", "Especiales"],
  ]) {
    await boton(a, parte).click();
    await expect(a.getByRole("heading", { level: 1 })).toHaveText(suya);
    await boton(a, "← Tus platos").click();
    await expect(a.getByRole("heading", { level: 2, name: suya, exact: true })).toBeVisible(); // la lista de debajo es la de la última
  }
  await verYVolver("Combinaciones", a.getByText("Qué te gusta junto y qué no"), "Tus platos");
  await verYVolver("¿Qué cocino\\?", boton(a, "Ver premium"), "Tus platos");
  await pestana(a, "Catálogo").click();
  await expect(boton(a, "Nuevo alimento")).toBeVisible();

  // 2. Informes: Nutrición y Entreno, cada uno con su mes; los cruzados y el constructor son premium y se abren desde su pestaña.
  await irA(a, "Nutrición");
  await expect(a.getByText(/comidas completadas$/)).toBeVisible();
  await expect(a.getByText("El apartado de peso es premium")).toBeVisible();
  await a.getByRole("button", { name: "Mes anterior" }).click();
  await boton(a, "← Informes").click();
  await verYVolver("Nutrición", a.getByText(/comidas completadas$/), "Informes");
  await verYVolver("Entreno", a.getByText("Este mes no hay entrenos registrados."), "Informes");
  await verYVolver("Cruzados", a.getByText("Los informes cruzados son premium"), "Informes");
  await pestana(a, "Constructor").click();
  await expect(boton(a, "Ver premium")).toBeVisible();

  // 3. Perfil: el avatar y las cinco, y lo que se guarda en «Tus datos» cambia «Tus objetivos».
  await irA(a, "Perfil");
  await expect(a.getByRole("main").getByRole("button")).toHaveCount(6);
  await tarjeta(a, "Tus objetivos").click();
  const kcal = a.getByText("kcal / día", { exact: true }).locator("xpath=preceding-sibling::div");
  const deAntes = await kcal.textContent();
  await boton(a, "← Perfil").click();
  await tarjeta(a, "Tus datos").click();
  await a.getByPlaceholder("kg").fill("80");
  await boton(a, "Guardar cambios").click();
  await expect(a.getByText(/^Perfil actualizado/)).toBeVisible();
  await boton(a, "← Perfil").click();
  await tarjeta(a, "Tus objetivos").click();
  await expect(kcal).not.toHaveText(deAntes);
  await expect(a.getByText("Merienda", { exact: false }).first()).toBeVisible(); // el reparto por comida
  await boton(a, "← Perfil").click();
  await verYVolver("Objetivo y actividad", boton(a, "Guardar cambios"), "Perfil");
  await verYVolver("Reparto de comidas", boton(a, "Guardar cambios"), "Perfil");
  await verYVolver("Tus etapas", a.getByRole("main").getByRole("button", { name: /^Mantenimiento/ }), "Perfil");

  // 4. Pasos tiene su pestaña en Cuerpo, y Ayuda lleva a Compartir.
  await irA(a, "Pasos");
  await enLaPestana(a, "Pasos");
  await expect(a.getByLabel("Pasos de hoy")).toBeVisible();
  await irA(a, "Ayuda");
  await tarjeta(a, "Compartir la app").click();
  await expect(boton(a, "Copiar enlace")).toBeVisible();
  await boton(a, "← Ayuda").click();
  await expect(a.getByText("draftedfood@gmail.com", { exact: false })).toBeVisible();

  await aparatos.comprobarAlFinal();
});
