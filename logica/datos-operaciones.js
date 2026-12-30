// ---------- Los datos principales (data-v1) como operaciones del motor de sincronización (R4, subtarea S2a) ----------
// Módulo de lógica pura (sin JSX, sin React, sin Firebase). Diseño: local/auditoria-2026-11/13-r4-diseno-sincronizacion.md
// (§5.1 las reglas de toda operación, §5.2 los sellos, §5.6 las operaciones difíciles y el inventario, §5.7 lo que se
// ve); el motor y cómo se pasa una clave a él: documentacion/sincronizacion.md.
//
// `rueda-de-platos:data-v1` es un solo documento con casi todo lo de la cuenta: el perfil y los objetivos, el
// seguimiento de peso, las comidas hechas, el catálogo de comidas y las dos listas de la compra (documentacion/datos.md y
// diccionario-datos.md, §5). Hasta R4 lo guardaba entero `useDatos` (ui/estado/datos.js) medio segundo después de cada
// cambio, y los cuatro hooks que lo cambian (ui/estado/perfil.js, peso.js, catalogo.js y menu.js) lo hacían con 24
// llamadas `setData((prev) => …)`: dos aparatos con la cuenta abierta se borraban lo apuntado el uno al otro.
//
// Aquí está cada una de esas 24 llamadas convertida en una **operación con nombre**, como las del sueño y los pasos
// (logica/cuerpo-diario.js, el modelo de S1b): una función pura que recibe lo último que hay (el servidor, dentro de la
// transacción, o la pantalla) y devuelve lo que cambia. Cada una **hace exactamente lo que hacía su `setData`**, más
// las reglas del diseño:
// - **deterministas**: el día, el año, los ids y lo que la persona aceptó viajan en los datos de la operación, decididos
//   al hacerla; aquí no se mira el reloj ni se sortea nada (`uid()` no aparece en este archivo);
// - **idempotentes** («pon» y «quita», nunca «alterna»): el SDK de Firestore puede repetir una transacción cuya
//   respuesta se perdió, y la segunda vez no tiene que cambiar nada;
// - **un sello por dato** (`_sellos`, logica/sincro-sellos.js): si dos aparatos cambian el mismo dato, gana el cambio
//   **hecho** más tarde (D-R4-7), aunque llegue antes el otro; datos distintos nunca se pisan;
// - **crear y editar son distintas**: editar lleva solo los campos que la persona ha cambiado (`cambios`, y en
//   `quitar` los que ha dejado vacíos), cada uno con su sello, y se descarta si lo editado ya no existe (D-R4-2);
// - **toda operación deja marca**, también al quitar (el sello se queda): es lo que deja saber, mirando una foto del
//   servidor, si ya la contiene (§5.7). La excepción, `estrenarAspecto`, está en logica/apariencia-operaciones.js.
//
// **Desde S2b, data-v1 va por el motor**: está en el registro de la app (logica/sincro-registro.js), `useDatos`
// (ui/estado/datos.js) lo carga con la escucha y ya no lo guarda entero, y los cuatro hooks mandan solo estas
// operaciones; lo que decide cada pantalla (qué operación, con qué datos, o ninguna si no cambia nada) está al final de
// este archivo, «Lo que manda cada pantalla». Cada clave va por un solo camino (diseño, §6): nada de data-v1 pasa ya por
// `window.storage.set`.
// Lo que descuentan de la despensa marcar una comida y borrar un alimento lo hacen, desde S4b, otras operaciones que tocan a
// la vez data-v1 y la despensa (`ponerComidaConDespensa`, `quitarComidaConDespensa`, `quitarAlimentoConDespensa`,
// logica/despensa-operaciones.js), que aplican la lógica de las de aquí; `ponerComida`, `quitarComida` y `quitarAlimento` se
// quedan para las colas de antes (una operación nunca cambia de significado). Desde R4 · S5b, las comidas (`ponerComida`,
// `quitarComida`) van a un documento por mes cuando data-v1 está en la versión 2: las del registro son las de
// logica/comidas-meses.js, que con la versión 1 escriben aquí con `OPERACIONES_COMIDAS`. Los menús van por el motor desde S4a (logica/menu-operaciones.js): generar y
// deshacer reinician la lista de la compra dentro de su propia operación (`reiniciarListaEnDatos`, abajo); la operación
// propia de data-v1 de S2b (`reiniciarLista`) se queda para las colas de antes de S4, que aún puedan tenerla.
//
// Los sellos, sus rutas (cada uno es solo la etiqueta del dato; ver sincro-sellos.js):
// - `perfil` (el perfil entero, lo pone `guardarPerfilInicial`) y `perfil.<campo>`;
// - `perfilOnboardingDone` (el alta) e `ingredients` (la lista entera, la pone el cuestionario del alta);
// - `foods.<id>`, `ingredients.<id>`, `rules.<id>`, `blocks.<id>` (el objeto: al crearlo y al quitarlo) y
//   `foods.<id>.<campo>`, etc. (cada campo editado); en un grupo, `blocks.<id>.weeklyPattern` es la decisión de su modo
//   («Distinto cada semana» o «X veces»), no sus números, que van en cada plato (`ingredients.<id>.vecesSemanas`);
// - `pesadas.<id>` (cada pesada, por su id: R3-M1), `pesoTracking.pausas` (si el ciclo está en pausa o no),
//   `pesoTracking.recordatorioDescartadoFecha` y `pesoTracking.<campo>` de la configuración;
// - `comidas.<fecha>.<tipo>`;
// - `listaCompra` y `listaCompraSimple` (la lista entera: al reiniciarla) y `<lista>.marcados.<fila>`.
// Un dato vale para todo lo que cuelga de él: para editar un campo de un plato, la operación tiene que ser más nueva que
// el sello del campo, que el del plato y que el de la lista (`ganaTodas`). Así, si el cuestionario del alta rehace la
// lista de ingredientes después de que otro aparato editara uno, gana la lista rehecha, aunque llegue antes la edición.

import { migrateData, CAMPOS_SEMILLA_COMPLETABLES, CAMPOS_PERFIL_COMPLETABLES } from "migraciones";
import { initialData, FOODS_SEED } from "datos-iniciales";
import { calcularObjetivosPerfil } from "objetivos";
import { defaultPesoTracking, calcularTendenciaPeso, evaluarTendencia } from "peso";
import { gana, conSello, podarSellos, normalizarSello, iguales, selloDe, selloDeOperacion, compararSellos } from "sincro-sellos";
import { APLICADA, HECHA, DESCARTADA } from "sincro-operaciones";
import { decisionesTras, decisionesAlAbrir, diaUTC, esZona, RUTA_ZONA } from "decisiones";
import { patronesAlDia, tienePatron, numerosValidos, grupoDeCerrados, estadoEditorGrupo, ID_GRUPO_CERRADOS } from "grupos";

// La clave vive aquí (y no solo en el hook, `STORAGE_KEY`) para que las operaciones, que son lógica pura, sepan qué
// clave tocan, como `CLAVE_DIARIO` en cuerpo-diario.js.
export const CLAVE_DATOS = "rueda-de-platos:data-v1";

const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const esFecha = (f) => typeof f === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f);
const esTexto = (x) => typeof x === "string" && x.length > 0;
const esNumero = (x) => typeof x === "number" && Number.isFinite(x);
const lista = (x) => (Array.isArray(x) ? x : []);
// Un id: cualquier texto no vacío. Los de la app son de letras, números y `_` (uid() y los de la semilla); las rutas de los
// sellos son solo etiquetas y no se parten por los puntos en ningún sitio, salvo en la poda (podarDatos), que solo mira
// ids de la semilla.
const esId = esTexto;
// Un nombre de campo que se puede editar (los de la app son identificadores; `__proto__` cambiaría el prototipo).
const esCampo = (c) => typeof c === "string" && /^[A-Za-z_$][\w$]*$/.test(c) && c !== "__proto__";

// Unos datos que no tienen sentido (una fecha mal escrita, un peso que no es número) son un fallo del código, no del
// usuario: la operación lanza, `motor.hacer` devuelve «error» y no se guarda nada (como en cuerpo-diario.js).
function exigir(condicion, texto) {
  if (!condicion) throw new Error(texto);
}

// ¿Es la operación más nueva que el último cambio de todas estas rutas? (Un dato vale para todo lo que cuelga de él:
// cabecera.)
const ganaTodas = (ctx, doc, rutas) => rutas.every((r) => gana(ctx, doc, r));
// ¿Fue esta misma operación la última que cambió ese dato? Es lo que pasa cuando se repite (una respuesta perdida): sale
// «hecha», en silencio. Las del alta lo miran aparte de «superada por otra»: que otro aparato haya puesto el perfil
// después no es una repetición, y lo rellenado aquí se pierde (descartada, con aviso).
const esLaMisma = (ctx, doc, ruta) => compararSellos(selloDe(doc, ruta), selloDeOperacion(ctx)) === 0;
// Un dato de la clave, para compactar la cola (`datos(args)`, documentacion/sincronizacion.md).
const dato = (ruta) => `${CLAVE_DATOS}|${ruta}`;
// Todo lo que cambia una operación sale por aquí, y aquí se rehace el patrón de los grupos «Distinto cada semana» con los
// números de sus platos (logica/grupos.js, `patronesAlDia`): así ninguna operación se olvida de hacerlo (quitar o editar
// un plato, el cuestionario del alta, que cambia la lista entera…), dentro de la transacción y en lo que se ve, y el
// patrón guardado siempre cuadra con los platos aunque dos aparatos cambien el grupo a la vez. Si no hay nada que rehacer,
// devuelve el mismo documento.
const aplicada = (doc) => ({ resultado: APLICADA, estados: { [CLAVE_DATOS]: patronesAlDia(doc) } });
const hecha = () => ({ resultado: HECHA });
const descartada = () => ({ resultado: DESCARTADA });

// ---------- La migración, para el motor ----------

// FNV-1a de 32 bits: un resumen corto y siempre igual de un texto, para los ids que falten (no hace falta que sea
// criptográfico: solo que dos objetos distintos no den el mismo, y que el mismo dé siempre el mismo).
function resumen(texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

// Pone un id a los objetos de una lista que no lo tengan (diseño, §5.6: «un id que falte se deriva del contenido y la
// posición, nunca con uid()»). Las operaciones buscan por id y los sellos van por id: sin él, una pesada o un plato no
// se podrían corregir ni proteger. Nada de lo que escribe la app hoy se queda sin id, pero lo guardado hace mucho, o a
// mano, podría; y como esta migración se aplica en cada foto y en cada intento de la transacción, un id al azar daría
// uno distinto en la pantalla y en el servidor. Derivado del contenido y la posición, todos dan el mismo; la primera
// operación que escribe el documento lo deja guardado, y desde ahí ya no cambia. Un id que ya está nunca se cambia (otros
// datos lo nombran: el alimento de un ingrediente, la comida del menú que se marcó). Devuelve la misma lista si no falta
// ninguno.
function conIds(objetos, prefijo) {
  if (!Array.isArray(objetos)) return objetos;
  let falta = false;
  const fuera = objetos.map((o, i) => {
    if (!esObjeto(o) || (o.id !== undefined && o.id !== null && o.id !== "")) return o;
    falta = true;
    return { ...o, id: `${prefijo}${i}_${resumen(JSON.stringify(o))}` };
  });
  return falta ? fuera : objetos;
}

// La migración de data-v1 en el motor: la de siempre (migrateData, logica/migraciones.js, que ya es determinista, no
// cambia lo que recibe, conserva lo que no conoce, también `_sellos`, y no vuelve a poner lo que la persona quitó con
// una operación) más los ids que falten. Con una versión mayor lanza el error de logica/versiones.js y el motor bloquea
// la app (R12).
export function migrarDatos(guardado) {
  const data = migrateData(guardado).data;
  const fuera = { ...data };
  let cambia = false;
  const poner = (campo, valor) => {
    if (valor !== fuera[campo]) {
      fuera[campo] = valor;
      cambia = true;
    }
  };
  poner("foods", conIds(data.foods, "f_mig"));
  poner("ingredients", conIds(data.ingredients, "mig"));
  poner("rules", conIds(data.rules, "mig"));
  poner("blocks", conIds(data.blocks, "mig"));
  if (esObjeto(data.pesoTracking)) {
    const entradas = conIds(data.pesoTracking.entradas, "mig");
    const historial = conIds(data.pesoTracking.historial, "migh");
    if (entradas !== data.pesoTracking.entradas || historial !== data.pesoTracking.historial) {
      poner("pesoTracking", { ...data.pesoTracking, entradas, historial });
    }
  }
  return cambia ? fuera : data;
}

// Los datos de una cuenta que aún no tiene data-v1 en el servidor (una cuenta nueva): lo mismo con que empieza hoy
// `useDatos` (initialData), ya migrado, como lo vería la pantalla. Las operaciones parten de aquí si el documento no
// existe: data-v1 es un objeto único de la cuenta (§5.1, regla 3), así que editarlo lo crea.
export function datosNuevos() {
  return migrarDatos(initialData());
}
const datosDe = (estados) => (esObjeto(estados[CLAVE_DATOS]) ? estados[CLAVE_DATOS] : datosNuevos());

// La poda de los sellos de más de 400 días (sincro-sellos.js), con una excepción: los que impiden que la migración
// vuelva a poner algo que la persona quitó a propósito (un alimento de la semilla o un campo suyo que dejó en blanco;
// ver `decidido` en logica/migraciones.js). Si se podaran, lo quitado volvería al cabo de 400 días. Quedarse un sello
// más tiempo nunca cambia el resultado de una operación (todas las que se aplican son más nuevas que la poda), y son
// pocos: como mucho, los de la semilla.
const SEMILLA = new Set(FOODS_SEED.map((f) => f.id));
function protegeAlgo(doc, ruta) {
  const buscar = (objetos, id) => lista(objetos).find((o) => esObjeto(o) && o.id === id);
  let m = /^foods\.([^.]+)$/.exec(ruta);
  if (m) return SEMILLA.has(m[1]) && !buscar(doc.foods, m[1]);
  m = /^foods\.([^.]+)\.([^.]+)$/.exec(ruta);
  if (m) {
    if (!SEMILLA.has(m[1]) || !CAMPOS_SEMILLA_COMPLETABLES.includes(m[2])) return false;
    const f = buscar(doc.foods, m[1]);
    return !!f && f[m[2]] === undefined;
  }
  return false;
}
export function podarDatos(doc, ahora) {
  const podado = podarSellos(doc, ahora);
  if (podado === doc) return doc;
  const quedan = {};
  let alguno = false;
  for (const [ruta, s] of Object.entries(doc._sellos)) {
    if (podado._sellos[ruta] === undefined && normalizarSello(s)[0] > 0 && protegeAlgo(doc, ruta)) {
      quedan[ruta] = s;
      alguno = true;
    }
  }
  return alguno ? { ...podado, _sellos: { ...podado._sellos, ...quedan } } : podado;
}

// La clave, para el registro del motor (logica/sincro-registro.js).
export const CLAVES_DATOS = {
  [CLAVE_DATOS]: { migrar: migrarDatos, podar: podarDatos },
};

// ---------- Editar campos ----------
// Las usa también logica/apariencia-operaciones.js.

// Los campos que cambia una operación «editar» a partir de sus datos: `cambios` (campo → valor nuevo) y `quitar` (los
// campos que se dejan vacíos, como la sal de un alimento que se borra en el formulario: en JSON no se puede mandar
// `undefined`). Un campo no puede ir en los dos, e `id` no se edita. Si no queda ninguno, la operación no cambia nada.
export function camposEditados(a, nombre, { ignorar = [] } = {}) {
  exigir(a && esObjeto(a.cambios), `${nombre}: cambios no válidos`);
  exigir(a.quitar === undefined || (Array.isArray(a.quitar) && a.quitar.every(esCampo)), `${nombre}: quitar no válido`);
  const cambios = Object.entries(a.cambios).filter(([c]) => !ignorar.includes(c));
  const quitar = (a.quitar || []).filter((c) => !ignorar.includes(c));
  exigir(cambios.every(([c]) => esCampo(c) && c !== "id") && !quitar.includes("id"), `${nombre}: un campo no se puede editar`);
  exigir(!quitar.some((c) => Object.prototype.hasOwnProperty.call(a.cambios, c)), `${nombre}: un campo cambia y se quita a la vez`);
  return { cambios, quitar };
}

// Los campos editados que ganan: la operación es más nueva que el sello de `rutaDe(campo)` y que los de `padres`. Los que
// pierden se descartan en silencio y el resto sigue (§5.1, regla 4). Devuelve `{ ganan, doc, cambia }`, con `doc` ya con
// el sello de cada uno; `ganan` se aplica con `aplicarCampos`.
function camposQueGanan(doc, { cambios, quitar }, ctx, rutaDe, padres = []) {
  let d = doc;
  const ganan = { cambios: [], quitar: [] };
  const mirar = (campo) => {
    const ruta = rutaDe(campo);
    if (!ganaTodas(ctx, d, [...padres, ruta])) return false;
    d = conSello(d, ruta, ctx);
    return true;
  };
  for (const [campo, valor] of cambios) if (mirar(campo)) ganan.cambios.push([campo, valor]);
  for (const campo of quitar) if (mirar(campo)) ganan.quitar.push(campo);
  return { ganan, doc: d, cambia: ganan.cambios.length + ganan.quitar.length > 0 };
}
// Una copia de `objeto` con los campos que ganan puestos o quitados.
function aplicarCampos(objeto, ganan) {
  const o = { ...objeto };
  for (const [campo, valor] of ganan.cambios) o[campo] = valor;
  for (const campo of ganan.quitar) delete o[campo];
  return o;
}
export function editarCampos(objeto, doc, campos, ctx, rutaDe, padres = []) {
  const r = camposQueGanan(doc, campos, ctx, rutaDe, padres);
  return { objeto: r.cambia ? aplicarCampos(objeto, r.ganan) : objeto, doc: r.doc, cambia: r.cambia, ganan: r.ganan };
}
export const datosDeEdicion = (a, rutaDe, ignorar = []) => {
  if (!a || !esObjeto(a.cambios)) return null;
  return [...Object.keys(a.cambios), ...(Array.isArray(a.quitar) ? a.quitar : [])].filter((c) => !ignorar.includes(c)).map((c) => dato(rutaDe(c)));
};

// ---------- Perfil y alta ----------

const RUTA_PERFIL = "perfil";
// El sello de esta ruta lo lee también la bienvenida de la primera vez (watchForFirstProfileCompletion, auth-bootstrap.jsx)
// como «el alta ya se hizo alguna vez»: ponlo solo en operaciones que terminen, salten o repitan el alta. Si otra lo
// pusiera sin terminarla, las cuentas nuevas dejarían de ver la bienvenida sin que nada avisara (lo fija un caso de
// validacion/sincro-datos-pruebas.js).
const RUTA_ALTA = "perfilOnboardingDone";
const RUTA_INGREDIENTES = "ingredients";
const rutaPerfil = (campo) => `perfil.${campo}`;
// La fase («objetivo») cuenta como mantenimiento si no se ha dicho, como en savePerfil y calcularObjetivosPerfil.
const faseDe = (perfil) => (perfil && perfil.objetivo) || "mantenimiento";

// El perfil puesto y sus objetivos recalculados con él (como savePerfil: si el perfil está incompleto, los objetivos
// de antes se quedan). `anio`: el de la operación (calcularObjetivosPerfil, logica/objetivos.js). Y el cambio, apuntado en el
// historial de decisiones (logica/decisiones.js), en la misma transacción: `antes` es el documento **sin tocar**, con los sellos
// que esta operación sustituye en `doc`. Todo lo que cambia el perfil pasa por aquí, para que nada se quede sin apuntar.
function conPerfil(antes, doc, perfil, { anio, fecha }, ctx) {
  const objetivos = calcularObjetivosPerfil(perfil, { anio });
  const fuera = objetivos ? { ...doc, perfil, objetivos } : { ...doc, perfil };
  return { ...fuera, decisiones: decisionesTras(antes, fuera, { fecha: fechaDeOperacion(fecha, ctx), ahora: ctx.ahora }) };
}
// El día de la operación: el que mandó la pantalla (el local de quien lo hizo) o, si no lo lleva (una de antes del historial, que
// seguía en la cola), el día UTC en que se creó.
const fechaDeOperacion = (fecha, ctx) => fecha ?? diaUTC(ctx.creada);
const esFechaOpcional = (f) => f === undefined || esFecha(f);

const OPERACIONES_PERFIL = {
  // { cambios, quitar?, anio, fecha? }: guardar en Perfil, Objetivo y actividad, Reparto de comidas o Ajustes (savePerfil). Solo
  // los campos cambiados respecto a lo que había al abrir la pantalla (§5.3: un Perfil abierto desde ayer que solo
  // cambia el nombre no devuelve el peso de ayer). Crea el perfil si falta (quien saltó el alta: es un objeto único de
  // la cuenta). Como savePerfil:
  // - si la fase cambia, la calibración del seguimiento de peso vuelve a 0 (era para la intensidad de la fase anterior).
  //   Es una regla, no un dato con hora: pasa aunque la calibración se haya tocado después en otro aparato (un cierre de
  //   ciclo de la fase anterior que llegó antes); y un cierre que llegue después, aceptado con la otra fase, no la suma
  //   (cerrarCiclo, R3-M5). Si la fase no cambia, la calibración se queda como estaba (o 0, si no había);
  // - `calibracionKcal` no se acepta de la pantalla (savePerfil también la ignoraba): solo la cambian la fase y el
  //   cierre de un ciclo;
  // - los objetivos se recalculan con el perfil que queda, con el año de la operación.
  // Lo que no hace, a diferencia de savePerfil: poner `perfilOnboardingDone` a sí. savePerfil solo se puede usar con el
  // alta ya terminada (antes, la app enseña el alta en vez de las pantallas que lo llaman), así que en la pantalla nunca
  // cambiaba nada; con dos aparatos, en cambio, terminaría el «Repetir el cuestionario» que el otro tuviera a medias.
  // `quitar` no lo usa ninguna pantalla hoy (ninguna deja un campo del perfil sin poner); está para que la operación no
  // tenga que cambiar de significado si alguna lo hace algún día (§5.1, regla 7).
  // No se compacta si cambia la fase: dos cambios de fase seguidos ponen la calibración a 0 aunque la fase vuelva a ser
  // la de antes, y uno solo no. Lo demás se compacta **solo con lo del mismo día** (la fecha va en el dato): cada día deja su
  // entrada en el historial, y dos cambios hechos sin conexión el día 3 y el día 5 son dos.
  editarPerfil: {
    claves: () => [CLAVE_DATOS],
    datos: (a) => (a && esObjeto(a.cambios) && !Object.prototype.hasOwnProperty.call(a.cambios, "objetivo")
      ? datosDeEdicion(a, (campo) => rutaPerfil(campo) + (a.fecha ? `@${a.fecha}` : ""), ["calibracionKcal"])
      : null),
    aplicar(estados, a, ctx) {
      const campos = camposEditados(a, "editarPerfil", { ignorar: ["calibracionKcal"] });
      exigir(esNumero(a.anio) && esFechaOpcional(a.fecha), "editarPerfil: año o fecha no válidos");
      const doc = datosDe(estados);
      const antes = esObjeto(doc.perfil) ? doc.perfil : null;
      const r = editarCampos(antes || {}, doc, campos, ctx, rutaPerfil, [RUTA_PERFIL]);
      if (!r.cambia) return hecha();
      const perfil = { ...r.objeto };
      let d = r.doc;
      if (faseDe(perfil) !== faseDe(antes)) {
        perfil.calibracionKcal = 0;
        if (gana(ctx, d, rutaPerfil("calibracionKcal"))) d = conSello(d, rutaPerfil("calibracionKcal"), ctx);
      } else {
        perfil.calibracionKcal = (antes && antes.calibracionKcal) || 0;
      }
      return aplicada(conPerfil(doc, d, perfil, a, ctx));
    },
  },
  // { perfil, anio, fecha? }: el final del asistente de perfil del alta (guardarPerfilInicial): pone el perfil entero y sus
  // objetivos, sin terminar el alta (queda el cuestionario de catálogo). Solo si **no hay perfil** (§5.6: el alta es
  // para empezar, no para sustituir): si otro aparato ya lo puso (antes o después, da igual: el que llega primero se
  // queda), se descarta, con el aviso de D-R4-2, porque lo rellenado aquí no se guarda. Repetida (una respuesta
  // perdida), su propio sello dice que ya está: hecha, sin aviso.
  guardarPerfilInicial: {
    claves: () => [CLAVE_DATOS],
    aplicar(estados, a, ctx) {
      exigir(a && esObjeto(a.perfil), "guardarPerfilInicial: perfil no válido");
      exigir(esNumero(a.anio) && esFechaOpcional(a.fecha), "guardarPerfilInicial: año o fecha no válidos");
      const doc = datosDe(estados);
      if (esLaMisma(ctx, doc, RUTA_PERFIL)) return hecha();
      if (esObjeto(doc.perfil)) return descartada();
      if (!gana(ctx, doc, RUTA_PERFIL)) return hecha(); // sin perfil no debería haber sello del perfil (no se borra nunca)
      return aplicada(conPerfil(doc, conSello(doc, RUTA_PERFIL, ctx), { ...a.perfil }, a, ctx));
    },
  },
  // { fecha, zona? }: pone al día el historial de decisiones sin cambiar ningún dato: la primera vez, apunta todo lo que hay; después,
  // lo que haya cambiado una copia vieja de la app, y la zona horaria del aparato si es otra. La manda la app al abrirse y al volver
  // a ella, si hay algo que apuntar (opDecisionesAlDia, al final). Solo con el alta terminada: con ella a medias, el final del
  // asistente lo apunta todo con su fecha.
  // La zona lleva su propio sello: sin él, un móvil que estuvo días sin conexión pisaría al volver la que otro aparato apuntó
  // después. Lo demás no lo necesita: no decide nada, y repetido da lo mismo.
  ponerDecisionesAlDia: {
    claves: () => [CLAVE_DATOS],
    aplicar(estados, a, ctx) {
      exigir(a && esFecha(a.fecha), "ponerDecisionesAlDia: fecha no válida");
      exigir(a.zona === undefined || esZona(a.zona), "ponerDecisionesAlDia: zona no válida");
      const doc = datosDe(estados);
      if (!doc.perfilOnboardingDone) return hecha();
      const decisiones = decisionesAlAbrir(doc, { fecha: a.fecha, ahora: ctx.ahora, zona: gana(ctx, doc, RUTA_ZONA) ? a.zona : null });
      if (iguales(decisiones, doc.decisiones)) return hecha();
      // El sello, solo si la zona cambia: el de una zona que ya estaba no puede hacerse más nuevo que el de quien la puso.
      const otraZona = !iguales(decisiones.zona, (doc.decisiones || {}).zona);
      return aplicada({ ...(otraZona ? conSello(doc, RUTA_ZONA, ctx) : doc), decisiones });
    },
  },
  // {}: «Saltar» en el asistente de perfil (skipPerfil): termina el alta sin perfil. Solo mientras ese paso siga en
  // marcha (sin perfil y con el alta sin terminar). Si otro aparato ya puso el perfil (está en el cuestionario) o ya
  // terminó el alta, no hace nada: saltar no guarda nada, así que no se pierde nada y no hay aviso.
  saltarPerfil: {
    claves: () => [CLAVE_DATOS],
    aplicar(estados, a, ctx) {
      const doc = datosDe(estados);
      if (!gana(ctx, doc, RUTA_ALTA) || doc.perfilOnboardingDone || esObjeto(doc.perfil)) return hecha();
      return aplicada({ ...conSello(doc, RUTA_ALTA, ctx), perfilOnboardingDone: true });
    },
  },
  // { ingredientes }: el final del cuestionario de catálogo (completarOnboardingConCatalogo): la lista de ingredientes
  // pasa a ser la del cuestionario, entera (como hoy: es lo que se ha elegido para empezar, también al repetirlo), y el
  // alta termina. Solo si el alta sigue en marcha (`perfilOnboardingDone` falso, también tras «Repetir el
  // cuestionario»); si no, se descarta (lo elegido no se guarda: aviso de D-R4-2), también si el otro aparato lo terminó
  // después. Repetida, hecha. Si el alta está en marcha porque se volvió a abrir después de hacer esta («Repetir el
  // cuestionario» más nuevo), ya está superada: hecha. La lista entera lleva su sello (`ingredients`): un cambio de un
  // ingrediente hecho antes en otro aparato no se mezcla con la lista nueva.
  terminarAltaConCatalogo: {
    claves: () => [CLAVE_DATOS],
    aplicar(estados, a, ctx) {
      exigir(a && Array.isArray(a.ingredientes) && a.ingredientes.every((i) => esObjeto(i) && esId(i.id)), "terminarAltaConCatalogo: ingredientes no válidos");
      const doc = datosDe(estados);
      if (esLaMisma(ctx, doc, RUTA_ALTA)) return hecha();
      if (doc.perfilOnboardingDone) return descartada();
      if (!gana(ctx, doc, RUTA_ALTA)) return hecha();
      const d = conSello(conSello(doc, RUTA_ALTA, ctx), RUTA_INGREDIENTES, ctx);
      return aplicada({ ...d, ingredients: a.ingredientes.map((i) => ({ ...i })), perfilOnboardingDone: true });
    },
  },
  // {}: «Saltar todo» en el cuestionario (saltarCatalogoOnboarding): termina el alta sin tocar el catálogo. Si ya estaba
  // terminada, no hace nada.
  saltarCatalogoAlta: {
    claves: () => [CLAVE_DATOS],
    aplicar(estados, a, ctx) {
      const doc = datosDe(estados);
      if (!gana(ctx, doc, RUTA_ALTA) || doc.perfilOnboardingDone) return hecha();
      return aplicada({ ...conSello(doc, RUTA_ALTA, ctx), perfilOnboardingDone: true });
    },
  },
  // {}: «Repetir el cuestionario» en Ajustes (repetirCuestionarioCatalogo): vuelve a abrir el alta, solo el
  // cuestionario (el perfil ya existe y no se toca).
  repetirCuestionario: {
    claves: () => [CLAVE_DATOS],
    aplicar(estados, a, ctx) {
      const doc = datosDe(estados);
      if (!gana(ctx, doc, RUTA_ALTA)) return hecha();
      return aplicada({ ...conSello(doc, RUTA_ALTA, ctx), perfilOnboardingDone: false });
    },
  },
};

// ---------- Peso ----------

export const rutaPesada = (id) => `pesadas.${id}`;
const RUTA_PAUSAS = "pesoTracking.pausas";
const RUTA_RECORDATORIO = "pesoTracking.recordatorioDescartadoFecha";
const rutaConfigPeso = (campo) => `pesoTracking.${campo}`;
// Lo que no es configuración: lo cambian las demás operaciones del peso, con sus reglas.
const ESTRUCTURA_PESO = ["entradas", "historial", "historialCiclos", "pausas", "cicloInicio", "recordatorioDescartadoFecha"];

const pesoDe = (doc) => (esObjeto(doc.pesoTracking) ? doc.pesoTracking : defaultPesoTracking());
const reemplazar = (objetos, i, nuevo) => objetos.map((o, j) => (j === i ? nuevo : o));
function ultimoIndice(objetos, cumple) {
  for (let i = objetos.length - 1; i >= 0; i--) if (cumple(objetos[i])) return i;
  return -1;
}
// El último día del último ciclo cerrado (el `fin` más alto de `historialCiclos`), o null.
function finUltimoCiclo(ciclos) {
  let fin = null;
  for (const c of lista(ciclos)) if (esObjeto(c) && esFecha(c.fin) && (!fin || c.fin > fin)) fin = c.fin;
  return fin;
}
// Una pesada en su sitio por fecha (detrás de las de su día), en `historial` o en `entradas`: una pesada que llega tarde
// no se queda al final, después de las de días posteriores.
function insertarPorFecha(pesadas, pesada) {
  const j = ultimoIndice(pesadas, (p) => esObjeto(p) && typeof p.fecha === "string" && p.fecha <= pesada.fecha);
  return [...pesadas.slice(0, j + 1), pesada, ...pesadas.slice(j + 1)];
}
// La pausa abierta es la última, si no tiene `fin` (como en reanudarCiclo: solo puede haber una, la última).
function hayPausaAbierta(pausas) {
  const p = pausas[pausas.length - 1];
  return esObjeto(p) && p.fin === null;
}

const OPERACIONES_PESO = {
  // { id, fecha, peso, atipico, motivo }: apunta o corrige la pesada (addPesoEntrada). La pantalla decide el día y el id:
  // el de la pesada de ese día que ya ve, para corregirla, o uno nuevo (`argsPonerPesada`, abajo). Dónde va, en este
  // orden (diseño, §5.6; R2-M2 y R3-M1 de su revisión):
  // 1. si ya hay una pesada con **ese id** (en `entradas` o en `historial`), se sustituye ahí;
  // 2. si no, si hay una en `entradas` con **esa fecha**, se sustituye (es lo que hacía corregir la de hoy);
  // 3. si no, si la fecha es **anterior** al fin del último ciclo cerrado (un aparato sin conexión apuntó antes de que
  //    el otro cerrara el ciclo), va a `historial`, al ciclo cerrado, sin abrir otro; si allí ya hay una de esa fecha,
  //    se sustituye esa;
  // 4. si no, va al ciclo abierto, y lo abre si no lo hay (como siempre). El mismo día del cierre, una nueva va por aquí,
  //    al ciclo nuevo, aunque el cerrado tenga una de ese día. Va en su sitio por fecha: con un solo aparato siempre es
  //    al final (solo se apunta hoy), pero una apuntada sin conexión puede llegar después de otras de días posteriores, y
  //    la pantalla toma la última de la lista como la más reciente (el peso que ofrece al cerrar el ciclo, la pesada con
  //    que compara una nueva para preguntar si es atípica). `cicloInicio` no cambia: es el día en que empezó a contar.
  // El sello es por id (`pesadas.<id>`), no por fecha: ya hay cuentas con dos pesadas del mismo día (una en `historial`
  // y otra en `entradas`). Al sustituir por fecha (2 y 3) se compara con el sello de **la que estaba**, y si gana la que
  // llega, se queda con el id de la que estaba (y con su sello puesto al día). Así, en §5.3 (80,2 apuntado sin conexión
  // a las 7:00 que llega después del 80,5 de las 8:00 de otro aparato) queda 80,5, y repetir lo de las 7:00 tampoco
  // cambia nada. Lo que una versión más nueva le haya añadido a la pesada que se sustituye, se conserva.
  // En la cola se compacta con otra de la misma pesada (mismo id y día): corregir el peso tres veces sin conexión deja
  // la última.
  ponerPesada: {
    claves: () => [CLAVE_DATOS],
    datos: (a) => [dato(`${rutaPesada(a.id)}@${a.fecha}`)],
    aplicar(estados, a, ctx) {
      exigir(a && esId(a.id), "ponerPesada: id no válido");
      exigir(esFecha(a.fecha), "ponerPesada: fecha no válida");
      exigir(esNumero(a.peso) && a.peso > 0, "ponerPesada: peso no válido");
      exigir(a.motivo === undefined || typeof a.motivo === "string", "ponerPesada: motivo no válido");
      const doc = datosDe(estados);
      const pt = pesoDe(doc);
      const entradas = lista(pt.entradas);
      const historial = lista(pt.historial);
      const contenido = { fecha: a.fecha, peso: a.peso, atipico: !!a.atipico, motivo: a.motivo || "" };
      const sustituir = (p) => ({ ...p, ...contenido });
      const poner = (idSello, cambios) => {
        if (!gana(ctx, doc, rutaPesada(idSello))) return hecha();
        return aplicada({ ...conSello(doc, rutaPesada(idSello), ctx), pesoTracking: { ...pt, ...cambios } });
      };
      // En el ciclo abierto (como addPesoEntrada: si no había ciclo, empieza con esta fecha).
      const enCiclo = (nuevas) => ({ entradas: nuevas, cicloInicio: pt.cicloInicio || a.fecha });
      const mismoId = (p) => esObjeto(p) && p.id === a.id;
      // 1. Por id.
      const iE = entradas.findIndex(mismoId);
      if (iE >= 0) return poner(a.id, enCiclo(reemplazar(entradas, iE, sustituir(entradas[iE]))));
      const iH = historial.findIndex(mismoId);
      if (iH >= 0) return poner(a.id, { historial: reemplazar(historial, iH, sustituir(historial[iH])) });
      // 2. Por fecha, en el ciclo abierto.
      const iF = entradas.findIndex((p) => esObjeto(p) && p.fecha === a.fecha);
      if (iF >= 0) return poner(entradas[iF].id, enCiclo(reemplazar(entradas, iF, sustituir(entradas[iF]))));
      // 3. Antes del fin del último ciclo cerrado: a ese ciclo (si hay dos de ese día en `historial`, de dos ciclos que se
      // tocan, se sustituye la última, la del ciclo más reciente).
      const fin = finUltimoCiclo(pt.historialCiclos);
      if (fin && a.fecha < fin) {
        const iHF = ultimoIndice(historial, (p) => esObjeto(p) && p.fecha === a.fecha);
        if (iHF >= 0) return poner(historial[iHF].id, { historial: reemplazar(historial, iHF, sustituir(historial[iHF])) });
        return poner(a.id, { historial: insertarPorFecha(historial, { id: a.id, ...contenido }) });
      }
      // 4. Una nueva en el ciclo abierto, en su sitio por fecha.
      return poner(a.id, enCiclo(insertarPorFecha(entradas, { id: a.id, ...contenido })));
    },
  },
  // { cicloInicio, fecha, ajusteKcal, pesoNuevo, objetivo, anio }: cierra el ciclo (cerrarCicloPeso) con **lo que la
  // persona aceptó**, no con «aplicar sí/no» (que se recalcularía sobre pesadas que no ha visto): el ajuste de kcal que
  // vio (0 si no lo aceptó), el peso del perfil que vio (`null` si no lo aceptó) y la fase con que lo aceptó
  // (`argsCerrarCiclo`, abajo). Como cerrarCicloPeso: la tendencia y su nivel salen de las pesadas del ciclo (las que
  // haya en ese momento), las pesadas pasan a `historial`, se cierra la pausa abierta, el resumen va el primero de
  // `historialCiclos` (con los 12 últimos), se olvida el aviso de pesarse y, si el perfil cambia, se recalculan los
  // objetivos. Y además (diseño, §5.6):
  // - si en `historialCiclos` ya hay uno que empieza en `cicloInicio`, ya está hecha, en silencio: otro aparato lo cerró
  //   (también otro día) o se repite. Lo que se aceptó aquí se pierde, como se decidió en el diseño: el ciclo ya tiene su
  //   cierre. Basta con el inicio porque dos ciclos nunca empiezan el mismo día: solo se puede cerrar uno que lleve sus
  //   semanas y dos pesadas (`cicloListoParaCierre`, ui/peso/seguimiento.jsx), y el siguiente empieza el día del cierre
  //   o después;
  // - si el ciclo abierto no empieza en `cicloInicio` y no hay ninguno cerrado con ese inicio, se descarta (no debería
  //   pasar: los ciclos solo terminan cerrándose);
  // - si la fase ya no es la `objetivo` con que se aceptó (otro aparato cambió de fase entretanto, y eso puso la
  //   calibración a 0), cierra el ciclo pero **no suma** el ajuste: era para la fase anterior (R3-M5);
  // - si la calibración se decidió **después** de hacer el cierre (su sello es más nuevo: un cambio de fase hecho después
  //   en otro aparato la puso a 0), tampoco lo suma, aunque la fase vuelva a ser la aceptada (de definición a volumen y
  //   vuelta): ese cambio la dejó a 0 después del cierre, y así queda igual llegue antes uno u otro (si llegara antes el
  //   cierre, sumaría, y el cambio de fase la pondría a 0 al llegar). El resumen del ciclo dice entonces que el ajuste se
  //   aplicó (se aplicó, y la fase lo deshizo después), igual en los dos órdenes. Solo en un caso el resumen depende del
  //   orden: un cambio de fase hecho **antes** del cierre, que el aparato que cierra no había visto; la calibración, en
  //   cambio, queda a 0 siempre. Se mira el sello de la calibración y no el de la fase porque guardar la misma fase que
  //   ya había (desde un Perfil abierto con la de antes) sella la fase sin tocar la calibración, y ahí el ajuste vale;
  // - el peso del perfil solo se pone si gana a su último cambio (un cambio a mano hecho después en Perfil se queda).
  cerrarCiclo: {
    claves: () => [CLAVE_DATOS],
    aplicar(estados, a, ctx) {
      exigir(a && esFecha(a.cicloInicio) && esFecha(a.fecha), "cerrarCiclo: fechas no válidas");
      exigir(esNumero(a.ajusteKcal), "cerrarCiclo: ajuste no válido");
      exigir(a.pesoNuevo === null || (esNumero(a.pesoNuevo) && a.pesoNuevo > 0), "cerrarCiclo: peso no válido");
      exigir(a.objetivo === null || a.objetivo === undefined || typeof a.objetivo === "string", "cerrarCiclo: fase no válida");
      exigir(esNumero(a.anio), "cerrarCiclo: año no válido");
      const doc = datosDe(estados);
      const pt = pesoDe(doc);
      const ciclos = lista(pt.historialCiclos);
      if (ciclos.some((c) => esObjeto(c) && c.inicio === a.cicloInicio)) return hecha();
      if (pt.cicloInicio !== a.cicloInicio) return descartada();
      const entradas = lista(pt.entradas);
      const tendencia = calcularTendenciaPeso(entradas);
      const evaluacion = tendencia ? evaluarTendencia(tendencia.pctSemana, a.objetivo || undefined) : null;
      const antes = esObjeto(doc.perfil) ? doc.perfil : null;
      const calibracionDespues = !gana(ctx, doc, rutaPerfil("calibracionKcal"));
      const ajusteAplicado = a.ajusteKcal !== 0 && (calibracionDespues || faseDe(antes) === faseDe({ objetivo: a.objetivo }));
      const sumaAjuste = ajusteAplicado && !calibracionDespues;
      let d = doc;
      let perfil = antes;
      if (sumaAjuste) {
        perfil = { ...(perfil || {}), calibracionKcal: ((antes && antes.calibracionKcal) || 0) + a.ajusteKcal };
        if (gana(ctx, d, rutaPerfil("calibracionKcal"))) d = conSello(d, rutaPerfil("calibracionKcal"), ctx);
      }
      let pesoActualizado = false;
      if (a.pesoNuevo !== null && ganaTodas(ctx, d, [RUTA_PERFIL, rutaPerfil("peso")])) {
        perfil = { ...(perfil || {}), peso: a.pesoNuevo };
        d = conSello(d, rutaPerfil("peso"), ctx);
        pesoActualizado = true;
      }
      // Si quedaba una pausa abierta, se cierra también aquí, para no dejar en el historial un hueco sin fin.
      const pausasCerradas = lista(pt.pausas).map((p) => (esObjeto(p) && p.fin === null ? { ...p, fin: a.fecha } : p));
      const archivado = {
        inicio: a.cicloInicio,
        fin: a.fecha,
        pctSemana: tendencia ? tendencia.pctSemana : null,
        nivel: evaluacion ? evaluacion.nivel : null,
        ajusteKcalAplicado: ajusteAplicado ? a.ajusteKcal : 0,
        pesoActualizado,
        pausas: pausasCerradas,
      };
      const ptNuevo = {
        ...pt,
        entradas: [],
        historial: [...lista(pt.historial), ...entradas],
        cicloInicio: null,
        historialCiclos: [archivado, ...ciclos].slice(0, 12),
        pausas: [],
      };
      // El aviso de pesarse se olvida con el ciclo, salvo que se haya cerrado después en otro aparato.
      if (gana(ctx, d, RUTA_RECORDATORIO)) {
        ptNuevo.recordatorioDescartadoFecha = null;
        d = conSello(d, RUTA_RECORDATORIO, ctx);
      }
      // Cerrar el ciclo también decide sobre la pausa (la cierra): una «pausar» hecha antes que llegue después no vuelve a
      // abrir una en el ciclo siguiente.
      if (gana(ctx, d, RUTA_PAUSAS)) d = conSello(d, RUTA_PAUSAS, ctx);
      const fuera = { ...d, pesoTracking: ptNuevo };
      return aplicada(perfil !== antes ? conPerfil(doc, fuera, perfil, a, ctx) : fuera);
    },
  },
  // { fecha, motivo }: pausa el ciclo (pausarCiclo). No hace nada si ya hay una pausa abierta. Si el ciclo está pausado
  // o no es **un solo dato** con su sello (`pesoTracking.pausas`), que pausar, reanudar y cerrar el ciclo comparten: se
  // queda la última decisión. Así, una pausa hecha sin conexión antes de que el otro aparato reanudara no vuelve a
  // abrirse al llegar, y una «pausar» repetida tras reanudar (una respuesta perdida) tampoco.
  pausarCiclo: {
    claves: () => [CLAVE_DATOS],
    aplicar(estados, a, ctx) {
      exigir(a && esFecha(a.fecha), "pausarCiclo: fecha no válida");
      exigir(a.motivo === undefined || typeof a.motivo === "string", "pausarCiclo: motivo no válido");
      const doc = datosDe(estados);
      const pt = pesoDe(doc);
      const pausas = lista(pt.pausas);
      if (!gana(ctx, doc, RUTA_PAUSAS) || hayPausaAbierta(pausas)) return hecha();
      return aplicada({ ...conSello(doc, RUTA_PAUSAS, ctx), pesoTracking: { ...pt, pausas: [...pausas, { inicio: a.fecha, fin: null, motivo: a.motivo || "" }] } });
    },
  },
  // { fecha }: reanuda (reanudarCiclo): cierra la pausa abierta, si la hay (la última).
  reanudarCiclo: {
    claves: () => [CLAVE_DATOS],
    aplicar(estados, a, ctx) {
      exigir(a && esFecha(a.fecha), "reanudarCiclo: fecha no válida");
      const doc = datosDe(estados);
      const pt = pesoDe(doc);
      const pausas = lista(pt.pausas);
      if (!gana(ctx, doc, RUTA_PAUSAS) || !hayPausaAbierta(pausas)) return hecha();
      const ultima = pausas.length - 1;
      return aplicada({ ...conSello(doc, RUTA_PAUSAS, ctx), pesoTracking: { ...pt, pausas: reemplazar(pausas, ultima, { ...pausas[ultima], fin: a.fecha }) } });
    },
  },
  // { cambios, quitar? }: la configuración del seguimiento (actualizarConfigPeso: hoy, las pesadas a la semana y las
  // semanas del ciclo), cada campo con su sello. Lo que no es configuración (las pesadas, los ciclos, las pausas) tiene
  // sus propias operaciones: aquí lanza.
  configurarPeso: {
    claves: () => [CLAVE_DATOS],
    datos: (a) => datosDeEdicion(a, rutaConfigPeso),
    aplicar(estados, a, ctx) {
      const campos = camposEditados(a, "configurarPeso");
      exigir(![...campos.cambios.map(([c]) => c), ...campos.quitar].some((c) => ESTRUCTURA_PESO.includes(c)), "configurarPeso: eso no es configuración");
      const doc = datosDe(estados);
      const r = editarCampos(pesoDe(doc), doc, campos, ctx, rutaConfigPeso);
      if (!r.cambia) return hecha();
      return aplicada({ ...r.doc, pesoTracking: r.objeto });
    },
  },
  // { fecha }: cierra el aviso de pesarse de ese día (descartarRecordatorioHoy).
  descartarRecordatorio: {
    claves: () => [CLAVE_DATOS],
    datos: () => [dato(RUTA_RECORDATORIO)],
    aplicar(estados, a, ctx) {
      exigir(a && esFecha(a.fecha), "descartarRecordatorio: fecha no válida");
      const doc = datosDe(estados);
      if (!gana(ctx, doc, RUTA_RECORDATORIO)) return hecha();
      return aplicada({ ...conSello(doc, RUTA_RECORDATORIO, ctx), pesoTracking: { ...pesoDe(doc), recordatorioDescartadoFecha: a.fecha } });
    },
  },
};

// ---------- Catálogo: alimentos, ingredientes, reglas y bloques ----------
// Cada objeto de una lista (`foods`, `ingredients`, `rules`, `blocks`) tiene su id. Crear lleva el objeto entero y no
// hace nada si ese id ya existe (o si un cambio más nuevo lo quitó); editar lleva solo los campos cambiados y se descarta
// si el objeto ya no existe (lo borró el otro aparato: aviso de D-R4-2); quitar deja su sello aunque ya no esté. Como
// las de hoy (upsert*, delete*, updateBlock), tocan todos los objetos con ese id si hubiera más de uno.

const rutaObjeto = (campoLista, id) => `${campoLista}.${id}`;
const rutaCampo = (campoLista, id) => (campo) => `${campoLista}.${id}.${campo}`;
const conId = (id) => (o) => esObjeto(o) && o.id === id;

function crearEn(campoLista, nombre, arg) {
  return {
    claves: () => [CLAVE_DATOS],
    aplicar(estados, a, ctx) {
      const obj = a && a[arg];
      exigir(esObjeto(obj) && esId(obj.id), `${nombre}: ${arg} no válido`);
      const doc = datosDe(estados);
      const objetos = lista(doc[campoLista]);
      if (objetos.some(conId(obj.id)) || !ganaTodas(ctx, doc, [campoLista, rutaObjeto(campoLista, obj.id)])) return hecha();
      return aplicada({ ...conSello(doc, rutaObjeto(campoLista, obj.id), ctx), [campoLista]: [...objetos, { ...obj }] });
    },
  };
}
function editarEn(campoLista, nombre) {
  return {
    claves: () => [CLAVE_DATOS],
    datos: (a) => (a && esId(a.id) ? datosDeEdicion(a, rutaCampo(campoLista, a.id)) : null),
    aplicar(estados, a, ctx) {
      exigir(a && esId(a.id), `${nombre}: id no válido`);
      const campos = camposEditados(a, nombre);
      const doc = datosDe(estados);
      const objetos = lista(doc[campoLista]);
      if (!objetos.some(conId(a.id))) return descartada();
      const r = camposQueGanan(doc, campos, ctx, rutaCampo(campoLista, a.id), [campoLista, rutaObjeto(campoLista, a.id)]);
      if (!r.cambia) return hecha();
      // A todos los que tengan ese id (no debería haber más de uno), como el `map` de los upsert de hoy.
      return aplicada({ ...r.doc, [campoLista]: objetos.map((o) => (conId(a.id)(o) ? aplicarCampos(o, r.ganan) : o)) });
    },
  };
}
function quitarEn(campoLista, nombre, despues = (doc) => doc) {
  return {
    claves: () => [CLAVE_DATOS],
    aplicar(estados, a, ctx) {
      exigir(a && esId(a.id), `${nombre}: id no válido`);
      const doc = datosDe(estados);
      const ruta = rutaObjeto(campoLista, a.id);
      if (!ganaTodas(ctx, doc, [campoLista, ruta])) return hecha();
      const quitado = { ...conSello(doc, ruta, ctx), [campoLista]: lista(doc[campoLista]).filter((o) => !conId(a.id)(o)) };
      return aplicada(despues(quitado, a.id));
    },
  };
}

// Al quitar un alimento, se desvincula de los ingredientes que lo usaban (deleteFood), para no dejar referencias rotas
// que darían macros incorrectos sin avisar. No lleva sello: no es una decisión sobre ese ingrediente, sino una
// consecuencia, y así un cambio de alimento de ese ingrediente hecho antes en otro aparato (a otro alimento) se queda
// llegue cuando llegue. Como hoy, la composición de los platos no se toca. La despensa la limpia, desde S4b,
// `quitarAlimentoConDespensa` (logica/despensa-operaciones.js), que aplica esta misma operación. El enlace automático de migrateData (AUTO_LINK) no lo vuelve a enlazar con uno de la semilla:
// no se aplica a un documento que ya va por el motor.
function desvincularAlimento(doc, id) {
  const ingredientes = lista(doc.ingredients);
  if (!ingredientes.some((i) => esObjeto(i) && i.foodId === id)) return doc;
  return {
    ...doc,
    ingredients: ingredientes.map((i) => {
      if (!esObjeto(i) || i.foodId !== id) return i;
      const { foodId, ...resto } = i;
      return resto;
    }),
  };
}

// ---------- Grupos del catálogo (diseño 14) ----------
// Hasta noviembre de 2026 los grupos (bloques) eran los heredados de la semilla de antes del 14-sep: no se creaban ni se
// borraban, y las cuentas nuevas no tenían ninguno (ni el de platos cerrados, así que «Guardar como plato cerrado» no hacía
// nada). Ahora se crean, se editan y se borran con estas operaciones. La regla de cuándo un grupo usa su patrón y el porqué
// de los números en cada plato, en logica/grupos.js.

const PATRON_VACIO = () => [{ counts: [] }, { counts: [] }];
// Lo que editarGrupo cambia del grupo y de cada plato. Una operación nunca cambia de significado: si un día hiciera falta
// editar otro campo, sería otra operación.
const CAMPOS_GRUPO = ["name", "cicloFrecuencia"];
const CAMPOS_PLATO_GRUPO = ["peso", "vecesSemanas"];
const MODOS_GRUPO = ["semanal", "veces"];
const rutaModo = (id) => `blocks.${id}.weeklyPattern`;
const esVecesDelGrupo = (n) => Number.isInteger(n) && n >= 1;
const esPeso = (n) => esNumero(n) && n >= 0;

// ¿Son válidos los cambios de un plato en editarGrupo? Solo peso (≥ 0) y los dos números de cada semana.
function cambiosDePlatoValidos(c) {
  return esObjeto(c) && Object.keys(c).every((k) => CAMPOS_PLATO_GRUPO.includes(k)) &&
    (c.peso === undefined || esPeso(c.peso)) && (c.vecesSemanas === undefined || numerosValidos(c.vecesSemanas));
}

const crearGrupoBase = crearEn("blocks", "crearBloque", "bloque");
const OPERACIONES_GRUPOS = {
  // { bloque }: «Crear grupo» en Proteínas. Solo de proteína: el generador y las pantallas solo usan los de proteína y el
  // de cerrados (que crea crearPlatoCerrado), y un grupo de otra carpeta quedaría escondido con sus platos para siempre.
  // Como crear de siempre: nada si ese id ya está o un cambio más nuevo lo quitó.
  crearBloque: {
    claves: () => [CLAVE_DATOS],
    aplicar(estados, a, ctx) {
      const b = a && a.bloque;
      exigir(esObjeto(b) && esId(b.id) && b.category === "proteina", "crearBloque: solo un grupo de proteína con su id");
      return crearGrupoBase.aplicar(estados, a, ctx);
    },
  },
  // { plato }: un plato cerrado nuevo («Añadir plato cerrado» o «¿Qué cocino?» → «Guardar como plato cerrado»). Va al grupo
  // de cerrados de la cuenta, el primero (el que lee el generador), y si no hay ninguno lo crea antes, con el id fijo
  // (ID_GRUPO_CERRADOS) y 1 vez cada 2 semanas (decisión de Pablo). El grupo lo elige la operación **al aplicarse**, en el
  // servidor, no la pantalla: si dos aparatos guardan a la vez su primer plato cerrado sin conexión, el primero que llega
  // crea el grupo y el segundo lo encuentra; y aunque los dos lo crearan en su pantalla, sería el mismo id. Así nunca hay
  // dos grupos de cerrados con los platos repartidos y uno invisible. En orden: el plato ya está (repetida) o un cambio más
  // nuevo lo quitó → nada.
  crearPlatoCerrado: {
    claves: () => [CLAVE_DATOS],
    aplicar(estados, a, ctx) {
      const p = a && a.plato;
      exigir(esObjeto(p) && esId(p.id) && p.category === "cerrado", "crearPlatoCerrado: un plato cerrado con su id");
      const doc = datosDe(estados);
      const platos = lista(doc.ingredients);
      const ruta = rutaObjeto("ingredients", p.id);
      if (platos.some(conId(p.id)) || !ganaTodas(ctx, doc, [RUTA_INGREDIENTES, ruta])) return hecha();
      let d = doc;
      let grupo = grupoDeCerrados(doc.blocks);
      if (!grupo) {
        grupo = { id: ID_GRUPO_CERRADOS, category: "cerrado", cicloFrecuencia: 1 };
        d = { ...conSello(d, rutaObjeto("blocks", grupo.id), ctx), blocks: [...lista(doc.blocks), grupo] };
      }
      return aplicada({ ...conSello(d, ruta, ctx), ingredients: [...platos, { ...p, blockId: grupo.id }] });
    },
  },
  // { miembro }: un plato nuevo de un grupo de proteína («Añadir al grupo»). En orden:
  // 1. el plato ya está → nada (repetida);
  // 2. la operación no gana al sello del plato o de la lista (igual incluido, como crear de siempre) → nada, en silencio.
  //    Es el caso de una respuesta perdida con el grupo borrado en medio: quitarBloque deja en cada plato el sello más
  //    nuevo, así que la repetición no lo vuelve a crear ni avisa de algo que sí se guardó;
  // 3. el grupo ya no existe (lo ha borrado otro aparato) → descartada, con el aviso de D-R4-2: nunca queda un plato con
  //    un `blockId` que no existe, que no se vería en ninguna pantalla.
  // Un plato cerrado va siempre con crearPlatoCerrado, y uno de otra carpeta que la de su grupo es un fallo de la pantalla.
  crearMiembro: {
    claves: () => [CLAVE_DATOS],
    aplicar(estados, a, ctx) {
      const m = a && a.miembro;
      exigir(esObjeto(m) && esId(m.id) && esId(m.blockId), "crearMiembro: un plato con su id y su grupo");
      exigir(m.category !== "cerrado", "crearMiembro: un plato cerrado va con crearPlatoCerrado");
      const doc = datosDe(estados);
      const platos = lista(doc.ingredients);
      const ruta = rutaObjeto("ingredients", m.id);
      if (platos.some(conId(m.id)) || !ganaTodas(ctx, doc, [RUTA_INGREDIENTES, ruta])) return hecha();
      const grupo = lista(doc.blocks).find(conId(m.blockId));
      if (!grupo) return descartada();
      exigir(grupo.category === m.category, "crearMiembro: el plato no es de la carpeta de su grupo");
      return aplicada({ ...conSello(doc, ruta, ctx), ingredients: [...platos, { ...m }] });
    },
  },
  // { id, cambios, modo?, miembros? }: guardar el editor de un grupo de proteína. Cada cosa con su sello, como editar:
  // - `cambios`: el nombre y las veces (`cambios`, como editarBloque, sin `quitar`: los dos son obligatorios);
  // - `modo`: "semanal" o "veces", **solo si la persona ha cambiado la opción** (lo decide opGrupo). Su sello es el de
  //   `weeklyPattern` (la decisión del modo); lo que contiene el patrón no viaja nunca, porque se rehace con los números de
  //   los platos (aplicada → patronesAlDia). Así, un número cambiado en un aparato que no ha visto que el otro pasó el grupo
  //   a «X veces» no vuelve a poner el patrón (ronda 1 de la revisión del diseño, M1). «semanal» pone uno vacío si no tiene
  //   (o si el que tiene no es de dos semanas: logica/grupos.js); «veces» lo quita;
  // - `miembros`: `{ <id>: { peso?, vecesSemanas? } }`, cada campo con su sello. Un plato que ya no está (o que ya no es
  //   de este grupo) se salta.
  // Resultado: descartada si el grupo ya no existe (D-R4-2); si no gana nada, descartada si faltaba alguno de los platos
  // cambiados (como editarIngrediente con un plato borrado) y hecha si no.
  editarGrupo: {
    claves: () => [CLAVE_DATOS],
    datos: (a) => {
      if (!a || !esId(a.id) || !esObjeto(a.cambios)) return null;
      const r = Object.keys(a.cambios).map((c) => dato(`blocks.${a.id}.${c}`));
      if (a.modo !== undefined) r.push(dato(rutaModo(a.id)));
      if (esObjeto(a.miembros)) {
        for (const [mid, c] of Object.entries(a.miembros)) if (esObjeto(c)) Object.keys(c).forEach((k) => r.push(dato(`ingredients.${mid}.${k}`)));
      }
      return r;
    },
    aplicar(estados, a, ctx) {
      exigir(a && esId(a.id) && esObjeto(a.cambios), "editarGrupo: grupo o cambios no válidos");
      exigir(Object.keys(a.cambios).every((c) => CAMPOS_GRUPO.includes(c)), "editarGrupo: un campo del grupo no se puede editar");
      exigir(a.cambios.name === undefined || esTexto(a.cambios.name), "editarGrupo: nombre no válido");
      exigir(a.cambios.cicloFrecuencia === undefined || esVecesDelGrupo(a.cambios.cicloFrecuencia), "editarGrupo: veces no válidas");
      exigir(a.modo === undefined || MODOS_GRUPO.includes(a.modo), "editarGrupo: modo no válido");
      exigir(a.miembros === undefined || (esObjeto(a.miembros) &&
        Object.entries(a.miembros).every(([mid, c]) => esId(mid) && cambiosDePlatoValidos(c))), "editarGrupo: platos no válidos");
      const doc = datosDe(estados);
      const bloques = lista(doc.blocks);
      const grupo = bloques.find(conId(a.id));
      if (!grupo) return descartada();
      const padres = ["blocks", rutaObjeto("blocks", a.id)];
      const r = camposQueGanan(doc, { cambios: Object.entries(a.cambios), quitar: [] }, ctx, rutaCampo("blocks", a.id), padres);
      let d = r.doc;
      let cambia = r.cambia;
      let nuevo = r.cambia ? aplicarCampos(grupo, r.ganan) : grupo;
      if (a.modo !== undefined && ganaTodas(ctx, d, [...padres, rutaModo(a.id)])) {
        d = conSello(d, rutaModo(a.id), ctx);
        cambia = true;
        if (a.modo === "semanal" && !tienePatron(nuevo)) nuevo = { ...nuevo, weeklyPattern: PATRON_VACIO() };
        if (a.modo === "veces" && nuevo.weeklyPattern !== undefined) {
          nuevo = { ...nuevo };
          delete nuevo.weeklyPattern;
        }
      }
      let platos = lista(doc.ingredients);
      let faltaAlguno = false;
      for (const [mid, c] of Object.entries(a.miembros || {})) {
        if (!platos.some((p) => conId(mid)(p) && p.blockId === a.id)) {
          faltaAlguno = true;
          continue;
        }
        const rp = camposQueGanan(d, { cambios: Object.entries(c), quitar: [] }, ctx, rutaCampo("ingredients", mid), [RUTA_INGREDIENTES, rutaObjeto("ingredients", mid)]);
        if (!rp.cambia) continue;
        d = rp.doc;
        cambia = true;
        platos = platos.map((p) => (conId(mid)(p) ? aplicarCampos(p, rp.ganan) : p));
      }
      if (!cambia) return faltaAlguno ? descartada() : hecha();
      return aplicada({ ...d, blocks: bloques.map((b) => (conId(a.id)(b) ? nuevo : b)), ingredients: platos });
    },
  },
  // { id }: borrar un grupo de proteína (decisión de Pablo: sus platos se borran con él, después de un aviso que los
  // nombra). Se lleva **todo plato con ese `blockId`** en ese momento, también si el grupo ya no está (no queda ninguno
  // escondido), y deja el sello del grupo y el de cada plato: en cada plato, el más nuevo entre el suyo y el que tuviera
  // (así una creación repetida tras una respuesta perdida no lo vuelve a poner, y una hecha después no sale ganando ni
  // perdiendo por el borrado; crearMiembro). Un plato que otro aparato le añadió y que llegó antes que el borrado se va
  // también, aunque no saliera en el aviso: es lo que se espera de borrar un grupo, y la otra salida (un plato que no se ve
  // en ninguna pantalla) es peor. El grupo de cerrados no se borra (decisión de Pablo, D7): ninguna pantalla lo manda.
  quitarBloque: {
    claves: () => [CLAVE_DATOS],
    aplicar(estados, a, ctx) {
      exigir(a && esId(a.id), "quitarBloque: id no válido");
      const doc = datosDe(estados);
      const bloques = lista(doc.blocks);
      const grupo = bloques.find(conId(a.id));
      exigir(!grupo || grupo.category !== "cerrado", "quitarBloque: el grupo de platos cerrados no se borra");
      const ruta = rutaObjeto("blocks", a.id);
      if (!ganaTodas(ctx, doc, ["blocks", ruta])) return hecha();
      let d = conSello(doc, ruta, ctx);
      const delGrupo = (p) => esObjeto(p) && p.blockId === a.id;
      const platos = lista(doc.ingredients);
      for (const p of platos.filter(delGrupo)) {
        const rp = esId(p.id) ? rutaObjeto("ingredients", p.id) : null;
        if (rp && gana(ctx, d, rp)) d = conSello(d, rp, ctx);
      }
      const quedan = platos.some(delGrupo) ? platos.filter((p) => !delGrupo(p)) : doc.ingredients;
      return aplicada({ ...d, blocks: bloques.filter((b) => !conId(a.id)(b)), ingredients: quedan });
    },
  },
};

const OPERACIONES_CATALOGO = {
  // { alimento } · { id, cambios, quitar? } · { id }: upsertFood (crear o editar, según si ya está) y deleteFood. Un
  // alimento de la semilla quitado así no vuelve con la migración (logica/migraciones.js, `decidido`), ni un campo suyo
  // dejado en blanco.
  crearAlimento: crearEn("foods", "crearAlimento", "alimento"),
  editarAlimento: editarEn("foods", "editarAlimento"),
  quitarAlimento: quitarEn("foods", "quitarAlimento", desvincularAlimento),
  // { ingrediente } · { id, cambios, quitar? } · { id }: upsertIngredient y deleteIngredient (como hoy, las reglas que lo
  // nombran no se tocan).
  crearIngrediente: crearEn("ingredients", "crearIngrediente", "ingrediente"),
  editarIngrediente: editarEn("ingredients", "editarIngrediente"),
  quitarIngrediente: quitarEn("ingredients", "quitarIngrediente"),
  // { regla } · { id, cambios, quitar? } · { id }: upsertRule y deleteRule.
  crearRegla: crearEn("rules", "crearRegla", "regla"),
  editarRegla: editarEn("rules", "editarRegla"),
  quitarRegla: quitarEn("rules", "quitarRegla"),
  // { id, cambios, quitar? }: updateBlock (hoy, solo las veces del grupo de platos cerrados, desde su ventana de la
  // frecuencia; los de proteína se editan con editarGrupo, arriba).
  editarBloque: editarEn("blocks", "editarBloque"),
  ...OPERACIONES_GRUPOS,
};

// ---------- Comidas hechas ----------

export const rutaComida = (fecha, tipo) => `comidas.${fecha}.${tipo}`;

// Se exportan para logica/comidas-meses.js (R4, S5): mientras data-v1 esté en la versión 1, las comidas se siguen guardando
// aquí, exactamente con esta lógica (diseño de S5, §4.1, local/auditoria-2026-11/17-r4-s5-comidas-por-meses.md); desde la
// versión 2, en su mes. Desde S5b ya no están en OPERACIONES_DATOS: las del registro son las de comidas-meses.js, que las usan.
export const OPERACIONES_COMIDAS = {
  // { fecha, tipo, registro }: marca la comida como hecha ese día (toggleComidaCompletada con registro), con lo que se
  // comió (registroComida, logica/comida-real.js). El día lo decide la pantalla (hoy, al marcarla). Desde S4b la app manda
  // `ponerComidaConDespensa` (logica/despensa-operaciones.js), que aplica esta y, solo si se aplica, descuenta de la despensa.
  ponerComida: {
    claves: () => [CLAVE_DATOS],
    datos: (a) => [dato(rutaComida(a.fecha, a.tipo))],
    aplicar(estados, a, ctx) {
      exigir(a && esFecha(a.fecha) && esTexto(a.tipo), "ponerComida: comida no válida");
      exigir(esObjeto(a.registro), "ponerComida: registro no válido");
      const doc = datosDe(estados);
      const ruta = rutaComida(a.fecha, a.tipo);
      if (!gana(ctx, doc, ruta)) return hecha();
      const cc = esObjeto(doc.comidasCompletadas) ? doc.comidasCompletadas : {};
      const dia = esObjeto(cc[a.fecha]) ? cc[a.fecha] : {};
      return aplicada({ ...conSello(doc, ruta, ctx), comidasCompletadas: { ...cc, [a.fecha]: { ...dia, [a.tipo]: { ...a.registro } } } });
    },
  },
  // { fecha, tipo }: la desmarca (toggleComidaCompletada con `null`). Como hoy, el día se queda aunque quede vacío
  // (`{}`: no cuenta ninguna comida, y así es lo mismo que hacía la app).
  quitarComida: {
    claves: () => [CLAVE_DATOS],
    datos: (a) => [dato(rutaComida(a.fecha, a.tipo))],
    aplicar(estados, a, ctx) {
      exigir(a && esFecha(a.fecha) && esTexto(a.tipo), "quitarComida: comida no válida");
      const doc = datosDe(estados);
      const ruta = rutaComida(a.fecha, a.tipo);
      if (!gana(ctx, doc, ruta)) return hecha();
      const cc = esObjeto(doc.comidasCompletadas) ? doc.comidasCompletadas : {};
      const dia = { ...(esObjeto(cc[a.fecha]) ? cc[a.fecha] : {}) };
      delete dia[a.tipo];
      return aplicada({ ...conSello(doc, ruta, ctx), comidasCompletadas: { ...cc, [a.fecha]: dia } });
    },
  },
};

// ---------- Listas de la compra ----------
// `listaCompra` (Menú completo; hoy no se marca: su lista es la neta, con la despensa) y `listaCompraSimple` (Menú
// simple): `{ marcados: { <fila>: true }, generadoEn }`, donde `generadoEn` es el `generatedAt` del menú al que
// pertenece.

export const LISTAS_COMPRA = ["listaCompra", "listaCompraSimple"];
export const rutaFila = (campoLista, fila) => `${campoLista}.marcados.${fila}`;
const listaDe = (doc, campoLista) => (esObjeto(doc[campoLista]) ? doc[campoLista] : { marcados: {}, generadoEn: null });
const esGeneradoEn = (g) => g === null || typeof g === "string";

const OPERACIONES_LISTAS = {
  // { lista, generadoEn, fila, marcada }: tacha o destacha una fila (toggleMarcadoCompra, que alternaba: ahora es «pon»
  // o «quita», con la fila y lo que se quiere). Se descarta si la lista ya es la de otro menú (`generadoEn` distinto: el
  // otro aparato generó o deshizo entretanto). Una fila marcada antes de que se reiniciara la lista no vuelve, aunque el
  // menú sea el mismo (deshacer hasta él).
  marcarFila: {
    claves: () => [CLAVE_DATOS],
    datos: (a) => [dato(`${rutaFila(a.lista, a.fila)}@${a.generadoEn}`)],
    aplicar(estados, a, ctx) {
      exigir(a && LISTAS_COMPRA.includes(a.lista) && esTexto(a.fila), "marcarFila: fila no válida");
      exigir(esGeneradoEn(a.generadoEn) && typeof a.marcada === "boolean", "marcarFila: datos no válidos");
      const doc = datosDe(estados);
      const lc = listaDe(doc, a.lista);
      const ruta = rutaFila(a.lista, a.fila);
      if (!gana(ctx, doc, ruta)) return hecha();
      if ((lc.generadoEn ?? null) !== a.generadoEn) return descartada();
      if (!gana(ctx, doc, a.lista)) return hecha();
      const marcados = { ...(esObjeto(lc.marcados) ? lc.marcados : {}) };
      if (a.marcada) marcados[a.fila] = true;
      else delete marcados[a.fila];
      return aplicada({ ...conSello(doc, ruta, ctx), [a.lista]: { ...lc, marcados } });
    },
  },
  // { lista, generadoEn }: una lista nueva, sin nada tachado, para el menú de `generadoEn` (lo que hacían generar y
  // deshacer un menú entre S2b y S4a, cuando los menús aún iban por el camino de antes). Desde S4a, `generarMenu` y
  // `deshacerMenu` lo hacen dentro de su propia operación (logica/menu-operaciones.js) y ya nadie manda esta; se queda en
  // el registro porque una cola de antes puede tenerla (una operación nunca se quita: §5.1, regla 7). Conserva lo que una
  // versión más nueva le haya añadido a la lista (§5.1, regla 6). Se queda la lista del reinicio hecho más tarde.
  reiniciarLista: {
    claves: () => [CLAVE_DATOS],
    aplicar(estados, a, ctx) {
      exigir(a && LISTAS_COMPRA.includes(a.lista) && esGeneradoEn(a.generadoEn), "reiniciarLista: datos no válidos");
      return reiniciarListaEnDatos(estados, a.lista, a.generadoEn, ctx) || hecha();
    },
  },
};

// Lo que hace `reiniciarLista`, para las operaciones de los menús (logica/menu-operaciones.js, desde S4: `generarMenu` y
// `deshacerMenu` reinician la lista dentro de su propia transacción, que es lo que dejó pendiente S2b). Devuelve el
// resultado «aplicada» con el `data-v1` nuevo, o null si no gana al sello de la lista (hay un reinicio más nuevo, por
// ejemplo de una `reiniciarLista` de una cola de antes de S4). `reiniciarLista` no cambia de significado (§5.1, regla 7):
// usa esto mismo.
export function reiniciarListaEnDatos(estados, lista, generadoEn, ctx) {
  exigir(LISTAS_COMPRA.includes(lista) && esGeneradoEn(generadoEn), "reiniciar la lista: datos no válidos");
  const doc = datosDe(estados);
  if (!gana(ctx, doc, lista)) return null;
  return aplicada({ ...conSello(doc, lista, ctx), [lista]: { ...listaDe(doc, lista), marcados: {}, generadoEn } });
}

// Todas, por nombre, para el registro del motor (logica/sincro-registro.js). Una operación nunca se quita ni cambia
// de significado (la cola puede tener operaciones de otra versión de la app): si hay que cambiar una, se crea otra.
// Sin las de las comidas desde R4 · S5b: `ponerComida` y `quitarComida` están en el registro con el mismo nombre, pero son las de
// logica/comidas-meses.js (escriben aquí, con `OPERACIONES_COMIDAS`, mientras data-v1 esté en la versión 1, y en su mes desde la
// 2). Un nombre repetido entre áreas haría lanzar a `juntarAreas`.
export const OPERACIONES_DATOS = {
  ...OPERACIONES_PERFIL,
  ...OPERACIONES_PESO,
  ...OPERACIONES_CATALOGO,
  ...OPERACIONES_LISTAS,
};

// ---------- Para las pantallas ----------
// Lo que antes decidían los hooks dentro de su `setData`, sacado aquí (en S2a) para que la pantalla decida lo mismo al
// crear la operación (y tenga sus casos en validacion/). Lo usan las de «Lo que manda cada pantalla», al final.

// Lo que ha cambiado de un objeto entre que se abrió la pantalla (`antes`) y lo que se guarda (`despues`), para las
// operaciones «editar»: `{ cambios, quitar }` (un campo que deja de estar, o pasa a `undefined`, va en `quitar`).
// Compara como JSON (sincro-sellos.js, `iguales`): el orden de los campos de dentro no cuenta.
export function cambiosEntre(antes, despues) {
  const a = esObjeto(antes) ? antes : {};
  const d = esObjeto(despues) ? despues : {};
  const cambios = {};
  const quitar = [];
  for (const k of Object.keys(d)) if (d[k] !== undefined && !iguales(a[k], d[k])) cambios[k] = d[k];
  for (const k of Object.keys(a)) if (a[k] !== undefined && d[k] === undefined) quitar.push(k);
  return { cambios, quitar };
}

// Los datos de `ponerPesada` para apuntar `peso` el día `fecha` (addPesoEntrada): con el id de la pesada de ese día que
// ya se ve en el ciclo abierto, para corregirla, o con `idNuevo`.
export function argsPonerPesada(data, { peso, atipico, motivo }, { fecha, idNuevo }) {
  const pt = esObjeto(data && data.pesoTracking) ? data.pesoTracking : defaultPesoTracking();
  const deHoy = lista(pt.entradas).find((e) => esObjeto(e) && e.fecha === fecha);
  return { id: deHoy && esId(deHoy.id) ? deHoy.id : idNuevo, fecha, peso, atipico: !!atipico, motivo: motivo || "" };
}

// Los datos de `cerrarCiclo` con lo que la persona ve al cerrarlo (cerrarCicloPeso): el ajuste sugerido si lo acepta
// (`aplicarKcal`), la última pesada normal del ciclo si acepta ponerla como peso del perfil (`actualizarPeso`) y la fase
// del perfil en ese momento.
export function argsCerrarCiclo(data, { aplicarKcal, actualizarPeso }, { fecha, anio }) {
  const pt = esObjeto(data && data.pesoTracking) ? data.pesoTracking : defaultPesoTracking();
  const entradas = lista(pt.entradas);
  const objetivo = esObjeto(data && data.perfil) && typeof data.perfil.objetivo === "string" ? data.perfil.objetivo : null;
  const tendencia = calcularTendenciaPeso(entradas);
  const evaluacion = tendencia ? evaluarTendencia(tendencia.pctSemana, objetivo || undefined) : null;
  const ultimaNormal = [...entradas].reverse().find((e) => esObjeto(e) && !e.atipico);
  return {
    cicloInicio: pt.cicloInicio,
    fecha,
    ajusteKcal: aplicarKcal && evaluacion && evaluacion.sugerenciaKcal ? evaluacion.sugerenciaKcal : 0,
    pesoNuevo: actualizarPeso && ultimaNormal ? ultimaNormal.peso : null,
    objetivo,
    anio,
  };
}

// ---------- Lo que manda cada pantalla (S2b) ----------
// Cada función recibe lo que se ve ahora (`actual`: data-v1 tal como lo da el motor, con lo pendiente ya aplicado) y lo
// que pide la pantalla, y devuelve la operación que hay que hacer, `{ nombre, args }`, o `null` si no cambiaría nada. Lo
// que no cambia nada no crea una operación (diseño, §5.1, regla 3; documentacion/sincronizacion.md, «Cómo pasar una clave
// al motor», punto 3): tocar «Guardar» sin haber cambiado nada, o marcar lo que ya está marcado, crearía una operación con
// una hora más nueva que ganaría a un cambio que otro aparato ha hecho mientras tanto y que este aún no ha visto. Los
// hooks (ui/estado/perfil.js, peso.js, catalogo.js y menu.js) solo hacen `motor.hacer(nombre, args)` con lo que
// devuelven; aquí, sin React, tienen sus casos en validacion/.

const op = (nombre, args) => ({ nombre, args });

// Los campos que cambia una edición: los que la pantalla ha cambiado desde la copia con que empezó (`antes`) y que, además,
// no son ya lo que se ve (`actual`). Hacen falta las dos cosas:
// - frente a `antes`: un formulario abierto hace rato (Perfil, el editor de un plato) tiene los valores de cuando se abrió
//   en los campos que la persona no ha tocado; esos no se mandan, aunque otro aparato los haya cambiado entretanto (si no,
//   los devolvería a lo de antes: el Perfil abierto desde ayer que solo cambia el nombre, §5.3 del diseño);
// - frente a `actual`: lo que ya está así no se manda. Una pantalla que guarda `{ ...perfil, campo }` con el perfil de
//   ahora lleva iguales los campos que no edita, aunque no sean los de `antes`; y lo que otro aparato ya ha dejado igual no
//   hace falta repetirlo.
// Un campo que deja de estar (o pasa a `undefined`) va en `quitar`, salvo que ya no esté en lo que se ve o sea de
// `noQuitar`; los de `ignorar` no se mandan nunca. Devuelve `{ cambios, quitar? }`, o null si no queda nada.
export function cambiosParaEditar(antes, despues, actual, { noQuitar = [], ignorar = [] } = {}) {
  const base = cambiosEntre(antes, despues);
  const act = esObjeto(actual) ? actual : {};
  const cambios = {};
  for (const [campo, valor] of Object.entries(base.cambios)) {
    if (!ignorar.includes(campo) && !iguales(act[campo], valor)) cambios[campo] = valor;
  }
  const quitar = base.quitar.filter((campo) => !ignorar.includes(campo) && !noQuitar.includes(campo) && act[campo] !== undefined);
  if (!Object.keys(cambios).length && !quitar.length) return null;
  return quitar.length ? { cambios, quitar } : { cambios };
}

// Guardar en Perfil, Objetivo y actividad, Reparto de comidas o Ajustes (savePerfil): `despues` es el perfil que quiere la
// pantalla y `antes`, la copia de la que partió (la de cuando se abrió el formulario, o la que extiende con `...perfil`
// tras esperar algo, como el permiso de las notificaciones). Sin `antes` (undefined) se toma lo que se ve ahora: vale para
// lo que se aplica al momento de tocarlo. Un `antes` null es un perfil que aún no existe (quien saltó el alta). La
// calibración no la manda ninguna pantalla (la deciden el cierre de un ciclo y el cambio de fase; editarPerfil también la
// ignora), y lo que completa la migración no se quita nunca (CAMPOS_PERFIL_COMPLETABLES: volvería con su valor por
// defecto en la foto siguiente; sugerencia S2 de la revisión de S2a). `anio`: el de hoy, para la edad de los objetivos; `fecha`: el
// día de hoy, para el historial de decisiones.
export function opPerfil(actual, despues, antes, { anio, fecha }) {
  const perfilActual = esObjeto(actual && actual.perfil) ? actual.perfil : null;
  const desde = antes === undefined ? perfilActual : antes;
  const c = cambiosParaEditar(desde, despues, perfilActual, { noQuitar: CAMPOS_PERFIL_COMPLETABLES, ignorar: ["calibracionKcal"] });
  return c ? op("editarPerfil", { ...c, anio, ...(fecha ? { fecha } : {}) }) : null;
}

// Poner al día el historial de decisiones (ponerDecisionesAlDia), o null si no hay nada que apuntar: es lo que deja que abrir la app
// no escriba nada salvo la primera vez, tras un cambio de una copia vieja o en otra zona horaria. Se mira con la misma función
// que lo escribe, así que lo escrito nunca vuelve a pedirse. `zona`: la del aparato, si el navegador la dice.
export function opDecisionesAlDia(actual, { fecha, zona, ahora }) {
  if (!esObjeto(actual) || !actual.perfilOnboardingDone) return null;
  const z = esZona(zona) ? zona : null;
  if (iguales(decisionesAlAbrir(actual, { fecha, ahora, zona: z }), actual.decisiones)) return null;
  return op("ponerDecisionesAlDia", z ? { fecha, zona: z } : { fecha });
}

// «Repetir el cuestionario» (Ajustes): si el alta ya está abierta (otro aparato lo repitió), nada.
export function opRepetirCuestionario(actual) {
  return actual && actual.perfilOnboardingDone ? op("repetirCuestionario", {}) : null;
}

const pesoActual = (actual) => (esObjeto(actual && actual.pesoTracking) ? actual.pesoTracking : defaultPesoTracking());

// Apuntar `peso` el día `fecha` (addPesoEntrada), con argsPonerPesada: corrige la de ese día del ciclo abierto, si ya la
// hay, o apunta una con `idNuevo`. Si la de ese día ya es esa (el mismo peso, la misma marca de atípica y el mismo
// motivo), nada.
export function opPesada(actual, pesada, { fecha, idNuevo }) {
  const args = argsPonerPesada(actual, pesada, { fecha, idNuevo });
  const ya = lista(pesoActual(actual).entradas).find((e) => esObjeto(e) && e.id === args.id && e.fecha === args.fecha);
  if (ya && ya.peso === args.peso && !!ya.atipico === args.atipico && (ya.motivo || "") === args.motivo) return null;
  return op("ponerPesada", args);
}

// Pausar el ciclo (`fecha`: hoy) si no está ya en pausa, y reanudarlo si lo está.
export function opPausarCiclo(actual, motivo, { fecha }) {
  return hayPausaAbierta(lista(pesoActual(actual).pausas)) ? null : op("pausarCiclo", { fecha, motivo: motivo || "" });
}
export function opReanudarCiclo(actual, { fecha }) {
  return hayPausaAbierta(lista(pesoActual(actual).pausas)) ? op("reanudarCiclo", { fecha }) : null;
}

// La configuración del seguimiento (actualizarConfigPeso: `{ vecesSemana }` o `{ duracionSemanas }`): solo lo que no es
// ya así.
export function opConfigPeso(actual, cambio) {
  const pt = pesoActual(actual);
  const c = cambiosParaEditar(pt, { ...pt, ...cambio }, pt);
  return c ? op("configurarPeso", c) : null;
}

// Cerrar el aviso de pesarse de `fecha` (hoy), si no estaba ya cerrado ese día.
export function opDescartarRecordatorio(actual, { fecha }) {
  return pesoActual(actual).recordatorioDescartadoFecha === fecha ? null : op("descartarRecordatorio", { fecha });
}

// Cerrar el ciclo con lo que la persona ve al cerrarlo (argsCerrarCiclo). Sin ciclo abierto no hay nada que cerrar.
export function opCerrarCiclo(actual, decision, { fecha, anio }) {
  const args = argsCerrarCiclo(actual, decision, { fecha, anio });
  return esFecha(args.cicloInicio) ? op("cerrarCiclo", args) : null;
}

const OPS_CATALOGO = {
  foods: { crear: "crearAlimento", editar: "editarAlimento", quitar: "quitarAlimento", arg: "alimento" },
  ingredients: { crear: "crearIngrediente", editar: "editarIngrediente", quitar: "quitarIngrediente", arg: "ingrediente" },
  rules: { crear: "crearRegla", editar: "editarRegla", quitar: "quitarRegla", arg: "regla" },
};

// Guardar un alimento, un ingrediente o una regla (upsertFood, upsertIngredient, upsertRule). `campoLista`: foods,
// ingredients o rules. Crear o editar no se decide por si el id está en lo que se ve, sino por cómo se abrió el editor:
// - `antes === null`: se abrió para crear: crear, con el objeto entero;
// - `antes`, un objeto: se abrió con él: editar, solo lo cambiado desde entonces. Si ya no está en lo que se ve (lo ha
//   borrado otro aparato), se manda igualmente lo cambiado frente a esa copia: la operación se descarta al hacerla y sale
//   el aviso de D-R4-2, en vez de volver a crearlo con lo editado (D-R4-2, opción b);
// - sin `antes` (undefined): algo que se aplica al momento, como la afinidad de un combo desde el detalle de una comida:
//   editar el que hay con ese id en lo que se ve, o crear si no hay ninguno.
// Crear un plato de un grupo (diseño 14, grupos del catálogo) no es crearIngrediente:
// - uno de la carpeta `cerrado` va **siempre** con crearPlatoCerrado, traiga o no `blockId` (el grupo lo decide la
//   operación al aplicarse: así nunca hay dos grupos de cerrados);
// - uno con `blockId` (un plato de un grupo de proteína), con crearMiembro, que se descarta si el grupo ya no existe.
export function opGuardarEnCatalogo(actual, campoLista, nuevo, antes) {
  const nombres = OPS_CATALOGO[campoLista];
  if (!nombres || !esObjeto(nuevo) || !esId(nuevo.id)) return null;
  const objetos = lista(actual && actual[campoLista]);
  const desde = antes === undefined ? objetos.find(conId(nuevo.id)) || null : antes;
  if (desde === null && campoLista === "ingredients" && nuevo.category === "cerrado") {
    const { blockId, ...plato } = nuevo;
    return op("crearPlatoCerrado", { plato });
  }
  if (desde === null && campoLista === "ingredients" && esId(nuevo.blockId)) return op("crearMiembro", { miembro: { ...nuevo } });
  if (desde === null) return op(nombres.crear, { [nombres.arg]: { ...nuevo } });
  if (!esObjeto(desde) || !esId(desde.id)) return null;
  const visto = objetos.find(conId(desde.id));
  const c = cambiosParaEditar(desde, nuevo, visto || desde, { ignorar: ["id"] });
  return c ? op(nombres.editar, { id: desde.id, ...c }) : null;
}

// Borrar un alimento, un ingrediente o una regla (deleteFood, deleteIngredient, deleteRule). Se manda aunque ya no esté: un
// «quitar» también es una decisión con hora, y así lo que otro aparato pusiera antes no vuelve al llegar tarde.
export function opQuitarDelCatalogo(campoLista, id) {
  const nombres = OPS_CATALOGO[campoLista];
  return nombres && esId(id) ? op(nombres.quitar, { id }) : null;
}

// Cambiar un bloque (updateBlock, con `{ campo: valor }`): solo lo que no es ya así. Si el bloque ya no está, se manda
// igualmente (se descarta con el aviso de D-R4-2).
export function opBloque(actual, id, cambio) {
  if (!esId(id) || !esObjeto(cambio)) return null;
  const bloque = lista(actual && actual.blocks).find(conId(id));
  const desde = bloque || {};
  const c = cambiosParaEditar(desde, { ...desde, ...cambio }, desde, { ignorar: ["id"] });
  return c ? op("editarBloque", { id, ...c }) : null;
}

// «Crear grupo» en Proteínas: el nombre, las veces y si empieza en «Distinto cada semana» (con un patrón vacío, que se
// rellena con los números de los platos que se le añadan). `id`: uno nuevo, que decide la pantalla (uid()). Sin nombre o
// sin unas veces válidas (1-28, como la ventana de la frecuencia), nada: el editor no deja guardar así.
export function opCrearGrupo({ id, name, cicloFrecuencia, semanal }) {
  if (!esId(id) || !esTexto(name) || !esVecesDelGrupo(cicloFrecuencia)) return null;
  return op("crearBloque", {
    bloque: { id, name, category: "proteina", cicloFrecuencia, ...(semanal ? { weeklyPattern: PATRON_VACIO() } : {}) },
  });
}

// Guardar el editor de un grupo de proteína. `antes` es lo que enseñaba el editor al abrirse y `despues`, lo que tiene al
// guardar, los dos con la forma de `estadoEditorGrupo` (logica/grupos.js): `{ name, cicloFrecuencia, semanal, platos: {
// <id>: { peso, vecesSemanas } } }`. Como cambiosParaEditar: solo lo cambiado desde `antes` que no sea ya lo que se ve.
// - el nombre y las veces, en `cambios`;
// - el modo («Distinto cada semana» o «X veces»), en `modo` y **solo si la persona ha cambiado la opción**: se compara como
//   «tiene o no tiene patrón», nunca por su contenido (que es derivado: si se comparara el patrón entero, cambiar un número
//   de la tabla mandaría también el modo, con hora nueva, y volvería a poner el patrón que otro aparato acaba de quitar);
// - el peso y los números de cada plato, en `miembros`.
// Si el grupo ya no está en lo que se ve (lo ha borrado otro aparato), se compara con `antes` y se manda: la operación se
// descarta, con el aviso de D-R4-2. Sin nada cambiado, null.
export function opGrupo(actual, id, antes, despues) {
  if (!esId(id) || !esObjeto(antes) || !esObjeto(despues)) return null;
  const grupo = lista(actual && actual.blocks).find(conId(id));
  const visto = grupo ? estadoEditorGrupo(grupo, actual.ingredients) : antes;
  const delGrupo = (e) => ({ name: e.name, cicloFrecuencia: e.cicloFrecuencia });
  const c = cambiosParaEditar(delGrupo(antes), delGrupo(despues), delGrupo(visto));
  const args = { id, cambios: c ? c.cambios : {} };
  if (!!despues.semanal !== !!antes.semanal && !!despues.semanal !== !!visto.semanal) args.modo = despues.semanal ? "semanal" : "veces";
  const miembros = {};
  const platosAntes = esObjeto(antes.platos) ? antes.platos : {};
  const platosVistos = esObjeto(visto.platos) ? visto.platos : {};
  for (const [mid, p] of Object.entries(esObjeto(despues.platos) ? despues.platos : {})) {
    if (!esObjeto(platosAntes[mid])) continue;
    const cm = cambiosParaEditar(platosAntes[mid], p, platosVistos[mid] || platosAntes[mid]);
    if (cm && Object.keys(cm.cambios).length) miembros[mid] = cm.cambios;
  }
  if (Object.keys(miembros).length) args.miembros = miembros;
  if (!Object.keys(args.cambios).length && !args.modo && !args.miembros) return null;
  return op("editarGrupo", args);
}

// Borrar un grupo de proteína (con sus platos). Se manda aunque ya no esté, como los demás «quitar».
export function opQuitarGrupo(id) {
  return esId(id) ? op("quitarBloque", { id }) : null;
}

// Marcar o desmarcar una comida de `fecha` (toggleComidaCompletada): `registro` es lo que se comió (registroComida,
// logica/comida-real.js); `null` la desmarca; sin registro (undefined) alterna como antes (la marca como `{ hecha: true }`
// o la desmarca). Si ya está así, nada.
export function opComida(actual, { fecha, tipo, registro }) {
  const cc = esObjeto(actual && actual.comidasCompletadas) ? actual.comidasCompletadas : {};
  const ya = esObjeto(cc[fecha]) ? cc[fecha][tipo] : undefined;
  if (registro === null || (registro === undefined && ya)) return ya ? op("quitarComida", { fecha, tipo }) : null;
  const nuevo = registro === undefined ? { hecha: true } : registro;
  return iguales(ya, nuevo) ? null : op("ponerComida", { fecha, tipo, registro: nuevo });
}

// Tachar o destachar una fila de la lista de la compra (toggleMarcadoCompra, que alternaba): lo contrario de lo que se ve,
// con el `generadoEn` de la lista que se ve (si el otro aparato genera un menú entretanto, la marca se descarta).
export function opFila(actual, campoLista, fila) {
  const lc = esObjeto(actual && actual[campoLista]) ? actual[campoLista] : { marcados: {}, generadoEn: null };
  const marcados = esObjeto(lc.marcados) ? lc.marcados : {};
  return op("marcarFila", { lista: campoLista, generadoEn: lc.generadoEn ?? null, fila, marcada: !marcados[fila] });
}

// Una lista nueva, sin nada tachado, para el menú de `generadoEn` (lo que mandaban generar y deshacer un menú entre S2b y
// S4a). Si ya es esa y está vacía, nada. Un `generadoEn` que no sea texto (una entrada del historial sin fecha) cuenta como
// null, «sin menú». **Desde S4a la app ya no la usa**: generar y deshacer reinician la lista dentro de su propia operación
// (logica/menu-operaciones.js). Se queda con sus casos de validacion/ mientras exista la operación `reiniciarLista`, que no
// se puede quitar (puede quedar en colas de antes).
export function opReiniciarLista(actual, campoLista, generadoEn) {
  const g = typeof generadoEn === "string" ? generadoEn : null;
  const lc = esObjeto(actual && actual[campoLista]) ? actual[campoLista] : null;
  const vacia = !lc || !esObjeto(lc.marcados) || !Object.keys(lc.marcados).length;
  if (lc && vacia && (lc.generadoEn ?? null) === g) return null;
  return op("reiniciarLista", { lista: campoLista, generadoEn: g });
}
