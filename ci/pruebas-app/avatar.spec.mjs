// El muñeco de cada persona (logica/avatar.js, ui/avatar/; documentacion/fitdraft-gimnasio.md) en una cuenta de verdad: quien tenía uno de los dos de antes lo
// sigue viendo igual, y sin que se guarde nada; quien tiene el suyo elegido, ve el suyo, y lo que esta copia no conoce se queda guardado. Qué toca pintar con
// cada cosa y los dibujos, en validacion/avatar-pruebas.js.
import { test, expect, cuentaNueva, irA, irAAjuste, boton, leerClave, escribirClave, pendientesEnLaCola, DATOS, LLEGA_EN } from "./ayudas-app.mjs";

// Los colores que solo tiene uno de los dos dibujos (ui/avatar/tema.js).
const DE_ANTES = { pelo: "#3a3d38", piel: "#e8c9a6", goma: "#d9a441" };
const DE_AHORA = { pielMuyOscura: "#583624", peloAzul: "#4c78b8", chaquetaRoja: "#c2452d", gafas: "#26282a" };
// Como lo dejaría una versión más nueva: con un pendiente y un sombrero que esta no conoce.
const ELEGIDO = { piel: "muy-oscura", corte: "mono", tipo: "afro", colorPelo: "azul", cara: ["gafas", "pendiente"], ropa: "chaqueta", colorRopa: "rojo", sombrero: "paja" };

const enPantalla = (pagina) => pagina.getByRole("main");
const muneco = (donde) => donde.locator("[data-cuerpo]");
const piezas = (donde, color) => muneco(donde).locator(`[fill="${color}"], [stroke="${color}"]`);
async function seVeElDeAntes(donde, conColeta) {
  await expect(muneco(donde)).toHaveCount(1);
  await expect(piezas(donde, DE_ANTES.piel)).toHaveCount(3, { timeout: LLEGA_EN }); // la cabeza y las dos manos
  await expect(piezas(donde, DE_ANTES.pelo)).toHaveCount(conColeta ? 2 : 1);
  await expect(piezas(donde, DE_ANTES.goma)).toHaveCount(conColeta ? 1 : 0);
}
async function seVeElElegido(donde) {
  await expect(muneco(donde)).toHaveCount(1);
  await expect(piezas(donde, DE_AHORA.pielMuyOscura)).toHaveCount(3, { timeout: LLEGA_EN }); // con manga larga, también la cabeza y las manos
  await expect(piezas(donde, DE_AHORA.peloAzul)).toHaveCount(2); // lo de detrás, con el moño, y lo de delante
  await expect(piezas(donde, DE_AHORA.chaquetaRoja)).toHaveCount(3); // el cuerpo y las dos mangas
  await expect(piezas(donde, DE_AHORA.gafas)).toHaveCount(3); // los dos cristales y el puente
  await expect(piezas(donde, DE_ANTES.piel)).toHaveCount(0);
}

// El mapa de la rutina: el que se abre para añadirle ejercicios. Lo deja cerrado y la rutina, sin guardar.
async function enElMapaDeLaRutina(pagina, mirar) {
  await irA(pagina, "Rutinas");
  await boton(pagina, "Nueva rutina").click();
  await boton(pagina, "Añadir ejercicio").click();
  const mapa = pagina.getByRole("dialog", { name: "Añadir ejercicios" });
  await mirar(mapa);
  await boton(mapa, "Volver").click();
  await expect(mapa).toBeHidden();
}
// El mapa pequeño: el que sale en el descanso al acabar un ejercicio, si queda otro. Deja el entreno en curso.
async function enElMapaDelDescanso(pagina, mirar) {
  await irA(pagina, "Entrenar");
  await boton(pagina, "Lista").click();
  await boton(pagina, "Empezar entreno vacío").click();
  for (const ejercicio of ["Press de banca con barra", "Sentadilla con barra"]) {
    await boton(pagina, "Añadir ejercicio").click();
    if (await boton(pagina, "Buscar").isVisible()) await boton(pagina, "Buscar").click();
    await pagina.getByPlaceholder("Buscar ejercicio…").fill(ejercicio);
    await pagina.getByRole("button", { name: new RegExp(`^${ejercicio}`) }).first().click();
    await boton(pagina, "Añadir (1)").click();
  }
  const sinHacer = pagina.getByRole("button", { name: "Marcar serie como hecha" }); // solo las del primero: el otro está plegado
  for (let quedan = await sinHacer.count(); quedan > 0; quedan--) await sinHacer.first().click();
  await expect(pagina.getByText("Toca para saltar")).toBeVisible();
  await mirar(pagina);
}

test("Quien tenía el muñeco de la coleta lo sigue viendo, sin que se guarde nada; y el que se ha elegido se ve en todas partes y no se estropea", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaNueva(aparatos, { width: 375, height: 812 });

  // 1. Una cuenta de antes: «mujer», y con el otro sexo en el perfil, que no tiene nada que ver con el muñeco.
  const alta = await leerClave(cuenta.uid, DATOS);
  expect(alta.apariencia).toBeUndefined();
  const deAntes = { ...alta, perfil: { ...alta.perfil, sexo: "hombre", avatar: "mujer" } };
  await escribirClave(cuenta.uid, DATOS, deAntes);
  await irA(a, "Entrenar");
  await seVeElDeAntes(enPantalla(a), true);
  await irA(a, "Ajustes");
  await seVeElDeAntes(enPantalla(a), true);
  await a.waitForTimeout(3000); // lo que se comprueba es que no salga nada
  expect(await pendientesEnLaCola(a)).toEqual([]);
  expect(await leerClave(cuenta.uid, DATOS)).toEqual(deAntes);

  // 2. Lo cambia por el otro de los dos, donde se ha cambiado siempre.
  await irAAjuste(a, "FitDraft");
  await a.getByRole("radio", { name: "Hombre", exact: true }).click();
  await irA(a, "Entrenar");
  await seVeElDeAntes(enPantalla(a), false);
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS)).perfil.avatar, { timeout: LLEGA_EN }).toBe("hombre");

  // 3. El elegido, que llega de otro aparato con el gimnasio abierto. Manda sobre el de antes, que sigue guardado.
  const datos = await leerClave(cuenta.uid, DATOS);
  await escribirClave(cuenta.uid, DATOS, { ...datos, apariencia: { aspecto: ELEGIDO } });
  await seVeElElegido(enPantalla(a));
  await irA(a, "Ajustes");
  await seVeElElegido(enPantalla(a));

  // 4. Cambiar otra cosa de la apariencia no lo toca: lo que aquí no se conoce sigue guardado para el aparato que sí lo conoce.
  await irAAjuste(a, "Pantalla de inicio");
  await boton(a, /^Fondo/).click();
  await boton(a, "Menta").click();
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS)).apariencia, { timeout: LLEGA_EN }).toEqual({ aspecto: ELEGIDO, fondo: { cual: "menta", dibujos: true } });
  expect((await leerClave(cuenta.uid, DATOS)).perfil.avatar).toBe("hombre");

  // 5. Los otros dos mapas del gimnasio reciben el muñeco cada uno por su lado: el de la rutina y el pequeño del descanso.
  await enElMapaDeLaRutina(a, seVeElElegido);
  await enElMapaDelDescanso(a, seVeElElegido);
});
