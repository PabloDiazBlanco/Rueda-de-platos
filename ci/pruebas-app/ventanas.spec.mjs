// Las páginas del inicio (ui/inicio/ventanas.jsx y medida.js; documentacion/navegacion.md): con muchos iconos, lo que no cabe pasa a la página de al lado.
// Aquí, que ninguna pantalla se desplace hacia abajo, que se llegue a todos los iconos y que nada los tape. Pasar de una página a otra, en
// pasar-pagina.spec.mjs; y el reparto, en validacion/ventanas-pruebas.js.
import { test, expect, enLaApp, irA, casita, boton, documentosDe, ponerFechaDeFirma } from "./ayudas-app.mjs";
import {
  MOVIL, BAJO, ESTRECHO, TUMBADO, DE_SERIE, LOS_25, abrir, icono, punto, puntos, pastilla, iconosPorPagina, cuantosPorPagina, aLaVista, seVeLaDe, seDesplaza,
} from "./ayudas-ventanas.mjs";

// De página en página con los puntos: qué iconos se van viendo. Y los puntos, siempre por encima de la barra y de la pastilla del entreno.
async function recorrer(a) {
  const total = (await iconosPorPagina(a)).length;
  const vistos = [];
  for (let n = 1; n <= total; n++) {
    await punto(a, n, total).click();
    await expect(punto(a, n, total)).toHaveAttribute("aria-current", "true");
    vistos.push(...await aLaVista(a));
  }
  const [deLosPuntos, deLaBarra] = [await puntos(a).boundingBox(), await a.getByRole("navigation").boundingBox()];
  const tope = await pastilla(a).count() ? (await pastilla(a).boundingBox()).y : deLaBarra.y;
  expect(deLosPuntos.y + deLosPuntos.height).toBeLessThanOrEqual(tope);
  expect(deLosPuntos.height).toBe(44);
  expect(deLaBarra.y + deLaBarra.height).toBe(a.viewportSize().height);
  return vistos;
}

const dondeAcaba = async (pieza) => { const { y, height } = await pieza.boundingBox(); return y + height; };

// De un alto al siguiente, `cuantos` seguidos: en cuáles se meten los puntos debajo de la barra. Se mira después de que la app haya vuelto a contar.
async function altosEnLosQueSeTapa(a, { width, height }, cuantos) {
  const malos = [];
  for (let alto = height; alto < height + cuantos; alto++) {
    await a.setViewportSize({ width, height: alto });
    const sobra = await a.evaluate(async (elAlto) => {
      const unaPintada = () => new Promise((listo) => { requestAnimationFrame(listo); });
      do await unaPintada(); while (window.innerHeight !== elAlto);
      await unaPintada();
      await unaPintada();
      return document.querySelector("nav").parentElement.getBoundingClientRect().top - document.querySelector(".pista-inicio + div").getBoundingClientRect().bottom;
    }, alto);
    if (sobra < 0) malos.push(`${alto}: ${sobra}`);
  }
  return malos;
}

test("Con 25 iconos ninguna pantalla se desplaza hacia abajo y se llega a todos, también con un entreno en curso; con los de siempre no hay ni puntos", async ({ aparatos }) => {
  const { a, poner } = await abrir(aparatos, MOVIL);

  // 1. Una cuenta nueva: sus ocho en una página, y nada que diga que hay páginas.
  for (const tamano of [MOVIL, BAJO, ESTRECHO]) {
    await a.setViewportSize(tamano);
    await expect.poll(() => aLaVista(a)).toEqual(DE_SERIE);
    expect(await iconosPorPagina(a)).toEqual([DE_SERIE.join(" ")]);
    await expect(a.getByRole("main")).not.toContainText(/página|ventana/i);
    await expect(a.getByRole("main").getByRole("button")).toHaveCount(8);
    await expect(a.getByRole("main").getByRole("group")).toHaveCount(0);
    expect(await seDesplaza(a)).toBe(false);
  }

  // 2. Con 25. Una fila de nombres de dos líneas mide 96 px y su hueco, 17; la cabecera, 76; la barra, 80; los puntos, 44; y los márgenes, 26.
  await poner(LOS_25);
  for (const [tamano, reparto] of [[MOVIL, "20 5"], [BAJO, "16 9"], [ESTRECHO, "12 12 1"], [TUMBADO, "4 4 4 4 4 4 1"]]) {
    await a.setViewportSize(tamano);
    await expect.poll(() => cuantosPorPagina(a)).toBe(reparto);
    expect(await recorrer(a)).toEqual(LOS_25);
    expect(await seDesplaza(a)).toBe(false);
  }
  //    Y en cada alto entre una fila más y otra (113 px): justo antes de que quepa la siguiente es cuando menos sobra.
  expect(await altosEnLosQueSeTapa(a, BAJO, 113)).toEqual([]);

  // 3. Con la pastilla del entreno, 58 menos: cabe una fila menos.
  await a.setViewportSize(MOVIL);
  await irA(a, "Entrenar");
  await boton(a, "Lista").click();
  await boton(a, "Empezar entreno vacío").click();
  await boton(a, "Minimizar").click();
  await casita(a).click();
  await expect(pastilla(a)).toBeVisible();
  for (const [tamano, reparto] of [[MOVIL, "16 9"], [BAJO, "12 12 1"], [ESTRECHO, "8 8 8 1"]]) {
    await a.setViewportSize(tamano);
    await expect.poll(() => cuantosPorPagina(a)).toBe(reparto);
    expect(await recorrer(a)).toEqual(LOS_25);
    expect(await seDesplaza(a)).toBe(false);
  }

  // 4. Tumbado y con la pastilla no cabe ni una fila: es la única vez que la página se desplaza. Pasa a ese modo una vez, y no va y viene.
  await a.setViewportSize(MOVIL);
  await expect.poll(() => cuantosPorPagina(a)).toBe("16 9");
  await a.evaluate(() => {
    window.cambiosDeModo = 0;
    let antes = document.documentElement.className;
    new MutationObserver(() => {
      const ahora = document.documentElement.className;
      if (ahora !== antes) window.cambiosDeModo++;
      antes = ahora;
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  });
  await a.setViewportSize(TUMBADO);
  await expect.poll(() => cuantosPorPagina(a)).toBe("4 4 4 4 4 4 1");
  await expect.poll(() => seDesplaza(a)).toBe(true);
  await a.waitForTimeout(1000); // lo que se comprueba es que no pase nada más
  expect(await a.evaluate(() => window.cambiosDeModo)).toBe(1);
  //    La barra y la pastilla siguen a la vista, sin haber bajado. Con el teclado se llega a todos, y ninguno se queda detrás de la pastilla ni de la
  //    cabecera: tampoco a 300 px de alto, donde no caben enteros y la página tiene que moverse.
  for (const tamano of [TUMBADO, { width: 568, height: 300 }]) {
    await a.setViewportSize(tamano);
    await expect.poll(() => dondeAcaba(a.getByRole("navigation"))).toBe(tamano.height);
    expect(await dondeAcaba(pastilla(a))).toBeLessThan(tamano.height - 70);
  }
  await icono(a, LOS_25[0]).focus();
  for (const clave of LOS_25) {
    await expect(icono(a, clave)).toBeFocused();
    await seVeLaDe(a, clave);
    await a.keyboard.press("Tab");
  }
  await expect(punto(a, 1, 7)).toBeFocused();
  expect(await a.evaluate(() => window.cambiosDeModo)).toBe(1);
  await a.setViewportSize(MOVIL);
  await expect.poll(() => cuantosPorPagina(a)).toBe("16 9");
  await a.waitForTimeout(1000);
  expect(await a.evaluate(() => window.cambiosDeModo)).toBe(2);
  expect(await seDesplaza(a)).toBe(false);

  await aparatos.comprobarAlFinal();
});

test("Con el aviso de la política o con la letra grande caben menos filas, y tampoco se tapa nada", async ({ aparatos }) => {
  const { cuenta, a, poner } = await abrir(aparatos, BAJO, { isMobile: true, hasTouch: true });
  await poner(LOS_25);
  await expect.poll(() => cuantosPorPagina(a)).toBe("16 9");

  // 1. El aviso le sale una vez a quien aceptó los términos antes del último cambio. Quita una fila, y al cerrarlo vuelve.
  const firma = (await documentosDe(cuenta.uid, "consentimientos")).find((id) => id.startsWith("terminos-"));
  await ponerFechaDeFirma(cuenta.uid, firma, "2026-11-12T10:00:00Z");
  await a.reload();
  await enLaApp(a);
  const aviso = a.getByRole("status").filter({ hasText: "política de privacidad" });
  await expect(aviso).toBeVisible();
  await expect.poll(() => cuantosPorPagina(a)).toBe("12 12 1");
  expect(await recorrer(a)).toEqual(LOS_25);
  expect(await seDesplaza(a)).toBe(false);
  await boton(aviso, "Cerrar").click();
  await expect.poll(() => cuantosPorPagina(a)).toBe("16 9");

  // 2. La letra al 160 %, como la agranda un Android. Primero solo la de los nombres, que es lo único que cambia de tamaño: también se vuelve a contar.
  //    Y después toda: crecen también las barras, y cabe lo que cabe.
  const conLetraGrande = (donde) => a.addStyleTag({ content: `${donde} { -webkit-text-size-adjust: 160% !important; text-size-adjust: 160% !important; }` });
  const altoDeUno = () => icono(a, "a-empezar-entreno").evaluate((b) => b.getBoundingClientRect().height);
  const antes = await altoDeUno();
  await conLetraGrande(".pista-inicio");
  await expect.poll(altoDeUno).toBeGreaterThan(antes + 5);
  await expect.poll(() => iconosPorPagina(a).then((p) => p.length)).toBeGreaterThan(2);
  expect(await recorrer(a)).toEqual(LOS_25);
  const [cabecera, laDeAntes] = [a.getByRole("banner"), await a.getByRole("banner").boundingBox()];
  await conLetraGrande("html");
  await expect.poll(() => cabecera.boundingBox().then((caja) => caja.height)).toBeGreaterThan(laDeAntes.height);
  expect(await recorrer(a)).toEqual(LOS_25);
  expect(await seDesplaza(a)).toBe(false);

  await aparatos.comprobarAlFinal();
});
