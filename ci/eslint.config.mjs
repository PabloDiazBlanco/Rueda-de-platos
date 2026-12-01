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

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import { crearPlugin } from "./reglas-eslint.mjs";

const RAIZ = process.env.RAIZ_APP
  ? path.resolve(process.env.RAIZ_APP)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const leer = (ruta) => readFileSync(path.join(RAIZ, ruta), "utf8");

// ---------- Datos de la app que necesitan las reglas ----------

// Los cinco diccionarios, del mismo logica/i18n.js que usa la app (no tiene imports, así que Node lo carga tal cual).
const i18n = await import(pathToFileURL(path.join(RAIZ, "logica/i18n.js")).href);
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
const estilos = await import(pathToFileURL(path.join(RAIZ, "ui/estilos.js")).href);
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

const fooddraft = crearPlugin({ diccionarios, coloresTema, fuentes });

// ---------- Qué archivos son qué ----------

const APP = ["*.js", "*.jsx", "logica/**/*.js", "ui/**/*.js", "ui/**/*.jsx"]; // lo que llega al navegador
const VALIDACION = ["validacion/**/*.js"];
const SW = ["sw.js"];
const FUNCTIONS = ["functions/**/*.js"];
const CI = ["ci/**/*.mjs"];

// Globales del navegador que tienen nombres corrientes (`name`, `event`, `status`...): un nombre mal escrito o una
// variable que se olvidó declarar no da error, sino que lee la del navegador. La lista es la de
// confusing-browser-globals (Create React App), sin `self`, `location` y `history`, que la app usa a propósito a
// través de `window.`, y que no confunden.
const GLOBALES_CONFUSOS = [
  "addEventListener", "blur", "close", "closed", "confirm", "defaultStatus", "defaultstatus", "event", "external",
  "find", "focus", "frameElement", "frames", "innerHeight", "innerWidth", "length", "locationbar", "menubar",
  "moveBy", "moveTo", "name", "onblur", "onerror", "onfocus", "onload", "onresize", "onunload", "open", "opener",
  "opera", "outerHeight", "outerWidth", "pageXOffset", "pageYOffset", "parent", "print", "removeEventListener",
  "resizeBy", "resizeTo", "screen", "screenLeft", "screenTop", "screenX", "screenY", "scroll", "scrollbars",
  "scrollBy", "scrollTo", "scrollX", "scrollY", "status", "statusbar", "stop", "toolbar", "top",
].map((nombre) => ({ name: nombre, message: `«${nombre}» suelto es una global del navegador: usa window.${nombre} si es lo que quieres, o declara la variable.` }));

export default [
  {
    // Lo que no es código del repositorio o no se publica: local/ no está en git (en GitHub no existe), y lo demás
    // lo generan las herramientas.
    ignores: [
      "local/**", ".claude/**", "**/node_modules/**", "_site/**", "ci/test-results/**", "ci/playwright-report/**",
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

  // ---------- El código de la app (navegador) ----------
  {
    files: [...APP, ...VALIDACION],
    ignores: SW,
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.browser,
        // Babel Standalone, que index.html y validacion/index.html cargan con un <script> (lo usa cargador-ui.js).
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
      "fooddraft/localstorage-con-try": "error",
      "fooddraft/sin-storage-list": "error",
      "fooddraft/sin-overflow-a-mano": "error",
      "fooddraft/react-importado": "error",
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
    // Donde viven los colores (CLAUDE.md): el tema de Shell y los de los dibujos de la despensa y del gimnasio.
    // Y los archivos que dibujan con colores fijos a propósito, que ESLint no puede distinguir de un despiste:
    // - la comida, la nevera por dentro y la cocina: «una manzana es roja en cualquier estilo» (cabecera de
    //   ui/despensa/dibujos.jsx); los colores de la nevera ya vienen de ui/despensa/tema.js;
    // - la báscula, la animación de «¿Qué cocino?», la cadena de tuppers de «Generar» y el cuerpo del mapa
    //   corporal: dibujos con su paleta propia, de sus maquetas (cabecera de cada archivo);
    // - las banderas del selector de idioma, con sus colores oficiales;
    // - las gráficas de Cuerpo, con su criterio de colores (cabecera de ui/cuerpo/graficas.jsx) y degradados que se
    //   calculan con los números de cada color;
    // - la imagen de «Compartir», que se pinta en un <canvas>: el canvas no entiende var(--…), así que copia los
    //   colores del tema en su tabla COLORES (si el tema cambia, esa tabla se cambia a mano).
    files: [
      "ui/marco/cabecera.jsx", "ui/despensa/tema.js", "ui/entreno/gimnasio-tema.js",
      "ui/despensa/alimentos.jsx", "ui/despensa/dibujos.jsx", "ui/peso/bascula.jsx", "ui/premium/cocinando.jsx",
      "ui/menu/generando.jsx", "ui/comun/mapa-corporal.jsx", "ui/comun/idioma.jsx", "ui/cuerpo/graficas.jsx",
      "ui/comun/compartir.jsx",
    ],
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
    // Lo que Playwright ejecuta dentro de la página (page.evaluate, waitForFunction) corre en el navegador.
    files: ["ci/pruebas/**/*.mjs"],
    languageOptions: { globals: { ...globals.browser } },
  },
  {
    // Las pruebas de las reglas escriben código de ejemplo dentro de cadenas, plantillas `${…}` incluidas.
    files: ["ci/reglas-eslint.test.mjs"],
    rules: { "no-template-curly-in-string": "off" },
  },
];
