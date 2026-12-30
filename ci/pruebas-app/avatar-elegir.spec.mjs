// Elegir el muñeco en «Tu avatar» (ui/avatar/editor.jsx; documentacion/fitdraft-gimnasio.md, «El muñeco»): se ve en el momento, en el gimnasio, al recargar y en
// el otro aparato; sin conexión y los dos a la vez; el alta no pregunta por él; el de serie, que se guarda con el perfil, cede ante uno elegido; y la pantalla, en
// estrecho, con la letra grande y con el contraste alto. Lo que se guarda en cada caso, en validacion/avatar-elegir-pruebas.js y avatar-estreno-pruebas.js; el
// de quien ya tenía uno, en avatar.spec.mjs.
import {
  test, expect, crearCuentaVerificada, cuentaEnDosAparatos, cuentaNueva, dejarListaSinConexion, enLaApp, entrar, irA, irAAjuste, boton, campo,
  leerClave, escribirClave, pendientesEnLaCola, DATOS, LLEGA_EN, ABRE_EN, ERRORES_SIN_CONEXION, MUNECO_DE_SERIE,
} from "./ayudas-app.mjs";
import { enPantalla, elegido, seVe } from "./ayudas-avatar.mjs";

const aspecto = async (cuenta) => ((await leerClave(cuenta.uid, DATOS)).apariencia || {}).aspecto;
const seGuarda = (cuenta, muneco) => expect.poll(() => aspecto(cuenta), { timeout: LLEGA_EN }).toEqual(muneco);
const tocar = async (pagina, ...nombres) => { for (const nombre of nombres) await boton(pagina, nombre).click(); };

test("Se cambia y se ve en el momento, en el gimnasio, al recargar y en el otro aparato; y si lo cambian los dos, se queda entero el último", async ({ aparatos }) => {
  const { cuenta, A, a, b } = await cuentaEnDosAparatos(aparatos);
  await irA(b, "Entrenar");
  await seVe(enPantalla(b), MUNECO_DE_SERIE);

  // 1. Se llega desde Perfil, y también con su icono. Cada cosa que se toca se ve arriba.
  await irA(a, "Perfil");
  await a.getByRole("button", { name: "Tu avatar Tocar para cambiarlo" }).click();
  await expect(a.getByRole("heading", { level: 1 })).toHaveText("Tu avatar");
  await seVe(elegido(a), MUNECO_DE_SERIE);
  await tocar(a, "Piel", "Piel muy oscura", "Corte", "Moño", "Tipo", "Afro", "Color", "Pelo azul", "Cara", "Barba", "Ropa", "Chaqueta", "Ropa roja");
  const suyo = { piel: "muy-oscura", corte: "mono", tipo: "afro", colorPelo: "azul", cara: ["gafas", "barba"], ropa: "chaqueta", colorRopa: "rojo" };
  await seGuarda(cuenta, suyo);
  await expect(elegido(a)).toHaveAttribute("aria-label", "Tu avatar: Piel muy oscura, Moño, Afro, Pelo azul, Barba, Gafas, Chaqueta, Ropa roja");
  //    La barba es del color del pelo: se quita para contar solo este. En la cara, tocar una puesta la quita.
  await tocar(a, "Cara", "Barba");
  await expect(boton(a, "Barba")).toHaveAttribute("aria-pressed", "false");
  await expect(boton(a, "Gafas")).toHaveAttribute("aria-pressed", "true");
  const sinBarba = { ...suyo, cara: ["gafas"] };
  await seVe(elegido(a), sinBarba);
  await seVe(enPantalla(b), sinBarba); // con el gimnasio abierto, sin tocar nada

  // 2. En el gimnasio, y al recargar.
  await irA(a, "Entrenar");
  await seVe(enPantalla(a), sinBarba);
  await a.reload();
  await enLaApp(a);
  await irA(a, "Entrenar");
  await seVe(enPantalla(a), sinBarba);

  // 3. Sin conexión se cambia igual y espera como un solo cambio. El otro lo había cambiado antes, y no se mezclan: se queda entero el último.
  await dejarListaSinConexion(a);
  await A.conConexion(false);
  await irA(b, "Avatar");
  await tocar(b, "Ropa", "Ropa azul");
  await seGuarda(cuenta, { ...sinBarba, colorRopa: "azul" });
  await irA(a, "Avatar");
  await tocar(a, "Corte", "Cresta", "Color", "Pelo rosa");
  const ultimo = { ...sinBarba, corte: "cresta", colorPelo: "rosa" };
  await seVe(elegido(a), ultimo);
  expect((await pendientesEnLaCola(a)).map((c) => c.op)).toEqual(["editarApariencia"]);
  await A.conConexion(true);
  await seGuarda(cuenta, ultimo);
  await seVe(elegido(a), ultimo);
  await seVe(elegido(b), ultimo);

  // 4. Rapado, el tipo de pelo no sale; pero se queda guardado, y vuelve con otro corte.
  await tocar(a, "Corte", "Rapado");
  await expect(boton(a, "Tipo")).toHaveCount(0);
  await seGuarda(cuenta, { ...ultimo, corte: "rapado" });
  await tocar(a, "Coleta", "Tipo");
  await expect(boton(a, "Afro")).toHaveAttribute("aria-pressed", "true");

  // 5. «Al azar» lo cambia entero, y dice cómo ha quedado a quien no lo ve.
  await seGuarda(cuenta, { ...ultimo, corte: "coleta" });
  await tocar(a, "Al azar");
  await expect(enPantalla(a).getByRole("status")).toHaveText(/^Piel .+, Ropa \S+$/);
  await expect.poll(async () => JSON.stringify(await aspecto(cuenta)), { timeout: LLEGA_EN }).not.toBe(JSON.stringify({ ...ultimo, corte: "coleta" }));

  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});

test("El alta no pregunta por el avatar; y quien la salta sigue con el mismo cuando después crea su perfil, aunque una copia vieja de la app le ponga otro", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  const a = await (await aparatos.abrir("A", { viewport: { width: 375, height: 812 } })).pestana();
  await entrar(a, cuenta);
  await expect(a.getByText("Antes de empezar")).toBeVisible({ timeout: ABRE_EN });
  await a.getByPlaceholder("Ej: 1995").fill("1990");
  await a.getByRole("checkbox", { name: /acepto los términos de uso/ }).check();
  await a.getByRole("checkbox", { name: /datos de salud/ }).check();
  await tocar(a, "Continuar");

  // 1. Los cinco pasos, sin rastro de él. Y al final, saltarla.
  await a.getByPlaceholder("cm").fill("170");
  await a.getByPlaceholder("kg").fill("65");
  for (let paso = 1; paso <= 5; paso++) {
    await expect(a.getByText(`Paso ${paso} de 5`)).toBeVisible();
    await expect(a.locator("body")).not.toContainText(/avatar|muñeco/i);
    await expect(a.locator("[data-cuerpo]")).toHaveCount(0);
    if (paso < 5) await tocar(a, "Siguiente");
  }
  await tocar(a, "Saltar por ahora (no tendré objetivos calculados)");
  await tocar(a, "Vamos allá");
  await enLaApp(a);
  await irA(a, "Entrenar");
  await seVe(enPantalla(a), MUNECO_DE_SERIE);
  await expect.poll(async () => { const datos = await leerClave(cuenta.uid, DATOS); return [!!datos.perfilOnboardingDone, "apariencia" in datos, !!datos.perfil]; }, { timeout: LLEGA_EN }).toEqual([true, false, false]);

  // 2. Crea su perfil en «Tus datos»: con él se guarda el muñeco, y no el campo de antes.
  await irA(a, "Tus datos");
  await a.getByRole("button", { name: "Mujer", exact: true }).click();
  await campo(a, "Año de nacimiento").fill("1990");
  await campo(a, "Altura").fill("170");
  await campo(a, "Peso").fill("65");
  await tocar(a, "Guardar cambios");
  await expect(a.getByText(/^Perfil actualizado/)).toBeVisible();
  await seGuarda(cuenta, MUNECO_DE_SERIE);
  const datos = await leerClave(cuenta.uid, DATOS);
  expect(datos.perfil.sexo).toBe("mujer");
  expect(datos.perfil).not.toHaveProperty("avatar");

  // 3. Lo que hace en otro aparato una copia de la app sin actualizar, en cuanto guarda algo: ponerle el del sexo del perfil.
  await escribirClave(cuenta.uid, DATOS, { ...datos, perfil: { ...datos.perfil, nombre: "Ana", avatar: "mujer" } });
  await irA(a, "Tus datos");
  await expect(campo(a, "Nombre (opcional)")).toHaveValue("Ana", { timeout: LLEGA_EN });
  await irA(a, "Entrenar");
  await seVe(enPantalla(a), MUNECO_DE_SERIE);

  await aparatos.comprobarAlFinal();
});

test("Si se eligió uno en un aparato, crear el perfil en el otro, sin conexión y sin saberlo, no lo cambia por el de serie", async ({ aparatos }) => {
  const { cuenta, A, a, b } = await cuentaEnDosAparatos(aparatos);
  // La cuenta de quien se saltó el alta: sin perfil y sin muñeco guardado.
  const { perfil, objetivos, apariencia, _sellos, ...saltada } = await leerClave(cuenta.uid, DATOS);
  expect([!!perfil, !!objetivos, !!apariencia, !!_sellos, saltada.perfilOnboardingDone]).toEqual([true, true, true, true, true]);
  await escribirClave(cuenta.uid, DATOS, saltada);
  await dejarListaSinConexion(a);
  await irA(a, "Tus datos");
  await expect(campo(a, "Altura")).toHaveValue("", { timeout: LLEGA_EN });
  await A.conConexion(false);

  await irA(b, "Avatar");
  await seVe(elegido(b), MUNECO_DE_SERIE);
  await tocar(b, "Cresta");
  const suyo = { ...MUNECO_DE_SERIE, corte: "cresta" };
  await seGuarda(cuenta, suyo);

  // En A se sigue viendo el de serie, que es el que sale con el perfil.
  await a.getByRole("button", { name: "Mujer", exact: true }).click();
  await campo(a, "Año de nacimiento").fill("1990");
  await campo(a, "Altura").fill("170");
  await campo(a, "Peso").fill("65");
  await tocar(a, "Guardar cambios");
  await expect(a.getByText(/^Perfil actualizado/)).toBeVisible();
  await irA(a, "Avatar");
  await seVe(elegido(a), MUNECO_DE_SERIE);
  expect((await pendientesEnLaCola(a)).map((c) => c.op)).toEqual(["editarPerfil", "estrenarAspecto"]);

  await A.conConexion(true);
  await expect.poll(async () => ((await leerClave(cuenta.uid, DATOS)).perfil || {}).altura, { timeout: LLEGA_EN }).toBe(170);
  await seVe(elegido(a), suyo);
  await expect.poll(() => pendientesEnLaCola(a), { timeout: LLEGA_EN }).toEqual([]);
  await seVe(elegido(b), suyo);
  expect(await aspecto(cuenta)).toEqual(suyo);
  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});

test("Con el contraste alto de Windows se ven los colores y los fondos; y con el teclado, en qué color se está, también en el negro", async ({ aparatos }) => {
  const { a } = await cuentaNueva(aparatos);
  await a.emulateMedia({ forcedColors: "active" });
  // Cuántos colores distintos se ven en el centro de cada cosa que se elige, mirando la pantalla pintada: el estilo diría el suyo aunque no se viera.
  const distintos = async (cosas) => {
    const vistos = new Set();
    for (const cosa of await cosas.all()) {
      await cosa.scrollIntoViewIfNeeded();
      const { x, y, width, height } = await cosa.boundingBox();
      vistos.add((await a.screenshot({ clip: { x: x + width / 2 - 2, y: y + height / 2 - 2, width: 4, height: 4 } })).toString("base64"));
    }
    return vistos.size;
  };
  const opciones = (nombre) => enPantalla(a).getByRole("group", { name: nombre, exact: true }).getByRole("button");
  await irA(a, "Avatar");
  await tocar(a, "Piel");
  expect(await distintos(opciones("Piel"))).toBe(6);
  await tocar(a, "Ropa");
  expect(await distintos(opciones("Color de la ropa"))).toBe(6);
  await tocar(a, "Color");
  expect(await distintos(opciones("Color"))).toBe(8);

  // El marco es de dos colores, el oscuro y el blanco. Con el ratón no sale.
  const marco = () => boton(a, "Pelo negro").evaluate((e) => { const { content, outlineStyle, boxShadow } = getComputedStyle(e, "::before"); return content === "none" ? "no hay" : `${outlineStyle}, ${boxShadow !== "none"}`; });
  expect(await marco()).toBe("no hay");
  await boton(a, "Color").focus();
  await a.keyboard.press("Tab"); // Cara
  await a.keyboard.press("Tab"); // Ropa
  await a.keyboard.press("Tab");
  await expect(boton(a, "Pelo negro")).toBeFocused();
  expect(await marco()).toBe("solid, true");

  await irAAjuste(a, "Pantalla de inicio");
  await boton(a, /^Fondo/).click();
  expect(await distintos(opciones("Fondo").locator("> :first-child"))).toBe(8);
  await aparatos.comprobarAlFinal();
});

// Con «reducir movimiento» no hay nada que comprobar: la pantalla no mueve nada.
test("A 320 px y con la letra grande, en los cinco idiomas, nada se sale ni se monta, todo se toca en 44 px y lo puesto lleva su marca", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaNueva(aparatos, { width: 320, height: 568 }, { isMobile: true, hasTouch: true }); // la letra del sistema solo cuenta en un móvil
  await irA(a, "Avatar");
  const malos = [];
  // Lo que no está bien de lo que se ve: botones pequeños, nombres que se salen del suyo o tocan el borde, palabras partidas que no sea por un guion, botones
  // fuera de la pantalla y puestas sin marca.
  const mirar = () => a.evaluate(() => {
    const botones = [...document.querySelectorAll("main button")];
    const mal = botones.flatMap((boton) => {
      const caja = boton.getBoundingClientRect(), texto = document.createRange();
      texto.selectNodeContents(boton);
      const letras = [...boton.querySelectorAll("span:not([aria-hidden])"), ...(boton.firstElementChild ? [] : [boton])].flatMap((e) => { texto.selectNodeContents(e); return [...texto.getClientRects()]; });
      // Letra a letra, y de cada una su último sitio: el guion que se pinta al partir cuenta también como de la siguiente.
      const partida = [...boton.querySelectorAll("span:not([aria-hidden])")].flatMap(({ firstChild: letrero }) => [...letrero.data.matchAll(/[^\s\u00AD-]+/g)].filter(({ 0: palabra, index }) => {
        const alturas = [...palabra].map((_, i) => { texto.setStart(letrero, index + i); texto.setEnd(letrero, index + i + 1); return Math.round([...texto.getClientRects()].at(-1).top); });
        return new Set(alturas).size > 1;
      }));
      const esOpcion = boton.closest('[role="group"]') && boton.closest('[role="group"]') !== document.querySelector('main [role="group"]');
      const marcada = !!boton.querySelector('span[aria-hidden="true"] svg');
      return [
        (caja.height < 44 || caja.width < 44) && "pequeño", letras.some((r) => r.left < caja.left + 2 || r.right > caja.right - 2) && "el nombre toca el borde", partida.length && "una palabra partida",
        (caja.left < 0 || caja.right > innerWidth) && "fuera", esOpcion && marcada !== (boton.getAttribute("aria-pressed") === "true") && "la marca no casa",
      ].filter(Boolean).map((que) => `${boton.getAttribute("aria-label") || boton.textContent}: ${que}`);
    });
    return document.documentElement.scrollWidth > innerWidth ? [...mal, "la página se mueve de lado"] : mal;
  });
  for (const idioma of ["es", "en", "ca", "gl", "eu"]) {
    const datos = await leerClave(cuenta.uid, DATOS);
    await escribirClave(cuenta.uid, DATOS, { ...datos, perfil: { ...datos.perfil, idioma } });
    await expect.poll(() => a.evaluate(() => document.documentElement.lang), { timeout: LLEGA_EN }).toBe(idioma);
    const apartados = a.locator("main").getByRole("group").first().getByRole("button");
    await expect(apartados).toHaveCount(6);
    const anchos = [];
    for (let i = 0; i < 6; i++) {
      await apartados.nth(i).click();
      const nombre = await apartados.nth(i).textContent();
      for (const letra of [100, 160]) {
        const estilo = await a.addStyleTag({ content: `html { -webkit-text-size-adjust: ${letra}% !important; text-size-adjust: ${letra}% !important; }` });
        anchos.push(await apartados.first().evaluate((e) => { const texto = document.createRange(); texto.selectNodeContents(e); return texto.getBoundingClientRect().width; }));
        malos.push(...(await mirar()).map((mal) => `${idioma}, ${nombre}, letra ${letra} %: ${mal}`));
        await estilo.evaluate((e) => e.remove());
      }
    }
    expect(anchos[1] / anchos[0], "la letra crece de verdad").toBeGreaterThan(1.4);
  }
  expect(malos).toEqual([]);

  // Con el teclado: del apartado se pasa a sus opciones, se elige con la barra espaciadora, y el foco no se mueve de ahí.
  const ropa = enPantalla(a).getByRole("group").first().getByRole("button").last();
  await ropa.focus();
  await a.keyboard.press("Enter");
  for (let i = 0; i < 3; i++) await a.keyboard.press("Tab");
  await a.keyboard.press("Space");
  await expect(a.locator("main button:focus")).toHaveAttribute("aria-pressed", "true");
  await seGuarda(cuenta, { ...MUNECO_DE_SERIE, ropa: "tirantes" });
  await aparatos.comprobarAlFinal();
});
