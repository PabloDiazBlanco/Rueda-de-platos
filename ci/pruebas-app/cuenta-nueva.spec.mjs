// Una cuenta nueva, de punta a punta, contra los emuladores (punto 15b-3a; documentacion/pruebas-automaticas.md, «Las
// pruebas de la app»). Es la base de todas las demás: si esto falla, fallan todas, y aquí se ve antes por qué.
// - El alta por la interfaz: «Antes de empezar», el asistente de perfil, el cuestionario y la bienvenida.
// - Lo que deja guardado, leído del emulador: las tres firmas y data-v1 con el perfil, el catálogo y el alta terminada.
// - Que el premium que escribe el administrador (como el webhook de Stripe) le llega a la app sin recargar: se ve en la
//   pantalla Premium y en el menú lateral.
// Lo que comprueba de lo guardado sale de lo que se ha pulsado: 175 cm y 75 kg en el asistente; Pollo, Huevo, Arroz,
// Ensalada y Aceite de oliva en el cuestionario (documentacion/datos.md y diccionario-datos.md: la forma de cada cosa).

import { test, expect, crearCuentaVerificada, entrar, hacerAlta, leerClave, documentosDe, darPremium, irA, boton } from "./ayudas-app.mjs";

test("Cuenta nueva: el alta por la interfaz queda guardada en el emulador, y el premium llega a la app", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);

  // Las firmas de «Antes de empezar»: la edad y las dos versiones vigentes de términos y salud (su fecha la pone el
  // servidor; las reglas del emulador, las mismas que las de producción, lo han exigido al guardarlas).
  const firmas = await documentosDe(cuenta.uid, "consentimientos");
  expect(firmas).toHaveLength(3);
  expect(firmas[0]).toBe("edad");
  expect(firmas[1]).toMatch(/^salud-\d{4}-\d{2}-\d{2}$/);
  expect(firmas[2]).toMatch(/^terminos-\d{4}-\d{2}-\d{2}$/);

  // data-v1: el perfil del asistente, el alta terminada y el catálogo del cuestionario.
  const datos = await leerClave(cuenta.uid, "rueda-de-platos:data-v1");
  expect(datos).not.toBeNull();
  expect({
    altura: datos.perfil && datos.perfil.altura,
    peso: datos.perfil && datos.perfil.peso,
    anioNacimiento: datos.perfil && datos.perfil.anioNacimiento,
    altaTerminada: datos.perfilOnboardingDone,
  }).toEqual({ altura: 175, peso: 75, anioNacimiento: 1990, altaTerminada: true });
  const nombres = (datos.ingredients || []).map((i) => i.name);
  for (const elegido of ["Pollo", "Huevo", "Arroz", "Ensalada", "Aceite de oliva"]) {
    expect(nombres.some((n) => n.startsWith(elegido)), `«${elegido}» en el catálogo (${nombres.join(", ")})`).toBe(true);
  }

  // El premium, como lo ve una persona: la pantalla Premium dice «Hazte premium»; al escribirlo el administrador, pasa
  // sola a «Ya eres premium», sin recargar, y el menú lateral deja de ofrecerlo. Las dos cosas salen del estado de la
  // app (usePremium, ui/estado/datos.js, con la escucha en vivo de users/<uid>): es lo que tiene que funcionar para que
  // quien acaba de pagar lo vea al momento. Antes se miraba con una escucha nueva abierta desde la prueba, que solo decía
  // que el emulador lo tenía: con la de la app rota, seguía en verde (revisión de 15b-3a, I1).
  await irA(a, "Hazte premium");
  await expect(a.getByRole("heading", { name: "Hazte premium", exact: true })).toBeVisible();
  await darPremium(cuenta.uid);
  await expect(a.getByRole("heading", { name: "Ya eres premium", exact: true })).toBeVisible({ timeout: 15 * 1000 });
  await a.getByRole("button", { name: "Abrir menú" }).click();
  await expect(boton(a, "Premium")).toBeVisible();
  await expect(boton(a, "Hazte premium")).toHaveCount(0);

  await aparatos.comprobarAlFinal();
});
