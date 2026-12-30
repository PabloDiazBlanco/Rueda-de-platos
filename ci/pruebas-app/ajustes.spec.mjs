// Ajustes (ui/ajustes/, documentacion/ajustes.md): el buscador lleva a cada ajuste, con el ajuste a la vista, resaltado y con el foco; retirar el
// consentimiento de salud llega a eliminar la cuenta; los avisos, con el permiso del navegador puesto por la prueba; y todo se puede tocar bien. Que
// cada ajuste esté en su apartado lo comprueba validacion/ («Ajustes: el índice y los apartados»); la retirada del período que se cortó, periodo.spec.mjs.
import { test, expect, crearCuentaVerificada, entrar, hacerAlta, irA, irAAjuste, boton, leerClave, enLaApp, DATOS, LLEGA_EN } from "./ayudas-app.mjs";

const MOVIL = { viewport: { width: 375, height: 640 } };
const ENTRENO = "rueda-de-platos:entreno-catalogo-v1";
const titulo = (pagina) => pagina.getByRole("banner").getByRole("heading", { level: 1 });
const buscador = (pagina) => pagina.getByRole("searchbox", { name: "Buscar un ajuste" });
const resultados = (pagina) => pagina.getByRole("main").getByRole("button");
const fila = (pagina, clave) => pagina.locator(`[data-ajuste="${clave}"]`);
const interruptor = (pagina, nombre) => pagina.getByRole("switch", { name: nombre, exact: true });

async function cuentaNueva(aparatos) {
  const cuenta = await crearCuentaVerificada();
  const a = await (await aparatos.abrir("A", MOVIL)).pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  return { cuenta, a };
}
// Se busca, se toca el resultado y se comprueba que está entero entre la cabecera y el final de la pantalla.
async function buscar(pagina, texto, resultado) {
  await irA(pagina, "Ajustes");
  await buscador(pagina).fill(texto);
  await resultados(pagina).filter({ hasText: resultado }).click();
}
async function aLaVista(pagina, clave) {
  await expect(fila(pagina, clave)).toHaveClass(/buscada/);
  const [caja, cabecera] = [await fila(pagina, clave).boundingBox(), await pagina.getByRole("banner").boundingBox()];
  expect(caja.y).toBeGreaterThanOrEqual(cabecera.height);
  expect(caja.y + caja.height).toBeLessThanOrEqual(pagina.viewportSize().height);
}

test("El buscador: «kilos» encuentra Peso, entra con la fila a la vista y se cambia la unidad; y al volver sigue la búsqueda", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaNueva(aparatos);

  // 1. «kilos» no está en el nombre. Se entra, y el foco va a la opción que hay puesta.
  await irA(a, "Ajustes");
  await buscador(a).fill("kilos peso");
  await expect(resultados(a)).toHaveText(["PesoAjustes › FitDraft"]);
  await expect(a.getByRole("main").getByRole("status")).toHaveText("1 ajuste encontrado"); // lo que dice un lector de pantalla
  await resultados(a).click();
  await expect(titulo(a)).toHaveText("FitDraft");
  await aLaVista(a, "peso");
  await expect(boton(a, "kg")).toBeFocused();
  await boton(a, "lb").click();
  await expect(boton(a, "lb")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await leerClave(cuenta.uid, ENTRENO))?.ajustes.unidadPeso, { timeout: LLEGA_EN }).toBe("lb");
  await expect(fila(a, "peso")).not.toHaveClass(/buscada/); // el resaltado dura un momento

  // 2. Al volver, la búsqueda sigue puesta. Borrada, la portada; con algo que no está, se dice.
  await boton(a, "← Ajustes").click();
  await expect(buscador(a)).toHaveValue("kilos peso");
  await buscador(a).fill("cafetera");
  await expect(a.getByRole("main").getByRole("status")).toHaveText("No hay ningún ajuste con ese nombre.");
  await expect(a.getByRole("main").locator("p").filter({ hasText: "No hay ningún ajuste con ese nombre." })).toBeVisible();
  await buscador(a).fill("");
  await expect(resultados(a).filter({ hasText: "Tu perfil" })).toBeVisible();

  // 3. Uno del final de una pantalla larga; y el campo del gimnasio, que se enseña sin abrir el teclado.
  await buscar(a, "récords", "Recalcular récords e historial");
  await aLaVista(a, "recalcular");
  await expect(fila(a, "recalcular").getByRole("button")).toBeFocused();
  await buscar(a, "cadena", "Gimnasio habitual");
  await aLaVista(a, "gimnasio");
  await expect(fila(a, "gimnasio")).toBeFocused();

  //    El avatar ya no se cambia aquí, pero se encuentra, y «atrás» vuelve a la búsqueda.
  await buscar(a, "muñeco", "Tu avatar");
  await boton(a, "← Ajustes").click();
  await expect(resultados(a).first()).toHaveText("Tu avatarAjustes › Tu perfil");
  await buscar(a, "cadena", "Gimnasio habitual");

  // 4. Con «reducir movimiento», nada cambia poco a poco.
  const dura = (clave) => fila(a, clave).evaluate((f) => getComputedStyle(f).transitionDuration);
  expect(await dura("gimnasio")).toBe("0s"); // así van las pruebas de la app (playwright.config.mjs)
  await a.emulateMedia({ reducedMotion: "no-preference" });
  expect(await dura("gimnasio")).toBe("0.5s");

  await aparatos.comprobarAlFinal();
});

test("Retirar el consentimiento de salud lleva a la ventana de eliminar la cuenta, y cerrarla no la vuelve a abrir", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaNueva(aparatos);
  const palabra = a.getByText("Escribe ELIMINAR para confirmar");

  await buscar(a, "consentimiento", "Retirar el consentimiento de salud");
  await aLaVista(a, "salud");
  await boton(a, "Retirar el consentimiento de salud").click();
  await expect(a.getByText(/^FoodDraft no puede funcionar sin tus datos de salud/)).toBeVisible();
  await boton(a, "Seguir y eliminar la cuenta").click();
  await expect(titulo(a)).toHaveText("Mi cuenta");
  await expect(palabra).toBeVisible();
  await boton(a, "Cancelar").click();
  await expect(palabra).toHaveCount(0);

  // Al volver a Privacidad, por donde se iba: el buscador ya llevó allí una vez.
  await boton(a, "← Privacidad").click();
  await expect(fila(a, "salud")).not.toHaveClass(/buscada/);
  // Y a mano, Mi cuenta se abre sin ninguna ventana.
  await irAAjuste(a, "Mi cuenta");
  await expect(boton(a, "Eliminar mi cuenta")).toBeVisible();
  await expect(palabra).toHaveCount(0);
  expect((await leerClave(cuenta.uid, DATOS)).perfil.peso).toBeTruthy();

  await aparatos.comprobarAlFinal();
});

// El permiso y el buzón los pone la prueba: los avisos de verdad necesitan los servidores de Google. `window.pasos` apunta lo que hace la app.
const ponerPermiso = (pagina, permiso) => pagina.evaluate((p) => {
  window.pasos = [];
  window.permiso = p;
  window.estadoAvisosEsteAparato = () => window.permiso;
  window.requestPushPermission = async () => {
    if (window.permiso === "bloqueado") throw Object.assign(new Error("no"), { code: "permission-denied" });
    window.permiso = "concedido";
  };
  window.sincronizarBuzonAvisos = ({ pesaje, descongelar, pesoVecesSemana }) => { window.pasos.push(`apuntar ${pesaje} ${descongelar}, ${pesoVecesSemana} por semana`); };
  window.disablePushNotifications = async () => { window.pasos.push("quitar"); };
}, permiso);
const queHizo = (pagina) => pagina.evaluate(() => window.pasos.splice(0));

test("Los avisos: encender pide el permiso, apagar uno no quita el aparato si queda el otro, y en un aparato sin permiso se dice", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaNueva(aparatos);
  const enLaCuenta = async () => {
    const { perfil } = await leerClave(cuenta.uid, DATOS);
    return `${!!perfil.notificacionesPush} ${!!perfil.avisoDescongelar}`;
  };
  const [pesaje, descongelar] = [interruptor(a, "Recordatorio de pesaje"), interruptor(a, "Aviso para descongelar")];
  await ponerPermiso(a, "sin-pedir");
  await irAAjuste(a, "Notificaciones");
  await expect(a.getByText(/^El seguimiento del peso es de Premium/)).toBeVisible(); // la cuenta no lo tiene
  await expect(boton(a, "Recibir los avisos aquí")).toHaveCount(0); // sin ningún aviso encendido, no hay nada que recibir

  // 1. Se encienden los dos y se apagan: el aparato solo se quita con el último.
  await pesaje.click();
  await expect(pesaje).toBeChecked();
  await expect.poll(enLaCuenta, { timeout: LLEGA_EN }).toBe("true false");
  expect(await queHizo(a)).toContain("apuntar true false, 3 por semana");
  await descongelar.click();
  await expect(descongelar).toBeChecked();
  await expect.poll(enLaCuenta, { timeout: LLEGA_EN }).toBe("true true");
  await queHizo(a);
  await pesaje.click();
  await expect(pesaje).not.toBeChecked();
  await expect.poll(enLaCuenta, { timeout: LLEGA_EN }).toBe("false true");
  expect(await queHizo(a)).not.toContain("quitar");
  await descongelar.click();
  await expect.poll(enLaCuenta, { timeout: LLEGA_EN }).toBe("false false");
  expect(await queHizo(a)).toContain("quitar");

  // 2. Con el permiso bloqueado, encender no enciende nada y lo dice.
  await ponerPermiso(a, "bloqueado");
  await descongelar.click();
  await expect(a.getByRole("alert")).toHaveText(/^No has concedido el permiso de notificaciones/);
  await expect(descongelar).not.toBeChecked();
  expect(await enLaCuenta()).toBe("false false");

  // 3. Un aviso encendido desde otro aparato y este sin permiso: «Recibir los avisos aquí» lo apunta sin tocar los interruptores.
  //    Con cuántas veces por semana toca pesarse (tres, como toda cuenta nueva): sin eso, el buzón diría «sin seguimiento».
  await ponerPermiso(a, "sin-pedir");
  await pesaje.click();
  await expect.poll(enLaCuenta, { timeout: LLEGA_EN }).toBe("true false");
  await ponerPermiso(a, "sin-pedir");
  await buscar(a, "no llegan", "Recibir los avisos aquí");
  await aLaVista(a, "recibir-aqui");
  await boton(a, "Recibir los avisos aquí").press("Enter");
  await expect(fila(a, "recibir-aqui")).toHaveCount(0);
  expect(await queHizo(a)).toEqual(["apuntar true false, 3 por semana"]);
  expect(await enLaCuenta()).toBe("true false");
  // La fila se ha ido, y el foco no se pierde: está en lo que dice que ha ido bien, hasta que se apaga el aviso.
  const listo = a.getByText("Listo: este dispositivo ya puede recibir los avisos.");
  await expect(a.locator(":focus")).toHaveText("Listo: este dispositivo ya puede recibir los avisos.");
  await pesaje.click();
  await expect(listo).toHaveCount(0);

  await aparatos.comprobarAlFinal();
});

test("Todo lo que se toca en Ajustes mide 44 px de alto o más, y los interruptores van con el teclado y se guardan", async ({ aparatos }) => {
  const { a } = await cuentaNueva(aparatos);
  for (const apartado of [null, "Idioma", "Notificaciones", "FitDraft", "Privacidad y políticas", "Licencias", "Mi cuenta"]) {
    await (apartado ? irAAjuste(a, apartado) : irA(a, "Ajustes"));
    const bajos = await a.getByRole("main").evaluate((main) => [...main.querySelectorAll("button, a, select, input:not([type=file])")]
      .filter((e) => e.getBoundingClientRect().height < 44 && !/^←/.test(e.textContent)).map((e) => e.textContent || e.placeholder));
    expect(bajos, apartado || "la portada").toEqual([]);
  }

  await irAAjuste(a, "FitDraft");
  const esfuerzo = interruptor(a, "Columna de esfuerzo (RIR)");
  await expect(esfuerzo).not.toBeChecked();
  await esfuerzo.press("Space");
  await expect(esfuerzo).toBeChecked();
  await a.getByLabel("Entre series").selectOption({ label: "03:00" });
  await a.waitForTimeout(1500); // el envío no se ve aquí: la recarga lo lee de la cuenta o de la cola del aparato
  await a.reload();
  await enLaApp(a);
  await irAAjuste(a, "FitDraft");
  await expect(esfuerzo).toBeChecked();
  await expect(a.getByLabel("Entre series")).toHaveValue("180");

  await aparatos.comprobarAlFinal();
});
