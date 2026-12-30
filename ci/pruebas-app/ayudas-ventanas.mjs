// Lo que comparten las pruebas de las páginas del inicio (ventanas.spec.mjs, pasar-pagina.spec.mjs, las dos del buscador y las tres de ordenar). No es una prueba.
import { expect, crearCuentaVerificada, entrar, hacerAlta, leerClave, escribirClave, DATOS, LLEGA_EN } from "./ayudas-app.mjs";

export const MOVIL = { width: 375, height: 812 };
export const BAJO = { width: 375, height: 667 };
export const ESTRECHO = { width: 320, height: 568 };
export const TUMBADO = { width: 640, height: 320 };

// La app solo tiene doce iconos que se puedan poner en el inicio (sin contar los de dentro de las carpetas). Para llegar a 25, la prueba le añade accesos
// directos que no existen, con dibujos y nombres de los que sí, y escribe el orden en la cuenta, como lo dejaría la persona.
export const DE_SERIE = ["nutricion", "fitdraft", "cuerpo", "informes", "periodo", "premium", "a-menu-hoy", "a-empezar-entreno"];
export const BARRA_DE_SERIE = "perfil avatar ajustes ayuda";
const DE_MENTIRA = ["nevera", "compra", "cocino", "platos", "combos", "alimentos", "pesas", "rutinas", "ejercicios", "historial", "progreso", "peso", "sueno", "pasos", "informes", "periodo", "menu"]
  .map((dibujo, i) => ({ clave: `a-${dibujo}-de-mentira`, dibujo, etiqueta: ["inicio.menuDeHoy", "inicio.empezarEntreno", "inicio.combinaciones"][i % 3] }));
export const LOS_25 = [...DE_SERIE, ...DE_MENTIRA.map(({ clave }) => clave)];
async function conAccesosDeMentira(contexto) {
  await contexto.route("**/ui/marco/navegacion.js*", async (ruta) => {
    const respuesta = await ruta.fetch();
    const mas = DE_MENTIRA.map(({ clave, ...icono }) => `ICONOS["${clave}"] = ${JSON.stringify({ ...icono, destino: "ajustes", acceso: true })};`);
    await ruta.fulfill({ response: respuesta, body: [await respuesta.text(), ...mas].join("\n") });
  });
}

// Una cuenta nueva en una app con esos accesos. Sin service worker, que contestaría él y se saltaría lo de arriba. `poner(ventanas)`: el orden, en su cuenta.
export async function abrir(aparatos, viewport, opciones = {}) {
  const cuenta = await crearCuentaVerificada();
  const aparato = await aparatos.abrir("A", { viewport, serviceWorkers: "block", ...opciones });
  await conAccesosDeMentira(aparato.contexto);
  const a = await aparato.pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  const poner = async (...ventanas) => {
    const datos = await leerClave(cuenta.uid, DATOS);
    await escribirClave(cuenta.uid, DATOS, { ...datos, apariencia: { ...datos.apariencia, orden: { ventanas, barra: BARRA_DE_SERIE.split(" ") } } });
    await expect.poll(() => iconosPorPagina(a), { timeout: LLEGA_EN }).toEqual(expect.arrayContaining([expect.stringContaining(ventanas.at(-1).at(-1))]));
  };
  return { cuenta, aparato, a, poner };
}

export const icono = (a, clave) => a.locator(`main [data-icono="${clave}"]`);
export const enLaBarra = (a, clave) => a.locator(`nav [data-icono="${clave}"]`);
export const losDeLaBarra = (a) => a.locator("nav [data-icono]").evaluateAll((botones) => botones.map((b) => b.dataset.icono).join(" "));
export const punto = (a, n, total) => a.getByRole("button", { name: `Página ${n} de ${total}`, exact: true });
export const puntos = (a) => a.getByRole("group", { name: "Páginas del inicio", exact: true });
export const pastilla = (a) => a.getByRole("button", { name: /^Volver al entreno/ });
export const iconosPorPagina = (a) => a.locator(".pista-inicio > div").evaluateAll((paginas) => paginas.map((p) => [...p.querySelectorAll("[data-icono]")].map((b) => b.dataset.icono).join(" ")));
export const cuantosPorPagina = async (a) => (await iconosPorPagina(a)).map((p) => p.split(" ").length).join(" ");
// Los que se ven enteros, con su nombre: entre la cabecera y los puntos, o lo que haya encima de ellos.
export const aLaVista = (a) => a.evaluate(() => {
  const arriba = document.querySelector("header").getBoundingClientRect().bottom;
  const abajo = Math.min(document.querySelector("nav").parentElement.getBoundingClientRect().top, document.querySelector(".pista-inicio").getBoundingClientRect().bottom);
  return [...document.querySelectorAll(".pista-inicio [data-icono]")].filter((b) => {
    const r = b.getBoundingClientRect();
    return r.left >= 0 && r.right <= window.innerWidth && r.top >= arriba && r.bottom <= abajo;
  }).map((b) => b.dataset.icono);
});
export const seVeLaDe = (a, clave) => expect.poll(() => aLaVista(a)).toContain(clave);
export const seDesplaza = (a) => a.evaluate(() => {
  window.scrollTo(0, 1000);
  const cuanto = window.scrollY;
  window.scrollTo(0, 0);
  return cuanto > 0;
});

// Un dedo, por el protocolo del navegador: los gestos que hace Playwright no son los de un dedo de verdad.
export async function ponerUnDedo(a) {
  const cdp = await a.context().newCDPSession(a);
  let donde = null;
  const mandar = (type, punto) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: punto ? [{ x: punto[0], y: punto[1] }] : [] });
  return {
    poner: async (punto) => { donde = punto; await mandar("touchStart", punto); },
    llevar: async (hasta, PASOS = 8) => {
      const [x, y] = donde;
      for (let i = 1; i <= PASOS; i++) {
        donde = [x + (hasta[0] - x) * (i / PASOS), y + (hasta[1] - y) * (i / PASOS)];
        await mandar("touchMove", donde);
        await a.waitForTimeout(16);
      }
    },
    levantar: () => mandar("touchEnd"),
    cortar: () => mandar("touchCancel"), // el móvil se queda con el toque: una llamada, un gesto suyo
    guardar: () => cdp.detach(),
  };
}
// Varios a la vez: `dedos(tipo, punto, punto…)`, con el mismo dedo siempre en el mismo puesto.
export async function ponerVariosDedos(a) {
  const cdp = await a.context().newCDPSession(a);
  return { cdp, dedos: (type, ...puntos) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: puntos.map(([x, y], id) => ({ x, y, id })) }) };
}
// Dos dedos que se separan, el primero en ese punto. Devuelve cuánto se ha ampliado la pantalla, y la deja como estaba.
export async function pellizcar(a, [x, y]) {
  const { cdp, dedos } = await ponerVariosDedos(a);
  await dedos("touchStart", [x, y]);
  await dedos("touchStart", [x, y], [x + 60, y + 60]);
  for (let i = 1; i <= 8; i++) {
    await dedos("touchMove", [x, y], [x + 60 + 10 * i, y + 60 + 10 * i]);
    await a.waitForTimeout(16);
  }
  await dedos("touchEnd");
  await a.waitForTimeout(200);
  const escala = await a.evaluate(() => window.visualViewport.scale);
  await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
  await cdp.detach();
  return escala;
}
// Lo arrastra de un sitio a otro. Se para antes de levantarse, como quien apunta: con impulso, las páginas del inicio siguen moviéndose solas un rato, y
// Chrome gasta en pararlas el toque siguiente. El gesto deprisa es `lanzar`.
export async function arrastrar(a, desde, hasta) {
  const dedo = await ponerUnDedo(a);
  await dedo.poner(desde);
  await dedo.llevar(hasta);
  await a.waitForTimeout(200);
  await dedo.levantar();
  await dedo.guardar();
}
// Desliza deprisa y suelta sin pararse, a 3000 px/s, que es como lo hace quien ya se lo sabe. Cada movimiento lleva puesta su hora: la velocidad es siempre
// esa, por lento que vaya el ordenador.
export async function lanzar(a, [x, y], [hastaX, hastaY]) {
  const cdp = await a.context().newCDPSession(a);
  let hora = Date.now() / 1000;
  const mandar = (type, touchPoints = []) => cdp.send("Input.dispatchTouchEvent", { type, timestamp: hora, touchPoints });
  await mandar("touchStart", [{ x, y }]);
  const segundos = Math.hypot(hastaX - x, hastaY - y) / 3000;
  const pasos = Math.max(4, Math.round(segundos / 0.008));
  for (let i = 1; i <= pasos; i++) {
    hora += segundos / pasos;
    await mandar("touchMove", [{ x: x + (hastaX - x) * (i / pasos), y: y + (hastaY - y) * (i / pasos) }]);
  }
  await mandar("touchEnd");
  await cdp.detach();
}
