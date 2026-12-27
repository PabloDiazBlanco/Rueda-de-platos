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
// y solo cuando algo no está ya traducido, ni en el aparato (la caché, más abajo) ni en la web («El código publicado ya
// traducido», después): cuando cambian unos pocos archivos y, en localhost, también la primera vez.
//
// La versión se lee de la ruta, no de `Babel.version`, porque hay que saberla sin cargarlo: va en la clave de lo guardado.
// La misma ruta está en la reserva de index.html; ci/comprobaciones-fijas.mjs mira que coincidan, y lee esta línea tal cual.
export const RUTA_BABEL = "librerias/babel-standalone-7.29.11/babel.min.js";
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
// Súbelo si cambian OPCIONES_BABEL o lo que se hace con el resultado: invalida todo lo guardado. También para deshacer una
// traducción mala ya publicada: en los aparatos está guardada con la clave buena, y sin subirlo seguiría usándose
// (documentacion/arquitectura.md, «Publicar ya traducido»).
const VERSION_OPCIONES = 1;
const PREFIJO_CLAVE = `babel-${VERSION_BABEL}|opciones-${VERSION_OPCIONES}|`;
const BASE_DATOS = "fooddraft-codigo-transformado";
// El arranque lo carga index.html aparte, así que no está entre los archivos de la interfaz. Al quitar de la caché lo que ya
// no existe hay que dejarlo: si no, se borraría en cada apertura y la siguiente volvería a necesitar Babel, sin ningún error.
export const ARRANQUE = "auth-bootstrap.jsx";

// Hace algo si pasan `ms` sin que se cancele (devuelve cómo cancelarlo). El reloj cuenta también el rato que la página pasa
// parada (un móvil que cambia de app mientras abre). Al volver, su aviso puede atenderse antes que la respuesta que se esperaba,
// que ya estaba ahí: por eso, al cumplirse, se da una vuelta más.
const VUELTA_DE_MAS = 50;
function alPasar(ms, hacer) {
  let reloj = setTimeout(() => { reloj = setTimeout(hacer, VUELTA_DE_MAS); }, ms);
  return () => clearTimeout(reloj);
}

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

// `solo`: la única ruta que hace falta, o nada si son todas. El arranque es un archivo, y leer los demás (~1,4 MB) para no usarlos lo retrasaría.
function leerGuardados(db, solo) {
  if (!db) return Promise.resolve(new Map());
  return new Promise((ok) => {
    try {
      const almacen = db.transaction("codigo").objectStore("codigo");
      const r = solo ? almacen.getAll(solo) : almacen.getAll();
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
async function leerAlmacen(solo) {
  let db = null;
  let rendido = false;
  let cancelar;
  const leer = async () => {
    db = await abrirAlmacen();
    if (rendido && db) db.close();
    return { db, guardados: rendido ? new Map() : await leerGuardados(db, solo) };
  };
  const rendirse = new Promise((ok) => {
    cancelar = alPasar(TOPE_ALMACEN, () => {
      rendido = true;
      if (db) db.close();
      ok({ db: null, guardados: new Map() });
    });
  });
  const visto = await Promise.race([leer(), rendirse]);
  cancelar();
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

// ---------- El código publicado ya traducido ----------
// La primera vez no hay nada guardado, y traducir la app entera en un móvil modesto son más de 20 segundos. Por eso, al
// publicar, GitHub traduce cada archivo con este mismo Babel y estas mismas funciones (ci/traducir.mjs) y los deja todos en
// RUTA_TRADUCIDO: `{ "archivos": { "<ruta>": { "clave", "js" } } }`. En el repositorio ese archivo está vacío (`{}`), así que
// en localhost traduce siempre Babel.
//  - La fuente se sigue pidiendo siempre, y la clave es su huella: el archivo de otra publicación no puede colar código viejo,
//    porque no coincide. Cualquier fallo al leerlo (no está, llega cortado, no contesta...) cuenta como «no hay», y traduce
//    Babel.
//  - Son unos 480 KB comprimidos, así que solo se pide si compensa: al momento, si para la mayoría de lo que se va a cargar no
//    hay nada guardado; y si no, en cuanto faltan más de TOPE_CON_BABEL. Tras una publicación pequeña cuesta menos traducir los
//    pocos que cambian que bajarlo entero.
//  - «Pedirlo si no hay nada guardado» no vale como regla: el arranque se carga y se guarda antes que la interfaz.
export const RUTA_TRADUCIDO = "codigo-traducido.json";
// El interruptor, para dejar de usarlo si algún día traduce mal y no se sabe por qué. Al apagarlo se sube también
// VERSION_OPCIONES. Las pruebas de ci/ valen con él encendido y apagado: si no, «Calidad» no dejaría publicar el arreglo.
export const USAR_TRADUCIDO = true;
// Medido en un móvil modesto simulado (procesador ×4), al reabrir tras una publicación. Con red normal, pedirlo compensa casi
// desde el primer archivo; con mala red, solo si se pide pronto, porque pasarse del tope es pagar las dos cosas. Con 8, una
// publicación pequeña cuesta lo de siempre, y una mediana o grande, bastante menos con red normal.
const TOPE_CON_BABEL = 8;

// Lo descarga, y lo deja si pasa TOPE_SIN_DATOS sin llegar nada: si no, una petición colgada dejaría la app en el marcador, y se
// puede seguir sin él. No es un tope para la descarga entera: con mala red tarda, y dejarla a medias saldría mucho más caro.
const TOPE_SIN_DATOS = 10000;
async function descargarTraducido(raiz, control) {
  const dejarlo = () => control.abort();
  let cancelar = alPasar(TOPE_SIN_DATOS, dejarlo);
  try {
    const r = await fetch(new URL(RUTA_TRADUCIDO, raiz), { cache: "no-cache", signal: control.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const trozos = [];
    const lector = r.body.getReader();
    for (let t = await lector.read(); !t.done; t = await lector.read()) {
      trozos.push(t.value);
      cancelar();
      cancelar = alPasar(TOPE_SIN_DATOS, dejarlo);
    }
    return JSON.parse(await new Blob(trozos).text()).archivos || {};
  } finally {
    cancelar();
  }
}

let traducido = null; // una vez pedido, vale para toda la apertura: lo pide el arranque y lo aprovecha la interfaz
function pedirTraducido(raiz) {
  const control = new AbortController();
  traducido ??= descargarTraducido(raiz, control).catch(() => {
    // Esta carga sigue con Babel, y la siguiente lo vuelve a intentar, salvo si no contestaba: sería esperar otra vez.
    if (!control.signal.aborted) traducido = null;
    return {};
  });
  return traducido;
}

// Lo que tienen que hacer igual el navegador y ci/traducir.mjs, que importa las dos de aquí.
export async function claveDe(fuente) {
  return PREFIJO_CLAVE + (await huella(fuente));
}
export function transformar(ruta, fuente) {
  try {
    return Babel.transform(fuente, { ...OPCIONES_BABEL, filename: ruta }).code;
  } catch (e) {
    throw new Error(`Error de sintaxis en ${ruta}: ${e.message}`, { cause: e });
  }
}

// Quien traduce en una carga lo que no está guardado en el aparato: con lo publicado ya traducido o con Babel. Con
// `conPublicado: false`, siempre con Babel.
function crearTraductor(raiz, conPublicado) {
  let publicado = conPublicado ? traducido : null; // si ya se ha pedido en esta apertura
  let faltan = 0;
  const pedir = () => { if (conPublicado) publicado ??= pedirTraducido(raiz); };
  return {
    // Antes de traer nada: se pide al momento si la mayoría de lo que se va a cargar no está guardado con el Babel de ahora.
    alEmpezar(previstos, guardados) {
      const sinGuardar = previstos.filter((ruta) => !guardados.get(ruta)?.clave.startsWith(PREFIJO_CLAVE));
      if (sinGuardar.length * 2 > previstos.length) pedir();
    },
    // Los que faltan se cuentan según llegan, sin esperar a tenerlos todos: así Babel empieza a cargarse con el primero (con
    // mala red, esperar costaba más de un segundo). `seGuarda`: si lo ha traducido el Babel que dice la clave.
    async traducir(ruta, clave, fuente) {
      faltan++;
      if (faltan > TOPE_CON_BABEL) pedir();
      // Si Babel no llega, queda lo ya traducido, aunque falten pocos.
      if (!publicado) await asegurarBabel().catch((e) => { pedir(); if (!publicado) throw e; });
      // Se mira después de esperar a Babel: mientras llegaba, puede que se haya pasado del tope.
      const hecho = clave && publicado && (await publicado)[ruta];
      // `hecho.js`: un código vacío no daría error al ejecutarse, y se quedaría guardado.
      if (hecho && hecho.clave === clave && hecho.js && typeof hecho.js === "string") return { js: hecho.js, seGuarda: true };
      await asegurarBabel();
      return { js: transformar(ruta, fuente), seGuarda: Babel.version === VERSION_BABEL };
    },
  };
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

// `cacheTransformado: false` transforma siempre, sin mirar lo guardado ni lo publicado ya traducido (lo usa validacion/, para
// probar siempre la transformación real). `soloEntrada: true` carga `entrada` y lo que ella importe, sin pedir la lista de la
// interfaz: lo usa index.html con el arranque, que no importa nada de ella.
export async function cargarApp({ base = "./", entrada = "app.jsx", cacheTransformado = true, soloEntrada = false } = {}) {
  const raiz = new URL(base, document.baseURI);
  const codigo = new Map();     // ruta -> código ya transformado
  const externos = new Set();   // nombres cortos que hay que traer con import()

  // Caché del código transformado. La clave de cada archivo solo necesita crypto.subtle (https o localhost); guardarlo,
  // además, IndexedDB.
  const conClave = cacheTransformado && !!(globalThis.crypto && crypto.subtle);
  const { db, guardados } = conClave && typeof indexedDB !== "undefined" ? await leerAlmacen(soloEntrada && entrada) : { db: null, guardados: new Map() };
  const nuevos = [];
  const traductor = crearTraductor(raiz, conClave && USAR_TRADUCIDO);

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
    const clave = conClave ? await claveDe(fuente).catch(() => null) : null;
    const guardado = clave && guardados.get(ruta);
    if (guardado && guardado.clave === clave) return guardado.js;
    const { js, seGuarda } = await traductor.traducir(ruta, clave, fuente);
    if (clave && seGuarda) nuevos.push({ ruta, clave, js });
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
  const previstos = [entrada, ...lista];
  traductor.alEmpezar(previstos, guardados);
  await Promise.all(previstos.map(descargar));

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
