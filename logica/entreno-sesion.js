// ---------- Entreno: la sesión en curso ----------
// Módulo de lógica pura (sin JSX, sin React): todo lo que se le puede hacer a un entreno mientras se
// está haciendo (añadir series, marcarlas, descansar, sustituir un ejercicio solo hoy, pausar...) y al
// terminarlo. Cada función recibe la sesión y devuelve una nueva, sin tocar la de entrada, así el hook
// (ui/estado/entreno.js) solo tiene que guardar lo que le devuelven, y cada operación se puede probar
// en validacion/ con una hora fija.
//
// Nada aquí mira el reloj: la hora llega siempre como `ahora` (milisegundos o texto ISO). El descanso y
// la duración se guardan como marcas de tiempo (`descanso.hasta`, `inicio`, `pausas`), no como cuentas
// atrás, para que sigan siendo exactos aunque el móvil se bloquee y el navegador pare los temporizadores
// (ver local/ideas/gimnasio/03-diseno-modulo-entreno.md, §5.4).
//
// Forma de la sesión: documentacion/entreno.md, «Modelo de datos». Ajustes que se usan aquí:
// { precargar, descansoSeg, descansoCalentamientoSeg }.
import { uid } from "comun";
import { planDeRutina, plantillaSerie } from "entreno-plan";

const ms = (t) => (typeof t === "number" ? t : new Date(t).getTime());
const iso = (t) => new Date(ms(t)).toISOString();

// Cuántas series lleva un ejercicio que se añade sin rutina y sin historial: tres es lo más habitual, y
// las que sobren se quitan solas al terminar (solo se guardan las hechas). Menos toques que ir
// añadiéndolas de una en una, que es lo que más importa mientras se entrena.
const SERIES_POR_DEFECTO = 3;

function serieVacia(tipo = "normal") {
  return { id: "sr_" + uid(), tipo, kg: null, reps: null, seg: null, km: null, rir: null, hecha: false };
}

const esCalentamiento = (s) => s && s.tipo === "calentamiento";

// Una serie de las que ya trae el ejercicio al empezar, con la marca de que lo que haya en ella lo pone la app («Series», más abajo), también si
// se queda vacía. Un calentamiento no la lleva: si pasa a serie normal y vuelve, sus kilos son los suyos.
const serieDePartida = (tipo = "normal") => ({ ...serieVacia(tipo), ...(tipo === "calentamiento" ? {} : { puesta: "valor" }) });

// Rellena las series con lo de la última vez. Si lo anterior trae el tipo de cada serie, se emparejan
// por clase (el calentamiento con el calentamiento y el resto con el resto, en orden), para que una
// serie de calentamiento de más o de menos no descuadre las demás; si no lo trae, en orden sin más.
function precargarSeries(series, anterior) {
  if (!anterior || !anterior.length) return series;
  const conTipo = anterior.every((a) => a.tipo);
  const deCalentamiento = anterior.filter(esCalentamiento);
  const resto = anterior.filter((a) => !esCalentamiento(a));
  let iCal = 0, iResto = 0;
  return series.map((s, i) => {
    let a;
    if (!conTipo) a = anterior[i];
    else if (esCalentamiento(s)) a = deCalentamiento[iCal++];
    else a = resto[iResto++];
    if (!a) return s;
    // Una serie unilateral (27-oct-2026) se precarga con sus dos lados.
    const lados = a.lados !== undefined ? { lados: a.lados, repsIzq: a.repsIzq ?? null, repsDer: a.repsDer ?? null } : {};
    return { ...s, kg: a.kg ?? null, reps: a.reps ?? null, seg: a.seg ?? null, km: a.km ?? null, ...lados };
  });
}

function nuevoEjercicio(ejercicioId, series, { descansoSeg = null, nota = "" } = {}) {
  return { inst: "ei_" + uid(), ejercicioId, sustituyeA: null, nota, descansoSeg, superserie: null, series };
}

// Cambia un ejercicio de la sesión por su `inst` (la instancia: el mismo ejercicio puede salir dos veces).
function cambiarEjercicio(s, inst, fn) {
  return { ...s, ejercicios: s.ejercicios.map((ej) => (ej.inst === inst ? fn(ej) : ej)) };
}
function cambiarSerie(s, inst, id, fn) {
  return cambiarEjercicio(s, inst, (ej) => ({ ...ej, series: ej.series.map((sr) => (sr.id === id ? fn(sr) : sr)) }));
}

// Descanso con el que entra un ejercicio en una rutina o en un entreno empezado de cero (G3, 25-oct-2026):
// el propio del ejercicio (su ficha) o, si no tiene, el de los ajustes. A partir de ahí es suyo: se cambia
// en la rutina o durante el entreno, y cambiar después el de los ajustes ya no lo mueve.
export function descansoInicial(id, { ajustes = {}, descansoDe = () => null } = {}) {
  return descansoDe(id) ?? ajustes.descansoSeg ?? null;
}

// Cuántas veces sale ya `id` en una lista de ejercicios antes de la posición `hasta`: con el mismo
// ejercicio dos veces en una rutina, el «anterior» del segundo es el del segundo (G4).
function ocurrenciaDe(lista, id, hasta = lista.length) {
  let n = 0;
  for (let i = 0; i < hasta; i++) if (lista[i].ejercicioId === id) n++;
  return n;
}

// ---------- Empezar ----------
// Desde una rutina (copia sus ejercicios, descansos, notas y nº y tipo de series) o vacía. Con
// `ajustes.precargar`, los kilos y repeticiones salen ya rellenos con lo de la última vez
// (`anteriorDe(id, { rutinaId, ocurrencia })` → series; en la app, el «anterior» equivalente de G4: lo de
// la última sesión de esa rutina si la hay); sin él, vacíos (la columna «anterior» los sigue enseñando al
// lado). `descansoDe(id)` es el
// descanso personalizado del ejercicio, si lo tiene: solo se usa si la rutina no trae uno (rutinas de
// antes de G3 que aún no han pasado por migrarCatalogo).
// Dos campos se ponen aquí y ya no cambian (diseño 19, §4), salvo la zona de un entreno al que se le escribe otra fecha al terminar:
// - `plan`: lo que tocaba, serie a serie (logica/entreno-plan.js), o null en un entreno libre;
// - `zona`: la zona horaria del aparato, que decide la pantalla (`inicio` va en UTC y no dice a qué hora local fue). Si el navegador no
//   la da, el campo no va: «no se sabe».
export function nuevaSesion({ rutina = null, ahora, ajustes = {}, anteriorDe = () => [], descansoDe = () => null, nombre = "", zona = null }) {
  const deRutina = (rutina && rutina.ejercicios) || [];
  const ejercicios = deRutina.map((re, i) => {
    let series = (re.series && re.series.length ? re.series : [{ tipo: "normal" }]).map((p) => serieDePartida(p.tipo || "normal"));
    if (ajustes.precargar) series = precargarSeries(series, anteriorDe(re.ejercicioId, { rutinaId: rutina.id, ocurrencia: ocurrenciaDe(deRutina, re.ejercicioId, i) }));
    return { ...nuevoEjercicio(re.ejercicioId, series, { descansoSeg: re.descansoSeg ?? descansoInicial(re.ejercicioId, { ajustes, descansoDe }), nota: re.nota || "" }), superserie: re.superserie || null };
  });
  return {
    id: "ses_" + uid(),
    nombre: (rutina && rutina.nombre) || nombre,
    rutinaId: rutina ? rutina.id : null,
    inicio: iso(ahora), fin: null, pausas: [],
    esfuerzo: null, nota: "", origen: "app", lote: null,
    ...(zona ? { zona } : {}),
    plan: rutina ? planDeRutina(rutina, ejercicios, !!ajustes.precargar) : null,
    ejercicios,
    descanso: null,
    actualizado: ms(ahora),
  };
}

// Añade ejercicios al final. Llevan tantas series como la última vez (rellenas si se precarga) o, sin
// historial, tres vacías, y su descanso inicial (ver descansoInicial).
export function anadirEjercicios(s, ids, { ajustes = {}, anteriorDe = () => [], descansoDe = () => null } = {}) {
  const vistos = [...s.ejercicios];
  const nuevos = ids.map((id) => {
    const anterior = anteriorDe(id, { rutinaId: s.rutinaId || null, ocurrencia: ocurrenciaDe(vistos, id) }) || [];
    vistos.push({ ejercicioId: id });
    let series = anterior.length ? anterior.map((a) => serieDePartida(a.tipo || "normal")) : Array.from({ length: SERIES_POR_DEFECTO }, () => serieDePartida());
    if (ajustes.precargar) series = precargarSeries(series, anterior);
    return nuevoEjercicio(id, series, { descansoSeg: descansoInicial(id, { ajustes, descansoDe }) });
  });
  return { ...s, ejercicios: [...s.ejercicios, ...nuevos] };
}

export function quitarEjercicio(s, inst) {
  return { ...s, ejercicios: s.ejercicios.filter((ej) => ej.inst !== inst) };
}

// ---------- Series ----------
// Poner un calentamiento delante (petición de Pablo, dic-2026). Con 41×10, 41×8 y 41×8 ya rellenas, quien quiere calentar antes toca
// «Añadir serie» y pasa la primera a calentamiento. Cambiando solo el tipo, el calentamiento se quedaba con los 41×10 de la primera serie de
// verdad y todas las demás heredaban lo de la siguiente. Ahora el calentamiento sale vacío y las demás siguen con lo suyo.
//
// Tres marcas, solo mientras el entreno está en curso (`terminarSesion` las quita), dicen de dónde sale cada número:
// - `puesta`, lo que hay escrito (o que no haya nada) es cosa de la app: "valor", en las series con las que empieza el ejercicio; "copia", en
//   una añadida. Escribir en la serie la borra (`editarSerie`): **lo que ha tecleado la persona, y lo que ha marcado como hecho, no se mueve ni
//   se vacía nunca**. Una añadida a la que se le ha elegido otro tipo (un drop al final) tampoco es ya un hueco libre;
// - `apartada`, en un calentamiento: lo que tenía cuando era una serie de verdad. Vuelve si se deshace el cambio o si después se añade una
//   serie, así que da igual hacerlo en un orden o en el otro;
// - `delante`, en un calentamiento: ocupa el hueco de una serie añadida, que se puso delante.
const CAMPOS_VALOR = ["kg", "reps", "seg", "km", "lados", "repsIzq", "repsDer"];
const MARCAS = ["puesta", "apartada", "delante"];

function sinCampos(objeto, campos) {
  return Object.fromEntries(Object.entries(objeto).filter(([c]) => !campos.includes(c)));
}
// `with`, `toSpliced` y `findLast` harían lo mismo, pero no los tienen los móviles de hace unos años.
const poner = (lista, i, x) => lista.map((y, k) => (k === i ? x : y));
const quitar = (lista, i) => lista.filter((_, k) => k !== i);
const meter = (lista, i, x) => [...lista.slice(0, i), x, ...lista.slice(i)];

const sinMarcas = (sr) => sinCampos(sr, MARCAS);
const vaciar = (sr) => ({ ...sinCampos(sr, [...MARCAS, ...CAMPOS_VALOR]), kg: null, reps: null, seg: null, km: null, rir: null });
const sinTocar = (sr) => !sr.hecha && ["kg", "reps", "seg", "km", "rir"].every((c) => sr[c] === null || sr[c] === undefined);

const apartar = (sr) => Object.fromEntries(["tipo", "puesta", ...CAMPOS_VALOR].filter((c) => sr[c] !== undefined).map((c) => [c, sr[c]]));

// Una serie más, con los valores de la última que no sea de calentamiento (lo normal es repetir peso), sin marcar. Tras solo
// calentamientos, vacía: sus kilos no son los de una serie de verdad.
function copiaDeLaUltima(series, base = serieVacia()) {
  const ultima = series.filter((sr) => !esCalentamiento(sr)).pop();
  if (!ultima) return base;
  return { ...base, kg: ultima.kg, reps: ultima.reps, seg: ultima.seg, km: ultima.km, puesta: "copia" };
}

// Dónde está el calentamiento que tiene apartada una serie que aún no ha vuelto a su sitio, o −1. Con varios, el último: es el que va pegado a
// las series que siguen. Si ya hay alguna serie de verdad hecha no se busca: la nueva saldría por encima de lo que ya se ha hecho.
function calentamientoConApartada(series) {
  if (series.some((sr) => sr.hecha && !esCalentamiento(sr))) return -1;
  return series.reduce((donde, sr, i) => (esCalentamiento(sr) && sr.apartada && sr.apartada.puesta === "valor" ? i : donde), -1);
}

// Devuelve a su sitio la serie que el calentamiento `i` tenía apartada: delante de las de verdad que lo siguen. La que vuelve se queda con el
// `id` (el plan se une por él, entreno-plan.js), y el calentamiento, con lo que se haya escrito en él, estrena uno. Si empezó vacía (la primera
// vez que se hace el ejercicio) no tiene ningún sitio que recuperar: con otras ya escritas va al final, como cualquier serie añadida.
function devolverApartada(series, i) {
  const cal = series[i];
  const nueva = serieVacia("calentamiento");
  const vuelve = { ...serieVacia(), id: cal.id, ...cal.apartada };
  const calentamiento = { ...nueva, ...sinMarcas(cal), id: nueva.id, delante: true };
  const resto = poner(series, i, calentamiento);
  if (sinTocar(vuelve) && resto.some((sr) => !esCalentamiento(sr) && !sinTocar(sr))) return [...resto, { ...copiaDeLaUltima(resto, vuelve), puesta: "valor" }];
  const siguiente = resto.findIndex((sr, k) => k > i && !esCalentamiento(sr));
  return meter(resto, siguiente < 0 ? resto.length : siguiente, vuelve);
}

export function anadirSerie(s, inst) {
  return cambiarEjercicio(s, inst, (ej) => {
    const i = calentamientoConApartada(ej.series);
    return { ...ej, series: i >= 0 ? devolverApartada(ej.series, i) : [...ej.series, copiaDeLaUltima(ej.series)] };
  });
}

export function quitarSerie(s, inst, id) {
  return cambiarEjercicio(s, inst, (ej) => ({ ...ej, series: ej.series.filter((sr) => sr.id !== id) }));
}

// La serie `i` pasa a calentamiento. Si lo que tiene lo puso la app y hay detrás una serie añadida sin tocar, el calentamiento es esa,
// vacía y puesta delante, y todas las demás se quedan como estaban, con su `id`. Si no la hay, se vacía ella y guarda lo que tenía.
function aCalentamiento(series, i) {
  const sr = series[i];
  if (sr.hecha || !sr.puesta) return poner(series, i, { ...sr, tipo: "calentamiento" });
  const anadida = sr.puesta === "copia" ? -1 : series.findIndex((x, k) => k > i && !x.hecha && x.puesta === "copia" && x.tipo === "normal");
  if (anadida < 0) return poner(series, i, { ...vaciar(sr), tipo: "calentamiento", apartada: apartar(sr) });
  const delante = { ...vaciar(series[anadida]), tipo: "calentamiento", delante: true };
  return meter(quitar(series, anadida), i, delante);
}

// Y al revés: el calentamiento `i` pasa a ser una serie de verdad. Si no se ha tocado, se deshace lo de arriba. Si ocupaba el hueco de una
// añadida y la siguiente ya es de la persona (ha escrito en ella, la ha hecho o le ha elegido el tipo), esa no se mueve: se rellena él, como
// cualquier serie añadida.
function aSerieDeVerdad(series, i, tipo) {
  const cal = series[i];
  const soloElTipo = poner(series, i, { ...sinMarcas(cal), tipo });
  if (!sinTocar(cal)) return soloElTipo;
  if (cal.apartada) return poner(series, i, { ...serieVacia(), id: cal.id, ...cal.apartada, tipo });
  const k = series.findIndex((x, n) => n > i && !esCalentamiento(x));
  if (!cal.delante || k < 0) return soloElTipo;
  if (series[k].hecha || !series[k].puesta || series[k].tipo !== "normal") return poner(series, i, copiaDeLaUltima(series, { ...sinMarcas(cal), tipo }));
  const resto = poner(quitar(series, k), i, { ...series[k], tipo });
  return [...resto, copiaDeLaUltima(resto, { ...serieVacia(), id: cal.id })];
}

export function cambiarTipoSerie(s, inst, id, tipo) {
  return cambiarEjercicio(s, inst, (ej) => {
    const i = ej.series.findIndex((sr) => sr.id === id);
    if (i < 0 || ej.series[i].tipo === tipo) return ej;
    if (tipo === "calentamiento") return { ...ej, series: aCalentamiento(ej.series, i) };
    if (esCalentamiento(ej.series[i])) return { ...ej, series: aSerieDeVerdad(ej.series, i, tipo) };
    return { ...ej, series: poner(ej.series, i, { ...ej.series[i], tipo }) };
  });
}

// `valores`: cualquiera de { kg, reps, seg, km, rir }, ya convertidos a kg y km. Desde aquí la serie es de quien la escribe (sin `puesta`).
export function editarSerie(s, inst, id, valores) {
  return cambiarSerie(s, inst, id, (sr) => ({ ...sinCampos(sr, ["puesta"]), ...valores }));
}

// Marca la serie como hecha y arranca el descanso: el del calentamiento si lo es; si no, el propio del
// ejercicio o, si no tiene, el de los ajustes. Con un descanso de 0 no se arranca ninguno.
export function marcarHecha(s, inst, id, ahora, ajustes = {}) {
  const ej = s.ejercicios.find((e) => e.inst === inst);
  const serie = ej && ej.series.find((sr) => sr.id === id);
  if (!serie) return s;
  const segundos = esCalentamiento(serie)
    ? (ajustes.descansoCalentamientoSeg ?? 60)
    : (ej.descansoSeg ?? ajustes.descansoSeg ?? 120);
  const t = ms(ahora);
  const marcada = cambiarSerie(s, inst, id, (sr) => ({ ...sr, hecha: true }));
  return { ...marcada, descanso: segundos > 0 ? { inicio: t, hasta: t + segundos * 1000, inst, avisado: false } : null };
}

// Deshacer el ✓: la serie vuelve a estar pendiente con sus valores intactos.
export function desmarcar(s, inst, id) {
  return cambiarSerie(s, inst, id, (sr) => ({ ...sr, hecha: false }));
}

// ---------- Descanso ----------
// Cambia el descanso de un ejercicio de la sesión (G3: acceso rápido durante el entreno). Vale para las
// series que se marquen a partir de ahora; el descanso que ya está corriendo no se toca (para eso están
// −15 y +15 en su barra). Si la sesión viene de una rutina, al terminar se ofrece pasarlo a ella (ver
// cambiosEstructurales).
export function descansoEjercicio(s, inst, segundos) {
  const valor = Math.max(0, Math.round(Number(segundos) || 0));
  return cambiarEjercicio(s, inst, (ej) => ({ ...ej, descansoSeg: valor }));
}

export function ajustarDescanso(s, segundos) {
  if (!s.descanso) return s;
  const hasta = Math.max(s.descanso.inicio, s.descanso.hasta + segundos * 1000);
  return { ...s, descanso: { ...s.descanso, hasta, avisado: false } };
}

export function saltarDescanso(s) {
  return { ...s, descanso: null };
}

// Se apunta que ya sonó el aviso del final del descanso, para no repetirlo al volver a la app.
export function descansoAvisado(s) {
  return s.descanso ? { ...s, descanso: { ...s.descanso, avisado: true } } : s;
}

// ---------- Ejercicios: sustituir, reordenar, nota ----------
// «Sustituir solo hoy» (petición repetida en las reseñas: la máquina está ocupada): cambia el ejercicio
// en esta sesión sin tocar la rutina. Se guarda cuál había (`sustituyeA`, el primero si se sustituye dos
// veces) para que al terminar no cuente como un cambio de la rutina. Si se vuelve al que había, no hay sustitución que recordar.
export function sustituirHoy(s, inst, nuevoId) {
  return cambiarEjercicio(s, inst, (ej) => {
    const original = ej.sustituyeA || ej.ejercicioId;
    return { ...ej, ejercicioId: nuevoId, sustituyeA: original === nuevoId ? null : original };
  });
}

export function reordenar(s, desde, hasta) {
  if (desde === hasta || desde < 0 || hasta < 0 || desde >= s.ejercicios.length || hasta >= s.ejercicios.length) return s;
  const ejercicios = [...s.ejercicios];
  const [movido] = ejercicios.splice(desde, 1);
  ejercicios.splice(hasta, 0, movido);
  return { ...s, ejercicios };
}

export function notaEjercicio(s, inst, texto) {
  return cambiarEjercicio(s, inst, (ej) => ({ ...ej, nota: texto }));
}

// ---------- Pausa ----------
// Para el cronómetro de duración (no el descanso, que sigue su curso: es tiempo real de reloj).
export function pausar(s, ahora) {
  if ((s.pausas || []).some((p) => p.fin === null)) return s;
  return { ...s, pausas: [...(s.pausas || []), { inicio: iso(ahora), fin: null }] };
}

export function reanudar(s, ahora) {
  return { ...s, pausas: (s.pausas || []).map((p) => (p.fin === null ? { ...p, fin: iso(ahora) } : p)) };
}

export const estaPausada = (s) => (s.pausas || []).some((p) => p.fin === null);

// ---------- El esfuerzo («¿Cómo de duro fue?») ----------
// Desde enero de 2027 se apunta del 1 al 10, de cuarto en cuarto, en `esfuerzo10`. Antes era `esfuerzo`, un entero del 1 al 5, y los entrenos
// de entonces lo conservan: ni se convierte ni se reescribe. Dos campos y no uno porque un 4 suelto no dice de qué escala es: con uno solo,
// una copia vieja de la app y un entreno ya convertido podrían doblarlo dos veces o leer un 4 de 10 como un 4 de 5. Un entreno nuevo deja
// `esfuerzo` en null, y una copia vieja lo enseña «sin contestar», no con una nota falsa.
export const ESFUERZO_MIN = 1;
export const ESFUERZO_MAX = 10;
export const ESFUERZO_PASO = 0.25;

const enRango = (n, min, max) => typeof n === "number" && n >= min && n <= max;

// El esfuerzo de una sesión del 1 al 10, o null si no se contestó. **Todo el que lo lea pasa por aquí**, nunca por los campos. Manda el nuevo;
// si no está (o no es válido), el de antes al doble: 4 de 5 son 8 de 10. Como el de antes empezaba en 1, lo más bajo que da es un 2.
export function esfuerzoDe(sesion) {
  if (!sesion) return null;
  if (enRango(sesion.esfuerzo10, ESFUERZO_MIN, ESFUERZO_MAX)) return sesion.esfuerzo10;
  return enRango(sesion.esfuerzo, 1, 5) ? sesion.esfuerzo * 2 : null;
}

// Lo que se guarda de lo que se ha elegido: al cuarto más cercano y dentro de 1-10 (al escribirlo a mano cabe un 7,3). Lo que no es un
// número es «sin contestar».
export function esfuerzoAGuardar(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return null;
  return Math.min(ESFUERZO_MAX, Math.max(ESFUERZO_MIN, Math.round(n / ESFUERZO_PASO) * ESFUERZO_PASO));
}

// ---------- Terminar ----------
// La sesión con el esfuerzo elegido; sin decir nada (undefined), igual. Sin contestar, `esfuerzo10` no va (es un campo opcional, como `zona`) y
// `esfuerzo` queda en null: si no, quitar la respuesta dejaría ver la de antes.
function conEsfuerzo(s, elegido) {
  if (elegido === undefined) return s;
  const { esfuerzo10: _, ...resto } = s;
  const valor = esfuerzoAGuardar(elegido);
  return valor === null ? { ...resto, esfuerzo: null } : { ...resto, esfuerzo10: valor };
}

// La sesión con otra zona horaria; sin decir cuál (undefined), igual; con null, sin ella.
function conZona(s, zona) {
  if (zona === undefined) return s;
  const { zona: _, ...sinZona } = s;
  return zona ? { ...sinZona, zona } : sinZona;
}

// Lo que se guarda: solo las series hechas y los ejercicios que tienen alguna; cierra una pausa abierta,
// pone la hora de fin y quita el descanso (que solo tiene sentido en curso). `inicio` (opcional) cambia la
// fecha y hora del entreno (por si se apunta después): se mueve todo, conservando la duración. `gimnasio`
// (G2, opcional): dónde se entrenó, texto libre (vacío = null). `esfuerzo10`: lo contestado, del 1 al 10 (null = sin contestar).
// `zona`: la del aparato que termina. Solo cuenta si se cambia la fecha: la hora que se escribe es la de ese aparato, y con la zona de
// donde se empezó, unas 08:15 tecleadas en Bogotá saldrían como las 14:15 de Madrid. Si el navegador no la da (null), «no se sabe».
export function terminarSesion(s, ahora, { nombre, esfuerzo10, nota, inicio, gimnasio, zona } = {}) {
  let t = ms(ahora);
  let cerrada = reanudar(s, ahora);
  let pausas = cerrada.pausas || [];
  let inicioFinal = cerrada.inicio;
  if (inicio && ms(inicio) !== ms(cerrada.inicio)) {
    const delta = ms(inicio) - ms(cerrada.inicio);
    inicioFinal = iso(ms(inicio));
    t += delta;
    pausas = pausas.map((p) => ({ inicio: iso(ms(p.inicio) + delta), fin: iso(ms(p.fin) + delta) }));
    cerrada = conZona(cerrada, zona);
  }
  const ejercicios = cerrada.ejercicios
    .map((ej) => ({ ...ej, series: ej.series.filter((sr) => sr.hecha).map(sinMarcas) }))
    .filter((ej) => ej.series.length);
  const { descanso, ...resto } = cerrada;
  return {
    ...conEsfuerzo(resto, esfuerzo10),
    nombre: nombre !== undefined ? nombre : s.nombre,
    nota: nota !== undefined ? nota : s.nota,
    gimnasio: gimnasio !== undefined ? (String(gimnasio || "").replace(/\s+/g, " ").trim() || null) : s.gimnasio || null,
    inicio: inicioFinal, fin: iso(t), pausas, ejercicios,
    actualizado: ms(ahora),
  };
}

// ---------- Rutinas ----------
// La «huella» de una sesión frente a su rutina: qué ejercicios (los sustituidos solo hoy cuentan como el
// original), en qué orden y cuántas series. Si cambia, al terminar se ofrece actualizar la rutina.
// La superserie entra en la huella por su forma (qué ejercicios van juntos), no por su id: en la sesión y en
// la rutina el mismo grupo puede tener ids distintos.
const formaSuperseries = (lista) => {
  const bloques = gruposSuperserie(lista);
  return lista.map((_, i) => {
    const b = bloques.find((x) => i >= x.inicio && i <= x.fin);
    return b && b.fin > b.inicio ? `+${b.inicio}` : "";
  });
};
const huellaSesion = (s) => {
  const forma = formaSuperseries(s.ejercicios);
  return s.ejercicios.map((ej, i) => `${ej.sustituyeA || ej.ejercicioId}:${ej.series.length}${forma[i]}`).join("|");
};
const huellaRutina = (r) => {
  const lista = r.ejercicios || [];
  const forma = formaSuperseries(lista);
  return lista.map((re, i) => `${re.ejercicioId}:${(re.series || []).length}${forma[i]}`).join("|");
};

// También cuenta como cambio el descanso de un ejercicio retocado durante el entreno (G3). Solo se mira
// con la misma estructura (entonces el ejercicio i de la sesión es el i de la rutina), en los que no se
// sustituyeron solo hoy (vuelven a la rutina tal cual estaban) y si la rutina trae su propio descanso: una
// rutina de antes de G3 sin migrar (null, «el de siempre») no debe dar un cambio que nadie hizo.
export function cambiosEstructurales(s, rutina) {
  if (!rutina) return false;
  if (huellaSesion(s) !== huellaRutina(rutina)) return true;
  return s.ejercicios.some((ej, i) => {
    const deRutina = rutina.ejercicios[i].descansoSeg;
    return !ej.sustituyeA && deRutina !== null && deRutina !== undefined && (ej.descansoSeg ?? null) !== deRutina;
  });
}

// Pasa a la rutina los cambios de estructura de la sesión: ejercicios, orden y series (con los valores
// de hoy como nueva plantilla) y el descanso de cada ejercicio (el de hoy, que es el de la rutina salvo que
// se cambiara durante el entreno). Un ejercicio sustituido solo hoy deja en la rutina el original con su
// plantilla de siempre. Se conserva la nota de cada ejercicio que ya estaba.
export function aplicarARutina(rutina, s, hoy) {
  const previos = rutina.ejercicios || [];
  const usados = new Set();
  const ejercicios = s.ejercicios.map((ej) => {
    const id = ej.sustituyeA || ej.ejercicioId;
    const i = previos.findIndex((re, k) => re.ejercicioId === id && !usados.has(k));
    const previo = i >= 0 ? previos[i] : null;
    if (i >= 0) usados.add(i);
    if (ej.sustituyeA && previo) return { ...previo, superserie: ej.superserie || null };
    return {
      ejercicioId: id,
      descansoSeg: ej.descansoSeg ?? (previo ? previo.descansoSeg ?? null : null),
      nota: previo ? previo.nota || "" : "",
      superserie: ej.superserie || null,
      series: ej.series.map(plantillaSerie),
    };
  });
  return { ...rutina, ejercicios, actualizado: hoy || rutina.actualizado };
}

// «Guardar como rutina» desde un entreno hecho: sus ejercicios, con las series hechas como plantilla.
export function rutinaDesdeSesion(s, nombre, hoy) {
  return {
    id: "rt_" + uid(),
    nombre: nombre || s.nombre || "",
    actualizado: hoy || null,
    ejercicios: s.ejercicios
      .map((ej) => ({ ejercicioId: ej.ejercicioId, descansoSeg: ej.descansoSeg ?? null, nota: "", superserie: ej.superserie || null, series: ej.series.filter((sr) => sr.hecha).map(plantillaSerie) }))
      .filter((re) => re.series.length),
  };
}

// ---------- Editar una rutina ----------
// Los ejercicios y las series de una rutina no llevan identificador, a diferencia de los de una sesión (`inst`, `id`). El editor les pone uno mientras está
// abierto: con la posición como nombre, al quitar la primera de 60, 70 y 80 se veían 60 y 70, y se guardaban 70 y 80. **No se guarda**: se quita antes de
// guardar y de comparar con cómo estaba la rutina, o «Guardar» sin tocar nada pisaría lo que haya cambiado otro aparato.
const conId = (x) => (x.idPantalla ? x : { ...x, idPantalla: uid() });
export const conIdsDePantalla = (rutina) => ({
  ...rutina, ejercicios: rutina.ejercicios.map((re) => ({ ...conId(re), series: (re.series || []).map(conId) })),
});
const sinId = ({ idPantalla, ...x }) => x;
export const sinIdsDePantalla = (rutina) => ({
  ...rutina, ejercicios: rutina.ejercicios.map((re) => ({ ...sinId(re), series: re.series.map(sinId) })),
});

// ---------- Superseries (G11, 25-oct-2026) ----------
// Una superserie son dos o más ejercicios seguidos que se hacen alternando: una serie de A, una de B (y de C,
// si hay), y vuelta a A. Se guardan en cada ejercicio, de la rutina o de la sesión, como `superserie: id`:
// los ejercicios **seguidos** con el mismo id forman el grupo (así, al reordenar, un ejercicio que se aleja
// del grupo deja de estar en él sin tener que limpiar nada). Cada ejercicio conserva su propio descanso,
// como si no hubiera superserie (decisión del usuario): para pasar de A a B sin esperar, A lleva «Sin
// descanso». Estas funciones valen igual para `rutina.ejercicios` que para `sesion.ejercicios`.

// Los bloques de una lista: [{ inicio, fin, superserie }] (índices incluidos). Un ejercicio suelto es un
// bloque de uno; un id que solo lleva un ejercicio (o que no se repite seguido) no forma grupo.
export function gruposSuperserie(lista) {
  const bloques = [];
  (lista || []).forEach((ej, i) => {
    const ultimo = bloques[bloques.length - 1];
    if (ej.superserie && ultimo && ultimo.superserie === ej.superserie && ultimo.fin === i - 1) ultimo.fin = i;
    else bloques.push({ inicio: i, fin: i, superserie: ej.superserie || null });
  });
  return bloques;
}

// ¿En qué grupo está el ejercicio i? { inicio, fin, numero } si está en uno de dos o más (numero: 1, 2... por
// orden de aparición), o null.
export function grupoDe(lista, i) {
  let numero = 0;
  for (const b of gruposSuperserie(lista)) {
    if (b.fin > b.inicio) numero += 1;
    if (i >= b.inicio && i <= b.fin) return b.fin > b.inicio ? { inicio: b.inicio, fin: b.fin, numero } : null;
  }
  return null;
}

// Une el ejercicio i con el siguiente: si alguno ya está en un grupo, el otro se suma a él; si no, se crea uno.
export function unirSuperserie(lista, i) {
  if (i < 0 || i >= lista.length - 1) return lista;
  const id = lista[i].superserie || lista[i + 1].superserie || "ss_" + uid();
  // Si el siguiente ya tenía su propio grupo, todo ese grupo pasa al id común.
  const deSiguiente = lista[i + 1].superserie;
  return lista.map((ej, k) => {
    if (k === i || k === i + 1) return { ...ej, superserie: id };
    if (deSiguiente && deSiguiente !== id && ej.superserie === deSiguiente) return { ...ej, superserie: id };
    return ej;
  });
}

// Superserie «con…» (27-oct-2026): desde el ⋮ de un ejercicio se elige con cuál hacerla, esté donde esté. El
// elegido (j) sale de su grupo anterior, si tenía, y se coloca justo detrás del grupo del ejercicio i (o de i,
// si va suelto), y los dos quedan unidos con unirSuperserie. Si j ya estaba en el grupo de i, no cambia nada.
export function superserieCon(lista, i, j) {
  if (i === j || !lista[i] || !lista[j]) return lista;
  const g = grupoDe(lista, i);
  if (g && j >= g.inicio && j <= g.fin) return lista;
  const fin = g ? g.fin : i;
  const resto = lista.filter((_, k) => k !== j);
  // Al quitar j, todo lo que iba detrás se adelanta un puesto.
  const finEnResto = j < fin ? fin - 1 : fin;
  resto.splice(finEnResto + 1, 0, { ...lista[j], superserie: null });
  return unirSuperserie(resto, finEnResto);
}

// Saca el ejercicio i de su superserie (los demás siguen juntos si quedan dos o más seguidos).
export function separarSuperserie(lista, i) {
  if (!lista[i] || !lista[i].superserie) return lista;
  return lista.map((ej, k) => (k === i ? { ...ej, superserie: null } : ej));
}

// El orden en que se hacen las series: en un ejercicio suelto, una tras otra; en una superserie, por rondas
// (la 1.ª de A, la 1.ª de B, la 2.ª de A, la 2.ª de B...; si uno tiene más series, sigue solo al final).
export function ordenDeSeries(s) {
  const lista = s.ejercicios || [];
  const orden = [];
  gruposSuperserie(lista).forEach((b) => {
    const ejercicios = lista.slice(b.inicio, b.fin + 1);
    const rondas = Math.max(0, ...ejercicios.map((ej) => ej.series.length));
    if (b.fin === b.inicio) ejercicios[0].series.forEach((sr) => orden.push({ inst: ejercicios[0].inst, id: sr.id }));
    else for (let k = 0; k < rondas; k++) ejercicios.forEach((ej) => { if (ej.series[k]) orden.push({ inst: ej.inst, id: ej.series[k].id }); });
  });
  return orden;
}

// Tras marcar una serie, a cuál pasa el foco: la primera sin hacer que viene después en ese orden (en una
// superserie, la equivalente del siguiente ejercicio, y al acabar la ronda, la siguiente del primero). null
// si ya no queda ninguna por delante.
export function siguienteSerie(s, inst, id) {
  const orden = ordenDeSeries(s);
  const i = orden.findIndex((x) => x.inst === inst && x.id === id);
  const hecha = (x) => {
    const ej = s.ejercicios.find((e) => e.inst === x.inst);
    const sr = ej && ej.series.find((y) => y.id === x.id);
    return !sr || sr.hecha;
  };
  for (let k = i + 1; k < orden.length; k++) if (!hecha(orden[k])) return orden[k];
  return null;
}
