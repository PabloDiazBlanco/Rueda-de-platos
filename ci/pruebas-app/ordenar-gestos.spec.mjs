// Lo fino de los gestos de ordenar (ui/inicio/arrastre.js): la × de los accesos directos, el icono que se lleva por la barra, los toques que no tienen que
// hacer nada, el que no se puede perder y el acceso que otro aparato quita mientras se lleva en el dedo. En qué página se queda, en ordenar-paginas.spec.mjs;
// lo demás de ordenar, en ordenar.spec.mjs.
import { test, expect, cuentaEnDosAparatos, boton, LLEGA_EN } from "./ayudas-app.mjs";
import {
  LISTO, titulo, copias, elegidos, ordenando, sinOrdenar, empezar, sonLasPaginas, esLaBarra, seGuarda, ponerOrden, nadaPendiente, centro, enMedio, enLaEquis,
} from "./ayudas-ordenar.mjs";
import { MOVIL, ESTRECHO, DE_SERIE, BARRA_DE_SERIE, abrir, icono, enLaBarra, iconosPorPagina, punto, seVeLaDe, ponerUnDedo, ponerVariosDedos } from "./ayudas-ventanas.mjs";

const CON_DEDO = { isMobile: true, hasTouch: true };
const [A_UN_LADO, Y_DEBAJO] = [370, 300]; // un punto del borde derecho de un móvil, a media altura

for (const tamano of [ESTRECHO, MOVIL]) {
  test(`La × solo quita si se toca su círculo, y desde ella también se arrastra, a ${tamano.width} px`, async ({ aparatos }) => {
    const { cuenta, a } = await abrir(aparatos, tamano, CON_DEDO);
    await ponerOrden(cuenta, a, [`${DE_SERIE.join(" ")} avatar`], "perfil a-peso ajustes a-sueno ayuda");
    await empezar(a);

    // 1. Punto por punto, el cuadro de cada icono es suyo, menos lo que tapa su círculo rojo. Tampoco lo pisa la × del icono de al lado.
    expect(await a.evaluate(() => [...document.querySelectorAll("[data-zona] [data-celda]")].flatMap((celda) => {
      const suyo = celda.querySelector("[data-icono]");
      const { left, right, top, bottom } = celda.querySelector("[data-cuadro]").getBoundingClientRect();
      const enSuCirculo = (equis, x, y) => {
        const c = equis.querySelector("svg").parentElement.getBoundingClientRect();
        return celda.contains(equis) && Math.hypot(x - c.x - c.width / 2, y - c.y - c.height / 2) <= c.width / 2 + 1;
      };
      let deOtro = 0;
      for (let x = left + 0.5; x < right; x++) {
        for (let y = top + 0.5; y < bottom; y++) {
          const tocado = document.elementFromPoint(x, y).closest("button");
          if (tocado !== suyo && !(tocado && enSuCirculo(tocado, x, y))) deOtro++;
        }
      }
      return deOtro ? [`${suyo.dataset.icono}: ${deOtro} px`] : [];
    }))).toEqual([]);

    // 2. Un toque en el centro elige, y no quita nada; en las ventanas y en la barra.
    const dedo = await ponerUnDedo(a);
    const tocar = async (sitio) => { await dedo.poner(sitio); await a.waitForTimeout(60); await dedo.levantar(); };
    for (const pieza of [icono(a, "a-menu-hoy"), enLaBarra(a, "a-peso")]) {
      for (const elegido of ["true", "false"]) {
        await tocar(await enMedio(pieza));
        await expect(pieza).toHaveAttribute("aria-pressed", elegido);
      }
    }

    // 3. Se arrastra desde el centro y desde la ×, que entonces no quita: ni al soltarlo en otro sitio ni si vuelve al suyo.
    const llevar = async (de, ...sitios) => {
      await dedo.poner(de);
      await a.waitForTimeout(60);
      for (const sitio of sitios) await dedo.llevar(sitio);
      await dedo.levantar();
    };
    await llevar(await enMedio(icono(a, "a-empezar-entreno")), await enMedio(icono(a, "nutricion")));
    await sonLasPaginas(a, "a-empezar-entreno nutricion fitdraft cuerpo informes periodo premium a-menu-hoy avatar");
    const equis = await enLaEquis(a, "a-menu-hoy");
    await llevar(equis, [equis[0] - 40, equis[1]], equis); // con menos de 15 px, el navegador dice que el dedo no se ha movido
    await llevar(equis, await enMedio(icono(a, "nutricion")));
    await sonLasPaginas(a, "a-empezar-entreno a-menu-hoy nutricion fitdraft cuerpo informes periodo premium avatar");
    await llevar(await enLaEquis(a, "a-peso"), await enMedio(icono(a, "nutricion")));
    await esLaBarra(a, "perfil ajustes a-sueno ayuda");

    // 4. Y tocándola quita, en su círculo y también un poco por fuera, que con el dedo no se afina.
    const [x, y] = await enLaEquis(a, "a-menu-hoy");
    await tocar([x - 10, y - 10]);
    await sonLasPaginas(a, "a-empezar-entreno a-peso nutricion fitdraft cuerpo informes periodo premium avatar");
    await tocar(await enLaEquis(a, "a-empezar-entreno"));
    await sonLasPaginas(a, "a-peso nutricion fitdraft cuerpo informes periodo premium avatar");
    await tocar(await enLaEquis(a, "a-sueno"));
    await seGuarda(cuenta, ["a-peso nutricion fitdraft cuerpo informes periodo premium avatar"], "perfil ajustes ayuda");
    await aparatos.comprobarAlFinal();
  });
}

test("Con la página ocupada, el toque de justo después de soltar un icono cuenta, y el que se ha soltado no se elige", async ({ aparatos }) => {
  const { a } = await abrir(aparatos, ESTRECHO, CON_DEDO);
  await empezar(a);
  const dedo = await ponerUnDedo(a);
  await a.clock.install();
  // Suelta «Informes» en el sitio de «Nutrición» y, sin que le dé tiempo a nada a ningún reloj de la página, toca otra cosa.
  const soltarYTocar = async (otra) => {
    await dedo.poner(await enMedio(icono(a, "informes")));
    await a.waitForTimeout(60);
    await dedo.llevar(await enMedio(icono(a, "nutricion")));
    await a.clock.pauseAt(new Date(Date.now() + 1000));
    await dedo.levantar();
    await dedo.poner(otra);
    await a.waitForTimeout(60);
    await dedo.levantar();
  };
  await soltarYTocar(await enLaEquis(a, "a-menu-hoy"));
  await sonLasPaginas(a, "informes nutricion fitdraft cuerpo periodo premium a-empezar-entreno");
  await expect(elegidos(a)).toHaveCount(0);
  await a.clock.resume();
  await soltarYTocar(await enMedio(icono(a, "premium")));
  await expect(icono(a, "premium")).toHaveAttribute("aria-pressed", "true");
  await expect(elegidos(a)).toHaveCount(1);
  await a.clock.resume();
  await aparatos.comprobarAlFinal();
});

test("Por la barra y por las ventanas, el icono que se lleva no cambia de sitio a cada píxel, aunque los demás tengan nombres muy distintos", async ({ aparatos }) => {
  const { cuenta, a } = await abrir(aparatos, ESTRECHO);
  await empezar(a);
  const comoQueda = () => a.evaluate(async () => {
    await new Promise((listo) => { requestAnimationFrame(() => setTimeout(listo)); });
    return [...document.querySelectorAll("[data-zona] [data-icono]")].map((b) => b.dataset.icono).join(" ");
  });
  const DE_LAS_VENTANAS = "nutricion fitdraft informes premium a-menu-hoy a-empezar-entreno a-rutinas a-pasos";
  for (const [barra, sobre] of [["ayuda a-compra perfil a-peso ajustes", "perfil"], ["ayuda a-peso perfil", "perfil"], [BARRA_DE_SERIE, "a-empezar-entreno"]]) {
    await ponerOrden(cuenta, a, [[...DE_LAS_VENTANAS.split(" "), "cuerpo", "periodo", ...BARRA_DE_SERIE.split(" ").filter((clave) => !barra.includes(clave))].join(" ")], barra);
    const [, y] = await enMedio(a.locator(`[data-zona] [data-icono="${sobre}"]`));
    await a.mouse.move(...await enMedio(icono(a, "premium")));
    await a.mouse.down();
    // De lado a lado, y en cada punto un temblor de un píxel. Puede cambiar justo en la raya entre dos sitios, pero no en dos puntos seguidos.
    const bailan = [];
    for (let x = 36; x < 284; x += 3) {
      await a.mouse.move(x, y);
      const vistos = [];
      for (const temblor of [1, 0, 1, 0]) {
        await a.mouse.move(x + temblor, y);
        vistos.push(await comoQueda());
      }
      if (new Set(vistos.slice(1)).size > 1) bailan.push(x);
    }
    expect(bailan.filter((x) => bailan.includes(x + 3)), `la barra «${barra}», pasando por encima de ${sobre}`).toEqual([]);
    await a.keyboard.press("Escape");
    await a.mouse.up();
  }
  await aparatos.comprobarAlFinal();
});

test("Con tres ventanas: se mantiene y se arrastra de un tirón sin que se vaya la página, y quieto en el borde se pasa de una a otra. Dos dedos quietos no hacen nada", async ({ aparatos }) => {
  const { cuenta, a } = await abrir(aparatos, MOVIL, CON_DEDO);
  await ponerOrden(cuenta, a, ["nutricion fitdraft cuerpo informes", "premium a-menu-hoy", "periodo a-empezar-entreno"], BARRA_DE_SERIE);
  const { dedos } = await ponerVariosDedos(a);
  const dedo = await ponerUnDedo(a);

  // 1. Dos dedos quietos encima de dos iconos no son mantener pulsado uno.
  await dedos("touchStart", await centro(icono(a, "nutricion")));
  await dedos("touchStart", await centro(icono(a, "nutricion")), await centro(icono(a, "cuerpo")));
  await a.waitForTimeout(800); // lo que se comprueba es que no pase nada
  await sinOrdenar(a);
  await dedos("touchEnd");

  // 2. Mientras se mantiene, el móvil no saca su menú; sin ningún dedo puesto, el de siempre.
  const saleElMenu = () => icono(a, "informes").evaluate((e) => e.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })));
  expect(await saleElMenu()).toBe(true);
  await dedo.poner(await centro(icono(a, "informes")));
  expect(await saleElMenu()).toBe(false);

  // 3. Sin levantarlo, de lado: con más páginas, el navegador se llevaría la pista.
  await ordenando(a);
  await dedo.llevar(await centro(icono(a, "nutricion")));
  await sonLasPaginas(a, "informes nutricion fitdraft cuerpo", "premium a-menu-hoy", "periodo a-empezar-entreno");
  await expect(copias(a)).toHaveCount(1);
  await seVeLaDe(a, "informes");
  await dedo.levantar();
  await seVeLaDe(a, "informes");
  await seGuarda(cuenta, ["informes nutricion fitdraft cuerpo", "premium a-menu-hoy", "periodo a-empezar-entreno"], BARRA_DE_SERIE);

  // 4. Quieto en el borde no se queda en la segunda: sigue a la tercera y, si aún no se aparta, a una nueva.
  await dedo.poner(await centro(icono(a, "informes")));
  await a.waitForTimeout(60);
  await dedo.llevar([A_UN_LADO, Y_DEBAJO]);
  await expect.poll(async () => (await iconosPorPagina(a)).findIndex((claves) => claves.includes("informes"))).toBeGreaterThanOrEqual(2);
  await a.goBack();
  await sonLasPaginas(a, "informes nutricion fitdraft cuerpo", "premium a-menu-hoy", "periodo a-empezar-entreno");
  await dedo.levantar();
  await expect(copias(a)).toHaveCount(0);

  // 5. El último sitio de la barra está pegado al borde, y ahí no se pasa de página.
  await punto(a, 1, 3).click();
  await seVeLaDe(a, "nutricion");
  const [, enLaBarraDeAbajo] = await centro(enLaBarra(a, "ayuda"));
  await dedo.poner(await centro(icono(a, "informes")));
  await a.waitForTimeout(60);
  await dedo.llevar([362, enLaBarraDeAbajo]);
  await a.waitForTimeout(600); // más de lo que tarda en pasar
  await esLaBarra(a, `${BARRA_DE_SERIE} informes`);
  await seVeLaDe(a, "nutricion");

  // 6. Pasando por el hueco de encima de los iconos, se queda en el último sitio por el que ha pasado: no se va al final.
  const primero = await icono(a, "nutricion").locator("[data-cuadro]").boundingBox();
  await dedo.llevar(await enMedio(icono(a, "nutricion")));
  const DELANTE = ["informes nutricion fitdraft cuerpo", "premium a-menu-hoy", "periodo a-empezar-entreno"];
  await sonLasPaginas(a, ...DELANTE);
  await dedo.llevar([primero.x + primero.width / 2, primero.y - 7]);
  await a.waitForTimeout(200); // lo que se comprueba es que no cambie nada
  await sonLasPaginas(a, ...DELANTE);

  // 7. Si el móvil corta el toque, es como «atrás»: ni copia, ni nada movido.
  await dedo.llevar(await enMedio(icono(a, "fitdraft")));
  await sonLasPaginas(a, "nutricion fitdraft informes cuerpo", ...DELANTE.slice(1));
  await dedo.cortar();
  await expect(copias(a)).toHaveCount(0);
  await sonLasPaginas(a, ...DELANTE);
  await expect(a.locator('[data-orden="llevado"]')).toHaveCount(0);
  await aparatos.comprobarAlFinal();
});

test("Con el ratón, soltar un icono donde estaba no lo elige, y empezando en la × no lo quita. Una mano que tiembla también empieza a ordenar", async ({ aparatos }) => {
  const { a } = await abrir(aparatos, { width: 1280, height: 800 });
  const [x, y] = await enMedio(icono(a, "informes"));
  await a.mouse.move(x, y);
  await a.mouse.down();
  await a.mouse.move(x + 3, y + 2, { steps: 3 });
  await ordenando(a);
  await a.mouse.up();
  await sonLasPaginas(a, DE_SERIE.join(" "));
  const irYVolver = async ([desde, alto]) => {
    await a.mouse.move(desde, alto);
    await a.mouse.down();
    await a.mouse.move(desde - 12, alto, { steps: 3 });
    await expect(copias(a)).toHaveCount(1);
    await a.mouse.move(desde, alto, { steps: 3 });
    await a.mouse.up();
    await expect(copias(a)).toHaveCount(0);
    await a.waitForTimeout(150); // lo que se comprueba es que el clic de soltar no haga nada
  };
  await irYVolver(await enMedio(icono(a, "informes")));
  await expect(elegidos(a)).toHaveCount(0);
  await irYVolver(await enLaEquis(a, "a-menu-hoy"));
  await sonLasPaginas(a, DE_SERIE.join(" "));
  await a.mouse.click(...await enLaEquis(a, "a-menu-hoy"));
  await sonLasPaginas(a, DE_SERIE.filter((clave) => clave !== "a-menu-hoy").join(" "));
  await aparatos.comprobarAlFinal();
});

test("Si otro aparato quita el acceso que se lleva en el dedo, deja de llevarse, y se sigue ordenando lo demás", async ({ aparatos }) => {
  const { cuenta, a, b } = await cuentaEnDosAparatos(aparatos);
  await empezar(a);
  await empezar(b);
  const [x, y] = await enMedio(icono(a, "a-menu-hoy"));
  await a.mouse.move(x, y + 20);
  await a.mouse.down();
  await a.mouse.move(...await enMedio(icono(a, "nutricion")), { steps: 6 });
  await expect(copias(a)).toHaveCount(1);
  await b.getByRole("button", { name: "Quitar Menú de hoy", exact: true }).click();
  const sinEl = DE_SERIE.filter((clave) => clave !== "a-menu-hoy").join(" ");
  await expect.poll(() => iconosPorPagina(a), { timeout: LLEGA_EN }).toEqual([sinEl]);
  await expect(copias(a)).toHaveCount(0);
  await a.mouse.move(x, y, { steps: 6 });
  await a.mouse.up();
  await ordenando(a);
  await expect(elegidos(a)).toHaveCount(0);
  await icono(a, "premium").click();
  await icono(a, "nutricion").click();
  await seGuarda(cuenta, ["premium fitdraft cuerpo informes periodo nutricion a-empezar-entreno"], BARRA_DE_SERIE);
  await boton(a, LISTO).click();
  await expect(titulo(a)).toBeFocused();
  await nadaPendiente(a);
  await aparatos.comprobarAlFinal();
});
