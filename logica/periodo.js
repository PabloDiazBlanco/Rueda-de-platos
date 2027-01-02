// ---------- Período (I1, 25-oct-2026) ----------
// Módulo de lógica pura (sin JSX, sin React) de la pestaña «Período» del área Cuerpo, que solo ve quien tiene
// sexo femenino en el perfil. Es gratis. Se apuntan los días de regla y los días con relaciones, y se predice
// el siguiente inicio de la forma más sencilla posible, sin «estimaciones inteligentes» (también decisión del
// usuario): último inicio + la distancia entre los dos últimos inicios; con un solo inicio, 28 días. Es
// informativo: no sirve como método anticonceptivo, y así se dice en pantalla.
//
// Hay dos formas de lo guardado:
// - **la de la cuenta** (`rueda-de-platos:periodo-v1`, al final de este archivo): una ficha por día, por el motor de
//   sincronización y con un permiso propio. Decisión de Pablo del 25-dic-2026: sube todo, relaciones incluidas (diseño en
//   local/auditoria-2026-11/21-periodo-en-la-nube.md);
// - **la del móvil** (`fooddraft:periodo-v1:<uid>`, en localStorage), la única que hubo hasta entonces:
//   { version: 1, regla: ["AAAA-MM-DD", ...], relaciones: ["AAAA-MM-DD", ...] }. Se queda para poder leer lo que hubiera
//   apuntado y subirlo. Las dos listas siguen siendo lo que reciben la previsión y los informes (`listasDelPeriodo`).
import { VERSIONES, exigirVersionConocida } from "versiones";
import { gana, conSello } from "sincro-sellos";
import { APLICADA, HECHA, DESCARTADA } from "sincro-operaciones";
import { VERSION_TEXTO_PERIODO, siguienteFirmaAlDar, siguienteFirmaAlRetirar } from "consentimientos";

// La versión vive en logica/versiones.js, con las de las claves de la nube (R12): subirla es cambiarla allí.
export const VERSION_PERIODO = VERSIONES.periodo;
export const CICLO_POR_DEFECTO = 28;

export function periodoVacio() {
  return { version: VERSION_PERIODO, regla: [], relaciones: [] };
}

const esFecha = (f) => typeof f === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f);
const limpia = (lista) => [...new Set((Array.isArray(lista) ? lista : []).filter(esFecha))].sort();

// Completa lo que falte sin perder nada (fechas mal formadas fuera, sin repetidas y en orden). R12 (noviembre de
// 2026, logica/versiones.js): un período de una versión más nueva de la app no se toca (se lanza el error; la
// pantalla, ui/cuerpo/periodo.jsx, no escribe encima), y lo que no se conoce se conserva, en vez de rehacer el
// documento solo con `regla` y `relaciones`: una copia vieja de la app no borra lo que haya añadido una nueva.
export function migrarPeriodo(guardado) {
  if (!guardado || typeof guardado !== "object" || Array.isArray(guardado)) return periodoVacio();
  exigirVersionConocida(guardado, VERSION_PERIODO, "fooddraft:periodo-v1");
  // `...guardado` primero: lo desconocido se queda, en el mismo orden.
  return { ...guardado, version: VERSION_PERIODO, regla: limpia(guardado.regla), relaciones: limpia(guardado.relaciones) };
}

// Días entre dos fechas «AAAA-MM-DD» (b − a), en UTC para que el cambio de hora no reste un día.
function dias(a, b) {
  const utc = (f) => Date.UTC(Number(f.slice(0, 4)), Number(f.slice(5, 7)) - 1, Number(f.slice(8, 10)));
  return Math.round((utc(b) - utc(a)) / 86400000);
}
function sumar(fecha, n) {
  const d = new Date(Date.UTC(Number(fecha.slice(0, 4)), Number(fecha.slice(5, 7)) - 1, Number(fecha.slice(8, 10)) + n));
  return d.toISOString().slice(0, 10);
}

// Los días en que empieza cada regla: un día de regla cuyo día anterior no lo es.
export function iniciosDeRegla(regla) {
  const lista = limpia(regla);
  const set = new Set(lista);
  return lista.filter((f) => !set.has(sumar(f, -1)));
}

// Siguiente inicio previsto: { fecha, ciclo, base: "dos" | "uno" } o null si no hay ninguno apuntado.
export function prediccionPeriodo(periodo) {
  const inicios = iniciosDeRegla(periodo && periodo.regla);
  if (!inicios.length) return null;
  const ultimo = inicios[inicios.length - 1];
  if (inicios.length === 1) return { fecha: sumar(ultimo, CICLO_POR_DEFECTO), ciclo: CICLO_POR_DEFECTO, base: "uno" };
  const ciclo = dias(inicios[inicios.length - 2], ultimo);
  return { fecha: sumar(ultimo, ciclo), ciclo, base: "dos" };
}

// ---------- El período en la cuenta ----------
// Forma:
//   { version: 1,
//     permiso: { activo, version, firma, desde },
//     dias: { "AAAA-MM-DD": { regla?: {}, relaciones?: {} } },
//     _sellos: { "dias.AAAA-MM-DD.regla": [ms, id], ... } }
//
// - **Cada dato del día es un objeto, no un sí/no.** Hoy va vacío; cuando se pueda apuntar el flujo, será
//   `regla: { flujo: 2 }`, y un dato nuevo (síntomas, ánimo) irá al lado. La migración conserva lo que no conoce, así que
//   añadirlos no obliga a subir la versión. Quitar la regla de un día se lleva también su detalle.
// - **Un día sin nada no existe**, y eso no quiere decir «ese día no hubo», sino «no se apuntó».
// - **`permiso` va dentro del documento** para que todos los aparatos se enteren a la vez de que se ha dado o retirado. La
//   prueba legal es otra cosa: el libro de firmas numerado (logica/consentimientos.js). `version` es la del texto aceptado;
//   `firma`, el número más alto del libro que el documento conoce; `desde`, con qué firma se abrió el permiso actual: vale 1
//   mientras no se haya retirado nunca, y aceptar un texto nuevo sin retirar no lo toca.
//
// Marcar y quitar días van por la cola, sin conexión. Dar el permiso, subir lo del móvil y borrar son **directas**
// (`motor.directa`): necesitan conexión y esperan al servidor. La cola se borra al cerrar sesión, y un «borrado» que solo
// estuviera ahí podría perderse con la pantalla diciendo que ya no hay nada.
//
// **Números de firma y no horas.** Un móvil sin conexión puede seguir marcando días después de que en otro se retire el
// permiso. Lo que marca lleva el `desde` que veía; si el del documento ya es otro, se descarta. Con las horas de los sellos,
// uno con el reloj adelantado le ganaría al borrado y traería de vuelta lo que se pidió borrar.
//
// Dos cosas del motor que explican `borrarPeriodo`:
// - la clave no se borra, se vacía: el motor toma una clave que desaparece por «esta cuenta se ha eliminado» y para la app;
// - los sellos llevan la fecha y el dato en su nombre (`dias.2026-12-09.relaciones`) y duran 400 días: vaciar solo los días
//   dejaría escrito cuáles eran. Se van todos. Al quitar **un** día suelto su sello sí se queda: sin él, otro aparato lo
//   volvería a poner.
export const VERSION_PERIODO_CUENTA = VERSIONES.periodoCuenta;
export const CLAVE_PERIODO = "rueda-de-platos:periodo-v1";
export const DATOS_PERIODO = Object.freeze(["regla", "relaciones"]);

const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const numeroDeFirma = (n) => (Number.isInteger(n) && n > 0 ? n : 0);

function limpiarPermiso(p) {
  const permiso = esObjeto(p) ? p : {};
  return {
    ...permiso,
    activo: permiso.activo === true,
    version: typeof permiso.version === "string" ? permiso.version : null,
    firma: numeroDeFirma(permiso.firma),
    desde: numeroDeFirma(permiso.desde),
  };
}

// Un día sin los datos conocidos que estén mal escritos; lo que no se conoce se queda. null si no queda nada.
function limpiarDia(dia) {
  if (!esObjeto(dia)) return null;
  const limpio = Object.fromEntries(Object.entries(dia).filter(([dato, v]) => !DATOS_PERIODO.includes(dato) || esObjeto(v)));
  return Object.keys(limpio).length ? limpio : null;
}

// Completa lo que falte sin perder nada, como las demás migraciones: fuera las fechas mal escritas y los días vacíos, y lo
// desconocido se conserva a cualquier altura. Sin documento (o con uno que no lo es), un período sin permiso.
export function migrarPeriodoCuenta(guardado) {
  const doc = esObjeto(guardado) ? guardado : {};
  exigirVersionConocida(doc, VERSION_PERIODO_CUENTA, CLAVE_PERIODO);
  const dias = {};
  for (const [fecha, dia] of Object.entries(esObjeto(doc.dias) ? doc.dias : {})) {
    const limpio = esFecha(fecha) ? limpiarDia(dia) : null;
    if (limpio) dias[fecha] = limpio;
  }
  return { ...doc, version: VERSION_PERIODO_CUENTA, permiso: limpiarPermiso(doc.permiso), dias };
}

// El permiso tal como lo ve la app, también sin documento.
export const permisoDelPeriodo = (doc) => limpiarPermiso(doc && doc.permiso);

// Cómo queda el permiso al retirarlo. `ultima`: el número de la última firma del libro, leído justo antes; se guarda el mayor de
// los dos para que una firma «dar» que no llegó a activarse no valga después para reactivar sin firmar otra vez. Lo usan
// `borrarPeriodo` y la pantalla, que tiene que firmar la retirada en cuanto el servidor contesta: `motor.directa` no devuelve el
// documento, y lo que se ve sigue siendo lo de antes hasta que llega la foto (`siguienteFirmaAlRetirar`, con esto).
// **Solo vale si el borrado se ha hecho** («aplicada» o «hecha»): dice cómo queda, no si ha pasado. Con «descartada» no se firma
// nada: el permiso que hay es otro, y una retirada encima lo dejaría activo con el libro diciendo que no.
export function permisoTrasBorrar({ version, firma, desde }, ultima) {
  return { activo: false, version, firma: Math.max(firma, numeroDeFirma(ultima)), desde };
}

// Las dos listas de siempre, en orden: lo que reciben la previsión, los informes y la descarga.
export function listasDelPeriodo(doc) {
  const dias = (doc && doc.dias) || {};
  const conDato = (dato) => Object.keys(dias).filter((f) => dias[f][dato]).sort();
  return { regla: conDato("regla"), relaciones: conDato("relaciones") };
}

// Los días que faltan hasta la regla prevista, o `null` si no hay previsión o su día ya pasó: la pantalla no dice cuántos días de retraso lleva nadie, que
// con una cuenta tan sencilla sería alarmar por nada.
export function diasHastaLaPrevista(prediccion, hoy) {
  const faltan = prediccion ? dias(hoy, prediccion.fecha) : -1;
  return faltan < 0 ? null : faltan;
}

// ---------- Las operaciones ----------
export const RUTA_PERIODO = (fecha, dato) => `dias.${fecha}.${dato}`;

function exigir(condicion, texto) {
  if (!condicion) throw new Error(texto);
}

// Marca o quita un dato de un día. `dato` y `fecha` mal escritos son un fallo del código: lanza y no se guarda nada.
function cambiarDia(estados, a, ctx, cambiar) {
  exigir(a && esFecha(a.fecha) && DATOS_PERIODO.includes(a.dato), "período: día o dato no válidos");
  const doc = estados[CLAVE_PERIODO];
  const permiso = permisoDelPeriodo(doc);
  if (!permiso.activo || a.desde !== permiso.desde) return { resultado: DESCARTADA };
  const ruta = RUTA_PERIODO(a.fecha, a.dato);
  if (!gana(ctx, doc, ruta)) return { resultado: HECHA };
  const dia = cambiar({ ...doc.dias[a.fecha] });
  const dias = { ...doc.dias };
  if (Object.keys(dia).length) dias[a.fecha] = dia;
  else delete dias[a.fecha];
  return { resultado: APLICADA, estados: { [CLAVE_PERIODO]: conSello({ ...doc, dias }, ruta, ctx) } };
}

const claves = () => [CLAVE_PERIODO];
const datos = (a) => [`${CLAVE_PERIODO}|${RUTA_PERIODO(a.fecha, a.dato)}`];

// Un fallo de cualquiera de estas no se cuenta en el registro de errores: **una operación nueva se añade también a
// `OPERACIONES_SIN_AVISO`** (logica/registro-errores.js; un caso de validacion/ compara las dos listas).
export const OPERACIONES_PERIODO = {
  // { fecha, dato, desde }: marca un día. Si ya estaba, conserva su detalle.
  ponerDiaPeriodo: {
    claves,
    datos,
    aplicar: (estados, a, ctx) => cambiarDia(estados, a, ctx, (dia) => ({ ...dia, [a.dato]: dia[a.dato] || {} })),
  },
  // { fecha, dato, desde }: lo quita, y deja su sello aunque ya no estuviera.
  quitarDiaPeriodo: {
    claves,
    datos,
    aplicar: (estados, a, ctx) => cambiarDia(estados, a, ctx, (dia) => {
      delete dia[a.dato];
      return dia;
    }),
  },
  // { version, firma }: pone el permiso, con el texto aceptado y el número de su firma. Con un número que el documento ya
  // conoce no cambia nada: «hecha» si el permiso está activo (una repetición) y «descartada» si no (otro aparato lo ha retirado
  // entre la firma y esto), para que la pantalla no diga «guardado» sin haber permiso. Sin documento, `desde` es siempre 1
  // aunque la firma sea la 2 (una primera vez que se cortó y se repitió con otro texto): nunca se ha retirado nada.
  activarPeriodo: {
    claves,
    soloDirecta: true,
    aplicar(estados, a) {
      exigir(a && numeroDeFirma(a.firma) && typeof a.version === "string", "activarPeriodo: firma o versión no válidas");
      const guardado = estados[CLAVE_PERIODO];
      const doc = guardado || migrarPeriodoCuenta(null);
      const antes = permisoDelPeriodo(doc);
      if (a.firma <= antes.firma) return { resultado: antes.activo ? HECHA : DESCARTADA };
      let desde = a.firma;
      if (!guardado) desde = 1;
      else if (antes.activo) desde = antes.desde;
      return { resultado: APLICADA, estados: { [CLAVE_PERIODO]: { ...doc, permiso: { ...antes, activo: true, version: a.version, firma: a.firma, desde } } } };
    },
  },
  // { regla, relaciones }: sube lo que había en un móvil. Solo pone los días que no están y que nadie ha decidido (los que
  // tienen sello se marcaron o se quitaron ya en la cuenta), sin dejar sello. Y solo si el permiso no se ha retirado nunca:
  // si se retiró, esa copia es lo que se pidió borrar.
  importarPeriodo: {
    claves,
    soloDirecta: true,
    aplicar(estados, a) {
      const doc = estados[CLAVE_PERIODO];
      const permiso = permisoDelPeriodo(doc);
      if (!permiso.activo || permiso.desde !== 1) return { resultado: DESCARTADA };
      const sellos = doc._sellos || {};
      const dias = { ...doc.dias };
      let puestos = 0;
      for (const dato of DATOS_PERIODO) {
        for (const fecha of limpia(a && a[dato])) {
          if ((dias[fecha] && dias[fecha][dato]) || sellos[RUTA_PERIODO(fecha, dato)]) continue;
          dias[fecha] = { ...dias[fecha], [dato]: {} };
          puestos++;
        }
      }
      return puestos ? { resultado: APLICADA, estados: { [CLAVE_PERIODO]: { ...doc, dias } } } : { resultado: HECHA };
    },
  },
  // { desde, firma }: quita el permiso, los días, los sellos y **cualquier otra cosa** que hubiera en el documento, también
  // lo que esta copia no conozca: aquí se borra todo, y conservar un campo de una versión más nueva sería dejar un rastro.
  // Con el permiso activo y un `desde` de antes no borra: alguien ha vuelto a darlo. Sin permiso activo vacía igual, sin mirar
  // `desde`: en un documento estropeado podrían quedar días, y al repetir un borrado la firma puede ser ya otra
  // (`permisoTrasBorrar`). Si no cambia nada, el motor lo da por «hecha». Sin documento, «descartada»: no hay permiso que
  // retirar, y si otro aparato lo acaba de firmar y aún no lo ha activado, una retirada en medio lo estropearía.
  borrarPeriodo: {
    claves,
    soloDirecta: true,
    aplicar(estados, a) {
      if (!estados[CLAVE_PERIODO]) return { resultado: DESCARTADA };
      const antes = permisoDelPeriodo(estados[CLAVE_PERIODO]);
      if (antes.activo && a.desde !== antes.desde) return { resultado: DESCARTADA };
      const permiso = permisoTrasBorrar(antes, a.firma);
      return { resultado: APLICADA, estados: { [CLAVE_PERIODO]: { version: VERSION_PERIODO_CUENTA, permiso, dias: {} } } };
    },
  },
};

// Para el registro del motor (logica/sincro-registro.js).
export const CLAVES_PERIODO = { [CLAVE_PERIODO]: { migrar: migrarPeriodoCuenta } };

// ---------- Lo que decide la pantalla ----------

// La operación de tocar un día: lo marca o, si ya estaba, lo quita. null si no hay nada que mandar: sin permiso, o un día que
// aún no ha llegado (`hoy`, el del aparato). Marcar el futuro estropearía la previsión; quitar uno de antes, sí se puede.
export function opDiaPeriodo(doc, fecha, dato, hoy) {
  const { activo, desde } = permisoDelPeriodo(doc);
  if (!activo) return null;
  const puesto = !!(doc.dias[fecha] && doc.dias[fecha][dato]);
  if (!puesto && fecha > hoy) return null;
  return { op: puesto ? "quitarDiaPeriodo" : "ponerDiaPeriodo", args: { fecha, dato, desde } };
}

// Qué hacer con la copia que quede en el móvil, según el permiso de la cuenta:
// - «esperar»: nunca se ha dado (o aún no se ha leído el documento). Se queda como está;
// - «subir»: activo y nunca retirado. Se manda con `importarPeriodo` y se quita del móvil cuando contesta el servidor;
// - «borrar»: se retiró alguna vez, aunque se haya vuelto a dar. Se quita del móvil sin subirla.
export function queHacerConLaCopia(doc) {
  const { activo, firma, desde } = permisoDelPeriodo(doc);
  if (!firma) return "esperar";
  return activo && desde === 1 ? "subir" : "borrar";
}

// ---------- Dar, retirar y la copia del móvil, paso a paso ----------
// El orden de los pasos es lo delicado: van contra el servidor y se pueden cortar en cualquiera. Todo les llega de fuera, como al
// motor su `entorno`, para que validacion/ los corte donde quiera:
// - `firmar(decidir)`: una transacción sobre el libro de firmas. Lee la última (`{ n, accion, version }` o null), llama a
//   `decidir(ultima)` y, si devuelve una firma, la escribe. Da `{ firmada, ultima }`, con la que queda como última. Puede
//   repetir `decidir` si otro aparato firma a la vez. Sin conexión, lanza (auth-bootstrap.jsx, `firmarPeriodo`);
// - `directa(op, args)`: la del motor;
// - `permiso`: el del documento que se está viendo (`permisoDelPeriodo`).
// Los tres lanzan si falta la conexión, y repetirlos no hace daño: cada uno sigue donde se quedó.

// Dar permiso: 1) firmar, cada firma en su transacción, hasta que no falte ninguna; 2) activar, con el número **y la versión** de
// la última. Subir lo del móvil va aparte (`atenderCopiaPeriodo`), cuando el permiso ya se ve.
// `dado: false`: otro aparato lo ha retirado entre la firma y la activación, y no hay permiso. Con `dado: true` el calendario
// tampoco puede salir todavía: marcar se descartaría hasta que el documento con la firma `firma` llegue a este aparato.
export async function darPermisoPeriodo({ permiso, firmar, directa, version = VERSION_TEXTO_PERIODO }) {
  let r;
  do {
    r = await firmar((ultima) => siguienteFirmaAlDar(ultima, permiso, version));
  } while (r.firmada);
  const { resultado } = await directa("activarPeriodo", { version: r.ultima.version, firma: r.ultima.n });
  return { dado: resultado !== DESCARTADA, firma: r.ultima.n };
}

// Retirarlo: 1) borrar; 2) firmar la retirada. **En ese orden**: si se corta en medio, los datos ya no están, que es lo que se ha
// pedido, y la firma la completa `completarRetiradaPeriodo`. Da false si no se ha borrado porque el permiso ya es otro (alguien
// lo ha vuelto a dar): entonces **no se firma nada**, porque esa retirada dejaría el libro diciendo que no hay permiso con el
// permiso puesto.
export async function retirarPermisoPeriodo({ permiso, firmar, directa }) {
  const { ultima } = await firmar(() => null);
  const n = ultima ? ultima.n : 0;
  const { resultado } = await directa("borrarPeriodo", { desde: permiso.desde, firma: n });
  if (resultado === DESCARTADA) return false;
  await firmar((u) => siguienteFirmaAlRetirar(u, permisoTrasBorrar(permiso, n)));
  return true;
}

// Al abrir Ajustes (la portada o Privacidad): si se borró y no se llegó a firmar la retirada, se firma ahora. Sin permiso retirado no hay nada
// que mirar, y el libro ni se lee.
export async function completarRetiradaPeriodo({ permiso, firmar }) {
  if (permiso.activo || !permiso.firma) return;
  await firmar((ultima) => siguienteFirmaAlRetirar(ultima, permiso));
}

// La copia que quede en el móvil, según `queHacerConLaCopia`. `leerCopia()` da `{ texto, regla, relaciones }` o null, y
// `quitarCopia(texto)` la quita **solo si sigue siendo ese texto**: otra pestaña con la app sin actualizar puede haberla cambiado
// mientras subía, y lo nuevo no se ha subido. Que el servidor conteste basta para quitarla: cada día ha entrado o ya estaba
// decidido en la cuenta. Si dice «descartada», el permiso acaba de cambiar: se deja, y se decide cuando llegue el documento.
export async function atenderCopiaPeriodo({ doc, leerCopia, quitarCopia, directa }) {
  const que = queHacerConLaCopia(doc);
  const copia = que === "esperar" ? null : leerCopia();
  if (!copia) return;
  const { texto, regla, relaciones } = copia;
  if (que === "subir" && regla.length + relaciones.length) {
    const { resultado } = await directa("importarPeriodo", { regla, relaciones });
    if (resultado === DESCARTADA) return;
  }
  quitarCopia(texto);
}
