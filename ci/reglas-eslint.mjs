// Reglas propias de ESLint para FoodDraft: las reglas de CLAUDE.md que se pueden mirar leyendo el código, sin
// ejecutarlo (punto 15b-2 del plan; documentacion/pruebas-automaticas.md). Hasta ahora dependían de que quien
// escribía o revisaba se acordara; un despiste no se notaba en las pruebas (un texto que falta en euskera sale en
// español, un color a mano se ve igual) o solo en un caso raro (localStorage sin try/catch rompe la pantalla en el
// modo privado de algunos navegadores; un import usado al cargar el módulo vale undefined si hay un ciclo).
//
// El plugin se crea con `crearPlugin({ diccionarios, coloresTema, … })`, porque algunas reglas necesitan datos de la app:
// los cinco diccionarios (logica/i18n-<idioma>.js), los colores del tema de Shell, los códigos de error... Los lee eslint.config.mjs al arrancar;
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
  // Lo variable puede ir vacío ("x" + sufijo, con sufijo a veces ""): `.*`, para no marcar de más la clave base.
  const regex = new RegExp("^" + piezas.map((p) => (typeof p === "string" ? escaparRegex(p) : ".*")).join("") + "$");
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

// Las propiedades que llevan una clave de texto para que otro la pase a t() más tarde (CATEGORY_META[cat].labelKey, las
// ventajas de premium...): en la llamada solo se ve una variable, así que se mira donde se escribe. Solo estos nombres:
// otras que acaban en «Key» no son textos (slotKey, palBaseKey, el apiKey de Firebase).
const PROPIEDADES_CON_CLAVE = new Set(["labelKey", "textoKey", "tituloKey"]);

function reglaClaveI18n(diccionarios) {
  const idiomas = Object.keys(diccionarios);
  return {
    meta: {
      type: "problem",
      docs: { description: "Toda clave de t(idioma, \"…\") existe en los cinco diccionarios (logica/i18n-<idioma>.js)" },
      schema: [],
    },
    create(context) {
      function comprobar(nodoClave, patrones) {
        for (const patron of patrones) {
          const enEspanol =
            patron.exacta !== undefined
              ? diccionarios.es.has(patron.exacta) ? [patron.exacta] : []
              : [...diccionarios.es].filter((k) => patron.regex.test(k));
          if (enEspanol.length === 0) {
            context.report({
              node: nodoClave,
              message:
                patron.exacta !== undefined
                  ? "La clave «{{clave}}» no está en el diccionario español (logica/i18n-es.js): en pantalla saldría el nombre de la clave. Añádela en los cinco idiomas (es, en, ca, gl, eu)."
                  : "Ninguna clave del diccionario español encaja con «{{clave}}» (lo variable, «…»): ¿está bien escrito el trozo fijo? Las claves van en los cinco idiomas (logica/i18n-<idioma>.js).",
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
              node: nodoClave,
              message:
                "Falta el texto en {{donde}}: {{claves}}. En ese idioma saldría en español; todo texto nuevo va en los cinco diccionarios (logica/i18n-<idioma>.js) (CLAUDE.md).",
              data: {
                donde: faltan.map((f) => f.idioma).join(", "),
                claves: [...new Set(faltan.flatMap((f) => f.sinTexto))].slice(0, 4).map((k) => `«${k}»`).join(", "),
              },
            });
          }
        }
      }
      return {
        CallExpression(llamada) {
          if (!esTDeI18n(context, llamada)) return;
          if (llamada.arguments.length < 2) {
            // t("clave") sin el idioma: el texto que se busca sería el idioma, y sale la propia clave.
            context.report({
              node: llamada,
              message: "t() necesita el idioma y la clave: t(idioma, \"clave\", { variables }).",
            });
            return;
          }
          comprobar(llamada.arguments[1], patronesDeClave(llamada.arguments[1]));
        },
        Property(prop) {
          const nombre = !prop.computed && (prop.key.type === "Identifier" ? prop.key.name : prop.key.value);
          if (!PROPIEDADES_CON_CLAVE.has(nombre)) return;
          comprobar(prop.value, patronesDeClave(prop.value));
        },
        // Y como prop de un componente: <Paso tituloKey="cuestionario.….titulo" />
        JSXAttribute(a) {
          if (a.name.type !== "JSXIdentifier" || !PROPIEDADES_CON_CLAVE.has(a.name.name) || !a.value) return;
          const v = a.value.type === "JSXExpressionContainer" ? a.value.expression : a.value;
          comprobar(v, patronesDeClave(v));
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
  // Primero el igual del todo (una variable del tema puede ser otra con transparencia).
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
                  "Color escrito a mano («{{color}}») que no está en el tema: en ui/ los colores van como variables (Shell, ui/marco/cabecera.jsx; dibujos: ui/despensa/tema.js, ui/entreno/gimnasio-tema.js, ui/inicio/tema.js, ui/catalogo/tema.js). Si es de la paleta, añádelo al tema.",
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

// Lo que lanza no es solo `localStorage.getItem(…)`: con las cookies bloqueadas, Chrome lanza ya al **leer la global**
// (`SecurityError: Failed to read the 'localStorage' property from 'Window'`). Así que se mira cualquier uso de la global
// (también `Object.keys(localStorage)` o guardarla en otra variable, `const ls = window.localStorage`), salvo
// `typeof localStorage`, que nunca lanza. Lo mismo con sessionStorage.
const ALMACENES = new Set(["localStorage", "sessionStorage"]);

// Métodos que llaman a su función en el momento: un `try` de fuera sigue protegiendo lo de dentro
// (`try { claves.forEach((k) => localStorage.removeItem(k)) } catch …`). Un callback que se ejecuta más tarde
// (un setTimeout, un evento) ya no está dentro del try, así que ahí se para.
const LLAMAN_AL_MOMENTO = new Set([
  "forEach", "map", "filter", "some", "every", "find", "findIndex", "findLast", "findLastIndex", "reduce", "reduceRight",
  "flatMap", "sort", "toSorted", "from",
]);

// ¿Está dentro del bloque de un try (no del catch ni del finally), sin pasar por una función que se ejecute más tarde?
function dentroDeUnTry(nodo) {
  let hijo = nodo;
  for (let padre = nodo.parent; padre; hijo = padre, padre = padre.parent) {
    if (padre.type === "TryStatement" && padre.block === hijo) return true;
    if (esFuncion(padre)) {
      const llamada = padre.parent;
      const alMomento =
        llamada?.type === "CallExpression" &&
        llamada.arguments.includes(padre) &&
        llamada.callee.type === "MemberExpression" &&
        LLAMAN_AL_MOMENTO.has(nombrePropiedad(llamada.callee));
      if (!alMomento) return false;
    }
  }
  return false;
}

const reglaLocalStorageConTry = {
  meta: {
    type: "problem",
    docs: { description: "localStorage y sessionStorage solo dentro de un try (CLAUDE.md)" },
    schema: [],
  },
  create(context) {
    const vistos = new Set();
    function mirar(nodo, nombre) {
      if (vistos.has(nodo) || dentroDeUnTry(nodo)) return;
      vistos.add(nodo);
      context.report({
        node: nodo,
        message:
          "{{nombre}} fuera de un try: en el modo privado de algunos navegadores, con las cookies bloqueadas o con el almacenamiento lleno, lanza un error y rompe la pantalla. Envuélvelo en try/catch (CLAUDE.md).",
        data: { nombre },
      });
    }
    return {
      // window.localStorage, globalThis.localStorage, self.localStorage
      MemberExpression(nodo) {
        const nombre = nombrePropiedad(nodo);
        if (
          ALMACENES.has(nombre) &&
          nodo.object.type === "Identifier" &&
          ["window", "globalThis", "self"].includes(nodo.object.name)
        ) {
          mirar(nodo, nombre);
        }
      },
      // localStorage suelto: las referencias a la global (una variable local que se llame igual no cuenta).
      "Program:exit"() {
        const global = context.sourceCode.scopeManager.globalScope;
        const refs = global.through.filter((r) => ALMACENES.has(r.identifier.name));
        for (const nombre of ALMACENES) refs.push(...(global.set.get(nombre)?.references ?? []));
        for (const ref of refs) {
          const id = ref.identifier;
          if (id.parent?.type === "UnaryExpression" && id.parent.operator === "typeof") continue;
          mirar(id, id.name);
        }
      },
    };
  },
};

// ---------- Los códigos del registro de errores ----------

// `registrarError` (la de ui/comun/registrar.js, o `window.registrarError`) y las dos que la llaman por dentro:
// `apuntarError` (logica/sincro-motor.js) y `errorDeFuncion` (auth-bootstrap.jsx).
const CUENTAN_ERRORES = new Set(["registrarError", "apuntarError", "errorDeFuncion"]);

// ¿Este nombre es un parámetro de una función que lo envuelve? Es lo que hacen las de arriba: pasan el código que les dan, y
// quien se mira es quien las llama.
function esParametro(context, id) {
  for (let ambito = context.sourceCode.getScope(id); ambito; ambito = ambito.upper) {
    const variable = ambito.set.get(id.name);
    if (variable) return variable.defs[0]?.type === "Parameter";
  }
  return false;
}

const reglaCodigoDeError = (codigosDeError) => ({
  meta: {
    type: "problem",
    docs: { description: "El código de registrarError(\"…\") está en CODIGOS (logica/registro-errores.js)" },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(llamada) {
        const c = llamada.callee;
        const nombre = c.type === "Identifier" ? c.name : c.type === "MemberExpression" ? nombrePropiedad(c) : null;
        if (!CUENTAN_ERRORES.has(nombre)) return;
        const codigo = llamada.arguments[0];
        if (codigo?.type === "Identifier" && esParametro(context, codigo)) return;
        const patrones = patronesDeClave(codigo);
        if (!patrones.length || patrones.some((p) => p.exacta === undefined)) {
          context.report({
            node: codigo ?? llamada,
            message:
              "{{nombre}}() necesita el código escrito tal cual (o un «cond ? … : …» de dos): así se ve que está en la lista, y nunca sale un texto de fuera (logica/registro-errores.js).",
            data: { nombre },
          });
          return;
        }
        for (const { exacta } of patrones) {
          if (codigosDeError.has(exacta)) continue;
          context.report({
            node: codigo,
            message:
              "«{{codigo}}» no está en CODIGOS (logica/registro-errores.js): el aviso llegaría como «registro.codigoDesconocido». Añádelo ahí, con cuándo no se manda, y a la tabla de documentacion/backend.md.",
            data: { codigo: exacta },
          });
        }
      },
    };
  },
});

// ---------- window.storage.list() y el scroll del body ----------

const esStorage = (n) =>
  !!n && ((n.type === "Identifier" && n.name === "storage") || (n.type === "MemberExpression" && nombrePropiedad(n) === "storage"));

const MENSAJE_LIST =
  "storage.list() lee en Firestore la colección entera del usuario, con su contenido (CLAUDE.md). Usa las claves conocidas o un índice (logica/versiones.js, documentacion/datos.md).";

const reglaSinStorageList = {
  meta: {
    type: "problem",
    docs: { description: "Nunca window.storage.list() (CLAUDE.md)" },
    schema: [],
  },
  create(context) {
    return {
      MemberExpression(nodo) {
        if (nombrePropiedad(nodo) === "list" && esStorage(nodo.object)) context.report({ node: nodo, message: MENSAJE_LIST });
      },
      // const { list } = window.storage
      VariableDeclarator(decl) {
        if (decl.id.type !== "ObjectPattern" || !esStorage(decl.init)) return;
        for (const p of decl.id.properties) {
          if (p.type === "Property" && !p.computed && (p.key.name ?? p.key.value) === "list") {
            context.report({ node: p, message: MENSAJE_LIST });
          }
        }
      },
    };
  },
};

// document.body.style y document.documentElement.style: el scroll de la página.
const esEstiloDeLaPagina = (n) =>
  n.type === "MemberExpression" &&
  nombrePropiedad(n) === "style" &&
  n.object.type === "MemberExpression" &&
  ["body", "documentElement"].includes(nombrePropiedad(n.object));

const MENSAJE_OVERFLOW =
  "El overflow de la página a mano: si dos capas se cierran en otro orden, la página se queda sin scroll. Usa useBloqueoScroll (ui/comun/bloqueo-scroll.js), que lleva la cuenta (CLAUDE.md).";

const reglaSinOverflowAMano = {
  meta: {
    type: "problem",
    docs: { description: "El scroll de la página solo con useBloqueoScroll (CLAUDE.md)" },
    schema: [],
  },
  create(context) {
    return {
      // document.body.style.overflow (o overflowY, overflowX, ["overflow"]), y lo mismo de documentElement
      MemberExpression(nodo) {
        if (["overflow", "overflowX", "overflowY"].includes(nombrePropiedad(nodo)) && esEstiloDeLaPagina(nodo.object)) {
          context.report({ node: nodo, message: MENSAJE_OVERFLOW });
        }
      },
      // document.body.style.setProperty("overflow", …)
      CallExpression(llamada) {
        const c = llamada.callee;
        const prop = llamada.arguments[0];
        if (
          c.type === "MemberExpression" &&
          nombrePropiedad(c) === "setProperty" &&
          esEstiloDeLaPagina(c.object) &&
          prop?.type === "Literal" &&
          typeof prop.value === "string" &&
          prop.value.startsWith("overflow")
        ) {
          context.report({ node: llamada, message: MENSAJE_OVERFLOW });
        }
      },
    };
  },
};

// ---------- Nunca texto suelto en el JSX ----------

// Todo texto de la interfaz va como clave en los cinco diccionarios (CLAUDE.md): un texto escrito en el JSX sale igual en
// los cinco idiomas. Se mira el texto entre etiquetas y los atributos que lee una persona (title, placeholder,
// aria-label, alt) escritos tal cual. Solo cuentan las palabras: «·», «→» o «✓» no se traducen. Las palabras que no se
// traducen (unidades como «kg», las marcas) van en la lista de eslint.config.mjs, con su porqué; un texto pasa si todas
// sus palabras están en ella («kcal · P», «kg)»).
const PALABRA = /\p{L}+/gu;
const ATRIBUTOS_QUE_SE_LEEN = new Set(["title", "placeholder", "aria-label", "alt"]);

function reglaTextoEnJsx(permitidos) {
  return {
    meta: {
      type: "problem",
      docs: { description: "Nunca texto suelto en el JSX: va con t(idioma, \"clave\") (CLAUDE.md)" },
      schema: [],
    },
    create(context) {
      function mirar(nodo, texto) {
        const limpio = texto.replace(/\s+/g, " ").trim();
        const palabras = limpio.match(PALABRA) ?? [];
        if (palabras.every((p) => permitidos.has(p))) return;
        context.report({
          node: nodo,
          message:
            "Texto suelto en la interfaz («{{texto}}»): saldría igual en los cinco idiomas. Va como clave en los diccionarios (logica/i18n-<idioma>.js) y se pinta con t(idioma, \"clave\") (CLAUDE.md). Si es una unidad o una marca, que no se traduce, añádela a TEXTOS_QUE_NO_SE_TRADUCEN de ci/eslint.config.mjs.",
          data: { texto: limpio.length > 60 ? limpio.slice(0, 57) + "…" : limpio },
        });
      }
      const literal = (n) =>
        n?.type === "Literal" && typeof n.value === "string"
          ? n.value
          : n?.type === "TemplateLiteral" && n.expressions.length === 0
            ? n.quasis[0].value.cooked
            : null;
      // Los textos fijos de lo que va entre llaves como hijo: una cadena, los trozos fijos de una plantilla
      // (`${n} kg` → «kg»), las dos ramas de un `? :` y lo de detrás de un `&&` o un `||`.
      function textosFijos(n, salida) {
        if (!n) return salida;
        if (n.type === "Literal" && typeof n.value === "string") salida.push([n, n.value]);
        else if (n.type === "TemplateLiteral") salida.push([n, n.quasis.map((q) => q.value.cooked).join(" ")]);
        else if (n.type === "ConditionalExpression") {
          textosFijos(n.consequent, salida);
          textosFijos(n.alternate, salida);
        } else if (n.type === "LogicalExpression") textosFijos(n.right, salida);
        return salida;
      }
      const esStyle = (el) => el?.type === "JSXElement" && el.openingElement.name.type === "JSXIdentifier" && el.openingElement.name.name === "style";
      return {
        JSXText(n) {
          mirar(n, n.value);
        },
        // {"Guardar"}, {cond ? "Sí" : "No"}... como hijo de una etiqueta (no el CSS de un <style>, ni un atributo)
        JSXExpressionContainer(c) {
          if (c.parent?.type === "JSXAttribute" || esStyle(c.parent)) return;
          for (const [nodo, texto] of textosFijos(c.expression, [])) mirar(nodo, texto);
        },
        JSXAttribute(a) {
          if (a.name.type !== "JSXIdentifier" || !ATRIBUTOS_QUE_SE_LEEN.has(a.name.name)) return;
          const v = a.value?.type === "JSXExpressionContainer" ? a.value.expression : a.value;
          const texto = literal(v);
          if (texto !== null) mirar(v, texto);
        },
      };
    },
  };
}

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

export function crearPlugin({ diccionarios, coloresTema, fuentes, textosQueNoSeTraducen = [], codigosDeError = new Set() }) {
  return {
    meta: { name: "fooddraft" },
    rules: {
      "clave-i18n": reglaClaveI18n(diccionarios),
      "codigo-de-error": reglaCodigoDeError(codigosDeError),
      "color-del-tema": reglaDeColores(coloresTema, "tema"),
      "color-a-mano": reglaDeColores(coloresTema, "otro"),
      "fuente-a-mano": reglaFuenteAMano(fuentes),
      "localstorage-con-try": reglaLocalStorageConTry,
      "sin-storage-list": reglaSinStorageList,
      "sin-overflow-a-mano": reglaSinOverflowAMano,
      "react-importado": reglaReactImportado,
      "texto-en-jsx": reglaTextoEnJsx(new Set(textosQueNoSeTraducen)),
      "ui-sin-uso-al-cargar": reglaUiSinUsoAlCargar,
    },
  };
}

// Para las pruebas.
export { clasificarColor, componentes, patronesDeClave };
