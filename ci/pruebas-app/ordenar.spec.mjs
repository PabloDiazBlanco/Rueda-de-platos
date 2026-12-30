// Ordenar los iconos del inicio (ui/estado/ordenar.js y ui/inicio/arrastre.js; documentacion/navegacion.md): tocando, arrastrando y solo con el teclado; los
// accesos directos, las ventanas y la barra; y dos aparatos a la vez. Lo fino de los gestos, en ordenar-gestos.spec.mjs; en qué página se queda, en ordenar-paginas.spec.mjs; las cuentas de cada movimiento, en validacion/ordenar-pruebas.js.
import {
  test, expect, cuentaEnDosAparatos, cuentaNueva, dejarListaSinConexion, enLaApp, irAAjuste, casita, boton,
  leerClave, escribirClave, pendientesEnLaCola, DATOS, LLEGA_EN, ERRORES_SIN_CONEXION, MUNECO_DE_SERIE,
} from "./ayudas-app.mjs";
import {
  LISTO, HUECO, ACCESO, VENTANA, CARPETAS_NO, titulo, copias, elegidos, ordenando, sinOrdenar, empezar, dice, sonLasPaginas, orden, seGuarda, ponerOrden, nadaPendiente, centro,
} from "./ayudas-ordenar.mjs";
import {
  MOVIL, ESTRECHO, DE_SERIE, BARRA_DE_SERIE, LOS_25, abrir, icono, enLaBarra, losDeLaBarra, punto, puntos, iconosPorPagina, cuantosPorPagina, seVeLaDe, ponerUnDedo, pellizcar,
} from "./ayudas-ventanas.mjs";

// Dónde está y cuánto mide todo lo que no puede moverse al empezar a ordenar.
const sitios = (a) => a.evaluate(() => [...document.querySelectorAll("header, .pista-inicio, nav, .pista-inicio [data-icono]")].map((e) => {
  const { x, y, width, height } = e.getBoundingClientRect();
  return [e.dataset.icono || e.tagName, x, y, width, height].join(" ");
}));

test("Tocando: se entra desde Ajustes sin que nada se mueva, se cambian de sitio, van a otra página y a la barra, se ponen y se quitan accesos, y sigue al recargar", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaNueva(aparatos, MOVIL);

  // 1. Quien no ha entrado en Ajustes no ve nada de esto. Entrar, mirar y salir no mueve ni escribe nada: con «Listo», con «atrás» y con Escape.
  await expect(a.getByRole("main")).not.toContainText(/ordenar|añadir|ventana|acceso|listo/i);
  await nadaPendiente(a);
  const deAntes = await leerClave(cuenta.uid, DATOS);
  const quietos = await sitios(a);
  //    El foco se queda en el icono; con «Listo», que ya no está, pasa al título.
  for (const [salir, conElFoco] of [[() => boton(a, LISTO).click(), titulo(a)], [() => a.goBack(), icono(a, "premium")], [() => a.keyboard.press("Escape"), icono(a, "premium")]]) {
    await empezar(a);
    expect(await sitios(a)).toEqual(quietos);
    await icono(a, "premium").click();
    await expect(boton(a, "Mover Premium, 6 de 8")).toHaveAttribute("aria-pressed", "true");
    await salir();
    await sinOrdenar(a);
    await expect(titulo(a)).toHaveText("FoodDraft");
    await expect(conElFoco).toBeFocused();
  }
  await a.waitForTimeout(3000); // lo que se comprueba es que no salga nada
  expect(await pendientesEnLaCola(a)).toEqual([]);
  expect(await leerClave(cuenta.uid, DATOS)).toEqual(deAntes);

  // 2. Tocar uno y luego otro: se cambian. Tocar dos veces el mismo no hace nada, y ordenando ninguno se abre.
  await empezar(a);
  await icono(a, "nutricion").click();
  await icono(a, "nutricion").click();
  await expect(icono(a, "nutricion")).toHaveAttribute("aria-pressed", "false");
  await icono(a, "nutricion").click();
  await boton(a, "Poner aquí, en el sitio de Premium, 6 de 8").click();
  await sonLasPaginas(a, "premium fitdraft cuerpo informes periodo nutricion a-menu-hoy a-empezar-entreno");
  await dice(a, "Nutrición está ahora donde estaba Premium.");
  await seGuarda(cuenta, ["premium fitdraft cuerpo informes periodo nutricion a-menu-hoy a-empezar-entreno"], BARRA_DE_SERIE);

  // 3. La barra. Con hueco, se añade; una carpeta no va, ni al hueco ni por otro; sin elegir ninguno se dice qué hacer; y llena, se cambian.
  await boton(a, HUECO).click();
  await dice(a, "Toca antes el icono que quieras poner aquí.");
  await icono(a, "premium").click();
  await boton(a, HUECO).click();
  await expect.poll(() => losDeLaBarra(a)).toBe("perfil avatar ajustes ayuda premium");
  await expect(boton(a, HUECO)).toHaveCount(0);
  await icono(a, "cuerpo").click();
  await enLaBarra(a, "ayuda").click();
  await dice(a, CARPETAS_NO);
  await icono(a, "periodo").click();
  await enLaBarra(a, "perfil").click();
  await expect.poll(() => losDeLaBarra(a)).toBe("periodo avatar ajustes ayuda premium");
  await sonLasPaginas(a, "fitdraft cuerpo informes perfil nutricion a-menu-hoy a-empezar-entreno");

  // 4. Una ventana nueva y un acceso directo, que sale en ella. Los que ya están no se ofrecen.
  await boton(a, VENTANA).click();
  await dice(a, "Ventana nueva. Trae aquí los iconos que quieras.");
  await boton(a, ACCESO).click();
  const hoja = a.getByRole("dialog");
  await expect(hoja.getByRole("button", { name: "Menú de hoy" })).toHaveCount(0);
  await expect(hoja.getByRole("listitem").or(hoja.locator("div > button:not([aria-label])"))).toHaveCount(9);
  await boton(a, "Apuntar mi peso").click();
  await sonLasPaginas(a, "fitdraft cuerpo informes perfil nutricion a-menu-hoy a-empezar-entreno", "a-peso");
  await expect(icono(a, "a-peso")).toBeFocused();
  //    Con uno elegido, un punto lo lleva a esa página. Quitar un acceso no quita nada más, y se puede volver a poner.
  await punto(a, 1, 2).click();
  await seVeLaDe(a, "cuerpo");
  await icono(a, "cuerpo").click();
  await boton(a, "Llevar a la página 2 de 2").click();
  await sonLasPaginas(a, "fitdraft informes perfil nutricion a-menu-hoy a-empezar-entreno", "a-peso cuerpo");
  await seVeLaDe(a, "cuerpo");
  await punto(a, 1, 2).click();
  await boton(a, "Quitar Menú de hoy").click();
  await dice(a, "Menú de hoy ya no está en el inicio.");
  await expect(icono(a, "a-empezar-entreno")).toBeFocused();
  await expect(boton(a, "Quitar FitDraft")).toHaveCount(0);

  // 5. Al recargar, todo sigue así, y cada icono abre lo suyo.
  const [primera, segunda, barra] = ["fitdraft informes perfil nutricion a-empezar-entreno", "a-peso cuerpo", "periodo avatar ajustes ayuda premium"];
  await seGuarda(cuenta, [primera, segunda], barra);
  await a.reload();
  await enLaApp(a);
  await sinOrdenar(a);
  await sonLasPaginas(a, primera, segunda);
  expect(await losDeLaBarra(a)).toBe(barra);
  await enLaBarra(a, "periodo").click();
  await expect(titulo(a)).toHaveText("Período");
  await casita(a).click();
  await icono(a, "perfil").click();
  await expect(titulo(a)).toHaveText("Perfil");

  // 6. La barra nunca se queda vacía, y una ventana que se queda sin iconos desaparece al terminar.
  await empezar(a);
  for (const clave of barra.split(" ").slice(1)) {
    await enLaBarra(a, clave).click();
    await boton(a, "Llevar a la página 1 de 2").click();
  }
  await enLaBarra(a, "periodo").click();
  await boton(a, "Llevar a la página 1 de 2").click();
  await dice(a, "En la barra de abajo tiene que quedar al menos uno.");
  await boton(a, VENTANA).click();
  await expect(punto(a, 3, 3)).toHaveAttribute("aria-current", "true");
  await boton(a, LISTO).click();
  await sonLasPaginas(a, `${primera} avatar ajustes ayuda premium`, segunda);
  expect(await losDeLaBarra(a)).toBe("periodo");

  // 7. Y volver a como estaba.
  await irAAjuste(a, "Pantalla de inicio");
  await boton(a, "Volver a como estaba al principio").click();
  await boton(a, "Sí, volver").click();
  await sonLasPaginas(a, DE_SERIE.join(" "));
  expect(await losDeLaBarra(a)).toBe(BARRA_DE_SERIE);
  await expect.poll(() => orden(cuenta), { timeout: LLEGA_EN }).toBe(null);

  await aparatos.comprobarAlFinal();
});

test("Con el dedo: mantener pulsado empieza a ordenar, y se arrastra a otro sitio, a la barra y a otra ventana; «atrás» a medias lo deja donde estaba", async ({ aparatos }) => {
  const { cuenta, a } = await abrir(aparatos, MOVIL, { isMobile: true, hasTouch: true });
  const dedo = await ponerUnDedo(a);

  // 1. Un toque abre; deslizar, aunque sea despacio, no empieza nada. Mantenerlo quieto sí, y al soltar no abre el icono ni elige nada.
  await dedo.poner(await centro(icono(a, "informes")));
  await a.waitForTimeout(250);
  await dedo.levantar();
  await expect(titulo(a)).toHaveText("Informes");
  await a.goBack();
  const [x, y] = await centro(icono(a, "informes"));
  await dedo.poner([x, y]);
  await dedo.llevar([x, y + 20]);
  await a.waitForTimeout(700);
  await sinOrdenar(a);
  await dedo.levantar();
  await dedo.poner([x, y]);
  await ordenando(a);
  await dedo.levantar();
  await a.waitForTimeout(200);
  await ordenando(a);
  await expect(elegidos(a)).toHaveCount(0);
  expect(await a.evaluate(() => getSelection().toString())).toBe("");
  //    Con dos dedos se amplía la pantalla, también ordenando y encima de un icono, y no se arrastra nada.
  expect(await pellizcar(a, await centro(icono(a, "nutricion")))).toBeGreaterThan(1.2);
  await expect(copias(a)).toHaveCount(0);
  await sonLasPaginas(a, DE_SERIE.join(" "));

  // 2. A otro sitio. Hasta soltarlo se ve cómo quedaría, y no se guarda.
  const llevar = async (de, hasta) => {
    await dedo.poner(await centro(de));
    await a.waitForTimeout(60);
    await dedo.llevar(Array.isArray(hasta) ? hasta : await centro(hasta));
  };
  await llevar(icono(a, "informes"), icono(a, "nutricion"));
  await sonLasPaginas(a, "informes nutricion fitdraft cuerpo periodo premium a-menu-hoy a-empezar-entreno");
  await expect(copias(a)).toHaveCount(1);
  expect(await pendientesEnLaCola(a)).toEqual([]);
  expect(await orden(cuenta)).toBeFalsy();
  await dedo.levantar();
  await expect(copias(a)).toHaveCount(0);
  await dice(a, "Informes está ahora en el sitio 1 de 8.");
  await seGuarda(cuenta, ["informes nutricion fitdraft cuerpo periodo premium a-menu-hoy a-empezar-entreno"], BARRA_DE_SERIE);

  // 3. «Atrás» con el icono en el dedo lo deja donde estaba, y se sigue ordenando. Lo que haga después ese dedo ya no cuenta.
  await llevar(icono(a, "premium"), icono(a, "informes"));
  await sonLasPaginas(a, "premium informes nutricion fitdraft cuerpo periodo a-menu-hoy a-empezar-entreno");
  await a.goBack();
  await sonLasPaginas(a, "informes nutricion fitdraft cuerpo periodo premium a-menu-hoy a-empezar-entreno");
  await expect(copias(a)).toHaveCount(0);
  await dedo.llevar([60, 300]);
  await dedo.levantar();
  await ordenando(a);

  // 4. A la barra, y una carpeta, que vuelve a su sitio.
  await llevar(icono(a, "premium"), enLaBarra(a, "ajustes"));
  await dedo.levantar();
  await expect.poll(() => losDeLaBarra(a)).toBe("perfil avatar premium ajustes ayuda");
  await llevar(icono(a, "cuerpo"), enLaBarra(a, "ajustes"));
  await dedo.levantar();
  await dice(a, CARPETAS_NO);
  await sonLasPaginas(a, "informes nutricion fitdraft cuerpo periodo a-menu-hoy a-empezar-entreno");

  // 5. En el borde pasa a otra ventana, que se hace si no la hay; y por el otro lado, vuelve.
  await llevar(icono(a, "periodo"), [370, 350]);
  await sonLasPaginas(a, "informes nutricion fitdraft cuerpo a-menu-hoy a-empezar-entreno", "periodo");
  await dedo.llevar([200, 350]);
  await dedo.levantar();
  await seGuarda(cuenta, ["informes nutricion fitdraft cuerpo a-menu-hoy a-empezar-entreno", "periodo"], "perfil avatar premium ajustes ayuda");
  await seVeLaDe(a, "periodo");
  await llevar(icono(a, "periodo"), [5, 350]);
  await seVeLaDe(a, "nutricion");
  await dedo.llevar(await centro(icono(a, "nutricion")));
  await dedo.levantar();
  await sonLasPaginas(a, "informes periodo nutricion fitdraft cuerpo a-menu-hoy a-empezar-entreno");
  await a.goBack();
  await sinOrdenar(a);

  // 6. Mantener y arrastrar de un tirón.
  await dedo.poner(await centro(icono(a, "a-menu-hoy")));
  await ordenando(a);
  await dedo.llevar(await centro(icono(a, "informes")));
  await dedo.levantar();
  await seGuarda(cuenta, ["a-menu-hoy informes periodo nutricion fitdraft cuerpo a-empezar-entreno"], "perfil avatar premium ajustes ayuda");

  await aparatos.comprobarAlFinal();
});

test("Con el ratón también se arrastra; el botón derecho no ordena; y con la barra llena, el que se suelta encima de otro se cambia por él", async ({ aparatos }) => {
  const { cuenta, a } = await abrir(aparatos, { width: 1280, height: 800 });
  const sobre = async (pieza, opciones) => a.mouse.move(...await centro(pieza), opciones);

  await sobre(icono(a, "informes"));
  await a.mouse.down({ button: "right" });
  await a.waitForTimeout(700);
  await a.mouse.up({ button: "right" });
  await sinOrdenar(a);
  await a.mouse.down();
  await ordenando(a);
  await a.mouse.up();
  await expect(titulo(a)).toHaveText("FoodDraft");

  const llevar = async (de, hasta) => {
    await sobre(de);
    await a.mouse.down();
    await sobre(hasta, { steps: 8 });
    await a.mouse.up();
  };
  await llevar(icono(a, "informes"), boton(a, HUECO));
  await llevar(icono(a, "premium"), enLaBarra(a, "perfil"));
  await expect.poll(() => losDeLaBarra(a)).toBe("premium avatar ajustes ayuda informes");
  await llevar(icono(a, "periodo"), enLaBarra(a, "ajustes"));
  await expect.poll(() => losDeLaBarra(a)).toBe("premium avatar periodo ayuda informes");
  await sonLasPaginas(a, "nutricion fitdraft cuerpo ajustes perfil a-menu-hoy a-empezar-entreno");
  await expect(icono(a, "ajustes")).toHaveAttribute("aria-pressed", "false"); // el clic de soltar no es de nadie
  // De la barra a la rejilla.
  await llevar(enLaBarra(a, "informes"), icono(a, "nutricion"));
  await seGuarda(cuenta, ["informes nutricion fitdraft cuerpo ajustes perfil a-menu-hoy a-empezar-entreno"], "premium avatar periodo ayuda");

  await aparatos.comprobarAlFinal();
});

test("Solo con el teclado: se empieza, se mueve a otra página y a la barra, se añade y se quita, y el foco va siempre con el icono", async ({ aparatos }) => {
  const { cuenta, a, poner } = await abrir(aparatos, ESTRECHO);
  await poner(LOS_25);
  await expect.poll(() => cuantosPorPagina(a)).toBe("12 12 1");
  const pulsar = async (pieza) => { await pieza.focus(); await a.keyboard.press("Enter"); };

  await irAAjuste(a, "Pantalla de inicio");
  await pulsar(boton(a, "Ordenar los iconos"));
  await ordenando(a);
  await expect(titulo(a)).toBeFocused();

  // 1. Del título, el tabulador va a «Listo» y a los iconos. A la última página, y con él se va el foco.
  await a.keyboard.press("Tab");
  await expect(boton(a, LISTO)).toBeFocused();
  await a.keyboard.press("Tab");
  await expect(icono(a, "nutricion")).toBeFocused();
  await a.keyboard.press("Space");
  await expect(boton(a, "Mover Nutrición, 1 de 12")).toHaveAttribute("aria-pressed", "true");
  await pulsar(boton(a, "Llevar a la página 3 de 3"));
  await dice(a, "Nutrición está ahora en la página 3, sitio 1 de 1."); // detrás del último: al irse ella de la 1, todos han corrido un sitio
  await expect(icono(a, "nutricion")).toBeFocused();
  await seVeLaDe(a, "nutricion");

  // 2. A la barra, y quitar un acceso, que deja el foco en el de al lado.
  await pulsar(icono(a, "premium"));
  await pulsar(boton(a, HUECO));
  await expect(enLaBarra(a, "premium")).toBeFocused();
  await pulsar(a.locator('[data-celda="a-menu-hoy"]').getByRole("button", { name: /^Quitar/ }));
  await expect(icono(a, "a-empezar-entreno")).toBeFocused();

  // 3. La hoja: el foco entra en ella; Escape la cierra a ella sola, y vuelve al botón.
  await pulsar(boton(a, ACCESO));
  await a.keyboard.press("Tab");
  await expect(a.getByRole("dialog").getByRole("button", { name: "Menú de hoy", exact: true })).toBeFocused();
  await a.keyboard.press("Escape");
  await expect(a.getByRole("dialog")).toHaveCount(0);
  await ordenando(a);
  await expect(boton(a, ACCESO)).toBeFocused();
  await a.keyboard.press("Enter");
  await a.keyboard.press("Tab");
  await a.keyboard.press("Enter");
  await expect(icono(a, "a-menu-hoy")).toBeFocused();
  await a.keyboard.press("Escape");
  await sinOrdenar(a);
  await expect(icono(a, "a-menu-hoy")).toBeFocused();
  await expect.poll(async () => (await orden(cuenta)).barra, { timeout: LLEGA_EN }).toEqual(["perfil", "avatar", "ajustes", "ayuda", "premium"]);
  expect((await orden(cuenta)).ventanas.flat().toSorted()).toEqual(LOS_25.filter((clave) => clave !== "premium").toSorted());

  await aparatos.comprobarAlFinal();
});

test("Dos aparatos: el fondo en uno y el orden en el otro se quedan los dos; si llega un orden a mitad de arrastrar, se mueve sobre el nuevo; y «Volver a como estaba» gana a un orden de antes", async ({ aparatos }) => {
  const { cuenta, A, a, b } = await cuentaEnDosAparatos(aparatos);
  const cambiar = async (pagina, uno, otro) => { await icono(pagina, uno).click(); await icono(pagina, otro).click(); };

  // 1. Uno sin conexión mueve los iconos; el otro cambia el fondo. Al volver la red, las dos cosas en los dos.
  await dejarListaSinConexion(a);
  await A.conConexion(false);
  await empezar(a);
  await cambiar(a, "premium", "nutricion");
  await boton(a, LISTO).click();
  const cambiados = "premium fitdraft cuerpo informes periodo nutricion a-menu-hoy a-empezar-entreno";
  await sonLasPaginas(a, cambiados);
  await irAAjuste(b, "Pantalla de inicio");
  await boton(b, /^Fondo/).click();
  await boton(b, "Menta").click();
  await casita(b).click();
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS)).apariencia, { timeout: LLEGA_EN }).toEqual({ aspecto: MUNECO_DE_SERIE, fondo: { cual: "menta", dibujos: true } });
  await A.conConexion(true);
  for (const pagina of [a, b]) await expect.poll(() => iconosPorPagina(pagina), { timeout: LLEGA_EN }).toEqual([cambiados]);
  const deUna = [cambiados.split(" ")];
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS)).apariencia, { timeout: LLEGA_EN })
    .toEqual({ aspecto: MUNECO_DE_SERIE, fondo: { cual: "menta", dibujos: true }, orden: { ventanas: deUna, barra: BARRA_DE_SERIE.split(" ") } });

  // 2. Con un icono en la mano llega el orden del otro aparato: se queda en la mano, y al soltarlo se mueve sobre el nuevo.
  await empezar(a);
  await a.mouse.move(...await centro(icono(a, "periodo")));
  await a.mouse.down();
  await a.mouse.move(...await centro(icono(a, "premium")), { steps: 6 });
  await sonLasPaginas(a, "periodo premium fitdraft cuerpo informes nutricion a-menu-hoy a-empezar-entreno");
  await empezar(b);
  await cambiar(b, "informes", "nutricion");
  await expect.poll(() => iconosPorPagina(a), { timeout: LLEGA_EN }).toEqual(["periodo premium fitdraft cuerpo nutricion informes a-menu-hoy a-empezar-entreno"]);
  await expect(copias(a)).toHaveCount(1);
  await a.mouse.up();
  const losDos = "periodo premium fitdraft cuerpo nutricion informes a-menu-hoy a-empezar-entreno";
  for (const pagina of [a, b]) await expect.poll(() => iconosPorPagina(pagina), { timeout: LLEGA_EN }).toEqual([losDos]);
  await ordenando(b); // y al otro no le saca de ordenar

  // 3. Sin conexión se mueven los iconos; después, el otro vuelve a como estaba. Al recuperar la red, de serie en los dos.
  await A.conConexion(false);
  await cambiar(a, "premium", "periodo");
  for (const pagina of [a, b]) await boton(pagina, LISTO).click();
  await irAAjuste(b, "Pantalla de inicio");
  await boton(b, "Volver a como estaba al principio").click();
  await boton(b, "Sí, volver").click();
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS)).apariencia, { timeout: LLEGA_EN }).toEqual({ aspecto: MUNECO_DE_SERIE, orden: null, fondo: null });
  await A.conConexion(true);
  await nadaPendiente(a);
  for (const pagina of [a, b]) await expect.poll(() => iconosPorPagina(pagina), { timeout: LLEGA_EN }).toEqual([DE_SERIE.join(" ")]);
  expect((await leerClave(cuenta.uid, DATOS)).apariencia).toEqual({ aspecto: MUNECO_DE_SERIE, orden: null, fondo: null });

  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});

test("Ordenando, a 320 px y en los cinco idiomas, nada cambia de alto, nada se sale y todo se toca en 44 px, también con muchas páginas", async ({ aparatos }) => {
  const { cuenta, a, poner } = await abrir(aparatos, ESTRECHO);
  const [LISTOS, malos] = [["Listo", "Done", "Fet", "Feito", "Eginda"], []];
  await poner(LOS_25.slice(0, 9), LOS_25.slice(9, 18), LOS_25.slice(18));
  await expect.poll(() => cuantosPorPagina(a)).toBe("9 9 7");
  for (const idioma of ["es", "en", "ca", "gl", "eu"]) {
    const datos = await leerClave(cuenta.uid, DATOS);
    await escribirClave(cuenta.uid, DATOS, { ...datos, perfil: { ...datos.perfil, idioma } });
    await expect.poll(() => a.evaluate(() => document.documentElement.lang), { timeout: LLEGA_EN }).toBe(idioma);
    await expect(a.locator("main [data-icono]")).toHaveCount(25);
    const antes = await sitios(a);
    const [x, y] = await centro(icono(a, "nutricion"));
    await a.mouse.move(x, y);
    await a.mouse.down();
    await expect(a.locator("[data-orden]").first()).toBeVisible();
    await a.mouse.up();
    expect(await sitios(a), idioma).toEqual(antes);
    malos.push(...(await a.evaluate(() => [...document.querySelectorAll("header button, main button, nav button")].flatMap((e) => {
      const { left, right, height, width } = e.getBoundingClientRect();
      const pagina = e.closest("[data-pagina]");
      if (pagina && pagina.dataset.pagina !== "0") return [];
      const texto = document.createRange();
      texto.selectNodeContents(e.closest("nav") ? e.lastElementChild : e);
      const seSale = !e.closest(".pista-inicio + div") && [...texto.getClientRects()].some((r) => r.left < left - 1 || r.right > right + 1);
      return [height < 44 && "bajo", width < 44 && "estrecho", (seSale || left < -1 || right > window.innerWidth + 1) && "se sale"].filter(Boolean).map((mal) => `${e.getAttribute("aria-label") || e.textContent}: ${mal}`);
    }))).map((mal) => `${idioma}, ${mal}`));
    await boton(a, LISTOS.shift()).click();
    await sinOrdenar(a);
  }
  expect(malos).toEqual([]);
  await aparatos.comprobarAlFinal();
});

test("Hasta cinco ventanas, y con la página que no cabe se pasa con flechas", async ({ aparatos }) => {
  const { a } = await abrir(aparatos, ESTRECHO);
  await empezar(a, VENTANA); // desde Ajustes: entra ya con una nueva
  await expect(punto(a, 2, 2)).toHaveAttribute("aria-current", "true");
  for (let n = 3; n <= 5; n++) await boton(a, VENTANA).click();
  await expect(puntos(a)).toContainText("5 de 5");
  await expect(boton(a, VENTANA)).toHaveCount(0);
  await boton(a, LISTO).click();
  await sonLasPaginas(a, DE_SERIE.join(" "));
  await empezar(a, ACCESO); // y con la lista abierta
  await expect(a.getByRole("dialog")).toBeVisible();
  await aparatos.comprobarAlFinal();
});

test("Con cualquier letra, los nombres de la barra no se montan ni se parten si caben, tampoco «Poner aquí»; y al empezar a ordenar no crece", async ({ aparatos }) => {
  const { cuenta, a } = await abrir(aparatos, ESTRECHO, { isMobile: true, hasTouch: true });
  const malos = [];
  // De una barra: lo que mide y cada nombre, desde dónde hasta dónde y en cuántas líneas. Lo que «Poner aquí» se recorta no se ve, y no cuenta.
  const medir = () => a.evaluate(() => ({
    alto: Math.round(document.querySelector("nav").getBoundingClientRect().height),
    nombres: [...document.querySelectorAll("nav button:is([data-icono], [data-hueco])")].map(({ lastElementChild: nombre }) => {
      const texto = document.createRange();
      texto.selectNodeContents(nombre);
      const [{ left, right }, caja] = [texto.getBoundingClientRect(), nombre.getBoundingClientRect()];
      const seRecorta = getComputedStyle(nombre).overflowX === "clip";
      return {
        que: nombre.textContent, lineas: new Set([...texto.getClientRects()].map((r) => Math.round(r.top))).size, seSale: !seRecorta && right - left > caja.width + 1,
        left: seRecorta ? Math.max(left, caja.left) : left, right: seRecorta ? Math.min(right, caja.right) : right,
      };
    }),
  }));
  const TAMANOS = [ESTRECHO, MOVIL].flatMap((tamano) => [100, 130, 160].map((letra) => [tamano, letra]));
  const conCadaLetra = async () => {
    const medidas = [];
    for (const [tamano, letra] of TAMANOS) {
      await a.setViewportSize(tamano);
      const estilo = await a.addStyleTag({ content: `html { -webkit-text-size-adjust: ${letra}% !important; text-size-adjust: ${letra}% !important; }` });
      medidas.push(await medir());
      await estilo.evaluate((e) => e.remove());
    }
    await a.setViewportSize(ESTRECHO);
    return medidas;
  };
  for (const idioma of ["es", "en", "ca", "gl", "eu"]) {
    for (const barra of ["a-empezar-entreno a-peso a-sueno a-compra a-rutinas", "premium informes a-pasos perfil", BARRA_DE_SERIE]) {
      await ponerOrden(cuenta, a, [[...DE_SERIE, "avatar", "ajustes", "ayuda", "perfil"].filter((clave) => !barra.split(" ").includes(clave)).join(" ")], barra, { idioma });
      await expect.poll(() => a.evaluate(() => document.documentElement.lang), { timeout: LLEGA_EN }).toBe(idioma);
      const quieta = await conCadaLetra();
      await a.mouse.move(...await centro(icono(a, "nutricion")));
      await a.mouse.down();
      await expect(a.locator("[data-orden]").first()).toBeVisible();
      await a.mouse.up();
      const ordenandola = await conCadaLetra();
      await a.keyboard.press("Escape");
      await sinOrdenar(a);
      TAMANOS.forEach(([{ width }, letra], n) => {
        const donde = `${idioma}, ${barra}, ${width} px, letra ${letra} %`;
        if (quieta[n].alto !== ordenandola[n].alto) malos.push(`${donde}: al ordenar pasa de ${quieta[n].alto} a ${ordenandola[n].alto}`);
        // En la de siempre, cada nombre en una línea; al 160 %, y en euskera ya al 130 %, los que no caben se parten por su guion, y no por cualquier letra.
        const deSerie = barra === BARRA_DE_SERIE, enUna = deSerie && letra <= (idioma === "eu" ? 100 : 130);
        for (const { nombres } of [quieta[n], ordenandola[n]]) {
          malos.push(...nombres.flatMap(({ que, right, lineas, seSale }, i) => [
            right > (nombres[i + 1] ? nombres[i + 1].left : width) && "se monta", seSale && "se sale de su sitio", enUna && lineas > 1 && "se parte", deSerie && lineas > que.split("\u00AD").length && "se parte por donde no toca",
          ].filter(Boolean).map((mal) => `${donde}: «${que}» ${mal}`)));
        }
      });
    }
  }
  expect(malos).toEqual([]);
  await aparatos.comprobarAlFinal();
});

test("Lo que oye un lector de pantalla: al entrar desde Ajustes, que se está ordenando; y la misma negativa, las veces que haga falta. Con una carpeta que vuelve a su sitio, nada", async ({ aparatos }) => {
  const { a } = await cuentaNueva(aparatos, MOVIL);
  // Un lector solo lee lo que cambia en una caja que ya estaba: se apunta lo que va poniendo, desde que aparece.
  await a.evaluate(() => {
    window.dicho = [];
    new MutationObserver(() => {
      const caja = document.querySelector('.pista-inicio + div > div:last-child [role="status"]');
      const texto = caja ? caja.textContent : null;
      if (texto !== window.dicho.at(-1)) window.dicho.push(texto);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  const dicho = () => a.evaluate(() => window.dicho);
  await empezar(a);
  await expect.poll(dicho).toEqual([null, "", "Ordenando tus iconos"]);

  for (let i = 0; i < 2; i++) {
    await icono(a, "cuerpo").click();
    await boton(a, HUECO).click();
    await dice(a, CARPETAS_NO);
  }
  await expect.poll(async () => (await dicho()).slice(3)).toEqual(["", CARPETAS_NO, "", CARPETAS_NO]);

  // Arrastrándola: si se suelta en la barra, se dice; si se la devuelve derecha a su sitio, no hay nada que decir.
  const llevarla = async (vuelve) => {
    const suyo = await centro(icono(a, "cuerpo"));
    await a.mouse.move(...suyo);
    await a.mouse.down();
    await a.mouse.move(...await centro(enLaBarra(a, "ajustes")), { steps: 6 });
    if (vuelve) await a.mouse.move(...suyo);
    await a.mouse.up();
  };
  await llevarla(true);
  await a.waitForTimeout(400); // lo que se comprueba es que no diga nada
  expect((await dicho()).length).toBe(7);
  await llevarla(false);
  await expect.poll(async () => (await dicho()).slice(7)).toEqual(["", CARPETAS_NO]);
  await sonLasPaginas(a, DE_SERIE.join(" "));
  await aparatos.comprobarAlFinal();
});
