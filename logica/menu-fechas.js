// ---------- La fecha del menú ----------
// Módulo de lógica pura (sin JSX, sin React). Un menú son dos semanas de lunes a domingo; `inicio` dice qué lunes empieza la
// semana 1 (día local, «AAAA-MM-DD»), y con eso se sabe para qué día es cada comida. Diseño:
// local/auditoria-2026-11/20-fecha-del-menu.md (no está en el repositorio).
//
// Vive en la entrada del historial del menú (`{ id, generatedAt, slots, inicio?, _i? }`) y no en el menú, que es una lista suelta:
// así «Deshacer» trae el menú de antes con su fecha, y cambiarla es tocar un solo sitio (`ponerInicioMenu`, logica/menu-operaciones.js).
//
// **Que falte quiere decir «no se sabe»**: los menús de antes de este cambio, o los que genera una copia sin actualizar, no se
// fechan solos. Sin fecha, todo funciona como antes de que existiera.
//
// Se cuentan días de calendario (`sumarDias` va a mediodía), no horas: ni el cambio de hora ni la medianoche mueven un día.
import { DAYS } from "comun";
import { fechaISO } from "peso";
import { sumarDias } from "entreno-calculo";

const DIAS_DEL_MENU = 14;

// Cuántos días van desde el lunes de su semana (0, lunes; 6, domingo).
const desdeElLunes = (fecha) => (new Date(fecha + "T12:00:00").getDay() + 6) % 7;
const lunesDe = (fecha) => sumarDias(fecha, -desdeElLunes(fecha));

// ¿Es un lunes de verdad? Vuelta a escribir tiene que ser la misma: así solo vale un texto «AAAA-MM-DD», y no «2026-02-30», que se lee
// como el 2 de marzo, que es lunes, y mirando solo el día de la semana se daría por buena.
export const inicioValido = (x) => sumarDias(x, 0) === x && desdeElLunes(x) === 0;

// La entrada del historial de la que sale este menú: la que tiene su mismo primer hueco, o null. Aquí no vale `entradaActual`
// (logica/menu-operaciones.js), que si ninguna cuadra da la primera: sería la fecha de otro menú.
export function entradaDelMenu(menu, historial) {
  const id = Array.isArray(menu) && menu[0] ? menu[0].id : null;
  return (id && Array.isArray(historial) && historial.find((e) => e && Array.isArray(e.slots) && e.slots[0] && e.slots[0].id === id)) || null;
}
export const inicioDeEntrada = (entrada) => (entrada && inicioValido(entrada.inicio) ? entrada.inicio : null);
export const inicioDelMenu = (menu, historial) => inicioDeEntrada(entradaDelMenu(menu, historial));

// Lo que se sabe de la fecha del menú que se ve: `{ hueco, hayEntrada, inicio, generatedAt }`. El menú y su historial son dos documentos
// y sus fotos pueden llegar por separado: recién generado, si llega antes la del menú, durante un instante no hay entrada. Si el menú
// es el mismo que en `antes`, vale lo que ya se sabía; si no, la pantalla volvería a hoy de golpe al ir y venir la fecha. Cuándo se
// generó va aquí por lo mismo: lo usa la compra (abajo), y sin recordarlo su lista saltaría un instante de 4 días a 7.
export function fechaConocida(antes, menu, historial) {
  const hueco = Array.isArray(menu) && menu[0] ? menu[0].id : null;
  const entrada = entradaDelMenu(menu, historial);
  if (!entrada && antes && antes.hueco === hueco) return antes;
  const inicio = inicioDeEntrada(entrada);
  const generatedAt = (entrada && entrada.generatedAt) || null;
  const igual = antes && antes.hueco === hueco && antes.hayEntrada === !!entrada && antes.inicio === inicio && antes.generatedAt === generatedAt;
  return igual ? antes : { hueco, hayEntrada: !!entrada, inicio, generatedAt };
}

// El último día del menú, un domingo.
export const finDelMenu = (inicio) => sumarDias(inicio, DIAS_DEL_MENU - 1);
export const estaEnElMenu = (inicio, fecha) => fecha >= inicio && fecha <= finDelMenu(inicio);

// El día de una semana (1 o 2) y un día del menú, o null si no se sabe.
export function fechaDelDia(inicio, semana, dia) {
  const i = DAYS.indexOf(dia);
  return inicioValido(inicio) && (semana === 1 || semana === 2) && i >= 0 ? sumarDias(inicio, (semana - 1) * 7 + i) : null;
}
export const fechaDelHueco = (inicio, hueco) => (hueco ? fechaDelDia(inicio, hueco.week, hueco.day) : null);

// ---------- La compra: sin los días de antes del menú ----------
// **La regla, y este es su único sitio: una comida no entra en la compra si su día es anterior al día en que se generó el menú.** Un menú
// son dos semanas de lunes a domingo; generado un jueves, lo del lunes al miércoles ya ha pasado y nunca se va a cocinar, así que pedirlo
// es comprar de más. Diseño: local/auditoria-2026-11/23-compra-dias-anteriores.md (no está en el repositorio).
// - El día en que se genera cuenta entero, también de noche: la app no sabe a qué hora se come.
// - Los días que pasan **después** de generar el menú y se quedan sin marcar siguen contando: tampoco se han descontado de la despensa,
//   y quitarlos escondería lo que falta a quien no marca lo que come.
// `fecha`: lo que da `fechaConocida`. Si falta alguna de las dos (qué lunes empieza o cuándo se generó), no se sabe: cuenta todo.

// El primer día que cuenta, o null si el menú no tiene fecha. Un día de generar posterior al último del menú solo puede ser de un reloj
// mal puesto: se cuenta todo, porque si no la lista saldría vacía.
function primerDiaDeCompra({ inicio, generatedAt }) {
  if (!inicio) return null;
  const generado = new Date(generatedAt || NaN);
  if (Number.isNaN(generado.getTime())) return inicio;
  const dia = fechaISO(generado);
  return dia > inicio && dia <= finDelMenu(inicio) ? dia : inicio;
}

// Los huecos del menú que entran en la compra (de las dos semanas: la lista elige después la suya).
export function huecosDeLaCompra(menu, fecha) {
  const desde = primerDiaDeCompra(fecha);
  if (!menu || !desde) return menu;
  return menu.filter((h) => { const dia = fechaDelHueco(fecha.inicio, h); return !dia || dia >= desde; });
}

// De qué días es la lista de una semana (1, 2) o de las dos ("todo"): `{ desde, hasta, recortada, pasada }`, o null si el menú no tiene
// fecha. `recortada`: se le ha quitado algún día por delante. `pasada`: era anterior entera (se genera hoy y se dice «voy por la semana
// 2»), así que no hay nada que comprar; lleva sus fechas de siempre, porque «desde el primer día que cuenta» acabaría antes de empezar.
export function diasDeLaCompra(fecha, alcance) {
  const primero = primerDiaDeCompra(fecha);
  if (!primero) return null;
  const desde = alcance === 2 ? sumarDias(fecha.inicio, 7) : fecha.inicio;
  const hasta = alcance === 1 ? sumarDias(fecha.inicio, 6) : finDelMenu(fecha.inicio);
  const pasada = primero > hasta;
  const recortada = !pasada && primero > desde;
  return { desde: recortada ? primero : desde, hasta, recortada, pasada };
}

// Dónde cae hoy: `{ estado, semana, dia }`, lo que se enseña al abrir. «antes», el primer día; «despues» y «sin» (sin fecha), la
// semana 1 y el día de la semana de hoy, como se ha abierto siempre: seguir contando semanas sería inventarse otra vuelta.
export function posicionEn(inicio, hoy) {
  const deHoy = DAYS[desdeElLunes(hoy)];
  if (!inicio) return { estado: "sin", semana: 1, dia: deHoy };
  if (hoy < inicio) return { estado: "antes", semana: 1, dia: DAYS[0] };
  if (hoy > finDelMenu(inicio)) return { estado: "despues", semana: 1, dia: deHoy };
  return { estado: "dentro", semana: hoy < sumarDias(inicio, 7) ? 1 : 2, dia: deHoy };
}

// ¿Decide la fecha qué se enseña al abrir? Sí mientras el menú dura o no ha empezado. Sin fecha, o ya acabado, la semana es la última que se
// eligió a mano (`semana`, ui/estado/menu.js).
export const mandaLaFecha = ({ estado }) => estado === "antes" || estado === "dentro";
export function semanaAlAbrir(inicio, hoy, semana) {
  const donde = posicionEn(inicio, hoy);
  return mandaLaFecha(donde) ? donde.semana : semana;
}

// Dónde cae un día que se pide desde fuera (el de un aviso, ui/estado/avisos.js): `{ semana, dia }`, o null si no es una fecha, si el
// menú no tiene la suya o si ese día no es de este menú.
export function posicionDelDiaPedido(inicio, fecha) {
  if (!inicio || !fecha || sumarDias(fecha, 0) !== fecha || !estaEnElMenu(inicio, fecha)) return null;
  const { semana, dia } = posicionEn(inicio, fecha);
  return { semana, dia };
}

// La fecha de un menú nuevo si nadie dice otra: esta semana o, en sábado y domingo, la que viene, que es para la que se suele hacer
// (el mismo criterio con que «No la hice» trata un menú sin fecha, logica/comida-real.js).
export const inicioPorDefecto = (hoy) => (desdeElLunes(hoy) >= 5 ? sumarDias(lunesDe(hoy), 7) : lunesDe(hoy));

// La de un menú que se genera ahora: hereda la del que se ve si aún no ha empezado o se ha generado hoy (quien la ha cambiado y pulsa
// «Generar otro menú» varias veces no la pierde). Nunca más allá del lunes que viene, que es lo más lejos que deja ponerla la
// pantalla: más allá, la puso un aparato con el reloj adelantado, y la heredarían todos los menús siguientes.
export function inicioAlGenerar(menu, historial, hoy) {
  const entrada = entradaDelMenu(menu, historial);
  const inicio = inicioDeEntrada(entrada);
  if (!inicio || inicio > sumarDias(lunesDe(hoy), 7)) return inicioPorDefecto(hoy);
  const generado = new Date(entrada.generatedAt || NaN);
  const esDeHoy = !Number.isNaN(generado.getTime()) && fechaISO(generado) === hoy;
  return inicio > hoy || esDeHoy ? inicio : inicioPorDefecto(hoy);
}

// El lunes en que se empezó de verdad este menú, según sus comidas marcadas (`comidas`, data.comidasCompletadas), o null si no hay
// ninguna. De cada marca sale el lunes de la semana 1 contando desde el día en que se marcó y, si se sabe, desde el día para el que
// era (`fechaMenu`), y vale el más tardío: una comida adelantada (el domingo, la cena del lunes) o marcada con la fecha puesta una
// semana antes no echa el principio hacia atrás. Entre todas las marcas, el primero. Un «No la hice» sin `slotId` no dice de qué
// comida era: no cuenta. Tampoco lo de vueltas anteriores del mismo menú (los de antes de tener fecha se usaban varias veces sin
// generar otro): los lunes que quedan más de una semana antes de la fecha puesta (`inicio`). Esa semana es la que deja ver que
// ya se corrigió una vez.
export function inicioDeLoHecho(menu, comidas, inicio) {
  const huecos = new Map((menu || []).map((h) => [h.id, h]));
  const lunesDesde = (hueco) => (fecha) => sumarDias(lunesDe(fecha), hueco.week === 2 ? -7 : 0);
  const lunes = Object.entries(comidas || {}).flatMap(([fecha, delDia]) =>
    Object.values(delDia || {})
      .filter((r) => r && huecos.has(r.slotId))
      .map((r) => [fecha, r.fechaMenu].filter(Boolean).map(lunesDesde(huecos.get(r.slotId))).sort().pop()));
  return lunes.filter((l) => !inicio || l >= sumarDias(inicio, -7)).sort()[0] || null;
}

// ¿Poner este lunes es empezar otra vuelta del menú? Sí, si va 14 días o más después de cuando se empezó de verdad (`hechoDesde`): las
// dos semanas de antes ya han pasado. No se cuenta desde la fecha puesta (`inicio`), que pudo corregirse: dos pasos de 7 días serían
// otra vuelta sin que nadie lo notara, y uno de 14 para arreglar un error, un menú nuevo sin motivo. Con menos es corregir
// («empecé una semana más tarde»), y también hacia atrás, sin nada hecho o sin saber qué fecha tenía.
export const esOtraVuelta = (inicio, nuevo, hechoDesde) => !!inicio && nuevo > inicio && !!hechoDesde && nuevo >= sumarDias(hechoDesde, DIAS_DEL_MENU);

// Lo que se puede contestar a «¿En qué semana estás?»: el lunes de esta semana (la 1), el anterior (la 2) o el siguiente (aún no).
// `repite`: elegirlo es otra vuelta; sin `puedeRepetir` (falta algún plato en el catálogo) no se ofrece, porque mover solo la fecha
// dejaría las comidas de la primera vuelta como hechas y la lista de la compra casi vacía. `empezado`: ese lunes ya ha pasado.
export function opcionesDeInicio(inicio, hoy, puedeRepetir, hechoDesde) {
  const lunes = lunesDe(hoy);
  return [["semana1", lunes], ["semana2", sumarDias(lunes, -7)], ["todavia", sumarDias(lunes, 7)]]
    .map(([clave, fecha]) => ({ clave, inicio: fecha, repite: esOtraVuelta(inicio, fecha, hechoDesde), elegida: fecha === inicio, empezado: fecha < hoy }))
    .filter((o) => !o.repite || puedeRepetir);
}
