// La interfaz entera, cargada como al entrar en la app (cargador-ui.js, los adaptadores de las librerías y los iconos), y el
// lugar de un fallo cuando lo lanza una librería. Corre en Chromium y en WebKit, el motor de Safari (playwright.config.mjs): ahí
// es donde se vería que Safari trata distinto los archivos de librerias/ o las direcciones del importmap.
// Sin sesión y sin Firebase, como arranque.spec.mjs.
import { test, expect } from "@playwright/test";
import { vigilarErrores } from "./ayudas.mjs";

// Un fallo dentro de React provocado desde un archivo nuestro: `Children.only` lanza si no recibe un elemento. Se añade a la copia
// de logica/comun.js que recibe esta prueba, no al archivo. En logica/ y no en una pantalla porque Safari no dice el archivo de
// las pantallas (documentacion/backend.md, «Registro de errores y alertas»). Y sin `return` delante de la llamada: Safari quita
// de la pila una función que acaba en `return otra()`, venga el fallo de una librería o de un archivo nuestro.
const QUE_FALLA = "\nexport function fallaDentroDeReact(React) { React.Children.only(null); }\n";

// Los `import()` de auth-bootstrap.jsx, escritos igual en una pantalla: los dos pasan por el cargador, que ejecuta el código en
// una función, y desde ahí el navegador tiene que encontrar un nombre corto. Los de verdad solo se piden con sesión, y en Safari
// no se prueba nada con sesión: si allí fallaran, el motor de sincronización no arrancaría y nada más lo diría.
const QUE_IMPORTA = '\nexport const traerModulos = () => Promise.all([import("sincro-motor"), import("sincro-registro"), import("sincro-cola")]);\n';

// Sin service worker: al instalarse se pone a contestar las peticiones de la página, y las copias cambiadas de esta prueba no llegarían.
test.use({ serviceWorkers: "block" });

test("la interfaz se carga con sus iconos y se pinta, y un fallo dentro de una librería dice qué archivo nuestro la llamó", async ({ page }) => {
  await page.route("**/logica/comun.js", async (ruta) => {
    const respuesta = await ruta.fetch();
    await ruta.fulfill({ response: respuesta, body: (await respuesta.text()) + QUE_FALLA });
  });
  await page.route("**/ui/ajustes/licencias.jsx", async (ruta) => {
    const respuesta = await ruta.fetch();
    await ruta.fulfill({ response: respuesta, body: (await respuesta.text()) + QUE_IMPORTA });
  });
  const vigilancia = vigilarErrores(page);
  await page.goto("./index.html");

  const visto = await page.evaluate(async () => {
    const [{ default: React }, { createRoot }, { piezas }, { cargarApp, archivosDeLaApp }, comun, { lugarDeLaPila }] = await Promise.all(
      ["react", "react-dom/client", "lucide-react", "cargador-ui", "comun", "registro-errores"].map((nombre) => import(nombre))
    );
    const app = await cargarApp();
    // Una pantalla de verdad con iconos y con estado (licencias.jsx: un botón que despliega un texto).
    const { SeccionLicencias, traerModulos } = await cargarApp({ entrada: "ui/ajustes/licencias.jsx" });
    const caja = document.body.appendChild(document.createElement("div"));
    createRoot(caja).render(React.createElement(SeccionLicencias, { idioma: "es" }));
    const pintado = async (listo) => { while (!listo()) await new Promise((seguir) => setTimeout(seguir, 20)); };
    await pintado(() => caja.querySelector("button svg"));
    caja.querySelector("button").click();
    await pintado(() => caja.querySelector("[lang=en]"));

    const [{ crearMotor }, { registroDeLaApp }, { cargarConReintentos }] = await traerModulos();

    const archivos = archivosDeLaApp();
    let fallo;
    try {
      comun.fallaDentroDeReact(React);
    } catch (e) {
      fallo = e;
    }
    return {
      app: typeof app.default, icono: typeof piezas.ChevronDown, importados: [crearMotor, registroDeLaApp, cargarConReintentos].map((f) => typeof f),
      deLibrerias: archivos.filter((r) => /^(?:librerias|adaptadores)\//.test(r) || r.includes("://")),
      lugar: lugarDeLaPila(fallo, { base: new URL("./", document.baseURI).href, archivos }), pila: fallo.stack,
    };
  });

  // En el registro, por si hace falta una pila nueva para validacion/pilas-reales.js.
  console.log(visto.pila);
  expect(visto.pila, "el primer archivo de la pila es de React").toMatch(/^[^/]*(?:https?:\/\/reactjs\.org\S*[^/]*)?https?:\/\/[^/]+\/librerias\/react-/);
  expect({ ...visto, pila: "" }).toEqual({ app: "function", icono: "object", importados: ["function", "function", "function"], deLibrerias: [], lugar: expect.stringMatching(/^logica\/comun\.js:\d+:\d+$/), pila: "" });
  expect(vigilancia.errores).toEqual([]);
});
