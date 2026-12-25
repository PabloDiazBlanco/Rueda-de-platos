// Los avisos (notificaciones push) en el aparato (documentacion/backend.md, «Notificaciones push»): cada uno sale una sola vez, y al
// pulsarlo se abre la pantalla de la que habla.
//
// El mensaje entra por donde entra uno de verdad: Chromium se lo entrega al service worker (`ServiceWorker.deliverPushMessage`, lo que
// hace F12 → Application → «Push»), y lo reciben sw.js y la librería de Firebase, los dos de verdad. **Lo que no es de verdad**: el
// envío (FCM no tiene emulador; la forma del mensaje la miran las pruebas de functions/), la bandeja de avisos (Chromium sin pantalla no
// da permiso de notificaciones, así que se apunta lo que se manda enseñar) y el dedo: un toque hecho desde una prueba no deja abrir ni
// poner delante una ventana, y también se apunta. Que el móvil enseñe uno y abra la app lo prueba una persona.
import { test, expect, APP, boton, crearCuentaVerificada, entrar, hacerAlta, enLaApp, irA, estoyEnLaSemana, dejarListaSinConexion, noCruzarMedianoche, hoyEnEspana, masDias, nombreDelDia, LLEGA_EN } from "./ayudas-app.mjs";

// Lo que llega al aparato cuando functions/buzonAvisos.js manda un aviso.
const mensaje = (titulo, tag, dia) => ({ from: "1", notification: { title: titulo, body: "Texto", tag }, data: dia ? { tag, dia } : { tag } });

test("Un aviso sale una sola vez, y al pulsarlo se abre su pantalla", async ({ aparatos, baseURL }) => {
  await noCruzarMedianoche();
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  const manana = masDias(hoyEnEspana(), 1);
  await irA(a, "Menú completo");
  await boton(a, "Generar menú (2 semanas)").click();
  await estoyEnLaSemana(a, "Semana 1");
  await dejarListaSinConexion(a);

  const cdp = await A.contexto.newCDPSession(a);
  let registrationId = null;
  cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => { for (const r of registrations) if (!r.isDeleted) registrationId = r.registrationId; });
  await cdp.send("ServiceWorker.enable");
  await expect.poll(() => registrationId).not.toBeNull();
  const [sw] = A.contexto.serviceWorkers();
  const entregar = (m) => cdp.send("ServiceWorker.deliverPushMessage", { origin: new URL(baseURL).origin, registrationId, data: JSON.stringify(m) });

  // La bandeja del aparato: uno con la etiqueta de otro que sigue ahí lo sustituye, y sin etiqueta se suma. `veces`: cuántas se ha
  // mandado enseñar algo. El service worker no se para mientras Playwright lo mira, así que lo cambiado aquí dura toda la prueba.
  await sw.evaluate(() => {
    self.bandeja = [];
    self.veces = 0;
    self.registration.showNotification = async (title, { tag = "", data = null } = {}) => {
      self.veces++;
      self.bandeja = [...self.bandeja.filter((n) => !tag || n.tag !== tag), { title, tag, data }];
    };
    self.clients.openWindow = async (url) => { self.abierta = url; return null; };
    self.WindowClient.prototype.focus = async function () { return this; };
  });
  const ensenados = () => sw.evaluate(() => [self.veces, ...self.bandeja.map((n) => `${n.title}|${n.tag}`)]);

  // Un toque en el aviso con esa etiqueta. Devuelve la dirección que se ha abierto, o null si se ha puesto delante una ventana.
  const tocar = (tag) => sw.evaluate(async (etiqueta) => {
    self.abierta = null;
    const aviso = self.bandeja.find((n) => n.tag === etiqueta);
    const esperas = [];
    const toque = Object.assign(new Event("notificationclick"), {
      notification: { ...aviso, close: () => { self.bandeja = self.bandeja.filter((n) => n !== aviso); } },
      waitUntil: (p) => esperas.push(p),
    });
    self.dispatchEvent(toque);
    await Promise.all(esperas);
    return self.abierta;
  }, tag);

  // 1. Con la app cerrada, uno por mensaje: dos, no cuatro. Y otro de los de descongelar sustituye al que no se ha mirado.
  await a.goto("about:blank");
  await entregar(mensaje("¿Algo que descongelar?", "aviso-descongelar", manana));
  await entregar(mensaje("Toca pesarse", "recordatorio-pesaje"));
  await expect.poll(ensenados, { timeout: LLEGA_EN }).toEqual([2, "¿Algo que descongelar?|aviso-descongelar", "Toca pesarse|recordatorio-pesaje"]);
  await entregar(mensaje("¿Algo que descongelar?", "aviso-descongelar", manana));
  await a.waitForTimeout(1500); // el repetido, si saliera, lo haría justo después
  expect(await ensenados()).toEqual([3, "Toca pesarse|recordatorio-pesaje", "¿Algo que descongelar?|aviso-descongelar"]);

  // 2. Se pulsa el de descongelar con la app cerrada: se abre en el menú, en mañana, y el aviso se va.
  const direccion = await tocar("aviso-descongelar");
  expect(direccion).toBe(`./index.html#aviso=aviso-descongelar&dia=${manana}`);
  expect(await ensenados()).toEqual([3, "Toca pesarse|recordatorio-pesaje"]);
  await a.goto(APP + new URL(direccion, baseURL).hash);
  await enLaApp(a);
  const elDia = (fecha) => a.getByRole("button", { name: new RegExp(`^${nombreDelDia(fecha)}( \\(hoy\\))?$`) });
  await expect(elDia(manana)).toHaveAttribute("aria-pressed", "true");
  // La dirección queda limpia: al recargar, el menú se abre en hoy, como siempre.
  expect(new URL(a.url()).search + new URL(a.url()).hash).toBe("?emulador=1");
  await a.reload();
  await enLaApp(a);
  await expect(elDia(hoyEnEspana())).toHaveAttribute("aria-pressed", "true");

  // 3. Con la app abierta en un entreno, el de pesaje la pone delante, en el peso. El entreno sigue en su pastilla.
  await irA(a, "Entrenar");
  await boton(a, "Lista").click(); // una cuenta nueva lo abre en el dibujo del gimnasio
  await boton(a, "Empezar entreno vacío").click();
  await expect(boton(a, "Terminar")).toBeVisible();
  expect(await tocar("recordatorio-pesaje")).toBeNull();
  await expect(boton(a, "Terminar")).toHaveCount(0);
  await expect(a.getByRole("button", { name: "Peso", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(a.getByRole("button", { name: /^Volver al entreno/ })).toBeVisible();

  // 4. Con el menú abierto en otro día, el de descongelar lo lleva a mañana.
  await irA(a, "Menú completo");
  await expect(elDia(hoyEnEspana())).toHaveAttribute("aria-pressed", "true");
  await sw.evaluate((m) => self.registration.showNotification(m.notification.title, { tag: m.data.tag, data: { FCM_MSG: m } }), mensaje("¿Algo que descongelar?", "aviso-descongelar", manana));
  expect(await tocar("aviso-descongelar")).toBeNull();
  await expect(elDia(manana)).toHaveAttribute("aria-pressed", "true");

  await aparatos.comprobarAlFinal();
});
