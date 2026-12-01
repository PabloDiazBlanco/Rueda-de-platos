// Reglas propias de ESLint para FoodDraft: las reglas de CLAUDE.md que se pueden mirar leyendo el código, sin
// ejecutarlo (punto 15b-2 del plan; documentacion/pruebas-automaticas.md). Hasta ahora dependían de que quien
// escribía o revisaba se acordara; un despiste no se notaba en las pruebas (un texto que falta en euskera sale en
// español, un color a mano se ve igual) o solo en un caso raro (localStorage sin try/catch rompe la pantalla en el
// modo privado de algunos navegadores; un import usado al cargar el módulo vale undefined si hay un ciclo).
//
// El plugin se crea con `crearPlugin({ diccionarios, coloresTema })`, porque dos reglas necesitan datos de la app:
// los cinco diccionarios de logica/i18n.js y los colores del tema de Shell. Los lee eslint.config.mjs al arrancar;
// las pruebas (reglas-eslint.test.mjs) le pasan unos de juguete.
//
// Cada mensaje dice qué hacer, no solo qué está mal: quien lo lea en GitHub no tiene por qué saberse CLAUDE.md.

import { readFileSync } from "node:fs";
import path from "node:path";

// ---------- Utilidades ----------

const esFuncion = (n) =>
  n.type === "FunctionDeclaration" || n.type === "FunctionExpression" || n.type === "ArrowFunctionExpression";

const nombrePropiedad = (miembro) =>
  !miembro.computed && miembro.property.type === "Identifier"
    ? miembro.property.name
    : miembro.property.type === "Literal" && typeof miembro.property.value === "string"
      ? miembro.property.value
      : null;

// Los textos de un nodo que pueden llevar un color o una fuente: las cadenas y los trozos fijos de las plantillas
// (`rgb(${r},…)`). En JSX, `fill="#fff"` también es un Literal.
function textosDe(nodo) {
  if (nodo.type === "Literal" && typeof nodo.value === "string") return [nodo.value];
  if (nodo.type === "TemplateElement") return [nodo.value.cooked ?? nodo.value.raw];
  return [];
}

const escaparRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---------- Claves de texto (i18n) ----------

// Lo que se puede saber de la clave de una llamada `t(idioma, clave)` sin ejecutarla. Una cadena fija da la clave
// exacta; una plantilla o una suma con trozos fijos (`feedback.${key}.asunto`, "ruleLevel." + nivel) da un patrón
// (lo variable puede ser cualquier cosa, también con puntos); un `cond ? "a" : "b"`, las dos ramas. Si no hay ningún
// trozo fijo (una variable sola), no se puede mirar: null.
function patronesDeClave(nodo) {
  if (!nodo) return [];
  if (nodo.type === "Literal" && typeof nodo.value === "string") return [{ exacta: nodo.value, texto: nodo.value }];
  if (nodo.type === "TemplateLiteral" && nodo.expressions.length === 0) {
    const c = nodo.quasis[0].value.cooked;
    return [{ exacta: c, texto: c }];
  }
  if (nodo.type === "ConditionalExpression") {
    return [...patronesDeClave(nodo.consequent), ...patronesDeClave(nodo.alternate)];
  }
  const piezas = trozos(nodo);
  if (!piezas || !piezas.some((p) => typeof p === "string" && p !== "")) return [];
  const texto = piezas.map((p) => (typeof p === "string" ? p : "…")).join("");
  const regex = new RegExp("^" + piezas.map((p) => (typeof p === "string" ? escaparRegex(p) : ".+")).join("") + "$");
  return [{ regex, texto }];
}

// ¿Este nodo es seguro una cadena? Una suma lo es si uno de los dos lados lo es (entonces concatena); si no (`i % 5
// + 1`), suma números, y el resultado es una sola cosa variable.
const esCadena = (n) =>
  (n.type === "Literal" && typeof n.value === "string") ||
  n.type === "TemplateLiteral" ||
  (n.type === "BinaryExpression" && n.operator === "+" && (esCadena(n.left) || esCadena(n.right)));

// Una plantilla o una suma de cadenas, en trozos: cadenas (fijas) y null (variables), sin dos null seguidos (dos
// variables juntas son, para el patrón, una sola). Otra cosa, null.
function trozos(nodo) {
  const r = [];
  const poner = (p) => {
    if (p === null && r.length && r[r.length - 1] === null) return;
    r.push(p);
  };
  const recorrer = (n) => {
    if (n.type === "Literal" && (typeof n.value === "string" || typeof n.value === "number")) poner(String(n.value));
    else if (n.type === "TemplateLiteral") {
      n.quasis.forEach((q, i) => {
        if (q.value.cooked) poner(q.value.cooked);
        if (i < n.expressions.length) recorrer(n.expressions[i]);
      });
    } else if (n.type === "BinaryExpression" && n.operator === "+" && esCadena(n)) {
      recorrer(n.left);
      recorrer(n.right);
    } else poner(null);
  };
  if (!esCadena(nodo)) return null;
  recorrer(nodo);
  return r;
}

// ¿El `t` de esta llamada es el de logica/i18n.js? Se mira a qué variable se refiere el nombre: tiene que ser un
// import de "i18n" (por nombre corto, como lo importa toda la app). Así un parámetro que se llame `t` no cuenta.
function esTDeI18n(context, llamada) {
  const callee = llamada.callee;
  if (callee.type !== "Identifier") return false;
  let variable = null;
  for (let ambito = context.sourceCode.getScope(llamada); ambito && !variable; ambito = ambito.upper) {
    variable = ambito.set.get(callee.name) ?? null;
  }
  const def = variable?.defs[0];
  if (!def || def.type !== "ImportBinding") return false;
  const imp = def.parent;
  return (
    imp.source.value === "i18n" &&
    def.node.type === "ImportSpecifier" &&
    (def.node.imported.name ?? def.node.imported.value) === "t"
  );
}

function reglaClaveI18n(diccionarios) {
  const idiomas = Object.keys(diccionarios);
  return {
    meta: {
      type: "problem",
      docs: { description: "Toda clave de t(idioma, \"…\") existe en los cinco diccionarios de logica/i18n.js" },
      schema: [],
    },
    create(context) {
      return {
        CallExpression(llamada) {
          if (llamada.arguments.length < 2 || !esTDeI18n(context, llamada)) return;
          for (const patron of patronesDeClave(llamada.arguments[1])) {
            const enEspanol =
              patron.exacta !== undefined
                ? diccionarios.es.has(patron.exacta) ? [patron.exacta] : []
                : [...diccionarios.es].filter((k) => patron.regex.test(k));
            if (enEspanol.length === 0) {
              context.report({
                node: llamada.arguments[1],
                message:
                  patron.exacta !== undefined
                    ? "La clave «{{clave}}» no está en el diccionario español de logica/i18n.js: en pantalla saldría el nombre de la clave. Añádela en los cinco idiomas (es, en, ca, gl, eu)."
                    : "Ninguna clave del diccionario español encaja con «{{clave}}» (lo variable, «…»): ¿está bien escrito el trozo fijo? Las claves van en los cinco idiomas de logica/i18n.js.",
                data: { clave: patron.texto },
              });
              continue;
            }
            const faltan = [];
            for (const idioma of idiomas) {
              if (idioma === "es") continue;
              const sinTexto = enEspanol.filter((k) => !diccionarios[idioma].has(k));
              if (sinTexto.length) faltan.push({ idioma, sinTexto });
            }
            if (faltan.length) {
              context.report({
                node: llamada.arguments[1],
                message:
                  "Falta el texto en {{donde}}: {{claves}}. En ese idioma saldría en español; todo texto nuevo va en los cinco diccionarios de logica/i18n.js (CLAUDE.md).",
                data: {
                  donde: faltan.map((f) => f.idioma).join(", "),
                  claves: [...new Set(faltan.flatMap((f) => f.sinTexto))].slice(0, 4).map((k) => `«${k}»`).join(", "),
                },
              });
            }
          }
        },
      };
    },
  };
}

// ---------- Colores y fuentes a mano ----------

// Un color en un texto: #rgb, #rgba, #rrggbb, #rrggbbaa (no detrás de una letra, un número, «&» o «#», para no
// confundirlo con una entidad HTML o un ancla) o rgb()/rgba()/hsl()/hsla().
const RE_COLOR = /(?<![\w&#])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])|\b(?:rgba?|hsla?)\(/g;

// Un color como [r, g, b, a] (a de 0 a 1), o null si no se puede saber sin ejecutar (un `rgb(${r},…)` calculado, un
// hsl()). Sirve para comparar con el tema sin depender de cómo se escriba (#fff, #FFFFFF, rgb(255, 255, 255)...).
function componentes(color) {
  const s = color.toLowerCase().replace(/\s+/g, "");
  let m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
  if (m) {
    const h = m[1].length <= 4 ? [...m[1]].map((x) => x + x).join("") : m[1];
    const n = [0, 2, 4, 6].map((i) => (i < h.length ? parseInt(h.slice(i, i + 2), 16) : 255));
    return [n[0], n[1], n[2], n[3] / 255];
  }
  m = /^rgba?\((\d+),(\d+),(\d+)(?:,([\d.]+))?\)$/.exec(s);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
  return null;
}

const mismoRgb = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

// Qué es un color escrito a mano, para las dos reglas de abajo:
// - "neutro": blanco o negro, con o sin transparencia (la letra de un botón verde, una sombra, un brillo). No son
//   colores de la paleta: el tema no los tiene ni los necesita;
// - "transparencia": un color del tema con transparencia (rgba(31,77,56,0.35) es --green-dark al 35 %). Con var()
//   no se puede escribir sin color-mix(), que los iPhone anteriores a iOS 16.2 no entienden;
// - { variable }: exactamente un color del tema (el nombre de su variable);
// - "otro": un color que el tema no tiene, o uno calculado que no se puede saber sin ejecutar.
function clasificarColor(color, tema) {
  const c = componentes(color);
  if (!c) return "otro";
  if (mismoRgb(c, [0, 0, 0]) || mismoRgb(c, [255, 255, 255])) return "neutro";
  // Primero el igual del todo (--cristal es rgba(255,253,247,0.60), y --card, el mismo color sin transparencia).
  const iguales = tema.filter((t) => mismoRgb(c, t.rgba));
  const exacto = iguales.find((t) => t.rgba[3] === c[3]);
  if (exacto) return { variable: exacto.nombre };
  if (iguales.some((t) => t.rgba[3] === 1)) return "transparencia";
  return "otro";
}

// Todos los colores escritos en un texto, con el color entero (para rgb()/hsl(), hasta el paréntesis que cierra,
// si está en el mismo texto).
function* coloresEn(texto) {
  for (const m of texto.matchAll(RE_COLOR)) {
    yield m[0].endsWith("(") ? texto.slice(m.index, texto.indexOf(")", m.index) + 1 || undefined) : m[0];
  }
}

// Las dos reglas de colores comparten cómo se buscan y se clasifican; cambia qué marcan:
// - color-del-tema (error): un color que el tema ya tiene, escrito a mano. Siempre se puede cambiar por su var(),
//   también en un dibujo SVG (fill="var(--line)", como ya hace la app), y si un día cambia el tema, ese se
//   quedaría con el color viejo;
// - color-a-mano (aviso): un color que el tema no tiene. A veces es justo lo que toca (un gris de fondo de una
//   gráfica, un color calculado); otras, un color que debería estar en el tema. Se enseña para decidirlo.
function reglaDeColores(coloresTema, queMarca) {
  const tema = Object.entries(coloresTema)
    .map(([nombre, valor]) => ({ nombre, rgba: componentes(valor) }))
    .filter((t) => t.rgba);
  return {
    meta: {
      type: "suggestion",
      docs: {
        description:
          queMarca === "tema"
            ? "En ui/, un color que ya está en el tema se escribe con su var()"
            : "En ui/, los colores nuevos van al tema (aviso)",
      },
      schema: [],
    },
    create(context) {
      function mirar(nodo) {
        for (const texto of textosDe(nodo)) {
          for (const color of coloresEn(texto)) {
            const tipo = clasificarColor(color, tema);
            if (queMarca === "tema" && typeof tipo === "object") {
              context.report({
                node: nodo,
                message: "«{{color}}» es el color del tema {{variable}}: escribe var({{variable}}) (CLAUDE.md).",
                data: { color, variable: tipo.variable },
              });
            } else if (queMarca === "otro" && tipo === "otro") {
              context.report({
                node: nodo,
                message:
                  "Color escrito a mano («{{color}}») que no está en el tema: en ui/ los colores van como variables (Shell, ui/marco/cabecera.jsx; dibujos: ui/despensa/tema.js, ui/entreno/gimnasio-tema.js). Si es de la paleta, añádelo al tema.",
                data: { color },
              });
            }
          }
        }
      }
      return { Literal: mirar, TemplateElement: mirar };
    },
  };
}

function reglaFuenteAMano(fuentes) {
  const re = new RegExp("(?<![\\w-])(?:" + fuentes.map(escaparRegex).join("|") + ")(?![\\w-])");
  return {
    meta: {
      type: "suggestion",
      docs: { description: "En ui/, las fuentes con FUENTE_TEXTO, FUENTE_TITULOS y FUENTE_MONO (ui/estilos.js)" },
      schema: [],
    },
    create(context) {
      function mirar(nodo) {
        for (const texto of textosDe(nodo)) {
          const m = re.exec(texto);
          if (m) {
            context.report({
              node: nodo,
              message:
                "Nombre de fuente a mano («{{fuente}}»): usa FUENTE_TEXTO, FUENTE_TITULOS o FUENTE_MONO de ui/estilos.js, que las tiene en un solo sitio (CLAUDE.md).",
              data: { fuente: m[0] },
            });
          }
        }
      }
      return { Literal: mirar, TemplateElement: mirar };
    },
  };
}

// ---------- localStorage, siempre con try/catch ----------

// Métodos de array que llaman a su función en el momento: un `try` de fuera sigue protegiendo lo de dentro
// (`try { claves.forEach((k) => localStorage.removeItem(k)) } catch …`). Un callback que se ejecuta más tarde
// (un setTimeout, un evento) ya no está dentro del try, así que ahí se para.
const LLAMAN_AL_MOMENTO = new Set(["forEach", "map", "filter", "some", "every", "find", "findIndex", "reduce", "flatMap"]);

const esLocalStorage = (n) =>
  (n.type === "Identifier" && n.name === "localStorage") ||
  (n.type === "MemberExpression" &&
    n.object.type === "Identifier" &&
    (n.object.name === "window" || n.object.name === "globalThis") &&
    nombrePropiedad(n) === "localStorage");

const reglaLocalStorageConTry = {
  meta: {
    type: "problem",
    docs: { description: "localStorage solo dentro de un try (CLAUDE.md)" },
    schema: [],
  },
  create(context) {
    return {
      MemberExpression(nodo) {
        if (!esLocalStorage(nodo.object)) return;
        let hijo = nodo;
        for (let padre = nodo.parent; padre; hijo = padre, padre = padre.parent) {
          if (padre.type === "TryStatement" && padre.block === hijo) return;
          if (esFuncion(padre)) {
            const llamada = padre.parent;
            const alMomento =
              llamada?.type === "CallExpression" &&
              llamada.arguments.includes(padre) &&
              llamada.callee.type === "MemberExpression" &&
              LLAMAN_AL_MOMENTO.has(nombrePropiedad(llamada.callee));
            if (!alMomento) break;
          }
        }
        context.report({
          node: nodo,
          message:
            "localStorage fuera de un try: en el modo privado de algunos navegadores, o con el almacenamiento lleno o bloqueado, lanza un error y rompe la pantalla. Envuélvelo en try/catch (CLAUDE.md).",
        });
      },
    };
  },
};

// ---------- window.storage.list() y el scroll del body ----------

const reglaSinStorageList = {
  meta: {
    type: "problem",
    docs: { description: "Nunca window.storage.list() (CLAUDE.md)" },
    schema: [],
  },
  create(context) {
    return {
      MemberExpression(nodo) {
        if (nombrePropiedad(nodo) !== "list") return;
        const obj = nodo.object;
        const esStorage =
          (obj.type === "Identifier" && obj.name === "storage") ||
          (obj.type === "MemberExpression" && nombrePropiedad(obj) === "storage");
        if (esStorage) {
          context.report({
            node: nodo,
            message:
              "storage.list() lee en Firestore la colección entera del usuario, con su contenido (CLAUDE.md). Usa las claves conocidas o un índice (logica/versiones.js, documentacion/datos.md).",
          });
        }
      },
    };
  },
};

const reglaSinOverflowAMano = {
  meta: {
    type: "problem",
    docs: { description: "El scroll del body solo con useBloqueoScroll (CLAUDE.md)" },
    schema: [],
  },
  create(context) {
    return {
      MemberExpression(nodo) {
        // document.body.style.overflow (o ["overflow"])
        if (nombrePropiedad(nodo) !== "overflow") return;
        const estilo = nodo.object;
        if (estilo.type !== "MemberExpression" || nombrePropiedad(estilo) !== "style") return;
        const body = estilo.object;
        if (body.type !== "MemberExpression" || nombrePropiedad(body) !== "body") return;
        context.report({
          node: nodo,
          message:
            "document.body.style.overflow a mano: si dos capas se cierran en otro orden, la página se queda sin scroll. Usa useBloqueoScroll (ui/comun/bloqueo-scroll.js), que lleva la cuenta (CLAUDE.md).",
        });
      },
    };
  },
};

// ---------- JSX con React importado ----------

// Babel Standalone transforma el JSX en React.createElement(...): sin `import React from "react"`, el archivo
// carga bien y falla al pintar («React is not defined»), solo en la pantalla que lo use.
const reglaReactImportado = {
  meta: {
    type: "problem",
    docs: { description: "Todo archivo con JSX importa React (CLAUDE.md)" },
    schema: [],
  },
  create(context) {
    let primerJsx = null;
    const anotar = (n) => {
      if (!primerJsx) primerJsx = n;
    };
    return {
      JSXElement: anotar,
      JSXFragment: anotar,
      "Program:exit"(programa) {
        if (!primerJsx) return;
        const importado = programa.body.some(
          (s) =>
            s.type === "ImportDeclaration" &&
            s.source.value === "react" &&
            s.specifiers.some((e) => e.type === "ImportDefaultSpecifier" && e.local.name === "React"),
        );
        if (!importado) {
          context.report({
            node: primerJsx,
            message:
              "Este archivo tiene JSX y no importa React: Babel lo convierte en React.createElement y fallaría al pintarse. Añade `import React from \"react\"` (CLAUDE.md).",
          });
        }
      },
    };
  },
};

// ---------- Nada importado de otro archivo de ui/ se usa al cargar el módulo ----------

// Entre archivos de ui/ puede haber ciclos de imports (A importa B, que importa C, que importa A). Con un ciclo,
// mientras se carga uno, lo que importa de otro del ciclo aún vale undefined: si se usa fuera de una función (al
// cargarse el módulo), la app se rompe al arrancar, o un valor sale undefined, según el orden en que se carguen.
// Dentro de una función no pasa nada: cuando se llama, todo está cargado. CLAUDE.md pide no usar nada importado al
// cargarse, por si acaso; esta regla marca el caso que de verdad se rompe: un uso al cargar **de un archivo que forma
// ciclo con este**. Así un archivo sin imports (ui/estilos.js, que solo tiene constantes) se puede usar sin más, y si
// mañana alguien crea un ciclo, el error sale entonces, en el archivo que lo usa.
//
// Para saber si hay ciclo se leen los imports relativos de cada archivo (con una expresión regular, sin analizarlo
// entero: algo de más, como un import citado en un comentario, solo puede hacer que marque de más, nunca de menos).

const importsRelativos = new Map(); // archivo → archivos que importa con ruta relativa

function relativosDe(archivo) {
  if (!importsRelativos.has(archivo)) {
    const lista = [];
    try {
      const texto = readFileSync(archivo, "utf8");
      for (const m of texto.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g)) {
        lista.push(path.resolve(path.dirname(archivo), m[1]));
      }
    } catch {
      // Un archivo que no existe o no se puede leer no importa nada: lo marcarán las comprobaciones fijas.
    }
    importsRelativos.set(archivo, lista);
  }
  return importsRelativos.get(archivo);
}

// El camino de imports de `desde` hasta `hasta`, si lo hay (búsqueda en anchura: el más corto), o null.
function caminoDeImports(desde, hasta) {
  const previo = new Map([[desde, null]]);
  const cola = [desde];
  while (cola.length) {
    const actual = cola.shift();
    if (actual === hasta) {
      const camino = [];
      for (let a = actual; a; a = previo.get(a)) camino.unshift(a);
      return camino;
    }
    for (const siguiente of relativosDe(actual)) {
      if (!previo.has(siguiente)) {
        previo.set(siguiente, actual);
        cola.push(siguiente);
      }
    }
  }
  return null;
}

const reglaUiSinUsoAlCargar = {
  meta: {
    type: "problem",
    docs: { description: "Lo importado de un archivo de ui/ en ciclo con este solo se usa dentro de funciones" },
    schema: [],
  },
  create(context) {
    const este = path.resolve(context.filename);
    return {
      ImportDeclaration(imp) {
        if (typeof imp.source.value !== "string" || !imp.source.value.startsWith(".")) return;
        const camino = caminoDeImports(path.resolve(path.dirname(este), imp.source.value), este);
        if (!camino) return; // sin ciclo: lo importado ya está cargado cuando este archivo se carga
        const ciclo = [este, ...camino].map((a) => path.basename(a)).join(" → ");
        for (const variable of context.sourceCode.getDeclaredVariables(imp)) {
          for (const ref of variable.references) {
            // `export { X }` no lee el valor al cargarse (el que importa lo lee cuando lo use).
            if (ref.identifier.parent?.type === "ExportSpecifier") continue;
            let diferido = false;
            for (let ambito = ref.from; ambito; ambito = ambito.upper) {
              if (ambito.type === "function" || ambito.type === "class-field-initializer") {
                diferido = true;
                break;
              }
              if (ambito.type === "module") break;
            }
            if (!diferido) {
              context.report({
                node: ref.identifier,
                message:
                  "«{{nombre}}» viene de {{origen}}, que forma un ciclo de imports con este archivo ({{ciclo}}), y se usa al cargarse el módulo: según el orden de carga valdría undefined. Úsalo dentro de una función (CLAUDE.md).",
                data: { nombre: ref.identifier.name, origen: imp.source.value, ciclo },
              });
            }
          }
        }
      },
    };
  },
};

// ---------- El plugin ----------

export function crearPlugin({ diccionarios, coloresTema, fuentes }) {
  return {
    meta: { name: "fooddraft" },
    rules: {
      "clave-i18n": reglaClaveI18n(diccionarios),
      "color-del-tema": reglaDeColores(coloresTema, "tema"),
      "color-a-mano": reglaDeColores(coloresTema, "otro"),
      "fuente-a-mano": reglaFuenteAMano(fuentes),
      "localstorage-con-try": reglaLocalStorageConTry,
      "sin-storage-list": reglaSinStorageList,
      "sin-overflow-a-mano": reglaSinOverflowAMano,
      "react-importado": reglaReactImportado,
      "ui-sin-uso-al-cargar": reglaUiSinUsoAlCargar,
    },
  };
}

// Para las pruebas.
export { clasificarColor, componentes, patronesDeClave };
