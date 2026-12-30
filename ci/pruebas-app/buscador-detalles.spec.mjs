// Lo fino del buscador de apps (documentacion/navegacion.md, «El buscador»): la rueda que gira cuando no toca, a dónde va el foco para que el teclado del móvil no
// tape nada, la lista, que empieza siempre por el principio, y la letra grande. Cómo se abre y a dónde lleva, en buscador.spec.mjs; sus candados y su punto
// rojo, con los de las carpetas, en inicio.spec.mjs.
import { test, expect, boton, casita, irA, crearCuentaVerificada, entrar, hacerAlta, leerClave, escribirClave, DATOS, LLEGA_EN } from "./ayudas-app.mjs";
import { ESTRECHO, MOVIL, abrir, arrastrar, icono } from "./ayudas-ventanas.mjs";
import { CON_DEDO, abierto, campo, noSeAbre, panel, resultados } from "./ayudas-buscador.mjs";

const BAJITO = { width: 1280, height: 520 }; // un portátil: para leer la bienvenida entera hay que girar la rueda
const deAyuda = (a) => a.getByRole("main").getByRole("button", { name: /^Buscar en la app/ });

// Dos dedos en un panel táctil, y la inercia que sigue llegando después: un giro cada 16 ms. **La hora de cada uno la pone la prueba**, y no el ordenador: lo
// que se comprueba es que, mientras no haya pasado un rato sin girar, no cuenta, y con la página ocupada pasaría entre dos cualesquiera.
async function panelTactil(a) {
  let ahora = await a.evaluate(() => performance.now());
  return {
    girar: async (veces) => {
      await a.evaluate(({ desde, veces: n }) => {
        const debajo = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
        for (let i = 1; i <= n; i++) {
          const giro = new WheelEvent("wheel", { deltaY: 20, bubbles: true, cancelable: true });
          Object.defineProperty(giro, "timeStamp", { value: desde + i * 16 });
          debajo.dispatchEvent(giro);
        }
      }, { desde: ahora, veces });
      ahora += veces * 16;
    },
    parar: () => { ahora += 300; },
  };
}

test("En el ordenador: girar la rueda en la bienvenida no abre nada detrás, y la inercia no lo vuelve a abrir al cerrarlo ni al llegar al inicio; sin el foco, ningún botón a la vista", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  const a = await (await aparatos.abrir("A", { viewport: BAJITO })).pestana();
  await entrar(a, cuenta);

  // 1. La bienvenida está encima de la app, que ya está en el inicio. Y al cerrarla, la rueda sí lo abre.
  const girarDeVerdad = async () => {
    await a.mouse.move(640, 260);
    await a.waitForTimeout(400);
    await a.mouse.wheel(0, 120);
  };
  await hacerAlta(a, {
    enLaBienvenida: async () => {
      await expect(icono(a, "nutricion")).toBeAttached();
      await girarDeVerdad();
      await noSeAbre(a);
    },
  });
  await noSeAbre(a);
  await girarDeVerdad();
  await abierto(a);

  // 2. La inercia: se cierra con Escape, o se vuelve al inicio, y siguen llegando giros. Hasta que no paran, no cuentan.
  const dedos = await panelTactil(a);
  await dedos.girar(20);
  await a.keyboard.press("Escape");
  await expect(panel(a)).toHaveCount(0);
  await dedos.girar(20);
  await noSeAbre(a);
  await irA(a, "Ayuda");
  dedos.parar();
  await dedos.girar(20);
  await casita(a).click();
  await expect(icono(a, "nutricion")).toBeVisible();
  await dedos.girar(20);
  await noSeAbre(a);
  dedos.parar();
  await dedos.girar(4);
  await abierto(a);
  await a.keyboard.press("Escape");

  // 3. El botón para quien no puede deslizar existe, pero no se ve hasta que tiene el foco.
  const buscar = boton(a, "Buscar en la app");
  const mide = async () => { const { width, height } = await buscar.boundingBox(); return [width, height]; };
  await a.evaluate(() => document.activeElement.blur());
  expect(await mide()).toEqual([2, 2]); // el borde, recortado: no se pinta
  await buscar.focus();
  expect((await mide())[1]).toBe(44);

  // 4. Con el ratón o el teclado, desde Ayuda se puede escribir ya.
  await irA(a, "Ayuda");
  await deAyuda(a).click();
  await expect(campo(a)).toBeFocused();
  await aparatos.comprobarAlFinal();
});

test("Con el dedo: desde Ayuda no sale el teclado, al bajar por la lista se va, y lo que se encuentra empieza siempre por el principio", async ({ aparatos }) => {
  const { a } = await abrir(aparatos, MOVIL, CON_DEDO);
  await irA(a, "Ayuda");
  await deAyuda(a).tap();
  await abierto(a);
  await expect(panel(a)).toBeFocused();

  // Se baja por los grupos y se escribe. De los grupos a lo encontrado, y no de una letra a otra: ahí Chrome recoloca él la lista, y la prueba no notaría nada.
  const primero = resultados(a).first();
  await arrastrar(a, [190, 600], [190, 200]);
  await expect(primero).not.toBeInViewport();
  await campo(a).fill("a"); // con una letra salen muchos
  await expect(resultados(a).nth(60)).toBeAttached();
  await expect(primero).toBeInViewport({ ratio: 1 });

  // Al arrastrar la lista, el campo suelta el foco, y con él se va el teclado, que tapa los últimos.
  await expect(campo(a)).toBeFocused();
  await arrastrar(a, [190, 600], [190, 200]);
  await expect(campo(a)).not.toBeFocused();
  await expect(primero).not.toBeInViewport();
  await aparatos.comprobarAlFinal();
});

test("Con cualquier letra, los nombres del panel no se pisan, en los cinco idiomas; y con la normal, partirlos no cambia nada", async ({ aparatos }) => {
  const { cuenta, a } = await abrir(aparatos, ESTRECHO, CON_DEDO);
  const capa = a.locator(".panel-buscar"); // su nombre cambia con el idioma
  // Cada línea de cada nombre: de qué icono es, y dónde está.
  const lineas = () => capa.evaluate((p) => [...p.querySelectorAll("li [data-icono]")].flatMap((b) => {
    const texto = document.createRange();
    texto.selectNodeContents(b.lastElementChild);
    return [...texto.getClientRects()].filter((r) => r.width > 2).map(({ left, right, top, bottom }) => ({ de: b.dataset.icono + (b.closest("section").previousElementSibling ? "" : " (1.º)"), left, right, top, bottom }));
  }));
  const sePisan = (todas) => todas.flatMap((una, i) => todas.slice(i + 1)
    .filter((otra) => otra.de !== una.de && Math.min(una.bottom, otra.bottom) - Math.max(una.top, otra.top) > 2 && Math.min(una.right, otra.right) - Math.max(una.left, otra.left) > 0.5)
    .map((otra) => `${una.de} y ${otra.de}`));
  const conEstilo = async (estilo, hacer) => {
    const etiqueta = await a.addStyleTag({ content: estilo });
    const hecho = await hacer();
    await etiqueta.evaluate((e) => e.remove());
    return hecho;
  };

  const malos = [];
  for (const idioma of ["es", "en", "ca", "gl", "eu"]) {
    const datos = await leerClave(cuenta.uid, DATOS);
    await escribirClave(cuenta.uid, DATOS, { ...datos, perfil: { ...datos.perfil, idioma, sexo: "mujer" } });
    await expect.poll(() => a.evaluate(() => document.documentElement.lang), { timeout: LLEGA_EN }).toBe(idioma);
    for (const tamano of [ESTRECHO, MOVIL]) {
      await a.setViewportSize(tamano);
      await arrastrar(a, [160, 480], [162, 300]);
      await expect(capa).toBeVisible();
      for (const letra of [100, 130, 160]) {
        const encontrados = await conEstilo(`html { -webkit-text-size-adjust: ${letra}% !important; text-size-adjust: ${letra}% !important; }`, async () => sePisan(await lineas()));
        malos.push(...encontrados.map((cuales) => `${idioma}, ${tamano.width} px, letra ${letra} %: ${cuales}`));
      }
      expect(await lineas(), `${idioma}, ${tamano.width} px`).toEqual(await conEstilo(".panel-buscar li { overflow-wrap: normal !important; }", lineas));
      // Lo que pone en el campo vacío, si no cabe, acaba en puntos suspensivos.
      expect(await capa.locator("input").evaluate((e) => getComputedStyle(e).textOverflow)).toBe("ellipsis");
      await a.keyboard.press("Escape");
      await expect(capa).toHaveCount(0);
    }
  }
  expect(malos).toEqual([]);
  await aparatos.comprobarAlFinal();
});
