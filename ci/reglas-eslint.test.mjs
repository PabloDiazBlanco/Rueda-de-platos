// Pruebas de las reglas propias de ESLint (reglas-eslint.mjs) y de la configuración entera (eslint.config.mjs):
// `npm run test:eslint` en ci/ (node --test). Corren en GitHub con ESLint, en el mismo trabajo.
//
// Cada regla se prueba como manda documentacion/pruebas-automaticas.md («Cómo se añade una prueba»): con lo que
// tiene que marcar (roto a propósito) y con lo que no (casos parecidos que están bien), para que no se quede callada
// ni marque de más. La parte de la configuración comprueba lo que el plan pide de esta subfase: un hook dentro de un
// if es un error, y logica/ no puede importar la interfaz.

import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RuleTester, ESLint } from "eslint";
import { crearPlugin, clasificarColor, componentes, patronesDeClave } from "./reglas-eslint.mjs";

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
