// ---------- logica/buzon-avisos.js ----------
// Buzón de avisos (auditoría de noviembre de 2026, R8 y R17): las decisiones, sin tocar Firebase, sobre lo que hace
// la app con `users/{uid}/avisos/push`, el documento que leen las funciones de notificaciones
// (`sendWeighInReminders`, `sendDefrostReminders`) para saber a quién avisar, en qué idioma y a qué aparatos.
// Lo que toca Firebase (pedir el token, escribir, borrar) vive en auth-bootstrap.jsx (`window.sincronizarBuzonAvisos`,
// `window.disablePushNotifications`, `window.signOutUser`) y se limita a hacer lo que se decide aquí. Así lo
// delicado, que es dónde estaban los fallos de la revisión independiente (F1-F4), se prueba en validacion/ sin red.
//
// Por qué existe: antes las funciones descubrían a quién avisar leyendo todos los documentos de todas las
// cuentas dos veces al día (coste que crece con los datos de todo el mundo y datos de salud leídos sin
// necesidad), y cada cuenta guardaba un solo token, así que activar los avisos en un aparato los quitaba sin
// decir nada del anterior. La forma del documento y sus límites están en firestore.rules.
//
// La «firma» (`localStorage`, `fooddraft:buzon-avisos:<uid>`): lo que este aparato dejó escrito la última vez en
// el buzón de una cuenta, `{ token, idioma, pesaje, descongelar, pesoVecesSemana, pesoPausado, ultimaPesada, dia }`.
// `token` es `null` cuando escribió sin token (aparato sin permiso de notificaciones, F4). Sirve para tres cosas:
// 1. No reescribir el buzón cada vez que se abre la app: basta con una vez al día o cuando algo cambia.
// 2. Saber qué token quitar de la lista cuando el navegador lo renueva o se cierra la sesión.
// 3. Como «tarea pendiente»: solo se borra cuando el servidor confirma que el buzón se ha borrado. Si sigue ahí sin
//    ningún aviso activado, aquel borrado no llegó y se repite (F1).
import { fechaISO, PESO_FRECUENCIAS } from "peso";
import { posicionDelDiaPedido } from "menu-fechas";

// El mismo tope que firestore.rules (`datos.tokens.size() <= 10`): un móvil, un ordenador, una tableta y los
// tokens que el navegador renueva entre medias caben de sobra. Si cambia uno, cambia el otro (una prueba de las
// reglas lee este número de aquí).
export const MAX_DISPOSITIVOS = 10;

// ---------- Claves del aparato (`localStorage`) ----------
// Las dos de cada cuenta llevan el uid al final, como el resto de comodidades del dispositivo atadas a una cuenta:
// «Eliminar cuenta» las limpia con las demás (limpiarDispositivoDeLaCuenta, auth-bootstrap.jsx, borra las
// `fooddraft:…:<uid>`). La de estrenar token es del navegador, no de una cuenta: no lleva uid a propósito, porque
// la tiene que leer la cuenta que entre después, sea cual sea.
export const claveFirmaBuzon = (uid) => `fooddraft:buzon-avisos:${uid}`;
// Marca de la limpieza del token de antes (`rueda-de-platos:push-token-v1`): ya borrado en esta cuenta desde este
// aparato. Sin ella se borraría en cada apertura, y borrar cuesta una escritura aunque el documento no exista.
export const claveTokenDeAntesBorrado = (uid) => `fooddraft:push-token-v1-borrado:${uid}`;
// Puesta al cerrar sesión (F2): «este navegador tiene que estrenar token antes de volver a usar los avisos».
export const CLAVE_ESTRENAR_TOKEN = "fooddraft:avisos-estrenar-token";

// ¿Quiere la cuenta algún aviso? Los dos interruptores de Ajustes son de la cuenta (`perfil.notificacionesPush`
// para el pesaje y `perfil.avisoDescongelar`): sin ninguno no hace falta buzón.
export function quiereAvisos({ pesaje, descongelar }) {
  return !!(pesaje || descongelar);
}

// En qué situación está este aparato con las notificaciones, a partir de lo que dice el navegador
// (`Notification.permission`): «concedido» (puede recibirlas), «bloqueado» (el navegador las tiene denegadas: la
// app ya no puede volver a preguntar, solo la persona desde los ajustes del navegador), «sin-pedir» (aún no se ha
// preguntado, o se cerró la pregunta sin contestar) o «sin-soporte» (navegador sin notificaciones push, como Safari
// en el iPhone sin instalar la app). Un valor que el navegador invente en el futuro cuenta como «sin-pedir»: lo
// peor que pasa es ofrecer el botón y que el navegador conteste.
export function estadoDelPermiso({ soporta, permiso }) {
  if (!soporta) return "sin-soporte";
  if (permiso === "granted") return "concedido";
  if (permiso === "denied") return "bloqueado";
  return "sin-pedir";
}

// F3: qué decir en Ajustes sobre este aparato. Los interruptores son de la cuenta, así que en un aparato que nunca
// dio el permiso Ajustes dice «activado» aunque ahí no llegue nada. Antes la única salida era apagar y encender,
// y eso borraba el buzón entero (con un solo aviso activado) y dejaba sin avisos a los demás aparatos.
// - `"recibir"`: hay algún aviso y este aparato aún no ha dado el permiso → «En este aparato no te llegan» con la
//   fila «Recibir los avisos aquí», que pide el permiso y apunta el aparato sin tocar los interruptores.
// - `"bloqueado"`: el navegador los tiene bloqueados → se explica cómo desbloquearlos (un botón no serviría:
//   el navegador ya no deja preguntar).
// - `null`: sin avisos, con el permiso ya concedido o sin soporte (no hay nada que ofrecer).
export function avisoEsteAparato({ quiere, estado }) {
  if (!quiere) return null;
  if (estado === "sin-pedir") return "recibir";
  if (estado === "bloqueado") return "bloqueado";
  return null;
}

// ---------- Lo justo del seguimiento de peso (tanda B, M2) ----------
// El recordatorio de pesaje (functions/sendWeighInReminders.js) solo avisa a quien hoy le toca pesarse y aún no lo
// ha hecho. Para saberlo abría cada mañana `data-v1` entero (hasta 1 MiB: perfil, catálogo, historial de peso,
// comidas hechas...) de cada cuenta con el recordatorio activado, también los días en que no le tocaba. Con estos
// tres datos en el buzón decide sin abrirlo:
// - `pesoVecesSemana`: 2 o 3 pesadas a la semana (qué días toca), o `null` si no hay seguimiento de peso.
// - `pesoPausado`: si el ciclo está en pausa (viaje, enfermedad...): entonces no se avisa.
// - `ultimaPesada`: la fecha (`AAAA-MM-DD`) de la última pesada del ciclo actual, o `null`. La función solo mira si
//   es la de hoy («ya se ha pesado»).
// **Nunca el peso**: solo cuándo, no cuánto (las reglas tampoco lo dejarían guardar). Es exactamente lo que miraba
// la función en `data-v1`, ni un dato más: la misma regla de días (esDiaSugeridoPeso), la misma pausa (una sin
// `fin`) y la misma pesada de hoy (alguna entrada con esa fecha; la más reciente es la de hoy si la hay). La app
// guarda cada pesada con la fecha del día en que se hace, así que no debería haber ninguna posterior a hoy; si la
// hubiera (la guardó un aparato con el reloj adelantado), taparía la de hoy y la función avisaría a quien ya se ha
// pesado, cosa que por `data-v1` no pasa. Por eso se ignoran las fechas posteriores a hoy (datosPesajeBuzon).
// Con el recordatorio de pesaje apagado van vacíos (`pesoVecesSemana: null`, `pesoPausado: false`,
// `ultimaPesada: null`): a la función no le sirven, no hay por qué tener en el buzón cuándo se pesa alguien que no lo
// ha pedido, y así pesarse o pausar no cuesta ninguna escritura en el buzón de esas cuentas.
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const SIN_DATOS_DE_PESAJE = { pesoVecesSemana: null, pesoPausado: false, ultimaPesada: null };

// Los tres datos, a partir del seguimiento de peso guardado (`data.pesoTracking`, logica/peso.js). La frecuencia
// que no sea una de las de la app cuenta como 3, como hace esDiaSugeridoPeso (logica/peso.js) con los días: el
// recordatorio cae en los mismos días que antes. Las fechas mal escritas se ignoran (las reglas solo aceptan
// `AAAA-MM-DD`, y una fecha rara haría que se rechazara el buzón entero), y también las posteriores a hoy (`fecha`,
// el día local de este aparato; arriba, el porqué).
export function datosPesajeBuzon({ pesaje, pesoTracking }, fecha = new Date()) {
  if (!pesaje || !pesoTracking || typeof pesoTracking !== "object") return { ...SIN_DATOS_DE_PESAJE };
  const veces = Number(pesoTracking.vecesSemana);
  const pausas = Array.isArray(pesoTracking.pausas) ? pesoTracking.pausas : [];
  const hoy = fechaISO(fecha);
  const fechas = (Array.isArray(pesoTracking.entradas) ? pesoTracking.entradas : [])
    .map((e) => e && e.fecha)
    .filter((f) => typeof f === "string" && FECHA_ISO.test(f) && f <= hoy);
  return {
    pesoVecesSemana: PESO_FRECUENCIAS.includes(veces) ? veces : 3,
    pesoPausado: pausas.some((p) => !!p && p.fin === null),
    // Las fechas `AAAA-MM-DD` se ordenan bien como texto. La mayor, no la última de la lista: no depende del orden.
    ultimaPesada: fechas.length ? fechas.reduce((a, b) => (b > a ? b : a)) : null,
  };
}

// Lo que este aparato deja escrito en el buzón, con el día (ver «La firma», arriba). Sin token, `null`. Los datos de
// pesaje, con la misma forma que exigen las reglas (un valor que no la tenga se queda vacío) y vacíos si el
// recordatorio de pesaje está apagado (arriba).
export function firmaBuzon(
  { token, idioma, pesaje, descongelar, pesoVecesSemana, pesoPausado, ultimaPesada },
  fecha = new Date()
) {
  const peso = pesaje
    ? {
        pesoVecesSemana: PESO_FRECUENCIAS.includes(pesoVecesSemana) ? pesoVecesSemana : null,
        pesoPausado: pesoPausado === true,
        ultimaPesada: typeof ultimaPesada === "string" && FECHA_ISO.test(ultimaPesada) ? ultimaPesada : null,
      }
    : SIN_DATOS_DE_PESAJE;
  return { token: token || null, idioma, pesaje: !!pesaje, descongelar: !!descongelar, ...peso, dia: fechaISO(fecha) };
}

// Los campos del buzón que salen de una firma: todo menos el token (va en la lista, aparte) y el día (es solo de
// este aparato). Siempre los seis, también los de pesaje vacíos: si se dejaran fuera, un `merge` conservaría los de
// antes, y la función los tomaría por buenos.
export function camposBuzon(firma) {
  return {
    idioma: firma.idioma,
    pesaje: firma.pesaje === true,
    descongelar: firma.descongelar === true,
    pesoVecesSemana: firma.pesoVecesSemana ?? null,
    pesoPausado: firma.pesoPausado === true,
    ultimaPesada: firma.ultimaPesada ?? null,
  };
}

// ¿Hay que escribir? No, si la última escritura de este dispositivo fue hoy y con exactamente lo mismo. Una
// firma vieja con otra forma (o ninguna) obliga a escribir: es lo seguro, cuesta una escritura. (Las firmas de antes
// de la tanda B no tienen los datos de pesaje: la primera apertura con la app nueva reescribe el buzón una vez.)
// Con el recordatorio de pesaje activado, pesarse, pausar o cambiar la frecuencia cambia la firma y reescribe el
// buzón enseguida: si se esperara al día siguiente, a las 9:00 llegaría el aviso a quien ya se ha pesado.
// Por qué una vez al día aunque nada cambie: el buzón puede haber cambiado sin que este aparato lo sepa (otro
// aparato lo borró y lo volvió a crear sin este token, se hizo sitio en una lista llena quitándolo, una función lo
// quitó tras un fallo de FCM...). La reescritura diaria lo vuelve a apuntar. `actualizado` no dice nada de cada
// aparato: es la hora de la última escritura de cualquiera de ellos, de la cuenta entera.
export function buzonAlDia(guardada, nueva) {
  if (!guardada || typeof guardada !== "object") return false;
  return ["token", "idioma", "pesaje", "descongelar", "pesoVecesSemana", "pesoPausado", "ultimaPesada", "dia"]
    .every((k) => guardada[k] === nueva[k]);
}

// La lista de aparatos cuando ya no cabe uno más (las reglas rechazan el undécimo): este token al final, sin
// repetidos ni nada que no sea un texto, y de los demás solo los más recientes. La lista se va llenando por el
// final (`arrayUnion` añade detrás), así que los primeros son los más antiguos: lo más probable es que sean
// tokens que el navegador ya renovó y que las funciones aún no han podido quitar.
export function tokensConSitio(tokens, token, maximo = MAX_DISPOSITIVOS) {
  const otros = (Array.isArray(tokens) ? tokens : []).filter((t) => typeof t === "string" && t !== "" && t !== token);
  const caben = Math.max(0, maximo - 1);
  return [...otros.slice(Math.max(0, otros.length - caben)), token];
}

// ---------- Sincronizar: qué se hace al abrir la app y al cambiar un aviso o el idioma ----------
// Primero, lo que no depende del buzón:
// - `revocar` (F2): este navegador tiene la marca de estrenar token y el permiso concedido. El token de siempre
//   puede seguir apuntado en el buzón de la cuenta que cerró sesión sin conexión; revocarlo lo mata para todos los
//   buzones a la vez (FCM lo da por muerto y las funciones lo quitan solas en su siguiente envío). Se hace aunque la
//   cuenta de ahora no quiera avisos: si no, al navegador le seguirían llegando los de la anterior. Sin permiso no
//   hace falta, porque el navegador no enseña nada: la marca espera a que lo haya.
// - `pedirToken`: hay algún aviso y este aparato puede recibirlos. Si tocaba revocar y no se ha podido, no se pide
//   (lo hace quien llama): saldría el mismo token de antes, que podría seguir en el otro buzón.
// - `limpiarTokenDeAntes`: el token de antes de esta cuenta aún no se ha borrado desde este aparato. Va aparte de
//   los avisos: puede haberlo aunque ahora estén apagados.
export function planSincronizacion({ quiere, puedeRecibir, estrenar, tokenDeAntesBorrado }) {
  return {
    revocar: !!(puedeRecibir && estrenar),
    pedirToken: !!(quiere && puedeRecibir),
    limpiarTokenDeAntes: !tokenDeAntesBorrado,
  };
}

// Después, qué hacer con el buzón, con el token ya pedido (o `null` si no se ha podido, o no tocaba):
// - `"borrar"` (F1): ningún aviso activado, pero este aparato tiene firma. O lo escribió y nadie lo ha borrado, o
//   un borrado anterior no llegó a confirmarse (quitar los dos avisos y cerrar la app enseguida): sin esto, el
//   aviso para descongelar seguía llegando cada noche a los demás aparatos, porque su función se fía del buzón y no
//   mira el perfil. Cuesta una escritura, solo en ese caso, y la firma se borra cuando el servidor lo confirma.
// - `"nada"`: ni avisos ni firma, o la firma dice que hoy ya se escribió exactamente esto.
// - `"escribir"`: con token. Se añade a la lista sin pisar los de los demás y se ponen al día idioma, interruptores
//   y datos de pesaje (camposBuzon). `quitar` es el token que este aparato tenía antes si el navegador lo ha
//   renovado: sale ya, sin esperar a que una función falle al usarlo.
// - `"actualizarSinToken"` (F4): hay avisos, pero este aparato no tiene token (sin permiso, sin soporte o FCM no lo
//   ha dado). Lo cambiado desde aquí (apagar uno de los dos, otro idioma) tiene que llegar igual al buzón; si no, los
//   demás aparatos siguen recibiendo lo de antes hasta que se abra la app en uno de ellos. La lista no se toca. La
//   firma, con `token: null`, evita escribir en cada apertura. También lleva los datos de pesaje: pesarse en el
//   ordenador sin permiso tiene que llegar al buzón igual, o el móvil recibiría el aviso de un día ya hecho.
export function decidirBuzon(
  { quiere, token, anterior, idioma, pesaje, descongelar, pesoVecesSemana, pesoPausado, ultimaPesada },
  fecha = new Date()
) {
  if (!quiere) return { accion: anterior != null ? "borrar" : "nada" };
  const firma = firmaBuzon({ token, idioma, pesaje, descongelar, pesoVecesSemana, pesoPausado, ultimaPesada }, fecha);
  if (buzonAlDia(anterior, firma)) return { accion: "nada" };
  if (!firma.token) return { accion: "actualizarSinToken", firma };
  const viejo = anterior && typeof anterior === "object" ? anterior.token : null;
  return { accion: "escribir", firma, quitar: typeof viejo === "string" && viejo !== "" && viejo !== firma.token ? viejo : null };
}

// Al quitar los dos avisos (disablePushNotifications, F1): la firma que se queda mientras el servidor no confirma
// el borrado del buzón. Hace de tarea pendiente («hay que borrarlo»): si el borrado no llega, la próxima apertura lo
// repite (decidirBuzon, «borrar») en vez de esperar a que lo haga otro aparato.
// - Si este aparato ya tenía firma, se conserva su token (para sacarlo de la lista al cerrar sesión, decidirAlSalir,
//   o al renovarse), pero **nunca queda «al día»** (`dia: null`). Antes se dejaba tal cual, y había un hueco: si el
//   borrado llegaba al servidor pero la app se cerraba antes de confirmarlo, y ese mismo día los avisos volvían a
//   estar activados (desde otro aparato, o porque no llegó a guardarse el perfil apagado), la firma decía «hoy ya
//   escribí esto» y este aparato no se volvía a apuntar hasta el día siguiente. Ahora, con algún aviso, se escribe
//   («escribir» o «actualizarSinToken»); sin ninguno, se borra.
// - Si no (nunca llegó a escribir el buzón, por ejemplo porque abrió la app sin conexión), una que solo dice «hay
//   que borrarlo», sin token.
export function firmaAlQuitarAvisos(anterior) {
  return anterior != null && typeof anterior === "object" ? { ...anterior, dia: null, borrar: true } : { token: null, borrar: true };
}

// Al cerrar sesión (signOutUser, F2): qué token sacar de la lista de esta cuenta y qué firma dejar cuando el
// servidor lo confirme. La firma no se borra, se queda sin token: sigue diciendo qué ajustes escribió este aparato
// y conserva su papel de tarea pendiente (F1) por si la cuenta vuelve aquí. Sin token que sacar, no se toca nada.
// Si la salida no llega a confirmarse (sin conexión), la firma se queda como estaba y lo arregla la marca de
// estrenar token, que se pone siempre al cerrar sesión (CLAVE_ESTRENAR_TOKEN, planSincronizacion).
export function decidirAlSalir(firma) {
  const token = firma && typeof firma === "object" ? firma.token : null;
  if (typeof token !== "string" || token === "") return { quitar: null, firma: null };
  return { quitar: token, firma: { ...firma, token: null } };
}

// ---------- Al pulsar un aviso ----------
// Cada aviso abre la pantalla de la que habla. Quien lo pulsa habla con el service worker (sw.js, `notificationclick`),
// que no puede importar este módulo ni sabe qué pantallas hay: solo pasa a la app la etiqueta del aviso y, si la lleva, su
// fecha. Si la app ya estaba abierta, con un mensaje; si hay que abrirla, detrás de la «#» de la dirección. Va ahí y no
// como «?aviso=…» porque lo de detrás de la «#» no viaja al servidor y no cuenta para la caché: con «?», cada aviso
// guardaría otra copia de index.html y, sin conexión, la app no se abriría desde un aviso.

// Las etiquetas con las que mandan los avisos las funciones (functions/sendWeighInReminders.js y sendDefrostReminders.js).
export const AVISO_PESAJE = "recordatorio-pesaje";
export const AVISO_DESCONGELAR = "aviso-descongelar";

// Lo que dice la «#» de la dirección: `{ aviso, dia }`, o null si no se ha abierto desde un aviso.
export function avisoDeLaDireccion(hash) {
  const campos = new URLSearchParams(String(hash || "").replace(/^#/, ""));
  const aviso = campos.get("aviso");
  return aviso ? { aviso, dia: campos.get("dia") } : null;
}

// Qué pantalla abre: `{ destino, params }`, o null con un aviso que esta copia no conoce (se queda donde estaba).
// - El pesaje, la de peso.
// - El de descongelar habla de las comidas de mañana, así que abre el menú en ese día (`dia`, el que puso la función al
//   enviarlo: contado desde el envío y no desde que se pulsa, que puede ser pasada la medianoche). Un día que ya ha pasado
//   no se pide: el menú se abre en hoy, como siempre.
// - De los dos menús, el completo, salvo que solo haya simple o que ese día sea del simple y ya no del completo (quien lo probó
//   una vez y usa el simple). `completo` y `simple`: lo que se sabe de la fecha de cada uno (`fechaConocida`,
//   logica/menu-fechas.js). De un completo sin fecha no se sabe si ese día es suyo: sigue mandando él.
export function destinoDeAviso({ aviso, dia }, { hoy, completo, simple }) {
  if (aviso === AVISO_PESAJE) return { destino: "perfil-peso", params: null };
  if (aviso !== AVISO_DESCONGELAR) return null;
  const vigente = typeof dia === "string" && dia >= hoy;
  const esSuyo = (menu) => !!posicionDelDiaPedido(menu.inicio, vigente ? dia : hoy);
  const alSimple = completo.hueco ? !!completo.inicio && !esSuyo(completo) && esSuyo(simple) : !!simple.hueco;
  return { destino: alSimple ? "menu-simple" : "menu", params: vigente ? { dia } : {} };
}
