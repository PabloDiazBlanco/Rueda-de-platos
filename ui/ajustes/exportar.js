// ---------- ui/ajustes/exportar.js ----------
// «Descargar mis datos» (Ajustes → Privacidad; auditoría de noviembre de 2026, etapa 4, punto 12b): reúne todo lo de
// la cuenta, lo pasa por logica/exportacion.js, lo empaqueta en un ZIP (logica/zip.js) y lo descarga. Es el **único**
// sitio de la app desde el que se descargan los datos: antes había un botón en Ajustes que solo bajaba los datos
// principales (`data-v1`) y dos en los ajustes del entreno (CSV y JSON de los entrenos); los tres se quitaron para no
// tener copias parciales que parecen completas.
//
// De dónde sale cada cosa:
// - Lo que la app ya tiene cargado en sus hooks (menús, despensa, catálogo y cola del entreno): es lo mismo que se ve en
//   pantalla, ya migrado. La app solo enseña sus pantallas si todo eso se leyó bien al abrir (`useCargaInicial`), así que
//   aquí no hay un «a medias».
// - Los meses del entreno, que se leen bajo demanda: `cargarTodosLosMeses`, que lanza si alguno no se puede leer.
// - La ficha de la cuenta, las firmas, el buzón y lo de Authentication: `window.leerCuentaParaExportar`
//   (auth-bootstrap.jsx), leídos del servidor en el momento.
// - El período, del aparato (`leerPeriodoLocal`, ui/cuerpo/periodo.jsx): nunca sube a la nube.
// - **Lo que va por el motor de sincronización** (R4, subtarea S1b; diseño §5.11): antes de nada se envía lo que esté
//   esperando en la cola del aparato y se espera a que salga (`motor.esperarEnvio`), para no exportar como guardado algo
//   que aún no lo está. Si no sale (sin conexión), la descarga falla como cualquier otra lectura. Después, sus claves (los
//   datos principales desde S2b; el sueño, los pasos y las estrellas desde S1b) **se leen del servidor**, no de lo que
//   enseña la pantalla: así sale exactamente lo
//   que hay en la cuenta, también si durante la espera el servidor rechazó un cambio o lo superó otro aparato (revisión
//   de S1b, M6). Los cambios que **no van a salir** (apartados, de una versión más nueva de la app, o todos si el envío
//   está parado por un ritmo anormal) no la bloquean, porque la descarga es un derecho y no puede depender de un fallo
//   interno: van aparte, en `soloEsteAparato.cambiosSinGuardar` (`motor.sinGuardar`).
// Si cualquiera de las lecturas falla, no se descarga nada (una copia incompleta presentada como completa es peor que
// un error) y la pantalla lo dice. Antes de entregar el ZIP se relee entero y se comprueba (`leerZip`).
import { construirExportacion, archivosExportacion, nombreArchivoExportacion } from "exportacion";
import { crearZip, leerZip } from "zip";
import { CLAVE_DIARIO, CLAVE_FAVORITOS, CLAVES_CUERPO } from "cuerpo-diario";
import { CLAVE_DATOS, CLAVES_DATOS } from "datos-operaciones";
import { leerPeriodoLocal } from "../cuerpo/periodo.jsx";

// Las claves del motor que se exportan, con la migración que les aplica el motor (la de los datos principales también pone
// los ids que falten, derivados del contenido: los mismos que se ven en pantalla).
const MIGRACIONES = { ...CLAVES_CUERPO, ...CLAVES_DATOS };

// Las claves del motor tal como están en el servidor, con su migración de siempre (`null` la que aún no existe). Un JSON
// roto lanza: la descarga falla en vez de salir sin esos datos. Se leen con una **transacción de solo lectura** y no con
// `window.storage.get`: un `getDoc` de un documento que la app ya escucha comparte la vista de esa escucha, y justo
// después de enviar puede no traer aún lo que se acaba de escribir (las escrituras de una transacción no se aplican en
// local; diseño de R4, §3). La transacción siempre lee del servidor (revisión de S1b, ronda 2, N1). Cuesta lo mismo: una
// lectura por clave.
async function leerClavesDelServidor(claves) {
  const { leidos } = await window.storage.transaccion(claves, (textos) => ({ escribir: {}, leidos: textos }));
  return claves.map((clave) => (leidos[clave] ? MIGRACIONES[clave].migrar(JSON.parse(leidos[clave])) : null));
}

function zonaHorariaDelAparato() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch (e) {
    return null;
  }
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

// `fuentes`: { menuCompleto, menuSimple, despensa, entreno } (los hooks de ui/estado/, como llegan a las pantallas; los de
// los datos principales y Cuerpo no hacen falta: sus claves se leen del servidor). Devuelve { nombre } si se ha
// descargado. Lanza un error con `lectura: true` si no se ha podido leer algo (normalmente, sin conexión); cualquier otro
// error, tal cual.
export async function descargarTodosMisDatos({ menuCompleto, menuSimple, despensa, entreno }, idioma) {
  let meses;
  let cuenta;
  let datos;
  let diario;
  let favoritos;
  let cambiosSinGuardar = [];
  try {
    const motor = window.motor;
    if (!motor) throw new Error("Sin el motor de sincronización no se sabe qué hay sin guardar");
    await motor.esperarEnvio();
    cambiosSinGuardar = motor.sinGuardar();
    let delMotor;
    [meses, cuenta, delMotor] = await Promise.all([
      entreno.cargarTodosLosMeses(), window.leerCuentaParaExportar(), leerClavesDelServidor([CLAVE_DATOS, CLAVE_DIARIO, CLAVE_FAVORITOS]),
    ]);
    [datos, diario, favoritos] = delMotor;
  } catch (e) {
    console.warn("Descargar mis datos: no se ha podido leer todo:", (e && (e.code || e.message)) || e);
    const error = new Error("lectura");
    error.lectura = true;
    throw error;
  }

  const ahora = Date.now();
  const exportacion = construirExportacion({
    ahora,
    zonaHoraria: zonaHorariaDelAparato(),
    idioma,
    cuenta,
    datos,
    menus: {
      completo: { menu: menuCompleto.menu, historial: menuCompleto.historial },
      simple: { menu: menuSimple.menu, historial: menuSimple.historial },
    },
    despensa: despensa.despensa,
    entreno: { catalogo: entreno.catalogo, meses, cola: entreno.cola, enCurso: entreno.borrador },
    cuerpo: { diario, favoritos },
    // Estricto: un período de una versión más nueva de la app (R12) hace fallar la descarga en vez de salir vacío.
    periodo: leerPeriodoLocal({ estricto: true }),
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
