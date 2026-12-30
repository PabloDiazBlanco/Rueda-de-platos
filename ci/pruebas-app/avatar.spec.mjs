// El muñeco de cada persona (logica/avatar.js, ui/avatar/; documentacion/fitdraft-gimnasio.md) en una cuenta de verdad: quien tenía uno de los dos de antes lo
// sigue viendo igual, y sin que se guarde nada; quien tiene el suyo elegido, ve el suyo, y lo que esta copia no conoce se queda guardado. Qué toca pintar con
// cada cosa y los dibujos, en validacion/avatar-pruebas.js. La pantalla para elegirlo, con dos aparatos y en el alta, en avatar-elegir.spec.mjs.
import { test, expect, cuentaNueva, irA, irAAjuste, boton, campo, leerClave, escribirClave, pendientesEnLaCola, DATOS, LLEGA_EN, MUNECO_DE_SERIE } from "./ayudas-app.mjs";
import { enPantalla, elegido, muneco, piezas, seVe } from "./ayudas-avatar.mjs";

// Los colores de entonces (ui/avatar/tema.js).
const DE_ANTES = { pelo: "#3a3d38", piel: "#e8c9a6", goma: "#d9a441" };
// Como lo dejaría una versión más nueva: con un pendiente y un sombrero que esta no conoce.
const ELEGIDO = { piel: "muy-oscura", corte: "mono", tipo: "afro", colorPelo: "azul", cara: ["gafas", "pendiente"], ropa: "chaqueta", colorRopa: "rojo", sombrero: "paja" };

async function seVeElDeAntes(donde, conColeta) {
  await expect(muneco(donde)).toHaveCount(1);
  await expect(piezas(donde, DE_ANTES.piel)).toHaveCount(3, { timeout: LLEGA_EN }); // la cabeza y las dos manos
  await expect(piezas(donde, DE_ANTES.pelo)).toHaveCount(conColeta ? 2 : 1);
  await expect(piezas(donde, DE_ANTES.goma)).toHaveCount(conColeta ? 1 : 0);
}
async function seVeElElegido(donde) {
  await seVe(donde, { ...ELEGIDO, cara: ["gafas"] });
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
  const { apariencia, ...alta } = await leerClave(cuenta.uid, DATOS);
  expect(apariencia).toEqual({ aspecto: MUNECO_DE_SERIE });
  const deAntes = { ...alta, perfil: { ...alta.perfil, sexo: "hombre", avatar: "mujer" } };
  await escribirClave(cuenta.uid, DATOS, deAntes);
  await irA(a, "Entrenar");
  await seVeElDeAntes(enPantalla(a), true);
  await irA(a, "Ajustes");
  await seVeElDeAntes(enPantalla(a), true);
  //    También en la pantalla para elegirlo, que lo enseña arriba y marca lo que lleva. Entrar, mirar los apartados y tocar lo que ya está puesto no cambia nada.
  await irA(a, "Avatar");
  await seVeElDeAntes(elegido(a), true);
  for (const [apartado, puesta] of [["Piel", "Piel clara"], ["Tipo", "Liso"], ["Color", "Pelo negro"], ["Ropa", "Camiseta"], ["Corte", "Coleta"]]) {
    await boton(a, apartado).click();
    await expect(boton(a, puesta)).toHaveAttribute("aria-pressed", "true");
    await boton(a, puesta).click();
  }
  await seVeElDeAntes(elegido(a), true);
  await a.waitForTimeout(3000); // lo que se comprueba es que no salga nada
  expect(await pendientesEnLaCola(a)).toEqual([]);
  expect(await leerClave(cuenta.uid, DATOS)).toEqual(deAntes);
  //    Ni guardar otra cosa del perfil: ni pierde el suyo ni estrena ninguno.
  await irA(a, "Tus datos");
  await campo(a, "Nombre (opcional)").fill("Ana");
  await boton(a, "Guardar cambios").click();
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS)).perfil, { timeout: LLEGA_EN }).toMatchObject({ nombre: "Ana", avatar: "mujer" });
  await irA(a, "Avatar");
  await seVeElDeAntes(elegido(a), true);
  expect(await leerClave(cuenta.uid, DATOS)).not.toHaveProperty("apariencia");

  // 2. En cuanto cambia algo, sale con el dibujo de ahora, partiendo del suyo. El campo de antes se queda como estaba: lo leen las copias viejas de la app.
  await boton(a, "Cresta").click();
  const suyo = { piel: "clara", corte: "cresta", tipo: "liso", colorPelo: "negro", cara: [], ropa: "camiseta", colorRopa: "verde" };
  await seVe(elegido(a), suyo);
  await irA(a, "Entrenar");
  await seVe(enPantalla(a), suyo);
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS)).apariencia, { timeout: LLEGA_EN }).toEqual({ aspecto: suyo });
  expect((await leerClave(cuenta.uid, DATOS)).perfil.avatar).toBe("mujer");

  // 3. El elegido, que llega de otro aparato con el gimnasio abierto. Manda sobre el de antes, que sigue guardado.
  const datos = await leerClave(cuenta.uid, DATOS);
  await escribirClave(cuenta.uid, DATOS, { ...datos, apariencia: { aspecto: ELEGIDO } });
  await seVeElElegido(enPantalla(a));
  await irA(a, "Ajustes");
  await seVeElElegido(enPantalla(a));
  await irA(a, "Perfil");
  await seVeElElegido(enPantalla(a));

  // 4. Cambiar otra cosa de la apariencia no lo toca: lo que aquí no se conoce sigue guardado para el aparato que sí lo conoce.
  await irAAjuste(a, "Pantalla de inicio");
  await boton(a, /^Fondo/).click();
  await boton(a, "Menta").click();
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS)).apariencia, { timeout: LLEGA_EN }).toEqual({ aspecto: ELEGIDO, fondo: { cual: "menta", dibujos: true } });
  expect((await leerClave(cuenta.uid, DATOS)).perfil.avatar).toBe("mujer");

  //    Ni cambiar aquí otra cosa del muñeco: el pendiente y el sombrero siguen, aunque no se vean.
  await irA(a, "Avatar");
  await boton(a, "Ropa").click();
  await boton(a, "Ropa azul").click();
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS)).apariencia.aspecto, { timeout: LLEGA_EN }).toEqual({ ...ELEGIDO, colorRopa: "azul" });
  await boton(a, "Ropa roja").click();

  // 5. Los otros dos mapas del gimnasio reciben el muñeco cada uno por su lado: el de la rutina y el pequeño del descanso.
  await enElMapaDeLaRutina(a, seVeElElegido);
  await enElMapaDelDescanso(a, seVeElElegido);
});
