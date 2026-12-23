// Pruebas de las reglas propias de ESLint (reglas-eslint.mjs) y de la configuración entera (eslint.config.mjs):
// `npm run test:eslint` en ci/ (node --test). Corren en GitHub con ESLint, en el mismo trabajo.
//
// Cada regla se prueba como manda documentacion/pruebas-automaticas.md («Cómo se añade una prueba»): con lo que
// tiene que marcar (roto a propósito) y con lo que no (casos parecidos que están bien), para que no se quede callada
// ni marque de más. La parte de la configuración comprueba lo que el plan pide de esta subfase: un hook dentro de un
// if es un error, y logica/ no puede importar la interfaz.
//
// Las reglas de Sonar no son nuestras, pero también llevan casos: que cada una marca aquí lo que se espera de ella (alguna
// se queda callada, sin avisar, si le falta algo), que lo viejo apuntado no sale y lo nuevo sí, y que la lista de lo viejo
// solo encoge (supresiones.mjs).

import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RuleTester, ESLint } from "eslint";
import { crearPlugin, clasificarColor, componentes, patronesDeClave } from "./reglas-eslint.mjs";
import { problemas, totales } from "./supresiones.mjs";
import configuracion from "./eslint.config.mjs";

// RuleTester necesita describe/it: los de node:test.
RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

// ---------- Datos de juguete ----------

const todos = ["a.uno", "a.dos", "menu.frase1", "menu.frase2", "feedback.x.asunto", "feedback.y.asunto"];
const diccionarios = {
  es: new Set(todos),
  en: new Set(todos),
  ca: new Set(todos),
  gl: new Set(todos),
  eu: new Set(todos.filter((k) => k !== "a.dos" && k !== "menu.frase2")), // al euskera le faltan dos
};
const coloresTema = { "--green": "#2f6b4f", "--card": "#fffdf7", "--cristal": "rgba(255,253,247,0.60)" };
const fuentes = ["Helvetica Neue", "Arial", "Georgia", "Times New Roman", "IBM Plex Mono"];
const { rules } = crearPlugin({ diccionarios, coloresTema, fuentes, textosQueNoSeTraducen: ["kg", "kcal", "P", "FoodDraft"], codigosDeError: new Set(["datos.cargar", "datos.tope"]) });

const tester = new RuleTester({
  languageOptions: { ecmaVersion: "latest", sourceType: "module", parserOptions: { ecmaFeatures: { jsx: true } } },
});
const conT = (codigo) => `import { t } from "i18n";\n${codigo}`;

// ---------- Claves de texto ----------

tester.run("clave-i18n", rules["clave-i18n"], {
  valid: [
    conT(`t(idioma, "a.uno");`),
    conT("t(idioma, `a.uno`);"),
    conT("t(idioma, `feedback.${clave}.asunto`);"), // plantilla: encaja con las dos, que están en los cinco
    conT(`t(idioma, "feedback." + clave + ".asunto");`),
    conT(`t(idioma, variable);`), // sin trozo fijo: no se puede mirar
    `const t = (a, b) => b; t(idioma, "no.existe");`, // un t que no es el de i18n
    `import { t as traducir } from "i18n"; function t(a, b) {} t(idioma, "no.existe");`,
    conT(`function f(t) { return t(1, "no.existe"); }`), // un parámetro que tapa al import
    conT(`t(idioma, "a.uno" + sufijo);`), // lo variable puede ir vacío: encaja con la clave base
    `const META = { proteina: { labelKey: "a.uno" } }; const V = [{ textoKey: "feedback.x.asunto" }];`,
    `const c = { slotKey: "protein", apiKey: "AIza-no-es-una-clave-de-texto" };`, // otras «…Key» no son textos
  ],
  invalid: [
    { code: conT(`t("a.uno");`), errors: [{ message: /t\(\) necesita el idioma y la clave/ }] },
    { code: `const META = { proteina: { labelKey: "a.tres" } };`, errors: [{ message: /«a\.tres» no está/ }] },
    { code: `const V = [{ textoKey: "a.dos" }];`, errors: [{ message: /Falta el texto en eu: «a\.dos»/ }] },
    { code: `const a = <Paso tituloKey="a.tres" />;`, errors: [{ message: /«a\.tres» no está/ }] }, // también como prop
    { code: `const a = <Paso labelKey={"a.dos"} />;`, errors: [{ message: /Falta el texto en eu/ }] },
    { code: conT(`t(idioma, "no.existe");`), errors: [{ message: /«no\.existe» no está en el diccionario español/ }] },
    { code: conT(`t(idioma, "a.dos");`), errors: [{ message: /Falta el texto en eu: «a\.dos»/ }] },
    { code: conT(`t(idioma, cond ? "a.uno" : "a.tres");`), errors: [{ message: /«a\.tres» no está/ }] },
    { code: conT("t(idioma, `zz.${x}`);"), errors: [{ message: /Ninguna clave del diccionario español encaja con «zz\.…»/ }] },
    // Un patrón que encaja con varias, y en eu falta una de ellas.
    { code: conT(`t(idioma, "menu.frase" + n);`), errors: [{ message: /Falta el texto en eu: «menu\.frase2»/ }] },
    { code: `import { t as tr } from "i18n"; tr(idioma, "no.existe");`, errors: 1 },
  ],
});

describe("patronesDeClave: una suma de números es una sola cosa variable", () => {
  it("«menu.frase» + (i % 5 + 1) es menu.frase + algo", () => {
    const n = { type: "BinaryExpression", operator: "+", left: { type: "Literal", value: "menu.frase" }, right: {
      type: "BinaryExpression", operator: "+",
      left: { type: "BinaryExpression", operator: "%", left: { type: "Identifier", name: "i" }, right: { type: "Literal", value: 5 } },
      right: { type: "Literal", value: 1 },
    } };
    const [p] = patronesDeClave(n);
    assert.equal(p.texto, "menu.frase…");
    assert.ok(p.regex.test("menu.frase3"));
    assert.ok(p.regex.test("menu.frase")); // lo variable puede ir vacío
  });
});

// ---------- Colores ----------

describe("clasificarColor", () => {
  const tema = Object.entries(coloresTema).map(([nombre, valor]) => ({ nombre, rgba: componentes(valor) }));
  const casos = [
    ["#fff", "neutro"], ["#FFFFFF", "neutro"], ["#000", "neutro"], ["rgba(0,0,0,0.25)", "neutro"], ["rgba(255, 255, 255, 0.7)", "neutro"],
    ["#2F6B4F", { variable: "--green" }], ["rgb(47, 107, 79)", { variable: "--green" }],
    ["rgba(255,253,247,0.60)", { variable: "--cristal" }], // igual del todo a --cristal, no «transparencia de --card»
    ["rgba(255,253,247,0.92)", "transparencia"], ["rgba(47,107,79,0.14)", "transparencia"],
    ["#123456", "otro"], ["rgb(", "otro"], ["hsl(", "otro"],
  ];
  for (const [color, esperado] of casos) {
    it(`${color} → ${JSON.stringify(esperado)}`, () => assert.deepEqual(clasificarColor(color, tema), esperado));
  }
});

tester.run("color-del-tema", rules["color-del-tema"], {
  valid: [
    `const a = { color: "var(--green)", background: "#fff", boxShadow: "0 2px 8px rgba(0,0,0,0.2)" };`,
    `const b = "rgba(47,107,79,0.3)";`, // transparencia del tema
    `const c = "#123456";`, // no es del tema: lo marca la otra regla
    `const d = "&#123; id #abcdefg";`, // una entidad HTML y algo que no es un color
  ],
  invalid: [
    { code: `const a = { color: "#2F6B4F" };`, errors: [{ message: /«#2F6B4F» es el color del tema --green: escribe var\(--green\)/ }] },
    { code: `const a = <rect fill="#fffdf7" />;`, errors: [{ message: /var\(--card\)/ }] },
    { code: "const a = `1px solid ${x} rgb(47,107,79)`;", errors: 1 },
  ],
});

tester.run("color-a-mano", rules["color-a-mano"], {
  valid: [`const a = "#2f6b4f";`, `const b = "#fff";`, `const c = "rgba(47,107,79,0.35)";`], // del tema, neutro, transparencia
  invalid: [
    { code: `const a = { background: "#123456" };`, errors: [{ message: /«#123456»\) que no está en el tema/ }] },
    { code: "const a = `rgb(${r},0,0)`;", errors: 1 }, // calculado: no se puede saber
  ],
});

// ---------- Fuentes ----------

tester.run("fuente-a-mano", rules["fuente-a-mano"], {
  valid: [
    `const a = { fontFamily: FUENTE_TITULOS };`,
    `const b = "serif";`,
    `const c = "Georgiana";`, // otra palabra que empieza igual
    "const d = `input { font-family: ${FUENTE_TEXTO}; }`;",
  ],
  invalid: [
    { code: `const a = { fontFamily: "Georgia, serif" };`, errors: [{ message: /«Georgia»/ }] },
    { code: "const a = `input { font-family: 'Helvetica Neue', Arial; }`;", errors: [{ message: /«Helvetica Neue»/ }] },
  ],
});

// ---------- localStorage ----------

tester.run("localstorage-con-try", rules["localstorage-con-try"], {
  valid: [
    `try { localStorage.getItem("fooddraft:x"); } catch (e) {}`,
    `try { claves.forEach((k) => localStorage.removeItem(k)); } catch {}`,
    `try { claves.sort((a, b) => localStorage.getItem(a) - localStorage.getItem(b)); } catch {}`, // sort, en el momento
    `try { const todas = Object.keys(localStorage); } catch {}`,
    `function leer() { try { return window.localStorage.getItem("k"); } catch { return null; } }`,
    `const hay = typeof localStorage !== "undefined";`,
    `function f(localStorage) { return localStorage.getItem("k"); }`, // una variable local que se llama igual
  ],
  invalid: [
    { code: `localStorage.getItem("k");`, errors: [{ message: /localStorage fuera de un try/ }] },
    { code: `window.localStorage.setItem("k", "v");`, errors: 1 },
    { code: `const todas = Object.keys(localStorage);`, errors: 1 }, // leer la global ya lanza
    { code: `const ls = window.localStorage;`, errors: 1 },
    { code: `sessionStorage.setItem("k", "v");`, errors: [{ message: /sessionStorage fuera de un try/ }] },
    { code: `try { setTimeout(() => localStorage.setItem("k", "v")); } catch {}`, errors: 1 }, // se ejecuta después
    { code: `try { x(); } catch { localStorage.removeItem("k"); }`, errors: 1 }, // dentro del catch no protege
    { code: `const hay = typeof localStorage !== "undefined" && localStorage.getItem("k");`, errors: 1 },
  ],
});

// ---------- storage.list y el scroll ----------

tester.run("codigo-de-error", rules["codigo-de-error"], {
  valid: [
    `registrarError("datos.cargar", e);`,
    `window.registrarError(lleno ? "datos.tope" : "datos.cargar");`,
    `export function registrarError(codigo, error) { window.registrarError(codigo, error); }`, // pasa el que le dan
    `const apuntarError = (codigo, e) => { alError(codigo, e); }; apuntarError("datos.tope");`,
    `otra("no.existe"); registro.registrar("no.existe");`,
  ],
  invalid: [
    { code: `registrarError("no.existe", e);`, errors: [{ message: /«no\.existe» no está en CODIGOS/ }] },
    { code: `window.registrarError(lleno ? "datos.tope" : "no.existe");`, errors: [{ message: /«no\.existe»/ }] },
    { code: `apuntarError("no.existe");`, errors: 1 },
    { code: `errorDeFuncion("no.existe", err, "texto");`, errors: 1 },
    { code: "registrarError(`datos.${x}`);", errors: [{ message: /escrito tal cual/ }] },
    { code: `const c = leer(); registrarError(c);`, errors: [{ message: /escrito tal cual/ }] },
    { code: `registrarError(e.message);`, errors: [{ message: /escrito tal cual/ }] },
    { code: `registrarError();`, errors: 1 },
  ],
});

tester.run("sin-storage-list", rules["sin-storage-list"], {
  valid: [`window.storage.get("k");`, `lista.list();`, `storage.listar();`, `const { get } = window.storage;`],
  invalid: [
    { code: `window.storage.list();`, errors: [{ message: /colección entera/ }] },
    { code: `await storage.list("rueda-de-platos:");`, errors: 1 },
    { code: `const { list, get } = window.storage;`, errors: 1 },
  ],
});

tester.run("sin-overflow-a-mano", rules["sin-overflow-a-mano"], {
  valid: [`el.style.overflow = "hidden";`, `const o = estilo.overflow;`, `el.style.setProperty("overflow", "auto");`],
  invalid: [
    { code: `document.body.style.overflow = "hidden";`, errors: [{ message: /useBloqueoScroll/ }] },
    { code: `const p = document.body.style["overflow"];`, errors: 1 },
    { code: `document.body.style.overflowY = "hidden";`, errors: 1 },
    { code: `document.documentElement.style.overflow = "";`, errors: 1 },
    { code: `document.body.style.setProperty("overflow", "hidden");`, errors: 1 },
  ],
});

// ---------- Texto suelto en el JSX ----------

tester.run("texto-en-jsx", rules["texto-en-jsx"], {
  valid: [
    `const a = <span>{t(idioma, "a.uno")}</span>;`,
    `const a = <span>{peso} kg</span>;`, // unidad de la lista
    `const a = <b>kcal · P</b>;`, // todas sus palabras, de la lista
    `const a = <span> · → ✓ 12 </span>;`, // sin palabras
    `const a = <h1>FoodDraft</h1>;`,
    `const a = <i title={nombre} aria-label={t(idioma, "a.uno")} />;`,
    `const a = <div className="caja" data-x="hola" />;`, // atributos que no lee nadie
    "const a = <span>{`${n} kg`}</span>;", // el trozo fijo de la plantilla es una unidad
    `const a = <style>{"body { color: red; font-size: 16px }"}</style>;`, // el CSS de un <style> no es texto
    `const a = <span>{abierto ? t(idioma, "a.uno") : "·"}</span>;`,
  ],
  invalid: [
    { code: `const a = <button>Guardar</button>;`, errors: [{ message: /Texto suelto en la interfaz \(«Guardar»\)/ }] },
    { code: `const a = <b>{"Guardar"}</b>;`, errors: 1 }, // entre llaves
    { code: `const a = <b>{ok ? "Sí" : "No"}</b>;`, errors: 2 }, // las dos ramas
    { code: `const a = <b>{hecho && "Listo"}</b>;`, errors: 1 },
    { code: "const a = <b>{`${n} veces`}</b>;", errors: 1 },
    { code: `const a = <span>{n} kg al día</span>;`, errors: 1 },
    { code: `const a = <input placeholder="Buscar" />;`, errors: 1 },
    { code: `const a = <img alt={"Foto del plato"} />;`, errors: 1 },
    { code: "const a = <div aria-label={`Cerrar`} />;", errors: 1 },
  ],
});

// ---------- React importado donde hay JSX ----------

tester.run("react-importado", rules["react-importado"], {
  valid: [
    `import React from "react"; const a = <div />;`,
    `import React, { useState } from "react"; const a = <></>;`,
    `export const x = 1;`, // sin JSX no hace falta
  ],
  invalid: [
    { code: `import { useState } from "react"; const a = <div />;`, errors: [{ message: /no importa React/ }] },
    { code: `const a = <><b /></>;`, errors: 1 },
  ],
});

// ---------- Lo importado de un archivo en ciclo, al cargar el módulo ----------
// Necesita archivos de verdad: la regla lee los imports de cada uno para saber si hay ciclo.

const carpeta = mkdtempSync(path.join(tmpdir(), "fooddraft-eslint-"));
after(() => rmSync(carpeta, { recursive: true, force: true }));
writeFileSync(path.join(carpeta, "a.jsx"), `import { X } from "./b.js";\nimport { Z } from "./c.js";\n`);
writeFileSync(path.join(carpeta, "b.js"), `import { A } from "./a.jsx";\nexport const X = 1;\n`); // b → a: ciclo con a
writeFileSync(path.join(carpeta, "c.js"), `export const Z = 2;\n`); // sin imports: nunca en un ciclo
const enA = (code) => ({ code, filename: path.join(carpeta, "a.jsx") });

tester.run("ui-sin-uso-al-cargar", rules["ui-sin-uso-al-cargar"], {
  valid: [
    enA(`import { X } from "./b.js"; export function f() { return X + 1; }`), // dentro de una función
    enA(`import { X } from "./b.js"; export const F = () => X;`),
    enA(`import { X } from "./b.js"; export { X };`), // reexportar no lee el valor
    enA(`import { Z } from "./c.js"; export const Y = Z + 1;`), // c no forma ciclo
    enA(`import React from "react"; export const Y = React.version;`), // no es de la interfaz
  ],
  invalid: [
    {
      ...enA(`import { X } from "./b.js"; export const Y = X + 1;`),
      errors: [{ message: /«X» viene de \.\/b\.js, que forma un ciclo de imports con este archivo \(a\.jsx → b\.js → a\.jsx\)/ }],
    },
    { ...enA(`import React from "react"; import { X } from "./b.js"; const T = { a: <X /> };`), errors: 1 }, // JSX al cargar
    { ...enA(`import { X } from "./b.js"; export default X;`), errors: 1 },
  ],
});

// ---------- La configuración entera, sobre la app de verdad ----------

describe("eslint.config.mjs", () => {
  const raiz = process.env.RAIZ_APP ? path.resolve(process.env.RAIZ_APP) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const eslint = new ESLint({ cwd: raiz, overrideConfigFile: fileURLToPath(new URL("./eslint.config.mjs", import.meta.url)) });
  const reglasDe = async (codigo, archivo) => {
    const [r] = await eslint.lintText(codigo, { filePath: path.join(raiz, archivo) });
    return r.messages.map((m) => `${m.severity === 2 ? "E" : "W"} ${m.ruleId}`);
  };

  it("un hook dentro de un if, en ui/, es un error", async () => {
    const codigo = `import React, { useState } from "react";\nexport function Pantalla({ abierta }) {\n  if (abierta) {\n    const [x] = useState(0);\n    return <div>{x}</div>;\n  }\n  return null;\n}\n`;
    assert.deepEqual(await reglasDe(codigo, "ui/menu/prueba-eslint.jsx"), ["E react-hooks/rules-of-hooks"]);
  });

  it("el mismo hook fuera del if no marca nada", async () => {
    const codigo = `import React, { useState } from "react";\nexport function Pantalla({ abierta }) {\n  const [x] = useState(0);\n  return abierta ? <div>{x}</div> : null;\n}\n`;
    assert.deepEqual(await reglasDe(codigo, "ui/menu/prueba-eslint.jsx"), []);
  });

  it("logica/ no puede importar la interfaz ni React; otro módulo de logica/, sí", async () => {
    assert.deepEqual(await reglasDe(`import { x } from "../ui/estilos.js";\nexport const y = x;\n`, "logica/prueba-eslint.js"), ["E no-restricted-imports"]);
    assert.deepEqual(await reglasDe(`import React from "react";\nexport const y = React;\n`, "logica/prueba-eslint.js"), ["E no-restricted-imports"]);
    assert.deepEqual(await reglasDe(`import { t } from "i18n";\nexport const y = t;\n`, "logica/prueba-eslint.js"), []);
  });

  it("una clave de texto que no existe, en la app, es un error", async () => {
    const codigo = `import { t } from "i18n";\nexport const y = (idioma) => t(idioma, "esta.clave.no.existe.nunca");\n`;
    assert.deepEqual(await reglasDe(codigo, "ui/menu/prueba-eslint.js"), ["E fooddraft/clave-i18n"]);
  });

  it("un nombre sin declarar es un error, y `name` o `history` sueltos también", async () => {
    assert.deepEqual(await reglasDe(`export const y = nombreQueNoExiste + 1;\n`, "ui/menu/prueba-eslint.js"), ["E no-undef"]);
    assert.deepEqual(await reglasDe(`export const y = () => name;\n`, "ui/menu/prueba-eslint.js"), ["E no-restricted-globals"]);
    assert.deepEqual(await reglasDe(`export const y = () => history.length;\n`, "ui/menu/prueba-eslint.js"), ["E no-restricted-globals"]);
  });

  it("texto suelto en el JSX de la app es un error; una unidad, no", async () => {
    assert.deepEqual(await reglasDe(`import React from "react";\nexport const A = () => <p>Hola</p>;\n`, "ui/menu/prueba-eslint.jsx"), ["E fooddraft/texto-en-jsx"]);
    assert.deepEqual(await reglasDe(`import React from "react";\nexport const A = ({ n }) => <p>{n} kcal</p>;\n`, "ui/menu/prueba-eslint.jsx"), []);
  });

  it("en un dibujo, un color propio no se marca, y uno del tema sí", async () => {
    const codigo = (color) => `import React from "react";\nexport const A = () => <rect fill="${color}" />;\n`;
    assert.deepEqual(await reglasDe(codigo("#c9773b"), "ui/peso/bascula.jsx"), []);
    assert.deepEqual(await reglasDe(codigo("#2f6b4f"), "ui/peso/bascula.jsx"), ["E fooddraft/color-del-tema"]);
    assert.deepEqual(await reglasDe(codigo("#2f6b4f"), "ui/despensa/alimentos.jsx"), []); // la comida: coincidencia
  });
});

// ---------- Las reglas de Sonar ----------

const RAIZ = process.env.RAIZ_APP ? path.resolve(process.env.RAIZ_APP) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONFIGURACION = fileURLToPath(new URL("./eslint.config.mjs", import.meta.url));
const sonarExigidas = [...new Set(configuracion.flatMap((b) => Object.keys(b.rules ?? {})).filter((r) => r.startsWith("sonarjs/")))];

// Una función con `n` niveles de if anidados suma 1 + 2 + ... + n: con 5 son 15 (el límite, pasa); con 6, 21. Con un && en
// la condición, uno más: 5 niveles y el && son 16, el primero que no pasa (así, aflojar el límite también se nota).
const anidada = (nombre, n, dentro = "") =>
  `export function ${nombre}(a) {\n${"if (a.x) { a = a.x; ".repeat(n)}${dentro}${"}".repeat(n)}\n  return a;\n}\n`;
const DE_15 = anidada("f", 5);
const DE_16 = anidada("f", 5, "a = a.y && a.z; ");

describe("Las reglas de Sonar, con la configuración de verdad", () => {
  const UI = "ui/menu/prueba-eslint.jsx";
  const LOGICA = "logica/prueba-eslint.js";
  const APP_SPEC = "ci/pruebas-app/prueba-eslint.spec.mjs";
  const dePlaywright = (dentro) => `import { test, expect } from "./ayudas-app.mjs";\ntest("x", async ({ page }) => {\n  ${dentro}\n});\n`;
  const conEstado = (dentro) => `import React, { useState } from "react";\nexport function P() {\n  const [a, setA] = useState(0);\n  ${dentro}\n}\n`;

  // Por regla: dónde, lo que tiene que marcar y algo parecido que está bien (con ninguna regla de Sonar).
  const casos = {
    "cognitive-complexity": [LOGICA, DE_16, DE_15],
    "no-identical-expressions": [LOGICA, "export const f = (a, b) => a.x === b.x && a.x === b.x;", "export const f = (a, b) => a.x === b.x && a.y === b.y;"],
    "no-all-duplicated-branches": [LOGICA, "export const f = (a, g) => (a ? g(1) : g(1));", "export const f = (a, g) => (a ? g(1) : g(2));"],
    "no-element-overwrite": [LOGICA, "export function f(o, k) { o[k] = 1; o[k] = 2; return o; }", "export function f(o, k) { o[k] = 1; o[k] = o[k] + 2; return o; }"],
    // Lo que la app hace a menudo: volver a mirar después de un await si algo ha cambiado mientras tanto.
    "no-gratuitous-expressions": [
      LOGICA,
      "export function f(a, g) { if (a) { if (a) g(); } }",
      "export async function f(p, g) { let vivo = true; p.on(() => { vivo = false; }); if (vivo) { await g(); if (vivo) g(); } }",
    ],
    "no-invariant-returns": [LOGICA, "export function f(a, g) { if (a > 1) return 3; g(); return 3; }", "export function f(a, g) { if (a > 1) return 3; g(); return 4; }"],
    "no-extra-arguments": [LOGICA, "function g(a) { return a; }\nexport const f = () => g(1, 2);", "function g(a, ...resto) { return [a, resto]; }\nexport const f = () => g(1, 2, 3);"],
    "arguments-order": [
      LOGICA,
      "function g(ancho, alto) { return ancho - alto; }\nexport const f = (ancho, alto) => g(alto, ancho);",
      "function g(ancho, alto) { return ancho - alto; }\nexport const f = (ancho, alto) => g(ancho, alto);",
    ],
    "no-use-of-empty-return-value": [
      LOGICA,
      "function g(a) { a.n = 1; }\nexport const f = (a) => { const x = g(a); return x; };",
      "async function g(a) { await a(); }\nexport const f = async (a) => { const x = await g(a); return x; };",
    ],
    "non-existent-operator": [LOGICA, "export function f(a) { a =- 1; return a; }", "export function f(a) { a = -1; return a; }"],
    "comma-or-logical-or-case": [LOGICA, "export function f(a) { switch (a) { case 1 || 2: return 1; default: return 0; } }", "export function f(a) { switch (a) { case 1: case 2: return 1; default: return 0; } }"],
    "no-unused-collection": [LOGICA, "export function f(xs) { const r = []; for (const x of xs) r.push(x); return 1; }", "export function f(xs) { const r = []; for (const x of xs) r.push(x); return r; }"],
    "no-empty-collection": [LOGICA, "export function f() { const r = new Set(); return r.has(1); }", "export function f(x) { const r = new Set(); r.add(x); return r.has(1); }"],
    "no-collection-size-mischeck": [LOGICA, "export const f = (a) => a.length >= 0;", "export const f = (a) => a.length > 0;"],
    "misplaced-loop-counter": [
      LOGICA,
      "export function f(n, g) { let j = 0; for (let i = 0; i < n; j++) { i = g(j); } }",
      "export function f(n, g) { for (let i = 0; i < n; i++) g(i); }",
    ],
    "no-useless-increment": [LOGICA, "export function f(i) { i = i++; return i; }", "export function f(i) { i++; return i; }"],
    "no-unthrown-error": [LOGICA, `export function f() { new Error("x"); }`, `export function f() { throw new Error("x"); }`],
    "stateful-regex": [LOGICA, "export function f(a, b) { const r = /x/g; return r.test(a) || r.test(b); }", "export function f(a, b) { const r = /x/; return r.test(a) || r.test(b); }"],
    "anchor-precedence": [LOGICA, "export const f = (a) => /^a|b|c$/.test(a);", "export const f = (a) => /^(?:a|b|c)$/.test(a);"],
    "no-hook-setter-in-body": [UI, conEstado("setA(1);\n  return <b>{a}</b>;"), conEstado("if (a > 9) setA(0);\n  return <b onClick={() => setA(a + 1)}>{a}</b>;")],
    "no-useless-react-setstate": [UI, conEstado("return <b onClick={() => setA(a)} />;"), conEstado("return <b onClick={() => setA(a + 1)} />;")],
    "no-uniq-key": [
      UI,
      `import React from "react";\nexport const P = ({ xs }) => xs.map((x) => <b key={Math.random()}>{x}</b>);`,
      `import React from "react";\nexport const P = ({ xs }) => xs.map((x) => <b key={x}>{x}</b>);`,
    ],
    "no-incomplete-assertions": [APP_SPEC, dePlaywright(`expect(await page.title());`), dePlaywright(`expect(await page.title()).toBe("x");`)],
    "no-trivial-assertions": [APP_SPEC, dePlaywright("expect(true).toBe(true);"), dePlaywright("expect(await page.isClosed()).toBe(true);")],
  };

  const eslint = new ESLint({ cwd: RAIZ, overrideConfigFile: CONFIGURACION });
  const deSonar = async (codigo, archivo) => {
    const [r] = await eslint.lintText(codigo, { filePath: path.join(RAIZ, archivo) });
    // Un error de sintaxis en el ejemplo haría pasar el «no marca nada» sin mirar nada.
    assert.ok(!r.messages.some((m) => m.fatal), `el ejemplo no se puede leer: ${r.messages[0]?.message}`);
    return r.messages.filter((m) => m.ruleId?.startsWith("sonarjs/")).map((m) => `${m.severity === 2 ? "E" : "W"} ${m.ruleId}`);
  };

  it("cada regla elegida tiene su caso, y al revés", () => {
    assert.ok(sonarExigidas.length > 0);
    assert.deepEqual(Object.keys(casos).map((r) => `sonarjs/${r}`).sort(), [...sonarExigidas].sort());
  });

  for (const [regla, [archivo, mal, bien]] of Object.entries(casos)) {
    it(`${regla} marca su fallo, y lo parecido que está bien no`, async () => {
      assert.ok((await deSonar(mal, archivo)).includes(`E sonarjs/${regla}`), "no marca el fallo");
      assert.deepEqual(await deSonar(bien, archivo), []);
    });
  }

  // supresiones.mjs busca los nombres en el texto de la configuración para saber qué reglas ya se exigían: construidos de
  // otra forma ("sonarjs/" + nombre), todas le parecerían nuevas y la lista podría crecer.
  it("cada regla está escrita con su nombre completo en eslint.config.mjs", () => {
    const texto = readFileSync(CONFIGURACION, "utf8");
    assert.deepEqual(sonarExigidas.filter((r) => !texto.includes(`"${r}"`)), []);
  });

  // No es de Sonar (la suya no ve estas pruebas: eslint.config.mjs, EXPECT_SIN_AWAIT).
  it("un expect de Playwright sin await es un error; con await, devuelto o de los que no esperan, no", async () => {
    const reglas = async (dentro, archivo = APP_SPEC) => {
      const [r] = await eslint.lintText(dePlaywright(dentro), { filePath: path.join(RAIZ, archivo) });
      return r.messages.map((m) => `${m.severity === 2 ? "E" : "W"} ${m.ruleId}`);
    };
    const mal = ["E no-restricted-syntax"];
    assert.deepEqual(await reglas(`expect(page.locator("a")).toBeVisible();`), mal);
    assert.deepEqual(await reglas(`expect(page.locator("a")).toBeVisible();`, "ci/pruebas/prueba-eslint.spec.mjs"), mal);
    assert.deepEqual(await reglas(`expect(page.locator("a")).not.toHaveText("x", { timeout: 9 });`), mal);
    assert.deepEqual(await reglas("expect.poll(() => page.title()).toBe(1);"), mal);
    assert.deepEqual(await reglas("expect.poll(() => page.title()).not.toBe(1);"), mal);
    assert.deepEqual(await reglas(`await expect(page.locator("a")).toBeVisible();`), []);
    assert.deepEqual(await reglas("await expect.poll(() => page.title()).toBe(1);"), []);
    assert.deepEqual(await reglas(`await Promise.all([expect(page.locator("a")).toBeVisible()]);`), []);
    assert.deepEqual(await reglas("expect(await page.title()).toBe(1);"), []);
  });

  it("se exigen en todas las partes del repositorio", async () => {
    for (const archivo of ["app.jsx", LOGICA, UI, "validacion/prueba-eslint.js", "ci/prueba-eslint.mjs"]) {
      assert.deepEqual(await deSonar(DE_16, archivo), ["E sonarjs/cognitive-complexity"], archivo);
    }
    for (const archivo of ["functions/prueba-eslint.js", "sw.js"]) { // sin módulos: sin export
      assert.deepEqual(await deSonar(DE_16.replace("export ", ""), archivo), ["E sonarjs/cognitive-complexity"], archivo);
    }
  });
});

// Con el ESLint de verdad (la orden, no la librería: es ella la que da un fallo si sobra algo), la configuración de verdad
// y carpetas de juguete: lo apuntado calla, lo nuevo no, y lo que sobra se nota. Cada caso arranca ESLint entero (unos
// segundos): van a la vez, cada uno con su carpeta.
describe("Lo viejo apuntado (eslint-suppressions.json)", { concurrency: 3 }, () => {
  const raizLista = mkdtempSync(path.join(tmpdir(), "fooddraft-supresiones-"));
  after(() => rmSync(raizLista, { recursive: true, force: true }));
  const ejecutable = path.join(path.dirname(createRequire(import.meta.url).resolve("eslint/package.json")), "bin", "eslint.js");
  const COMPLEJIDAD = "sonarjs/cognitive-complexity";

  // Una carpeta con logica/vieja.js y una complejidad apuntada en ella. `lanzar` devuelve la salida del proceso (0 bien, 1
  // con errores, 2 si sobra algo de la lista), las reglas que han salido y lo que ha dicho aparte.
  function conUnaApuntada(codigo) {
    const cwd = mkdtempSync(path.join(raizLista, "caso-"));
    const lista = path.join(cwd, "lista.json");
    mkdirSync(path.join(cwd, "logica"));
    writeFileSync(path.join(cwd, "logica", "vieja.js"), codigo);
    writeFileSync(lista, JSON.stringify({ "logica/vieja.js": { [COMPLEJIDAD]: { count: 1 } } }));
    const lanzar = (...mas) =>
      new Promise((resolver) => {
        const orden = [ejecutable, "--config", CONFIGURACION, "--suppressions-location", lista, "--format", "json", ...mas, "logica"];
        execFile(process.execPath, orden, { cwd, encoding: "utf8", env: { ...process.env, RAIZ_APP: RAIZ } }, (err, stdout, stderr) => {
          const reglas = stdout.trim() ? JSON.parse(stdout).flatMap((f) => f.messages.map((m) => m.ruleId)) : [];
          resolver({ salida: err ? err.code : 0, reglas, error: stderr });
        });
      });
    return { lanzar, leerLista: () => JSON.parse(readFileSync(lista, "utf8")) };
  }

  it("lo apuntado no sale, y la función de al lado que está bien tampoco", async () => {
    const r = await conUnaApuntada(anidada("vieja", 6) + anidada("otra", 5)).lanzar();
    assert.deepEqual(r, { salida: 0, reglas: [], error: "" });
  });

  it("una función nueva en el mismo archivo sale en rojo (con la vieja: ESLint no sabe cuál es cuál)", async () => {
    const r = await conUnaApuntada(anidada("vieja", 6) + anidada("nueva", 6)).lanzar();
    assert.equal(r.salida, 1);
    assert.deepEqual(r.reglas, [COMPLEJIDAD, COMPLEJIDAD]);
  });

  it("otro fallo en un archivo con algo apuntado, de Sonar o de las reglas de siempre, sale en rojo", async () => {
    const r = await conUnaApuntada(`${anidada("vieja", 6)}export const y = (a) => noExiste(a.x && a.x);\n`).lanzar();
    assert.equal(r.salida, 1);
    assert.deepEqual([...r.reglas].sort(), ["no-undef", "sonarjs/no-identical-expressions"]);
  });

  it("si lo apuntado ya no pasa, también es un fallo; podar lo quita", async () => {
    const { lanzar, leerLista } = conUnaApuntada(anidada("vieja", 5));
    const r = await lanzar();
    assert.equal(r.salida, 2);
    assert.match(r.error, /suppressions left/);
    assert.equal((await lanzar("--prune-suppressions")).salida, 0);
    assert.deepEqual(leerLista(), {});
  });

  // Límite conocido (documentado): si algún día deja de ser así, este caso lo dice y el documento se cambia.
  it("no avisa si la función apuntada se complica más: la cuenta sigue siendo una", async () => {
    assert.equal((await conUnaApuntada(anidada("vieja", 9)).lanzar()).salida, 0);
  });
});

describe("La lista de lo viejo solo encoge (supresiones.mjs)", () => {
  const CONF = `"sonarjs/a": "error", "sonarjs/b": "error"`;
  const mirar = (ahora, antes, mas = {}) => problemas({ ahora, antes, configuracionAntes: CONF, existe: () => true, ...mas });
  const una = (archivo, regla, count) => ({ [archivo]: { [regla]: { count } } });

  it("suma por regla", () => {
    const suma = totales({ ...una("x.js", "sonarjs/a", 2), "y.js": { "sonarjs/a": { count: 1 }, "sonarjs/b": { count: 4 } } });
    assert.deepEqual([...suma], [["sonarjs/a", 3], ["sonarjs/b", 4]]);
  });

  it("igual, menos o movida de archivo, bien", () => {
    const antes = una("x.js", "sonarjs/a", 2);
    assert.deepEqual(mirar(antes, antes), []);
    assert.deepEqual(mirar(una("x.js", "sonarjs/a", 1), antes), []);
    assert.deepEqual(mirar({}, antes), []);
    assert.deepEqual(mirar({ ...una("x.js", "sonarjs/a", 1), ...una("y.js", "sonarjs/a", 1) }, antes), []);
  });

  it("si crece una regla que ya se exigía, dice cuál y dónde, aunque otra encoja", () => {
    const antes = { ...una("x.js", "sonarjs/a", 2), ...una("z.js", "sonarjs/b", 5) };
    const [p, ...mas] = mirar({ ...una("x.js", "sonarjs/a", 2), ...una("y.js", "sonarjs/a", 1) }, antes);
    assert.deepEqual(mas, []);
    assert.match(p, /sonarjs\/a: 3 apuntadas y antes había 2 \(crece en y\.js\)/);
    assert.equal(mirar(una("x.js", "sonarjs/b", 1), {}).length, 1); // exigida y sin nada viejo: tampoco
  });

  it("una regla que entra nueva en la rama puede traer su lista", () => {
    assert.deepEqual(mirar(una("x.js", "sonarjs/nueva", 7), {}), []);
    assert.deepEqual(mirar(una("x.js", "sonarjs/a", 7), {}, { configuracionAntes: "" }), []); // la primera vez de todas
  });

  it("una regla de las de siempre no se apunta nunca", () => {
    assert.match(mirar(una("x.js", "no-undef", 1), una("x.js", "no-undef", 1))[0], /no-undef no es de las reglas de Sonar/);
  });

  it("un archivo que ya no existe no se queda en la lista", () => {
    const antes = una("x.js", "sonarjs/a", 1);
    assert.match(mirar(antes, antes, { existe: () => false })[0], /x\.js ya no existe/);
  });

  // El script entero, con un git de verdad: lo de arriba no notaría que dejara de leer la base (y la lista crecería sin
  // que nadie lo dijera).
  it("con git: compara con la base, y si no puede leerla, falla", () => {
    const repo = mkdtempSync(path.join(tmpdir(), "fooddraft-supresiones-git-"));
    try {
      const git = (...args) =>
        execFileSync("git", ["-c", "user.name=prueba", "-c", "user.email=prueba@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: repo, encoding: "utf8", stdio: "pipe" }).trim();
      const escribir = (archivo, texto) => {
        mkdirSync(path.dirname(path.join(repo, archivo)), { recursive: true });
        writeFileSync(path.join(repo, archivo), texto);
      };
      const guardar = () => {
        git("add", "-A");
        git("commit", "-q", "-m", "x");
        return git("rev-parse", "HEAD");
      };
      const lista = (count) => escribir("ci/eslint-suppressions.json", JSON.stringify(una("x.js", "sonarjs/a", count)));
      const salida = (base) => {
        const env = { ...process.env, RAIZ_APP: repo, BASE_COMPARACION: base, GITHUB_ACTIONS: "", GITHUB_STEP_SUMMARY: "" };
        const r = spawnSync(process.execPath, [fileURLToPath(new URL("./supresiones.mjs", import.meta.url))], { env, encoding: "utf8" });
        return [r.status, r.stdout];
      };
      git("init", "-q");
      escribir("x.js", "");
      const sinReglas = guardar();
      escribir("ci/eslint.config.mjs", CONF);
      lista(2);
      const conLista = guardar();
      assert.equal(salida(sinReglas)[0], 0, "la primera vez, la lista entra entera");
      assert.equal(salida(conLista)[0], 0, "igual que en la base");
      lista(3);
      const [estado, texto] = salida(conLista);
      assert.equal(estado, 1, "crece");
      assert.match(texto, /3 apuntadas y antes había 2/);
      lista(1);
      assert.equal(salida(conLista)[0], 0, "encoge");
      assert.notEqual(salida("1234567890".repeat(4))[0], 0, "una base que no está en el clon");
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("la lista de verdad nombra archivos que existen y reglas que se exigen", () => {
    const real = JSON.parse(readFileSync(path.join(RAIZ, "ci/eslint-suppressions.json"), "utf8"));
    for (const [archivo, reglas] of Object.entries(real)) {
      assert.ok(existsSync(path.join(RAIZ, archivo)), archivo);
      for (const r of Object.keys(reglas)) assert.ok(sonarExigidas.includes(r), r);
    }
  });
});
