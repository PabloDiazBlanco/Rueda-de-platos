// La cocina dibujada de «¿Qué tengo?» (peticiones de Pablo, dic-2026): el rótulo pequeño de la vitro, que solo sale hasta que se toca la
// primera vez en ese aparato, y el frutero, que abre «Añadir» con la fruta la primera. Con un móvil estrecho, que es donde menos cabe.
import { test, expect, crearCuentaVerificada, entrar, hacerAlta, enLaApp, irA, boton, cambiarEnLaHoja } from "./ayudas-app.mjs";

const BUSCADOR = "Buscar en tu catálogo de alimentos";
// Con el rótulo, su nombre empieza por lo que se lee en él; usada ya, es solo el de siempre.
const vitro = (pagina) => pagina.getByRole("button", { name: /^(¿Qué cocino\? )?Ver qué puedo cocinar$/ });
const rotulo = (pagina) => boton(pagina, "¿Qué cocino? Ver qué puedo cocinar").locator("svg");

test("La cocina dibujada: el rótulo de la vitro sale hasta la primera vez, y el frutero añade fruta", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  const a = await (await aparatos.abrir("A", { viewport: { width: 360, height: 740 } })).pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);

  // 1. El rótulo se ve, entero y sin que lo tape la nevera, y no se va solo por entrar y salir.
  await irA(a, "¿Qué tengo?");
  await expect(rotulo(a)).toBeVisible();
  await irA(a, "Catálogo");
  await irA(a, "¿Qué tengo?");
  await expect(rotulo(a)).toBeVisible();
  // Con el texto de los cinco idiomas: el más largo (el inglés) es el que se metía debajo de la nevera.
  const textos = await a.evaluate(async () => {
    const { t, cargarTodosLosIdiomas } = await import("i18n");
    await cargarTodosLosIdiomas();
    return ["en", "eu", "gl", "ca", "es"].map((idioma) => t(idioma, "nav.queCocino"));
  });
  expect(new Set(textos).size).toBe(5);
  for (const ancho of [320, 360, 412]) {
    await a.setViewportSize({ width: ancho, height: 740 });
    for (const texto of textos) {
      const medidas = await vitro(a).evaluate((elBoton, escrito) => {
        const rotuloSvg = elBoton.querySelector("svg");
        const letras = rotuloSvg.querySelector("text");
        letras.textContent = escrito;
        elBoton.scrollIntoView({ block: "center" });
        const caja = rotuloSvg.getBoundingClientRect();
        const dentro = letras.getBoundingClientRect();
        const alto = caja.top + caja.height / 2;
        return {
          cabe: dentro.left > caja.left + 1 && dentro.right < caja.right - 1,
          seToca: [caja.left + 2, caja.right - 2].map((x) => elBoton.contains(document.elementFromPoint(x, alto))),
        };
      }, texto);
      expect(medidas, `${texto}, a ${ancho} de ancho`).toEqual({ cabe: true, seToca: [true, true] });
    }
  }
  await a.setViewportSize({ width: 360, height: 740 });

  // 2. El frutero, aunque esté vacío, abre «Añadir» con la fruta la primera; añadida, está en casa. El de siempre, por nombre.
  await boton(a, "Añadir fruta").click();
  const lista = a.getByRole("button", { name: /\((crudo|cruda|crudos|crudas)\)$/ });
  await expect(lista.first()).toContainText("Fresas (crudas)");
  // El foco entra en la ventana, pero no en el buscador: el teclado del móvil taparía la fruta.
  await a.keyboard.press("Tab");
  await expect(lista.first()).toBeFocused();
  await a.getByRole("button", { name: /Manzana \(cruda\)/ }).click();
  // La fruta va al frutero, ya marcado, o a la nevera; nada más.
  await expect(boton(a, "Frutero")).toHaveAttribute("aria-pressed", "true");
  await expect(boton(a, "Nevera")).toHaveAttribute("aria-pressed", "false");
  for (const otro of ["Despensa", "Congelador"]) await expect(boton(a, otro)).toHaveCount(0);
  await boton(a, "Añadir").last().click();
  await expect(a.getByText("Manzana (cruda)").first()).toBeVisible();
  await a.keyboard.press("Tab");
  await expect(lista.first()).toBeFocused();
  // Otra cosa que no es fruta, a donde suele ir y con todos los sitios.
  await a.getByPlaceholder(BUSCADOR).fill("Tomate (crudo)");
  await a.getByRole("button", { name: /Tomate \(crudo\)/ }).click();
  await expect(boton(a, "Nevera")).toHaveAttribute("aria-pressed", "true");
  for (const otro of ["Despensa", "Congelador"]) await expect(boton(a, otro)).toBeVisible();
  await boton(a, "Cancelar").click();
  await boton(a, "Cerrar").click();
  await expect(a.getByPlaceholder(BUSCADOR)).toHaveCount(0);

  // Cada fruta se ve donde se ha puesto: la manzana, en el frutero (y al abrir la despensa, en su balda); pasada a la nevera, allí y ya no en él.
  const enElFrutero = a.locator("svg [data-fruta]");
  await expect(enElFrutero).toHaveCount(1);
  await boton(a, "Despensa (1)").click();
  await expect(a.getByText("Frutero", { exact: true })).toBeVisible();
  await boton(a, "Volver").click();
  // En la lista, también en su sitio: una caja «Frutero», aparte de la despensa.
  await cambiarEnLaHoja(a, "Dibujo", "Lista");
  const caja = (nombre) => a.locator("div").filter({ has: a.locator(`xpath=./div[1]/span[1][normalize-space()="${nombre}"]`) });
  await expect(caja("Frutero").getByText("Manzana (cruda)")).toBeVisible();
  await expect(caja("Despensa").getByText("Nada por aquí todavía.")).toBeVisible();
  await cambiarEnLaHoja(a, "Lista", "Dibujo");
  await boton(a, "Despensa (1)").click();
  await a.getByRole("button", { name: /^Manzana/ }).click();
  await boton(a, "Nevera").click();
  await boton(a, "Guardar").click();
  await boton(a, "Volver").click();
  await expect(boton(a, "Nevera (1)")).toBeVisible();
  await expect(enElFrutero).toHaveCount(0);

  // Con el saltito de la fruta (sin «reducir movimiento»), tocar otra cosa mientras salta no abre dos a la vez.
  await a.emulateMedia({ reducedMotion: "no-preference" });
  await irA(a, "Catálogo");
  await irA(a, "¿Qué tengo?");
  for (const otra of [boton(a, "Añadir alimento"), boton(a, "Abrir la nevera"), vitro(a)]) {
    await otra.scrollIntoViewIfNeeded();
    const cajas = [];
    for (const x of [boton(a, "Añadir fruta"), otra]) cajas.push(await x.boundingBox());
    for (const c of cajas) await a.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
    await expect(a.getByPlaceholder(BUSCADOR)).toBeVisible();
    await a.waitForTimeout(700); // lo que tardarían en abrirse la nevera (520 ms) o «¿Qué cocino?» (420 ms)
    await expect(a.getByPlaceholder(BUSCADOR)).toHaveCount(1);
    await expect(boton(a, "Cerrar")).toHaveCount(1);
    await boton(a, "Cerrar").click();
  }
  await a.emulateMedia({ reducedMotion: "reduce" });

  // 3. Se toca el rótulo: lleva a «¿Qué cocino?» (sin premium, su aviso), y ya no vuelve a salir, tampoco al recargar.
  await rotulo(a).click();
  await expect(a.getByText(/¿Qué cocino\?" es premium/)).toBeVisible();
  await irA(a, "¿Qué tengo?");
  await expect(vitro(a)).toBeVisible();
  await expect(rotulo(a)).toHaveCount(0);
  await a.reload();
  await enLaApp(a);
  await irA(a, "¿Qué tengo?");
  await expect(vitro(a)).toBeVisible();
  await expect(rotulo(a)).toHaveCount(0);
});
