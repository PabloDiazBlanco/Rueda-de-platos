// ---------- Versiones de lo guardado: que una copia vieja de la app no estropee datos nuevos ----------
// Módulo de lógica pura (sin JSX, sin React, sin Firebase). Auditoría de datos de noviembre de 2026, R12 y el
// primer paso de R13 (punto 16 del plan de trabajo, local/auditoria-2026-11/).
//
// El problema, con la analogía de siempre: un Word antiguo abre un documento hecho con un Word nuevo y, al
// guardar, pierde lo que no entiende. En la app pasaba lo mismo, y sin que nadie pulsara «guardar»: al cargar,
// cada clave pasa por su migración y, si la migración «arregla» algo, el hook la reescribe en ese momento. Una
// migración que encontraba `version: 2` la tomaba por rara, le ponía `version: 1` y la reescribía (las del
// entreno, la despensa, sueño y pasos...), y algunas tiraban además los campos que no conocían. Una copia de la
// app sin actualizar (una pestaña o una PWA que se quedó abierta en segundo plano, o un «volver atrás» del código)
// bastaba para deshacer en la nube lo que hubiera escrito una versión más nueva.
//
// La regla: **una copia de la app nunca escribe encima de datos de una versión mayor que la que conoce**. Si al
// leer cualquier clave de la cuenta encuentra una `version` mayor que la suya, deja de guardar **todo** (no solo
// esa clave: los datos de una cuenta dependen unos de otros, como la despensa del menú confirmado) y la app enseña
// «Actualiza FoodDraft» (ActualizaApp, ui/comun/error-carga.jsx). Leer sigue permitido: leer no estropea nada.
// Bloquear la app entera, y no solo dejar de guardar esa parte, es decisión de Pablo (17-nov-2026): una app que se
// deja usar pero no guarda acaba en «lo apunté y no está», que es peor que un aviso claro.
//
// Dónde se aplica, en dos capas:
// 1. **`protegerVersiones`**, que envuelve window.storage al iniciar sesión (auth-bootstrap.jsx). Es la que manda:
//    todas las lecturas y escrituras de las claves de la cuenta pasan por ahí, también las que el entreno hace a
//    mitad de uso (un mes, el índice), y **ninguna clave se escribe sin haberla leído antes en esta sesión**: si un
//    hook va a guardar una que no ha podido leer (el borrador del entreno, que se sube aunque su lectura fallara sin
//    conexión), se lee primero. Así no depende de que cada hook se acuerde. Además avisa a la app para que enseñe la
//    pantalla de actualizar. No pasan por aquí el buzón de avisos y las firmas de consentimiento (no son claves, y
//    tienen su propia forma en las reglas de Firestore).
// 2. **Las migraciones** de cada clave (`exigirVersionConocida`): si les llega una versión mayor, se niegan a
//    tocarla y lanzan un error, en vez de rebajarla a la suya. No debería llegarles nunca (la capa 1 corta antes),
//    pero así ninguna migración vuelve a «arreglar» a la baja un documento nuevo, venga de donde venga; si alguna
//    vez lo hicieran, useCargaInicial (ui/estado/datos.js) bloquea igual. Lo que solo vive en el aparato (el período,
//    en localStorage, que no pasa por window.storage) lo comprueba además su pantalla antes de escribir
//    (ui/cuerpo/periodo.jsx).
//
// Lo que esta protección **no** cubre (documentacion/datos.md, «Versiones y copias viejas de la app»): una copia
// vieja que leyó los datos antes de que la nueva los cambiara y los guarda desde la memoria. Ese es el caso de dos
// aparatos que se pisan (R4, punto 15 del plan). Y solo protege en las copias que ya la llevan: por eso tiene que
// pasar un tiempo en producción antes de que se suba ninguna versión.
//
// Cómo se lee una `version`:
// - Solo cuenta un número. Sin `version` (los datos principales de antes de R12; los menús, que hoy son una lista
//   suelta) es la versión 1: lo que la app ha guardado siempre.
// - Una `version` que no es un número ("2", null...) no bloquea: no la escribe ninguna versión de la app, así que
//   solo puede ser un dato dañado, y la migración de esa clave la deja como siempre. El peligro de este módulo no
//   es perder datos, sino lo contrario: un fallo que enseñe «Actualiza» a todo el mundo y deje a todas las cuentas
//   sin app. Por eso la regla es estricta: solo bloquea un número mayor que el que se conoce.
//
// **Subir una versión** (cuando cambie la forma de una clave de manera que una copia anterior la estropearía al
// guardarla; añadir un campo que las copias de antes conservan no lo necesita): cámbiala aquí, en VERSIONES (su
// migración la toma de aquí), con su parche de migración y sus casos en validacion/. Antes, comprueba que esta
// protección lleva al menos una semana en producción. Y un cambio así **no se deshace volviendo al código
// anterior**: esa copia vería la versión nueva y se bloquearía sin tener a qué actualizar. Se arregla hacia
// delante, con otra versión nueva.

// La versión que conoce esta copia de la app, por clave. Todas son la 1 (lo que se ha guardado siempre), salvo data-v1, que
// es la 2 desde R4 · S5 (29-nov-2026; la primera que se sube, con la semana de R12 en producción ya pasada), y el diario del
// cuerpo, que lo es desde los cambios de forma de diciembre de 2026 (C4).
export const VERSIONES = Object.freeze({
  datos: 2, //             rueda-de-platos:data-v1 (migrateData, logica/migraciones.js). La 2 (R4, S5): las comidas hechas van a
  //                       su mes (comidas-AAAA-MM-v1, logica/comidas-meses.js); la pone solo la mudanza (pasarComidasAMeses) o una
  //                       cuenta nueva (initialData). Una de la 1 se sigue leyendo y escribiendo en la 1 hasta la mudanza
  menu: 1, //              menu-v1 y menu-simple-v1, el menú en curso (migrarMenu, logica/menu-operaciones.js)
  historial: 1, //         history-v1 y history-simple-v1, los últimos menús generados (migrarHistorial, ídem)
  despensa: 1, //          despensa-v1 (migrarDespensa, logica/despensa.js)
  entrenoCatalogo: 1, //   entreno-catalogo-v1 (migrarCatalogo, logica/entreno-almacen.js)
  entrenoIndice: 1, //     entreno-indice-v1 (migrarIndice; `calculo` va aparte y no bloquea: el índice es una caché)
  entrenoBorrador: 1, //   entreno-borrador-v1 (migrarBorrador)
  entrenoMes: 1, //        entreno-AAAA-MM-v1, un documento por mes (migrarMes)
  comidasMes: 1, //        comidas-AAAA-MM-v1, las comidas hechas de un mes (R4, S5; migrarMesComidas, logica/comidas-meses.js)
  cuerpoDiario: 2, //      cuerpo-diario-v1 (migrarDiario, logica/cuerpo-diario.js). La 2 (C4): el sueño, de 0 a 24 h. Una copia
  //                       de la 1 recorta todas las noches a 3-11 al guardar cualquier cosa. La pone la primera escritura
  informesFavoritos: 1, // informes-favoritos-v1 (migrarFavoritos)
  periodo: 1, //           solo en el aparato, fooddraft:periodo-v1:<uid>, lo que quede de antes de subir a la cuenta
  //                       (migrarPeriodo, logica/periodo.js)
  periodoCuenta: 1, //     periodo-v1, el de la cuenta (migrarPeriodoCuenta, ídem)
  colaSincro: 1, //        solo en el aparato, fooddraft:pendientes:<uid>: la cola del motor de sincronización (R4,
  //                       logica/sincro-cola.js). Guarda cambios aún sin enviar: una copia vieja no la toca si es mayor
});

// Cada clave de la nube con su entrada de VERSIONES. Los nombres no cambian nunca (son los de siempre, con el
// prefijo histórico: ver «Nombre» en CLAUDE.md). Una clave que no está aquí no se comprueba (hoy, solo
// `push-token-v1`, retirada, que ya solo se borra): una clave nueva en la nube tiene que entrar en esta lista, y el
// grupo «Versiones» de validacion/ avisa si en el código aparece una que no está.
const CLAVES = new Map([
  ["rueda-de-platos:data-v1", "datos"],
  ["rueda-de-platos:menu-v1", "menu"],
  ["rueda-de-platos:menu-simple-v1", "menu"],
  ["rueda-de-platos:history-v1", "historial"],
  ["rueda-de-platos:history-simple-v1", "historial"],
  ["rueda-de-platos:despensa-v1", "despensa"],
  ["rueda-de-platos:entreno-catalogo-v1", "entrenoCatalogo"],
  ["rueda-de-platos:entreno-indice-v1", "entrenoIndice"],
  ["rueda-de-platos:entreno-borrador-v1", "entrenoBorrador"],
  ["rueda-de-platos:cuerpo-diario-v1", "cuerpoDiario"],
  ["rueda-de-platos:informes-favoritos-v1", "informesFavoritos"],
  ["rueda-de-platos:periodo-v1", "periodoCuenta"],
]);
// Los meses del entreno se forman con una plantilla (claveMes, logica/entreno-almacen.js), y los de las comidas también (R4,
// S5: claveMesComidas, logica/comidas-meses.js). Por su forma, como las reglas de Firestore.
const MES_ENTRENO = /^rueda-de-platos:entreno-\d{4}-\d{2}-v1$/;
const MES_COMIDAS = /^rueda-de-platos:comidas-\d{4}-\d{2}-v1$/;

// La versión que esta copia conoce de una clave de la nube, o null si no la comprueba.
export function versionConocida(clave) {
  if (typeof clave !== "string") return null;
  if (CLAVES.has(clave)) return VERSIONES[CLAVES.get(clave)];
  if (MES_ENTRENO.test(clave)) return VERSIONES.entrenoMes;
  if (MES_COMIDAS.test(clave)) return VERSIONES.comidasMes;
  return null;
}

// La `version` que lleva lo guardado (ya leído como JSON), o null si no lleva una que sea un número: una lista
// suelta (los menús), un documento sin el campo (data-v1 de antes) o un valor dañado. null cuenta como la 1.
export function versionGuardada(valor) {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const v = valor.version;
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

// ¿Lo guardado es de una versión mayor que `conocida`? Solo con un número estrictamente mayor (arriba, por qué).
export function esVersionMayor(valor, conocida) {
  if (typeof conocida !== "number" || !Number.isFinite(conocida)) return false;
  const v = versionGuardada(valor);
  return v !== null && v > conocida;
}

// El error de «datos de una versión más nueva»: lo lanzan la lectura protegida y las migraciones. Lleva
// `versionMayor = true` y lo encontrado (`{ clave, guardada, conocida }`) para quien lo recoja.
export function errorVersionMayor(info) {
  const datos = { clave: (info && info.clave) || null, guardada: info ? info.guardada : null, conocida: info ? info.conocida : null };
  const e = new Error(`Datos guardados por una versión más nueva de la app (${datos.clave}: versión ${datos.guardada}; esta copia conoce la ${datos.conocida}). No se escribe nada.`);
  e.versionMayor = true;
  e.info = datos;
  return e;
}

// Para las migraciones (capa 2): lanza errorVersionMayor si `guardado` es de una versión mayor que `conocida`; si
// no, no hace nada. `clave` solo sirve para el mensaje.
export function exigirVersionConocida(guardado, conocida, clave) {
  if (esVersionMayor(guardado, conocida)) throw errorVersionMayor({ clave, guardada: versionGuardada(guardado), conocida });
}

// Lo que `protegerVersiones` mira en cada lectura: null si se puede seguir, o lo encontrado. Un texto que no es
// JSON se deja pasar tal cual: es un documento ilegible, no de otra versión, y lo decide su hook (como siempre).
// Un texto sin `"version"` no puede llevar el campo (JSON.stringify nunca lo escribe de otra forma): no se lee dos
// veces (el hook lo vuelve a leer), que en los datos principales, de cientos de KB, son unos milisegundos más.
// `conocidaDe` (opcional) es la versión que conoce esta copia de cada clave: por defecto, la de VERSIONES. Solo la cambian
// las pruebas (validacion/), para montar un aparato que hace de copia de antes (R4, S5b: una que conoce la 1 de data-v1).
export function revisarLectura(clave, texto, conocidaDe = versionConocida) {
  const conocida = conocidaDe(clave);
  if (conocida === null || typeof texto !== "string" || !texto.includes('"version"')) return null;
  let valor;
  try {
    valor = JSON.parse(texto);
  } catch (e) {
    return null;
  }
  if (!esVersionMayor(valor, conocida)) return null;
  return { clave, guardada: versionGuardada(valor), conocida };
}

// El aviso que se manda a la app (window) al encontrar datos de una versión mayor: lo escucha useVersionMayor
// (ui/estado/datos.js), que cambia la app entera por la pantalla de actualizar.
export const EVENTO_VERSION_MAYOR = "fooddraft:version-mayor";

// Capa 1: envuelve un almacén con la forma de window.storage (`get`, `set`, `delete`, que devuelven promesas) y
// devuelve otro igual que, en cuanto una lectura encuentra datos de una versión mayor:
// - esa lectura falla con errorVersionMayor (para su hook es «no se ha podido leer»: no sigue con datos vacíos ni
//   escribe nada, que es justo lo que ya hacían todos ante una lectura fallida);
// - desde ese momento, **toda** escritura y todo borrado fallan, de cualquier clave, también los guardados con
//   retardo que ya estaban programados (lo que ya había salido antes de detectarlo, llega: era de la versión de
//   siempre);
// - se llama una sola vez a `alDetectar(info)`, para que la app enseñe la pantalla de actualizar.
// **Leer antes de escribir**: una clave comprobada (las de VERSIONES) no se escribe ni se borra sin haberla leído
// bien en esta sesión. Casi todos los hooks ya lo hacen (no guardan lo que no han podido leer), pero el borrador del
// entreno se sube aunque su lectura fallara (sin conexión en el gimnasio, el entreno sigue), y así una copia vieja
// lo escribía encima de uno de una versión mayor sin haberlo visto nunca (revisión de R12, ronda 1, I1). Ahora esa
// primera escritura lee antes: si encuentra una versión mayor, bloquea; si no se puede leer (sin conexión), la
// escritura falla, que para el borrador es lo mismo que ya pasaba sin conexión (se queda «pendiente» en el aparato).
// Cuesta una lectura de más solo en ese caso: lo leído al cargar ya cuenta, también un «no existe».
// Las lecturas siguen funcionando. `versionMayor()` dice lo encontrado (o null) y `bloquearPorVersion(info)` bloquea
// desde fuera (lo usan el período, que vive en localStorage y no pasa por aquí, y useCargaInicial y el entreno si una
// migración lo detecta). El bloqueo dura lo que dura esta sesión: al recargar (con la versión nueva de la app) se
// vuelve a empezar. Las funciones no usan `this`, así que se pueden copiar con `{ ...almacen }` (como hace «Eliminar
// cuenta» en auth-bootstrap.jsx).
// `pausarEscrituras(motivo)` / `reanudarEscrituras()`: lo usa «Eliminar cuenta» mientras la función borra. Cambiar
// window.storage por una copia que no escribe no basta: una escritura que ya estaba esperando su lectura previa usa
// este almacén por dentro y saldría después, quizá tras el último borrado del servidor, y volvería a crear un
// documento en una cuenta borrada (revisión de R12, ronda 2, R2-2). Con la pausa, se para al volver de esa lectura. El
// error de la pausa lleva `pausa = true`, para que el motor de sincronización no lo tome por un fallo de sus operaciones.
//
// Desde R4 (el motor de sincronización, logica/sincro-motor.js), el almacén tiene dos cosas más, y las dos pasan por
// aquí (diseño, local/auditoria-2026-11/13-r4-diseno-sincronizacion.md, §5.5, §5.7 y §5.8):
// - `transaccion(claves, fn)`: lee las claves en el servidor y llama a `fn(leidos)` (`{ clave: texto | null }`), que
//   devuelve `{ escribir: { clave: texto }, ... }`; lo escrito sale solo si nada ha cambiado entretanto (si no, Firestore
//   vuelve a leer y repite `fn`, hasta 5 veces). Aquí, **en cada intento y justo después de leer**, se mira la versión de
//   cada clave (una mayor bloquea y no escribe nada) y la pausa de «Eliminar cuenta» (si no, una transacción en marcha
//   confirmaría después del borrado y volvería a crear documentos). Como lee justo antes de escribir, la regla de «leer
//   antes de escribir» se cumple sola;
// - `escuchar(clave, alFoto, alError)`: la escucha en vivo. Cada foto se mira antes de dársela al motor: una versión
//   mayor bloquea en ese momento, antes de escribir nada (cierra el hueco de «Lo que no cubre» de documentacion/datos.md
//   para las claves que lleve el motor).
export function protegerVersiones(almacen, alDetectar = () => {}, { versionConocida: conocidaDe = versionConocida } = {}) {
  let bloqueo = null;
  let pausa = null;
  const leidas = new Set();
  const bloquear = (info) => {
    if (bloqueo) return;
    bloqueo = { clave: (info && info.clave) || null, guardada: info ? info.guardada : null, conocida: info ? info.conocida : null };
    try {
      alDetectar({ ...bloqueo });
    } catch (e) {
      // Quien avisa no puede romper la lectura: el bloqueo ya está puesto.
    }
  };
  async function get(clave, ...resto) {
    const res = await almacen.get(clave, ...resto);
    const info = revisarLectura(clave, res && res.value, conocidaDe);
    if (info) {
      bloquear(info);
      throw errorVersionMayor(info);
    }
    leidas.add(clave);
    return res;
  }
  // Antes de escribir o borrar: nada si ya hay bloqueo (o pausa), y una clave comprobada que aún no se ha leído se lee
  // primero (puede bloquear, o fallar sin conexión). Mientras esa lectura previa está en marcha (`enCurso`), toda
  // escritura de la misma clave la espera, **también si entretanto otra lectura la ha dado por leída** (la del propio
  // hook, al pulsar «Reintentar»): si la segunda saliera sin esperar, se adelantaría a la primera y el borrador más
  // viejo acabaría encima del nuevo (revisión de R12, ronda 2, R2-1). Esperando todas a la misma, salen en el orden en
  // que se pidieron. Si esa lectura previa falla por la red pero la clave ya se ha leído bien por otro lado, se sigue
  // (lo que había que comprobar ya está comprobado). Después se vuelven a mirar el bloqueo y la pausa, por si llegaron
  // mientras tanto.
  const enCurso = new Map();
  const comprobarQueSePuede = () => {
    if (bloqueo) throw errorVersionMayor(bloqueo);
    if (pausa) {
      const e = new Error(pausa);
      e.pausa = true;
      throw e;
    }
  };
  async function antesDeEscribir(clave) {
    comprobarQueSePuede();
    if (conocidaDe(clave) !== null && (enCurso.has(clave) || !leidas.has(clave))) {
      if (!enCurso.has(clave)) enCurso.set(clave, get(clave).finally(() => enCurso.delete(clave)));
      try {
        await enCurso.get(clave);
      } catch (e) {
        if (e && e.versionMayor) throw e;
        if (!leidas.has(clave)) throw e;
      }
    }
    comprobarQueSePuede();
  }
  return {
    get,
    async set(clave, ...resto) {
      await antesDeEscribir(clave);
      return almacen.set(clave, ...resto);
    },
    async delete(clave, ...resto) {
      await antesDeEscribir(clave);
      return almacen.delete(clave, ...resto);
    },
    async transaccion(claves, fn, ...resto) {
      if (typeof almacen.transaccion !== "function") throw new Error("Este almacén no hace transacciones");
      comprobarQueSePuede();
      const r = await almacen.transaccion(claves, (leidos) => {
        for (const clave of claves) {
          const info = revisarLectura(clave, leidos ? leidos[clave] : null, conocidaDe);
          if (info) {
            bloquear(info);
            throw errorVersionMayor(info);
          }
        }
        comprobarQueSePuede();
        return fn(leidos);
      }, ...resto);
      claves.forEach((c) => leidas.add(c));
      return r;
    },
    escuchar(clave, alFoto, alError = () => {}) {
      if (typeof almacen.escuchar !== "function") throw new Error("Este almacén no escucha");
      return almacen.escuchar(clave, (foto) => {
        const info = revisarLectura(clave, foto && foto.texto, conocidaDe);
        if (info) {
          bloquear(info);
          alError(errorVersionMayor(info));
          return;
        }
        alFoto(foto);
      }, alError);
    },
    versionMayor: () => (bloqueo ? { ...bloqueo } : null),
    bloquearPorVersion: (info) => bloquear(info || {}),
    pausarEscrituras: (motivo) => { pausa = motivo || "Escrituras en pausa"; },
    reanudarEscrituras: () => { pausa = null; },
  };
}

// ---------- Los menús, con y sin sobre (R13, primer paso) ----------
// El menú en curso y el historial se han guardado siempre como una **lista suelta** (de huecos, y de
// `{ id, generatedAt, slots }`), y una lista no puede llevar `version`. Para ponérsela hay que meterla en un sobre:
// `{ version: 1, slots: [...] }` el menú y `{ version: 1, lista: [...] }` el historial. Pero la app que tienen hoy
// los móviles no sabría abrir ese sobre (le llegaría un objeto donde espera una lista), así que va en dos pasos:
// 1. (ahora) la app aprende a leer los dos formatos, y sigue guardando la lista suelta de siempre;
// 2. (cuando esto lleve un tiempo en producción, con el primer cambio de forma de los menús) empieza a guardar el
//    sobre. Su `version` será la 1 **solo si el sobre no lleva nada más que `version` y `slots` (o `lista`)**: estas
//    copias lo entienden entero y no hay por qué bloquearlas. Pero guardan la lista suelta, así que cualquier otro
//    campo del sobre lo borrarían sin bloquearse: un sobre con algo más tiene
//    que ser ya la versión 2. Lo de dentro de cada hueco y de cada entrada del historial sí lo conservan: por eso la
//    fecha del menú (`inicio`, logica/menu-fechas.js) va en su entrada, y no ha hecho falta el sobre.
// Como cuando sale un formato de archivo nuevo: primero todos los programas aprenden a abrirlo, y solo después se
// empieza a guardar en él. Una versión mayor la para antes protegerVersiones; estas funciones solo leen la forma.
// Desde R4 (S4a) los menús van por el motor de sincronización y los lee su migración (`migrarMenu` y `migrarHistorial`,
// logica/menu-operaciones.js), que entiende las dos formas igual que estas y sigue guardando la lista suelta; estas dos se
// quedan para los casos de validacion/ (grupo «Versiones»).

// La lista de huecos del menú guardado (ya leído como JSON), o null si no tiene ninguna de las dos formas (se
// ignora, como un menú ilegible: no hay nada que proteger en él).
export function leerMenuGuardado(valor) {
  if (Array.isArray(valor)) return valor;
  if (valor && typeof valor === "object" && Array.isArray(valor.slots)) return valor.slots;
  return null;
}

// La lista del historial guardado, o null si no tiene ninguna de las dos formas.
export function leerHistorialGuardado(valor) {
  if (Array.isArray(valor)) return valor;
  if (valor && typeof valor === "object" && Array.isArray(valor.lista)) return valor.lista;
  return null;
}
