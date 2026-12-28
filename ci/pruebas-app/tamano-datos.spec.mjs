// La alarma de tamaño de data-v1 (R3-a, punto 17 del plan; documentacion/datos.md, «Tamaño de data-v1»), en la app de verdad.
// Los casos de validacion/ prueban la medida y el envoltorio con un almacén falso; aquí se prueba que está puesto donde
// toca (auth-bootstrap.jsx): que con una cuenta normal no sale nada, que salta al llegar un documento grande sin recargar, y
// que la app sigue guardando igual. A mano habría que hinchar una cuenta hasta 700 KB.

import {
  test, expect, crearCuentaVerificada, entrar, hacerAlta, enLaApp, irA, boton, leerClave, escribirClave, DATOS, LLEGA_EN,
  avisosDeError,
} from "./ayudas-app.mjs";

test("R3-a: la alarma salta una vez cuando data-v1 pasa de 700 KB, y la app sigue guardando", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  const alarmas = [];
  const avisos = avisosDeError(a); // el registro de errores (R18): en localhost, una línea en la consola
  a.on("console", (mensaje) => {
    if (mensaje.type() === "warning" && mensaje.text().startsWith("Alarma de tamaño")) alarmas.push(mensaje.text());
  });

  // 1. Una cuenta normal: nada.
  await entrar(a, cuenta);
  await hacerAlta(a);
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS))?.perfilOnboardingDone, { timeout: LLEGA_EN }).toBe(true);
  expect(alarmas).toEqual([]);

  // 2. data-v1 crece hasta pasar del aviso, en un campo que la app no conoce (y conserva). 400 000 «ñ» son 800 000 bytes, más
  //    lo que ya hubiera: por encima de 716 800, aunque en caracteres no llegue. Salta sin recargar.
  const relleno = "ñ".repeat(400000);
  await escribirClave(cuenta.uid, DATOS, { ...(await leerClave(cuenta.uid, DATOS)), relleno });
  await expect.poll(() => alarmas.length, { timeout: LLEGA_EN }).toBe(1);
  expect(alarmas[0]).toMatch(/^Alarma de tamaño: rueda-de-platos:data-v1 ocupa \d{3} KB de los 1024 /);
  // Al registro va solo el código: ni el tamaño ni la clave.
  await expect.poll(() => avisos.map((x) => x.codigo), { timeout: LLEGA_EN }).toEqual(["datos.grande"]);
  expect(Object.keys(avisos[0]).sort()).toEqual(["codigo", "instalada", "navegador", "publicacion", "sistema"]);

  // 3. La app sigue guardando, sin perder el campo y sin repetir la alarma.
  await irA(a, "Tus datos");
  await a.getByPlaceholder("¿Cómo te llamas?").fill("Cuenta grande");
  await boton(a, "Guardar cambios").click();
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS))?.perfil?.nombre, { timeout: LLEGA_EN }).toBe("Cuenta grande");
  expect((await leerClave(cuenta.uid, DATOS)).relleno === relleno).toBe(true);
  expect(alarmas).toHaveLength(1);

  // 4. Al volver a abrir la app es otra sesión: avisa otra vez, una sola.
  await a.reload();
  await enLaApp(a);
  await expect.poll(() => alarmas.length, { timeout: LLEGA_EN }).toBe(2);

  await aparatos.comprobarAlFinal();
});
