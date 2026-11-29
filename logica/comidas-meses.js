// ---------- Las comidas hechas, a un documento por mes (R4, subtarea S5) ----------
// Módulo de lógica pura (sin JSX, sin React, sin Firebase). Diseño: local/auditoria-2026-11/17-r4-s5-comidas-por-meses.md
// (versión 3, aprobado por Pablo el 29-nov-2026; no está en el repositorio). El motor y cómo se pasa una clave a él:
// documentacion/sincronizacion.md.
//
// El problema. Hasta S5 las comidas hechas viven dentro de `rueda-de-platos:data-v1` (`comidasCompletadas.<fecha>.<tipo>`,
// con su sello `comidas.<fecha>.<tipo>` en `_sellos`). Es lo que más pesa del documento: con un año marcando las cuatro
// comidas, ~157-177 KB de comidas y ~86 KB de sus sellos, de un data-v1 de ~273-293 KB (medido en S2b). Con el motor de
// sincronización, cada envío de data-v1 mueve el documento entero tres veces (se baja en la transacción, se sube y se
// vuelve a bajar en la escucha de cada aparato): marcar una comida o tachar una fila de la lista del Menú simple cuesta
// ~0,8-0,9 MB con un año de uso, y el tope de Firestore (1 MiB) llegaría hacia los 4,9 años.
//
// La solución (§0 y §2 del diseño):
// - las comidas van a un documento por mes, `rueda-de-platos:comidas-AAAA-MM-v1` (como los meses del entreno), con **la
//   misma forma de dentro** (`comidasCompletadas.<fecha>.<tipo>`) y **la misma ruta de los sellos**: así mudarlas es copiar
//   entradas y sellos tal cual, y juntar dos sitios es juntar dos mapas iguales;
// - data-v1 pasa a la **versión 2** cuando sus comidas se han mudado (lo hace una sola operación, `pasarComidasAMeses`,
//   abajo), con dos campos para saber qué meses leer sin listar la colección (`comidasDesde` y `comidasHasta`). Las copias de
//   la app sin S5 ven la versión 2 y se bloquean con «Actualiza FoodDraft» (R12): es lo que se quiere;
// - **mientras data-v1 esté en la versión 1, las comidas se siguen guardando en él, exactamente como hasta ahora**; desde la
//   2, en su mes. Lo decide cada operación al aplicarse, con el data-v1 que lee (ronda 1 de la revisión del diseño, M2). Así,
//   antes de la mudanza, todo funciona como en S4b, ya probado: las copias con y sin S5 escriben en el mismo sitio y comparan
//   con los mismos sellos, y nunca puede quedar descontada en la despensa una comida que acabó desmarcada;
// - lo que se ve **junta los dos sitios** por sello (`fusionarComidas`): durante un tiempo puede haber comidas en data-v1 (el
//   «legado») y en los meses, y gana siempre el cambio **hecho** más tarde, comparado igual en las operaciones, en lo que se ve
//   y en la mudanza (con el sello efectivo de `gana`: uno que va más de 24 h por delante cuenta como hora 0).
//
// **Conectado desde S5b**: el área `comidas` del registro del motor (logica/sincro-registro.js) lleva el patrón de los meses y
// estas `ponerComida`/`quitarComida`; las de la despensa que marcan una comida usan `marcarEnSuSitio`/`quitarEnSuSitio`
// (logica/despensa-operaciones.js); `useDatos` (ui/estado/datos.js) junta los dos sitios, sostiene los meses y hace la mudanza; la
// descarga lee data-v1 con sus meses (ui/ajustes/exportar.js). `VERSIONES.datos` está en la 2.

import { CLAVE_DATOS, OPERACIONES_COMIDAS, rutaComida, datosNuevos } from "datos-operaciones";
import { VERSIONES, exigirVersionConocida, versionGuardada } from "versiones";
import { gana, conSello, selloDe, selloEfectivo, compararSellos, normalizarSello, selloDeOperacion, SELLO_CERO, iguales } from "sincro-sellos";
import { APLICADA, HECHA, REPETIR } from "sincro-operaciones";
import { patronesAlDia } from "grupos";

const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const esTexto = (x) => typeof x === "string" && x.length > 0;
const tiene = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function exigir(condicion, texto) {
  if (!condicion) throw new Error(texto);
}
const hecha = () => ({ resultado: HECHA });
const aplicada = (estados) => ({ resultado: APLICADA, estados });
// ¿Es «hora 0»? Por valor: `normalizarSello` devuelve una pareja nueva para un `[0, ""]` guardado, no `SELLO_CERO`.
const esCero = (s) => compararSellos(s, SELLO_CERO) === 0;
const claveDeSello = (s) => `${s[0]}|${s[1]}`;

// ---------- La clave, la fecha y el mes ----------

// El rango de años de los meses de comidas: el mismo que los meses del entreno (1970-2099) y que el patrón de las reglas de
// Firestore (firestore.rules), que lo comprueba una prueba de las reglas leyendo estas dos constantes. **Si cambia uno,
// cambia el otro.** Con cualquier año de cuatro cifras cabrían 120 000 meses por cuenta (revisión de las reglas de
// noviembre de 2026).
export const ANIO_MIN_COMIDAS = 1970;
export const ANIO_MAX_COMIDAS = 2099;

const PREFIJO = "rueda-de-platos:comidas-";
// Anclado y con el prefijo, como el de los meses del entreno: con `test` sin anclar, una clave que solo lo contuviera sería
// del motor. Su prefijo propio (`comidas-`) no se solapa con el del entreno (`entreno-`): `juntarAreas` comprueba que
// ninguna clave fija encaje en un patrón, pero no que dos patrones no se solapen.
export const PATRON_MES_COMIDAS = /^rueda-de-platos:comidas-(19[7-9][0-9]|20[0-9][0-9])-(0[1-9]|1[0-2])-v1$/;
export const claveMesComidas = (mes) => `${PREFIJO}${mes}-v1`;
export const mesDeClaveComidas = (clave) => clave.slice(PREFIJO.length, PREFIJO.length + 7);

// Lo más antiguo que puede tener un mes de comidas escrito por S5 (§3.2 del diseño). Las operaciones de comidas existen desde
// S2b (22-nov-2026) y solo escriben en un mes desde la mudanza; lo más antiguo que puede traer una cola de antes es noviembre.
// Por eso los meses se leen **siempre** desde `min(comidasDesde, este mes)`: una copia de antes del motor que reescriba
// data-v1 a ciegas borra `comidasDesde` (lo escribe tal como lo leyó al abrirse) y, sin este suelo, los meses que ya tenía
// esa cuenta no se volverían a leer. **Tiene que ser el mínimo, no «el suelo solo si falta `comidasDesde`»** (ronda 2 de
// la revisión): una cuenta que mudó noviembre y diciembre, reescrita a ciegas con un legado vacío, pierde los dos campos; la
// primera comida de diciembre con S5 pone `comidasDesde = "2026-12"`, y noviembre solo se lee con el mínimo.
export const PRIMER_MES_CON_MESES = "2026-11";

// ¿Es un mes «AAAA-MM» que puede tener documento? (El rango de arriba.)
export function esMesComidas(mes) {
  const m = typeof mes === "string" ? /^(\d{4})-(\d{2})$/.exec(mes) : null;
  if (!m) return false;
  const anio = Number(m[1]);
  const n = Number(m[2]);
  return anio >= ANIO_MIN_COMIDAS && anio <= ANIO_MAX_COMIDAS && n >= 1 && n <= 12;
}

// El mes de una fecha de comida («AAAA-MM-DD»), o null si la fecha no es un día que existe con un año del rango. **Es la única
// regla de «esta fecha tiene mes»** (§3.1 del diseño, S7 de la ronda 1): la usan las operaciones (con null, lanzan), la
// mudanza (con null, la deja en data-v1), saber si queda legado que mudar y la exportación. Si dos piezas decidieran distinto,
// un data-v1 en la versión 2 pediría la mudanza en cada foto, o algo no saldría en la descarga. `esFecha` de
// datos-operaciones.js solo mira la forma: «2026-13-45» y «2026-02-30» la pasan, y aquí no.
export function mesDeFechaComida(fecha) {
  const m = typeof fecha === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha) : null;
  if (!m) return null;
  const mes = `${m[1]}-${m[2]}`;
  if (!esMesComidas(mes)) return null;
  const dia = Number(m[3]);
  // El último día del mes, en UTC (sin horas: un cambio de hora no mueve nada).
  const ultimo = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate();
  return dia >= 1 && dia <= ultimo ? mes : null;
}

// El mes anterior a `mes` («AAAA-MM»), o null si no es un mes o se sale del rango. `useDatos` sostiene el actual y el anterior.
export function mesAnterior(mes) {
  if (!esMesComidas(mes)) return null;
  const [a, m] = mes.split("-").map(Number);
  const antes = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
  return esMesComidas(antes) ? antes : null;
}

// Los meses de `desde` a `hasta`, los dos incluidos, en orden (vacío si `desde` va después).
export function mesesEntre(desde, hasta) {
  if (!esMesComidas(desde) || !esMesComidas(hasta) || desde > hasta) return [];
  const fuera = [];
  let [a, m] = desde.split("-").map(Number);
  for (;;) {
    const mes = `${a}-${String(m).padStart(2, "0")}`;
    fuera.push(mes);
    if (mes === hasta) return fuera;
    m += 1;
    if (m > 12) {
      m = 1;
      a += 1;
    }
  }
}

// ---------- El documento del mes ----------

const mesVacio = (mes) => ({ version: VERSIONES.comidasMes, mes, comidasCompletadas: {} });

// La migración del mes (determinista: el motor la aplica a cada foto y dentro de cada transacción). Copia el documento
// entero, así que conserva `_sellos` y lo que no conoce; completa `version`, `mes` y `comidasCompletadas`, y pasa los `true`
// de antes del 25-oct-2026 a `{ hecha: true }` (B1+B3, como `migrateData`), por si una mudanza los trae así. Devuelve el
// mismo documento si no hay nada que arreglar. Con una versión mayor lanza (R12: el motor bloquea la app). Algo que no es un
// documento (una lista, un número) **no es un mes vacío**: lanza y el motor lo da por ilegible, como un data-v1 roto (una
// lectura que no sirve no es una cuenta sin datos; documentacion/datos.md). Solo puede salir de un fallo.
export function migrarMesComidas(guardado, clave) {
  const mes = mesDeClaveComidas(clave);
  exigir(esObjeto(guardado), `${clave}: no es un mes de comidas`);
  exigirVersionConocida(guardado, VERSIONES.comidasMes, clave);
  let fuera = guardado;
  const poner = (campo, valor) => {
    if (fuera === guardado) fuera = { ...guardado };
    fuera[campo] = valor;
  };
  if (guardado.version !== VERSIONES.comidasMes) poner("version", VERSIONES.comidasMes);
  if (!esTexto(guardado.mes)) poner("mes", mes);
  if (!esObjeto(guardado.comidasCompletadas)) poner("comidasCompletadas", {});
  else {
    let cambia = false;
    const cc = {};
    for (const [fecha, delDia] of Object.entries(guardado.comidasCompletadas)) {
      if (esObjeto(delDia) && Object.values(delDia).some((v) => v === true)) {
        cc[fecha] = Object.fromEntries(Object.entries(delDia).map(([t, v]) => [t, v === true ? { hecha: true } : v]));
        cambia = true;
      } else cc[fecha] = delDia;
    }
    if (cambia) poner("comidasCompletadas", cc);
  }
  return fuera;
}

// Para el registro del motor (S5b): las claves con plantilla de esta área.
export const PATRONES_COMIDAS = Object.freeze([{ patron: PATRON_MES_COMIDAS, def: { migrar: migrarMesComidas } }]);

// ---------- data-v1: versión, legado y meses ----------

// La versión de data-v1: sin campo, o con uno que no es un número, la 1 (lo de siempre; logica/versiones.js).
export const versionDatos = (D) => versionGuardada(D) ?? 1;
// ¿Van ya las comidas a su mes? Solo con data-v1 en la versión 2 (o una mayor, que no llega hasta aquí: R12 la bloquea antes).
export const comidasEnMeses = (D) => esObjeto(D) && versionDatos(D) >= 2;

const datosDe = (estados) => (esObjeto(estados[CLAVE_DATOS]) ? estados[CLAVE_DATOS] : datosNuevos());
const mesDe = (estados, mes) => {
  const v = estados[claveMesComidas(mes)];
  return esObjeto(v) ? v : mesVacio(mes);
};
const comidasDe = (doc) => (esObjeto(doc) && esObjeto(doc.comidasCompletadas) ? doc.comidasCompletadas : {});
const RUTA = /^comidas\.([^.]+)\.(.+)$/;
// La fecha y el tipo de una ruta de sello de comida, o null.
function partirRuta(ruta) {
  const m = RUTA.exec(ruta);
  return m ? { fecha: m[1], tipo: m[2] } : null;
}

// Las rutas de comida de un documento (las de sus entradas y las de sus sellos, que pueden ser de un «quitar»), con su fecha
// y su tipo, sin repetir.
function rutasDe(doc) {
  const fuera = new Map();
  for (const [fecha, delDia] of Object.entries(comidasDe(doc))) {
    if (!esObjeto(delDia)) continue;
    for (const tipo of Object.keys(delDia)) fuera.set(rutaComida(fecha, tipo), { fecha, tipo });
  }
  if (esObjeto(doc) && esObjeto(doc._sellos)) {
    for (const ruta of Object.keys(doc._sellos)) {
      const p = partirRuta(ruta);
      if (p) fuera.set(ruta, p);
    }
  }
  return fuera;
}

// Los meses del legado de data-v1 (los de sus comidas, días y sellos de comida con una fecha que tiene mes), en orden.
export function mesesDelLegado(D) {
  const meses = new Set();
  for (const fecha of Object.keys(comidasDe(D))) {
    const mes = mesDeFechaComida(fecha);
    if (mes) meses.add(mes);
  }
  for (const { fecha } of rutasDe(D).values()) {
    const mes = mesDeFechaComida(fecha);
    if (mes) meses.add(mes);
  }
  return [...meses].sort();
}

// ¿Hay que hacer la mudanza (§6.1)? Si data-v1 sigue en la versión 1 o le queda legado con mes. Lo que no tiene mes (una fecha
// mal escrita) se queda en data-v1 para siempre y no la vuelve a pedir.
export function hayLegadoQueMudar(D) {
  return esObjeto(D) && (versionDatos(D) < 2 || mesesDelLegado(D).length > 0);
}

// data-v1 con el mes `mes` dentro de `comidasDesde`/`comidasHasta` (el mínimo y el máximo de los meses en que se ha escrito
// alguna comida o su «quitar»; nunca suben ni bajan al revés). Sin sello: el mínimo y el máximo dan lo mismo en cualquier
// orden y repetidos, como el máximo de `meses` del índice del entreno. Devuelve el mismo documento si ya lo cubren.
function conLimites(D, mes) {
  const desde = esMesComidas(D.comidasDesde) && D.comidasDesde <= mes ? D.comidasDesde : mes;
  const hasta = esMesComidas(D.comidasHasta) && D.comidasHasta >= mes ? D.comidasHasta : mes;
  return desde === D.comidasDesde && hasta === D.comidasHasta ? D : { ...D, comidasDesde: desde, comidasHasta: hasta };
}

// Los meses que hay que leer para tenerlas todas (§3.2): de `min(comidasDesde, PRIMER_MES_CON_MESES)` al mayor de hoy y
// `comidasHasta`. Lo usa la descarga de los datos. `hoy`: «AAAA-MM-DD» (el día local de hoy).
export function mesesParaExportar(D, hoy) {
  const hoyMes = mesDeFechaComida(hoy);
  exigir(hoyMes, "mesesParaExportar: hoy no válido");
  const desdeD = esObjeto(D) && esMesComidas(D.comidasDesde) ? D.comidasDesde : hoyMes;
  const hastaD = esObjeto(D) && esMesComidas(D.comidasHasta) ? D.comidasHasta : hoyMes;
  const desde = [desdeD, PRIMER_MES_CON_MESES, hoyMes].sort()[0];
  const hasta = [hastaD, hoyMes].sort()[1];
  return mesesEntre(desde, hasta);
}

// Los meses de una ventana que empieza el día `primerDia` y acaba hoy (los informes de Cuerpo, §7.2): del mes de ese día al
// de hoy, sin pasar hacia atrás del primero que puede tener comidas (`min(comidasDesde, PRIMER_MES_CON_MESES)`: antes no hay
// nada que leer) y sin meses futuros (la serie acaba hoy; `comidasHasta` solo le sirve a la descarga).
export function mesesParaVentana(D, primerDia, hoy) {
  const hoyMes = mesDeFechaComida(hoy);
  const primero = mesDeFechaComida(primerDia);
  exigir(hoyMes && primero, "mesesParaVentana: días no válidos");
  const desdeD = esObjeto(D) && esMesComidas(D.comidasDesde) ? D.comidasDesde : hoyMes;
  const suelo = [desdeD, PRIMER_MES_CON_MESES].sort()[0];
  return mesesEntre(primero > suelo ? primero : suelo, hoyMes);
}

// Los meses que necesita el Menú completo para enseñar lo marcado de cada hueco (§7.2): un hueco solo se puede marcar después de
// generarse su menú, así que del mes en que se generó el menú que se ve (`mesGenerado`, ya en hora local: `generatedAt` es UTC
// y las fechas de las comidas, locales; lo pasa la pantalla) al de hoy. Sin `mesGenerado` (un menú muy viejo, sin fecha), solo
// el de hoy (el anterior también lo sostiene useDatos). Como mucho los 12 últimos: un menú de hace más de un año no se sigue.
export function mesesDelMenu(mesGenerado, hoy) {
  const hoyMes = mesDeFechaComida(hoy);
  if (!hoyMes) return [];
  let tope = hoyMes;
  for (let i = 0; i < 11 && mesAnterior(tope); i++) tope = mesAnterior(tope);
  const desde = esMesComidas(mesGenerado) && mesGenerado <= hoyMes ? (mesGenerado > tope ? mesGenerado : tope) : hoyMes;
  return mesesEntre(desde, hoyMes);
}

// ¿Hay comidas antes de una ventana que empieza el día `primerDia`? (`comidasAntes` de los informes, §7.2: entonces cuentan
// como primera comida el principio de la ventana, y no la primera que vean.) Solo lo sabe `comidasDesde`: lo que hay antes no
// se lee.
export function comidasAntesDe(D, primerDia) {
  const primero = mesDeFechaComida(primerDia);
  return !!primero && esObjeto(D) && esMesComidas(D.comidasDesde) && D.comidasDesde < primero;
}

// ---------- Las operaciones ----------
// Las de siempre (`ponerComida`, `quitarComida`), con el mismo nombre y el mismo significado («marca o desmarca esta comida
// ese día»): una operación nunca cambia de significado, pero sí de sitio. El diseño 13 ya lo preveía: las claves que guarda
// la cola son solo una pista, y quien envía las vuelve a calcular con su código. Las de la despensa
// (`ponerComidaConDespensa`, `quitarComidaConDespensa`, logica/despensa-operaciones.js) usan desde S5b las de aquí
// (`marcarEnSuSitio`, `quitarEnSuSitio`).

// Las claves de una operación de comidas: data-v1 **siempre** (para su versión, para el sello del legado y para
// `comidasDesde`/`comidasHasta`; aunque, desde la mudanza, casi nunca se escriba) y el mes de su fecha. Sin data-v1, una copia
// sin S5 que desmarca después en el legado dejaría la comida desmarcada en lo que se ve y la despensa descontada (§4.4).
export function clavesDeComida(a) {
  const mes = mesDeFechaComida(a && a.fecha);
  exigir(mes, "comida: fecha no válida");
  return [CLAVE_DATOS, claveMesComidas(mes)];
}
// Lo que pone, para compactar: la ruta en el mes (antes, en data-v1). Las de la cola de antes se calculan con este mismo
// código, así que compactan igual.
const datosDeComida = (a) => {
  const mes = a && esTexto(a.tipo) ? mesDeFechaComida(a.fecha) : null;
  return mes ? [`${claveMesComidas(mes)}|${rutaComida(a.fecha, a.tipo)}`] : null;
};

// Marca (`registro`, un objeto) o desmarca (`registro` null) una comida donde toque según la versión del data-v1 que recibe:
// en la 1, en el legado, con la lógica de siempre (OPERACIONES_COMIDAS de datos-operaciones.js); en la 2, en su mes.
// - Tiene que ganar al sello de la ruta **en el mes y en data-v1**, escriba donde escriba: tras una reescritura a ciegas de
//   una copia de antes del motor puede haber cambios en los dos sitios (§6.3). Si no gana, «hecha» y no toca nada (así una
//   repetida sigue saliendo «hecha», que es lo que necesita `repetidaReciente` de la despensa).
// - Escribiendo en el mes, y solo entonces, pone el mes dentro de `comidasDesde`/`comidasHasta`.
// - No toca el otro sitio: una entrada vieja del legado se queda hasta la mudanza; lo que se ve ya enseña la del mes.
// - En lo que se ve, el data-v1 puede ir por detrás (otro aparato ya ha mudado y su foto aún no ha llegado): lo pendiente se
//   pone en el legado de la vista y la transacción lo escribe en el mes; lo arreglan las fotos, que ya traen la versión 2.
function enSuSitio(estados, a, ctx, nombre, quitar) {
  exigir(a && esTexto(a.tipo), `${nombre}: comida no válida`);
  const mes = mesDeFechaComida(a.fecha);
  exigir(mes, `${nombre}: fecha no válida`);
  if (!quitar) exigir(esObjeto(a.registro), `${nombre}: registro no válido`);
  const D = datosDe(estados);
  const kM = claveMesComidas(mes);
  const ruta = rutaComida(a.fecha, a.tipo);
  if (!gana(ctx, D, ruta) || !gana(ctx, estados[kM], ruta)) return hecha();
  if (!comidasEnMeses(D)) return OPERACIONES_COMIDAS[quitar ? "quitarComida" : "ponerComida"].aplicar(estados, a, ctx);
  const M = mesDe(estados, mes);
  const cc = comidasDe(M);
  const dia = { ...(esObjeto(cc[a.fecha]) ? cc[a.fecha] : {}) };
  if (quitar) delete dia[a.tipo];
  else dia[a.tipo] = { ...a.registro };
  const fuera = { [kM]: { ...conSello(M, ruta, ctx), comidasCompletadas: { ...cc, [a.fecha]: dia } } };
  const D2 = conLimites(D, mes);
  if (D2 !== D) fuera[CLAVE_DATOS] = patronesAlDia(D2);
  return aplicada(fuera);
}
export const marcarEnSuSitio = (estados, a, ctx) => enSuSitio(estados, a, ctx, "ponerComida", false);
export const quitarEnSuSitio = (estados, a, ctx) => enSuSitio(estados, a, ctx, "quitarComida", true);

// ¿La marca de esa comida es de esta misma operación? (Repetida: una respuesta perdida, o una confirmada que se vuelve a
// aplicar sobre una foto nueva.) Mira el mes y data-v1: antes de la mudanza la marca está en data-v1; después, en el mes, con
// su mismo sello (la mudanza lo copia tal cual). Lo usan las de la despensa (`repetidaReciente`).
export function esSuMarcaComida(estados, a, ctx) {
  const mes = mesDeFechaComida(a && a.fecha);
  if (!mes) return false;
  const ruta = rutaComida(a.fecha, a.tipo);
  const suyo = selloDeOperacion(ctx);
  return compararSellos(selloDe(estados[CLAVE_DATOS], ruta), suyo) === 0 || compararSellos(selloDe(estados[claveMesComidas(mes)], ruta), suyo) === 0;
}

// ---------- Juntar los dos sitios (§5) ----------

// Junta varias fuentes `{ comidasCompletadas, _sellos }` (el legado de data-v1, los meses…) en una sola. Para cada
// `<fecha>.<tipo>` que aparezca en alguna, como entrada o como sello:
// 1. vale la fuente con el **sello efectivo** más nuevo de esa ruta (el mismo criterio que `gana`; sin sello, hora 0). Así lo
//    que se ve y lo que deciden las transacciones coinciden también con un sello que viene del futuro;
// 2. si esa fuente no tiene la entrada, la comida no está (es un «quitar»), aunque otra más vieja la tenga;
// 3. empate (el mismo sello: la mudanza lo copió; o los dos sin sello): vale la **última** fuente de la lista que la tenga.
//    Quien llama pone los meses al final: con el mismo sello, manda el mes.
// Los días vacíos (`{}`) se quedan si alguna fuente los tiene: no cuentan en ningún sitio, y es lo que daba la app. Devuelve
// `{ comidasCompletadas, _sellos }`, con el sello (tal cual, no el efectivo) de la fuente que gana en cada ruta que tenga
// alguno: lo necesita el legado de la visita de `useDatos`, que se va juntando (`juntarLegado`). No cambia lo que recibe.
// `ahora` (ms) es obligatorio: sin él, `selloEfectivo` compararía con NaN y un sello de más de 24 h por delante ganaría como si
// fuera bueno, y lo que se ve dejaría de coincidir con lo que deciden las transacciones (que siempre tienen `ctx.ahora`). Si
// falta, lanza: es un fallo del código y salta en validacion/ (revisión del código de S5a, S1).
export function fusionarComidasConSellos(fuentes, ahora) {
  exigir(typeof ahora === "number" && Number.isFinite(ahora), "fusionarComidas: falta `ahora`");
  const docs = (fuentes || []).filter(esObjeto);
  const dias = new Set();
  const rutas = new Map();
  for (const d of docs) {
    for (const [fecha, delDia] of Object.entries(comidasDe(d))) if (esObjeto(delDia)) dias.add(fecha);
    for (const [ruta, p] of rutasDe(d)) rutas.set(ruta, p);
  }
  const cc = {};
  for (const fecha of dias) cc[fecha] = {};
  const sellos = {};
  for (const [ruta, { fecha, tipo }] of rutas) {
    let mejor = null;
    for (const d of docs) {
      const delDia = comidasDe(d)[fecha];
      const laTiene = esObjeto(delDia) && tiene(delDia, tipo) && delDia[tipo] !== undefined;
      const crudo = esObjeto(d._sellos) && tiene(d._sellos, ruta) ? d._sellos[ruta] : undefined;
      if (!laTiene && crudo === undefined) continue;
      const s = selloEfectivo(crudo, ahora);
      const c = mejor ? compararSellos(s, mejor.s) : 1;
      if (c > 0 || (c === 0 && laTiene)) mejor = { s, laTiene, valor: laTiene ? delDia[tipo] : undefined, crudo };
    }
    if (!mejor) continue;
    if (mejor.laTiene) {
      if (!cc[fecha]) cc[fecha] = {};
      cc[fecha][tipo] = mejor.valor;
    }
    if (mejor.crudo !== undefined && !esCero(normalizarSello(mejor.crudo))) sellos[ruta] = mejor.crudo;
  }
  return { comidasCompletadas: cc, _sellos: sellos };
}
export const fusionarComidas = (fuentes, ahora) => fusionarComidasConSellos(fuentes, ahora).comidasCompletadas;

// El legado de la visita (§5): `useDatos` (S5b) va juntando el legado de cada data-v1 que ve, para que la mudanza (que escribe
// data-v1 sin legado y los meses en una transacción, pero cuyas fotos llegan por separado) no haga desaparecer un instante
// ninguna comida, y para que los meses leídos una vez antes de la mudanza no se queden sin lo mudado. Reglas:
// - **se junta, nunca se sustituye**: una foto de data-v1 sin legado no lo vacía;
// - **solo lo que ya está en la cuenta**: antes de la mudanza, lo pendiente de la cola se ve escrito en el legado, y quien
//   llama solo tiene lo que se ve. No se recoge ninguna ruta cuyo sello sea el de una entrada de la cola sin confirmar o
//   apartada (`sinConfirmar`: un Set de «creada|id»). Si no, una marca que luego se apartara desaparecería de lo que se ve
//   pero seguiría «hecha» aquí toda la visita. Cuando una entrada se confirma, lo suyo llega en la foto siguiente.
// Es seguro dejarlo toda la visita: lo mudado está en el mes con el mismo sello (empate → el mes) o con uno más nuevo, y un
// «quitar» posterior deja un sello más nuevo que el del legado. Devuelve `previo` si no cambia nada.
export function juntarLegado(previo, D, sinConfirmar, ahora) {
  if (!esObjeto(D) || !rutasDe(D).size) return previo || null;
  const excluidas = sinConfirmar instanceof Set ? sinConfirmar : new Set();
  const cc = {};
  const sellos = {};
  for (const [fecha, delDia] of Object.entries(comidasDe(D))) {
    if (!esObjeto(delDia)) continue;
    cc[fecha] = {};
    for (const [tipo, v] of Object.entries(delDia)) {
      const s = normalizarSello(esObjeto(D._sellos) ? D._sellos[rutaComida(fecha, tipo)] : undefined);
      if (!esCero(s) && excluidas.has(claveDeSello(s))) continue;
      cc[fecha][tipo] = v;
    }
  }
  for (const ruta of rutasDe(D).keys()) {
    const crudo = esObjeto(D._sellos) ? D._sellos[ruta] : undefined;
    if (crudo === undefined) continue;
    const s = normalizarSello(crudo);
    if (!esCero(s) && excluidas.has(claveDeSello(s))) continue;
    sellos[ruta] = crudo;
  }
  const nuevo = fusionarComidasConSellos([previo, { comidasCompletadas: cc, _sellos: sellos }], ahora);
  return previo && iguales(nuevo, { comidasCompletadas: comidasDe(previo), _sellos: previo._sellos || {} }) ? previo : nuevo;
}

// Los sellos («creada|id») de las entradas de la cola que aún no están en el servidor (pendientes o apartadas: todo lo que no
// es «confirmada»), para `juntarLegado`. `entradas`: lo que da `motor.entradas()` (`{ guardadas, soloEnMemoria }`).
export function sellosSinConfirmar(entradas) {
  const fuera = new Set();
  const todas = [...((entradas && entradas.guardadas) || []), ...((entradas && entradas.soloEnMemoria) || [])];
  for (const e of todas) {
    if (e && e.estado !== "confirmada" && typeof e.creada === "number" && typeof e.id === "string") fuera.add(`${e.creada}|${e.id}`);
  }
  return fuera;
}

// ---------- La mudanza: `pasarComidasAMeses {meses}` (directa, §6) ----------

// Lleva el legado de data-v1 a sus meses, una vez, y deja data-v1 en la versión 2. Es una **directa** (`soloDirecta`: se hace
// en una transacción en el momento, con conexión, sin la cola), porque toca todos los meses del legado, que solo se saben
// leyendo data-v1 en el servidor: una operación de la cola tiene que decir antes qué claves toca y no puede pedir «repetir».
// `meses`: los del legado que se ve (`mesesDelLegado`); si el del servidor tiene uno más (lo marcó entretanto otra copia),
// «repetir» con él, sin escribir nada.
// **Junta, no escribe** (I10 de la revisión del diseño 13): por cada ruta del legado con mes (entradas y sellos sin entrada,
// que son «quitar») se comparan los sellos efectivos de data-v1 y del mes:
// - data-v1 más nuevo: el mes recibe lo de data-v1 (la entrada, o la quita) **con el sello de data-v1 tal cual**, no con el de
//   la mudanza (no es un cambio de la persona y no puede ganar a nada). Un sello adelantado sigue adelantado y cuenta como hora
//   0 hasta que llegue su hora, igual que en data-v1;
// - el mes más nuevo: se queda el mes;
// - empate: con el mismo sello, es lo mismo; sin sello efectivo en ninguno (comidas de antes de S2, o un sello de más de 24 h
//   por delante), si data-v1 tiene la comida y el mes no, el mes la recibe; si data-v1 tiene un «quitar» y el mes no tiene
//   **nada** en esa ruta (ni la comida ni ningún sello), el mes recibe ese sello (revisión del código de S5a, M1: si no, un
//   «quitar» adelantado desaparecería de los dos sitios, y al llegar su hora ya no taparía una marca atrasada de la cola). En
//   los dos casos, con el sello que traiga, tal cual. En lo demás, el mes se queda lo suyo.
// Límite aceptado: un «quitar» del legado con un sello de más de 24 h por delante no se lleva al mes si el mes ya tenía la
// comida (o un sello suyo); al llegar su hora ya no estaría para taparla. Hace falta un reloj disparatado y algo en los dos
// sitios: no se complica la regla por eso.
// Los días vacíos del legado con mes se quitan (no cuentan en ningún sitio). Lo que no tiene mes (fechas mal escritas o de
// otro siglo) se queda en data-v1, con sus sellos. data-v1 se escribe con `version: 2` y con `comidasDesde`/`comidasHasta`
// cubriendo lo mudado (y lo que ya cubrieran).
// **Comprobación antes de escribir**, dos redes (§6.2 del diseño y la revisión del código de S5a, M2): (1) lo que se ve de las
// comidas (los dos sitios juntos) es lo mismo antes y después (`mismasComidasVistas`), y (2) para cada ruta mudada, el mes
// tiene un sello efectivo igual o más nuevo que el de data-v1 (`sellosLlevados`): sin esta, un «quitar» que no llegara al mes
// pasaría la primera (no se ve nada en ningún caso) y se perdería en silencio lo que impide que esa comida vuelva. Si alguna
// falla, lanza y no se escribe nada: es un fallo del código, y mejor no mudar que perder.
const repetir = (faltan) => ({ resultado: REPETIR, repetir: faltan.map(claveMesComidas) });
const sinDiasVacios = (cc) => Object.fromEntries(Object.entries(cc).filter(([, d]) => esObjeto(d) && Object.keys(d).length));

// La red de la mudanza: ¿se ven las mismas comidas (data-v1 y sus meses juntos, sin los días vacíos, que se quitan a propósito)
// antes y después? `mesesAntes` y `mesesDespues`: listas de documentos de mes. Exportada para probarla sola en validacion/.
export function mismasComidasVistas(Dantes, mesesAntes, Ddespues, mesesDespues, ahora) {
  const vista = (Dx, meses) => sinDiasVacios(fusionarComidas([Dx, ...meses], ahora));
  return iguales(vista(Dantes, mesesAntes), vista(Ddespues, mesesDespues));
}

// La segunda red: para cada ruta de comida con mes de data-v1 (`Dantes`), ¿el mes de después (`mesesDespues`: { "AAAA-MM": doc })
// tiene un sello efectivo igual o más nuevo que el de data-v1? Con el código correcto se cumple siempre: si data-v1 era más
// nuevo se copia su sello; si el mes ya era más nuevo, se queda; si empatan, son iguales. Exportada para probarla sola.
export function sellosLlevados(Dantes, mesesDespues, ahora) {
  const sellosD = esObjeto(Dantes) && esObjeto(Dantes._sellos) ? Dantes._sellos : {};
  for (const [ruta, { fecha }] of rutasDe(Dantes)) {
    const mes = mesDeFechaComida(fecha);
    if (!mes) continue;
    const enMes = selloEfectivo(selloDe(mesesDespues && mesesDespues[mes], ruta), ahora);
    if (compararSellos(enMes, selloEfectivo(sellosD[ruta], ahora)) < 0) return false;
  }
  return true;
}

function pasarComidasAMeses(estados, a, ctx) {
  exigir(a && Array.isArray(a.meses) && a.meses.every(esMesComidas), "pasarComidasAMeses: meses no válidos");
  const D = estados[CLAVE_DATOS];
  if (!esObjeto(D)) return hecha();
  const necesarios = mesesDelLegado(D);
  const leidos = new Set(a.meses);
  const faltan = necesarios.filter((m) => !leidos.has(m));
  if (faltan.length) return repetir(faltan);
  if (!necesarios.length && versionDatos(D) >= 2) return hecha();

  const antes = Object.fromEntries(necesarios.map((m) => [m, mesDe(estados, m)]));
  const despues = { ...antes };
  const sellosD = esObjeto(D._sellos) ? D._sellos : {};
  const ccD = comidasDe(D);
  for (const [ruta, { fecha, tipo }] of rutasDe(D)) {
    const mes = mesDeFechaComida(fecha);
    if (!mes) continue;
    const M = despues[mes];
    const delDiaD = ccD[fecha];
    const enD = esObjeto(delDiaD) && tiene(delDiaD, tipo) && delDiaD[tipo] !== undefined;
    const ccM = comidasDe(M);
    const enM = esObjeto(ccM[fecha]) && tiene(ccM[fecha], tipo) && ccM[fecha][tipo] !== undefined;
    const sD = selloEfectivo(sellosD[ruta], ctx.ahora);
    const sM = selloEfectivo(selloDe(M, ruta), ctx.ahora);
    const c = compararSellos(sD, sM);
    // En un empate, con la misma regla que `fusionarComidas` (la que tenga la entrada), y un «quitar» de data-v1 solo si el
    // mes no tiene nada en esa ruta (M1, arriba): así la red de abajo no salta por un caso que lo que se ve ya resolvía igual.
    // Y solo si el «quitar» trae un sello de verdad: uno dañado (`[0, ""]`, un texto) vale hora 0 en los dos sitios y la poda lo
    // quitaría al escribir, así que solo crearía un mes vacío (ronda 2 de la revisión del código de S5a, S4).
    const mesSinNada = !enM && esCero(selloDe(M, ruta)) && !esCero(normalizarSello(sellosD[ruta]));
    if (!(c > 0 || (c === 0 && (enD ? !enM : mesSinNada)))) continue;
    let nuevo = M;
    if (enD || enM) {
      const dia = { ...(esObjeto(ccM[fecha]) ? ccM[fecha] : {}) };
      if (enD) dia[tipo] = delDiaD[tipo];
      else delete dia[tipo];
      nuevo = { ...M, comidasCompletadas: { ...ccM, [fecha]: dia } };
    }
    // Un «quitar» de algo que el mes no tiene solo se lleva su sello (sin crear un día vacío).
    if (sellosD[ruta] !== undefined) nuevo = { ...nuevo, _sellos: { ...(esObjeto(M._sellos) ? M._sellos : {}), [ruta]: sellosD[ruta] } };
    despues[mes] = nuevo;
  }

  // data-v1 sin lo mudado (entradas, días y sellos con mes), en la versión 2 y con los meses dentro de sus límites.
  const queda = {};
  for (const [fecha, delDia] of Object.entries(ccD)) if (!mesDeFechaComida(fecha)) queda[fecha] = delDia;
  const sellos = {};
  for (const [ruta, s] of Object.entries(sellosD)) {
    const p = partirRuta(ruta);
    if (!p || !mesDeFechaComida(p.fecha)) sellos[ruta] = s;
  }
  let D2 = { ...D, version: 2, _sellos: sellos };
  if (Object.keys(queda).length) D2.comidasCompletadas = queda;
  else delete D2.comidasCompletadas;
  if (!Object.keys(sellos).length && !esObjeto(D._sellos)) delete D2._sellos;
  for (const mes of necesarios) D2 = conLimites(D2, mes);
  if (!necesarios.length) {
    if (!esMesComidas(D2.comidasDesde)) D2 = { ...D2, comidasDesde: null };
    if (!esMesComidas(D2.comidasHasta)) D2 = { ...D2, comidasHasta: null };
  }

  // Las dos redes: lo que se ve, igual antes y después; y ningún sello de data-v1 se queda sin llevar.
  const docs = (meses) => necesarios.map((m) => meses[m]);
  exigir(mismasComidasVistas(D, docs(antes), D2, docs(despues), ctx.ahora), "pasarComidasAMeses: lo que se ve cambiaría; no se escribe nada");
  exigir(sellosLlevados(D, despues, ctx.ahora), "pasarComidasAMeses: un sello de data-v1 no llegaría a su mes; no se escribe nada");

  const fuera = { [CLAVE_DATOS]: patronesAlDia(D2) };
  // Solo los meses que cambian: un mes que no existía y al que no llega nada no se crea vacío.
  for (const mes of necesarios) if (despues[mes] !== antes[mes]) fuera[claveMesComidas(mes)] = despues[mes];
  return aplicada(fuera);
}

// Las operaciones de esta área, para el registro del motor (S5b). Una operación nunca se quita ni cambia de significado.
export const OPERACIONES_COMIDAS_MESES = Object.freeze({
  // { fecha, tipo, registro }: marca la comida como hecha ese día. `sinCargar`: se puede hacer con el mes aún sin foto (la
  // app abierta desde el mes anterior y sin conexión el día 1, o una entrada vieja de la cola de otro mes); data-v1, clave
  // fija, tiene que estar cargado. Sobre un mes que no existe crea algo (la entrada), salvo que pierda contra el sello del
  // legado, y entonces sale «hecha». Es el caso que el comentario de `crearRegistro` dice que no debería darse; en `hacer` no
  // pasa (la `creada` de una operación nueva va por delante de todo lo que el aparato ha visto, también del legado), solo en el
  // servidor con una entrada vieja de la cola, y ahí «hecha» no hace daño.
  ponerComida: { sinCargar: true, claves: clavesDeComida, datos: datosDeComida, aplicar: marcarEnSuSitio },
  // { fecha, tipo }: la desmarca. Como hoy, el día se queda aunque quede vacío. «Quitar» deja su sello, también en un mes que
  // no existía (lo crea solo con el sello).
  quitarComida: { sinCargar: true, claves: clavesDeComida, datos: datosDeComida, aplicar: quitarEnSuSitio },
  // { meses }: la mudanza (arriba).
  pasarComidasAMeses: {
    soloDirecta: true,
    claves: (a) => [CLAVE_DATOS, ...(a && Array.isArray(a.meses) ? a.meses.filter(esMesComidas) : []).map(claveMesComidas)],
    aplicar: pasarComidasAMeses,
  },
});

// ---------- Para la exportación ----------

// data-v1 con `comidasCompletadas` = las comidas de los dos sitios juntas (el legado y los meses), en el mismo sitio de siempre.
// Es lo que sale en «Descargar mis datos» (D4 del diseño: el archivo no cambia de forma; ojo, `version` dirá 2, pero la forma
// es la de siempre, con las comidas dentro; los campos técnicos los quita la exportación, `sinCamposTecnicos`) y lo que da
// `useDatos` a las pantallas (con el legado de la visita, `legado`, delante: §5). `D` puede ser null (una cuenta sin data-v1).
export function datosConComidas(D, meses, ahora, legado = null) {
  if (!esObjeto(D)) return D;
  return { ...D, comidasCompletadas: fusionarComidas([legado, D, ...(meses || [])], ahora) };
}
