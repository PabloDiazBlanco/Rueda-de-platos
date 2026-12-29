// Los avisos (notificaciones push) en el aparato (documentacion/backend.md, «Notificaciones push»): cada uno sale una sola vez, y al
// pulsarlo se abre la pantalla de la que habla.
//
// El mensaje entra por donde entra uno de verdad: Chromium se lo entrega al service worker (`ServiceWorker.deliverPushMessage`, lo que
// hace F12 → Application → «Push»), y lo reciben sw.js y la librería de Firebase, los dos de verdad. **Lo que no es de verdad**: el
// envío (FCM no tiene emulador; la forma del mensaje la miran las pruebas de functions/), la bandeja de avisos (Chromium sin pantalla no
// da permiso de notificaciones, así que se apunta lo que se manda enseñar) y el dedo: un toque hecho desde una prueba no deja abrir ni
// poner delante una ventana, y también se apunta. Que el móvil enseñe uno y abra la app lo prueba una persona.
import { test, expect, APP, boton, casita, crearCuentaVerificada, entrar, hacerAlta, enLaApp, icono, irA, irAAjuste, salirSinGuardar, estoyEnLaSemana, dejarListaSinConexion, filaComida, campo, noCruzarMedianoche, hoyEnEspana, masDias, nombreDelDia, LLEGA_EN, ABRE_EN } from "./ayudas-app.mjs";

// Lo que llega al aparato cuando functions/buzonAvisos.js manda un aviso.
const mensaje = (titulo, tag, dia) => ({ from: "1", notification: { title: titulo, body: "Texto", tag }, data: dia ? { tag, dia } : { tag } });

// Prepara un aparato con la app abierta y el service worker en marcha, para entregarle avisos y tocarlos.
async function conAvisos(aparato, pagina) {
  const cdp = await aparato.contexto.newCDPSession(pagina);
  let registrationId = null;
  cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => { for (const r of registrations) if (!r.isDeleted) registrationId = r.registrationId; });
  await cdp.send("ServiceWorker.enable");
  await expect.poll(() => registrationId).not.toBeNull();
  const [sw] = aparato.contexto.serviceWorkers();
  const origen = new URL(pagina.url()).origin;
  const entregar = (m) => cdp.send("ServiceWorker.deliverPushMessage", { origin: origen, registrationId, data: JSON.stringify(m) });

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

  // Un aviso que ya estaba en la bandeja, y se toca con la app abierta: se pone delante la ventana que hay.
  const llegaYSeToca = async (m) => {
    await sw.evaluate((x) => self.registration.showNotification(x.notification.title, { tag: x.data.tag, data: { FCM_MSG: x } }), m);
    expect(await tocar(m.data.tag)).toBeNull();
  };
  return { entregar, ensenados, tocar, llegaYSeToca };
}

const elDia = (pagina, fecha) => pagina.getByRole("button", { name: new RegExp(`^${nombreDelDia(fecha)}( \\(hoy\\))?$`) });
const enPeso = (pagina) => expect(icono(pagina.getByRole("navigation"), "Peso")).toHaveAttribute("aria-current", "page", { timeout: ABRE_EN });
const PESAJE = mensaje("Toca pesarse", "recordatorio-pesaje");
const descongelar = (dia) => mensaje("¿Algo que descongelar?", "aviso-descongelar", dia);

// Una cuenta nueva con su menú de esta semana.
async function conMenu(pagina, cuenta) {
  await entrar(pagina, cuenta);
  await hacerAlta(pagina);
  await irA(pagina, "Menú completo");
  await boton(pagina, "Generar menú (2 semanas)").click();
  await estoyEnLaSemana(pagina, "Semana 1");
}

test("Un aviso sale una sola vez, y al pulsarlo se abre su pantalla", async ({ aparatos, baseURL }) => {
  await noCruzarMedianoche();
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  await conMenu(a, cuenta);
  const manana = masDias(hoyEnEspana(), 1);
  await dejarListaSinConexion(a);

  const { entregar, ensenados, tocar, llegaYSeToca } = await conAvisos(A, a);

  // 1. Con la app cerrada, uno por mensaje: dos, no cuatro. Y otro de los de descongelar sustituye al que no se ha mirado.
  await a.goto("about:blank");
  await entregar(descongelar(manana));
  await entregar(PESAJE);
  await expect.poll(ensenados, { timeout: LLEGA_EN }).toEqual([2, "¿Algo que descongelar?|aviso-descongelar", "Toca pesarse|recordatorio-pesaje"]);
  await entregar(descongelar(manana));
  await a.waitForTimeout(1500); // el repetido, si saliera, lo haría justo después
  expect(await ensenados()).toEqual([3, "Toca pesarse|recordatorio-pesaje", "¿Algo que descongelar?|aviso-descongelar"]);

  // 2. Se pulsa el de descongelar con la app cerrada: se abre en el menú, en mañana, y el aviso se va.
  const direccion = await tocar("aviso-descongelar");
  expect(direccion).toBe(`./index.html#aviso=aviso-descongelar&dia=${manana}`);
  expect(await ensenados()).toEqual([3, "Toca pesarse|recordatorio-pesaje"]);
  await a.goto(APP + new URL(direccion, baseURL).hash);
  await enLaApp(a);
  await expect(elDia(a, manana)).toHaveAttribute("aria-pressed", "true");
  // La dirección queda limpia: al recargar, el menú se abre en hoy, como siempre.
  expect(new URL(a.url()).search + new URL(a.url()).hash).toBe("?emulador=1");
  await a.reload();
  await enLaApp(a);
  await icono(a, "Menú de hoy").click();
  await expect(elDia(a, hoyEnEspana())).toHaveAttribute("aria-pressed", "true");

  // 3. Con la app abierta en un entreno, el de pesaje la pone delante, en el peso. El entreno sigue en su pastilla.
  await irA(a, "Entrenar");
  await boton(a, "Lista").click(); // una cuenta nueva lo abre en el dibujo del gimnasio
  await boton(a, "Empezar entreno vacío").click();
  await expect(boton(a, "Terminar")).toBeVisible();
  expect(await tocar("recordatorio-pesaje")).toBeNull();
  await expect(boton(a, "Terminar")).toHaveCount(0);
  await enPeso(a);
  await expect(a.getByRole("button", { name: /^Volver al entreno/ })).toBeVisible();

  // 4. Con el menú abierto en otro día, el de descongelar lo lleva a mañana.
  await irA(a, "Menú completo");
  await expect(elDia(a, hoyEnEspana())).toHaveAttribute("aria-pressed", "true");
  await llegaYSeToca(descongelar(manana));
  await expect(elDia(a, manana)).toHaveAttribute("aria-pressed", "true");
  // Y uno de hace días, que ya no tiene un mañana que enseñar, a hoy.
  await llegaYSeToca(descongelar(masDias(hoyEnEspana(), -2)));
  await expect(elDia(a, hoyEnEspana())).toHaveAttribute("aria-pressed", "true");

  await aparatos.comprobarAlFinal();
});

test("Un aviso pulsado con algo a medio escribir espera a que se cierre, y no se pierde nada", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  await conMenu(a, cuenta);
  await dejarListaSinConexion(a);
  const { llegaYSeToca } = await conAvisos(A, a);
  // Un momento con el aviso pulsado y lo de siempre en pantalla: si fuera a cambiar, ya lo habría hecho.
  const sigueAhi = async (algo) => { await a.waitForTimeout(700); await algo(); };

  // 1. Mirar una comida no es tener nada a medias: se va al momento.
  await irA(a, "Menú completo");
  await filaComida(a, "Comida").click();
  await llegaYSeToca(PESAJE);
  await enPeso(a);
  //    Con el buscador de apps abierto, tampoco: se va con él, y no se queda tapando la pantalla ni vuelve al volver al inicio.
  const buscador = a.getByRole("dialog", { name: "Buscar en la app", exact: true });
  await casita(a).click();
  await boton(a, "Buscar en la app").press("Enter");
  await buscador.getByRole("searchbox").fill("compra");
  await llegaYSeToca(PESAJE);
  await enPeso(a);
  await expect(buscador).toHaveCount(0);
  await casita(a).click();
  await expect(icono(a, "FitDraft")).toBeVisible();
  await expect(buscador).toHaveCount(0);

  // 2. «Cambié algo» sin guardar: espera, y va al cancelarlo.
  await irA(a, "Menú completo");
  await filaComida(a, "Comida").click();
  await boton(a, "Cambié algo").click();
  await boton(a, "No lo comí").first().click();
  await llegaYSeToca(PESAJE);
  await sigueAhi(() => expect(boton(a, "Sí lo comí")).toBeVisible());
  await boton(a, "Cancelar").click();
  await enPeso(a);

  // 3. Un alimento nuevo (una ventana que no es de ninguna pantalla): se guarda, y entonces va.
  await irA(a, "Catálogo");
  await boton(a, "Nuevo alimento").click();
  const nombre = a.getByPlaceholder("Ej: Pechuga de pollo (cruda)");
  await nombre.fill("Con aviso");
  await campo(a, /^calorías \(kcal\)$/i).fill("100");
  await llegaYSeToca(PESAJE);
  await sigueAhi(() => expect(nombre).toHaveValue("Con aviso"));
  await boton(a, "Guardar").click();
  await enPeso(a);
  await expect(nombre).toHaveCount(0);

  // 4. Una rutina nueva, que es una pantalla entera: con el nombre puesto, espera; al salir de ella, va.
  await irA(a, "Rutinas");
  await boton(a, "Nueva rutina").click();
  const rutina = a.getByPlaceholder("Ej.: Torso");
  await rutina.fill("Pierna");
  await llegaYSeToca(PESAJE);
  await sigueAhi(() => expect(rutina).toHaveValue("Pierna"));
  await rutina.fill(""); // como estaba al abrirla: ya no hay nada que perder
  await enPeso(a);

  // Lo mismo si llega por la «#» de la dirección. Una vez atendido no vuelve, aunque se pase otra vez por la entrada que creó en la historia (la
  // tercera: la rutina era la segunda pantalla).
  await irA(a, "Rutinas");
  await boton(a, "Nueva rutina").click();
  await rutina.fill("Pierna");
  await a.evaluate(() => { window.location.hash = "aviso=recordatorio-pesaje&dia="; });
  await sigueAhi(() => expect(rutina).toHaveValue("Pierna"));
  await rutina.fill("");
  await enPeso(a);
  await irA(a, "Platos");
  await a.getByRole("button", { name: /^Macros/ }).click();
  await a.getByRole("button", { name: /^Proteínas/ }).click();
  await sigueAhi(() => expect(boton(a, "← Macros")).toBeVisible());

  // Ir a irse a otra pantalla y quedarse («Seguir aquí») no lo olvida: al guardar, va.
  await irA(a, "Rutinas");
  await boton(a, "Nueva rutina").click();
  await rutina.fill("Pierna");
  await llegaYSeToca(PESAJE);
  await rutina.blur(); // la barra se esconde mientras se escribe
  await boton(a, "Ejercicios").click();
  await boton(a, "Seguir aquí").click();
  await boton(a, "Guardar").click();
  await enPeso(a);

  // Si es la persona quien se va a otra pantalla, manda ella: el aviso se olvida.
  await irA(a, "Rutinas");
  await boton(a, "Nueva rutina").click();
  await rutina.fill("Pierna");
  await llegaYSeToca(PESAJE);
  await rutina.blur();
  await boton(a, "Ejercicios").click();
  await salirSinGuardar(a);
  await sigueAhi(() => expect(boton(a, "Ejercicios")).toHaveAttribute("aria-current", "page"));

  // El perfil, que sigue en pantalla después de guardar: espera con un cambio sin guardar, y va al guardarlo.
  await irA(a, "Tus datos");
  const altura = campo(a, /^altura/i);
  await altura.fill("171");
  await llegaYSeToca(PESAJE);
  await sigueAhi(() => expect(altura).toHaveValue("171"));
  await boton(a, "Guardar cambios").click();
  await enPeso(a);

  // 5. Terminar un entreno, con la nota escrita. Al volver al entreno, va a Peso, y el entreno queda en su pastilla.
  await irA(a, "Entrenar");
  await boton(a, "Lista").click();
  await boton(a, "Empezar entreno vacío").click();
  await boton(a, "Terminar").click();
  const nota = a.getByPlaceholder(/^Cómo te has sentido/);
  await nota.fill("Bien");
  await llegaYSeToca(PESAJE);
  await sigueAhi(() => expect(nota).toHaveValue("Bien"));
  await boton(a, "Volver").click();
  await enPeso(a);
  const pastilla = a.getByRole("button", { name: /^Volver al entreno/ });
  await expect(pastilla).toBeVisible();
  //    Y si se guarda, también: el aviso manda sobre el detalle del entreno, que se abriría a la vez.
  await irA(a, "Historial");
  await pastilla.click();
  await boton(a, "Añadir ejercicio").click();
  if (await boton(a, "Buscar").isVisible()) await boton(a, "Buscar").click();
  await a.getByRole("button", { name: /^Press de banca con barra/ }).first().click();
  await boton(a, "Añadir (1)").click();
  await a.getByLabel("kg · 1").fill("60");
  await a.getByLabel("reps · 1").fill("8");
  await a.getByRole("button", { name: "Marcar serie como hecha" }).first().click();
  await boton(a, "Terminar").first().click();
  await nota.fill("Bien");
  await llegaYSeToca(PESAJE);
  await sigueAhi(() => expect(nota).toHaveValue("Bien"));
  await boton(a, "Guardar entreno").click();
  await enPeso(a);
  await sigueAhi(() => enPeso(a));
  await expect(pastilla).toHaveCount(0);

  await aparatos.comprobarAlFinal();
});

test("Un aviso pulsado con la app cargando o sin sesión no se pierde", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  await dejarListaSinConexion(a);
  const { llegaYSeToca } = await conAvisos(A, a);

  // 1. Recién recargada: la página está leída, pero la app aún no se ha montado.
  await a.reload({ waitUntil: "domcontentloaded" });
  await expect(a.getByRole("banner")).toHaveCount(0);
  await llegaYSeToca(PESAJE);
  await enPeso(a);

  // 2. En la pantalla de entrar: al entrar, a su pantalla. Una sola vez: al recargar, la app se abre en el inicio.
  await irAAjuste(a, "Mi cuenta");
  await boton(a, "Cerrar sesión").click();
  await boton(a, "Cerrar sesión").last().click();
  await expect(boton(a, "Iniciar sesión")).toBeVisible({ timeout: LLEGA_EN });
  await llegaYSeToca(PESAJE);
  await boton(a, "Iniciar sesión").click();
  await a.getByPlaceholder("Email").fill(cuenta.email);
  await a.getByPlaceholder("Contraseña").fill(cuenta.clave);
  await boton(a, "Iniciar sesión").click();
  await enPeso(a);
  await a.reload();
  await enLaApp(a);
  await expect(icono(a, "FitDraft")).toBeVisible();

  await aparatos.comprobarAlFinal();
});
