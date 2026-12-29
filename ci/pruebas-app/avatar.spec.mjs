// El muñeco de cada persona (logica/avatar.js, ui/avatar/; documentacion/fitdraft-gimnasio.md) en una cuenta de verdad: quien tenía uno de los dos de antes lo
// sigue viendo igual, y sin que se guarde nada; quien tiene el suyo elegido, ve el suyo, y lo que esta copia no conoce se queda guardado. Qué toca pintar con
// cada cosa y los dibujos, en validacion/avatar-pruebas.js.
import { test, expect, cuentaNueva, irA, irAAjuste, boton, leerClave, escribirClave, pendientesEnLaCola, DATOS, LLEGA_EN } from "./ayudas-app.mjs";

// Los colores que solo tiene uno de los dos dibujos (ui/avatar/tema.js).
const DE_ANTES = { pelo: "#3a3d38", piel: "#e8c9a6", goma: "#d9a441" };
const DE_AHORA = { pielMuyOscura: "#583624", peloAzul: "#4c78b8", chaquetaRoja: "#c2452d", gafas: "#26282a" };
// Como lo dejaría una versión más nueva: con un pendiente y un sombrero que esta no conoce.
const ELEGIDO = { piel: "muy-oscura", corte: "mono", tipo: "afro", colorPelo: "azul", cara: ["gafas", "pendiente"], ropa: "chaqueta", colorRopa: "rojo", sombrero: "paja" };

const muneco = (pagina) => pagina.getByRole("main").locator("[data-cuerpo]");
const piezas = (pagina, color) => muneco(pagina).locator(`[fill="${color}"], [stroke="${color}"]`);
async function seVeElDeAntes(pagina, conColeta) {
  await expect(muneco(pagina)).toHaveCount(1);
  await expect(piezas(pagina, DE_ANTES.piel)).toHaveCount(3, { timeout: LLEGA_EN }); // la cabeza y las dos manos
  await expect(piezas(pagina, DE_ANTES.pelo)).toHaveCount(conColeta ? 2 : 1);
  await expect(piezas(pagina, DE_ANTES.goma)).toHaveCount(conColeta ? 1 : 0);
}
async function seVeElElegido(pagina) {
  await expect(muneco(pagina)).toHaveCount(1);
  await expect(piezas(pagina, DE_AHORA.pielMuyOscura)).toHaveCount(3, { timeout: LLEGA_EN }); // con manga larga, también la cabeza y las manos
  await expect(piezas(pagina, DE_AHORA.peloAzul)).toHaveCount(2); // lo de detrás, con el moño, y lo de delante
  await expect(piezas(pagina, DE_AHORA.chaquetaRoja)).toHaveCount(3); // el cuerpo y las dos mangas
  await expect(piezas(pagina, DE_AHORA.gafas)).toHaveCount(3); // los dos cristales y el puente
  await expect(piezas(pagina, DE_ANTES.piel)).toHaveCount(0);
}

test("Quien tenía el muñeco de la coleta lo sigue viendo, sin que se guarde nada; y el que se ha elegido se ve en todas partes y no se estropea", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaNueva(aparatos, { width: 375, height: 812 });

  // 1. Una cuenta de antes: «mujer», y con el otro sexo en el perfil, que no tiene nada que ver con el muñeco.
  const alta = await leerClave(cuenta.uid, DATOS);
  expect(alta.apariencia).toBeUndefined();
  const deAntes = { ...alta, perfil: { ...alta.perfil, sexo: "hombre", avatar: "mujer" } };
  await escribirClave(cuenta.uid, DATOS, deAntes);
  await irA(a, "Entrenar");
  await seVeElDeAntes(a, true);
  await irA(a, "Ajustes");
  await seVeElDeAntes(a, true);
  await a.waitForTimeout(3000); // lo que se comprueba es que no salga nada
  expect(await pendientesEnLaCola(a)).toEqual([]);
  expect(await leerClave(cuenta.uid, DATOS)).toEqual(deAntes);

  // 2. Lo cambia por el otro de los dos, donde se ha cambiado siempre.
  await irAAjuste(a, "FitDraft");
  await a.getByRole("radio", { name: "Hombre", exact: true }).click();
  await irA(a, "Entrenar");
  await seVeElDeAntes(a, false);
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS)).perfil.avatar, { timeout: LLEGA_EN }).toBe("hombre");

  // 3. El elegido, que llega de otro aparato con el gimnasio abierto. Manda sobre el de antes, que sigue guardado.
  const datos = await leerClave(cuenta.uid, DATOS);
  await escribirClave(cuenta.uid, DATOS, { ...datos, apariencia: { aspecto: ELEGIDO } });
  await seVeElElegido(a);
  await irA(a, "Ajustes");
  await seVeElElegido(a);

  // 4. Cambiar otra cosa de la apariencia no lo toca: lo que aquí no se conoce sigue guardado para el aparato que sí lo conoce.
  await irAAjuste(a, "Pantalla de inicio");
  await boton(a, /^Fondo/).click();
  await boton(a, "Menta").click();
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS)).apariencia, { timeout: LLEGA_EN }).toEqual({ aspecto: ELEGIDO, fondo: { cual: "menta", dibujos: true } });
  expect((await leerClave(cuenta.uid, DATOS)).perfil.avatar).toBe("hombre");
});
