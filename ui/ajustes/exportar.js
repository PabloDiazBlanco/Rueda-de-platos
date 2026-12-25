// ---------- ui/ajustes/exportar.js ----------
// «Descargar mis datos» (Ajustes → Privacidad; auditoría de noviembre de 2026, etapa 4, punto 12b): reúne todo lo de
// la cuenta, lo pasa por logica/exportacion.js, lo empaqueta en un ZIP (logica/zip.js) y lo descarga. Es el **único**
// sitio de la app desde el que se descargan los datos: antes había un botón en Ajustes que solo bajaba los datos
// principales (`data-v1`) y dos en los ajustes del entreno (CSV y JSON de los entrenos); los tres se quitaron para no
// tener copias parciales que parecen completas.
//
// De dónde sale cada cosa:
// - **La despensa** (desde R4, subtarea S4b, va por el motor): del servidor, como `data-v1`, en la misma transacción. Una
//   cuenta sin despensa sale con una vacía (`despensaParaExportar`), como cuando salía del hook. Desde S4b no queda nada que
//   salga de los hooks: la descarga no recibe ninguno.
// - **Los menús y sus historiales** (desde R4, subtarea S4a, van por el motor): se leen del servidor como `data-v1`, en la
//   misma transacción (abajo, `leerClavesDelServidor`). Un menú que no está, vacío o dañado sale como `null` y su
//   historial como `[]`: lo que daban los hooks (un menú dañado se ignoraba; un historial dañado se empezaba de nuevo).
// - **El entreno** (desde R4, subtarea S3b, va por el motor): el catálogo, el borrador, el índice y todos los meses se leen
//   del servidor, como `data-v1` (abajo, `leerEntrenoDelServidor`). Los entrenos terminados que no van a salir (en
//   `motor.sinGuardar`) van en `sesiones` y sus ids en `pendientesDeSubir`, que significa lo que significaba con la cola de
//   antes; además salen en `cambiosSinGuardar`, como cualquier cambio apartado.
// - **Las comidas hechas** (desde R4, subtarea S5b, van por meses): `data-v1` y los meses de comidas se leen del servidor en
//   una sola transacción (abajo, `leerDatosDelServidor`), y las comidas de los dos sitios, juntas, salen en
//   `datos.comidasCompletadas`, donde siempre (D4 del diseño de S5): el archivo no cambia de forma.
// - La ficha de la cuenta, las firmas, el buzón y lo de Authentication: `window.leerCuentaParaExportar`
//   (auth-bootstrap.jsx), leídos del servidor en el momento.
// - El período, del servidor, como las demás claves del motor; y aparte, lo que quede en el aparato de antes de que subiera a la
//   cuenta (`leerCopiaPeriodo`, ui/cuerpo/periodo.jsx).
// - **Lo que va por el motor de sincronización** (R4, subtarea S1b; diseño §5.11): antes de nada se envía lo que esté
//   esperando en la cola del aparato y se espera a que salga (`motor.esperarEnvio`), para no exportar como guardado algo
//   que aún no lo está. Si no sale (sin conexión), la descarga falla como cualquier otra lectura. Después, sus claves (los
//   datos principales desde S2b; el sueño, los pasos y las estrellas desde S1b) **se leen del servidor**, no de lo que
//   enseña la pantalla: así sale exactamente lo
//   que hay en la cuenta, también si durante la espera el servidor rechazó un cambio o lo superó otro aparato (revisión
//   de S1b, M6). Los cambios que **no van a salir** (apartados, de una versión más nueva de la app, o todos si el envío
//   está parado por un ritmo anormal) no la bloquean, porque la descarga es un derecho y no puede depender de un fallo
//   interno: van aparte, en `soloEsteAparato.cambiosSinGuardar` (`motor.sinGuardar`). Con ellos, las copias del entreno de
//   antes de S3b que no se han podido pasar a la cola del motor (motivo `copiaVieja`; abajo, `copiasViejasDelEntreno`).
// Si cualquiera de las lecturas falla, no se descarga nada (una copia incompleta presentada como completa es peor que
// un error) y la pantalla lo dice. Antes de entregar el ZIP se relee entero y se comprueba (`leerZip`).
import { construirExportacion, archivosExportacion, nombreArchivoExportacion, menuParaExportar, despensaParaExportar } from "exportacion";
import { crearZip, leerZip } from "zip";
import { CLAVE_DIARIO, CLAVE_FAVORITOS, CLAVES_CUERPO } from "cuerpo-diario";
import { CLAVE_DATOS, CLAVES_DATOS } from "datos-operaciones";
import { MENUS, CLAVES_MENUS } from "menu-operaciones";
import { CLAVE_DESPENSA, CLAVES_DESPENSA } from "despensa-operaciones";
import { leerDocumento } from "sincro-operaciones";
import { CLAVE_CATALOGO, CLAVE_INDICE, CLAVE_BORRADOR, CLAVES_ENTRENO, PATRONES_ENTRENO, copiasViejasSinPasar } from "entreno-operaciones";
import { claveMes, mesDe, mesesDelIndice, migrarCatalogo, leerCopiasViejasEntreno } from "entreno-almacen";
import { fechaLocal } from "entreno-calculo";
import { zonaDelAparato } from "decisiones";
import { PATRONES_COMIDAS, claveMesComidas, mesDeFechaComida, mesesParaExportar, datosConComidas } from "comidas-meses";
import { CLAVE_PERIODO, CLAVES_PERIODO } from "periodo";
import { leerCopiaPeriodo } from "../cuerpo/periodo.jsx";

// Las claves del motor que se exportan, con la migración que les aplica el motor (la de los datos principales también pone
// los ids que falten, derivados del contenido: los mismos que se ven en pantalla).
const MIGRACIONES = { ...CLAVES_CUERPO, ...CLAVES_DATOS, ...CLAVES_MENUS, ...CLAVES_DESPENSA, ...CLAVES_PERIODO };

// Las claves del motor tal como están en el servidor, con su migración de siempre (`null` la que aún no existe). Un JSON
// roto lanza: la descarga falla en vez de salir sin esos datos. Se leen con una **transacción de solo lectura** y no con
// `window.storage.get`: un `getDoc` de un documento que la app ya escucha comparte la vista de esa escucha, y justo
// después de enviar puede no traer aún lo que se acaba de escribir (las escrituras de una transacción no se aplican en
// local; diseño de R4, §3). La transacción siempre lee del servidor (revisión de S1b, ronda 2, N1). Cuesta lo mismo: una
// lectura por clave.
// Cada clave se lee como la lee el motor (`leerDocumento`, logica/sincro-operaciones.js): así un menú dañado, que la app
// ignora (`siIlegible`), no hace fallar toda la descarga (revisión del diseño de S4, M1). Para las demás claves no cambia
// nada: un JSON roto sigue lanzando («ilegible») y una versión mayor, también.
async function leerClavesDelServidor(claves) {
  const { leidos } = await window.storage.transaccion(claves, (textos) => ({ escribir: {}, leidos: textos }));
  return claves.map((clave) => (leidos[clave] ? leerDocumento(MIGRACIONES[clave], clave, leidos[clave]) : null));
}

// Los datos principales con las comidas, del servidor (R4, S5b; diseño de S5, §7.2), en **una sola** transacción: data-v1 y los
// meses de comidas que dice (`mesesParaExportar`: de `min(comidasDesde, noviembre de 2026)` al mayor de hoy y `comidasHasta`),
// más los de las comidas que no van a salir. Qué meses hay solo lo sabe data-v1: se leen los que dice lo que se ve y, si el
// del servidor pide otros, se repite con ellos (en la misma transacción que data-v1: una mudanza a la vez no deja nada fuera,
// ni lo mudado sin leer ni leído dos veces). Las comidas de los dos sitios, juntas, en `comidasCompletadas` (`datosConComidas`).
// `null` si la cuenta no tiene data-v1.
const MIGRACION_MES_COMIDAS = PATRONES_COMIDAS[0].def;
const unirMeses = (a, b) => [...new Set([...a, ...b])].sort();
async function leerDatosDelServidor(cambiosSinGuardar) {
  const hoy = fechaLocal(Date.now());
  const extra = [...new Set((cambiosSinGuardar || []).map((e) => mesDeFechaComida(e && e.args && e.args.fecha)).filter(Boolean))];
  const vista = window.motor && typeof window.motor.valor === "function" ? window.motor.valor(CLAVE_DATOS) : null;
  let meses = unirMeses(mesesParaExportar(vista || null, hoy), extra);
  for (let vez = 0; vez < 3; vez++) {
    const claves = [CLAVE_DATOS, ...meses.map(claveMesComidas)];
    const { leidos } = await window.storage.transaccion(claves, (textos) => ({ escribir: {}, leidos: textos }));
    const datos = leidos[CLAVE_DATOS] ? leerDocumento(MIGRACIONES[CLAVE_DATOS], CLAVE_DATOS, leidos[CLAVE_DATOS]) : null;
    const faltan = unirMeses(mesesParaExportar(datos, hoy), extra).filter((m) => !meses.includes(m));
    if (!faltan.length) {
      const docs = meses.map((m) => {
        const clave = claveMesComidas(m);
        return leidos[clave] ? leerDocumento(MIGRACION_MES_COMIDAS, clave, leidos[clave]) : null;
      }).filter(Boolean);
      return datosConComidas(datos, docs, Date.now());
    }
    meses = unirMeses(meses, faltan);
  }
  throw new Error("No se han podido leer juntos data-v1 y sus meses de comidas");
}

// El entreno, del servidor (R4, S3b; diseño de S3, §5), con la migración del motor de cada clave (a los meses hay que pasarles
// la clave). Los meses que hay solo los sabe el índice: se lee el índice con el mes actual y los de los entrenos que no van a
// salir y, si el índice trae meses que no se han leído, se repite con ellos (en la misma transacción que el índice, para que
// un mes creado entretanto por otro aparato no se quede fuera). `enCurso` es la sesión del borrador, como antes (no el
// envoltorio), salvo que ya esté en su mes (la pudo volver a subir una copia de antes del motor).
const migracionEntreno = (clave) => CLAVES_ENTRENO[clave] || (PATRONES_ENTRENO.find((p) => p.patron.test(clave)) || {}).def;
async function leerEntrenoDelServidor(cambiosSinGuardar) {
  const terminadas = [];
  const ids = new Set();
  for (const e of cambiosSinGuardar || []) {
    const s = e && e.op === "terminarSesion" && e.args && e.args.sesion;
    if (s && s.id && !ids.has(s.id)) {
      ids.add(s.id);
      terminadas.push(s);
    }
  }
  let meses = [...new Set([fechaLocal(Date.now()).slice(0, 7), ...terminadas.map((s) => mesDe(s.inicio))])].sort();
  for (let i = 0; i < 3; i++) {
    const claves = [CLAVE_CATALOGO, CLAVE_BORRADOR, CLAVE_INDICE, ...meses.map(claveMes)];
    const { leidos } = await window.storage.transaccion(claves, (textos) => ({ escribir: {}, leidos: textos }));
    const leer = (clave) => (leidos[clave] ? migracionEntreno(clave).migrar(JSON.parse(leidos[clave]), clave) : null);
    const faltan = mesesDelIndice(leer(CLAVE_INDICE)).filter((m) => !meses.includes(m));
    if (faltan.length) {
      meses = [...meses, ...faltan].sort();
      continue;
    }
    const docs = meses.map((m) => leer(claveMes(m))).filter(Boolean);
    const borrador = leer(CLAVE_BORRADOR);
    let enCurso = (borrador && borrador.sesion) || null;
    if (enCurso && docs.some((d) => (d.sesiones || []).some((x) => x && x.id === enCurso.id))) enCurso = null;
    return { catalogo: leer(CLAVE_CATALOGO) || migrarCatalogo(null).valor, meses: docs, cola: terminadas, enCurso };
  }
  throw new Error("El índice del entreno no deja de cambiar");
}

// Las copias del entreno de antes de S3b que siguen en el aparato sin estar en la cola del motor (`copiasViejasSinPasar`,
// logica/entreno-operaciones.js): sobre todo, una sesión con fecha imposible, que no se puede pasar (revisión de S3b, C1).
// No están en la cuenta y cerrar sesión las borra, y la ventana de cerrar sesión aconseja descargar antes los datos: van
// aparte, como cualquier cambio sin guardar, con el motivo `copiaVieja`. No pasan por `leerEntrenoDelServidor`: su mes puede
// no tener clave que leer.
function copiasViejasDelEntreno(motor) {
  if (!window.cuentaId) return [];
  const e = motor.entradas();
  let copias;
  try {
    copias = leerCopiasViejasEntreno(localStorage, window.cuentaId);
  } catch (err) {
    return []; // sin localStorage no hay copias
  }
  return copiasViejasSinPasar(copias, [...e.guardadas, ...e.soloEnMemoria]).map((c) => ({ op: c.op, args: { sesion: c.sesion }, motivo: "copiaVieja" }));
}

// Igual que la descarga de «Compartir» (ui/comun/compartir.jsx): un enlace temporal. La URL se libera un poco
// después, no al instante: algunos navegadores cancelan la descarga si se revoca justo tras el clic.
function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Lo que quede del período en este aparato sin subir, solo si tiene días. Estricto: una copia de una versión más nueva de la app (R12)
// hace fallar la descarga en vez de salir vacía.
function copiaDelAparato() {
  const copia = leerCopiaPeriodo({ estricto: true });
  if (!copia || !(copia.regla.length + copia.relaciones.length)) return null;
  return { regla: copia.regla, relaciones: copia.relaciones };
}

// Todo se lee del servidor (desde S4b, también la despensa: ningún hook hace falta). Devuelve { nombre } si se ha descargado.
// Lanza un error con `lectura: true` si no se ha podido leer algo (normalmente, sin conexión); cualquier otro error, tal cual.
export async function descargarTodosMisDatos(idioma) {
  let entreno;
  let cuenta;
  let datos;
  let diario;
  let favoritos;
  let periodo;
  let menus;
  let despensa;
  let cambiosSinGuardar;
  try {
    const motor = window.motor;
    if (!motor) throw new Error("Sin el motor de sincronización no se sabe qué hay sin guardar");
    await motor.esperarEnvio();
    const delMotorSinGuardar = motor.sinGuardar();
    let delMotor;
    [entreno, cuenta, datos, delMotor] = await Promise.all([
      leerEntrenoDelServidor(delMotorSinGuardar), window.leerCuentaParaExportar(), leerDatosDelServidor(delMotorSinGuardar),
      leerClavesDelServidor([CLAVE_DIARIO, CLAVE_FAVORITOS, MENUS.completo.menu, MENUS.completo.historial, MENUS.simple.menu, MENUS.simple.historial, CLAVE_DESPENSA, CLAVE_PERIODO]),
    ]);
    let completo, historialCompleto, simple, historialSimple, guardada;
    [diario, favoritos, completo, historialCompleto, simple, historialSimple, guardada, periodo] = delMotor;
    despensa = despensaParaExportar(guardada);
    menus = { completo: menuParaExportar(completo, historialCompleto), simple: menuParaExportar(simple, historialSimple) };
    cambiosSinGuardar = [...delMotorSinGuardar, ...copiasViejasDelEntreno(motor)];
  } catch (e) {
    console.warn("Descargar mis datos: no se ha podido leer todo:", (e && (e.code || e.message)) || e);
    const error = new Error("lectura");
    error.lectura = true;
    throw error;
  }

  const ahora = Date.now();
  const exportacion = construirExportacion({
    ahora,
    zonaHoraria: zonaDelAparato(),
    idioma,
    cuenta,
    datos,
    menus,
    despensa,
    entreno,
    cuerpo: { diario, favoritos, periodo },
    copiaPeriodo: copiaDelAparato(),
    cambiosSinGuardar,
  });
  const archivos = archivosExportacion(exportacion, idioma);
  const zip = crearZip(archivos, new Date(ahora));

  // Se relee el ZIP (cada CRC-32) y se compara con lo que se quería meter: si algo no cuadra, no se entrega.
  const releido = leerZip(zip);
  const esperados = archivos.map((a) => a.nombre).join("|");
  if (releido.map((a) => a.nombre).join("|") !== esperados) throw new Error("El ZIP no contiene lo que debería.");
  const json = new TextDecoder().decode(releido.find((a) => a.nombre === "datos.json").contenido);
  if (json !== archivos.find((a) => a.nombre === "datos.json").contenido) throw new Error("El JSON del ZIP no coincide.");

  const nombre = nombreArchivoExportacion(ahora);
  descargar(new Blob([zip], { type: "application/zip" }), nombre);
  return { nombre };
}
