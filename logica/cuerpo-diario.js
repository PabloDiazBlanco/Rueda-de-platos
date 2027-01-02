// ---------- Sueño, pasos y favoritos de los informes (área Cuerpo, 26-oct-2026) ----------
// Módulo de lógica pura (sin JSX, sin React) de los datos nuevos del área Cuerpo que piden los informes
// cruzados y el constructor (local/ideas/esteticas/registro.md, «DECISIONES FINALES», bloque CUERPO):
//
// 1. **El diario del cuerpo** (`rueda-de-platos:cuerpo-diario-v1`, lo lleva ui/estado/cuerpo.js): una
//    entrada por día con lo que se apunta a mano y no sale de ninguna otra parte de la app — el sueño
//    (horas y calidad) y los pasos. Sueño y pasos comparten documento porque los dos son «una cifra al día»,
//    los dos son gratis y opcionales, y así una cuenta que los apunta solo escribe un documento. Forma:
//      { version: 2, dias: { "AAAA-MM-DD": { sueno?: { horas, calidad, sinRecorte? }, pasos? } } }
//    El sueño se guarda con la fecha del día en que uno **se despierta**: «anoche» de hoy es la entrada de
//    hoy. Así la noche queda en el mismo día que la comida y el entreno que vienen después, que es lo que
//    comparan los informes («¿las noches cortas te pasan factura?»).
//    - Horas: de 0 a 24, de cuarto en cuarto (el deslizador de la pantalla Sueño va de 0 a 14, y su 14 dice
//      «14 h o más»). **Hasta la versión 1 se recortaban a 3-11**: una noche de 2 h quedaba como 3 y una de 13 como 11,
//      y ya no se puede saber cuáles. Por eso, desde la 2, una noche de 3 u 11 h justas lleva `sinRecorte: true`
//      (apuntarNoche): sin esa marca, puede ser un recorte de antes (puedeSerRecorte). Cambiar solo la cara de una de esas
//      noches no la pone: nadie ha dicho nada de las horas (opNoche).
//    - Calidad: cinco caras que se guardan como 2, 4, 6, 8 y 10 (decisión del 26-oct): la escala de los
//      informes sigue siendo de 1 a 10 por si algún día se apunta con más detalle, pero hoy solo hay cinco
//      niveles.
//    - Pasos: un número entero de 0 a 100.000; vacío = sin dato (no es lo mismo que 0, que es «no anduve»).
//      Nada de interruptor: todo es opcional (decisión del 26-oct).
//
// 2. **Los favoritos de los informes** (`rueda-de-platos:informes-favoritos-v1`): la estrella de un
//    informe predefinido o de uno montado en el constructor. Se guardan en la cuenta (en la nube, como los
//    demás datos) porque son una preferencia del usuario, no del dispositivo. Forma:
//      { version: 1, lista: [{ id, tipo: "pre" | "cons", spec? }] }
//    `spec` (solo los del constructor) es la pregunta montada: { pregunta, huecos, periodo, vista }.
//    No se guarda el título: se vuelve a escribir en el idioma de cada momento.
//
// Ninguno de los dos pasa por migrateData (como la despensa o el entreno, cada clave tiene su migración).
//
// Las migraciones (R12, noviembre de 2026, logica/versiones.js):
// - No tocan un documento de una versión más nueva de la app: lanzan el error y el hook no escribe nada.
// - **Conservan lo que no conocen.** Antes rehacían cada documento solo con lo que sabían (un día con `sueno` y
//   `pasos`, un sueño con `horas` y `calidad`, un favorito con `id`, `tipo` y `spec`), así que una copia vieja de
//   la app borraba al abrirse cualquier campo que hubiera añadido una versión más nueva (como la `fuente` de una
//   medida que llegue de un reloj, H5 del diccionario de datos). Ahora lo conocido se sigue limpiando igual y lo
//   demás se queda como está. Corregir a mano un sueño sí lo rehace entero (apuntarSueno), sin esos campos: lo
//   apuntado a mano no viene de ningún aparato. Un tipo de favorito desconocido también se quita: esta copia no
//   sabría enseñarlo, y una versión que añada uno tiene que subir VERSIONES.informesFavoritos.
// - **El diario está en la versión 2** (diciembre de 2026, cambios de forma, C4). La forma casi no cambia, pero una copia de
//   antes aplica su migración a todo el documento cada vez que guarda algo: bastaría con apuntar los pasos en ella para que
//   una noche de 2 h pasara a 3. Con la 2, esa copia enseña «Actualiza FoodDraft» y no guarda. Pasar de la 1 a la 2 no cambia
//   ningún valor, y la pone la primera escritura del diario, también la de unos pasos (abrir la app no escribe nada).
//
// Desde R4 (subtarea S1b, noviembre de 2026) las dos claves van por el **motor de sincronización entre aparatos**
// (documentacion/sincronizacion.md; diseño en local/auditoria-2026-11/13-r4-diseno-sincronizacion.md): ya no se guarda
// el documento entero, sino **lo que se hace** («he apuntado 7 h de sueño anoche»), como un mensaje de WhatsApp. Son
// las primeras claves que pasan al motor, el piloto en producción. Las operaciones están al final de este archivo.

import { VERSIONES, exigirVersionConocida } from "versiones";
import { gana, conSello } from "sincro-sellos";
import { APLICADA, HECHA } from "sincro-operaciones";

// Las versiones viven en logica/versiones.js, con las de las demás claves: subirlas es cambiarlas allí.
export const VERSION_DIARIO = VERSIONES.cuerpoDiario;
export const VERSION_FAVORITOS = VERSIONES.informesFavoritos;

// Las dos claves de la cuenta (en la nube, `users/{uid}/keys/`). Viven aquí y no en el hook para que las operaciones
// del motor, que son lógica pura, sepan qué claves tocan.
export const CLAVE_DIARIO = "rueda-de-platos:cuerpo-diario-v1";
export const CLAVE_FAVORITOS = "rueda-de-platos:informes-favoritos-v1";

// Los campos de `objeto` que no están en `conocidos`, en su orden (lo que una versión más nueva haya añadido).
function desconocidos(objeto, conocidos) {
  const fuera = {};
  if (!objeto || typeof objeto !== "object" || Array.isArray(objeto)) return fuera;
  Object.keys(objeto).forEach((k) => { if (!conocidos.includes(k)) fuera[k] = objeto[k]; });
  return fuera;
}

// Las horas de una noche: lo que se puede guardar y lo que deja elegir el deslizador (hasta la versión 1 eran lo mismo, 3-11).
export const SUENO_MIN = 0;
export const SUENO_MAX = 24;
export const DESLIZADOR_SUENO_MIN = 0;
export const DESLIZADOR_SUENO_MAX = 14; // quiere decir «14 o más»: así lo escribe la pantalla
// A lo que recortaba la versión 1, y lo que sigue haciendo `ponerSueno` con lo que quede en una cola.
const RECORTE_MIN = 3;
const RECORTE_MAX = 11;
// Las cinco caras de la calidad, de «fatal» a «genial», con lo que guarda cada una.
export const CALIDADES = [2, 4, 6, 8, 10];
export const PASOS_MAX = 100000;

const esFecha = (f) => typeof f === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f);
const numero = (x) => (typeof x === "number" && Number.isFinite(x) ? x : typeof x === "string" && x.trim() !== "" && Number.isFinite(Number(x)) ? Number(x) : null);

// Horas al cuarto más cercano, o null si no pueden ser de una noche (0-24). No se llevan al borde: de unas horas imposibles
// no se sabe cuántas eran, y un 0 inventado sería una noche en blanco.
export function redondearCuarto(horas) {
  const h = numero(horas);
  if (h === null || h < SUENO_MIN || h > SUENO_MAX) return null;
  return Math.round(h * 4) / 4;
}

// Cara (0-4) ↔ calidad guardada (2-10). Una calidad de otra escala (una que no sea par, de un futuro
// apuntado más fino) cae en la cara más cercana.
export function calidadDeCara(cara) {
  return CALIDADES[Math.max(0, Math.min(4, Math.round(Number(cara) || 0)))];
}
export function caraDeCalidad(calidad) {
  const c = numero(calidad);
  if (c === null) return null;
  return Math.max(0, Math.min(4, Math.round((c - 2) / 2)));
}

function limpiarSueno(s) {
  if (!s || typeof s !== "object") return null;
  const horas = redondearCuarto(s.horas);
  if (horas === null) return null;
  const c = numero(s.calidad);
  return { horas, calidad: c === null ? null : Math.max(1, Math.min(10, Math.round(c))) };
}
function limpiarPasos(p) {
  const n = numero(p);
  if (n === null || n < 0) return null;
  return Math.min(PASOS_MAX, Math.round(n));
}

export function diarioVacio() {
  return { version: VERSION_DIARIO, dias: {} };
}

// ¿Puede ser esta noche un recorte de la versión 1? Solo un 3 o un 11 sin la marca (cabecera).
const enElBorde = (horas) => horas === RECORTE_MIN || horas === RECORTE_MAX;
export function puedeSerRecorte(sueno) {
  return !!sueno && enElBorde(sueno.horas) && sueno.sinRecorte !== true;
}

// Completa lo que falte sin perder nada: fuera fechas mal escritas, valores imposibles y días vacíos.
// Devuelve { diario, changed } como migrarDespensa: `changed` dice si hay que volver a guardar.
// Lo desconocido (de un día, de su sueño o del documento) se conserva tal cual (cabecera); un día que solo tenga
// campos desconocidos también se queda.
export function migrarDiario(guardado) {
  // Una lista no es un diario (y `...guardado` le copiaría las posiciones como campos): se empieza vacío, como antes.
  if (!guardado || typeof guardado !== "object" || Array.isArray(guardado)) return { diario: diarioVacio(), changed: !!guardado };
  exigirVersionConocida(guardado, VERSION_DIARIO, CLAVE_DIARIO);
  const dias = {};
  Object.entries(guardado.dias && typeof guardado.dias === "object" ? guardado.dias : {}).forEach(([fecha, d]) => {
    if (!esFecha(fecha) || !d || typeof d !== "object") return;
    const limpio = {};
    const s = limpiarSueno(d.sueno);
    const p = limpiarPasos(d.pasos);
    if (s) limpio.sueno = { ...s, ...desconocidos(d.sueno, ["horas", "calidad"]) };
    if (p !== null) limpio.pasos = p;
    Object.assign(limpio, desconocidos(d, ["sueno", "pasos"]));
    if (Object.keys(limpio).length) dias[fecha] = limpio;
  });
  // `...guardado` primero: lo desconocido se queda, y en el mismo orden (version y dias se sustituyen en su sitio).
  const diario = { ...guardado, version: VERSION_DIARIO, dias };
  return { diario, changed: guardado.version !== VERSION_DIARIO || JSON.stringify(dias) !== JSON.stringify(guardado.dias || {}) };
}

function conDia(diario, fecha, cambiar) {
  const dias = { ...(diario.dias || {}) };
  const nuevo = cambiar({ ...(dias[fecha] || {}) });
  if (Object.keys(nuevo).length) dias[fecha] = nuevo;
  else delete dias[fecha];
  return { ...diario, dias };
}

// La noche como la guarda la app, o null si las horas no valen. `dudosa`: las horas son las de antes y nadie las ha confirmado,
// así que un 3 o un 11 se queda sin la marca.
function nocheDe(horas, calidad, dudosa) {
  const s = limpiarSueno({ horas, calidad });
  return s && enElBorde(s.horas) && dudosa !== true ? { ...s, sinRecorte: true } : s;
}
const conSueno = (diario, fecha, s) => conDia(diario, fecha, (d) => {
  if (s) d.sueno = s;
  else delete d.sueno;
  return d;
});

// Apunta (o corrige) la noche que termina en `fecha`, con sus horas de verdad (o las de antes, si es `dudosa`: nocheDe).
export function apuntarNoche(diario, fecha, horas, calidad, dudosa) {
  return conSueno(diario, fecha, nocheDe(horas, calidad, dudosa));
}
// Lo mismo como lo hacía la versión 1, recortado a 3-11 y sin marca. Solo para `ponerSueno`: puede quedar en la cola de un
// aparato, o mandarla una pestaña sin actualizar, y una operación no cambia nunca de significado.
export function apuntarSueno(diario, fecha, horas, calidad) {
  const h = numero(horas);
  return conSueno(diario, fecha, h === null ? null : limpiarSueno({ horas: Math.min(RECORTE_MAX, Math.max(RECORTE_MIN, h)), calidad }));
}
export function quitarSueno(diario, fecha) {
  return conDia(diario, fecha, (d) => { delete d.sueno; return d; });
}

// Pasos de un día; `null` o texto vacío lo borra (vacío = sin dato).
export function apuntarPasos(diario, fecha, pasos) {
  const p = limpiarPasos(pasos);
  return conDia(diario, fecha, (d) => {
    if (p === null) delete d.pasos;
    else d.pasos = p;
    return d;
  });
}

// Lo de la última noche apuntada antes de `fecha` (o el mismo día): es lo que sale ya puesto para apuntar
// «anoche» de un toque. null si nunca se ha apuntado nada.
export function ultimoSueno(diario, fecha) {
  const fechas = Object.keys((diario && diario.dias) || {}).filter((f) => f <= fecha && diario.dias[f].sueno).sort();
  if (!fechas.length) return null;
  const f = fechas[fechas.length - 1];
  return { fecha: f, ...diario.dias[f].sueno };
}

// Los `n` días que acaban en `hasta` (el más antiguo primero), con lo apuntado de cada uno:
// [{ fecha, sueno: { horas, calidad } | null, pasos: número | null }]. Lo usan las barras de «Últimas 7
// noches», «Últimos 30 días» y la semana de pasos.
export function ultimosDias(diario, hasta, n) {
  const d = new Date(hasta + "T12:00:00");
  const dos = (x) => String(x).padStart(2, "0");
  const lista = [];
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d);
    x.setDate(d.getDate() - i);
    const fecha = `${x.getFullYear()}-${dos(x.getMonth() + 1)}-${dos(x.getDate())}`;
    const dia = ((diario && diario.dias) || {})[fecha] || {};
    lista.push({ fecha, sueno: dia.sueno || null, pasos: dia.pasos ?? null });
  }
  return lista;
}

// El alto de la barra de un día (`alto` es el de una barra llena, con `lleno` o más), o null sin dato. Un 0 es un dato: se
// ve, aunque sea una raya.
export function altoDeBarra(valor, lleno, alto) {
  if (typeof valor !== "number") return null;
  return Math.max(3, (Math.min(valor, lleno) / lleno) * alto);
}

// Media de una lista ignorando los huecos (null si no hay ningún dato).
export function mediaSinHuecos(valores) {
  const xs = (valores || []).filter((v) => typeof v === "number" && Number.isFinite(v));
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

// ---------- Lo que se enseña de los últimos 30 días ----------
// Lo que sueles andar: la media de los días de antes con pasos apuntados, redondeada a centenas, o null si son pocos. Es la bandera de Pasos, y sale de la
// propia persona: la app no pone ninguna meta. El día de hoy no cuenta, porque casi siempre está a medias y la bajaría. Con menos de cinco días, un domingo
// de paseo haría que «lo de siempre» fuera el doble de lo que es.
const DIAS_PARA_SABERLO = 5;
export function loQueSuelesAndar(dias, hoy) {
  const antes = (dias || []).filter((d) => d.fecha < hoy && typeof d.pasos === "number").map((d) => d.pasos);
  return antes.length < DIAS_PARA_SABERLO ? null : Math.round(mediaSinHuecos(antes) / 100) * 100;
}

// Unos pasos al lado de lo de siempre: 0, menos; 1, parecido (un 20 % arriba o abajo); 2, más. Sin saber lo de siempre, no es ni más ni menos.
export function comoSiempre(pasos, sueles) {
  if (!sueles) return 1;
  if (pasos > sueles * 1.2) return 2;
  return pasos >= sueles * 0.8 ? 1 : 0;
}

// Cuánto se durmió una noche: 0, menos de 6 h; 1, de 6 a 7; 2, 7 o más, que es lo mínimo recomendado para un adulto (ui/cuerpo/sueno.jsx).
export const tramoDeSueno = (horas) => Number(horas >= 6) + Number(horas >= 7);

// ---------- Favoritos ----------
export function favoritosVacios() {
  return { version: VERSION_FAVORITOS, lista: [] };
}

// Lo desconocido de cada favorito bien formado, y del documento, se conserva (cabecera).
const CAMPOS_FAVORITO = ["id", "tipo", "spec"];
export function migrarFavoritos(guardado) {
  if (!guardado || typeof guardado !== "object" || Array.isArray(guardado)) return { favoritos: favoritosVacios(), changed: !!guardado };
  exigirVersionConocida(guardado, VERSION_FAVORITOS, CLAVE_FAVORITOS);
  const vistos = new Set();
  const lista = (Array.isArray(guardado.lista) ? guardado.lista : []).filter((f) => {
    if (!f || typeof f.id !== "string" || !f.id || vistos.has(f.id)) return false;
    if (f.tipo !== "pre" && f.tipo !== "cons") return false;
    if (f.tipo === "cons" && (!f.spec || typeof f.spec !== "object" || typeof f.spec.pregunta !== "string")) return false;
    vistos.add(f.id);
    return true;
  }).map((f) => (f.tipo === "pre"
    ? { id: f.id, tipo: "pre", ...desconocidos(f, CAMPOS_FAVORITO) }
    : { id: f.id, tipo: "cons", spec: f.spec, ...desconocidos(f, CAMPOS_FAVORITO) }));
  const favoritos = { ...guardado, version: VERSION_FAVORITOS, lista };
  return { favoritos, changed: guardado.version !== VERSION_FAVORITOS || lista.length !== (guardado.lista || []).length };
}

export function tieneFavorito(favoritos, id) {
  return !!(favoritos && favoritos.lista || []).some((f) => f.id === id);
}

// Un favorito tal como se guarda, a partir de lo que pasa la pantalla (`{ id, tipo, spec? }`), o null si no es uno
// que esta copia sepa guardar (las mismas condiciones que migrarFavoritos).
export function favoritoLimpio(item) {
  if (!item || typeof item.id !== "string" || !item.id) return null;
  if (item.tipo === "pre") return { id: item.id, tipo: "pre" };
  if (item.tipo === "cons" && item.spec && typeof item.spec === "object" && typeof item.spec.pregunta === "string") {
    return { id: item.id, tipo: "cons", spec: item.spec };
  }
  return null;
}

// Pone la estrella (lo nuevo va arriba del todo: es lo que se acaba de marcar). Si ya estaba, se queda donde estaba y
// como estaba (con lo que una versión más nueva le haya añadido). Antes había un solo «alternar» (poner si no está,
// quitar si está); con el motor de sincronización son dos cosas distintas, porque «alternar» repetido deshace lo hecho
// (una respuesta perdida que el servidor repite quitaría la estrella recién puesta).
export function ponerEnFavoritos(favoritos, item) {
  const nuevo = favoritoLimpio(item);
  const lista = (favoritos && favoritos.lista) || [];
  if (!nuevo || lista.some((f) => f.id === nuevo.id)) return favoritos;
  return { ...favoritos, version: VERSION_FAVORITOS, lista: [nuevo, ...lista] };
}
// Quita la estrella (si no estaba, no cambia nada).
export function quitarDeFavoritos(favoritos, id) {
  const lista = (favoritos && favoritos.lista) || [];
  if (!lista.some((f) => f.id === id)) return favoritos;
  return { ...favoritos, lista: lista.filter((f) => f.id !== id) };
}

// Identificador estable de una pregunta del constructor (el mismo montaje = la misma estrella).
export function idDeConstructor(spec) {
  const h = spec.huecos || {};
  const huecos = Object.keys(h).sort().map((k) => `${k}=${h[k]}`).join("&");
  return `cons:${spec.pregunta}:${huecos}:${spec.periodo || ""}:${spec.vista || ""}`;
}

// ---------- Operaciones del motor de sincronización (R4, subtarea S1b) ----------
// Cada cosa que se puede hacer con el sueño, los pasos y las estrellas es una **operación con nombre**
// (documentacion/sincronizacion.md, «Cómo pasar una clave al motor»; diseño, §5.1): una función pura que recibe lo
// último que hay (en el servidor, dentro de la transacción, o en pantalla) y devuelve lo que cambia. El hook
// (ui/estado/cuerpo.js) ya no guarda el documento entero: llama a `motor.hacer("ponerNoche", { … })`.
//
// Por qué así (las reglas de §5.1, aplicadas a esta área):
// - **Deterministas**: la fecha (el día de hoy o la noche que se corrige) la decide la pantalla al hacerlo y viaja en
//   los datos de la operación; aquí no se mira el reloj.
// - **«Pon» y «quita», nunca «alterna»**: la estrella era un «alternar» (poner si no está, quitarla si está). Si la
//   respuesta del servidor se pierde y Firestore repite la transacción, un «alternar» repetido quitaría la estrella que
//   se acababa de poner. `ponerFavorito` y `quitarFavorito` repetidos dan lo mismo que una vez.
// - **Un sello por dato** (`_sellos`, logica/sincro-sellos.js): `dias.<fecha>.sueno`, `dias.<fecha>.pasos` y
//   `lista.<id>` de cada favorito. Si dos aparatos cambian **el mismo** dato (el sueño de anoche, desde el móvil y desde
//   el portátil sin conexión), gana el cambio **hecho** más tarde, aunque llegue antes el otro (D-R4-7). Datos
//   distintos (el sueño en uno y los pasos en el otro, dos noches distintas, dos estrellas) nunca se pisan.
// - **Quitar también deja su sello**, aunque lo quitado ya no esté (lo quitó antes otro aparato). Así «quitar» es una
//   decisión con hora como cualquier otra: si el portátil, sin conexión, apuntó el sueño a las 7:00 y el móvil lo borró
//   a las 8:00, al volver la conexión no reaparece. Y es lo que deja saber, mirando una foto del servidor, que la
//   operación ya está ahí (§5.7: toda operación deja marca). Repetirla no cambia nada: el sello es el mismo.
// - **Ninguna se descarta** (D-R4-2): el diario y la lista de favoritos son objetos únicos de la cuenta (§5.1, regla 3),
//   así que no hay nada que «ya no exista»; si el documento aún no existe, la operación lo crea.
// - Unos datos que no tienen sentido (una fecha mal escrita, unas horas que no son número) son un fallo del código, no
//   del usuario: la operación lanza, `motor.hacer` devuelve «error» y no se guarda nada.

export const RUTA_SUENO = (fecha) => `dias.${fecha}.sueno`;
export const RUTA_PASOS = (fecha) => `dias.${fecha}.pasos`;
export const RUTA_FAVORITO = (id) => `lista.${id}`;

function exigir(condicion, texto) {
  if (!condicion) throw new Error(texto);
}

// Cambia un dato de un documento con su sello, si la operación es más nueva que el último cambio de ese dato. Si no lo
// es, la operación ya está hecha o la ha superado otra más nueva («hecha»: no se cambia nada, ni siquiera el resto).
// `vacio()` es el documento si aún no existe; `cambiar(doc)` devuelve el documento con el dato cambiado (sin tocar lo
// que recibe: las funciones de este archivo siempre copian).
function conDatoSellado(estados, clave, ruta, ctx, vacio, cambiar) {
  const actual = estados[clave];
  if (!gana(ctx, actual, ruta)) return { resultado: HECHA };
  return { resultado: APLICADA, estados: { [clave]: conSello(cambiar(actual || vacio()), ruta, ctx) } };
}

const datoDiario = (ruta) => [`${CLAVE_DIARIO}|${ruta}`];
const datoFavorito = (id) => [`${CLAVE_FAVORITOS}|${RUTA_FAVORITO(id)}`];

// Las operaciones, por nombre. Lo que lleva cada una en `args`, en el comentario de su línea. `datos(args)` dice qué dato
// toca: una operación nueva que cubre el mismo dato que otra aún sin enviar la sustituye en la cola (tocar +1000 diez
// veces seguidas sin conexión deja una sola en la cola, la última).
export const OPERACIONES_CUERPO = {
  // { fecha, horas, calidad, dudosa? }: apunta o corrige la noche que termina en `fecha` (se rehace entera, como apuntarNoche).
  ponerNoche: {
    claves: () => [CLAVE_DIARIO],
    datos: (a) => datoDiario(RUTA_SUENO(a.fecha)),
    aplicar(estados, a, ctx) {
      exigir(a && esFecha(a.fecha), "ponerNoche: fecha no válida");
      exigir(nocheDe(a.horas, a.calidad), "ponerNoche: horas no válidas");
      return conDatoSellado(estados, CLAVE_DIARIO, RUTA_SUENO(a.fecha), ctx, diarioVacio, (d) => apuntarNoche(d, a.fecha, a.horas, a.calidad, a.dudosa));
    },
  },
  // { fecha, horas, calidad }: la de la versión 1, con las horas recortadas a 3-11 (apuntarSueno). Ninguna pantalla la manda
  // ya. Toca el mismo dato que ponerNoche: entre las dos, gana la hecha más tarde.
  ponerSueno: {
    claves: () => [CLAVE_DIARIO],
    datos: (a) => datoDiario(RUTA_SUENO(a.fecha)),
    aplicar(estados, a, ctx) {
      exigir(a && esFecha(a.fecha), "ponerSueno: fecha no válida");
      exigir(numero(a.horas) !== null, "ponerSueno: horas no válidas");
      return conDatoSellado(estados, CLAVE_DIARIO, RUTA_SUENO(a.fecha), ctx, diarioVacio, (d) => apuntarSueno(d, a.fecha, a.horas, a.calidad));
    },
  },
  // { fecha }: borra la noche que termina en `fecha`.
  quitarSueno: {
    claves: () => [CLAVE_DIARIO],
    datos: (a) => datoDiario(RUTA_SUENO(a.fecha)),
    aplicar(estados, a, ctx) {
      exigir(a && esFecha(a.fecha), "quitarSueno: fecha no válida");
      return conDatoSellado(estados, CLAVE_DIARIO, RUTA_SUENO(a.fecha), ctx, diarioVacio, (d) => quitarSueno(d, a.fecha));
    },
  },
  // { fecha, pasos }: los pasos de ese día (un número de 0 a 100 000; 0 es «no anduve», no «sin dato»).
  ponerPasos: {
    claves: () => [CLAVE_DIARIO],
    datos: (a) => datoDiario(RUTA_PASOS(a.fecha)),
    aplicar(estados, a, ctx) {
      exigir(a && esFecha(a.fecha), "ponerPasos: fecha no válida");
      exigir(limpiarPasos(a.pasos) !== null, "ponerPasos: pasos no válidos");
      return conDatoSellado(estados, CLAVE_DIARIO, RUTA_PASOS(a.fecha), ctx, diarioVacio, (d) => apuntarPasos(d, a.fecha, a.pasos));
    },
  },
  // { fecha }: deja ese día sin pasos (sin dato).
  quitarPasos: {
    claves: () => [CLAVE_DIARIO],
    datos: (a) => datoDiario(RUTA_PASOS(a.fecha)),
    aplicar(estados, a, ctx) {
      exigir(a && esFecha(a.fecha), "quitarPasos: fecha no válida");
      return conDatoSellado(estados, CLAVE_DIARIO, RUTA_PASOS(a.fecha), ctx, diarioVacio, (d) => apuntarPasos(d, a.fecha, null));
    },
  },
  // { favorito: { id, tipo, spec? } }: pone la estrella.
  ponerFavorito: {
    claves: () => [CLAVE_FAVORITOS],
    datos: (a) => datoFavorito(a.favorito && a.favorito.id),
    aplicar(estados, a, ctx) {
      const fav = favoritoLimpio(a && a.favorito);
      exigir(fav, "ponerFavorito: favorito no válido");
      return conDatoSellado(estados, CLAVE_FAVORITOS, RUTA_FAVORITO(fav.id), ctx, favoritosVacios, (f) => ponerEnFavoritos(f, fav));
    },
  },
  // { id }: quita la estrella.
  quitarFavorito: {
    claves: () => [CLAVE_FAVORITOS],
    datos: (a) => datoFavorito(a.id),
    aplicar(estados, a, ctx) {
      exigir(a && typeof a.id === "string" && a.id, "quitarFavorito: id no válido");
      return conDatoSellado(estados, CLAVE_FAVORITOS, RUTA_FAVORITO(a.id), ctx, favoritosVacios, (f) => quitarDeFavoritos(f, a.id));
    },
  },
};

// La operación que manda la pantalla Sueño, o null si la noche ya está así: lo que no cambia nada no se manda, porque ganaría
// con una hora más nueva a un cambio de otro aparato que este aún no ha visto. Volver a apuntar 3 h sobre un 3 que podía ser
// un recorte sí cambia algo: queda dicho que son de verdad. Con unas horas imposibles tampoco hay operación (lo dice el hook).
//
// Cambiar solo la cara de una noche así no dice nada de sus horas: si no se ha movido el deslizador (`horasTocadas`), la
// operación va como `dudosa` y la noche sigue pudiendo ser un recorte. Darla por buena sería perder la duda para siempre.
export function opNoche(diario, fecha, horas, calidad, horasTocadas = true) {
  const nueva = nocheDe(horas, calidad);
  const ya = ((diario && diario.dias && diario.dias[fecha]) || {}).sueno;
  if (!nueva || (ya && ya.horas === nueva.horas && ya.calidad === nueva.calidad && !puedeSerRecorte(ya))) return null;
  const soloCara = !horasTocadas && puedeSerRecorte(ya) && ya.horas === nueva.horas && ya.calidad !== nueva.calidad;
  return { op: "ponerNoche", args: { fecha, horas: nueva.horas, calidad: nueva.calidad, ...(soloCara ? { dudosa: true } : {}) } };
}

// Las dos claves, para el registro del motor: su migración de siempre, que ya es determinista (no inventa ids) y
// conserva lo que no conoce (también `_sellos`). Con una versión mayor lanza el error de logica/versiones.js, y el
// motor bloquea la app (R12).
export const CLAVES_CUERPO = {
  [CLAVE_DIARIO]: { migrar: (guardado) => migrarDiario(guardado).diario },
  [CLAVE_FAVORITOS]: { migrar: (guardado) => migrarFavoritos(guardado).favoritos },
};
