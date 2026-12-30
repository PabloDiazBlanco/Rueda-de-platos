// La pantalla Premium: qué ofrece según lo que se sepa de la cuenta, y qué pasa al pulsar «Suscribirme». Lo que no puede pasar es que a quien ya paga,
// o tiene un pago en marcha, se le ofrezca o se le abra otro: cada pago abierto es una suscripción más. La otra mitad, que el servidor tampoco lo abra,
// está en functions/pruebas-funciones/premium.test.js.
//
// Nada de esto llega a Stripe: la función la contesta la prueba (`contestarFuncion`), y la dirección del pago es una página inventada (`.test` es un
// dominio reservado, que no existe).
import {
  test, expect, crearCuentaVerificada, darPremium, entrar, hacerAlta, enLaApp, irA, boton, casita, contestarFuncion, falloDeFuncion, retenerPremium,
  ERROR_DE_FUNCION, SIN_COMPROBAR, LLEGA_EN,
} from "./ayudas-app.mjs";

const MOVIL = { viewport: { width: 375, height: 812 } };
const PRECIO = /^2,99€\/mes/;
const PAGO = "https://pago.test/";

const main = (pagina) => pagina.getByRole("main");
// Lo de arriba: el título, o la espera. Es la primera zona que lee sola un lector de pantalla.
const situacion = (pagina) => main(pagina).getByRole("status").first();
const titulo = (pagina, nombre) => situacion(pagina).getByRole("heading", { name: nombre, exact: true });

// Ni el título de hacerse premium, ni el precio, ni ningún botón.
async function nadaQuePagar(pagina) {
  await expect(main(pagina).getByText("Hazte premium")).toHaveCount(0);
  await expect(main(pagina).getByText(PRECIO)).toHaveCount(0);
  await expect(main(pagina).getByRole("button")).toHaveCount(0);
}

// Una cuenta con el alta hecha, en un aparato que aguanta una página de pago de mentira.
async function cuentaLista(aparatos) {
  const cuenta = await crearCuentaVerificada();
  const aparato = await aparatos.abrir("A", MOVIL);
  await aparato.contexto.route(`${PAGO}**`, (ruta) => ruta.fulfill({ contentType: "text/html; charset=utf-8", body: "<h1>El pago, de mentira</h1>" }));
  const a = await aparato.pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  return { cuenta, aparato, a };
}

test("Premium: hasta que el servidor contesta no se ofrece pagar, y al contestar sale lo de cada cuenta sin que nada se mueva", async ({ aparatos }) => {
  const { cuenta, aparato, a } = await cuentaLista(aparatos);
  await aparato.contexto.addInitScript(retenerPremium);

  // `alSaber`: lo que se comprueba cuando llega la respuesta. `tarda`: esperar a que la app diga que no se ha podido comprobar (10 s; basta una vez).
  const esperarRespuesta = async (alSaber, { tarda = false } = {}) => {
    await a.reload();
    await enLaApp(a);
    await irA(a, "Premium");
    await expect(situacion(a)).toHaveText(tarda ? "Cargando…" : /^Cargando…$|^No se ha podido comprobar/);
    await nadaQuePagar(a);
    // Un lector de pantalla solo dice lo que cambia dentro de una zona que ya estaba: tiene que ser el mismo elemento de principio a fin.
    await situacion(a).evaluate((zona) => { zona.dataset.laDeAntes = "si"; });
    const ventaja = main(a).getByText(/^Lector de etiquetas por foto/);
    const { y } = await ventaja.boundingBox();
    const nadaSeHaMovido = async () => {
      await expect(situacion(a)).toHaveAttribute("data-la-de-antes", "si");
      expect((await ventaja.boundingBox()).y).toBeCloseTo(y, 0);
    };
    if (tarda) {
      await expect(situacion(a)).toHaveText(SIN_COMPROBAR, { timeout: LLEGA_EN });
      await nadaQuePagar(a);
      await nadaSeHaMovido();
    }
    await a.evaluate(() => window.preguntarPremium());
    await alSaber();
    await nadaSeHaMovido();
  };

  // 1. Quien ya paga. Con la respuesta frenada más de 10 s: ni entonces se le ofrece pagar.
  await darPremium(cuenta.uid);
  await esperarRespuesta(async () => {
    await expect(titulo(a, "Ya eres premium")).toBeVisible({ timeout: LLEGA_EN });
    await expect(boton(a, "Gestionar mi suscripción")).toBeVisible();
    await expect(boton(a, "Suscribirme")).toHaveCount(0);
    await expect(main(a).getByText(PRECIO)).toHaveCount(0);
  }, { tarda: true });

  // 2. Con un primer pago cobrándose.
  await darPremium(cuenta.uid, false, { pendiente: true });
  await esperarRespuesta(async () => {
    await expect(titulo(a, "Tu pago se está procesando")).toBeVisible({ timeout: LLEGA_EN });
    await expect(boton(a, "Gestionar mi suscripción")).toBeVisible();
    await expect(boton(a, "Suscribirme")).toHaveCount(0);
    await expect(main(a).getByText(PRECIO)).toHaveCount(0);
  });

  // 3. Quien no lo tiene puede pagar, como siempre.
  await darPremium(cuenta.uid, false);
  await esperarRespuesta(async () => {
    await expect(titulo(a, "Hazte premium")).toBeVisible({ timeout: LLEGA_EN });
    await expect(main(a).getByText(PRECIO)).toBeVisible();
    await expect(boton(a, "Suscribirme")).toBeEnabled();
    await expect(boton(a, "Gestionar mi suscripción")).toHaveCount(0);
  });

  await aparatos.comprobarAlFinal();
});

test("Suscribirme: si el servidor no abre el pago se dice por qué, si el premium llega entretanto no se va a pagar, y sin premium se va", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaLista(aparatos);
  let contestar;
  const pedidos = await contestarFuncion(a, "createCheckoutSession", () => contestar());
  await irA(a, "Premium");
  await expect(titulo(a, "Hazte premium")).toBeVisible({ timeout: LLEGA_EN });
  const aviso = main(a).getByRole("alert");

  // 1. El servidor sabe algo que esta pantalla aún no: ya tiene premium, o un pago en marcha.
  contestar = () => falloDeFuncion("failed-precondition");
  await boton(a, "Suscribirme").click();
  await expect(aviso).toHaveText(/^Tu cuenta ya tiene premium o un pago en marcha: no se ha abierto otro/);

  // 2. El servidor no ha podido comprobarlo: que se vuelva a probar. El botón sigue ahí.
  contestar = () => falloDeFuncion("unavailable");
  await boton(a, "Suscribirme").click();
  await expect(aviso).toHaveText(/^No se ha podido conectar/);
  await expect(boton(a, "Suscribirme")).toBeEnabled();

  // 3. El premium llega mientras se abre el pago (se ha pagado en otra pestaña): la pantalla lo dice, el aviso de antes se va, y aunque la dirección
  //    del pago llegue después, no se va a ella.
  let soltar;
  contestar = () => new Promise((listo) => { soltar = () => listo({ url: `${PAGO}segundo` }); });
  await boton(a, "Suscribirme").click();
  await expect(boton(a, "Un momento…")).toBeDisabled();
  await expect.poll(() => pedidos.length).toBe(3);
  await darPremium(cuenta.uid);
  await expect(titulo(a, "Ya eres premium")).toBeVisible({ timeout: LLEGA_EN });
  await expect(aviso).toHaveCount(0);
  const contestada = a.waitForResponse((r) => r.url().endsWith("/createCheckoutSession") && r.request().method() === "POST");
  soltar();
  await contestada;
  await a.waitForTimeout(1000); // lo que se comprueba es que no pase nada
  await expect(titulo(a, "Ya eres premium")).toBeVisible();
  await expect(boton(a, "Gestionar mi suscripción")).toBeEnabled();

  // 4. Al cancelar vuelve a poder pagar, y esta vez sí se va a la página del pago.
  await darPremium(cuenta.uid, false);
  await expect(titulo(a, "Hazte premium")).toBeVisible({ timeout: LLEGA_EN });
  contestar = () => ({ url: `${PAGO}primero` });
  await boton(a, "Suscribirme").click();
  await a.waitForURL(`${PAGO}primero`);
  expect(pedidos).toHaveLength(4);

  await aparatos.comprobarAlFinal({ admitidos: { A: [ERROR_DE_FUNCION("createCheckoutSession")] } });
});

test("Con el teclado: el botón de pagar no pierde el foco si el pago falla, y si llega el premium lo hereda el nuevo; el que está en otro sitio no se toca", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaLista(aparatos);
  let contestar;
  const pedidos = await contestarFuncion(a, "createCheckoutSession", () => contestar());
  await irA(a, "Premium");
  const pagar = boton(a, "Suscribirme");
  await expect(pagar).toBeVisible({ timeout: LLEGA_EN });

  // 1. El pago falla: el foco sigue en el botón, también mientras espera, y otro Intro lo vuelve a probar.
  let soltar;
  contestar = () => new Promise((listo) => { soltar = listo; });
  await pagar.focus();
  await a.keyboard.press("Enter");
  await expect(boton(a, "Un momento…")).toBeFocused();
  await a.keyboard.press("Enter"); // mientras espera no hace nada: es una sola petición
  await expect.poll(() => pedidos.length).toBe(1);
  soltar(falloDeFuncion("unavailable"));
  await expect(main(a).getByRole("alert")).toBeVisible();
  await expect(pagar).toBeFocused();
  expect(pedidos).toHaveLength(1);

  // 2. Lo vuelve a probar y el premium llega entretanto: el botón se va, y el foco pasa al que sale en su lugar.
  await a.keyboard.press("Enter");
  await expect.poll(() => pedidos.length).toBe(2);
  await darPremium(cuenta.uid);
  await expect(boton(a, "Gestionar mi suscripción")).toBeFocused({ timeout: LLEGA_EN });
  soltar({ url: `${PAGO}segundo` });

  // 3. Con el foco en otro sitio (la casita), la pantalla cambia igual y no se lo quita.
  await casita(a).focus();
  await darPremium(cuenta.uid, false);
  await expect(pagar).toBeVisible({ timeout: LLEGA_EN });
  await expect(casita(a)).toBeFocused();

  await aparatos.comprobarAlFinal({ admitidos: { A: [ERROR_DE_FUNCION("createCheckoutSession")] } });
});
