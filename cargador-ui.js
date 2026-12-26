// ---------- Cargador de la interfaz (auth-bootstrap.jsx, app.jsx + ui/) ----------
// Módulo sin JSX: lo importan index.html (que carga con él el arranque, auth-bootstrap.jsx), auth-bootstrap.jsx
// (la app real) y validacion/index.html (las pruebas), así que todos cargan la interfaz exactamente igual, nunca
// con una copia.
//
// Por qué existe: el importmap decide dónde buscar un archivo, pero no lo transforma, y un .jsx
// necesita pasar por Babel antes de que el navegador lo ejecute. Hasta octubre de 2026 eso obligaba
// a tener toda la interfaz en un único app.jsx (ver CLAUDE.md, "Cómo se carga la interfaz"). Este
// cargador lo resuelve sin build: descarga app.jsx y todos los archivos de ui/, los pasa por Babel
// convirtiendo sus import/export en un registro propio (plugin "transform-modules-commonjs", que
// ya trae Babel Standalone) y los enlaza entre sí en el navegador. Los componentes se escriben con
// import/export normales; nada de esto se nota al escribirlos.
//
// Reglas de resolución:
//  - Rutas relativas ("./ui/...", "../comun/modal.jsx"): archivos de la interfaz, relativos al que
//    los importa. Se descargan, se transforman y se ejecutan una sola vez cada uno.
//  - Nombres cortos ("react", "lucide-react", "i18n", "macros"...): se resuelven con el importmap
//    de la página mediante import() dinámico, igual que antes.
//
// ui/archivos.json es la lista de archivos de ui/: el cargador la usa para pedirlos todos en
// paralelo (en vez de ir descubriéndolos por niveles) y sw.js para guardarlos para el modo sin
// conexión. Si falta alguno en la lista, el cargador lo descarga igualmente al descubrirlo — la app
// no se rompe — pero no quedaría disponible sin conexión: validacion/ lo detecta (caso "Carga de la
// interfaz").

// ---------- Babel, solo si hace falta ----------
// Son 3 MB que el navegador tiene que leer enteros antes de traducir nada: en un móvil modesto, más de un segundo. Hasta
// diciembre de 2026 los cargaba index.html en cada apertura, aunque no hubiera nada que traducir. Ahora los pide este archivo,
// y solo cuando algo no está ya traducido en el aparato (la caché, más abajo): la primera vez y cuando cambia un archivo.
//
// La versión se lee de la ruta, no de `Babel.version`, porque hay que saberla sin cargarlo: va en la clave de lo guardado.
// La misma ruta está en la reserva de index.html; ci/comprobaciones-fijas.mjs mira que coincidan, y lee esta línea tal cual.
const RUTA_BABEL = "librerias/babel-standalone-7.29.11/babel.min.js";
const VERSION_BABEL = RUTA_BABEL.match(/babel-standalone-([^/]+)\//)[1];

let cargaDeBabel = null; // la petición en marcha: todos los archivos que lo necesiten esperan a la misma

// Espera a que exista `window.Babel`. Si ya está (lo trae un index.html de antes), se usa ese. Si falla (un corte de red), la
// siguiente llamada lo pide otra vez.
export function asegurarBabel() {
  if (globalThis.Babel) return Promise.resolve();
  if (!cargaDeBabel) {
    cargaDeBabel = new Promise((ok, mal) => {
      const script = document.createElement("script");
      // Desde este archivo y no desde la página: validacion/ está en otra carpeta.
      script.src = new URL(RUTA_BABEL, import.meta.url).href;
      const fallar = () => {
        cargaDeBabel = null;
        script.remove();
        // `archivo: null`: lo reciben todos los archivos que esperaban, y ninguno tiene la culpa (`senalando`, abajo).
        mal(Object.assign(new Error("No se ha podido cargar Babel"), { archivo: null }));
      };
      // Una página de error que contesta 200 también cuenta como cargada: se mira que Babel esté.
      script.onload = () => (globalThis.Babel ? ok() : fallar());
      script.onerror = fallar;
      document.head.appendChild(script);
    });
  }
  return cargaDeBabel;
}

let cargados = []; // rutas efectivamente cargadas en la última carga (para validacion/)
const pedidos = new Set(); // rutas que se han empezado a pedir, también las que fallan (para el registro de errores)

// Los módulos de la propia app que están en el importmap de la página (logica/ y este archivo): nombre corto → ruta desde la
// raíz de la app. Las librerías (librerias/) y sus adaptadores (adaptadores/) no cuentan, aunque estén en nuestra web: no son sitios
// donde buscar un fallo nuestro, y el servidor no acepta un aviso con un lugar así (functions/registrarError.js).
const DE_LIBRERIA = /^(?:librerias|adaptadores)\//;
function modulosDelImportmap() {
  try {
    const { imports } = JSON.parse(document.querySelector('script[type="importmap"]').textContent);
    const relativos = Object.entries(imports).filter(([, r]) => esRelativo(r)).map(([nombre, r]) => [nombre, r.replace(/^(?:\.{1,2}\/)+/, "")]);
    return new Map(relativos.filter(([, r]) => !DE_LIBRERIA.test(r)));
  } catch (e) {
    return new Map();
  }
}

// Todos los archivos de la app que se conocen ahora mismo. El registro de errores (logica/registro-errores.js) solo dice de
// qué archivo es un fallo si está en esta lista.
export function archivosDeLaApp() {
  return [...new Set([...modulosDelImportmap().values(), ...pedidos])];
}

// Si algo falla al traer un archivo, el error dice cuál era (`archivo`): así el registro de errores puede contarlo sin leer el
// mensaje, que nunca se manda. Un error que ya trae `archivo` se queda como está, también con `null` (Babel, arriba).
async function senalando(archivo, trabajo) {
  try {
    return await trabajo();
  } catch (e) {
    if (archivo && e && typeof e === "object" && !("archivo" in e)) e.archivo = archivo;
    throw e;
  }
}

// ---------- Caché del código ya transformado (IndexedDB) ----------
// Sin esto, Babel transformaría toda la interfaz en cada arranque: 1,1-1,5 s de CPU en escritorio y varias veces más en
// un móvil (medido en el diagnóstico de octubre de 2026, local/diagnostico-2026-10/04-rendimiento.md § 5).
// Aquí se guarda el resultado de cada archivo entre visitas, con una clave que cambia en cuanto cambia
// cualquier cosa que influya en él: la versión de Babel, las opciones de abajo y el contenido exacto del
// archivo (su SHA-256). Lo importante:
//  - La fuente se sigue pidiendo SIEMPRE (con no-cache, así que suele ser un 304 barato). La caché solo
//    recuerda transformar(fuente); nunca decide qué versión de un archivo se usa, así que tras un despliegue
//    no puede mezclar archivos viejos con nuevos.
//  - Si algo falla (sin IndexedDB, sin crypto.subtle fuera de https/localhost, cuota llena, navegación
//    privada...) o la base no contesta (`leerAlmacen`), se transforma como siempre. Solo se guarda después de que la interfaz se haya ejecutado
//    sin errores, así que un resultado roto no llega a guardarse.
//  - Y solo si lo ha transformado el Babel que dice la clave. Una página de antes trae el suyo, que podría ser otro: el
//    resultado sirve, pero guardado con esa clave se quedaría para siempre.
//  - IndexedDB y no localStorage: el código transformado pesa ~1,4 MB y localStorage (≈5 MB por origen) lo
//    comparten el entreno y el período; llenarlo los rompería.
const OPCIONES_BABEL = { presets: ["react"], plugins: ["transform-modules-commonjs"], sourceType: "module" };
// Súbelo si cambian OPCIONES_BABEL o lo que se hace con el resultado: invalida todo lo guardado.
const VERSION_OPCIONES = 1;
const BASE_DATOS = "fooddraft-codigo-transformado";
// El arranque lo carga index.html aparte, así que no está entre los archivos de la interfaz. Al quitar de la caché lo que ya
// no existe hay que dejarlo: si no, se borraría en cada apertura y la siguiente volvería a necesitar Babel, sin ningún error.
const ARRANQUE = "auth-bootstrap.jsx";

function abrirAlmacen() {
  return new Promise((ok) => {
    let req;
    try {
      req = indexedDB.open(BASE_DATOS, 1);
    } catch (e) {
      ok(null);
      return;
    }
    req.onupgradeneeded = () => req.result.createObjectStore("codigo", { keyPath: "ruta" });
    req.onsuccess = () => ok(req.result);
    req.onerror = () => ok(null);
    req.onblocked = () => ok(null);
  });
}

function leerTodo(db) {
  if (!db) return Promise.resolve(new Map());
  return new Promise((ok) => {
    try {
      const r = db.transaction("codigo").objectStore("codigo").getAll();
      r.onsuccess = () => ok(new Map(r.result.map((e) => [e.ruta, e])));
      r.onerror = () => ok(new Map());
    } catch (e) {
      ok(new Map());
    }
  });
}

// Lo guardado: la base abierta (o null) y sus archivos. Con un tope de tiempo, porque una base que no contesta (ni bien ni
// mal) dejaría la app en el marcador para siempre, sin llegar ni a la bienvenida. Pasado, se sigue como si no hubiera nada
// guardado, y si la base se abre más tarde, se cierra. El tope es holgado a propósito: lo normal es que conteste en menos de
// un segundo hasta en un móvil lento, y rendirse antes de tiempo sale caro (hay que transformarlo todo).
const TOPE_ALMACEN = 3000;
async function leerAlmacen() {
  let db = null;
  let rendido = false;
  let reloj;
  const leer = async () => {
    db = await abrirAlmacen();
    if (rendido && db) db.close();
    return { db, guardados: rendido ? new Map() : await leerTodo(db) };
  };
  const rendirse = new Promise((ok) => {
    reloj = setTimeout(() => {
      rendido = true;
      if (db) db.close();
      ok({ db: null, guardados: new Map() });
    }, TOPE_ALMACEN);
  });
  const visto = await Promise.race([leer(), rendirse]);
  clearTimeout(reloj);
  return visto;
}

// En segundo plano (nadie lo espera). `vivas`: si se pasa, se quitan las rutas guardadas que ya no existen.
function guardarTransformados(db, nuevos, vivas) {
  try {
    const tx = db.transaction("codigo", "readwrite");
    const almacen = tx.objectStore("codigo");
    nuevos.forEach((e) => almacen.put(e));
    if (vivas) {
      const r = almacen.getAllKeys();
      r.onsuccess = () => r.result.forEach((ruta) => { if (!vivas.has(ruta)) almacen.delete(ruta); });
    }
    tx.oncomplete = tx.onerror = tx.onabort = () => db.close();
  } catch (e) {
    try { db.close(); } catch (e2) { /* nada */ }
  }
}

async function huella(texto) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
}

// Rutas relativas a la raíz de la app ("ui/menu/menu-completo.jsx"), sin "./" ni "..".
function resolver(desde, especificador) {
  const base = desde.includes("/") ? desde.slice(0, desde.lastIndexOf("/") + 1) : "";
  const partes = (base + especificador).split("/");
  const salida = [];
  for (const p of partes) {
    if (p === "" || p === ".") continue;
    if (p === "..") salida.pop();
    else salida.push(p);
  }
  return salida.join("/");
}
const esRelativo = (e) => e.startsWith("./") || e.startsWith("../");

// Babel transforma "import X from 'react'" en require("react") + una ayuda que, si el módulo no
// lleva la marca __esModule, envuelve el módulo entero como si fuera su "default". Los módulos
// nativos (namespaces de import()) no la llevan, así que se les añade para que el default import
// reciba el export default de verdad y no el namespace completo.
//
// Los iconos llegan todos juntos en `piezas` (adaptadores/lucide-react.js, que dice por qué): se sacan aquí, y cada pantalla
// encuentra el suyo por su nombre. Sin `piezas` (la dirección de antes, en una página a medio actualizar) se queda como venga.
function comoModuloBabel(ns, nombre) {
  const piezas = nombre === "lucide-react" && ns.piezas ? ns.piezas : ns;
  return { __esModule: true, ...piezas };
}

// `cacheTransformado: false` transforma siempre (lo usa validacion/, para probar siempre la transformación
// real). `soloEntrada: true` carga `entrada` y lo que ella importe, sin pedir la lista de la interfaz: lo usa index.html
// con el arranque, que no importa nada de ella.
export async function cargarApp({ base = "./", entrada = "app.jsx", cacheTransformado = true, soloEntrada = false } = {}) {
  const raiz = new URL(base, document.baseURI);
  const codigo = new Map();     // ruta -> código ya transformado
  const externos = new Set();   // nombres cortos que hay que traer con import()

  // Caché del código transformado. La clave de cada archivo solo necesita crypto.subtle (https o localhost); guardarlo,
  // además, IndexedDB.
  const conClave = cacheTransformado && !!(globalThis.crypto && crypto.subtle);
  const { db, guardados } = conClave && typeof indexedDB !== "undefined" ? await leerAlmacen() : { db: null, guardados: new Map() };
  const prefijoClave = `babel-${VERSION_BABEL}|opciones-${VERSION_OPCIONES}|`;
  const nuevos = [];

  async function descargar(ruta) {
    if (codigo.has(ruta)) return;
    codigo.set(ruta, null); // reservado, para no pedirlo dos veces en paralelo
    pedidos.add(ruta);
    const js = await senalando(ruta, () => traerYTransformar(ruta));
    // sourceURL: en las herramientas del navegador cada archivo aparece con su nombre real.
    codigo.set(ruta, js + `\n//# sourceURL=${new URL(ruta, raiz).href}`);
    const pendientes = [];
    for (const [, , esp] of js.matchAll(/require\((["'])([^"']+)\1\)/g)) {
      if (esRelativo(esp)) pendientes.push(descargar(resolver(ruta, esp)));
      else externos.add(esp);
    }
    await Promise.all(pendientes);
  }

  async function traerYTransformar(ruta) {
    // cache: "no-cache" = el navegador puede usar su copia, pero solo tras confirmar con el servidor
    // que no ha cambiado (respuesta 304, muy barata). Con la interfaz repartida en muchos archivos,
    // fiarse a ciegas de la caché HTTP (GitHub Pages la permite 10 minutos) podría mezclar archivos
    // nuevos con otros viejos justo después de un despliegue. Con el service worker activo da igual:
    // él ya pide siempre la versión de red (ver sw.js).
    const resp = await fetch(new URL(ruta, raiz), { cache: "no-cache" });
    if (!resp.ok) throw new Error(`No se ha podido cargar ${ruta} (HTTP ${resp.status})`);
    const fuente = await resp.text();
    let clave = null;
    if (conClave) {
      try {
        clave = prefijoClave + (await huella(fuente));
      } catch (e) {
        clave = null;
      }
    }
    const guardado = clave && guardados.get(ruta);
    if (guardado && guardado.clave === clave) return guardado.js;
    await asegurarBabel();
    let js;
    try {
      js = Babel.transform(fuente, { ...OPCIONES_BABEL, filename: ruta }).code;
    } catch (e) {
      throw new Error(`Error de sintaxis en ${ruta}: ${e.message}`, { cause: e });
    }
    if (clave && Babel.version === VERSION_BABEL) nuevos.push({ ruta, clave, js });
    return js;
  }

  // 1) La lista conocida, en paralelo con la entrada; 2) lo que se descubra por el camino.
  let lista = [];
  if (!soloEntrada) {
    try {
      const r = await fetch(new URL("ui/archivos.json", raiz), { cache: "no-cache" });
      if (r.ok) lista = await r.json();
    } catch (e) {
      // Sin la lista se cargan igual, descubriéndolos a partir de los import de cada archivo.
    }
  }
  await Promise.all([entrada, ...lista].map(descargar));

  // 3) Módulos externos (React, lucide, logica/...) con el importmap de la página.
  const modulosExternos = new Map();
  const deLaApp = modulosDelImportmap();
  await Promise.all([...externos].map(async (esp) => {
    modulosExternos.set(esp, comoModuloBabel(await senalando(deLaApp.get(esp), () => import(esp)), esp));
  }));

  // 4) Ejecución bajo demanda, cada archivo una sola vez. Los ciclos entre archivos no son un
  // problema mientras nadie use un componente ajeno al cargarse (solo al pintarse), que es el caso
  // de toda la interfaz: Babel accede a lo importado en el momento de usarlo, no al importarlo.
  const ejecutados = new Map();
  cargados = [];
  function requerir(desde, esp) {
    if (!esRelativo(esp)) {
      if (!modulosExternos.has(esp)) throw new Error(`Módulo externo no cargado: ${esp} (importado desde ${desde})`);
      return modulosExternos.get(esp);
    }
    const ruta = resolver(desde, esp);
    if (ejecutados.has(ruta)) return ejecutados.get(ruta).exports;
    const fuente = codigo.get(ruta);
    if (!fuente) throw new Error(`Archivo no encontrado: ${ruta} (importado desde ${desde})`);
    const modulo = { exports: {} };
    ejecutados.set(ruta, modulo);
    cargados.push(ruta);
    // eslint-disable-next-line no-new-func -- ejecuta el código de la app que Babel acaba de transformar (nada de fuera)
    new Function("require", "module", "exports", fuente)((e) => requerir(ruta, e), modulo, modulo.exports);
    return modulo.exports;
  }
  const resultado = requerir("", "./" + entrada); // si lanza, no se guarda nada
  // Solo una carga completa de la app (con la lista) sabe qué rutas ya no existen y puede quitarlas.
  if (db) guardarTransformados(db, nuevos, entrada === "app.jsx" && lista.length ? new Set([ARRANQUE, ...codigo.keys()]) : null);
  return resultado;
}

// Archivos de ui/ que se cargaron de verdad en la última llamada a cargarApp (sin app.jsx). Lo usa
// validacion/ para comprobar que ui/archivos.json no se ha quedado atrás.
export function archivosCargados() {
  return cargados.filter((r) => r.startsWith("ui/")).sort();
}
