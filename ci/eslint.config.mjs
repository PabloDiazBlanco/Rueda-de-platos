// ESLint de FoodDraft (punto 15b-2 del plan; documentacion/pruebas-automaticas.md, «ESLint»).
//
// Lee el código sin ejecutarlo y señala lo que casi seguro es un fallo: un nombre mal escrito, un hook de React
// donde no puede ir, un efecto que no se entera de un cambio... y las reglas de CLAUDE.md que se pueden mirar así
// (reglas-eslint.mjs). Solo reglas que encuentran fallos, no gustos: sin formateador (Prettier reformatearía todo el
// código de golpe sin arreglar nada) y sin reglas de estilo.
//
// Se ejecuta desde la raíz del repositorio con esta configuración: `npm run lint` en ci/ (que hace
// `cd .. && eslint --config ci/eslint.config.mjs`). Con --config, ESLint toma las rutas de `files` e `ignores`
// desde la carpeta donde se lanza, así que van relativas a la raíz. Para usar una copia de ci/ instalada fuera de
// OneDrive, RAIZ_APP dice dónde está el repositorio (como en playwright.config.mjs).
//
// Los errores paran el flujo de GitHub (y con él, la publicación); los avisos solo se enseñan.
//
// Las reglas de Sonar (REGLAS_DE_SONAR) se exigen solo a lo nuevo: lo que ya había el día que entraron está apuntado en
// eslint-suppressions.json, y supresiones.mjs vigila que esa lista solo encoja.

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import sonar from "eslint-plugin-sonarjs";
import { crearPlugin } from "./reglas-eslint.mjs";

const RAIZ = process.env.RAIZ_APP
  ? path.resolve(process.env.RAIZ_APP)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const leer = (ruta) => readFileSync(path.join(RAIZ, ruta), "utf8");

// Un módulo de la app cargado en Node. Funciona con los que no importan nada y no tocan el navegador al cargarse; si un
// día no es así, el error dice qué pasa (si no, ESLint diría «Oops! Something went wrong!» sin más).
async function cargarDeLaApp(ruta, para) {
  try {
    return await import(pathToFileURL(path.join(RAIZ, ruta)).href);
  } catch (e) {
    throw new Error(
      `ci/eslint.config.mjs no ha podido cargar ${ruta} (lo necesita para ${para}): ${e.message}. ` +
        "La configuración lo carga en Node, así que tiene que poder cargarse sin imports por nombre corto y sin usar el " +
        "navegador al cargarse (documentacion/pruebas-automaticas.md, «Cómo leer un fallo»).",
      { cause: e },
    );
  }
}

// ---------- Datos de la app que necesitan las reglas ----------

// Los cinco diccionarios, del mismo logica/i18n.js que usa la app (cada uno es un archivo, que trae él).
const i18n = await cargarDeLaApp("logica/i18n.js", "mirar las claves de texto");
const llegados = await i18n.cargarTodosLosIdiomas();
if (llegados.includes(false)) throw new Error("ci/eslint.config.mjs no ha podido cargar los textos de algún idioma: ¿tiene un error de sintaxis algún logica/i18n-<idioma>.js?");
const diccionarios = Object.fromEntries(
  i18n.IDIOMAS_DISPONIBLES.map(({ key }) => [key, new Set(i18n.clavesDeIdioma(key))]),
);

// Los colores del tema: las variables de Shell (ui/marco/cabecera.jsx) que valen un color, para que el mensaje de
// un color a mano diga qué variable usar si ya existe.
const coloresTema = {};
for (const m of leer("ui/marco/cabecera.jsx").matchAll(/"(--[\w-]+)":\s*"(#[0-9a-fA-F]{3,8}|rgba?\([^"]*\))"/g)) {
  coloresTema[m[1]] = m[2];
}

// Los nombres de fuente de ui/estilos.js, sin las familias genéricas (serif, sans-serif, monospace), que solas no
// dicen nada: lo que no debe aparecer a mano en ui/ es «Georgia», «IBM Plex Mono»...
const estilos = await cargarDeLaApp("ui/estilos.js", "saber qué nombres de fuente no van a mano");
const GENERICAS = new Set(["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui"]);
const fuentes = [
  ...new Set(
    [estilos.FUENTE_TEXTO, estilos.FUENTE_TITULOS, estilos.FUENTE_MONO]
      .flatMap((f) => f.split(","))
      .map((f) => f.trim().replace(/^['"]|['"]$/g, ""))
      .filter((f) => f && !GENERICAS.has(f)),
  ),
];

// Los módulos de logica/, por su nombre corto, del importmap de index.html: es lo único que logica/ puede importar.
const importmap = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(leer("index.html"))[1]).imports;
const modulosLogica = Object.entries(importmap)
  .filter(([, ruta]) => ruta.startsWith("./logica/"))
  .map(([nombre]) => nombre);
if (modulosLogica.length === 0) throw new Error("eslint.config.mjs: no encuentro los módulos de logica/ en el importmap de index.html");

// Las palabras que se escriben tal cual en el JSX porque no se traducen (fooddraft/texto-en-jsx): las unidades, las
// marcas (CLAUDE.md, «Nombre») y la «x» de «3x» (veces), que es igual en los cinco idiomas. Las iniciales de los macros
// ya no están: se traducen (macro.letra.*: F de «fat» en inglés, K de «karbohidratoa» en euskera), y así una «P», «G» o
// «C» escrita a mano vuelve a dar aviso.
const TEXTOS_QUE_NO_SE_TRADUCEN = ["g", "kg", "cm", "km", "kcal", "RIR", "FoodDraft", "FitDraft", "x"];

// Los códigos del registro de errores (fooddraft/codigo-de-error).
const registro = await cargarDeLaApp("logica/registro-errores.js", "saber qué códigos de error existen");
const codigosDeError = new Set(Object.keys(registro.CODIGOS));

const fooddraft = crearPlugin({ diccionarios, coloresTema, fuentes, textosQueNoSeTraducen: TEXTOS_QUE_NO_SE_TRADUCEN, codigosDeError });

// ---------- Qué archivos son qué ----------

const APP = ["*.js", "*.jsx", "adaptadores/**/*.js", "logica/**/*.js", "ui/**/*.js", "ui/**/*.jsx"]; // lo que llega al navegador
const VALIDACION = ["validacion/**/*.js"];
const SW = ["sw.js"];
const FUNCTIONS = ["functions/**/*.js"];
const CI = ["ci/**/*.mjs"];

// Globales del navegador que tienen nombres corrientes (`name`, `event`, `status`, `history`...): un nombre mal escrito
// o una variable que se olvidó declarar no da error, sino que lee la del navegador (un prop `history` que no se sacó de
// los props leería `window.history`, que también tiene `length`). La lista es la de confusing-browser-globals (Create
// React App) menos `location`, que auth-bootstrap.jsx usa suelta a propósito (`location.reload()`...).
const GLOBALES_CONFUSOS = [
  "addEventListener", "blur", "close", "closed", "confirm", "defaultStatus", "defaultstatus", "event", "external",
  "find", "focus", "frameElement", "frames", "history", "innerHeight", "innerWidth", "length", "locationbar",
  "menubar", "moveBy", "moveTo", "name", "onblur", "onerror", "onfocus", "onload", "onresize", "onunload", "open",
  "opener", "opera", "outerHeight", "outerWidth", "pageXOffset", "pageYOffset", "parent", "print",
  "removeEventListener", "resizeBy", "resizeTo", "screen", "screenLeft", "screenTop", "screenX", "screenY", "scroll",
  "scrollbars", "scrollBy", "scrollTo", "scrollX", "scrollY", "self", "status", "statusbar", "stop", "toolbar", "top",
].map((nombre) => ({ name: nombre, message: `«${nombre}» suelto es una global del navegador: usa window.${nombre} si es lo que quieres, o declara la variable.` }));

// ---------- Las reglas de Sonar ----------
//
// Una selección a mano de eslint-plugin-sonarjs (el complemento de SonarSource, LGPL-3.0: es una herramienta de pruebas
// y no se publica con la app). El complemento trae más de doscientas; aquí solo las que encuentran fallos y pueden
// encontrarlos aquí: a muchas les faltan los tipos de TypeScript o una librería que no usamos (lodash, Chai) y, sin eso, no
// se quejan: se quedan calladas. Por eso cada una tiene en reglas-eslint.test.mjs un ejemplo que tiene que marcar. Cuáles se
// descartan y por qué: documentacion/pruebas-automaticas.md, «Las reglas de Sonar».
//
// Cada regla se escribe con su nombre completo: supresiones.mjs lee este archivo para saber cuáles son nuevas en la rama.
const REGLAS_DE_SONAR = {
  // Lo que cuesta seguir una función: suma por cada if, bucle, && mezclado con ||..., y más cuanto más adentro. 15 es el
  // límite de Sonar. No es un fallo en sí, pero es donde se esconden: por encima, la función se parte.
  "sonarjs/cognitive-complexity": ["error", 15],

  // Copiar y pegar sin cambiar lo que había que cambiar, y condiciones que no deciden nada:
  "sonarjs/no-identical-expressions": "error", // a.x === b.x && a.x === b.x: el segundo tenía que ser otra cosa
  "sonarjs/no-all-duplicated-branches": "error", // las dos ramas de un if o de un ? : hacen lo mismo
  "sonarjs/no-element-overwrite": "error", // o[k] = 1; o[k] = 2 (o Map.set): el primero se pierde sin haberse leído
  "sonarjs/no-gratuitous-expressions": "error", // una condición que a esas alturas ya se sabe cómo sale
  "sonarjs/no-invariant-returns": "error", // una función con varios return que devuelve siempre lo mismo
  "sonarjs/no-extra-arguments": "error", // se pasa un argumento que la función no recibe: nadie lo mira
  "sonarjs/arguments-order": "error", // g(alto, ancho) cuando la función recibe (ancho, alto)
  "sonarjs/no-use-of-empty-return-value": "error", // se usa lo que devuelve una función que no devuelve nada
  "sonarjs/non-existent-operator": "error", // a =- 1 (o =+): asigna -1, no resta
  "sonarjs/comma-or-logical-or-case": "error", // case 1 || 2: solo mira el 1

  // Listas, bucles, errores y expresiones regulares:
  "sonarjs/no-unused-collection": "error", // una lista que se llena y no se lee nunca
  "sonarjs/no-empty-collection": "error", // una lista que se lee y no se llena nunca
  "sonarjs/no-collection-size-mischeck": "error", // a.length >= 0: siempre es cierto
  "sonarjs/misplaced-loop-counter": "error", // for (i…; i < n; j++): el contador que avanza es otro
  "sonarjs/no-useless-increment": "error", // i = i++: se queda igual
  "sonarjs/no-unthrown-error": "error", // new Error("…") sin throw: no pasa nada
  "sonarjs/stateful-regex": "error", // la misma /…/g con .test() de dos textos: se acuerda de dónde iba y se salta el segundo
  "sonarjs/anchor-precedence": "error", // /^a|b|c$/: el ^ es solo de la a y el $ solo de la c

  // React:
  "sonarjs/no-hook-setter-in-body": "error", // setX() en cada pintada: se repinta sin parar
  "sonarjs/no-useless-react-setstate": "error", // setX(x): no cambia nada
  "sonarjs/no-uniq-key": "error", // key={Math.random()}: React lo rehace todo en cada pintada (y se pierde el foco)

  // Las pruebas que pasan sin comprobar nada:
  "sonarjs/no-incomplete-assertions": "error", // expect(x) sin nada detrás
  "sonarjs/no-trivial-assertions": "error", // assert.ok(true)
};

// ---------- Un expect de Playwright sin await ----------
//
// `expect(boton).toBeVisible()` sin await: la prueba sigue sin esperar la respuesta y pasa aunque el botón no esté. Sonar
// tiene una regla para esto (async-test-assertions), pero solo mira donde `expect` viene de @playwright/test, y las
// pruebas de la app lo reciben de ayudas-app.mjs. Aquí se mira la forma: una de las comprobaciones que esperan, o un
// expect.poll, sola en su línea.
const COMPROBACIONES_QUE_ESPERAN =
  "^to(Be(Visible|Hidden|Enabled|Disabled|Checked|Attached|Editable|Empty|Focused|InViewport|OK)|" +
  "Have(Text|URL|Count|Value|Values|Attribute|CSS|Class|Id|Title|Role|Screenshot|JSProperty|AccessibleName|AccessibleDescription|AccessibleErrorMessage)|" +
  "Contain(Text|Class)|Pass|MatchAriaSnapshot)$";
const EXPECT_SIN_AWAIT = [
  `[callee.property.name=/${COMPROBACIONES_QUE_ESPERAN}/]`,
  "[callee.object.callee.object.name='expect'][callee.object.callee.property.name='poll']", // expect.poll(…).toBe(…)
  "[callee.object.object.callee.object.name='expect'][callee.object.object.callee.property.name='poll']", // con .not
].map((llamada) => ({
  selector: `ExpressionStatement > CallExpression${llamada}`,
  message: "Falta el await: sin él, la prueba sigue sin esperar esta comprobación y pasa aunque no se cumpla.",
}));

export default [
  {
    // Lo que no es código del repositorio o no se publica: local/ no está en git (en GitHub no existe), y lo demás
    // lo generan las herramientas. librerias/ sí se publica, pero no es nuestro: son copias que no se tocan.
    ignores: [
      "local/**", ".claude/**", "**/node_modules/**", "_site/**", "ci/test-results/**", "ci/playwright-report/**",
      "ci/informe-mutacion/**", "librerias/**",
    ],
  },
  {
    // ESLint avisa de los comentarios `eslint-disable` que ya no hacen falta: así no se acumulan excepciones viejas.
    linterOptions: { reportUnusedDisableDirectives: "error" },
  },

  // ---------- Reglas generales: las que encuentran fallos ----------
  {
    files: [...APP, ...VALIDACION, ...SW, ...FUNCTIONS, ...CI],
    rules: {
      ...js.configs.recommended.rules,
      // Un nombre declarado y nunca usado suele ser un olvido (o un resto). Los argumentos de una función y el error
      // de un catch no: a veces se ponen para documentar la firma o no hacen falta. `React` tampoco: el JSX lo usa
      // (Babel lo convierte en React.createElement) aunque ESLint no lo vea; que esté importado donde hay JSX lo
      // mira fooddraft/react-importado.
      "no-unused-vars": [
        "error",
        { args: "none", caughtErrors: "none", ignoreRestSiblings: true, varsIgnorePattern: "^React$" },
      ],
      // Fuera de las recomendadas, las que encuentran fallos de verdad:
      "no-self-compare": "error", // x === x (casi siempre, otra variable mal escrita; para NaN, Number.isNaN)
      "array-callback-return": ["error", { checkForEach: false }], // un .map/.filter que no devuelve nada
      "no-template-curly-in-string": "error", // "${x}" con comillas normales: no sustituye nada
      "no-unmodified-loop-condition": "error", // un bucle cuya condición no cambia dentro
      "no-unreachable-loop": "error", // un bucle que siempre sale en la primera vuelta
      "no-constructor-return": "error",
      // Un bloque vacío suele ser un olvido, pero un `catch {}` vacío es a propósito: la app lo usa para lo que
      // puede fallar sin que importe (leer un JSON viejo, localStorage bloqueado).
      "no-empty": ["error", { allowEmptyCatch: true }],
      // Ejecutar texto como código: un agujero si el texto llega de fuera. El único sitio que lo necesita
      // (cargador-ui.js, el código que Babel acaba de transformar) lo dice con un comentario.
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
    },
  },

  // Las de Sonar, en su propio bloque: así se ve de un vistazo cuáles son y dónde se exigen (en todo).
  {
    files: [...APP, ...VALIDACION, ...SW, ...FUNCTIONS, ...CI],
    plugins: { sonarjs: sonar },
    rules: REGLAS_DE_SONAR,
  },

  // ---------- El código de la app (navegador) ----------
  {
    files: [...APP, ...VALIDACION],
    ignores: SW,
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.browser,
        // Babel Standalone, que cargador-ui.js trae con un <script> cuando hay algo que transformar.
        Babel: "readonly",
      },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { "react-hooks": reactHooks, fooddraft },
    rules: {
      "no-restricted-globals": ["error", ...GLOBALES_CONFUSOS],
      // Un hook (useState, useEffect, los de ui/estado/...) dentro de un if, de un bucle o después de un return:
      // React los cuenta por orden, y si el orden cambia entre dos pintadas, la pantalla se rompe o enseña datos de
      // otra cosa. Siempre es un fallo.
      "react-hooks/rules-of-hooks": "error",
      // Un efecto (useEffect, useMemo, useCallback) que usa un dato que no está en su lista: no se entera cuando
      // cambia y enseña lo de antes. Tiene falsos avisos (a veces se deja fuera a propósito), así que de momento
      // es aviso (D4 del plan) y se repasan uno a uno.
      "react-hooks/exhaustive-deps": "warn",
    },
  },

  // Las reglas de CLAUDE.md que valen para todo lo que llega al navegador.
  {
    files: APP,
    ignores: SW,
    rules: {
      "fooddraft/clave-i18n": "error",
      "fooddraft/codigo-de-error": "error",
      "fooddraft/localstorage-con-try": "error",
      "fooddraft/sin-storage-list": "error",
      "fooddraft/sin-overflow-a-mano": "error",
      "fooddraft/react-importado": "error",
      "fooddraft/texto-en-jsx": "error",
    },
  },
  {
    // El único sitio donde se toca el scroll del body: el que lleva la cuenta de las capas abiertas.
    files: ["ui/comun/bloqueo-scroll.js"],
    rules: { "fooddraft/sin-overflow-a-mano": "off" },
  },

  // logica/: cálculo puro. Solo importa otros módulos de logica/, por nombre corto (CLAUDE.md): ni ui/, ni app.jsx,
  // ni React, ni rutas relativas (el importmap es el que dice dónde está cada uno).
  {
    files: ["logica/**/*.js"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: `^(?!(?:${modulosLogica.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})$)`,
              message:
                "logica/ solo importa otros módulos de logica/, por su nombre corto del importmap (CLAUDE.md). Si es un módulo nuevo de logica/, regístralo en los dos importmaps y en FILES_TO_CACHE de sw.js.",
            },
          ],
        },
      ],
    },
  },

  {
    // La excepción: logica/i18n.js trae los textos de cada idioma por su ruta (el porqué, en su cabecera).
    files: ["logica/i18n.js"],
    rules: { "no-restricted-imports": ["error", { patterns: [{ regex: "^(?!\\./i18n-(?:es|en|ca|gl|eu)\\.js$)", message: "logica/i18n.js solo importa los textos de los idiomas (./i18n-<idioma>.js)." }] }] },
  },

  // ui/: lo de la interfaz.
  {
    files: ["ui/**/*.js", "ui/**/*.jsx"],
    rules: {
      // Un color que el tema ya tiene, escrito a mano: error (siempre se puede escribir var(--…)). Uno que el tema
      // no tiene: aviso, para decidir si va al tema. El blanco, el negro y las transparencias de un color del tema no
      // cuentan (reglas-eslint.mjs, «clasificarColor»).
      "fooddraft/color-del-tema": "error",
      "fooddraft/color-a-mano": "warn",
      "fooddraft/fuente-a-mano": "error",
      "fooddraft/ui-sin-uso-al-cargar": "error",
    },
  },
  {
    // Donde viven los colores (CLAUDE.md): el tema de Shell y los de los dibujos de la despensa, del gimnasio, del inicio y del muñeco.
    files: ["ui/marco/cabecera.jsx", "ui/ajustes/tema.js", "ui/despensa/tema.js", "ui/servido/tema.js", "ui/entreno/gimnasio-tema.js", "ui/inicio/tema.js", "ui/catalogo/tema.js", "ui/cuerpo/tema.js", "ui/inicio/fondos.js", "ui/avatar/tema.js"],
    rules: { "fooddraft/color-del-tema": "off", "fooddraft/color-a-mano": "off" },
  },
  {
    // Los archivos que dibujan con una paleta propia a propósito: sus colores que el tema no tiene no son un despiste,
    // así que no se avisa de ellos. Los que el tema sí tiene se siguen marcando (van con var(--…), que en un SVG
    // dentro de la app funciona igual), salvo en los tres archivos del bloque siguiente.
    // - la báscula, la animación de «¿Qué cocino?», la cadena de tuppers de «Generar» y el cuerpo del mapa corporal:
    //   dibujos con su paleta, de sus maquetas (cabecera de cada archivo);
    // - las gráficas de Cuerpo, con su criterio de colores (cabecera de ui/cuerpo/graficas.jsx) y colores que se
    //   mezclan con números (degradados, el tono de cada variable).
    files: [
      "ui/peso/bascula.jsx", "ui/premium/cocinando.jsx", "ui/menu/generando.jsx", "ui/comun/mapa-corporal.jsx",
      "ui/cuerpo/graficas.jsx",
    ],
    rules: { "fooddraft/color-a-mano": "off" },
  },
  {
    // Y donde tampoco se marca el color del tema, porque coincide por casualidad o no se puede escribir con var():
    // - la comida, la nevera por dentro y la cocina: «una manzana es roja en cualquier estilo» (cabecera de
    //   ui/despensa/dibujos.jsx); un marrón de pan que es igual que --coffee no es «el café de la app». Los colores de
    //   la nevera vienen de ui/despensa/tema.js;
    // - las banderas del selector de idioma, con sus colores oficiales;
    // - la imagen de «Compartir», que se pinta en un <canvas>: el canvas no entiende var(--…), así que copia los
    //   colores del tema en su tabla COLORES (si el tema cambia, esa tabla se cambia a mano).
    files: ["ui/despensa/alimentos.jsx", "ui/despensa/dibujos.jsx", "ui/ajustes/idioma.jsx", "ui/comun/compartir.jsx"],
    rules: { "fooddraft/color-del-tema": "off", "fooddraft/color-a-mano": "off" },
  },
  {
    // Donde viven las fuentes.
    files: ["ui/estilos.js"],
    rules: { "fooddraft/fuente-a-mano": "off" },
  },

  // ---------- validacion/ ----------
  // Las pruebas en el navegador. Las reglas de CLAUDE.md sobre la interfaz no van con ellas (crean datos a mano,
  // con claves y textos de prueba).

  // ---------- sw.js: el service worker ----------
  {
    files: SW,
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "script",
      globals: {
        ...globals.serviceworker,
        // Lo deja importScripts (el SDK «compat» de Firebase, sw.js).
        firebase: "readonly",
      },
    },
  },

  // ---------- functions/: las Cloud Functions (Node, CommonJS) ----------
  {
    files: FUNCTIONS,
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "commonjs",
      globals: { ...globals.node },
    },
  },

  // ---------- ci/: estas pruebas (Node, módulos) ----------
  {
    files: CI,
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.node },
    },
  },
  {
    // Lo que Playwright ejecuta dentro de la página (page.evaluate, waitForFunction, addInitScript) corre en el
    // navegador. El corredor de la mutación (15b-4) también abre validacion/ con Playwright.
    files: ["ci/pruebas/**/*.mjs", "ci/pruebas-app/**/*.mjs", "ci/mutacion/corredor-validacion.mjs"],
    languageOptions: { globals: { ...globals.browser } },
  },
  {
    files: ["ci/pruebas/**/*.mjs", "ci/pruebas-app/**/*.mjs"],
    rules: { "no-restricted-syntax": ["error", ...EXPECT_SIN_AWAIT] },
  },
  {
    // Las pruebas de las reglas escriben código de ejemplo dentro de cadenas, plantillas `${…}` incluidas.
    files: ["ci/reglas-eslint.test.mjs"],
    rules: { "no-template-curly-in-string": "off" },
  },
];
