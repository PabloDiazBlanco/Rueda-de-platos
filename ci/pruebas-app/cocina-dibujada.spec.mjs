// La cocina dibujada de «¿Qué tengo?» (peticiones de Pablo, dic-2026): el rótulo pequeño de la vitro, que solo sale hasta que se toca la
// primera vez en ese aparato, y el frutero, que abre «Añadir» con la fruta la primera. Con un móvil estrecho, que es donde menos cabe.
import { test, expect, crearCuentaVerificada, entrar, hacerAlta, enLaApp, irA, boton } from "./ayudas-app.mjs";

const VITRO = "Ver qué puedo cocinar";
const rotulo = (pagina) => boton(pagina, VITRO).getByText("¿Qué cocino?");

test("La cocina dibujada: el rótulo de la vitro sale hasta la primera vez, y el frutero añade fruta", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  const a = await (await aparatos.abrir("A", { viewport: { width: 360, height: 740 } })).pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);

  // 1. El rótulo se ve, entero y sin que lo tape la nevera, y no se va solo por entrar y salir.
  await irA(a, "¿Qué tengo?");
  await expect(rotulo(a)).toBeVisible();
  await irA(a, "Alimentos");
  await irA(a, "¿Qué tengo?");
  await expect(rotulo(a)).toBeVisible();
  // Con el texto de los cinco idiomas: el más largo (el inglés) es el que se metía debajo de la nevera.
  for (const ancho of [320, 360, 412]) {
    await a.setViewportSize({ width: ancho, height: 740 });
    for (const texto of ["What do I cook?", "Zer sukaldatu?", "Que cociño?", "Què cuino?", "¿Qué cocino?"]) {
      const medidas = await boton(a, VITRO).evaluate((vitro, escrito) => {
        const rotuloSvg = vitro.querySelector("svg");
        const letras = rotuloSvg.querySelector("text");
        letras.textContent = escrito;
        vitro.scrollIntoView({ block: "center" });
        const caja = rotuloSvg.getBoundingClientRect();
        const dentro = letras.getBoundingClientRect();
        const alto = caja.top + caja.height / 2;
        return {
          cabe: dentro.left > caja.left + 1 && dentro.right < caja.right - 1,
          seToca: [caja.left + 2, caja.right - 2].map((x) => vitro.contains(document.elementFromPoint(x, alto))),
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
  await expect(a.getByPlaceholder("Buscar en tu catálogo de alimentos")).not.toBeFocused();
  await a.getByRole("button", { name: /Manzana \(cruda\)/ }).click();
  await boton(a, "Añadir").last().click();
  await expect(a.getByText("Manzana (cruda)").first()).toBeVisible();
  await boton(a, "Cerrar").click();
  await expect(a.getByPlaceholder("Buscar en tu catálogo de alimentos")).toHaveCount(0);

  // 3. Se toca el rótulo: lleva a «¿Qué cocino?» (sin premium, su aviso), y ya no vuelve a salir, tampoco al recargar.
  await rotulo(a).click();
  await expect(a.getByText(/¿Qué cocino\?" es premium/)).toBeVisible();
  await irA(a, "¿Qué tengo?");
  await expect(boton(a, VITRO)).toBeVisible();
  await expect(rotulo(a)).toHaveCount(0);
  await a.reload();
  await enLaApp(a);
  await irA(a, "¿Qué tengo?");
  await expect(boton(a, VITRO)).toBeVisible();
  await expect(rotulo(a)).toHaveCount(0);
});
