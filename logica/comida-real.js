// ---------- Lo comido de verdad (B1 + B3, 25-oct-2026) ----------
// Módulo de lógica pura (sin JSX, sin React). Una comida del Menú completo se puede dar por hecha tal
// cual («Hecha») o decir qué se cambió («Cambié algo»): cada cosa que lleva (proteína, carbohidrato,
// verdura, cada alimento de un plato compuesto...) se puede cambiar por otro alimento del catálogo o
// marcar como «no lo comí». Lo no tocado cuenta como comido tal cual; lo cambiado, como lo que se comió.
//
// Decisiones del usuario (local/ideas/registro-2026-10-25.md, B1+B3):
// - Solo alimentos del catálogo propio («por un día que se come diferente no es relevante, no se buscan
//   obsesiones»): nada de texto libre ni de buscar en bases de datos externas.
// - La cantidad que se propone al cambiar es la que da las **mismas kcal** que lo sustituido, redondeada
//   a una cantidad razonable sin alejarse más de un ±10 % (redondearRazonable). Los gramos se pueden
//   cambiar a mano (los 300 g de ñoquis).
// - Las kcal y macros del día enseñan lo comido de verdad, **sin reajustar nada** del menú ni del ciclo:
//   ni porcentajes, ni raciones, ni el resto de la semana. El menú generado no se toca nunca desde aquí.
// - La despensa descuenta lo realmente comido (no lo planificado), con el mismo mecanismo de siempre
//   (descontarComida/devolverComida en despensa.js, que devuelven exactamente lo descontado).
//
// Forma de lo guardado, en data.comidasCompletadas[fecha][tipoDeComida] (antes era solo `true`; ver el
// parche de migrateData):
//   { hecha: true,
//     slotId,            // id de la comida del menú que se comió (para enseñar sus kcal reales)
//     semana, dia,       // los de ese hueco del menú: dicen si un martes se hizo la cena del jueves, aunque el menú ya no exista
//     fechaMenu,         // para qué día era ese hueco, si el menú tiene fecha (logica/menu-fechas.js); sin el campo, no se sabe
//     macros: { kcal, prot, fat, carb },  // lo comido, redondeado: sirve aunque ese menú ya no exista
//     planificado: { kcal, prot, fat, carb } | null,   // lo que propuso la app para esa comida (abajo, «Lo planificado»)
//     cambios: { [clave de la línea]: ({ foodId, gramos } | { omitido: true }) + antes } }   // solo si hubo cambios
//     // y, solo si hubo alguno, extras: [{ foodId, gramos }], lo de «+ Comí algo más» (abajo, «Lo comido de más»)
//   `antes` de un cambio: `{ foodId, gramos }`, el alimento que proponía el menú en esa línea, o null si no se sabe.
// «No la hice» (hoy o ayer), con dos respuestas porque dicen cosas distintas de lo comido:
//   «No comí»:         { hecha: false, slotId, semana, dia, macros: todo a 0, planificado }   // se sabe que fueron 0 kcal
//   «Comí otra cosa»:  { hecha: false, otra: true, slotId, semana, dia, planificado }         // sin `macros`: no se sabe
// Una comida sin marcar no tiene registro: no se sabe ni si se hizo. Por eso hay **dos preguntas con dos ayudas**, y quien lea
// las comidas tiene que elegir la suya: `estaHecha` (¿hizo la comida del menú?) y `macrosDe` (¿qué se sabe que comió?).
// Un registro migrado de antes (`{ hecha: true }` sin más) cuenta como comida hecha, sin detalle; a uno de antes de «No la
// hice» le faltan `semana`, `dia`, `planificado` y `antes`: quiere decir «no se sabe», igual que null.
import { getFood, macrosFor, emptyMacros, addMacros } from "macros";
import { mealComponents, mealTotals, ingredientePorNombre } from "comida-calculo";
import { usaCantidad } from "despensa";
import { CATEGORIAS_ALIMENTOS } from "datos-iniciales";
import { fechaISO } from "peso";
import { sumarDias } from "entreno-calculo";
import { inicioDeEntrada, fechaDelHueco, estaEnElMenu } from "menu-fechas";

// Carpetas que el menú no cuenta en las kcal: la verdura de Comida y Cena sale sin ingrediente a
// propósito (ver mealComponents). Si se cambia la verdura por otra verdura o por fruta, sigue sin contar;
// si se cambia por otra cosa (unas patatas fritas), sí cuenta: eso ya no es «la verdura de siempre».
const CARPETAS_SIN_KCAL = ["vegetales", "frutas"];

// ---------- Líneas de una comida ----------
// Lo que se enseña en «Cambié algo»: cada alimento de la comida con sus gramos de hoy (con las raciones
// ya aplicadas), en el orden del detalle. `clave` identifica la línea para guardar su cambio:
// el componente (`protein`, `carbo`, `garbanzos`, `verdura`, `grasaExtra`...) o, en los platos
// compuestos, el componente y la posición del alimento (`closedDish:0`, `item:2`). `cuenta` dice si el
// menú la suma en las kcal (todo menos la verdura). Lo que no tiene alimento vinculado no se puede
// cambiar por nada comparable y se deja fuera, igual que en la lista de la compra.
export function lineasComida(data, meal) {
  const lineas = [];
  mealComponents(data, meal).forEach((c) => {
    if (c.sinCalculo) {
      const ing = ingredientePorNombre(data, c.label, "verdura");
      const food = ing ? getFood(data, ing.foodId) : null;
      lineas.push({ clave: c.slotKey, componente: c.slotKey, foodId: food ? food.id : null, nombre: food ? food.name : c.label, gramos: food ? Number(ing.gramos) || 0 : 0, cuenta: false });
      return;
    }
    const ing = c.ingredient;
    if (!ing) return;
    if (Array.isArray(ing.composicion) && ing.composicion.length) {
      ing.composicion.forEach((item, i) => {
        const food = getFood(data, item.foodId);
        if (!food) return;
        lineas.push({ clave: `${c.slotKey}:${i}`, componente: c.slotKey, foodId: food.id, nombre: food.name, gramos: Number(item.gramos) * c.raciones, cuenta: true });
      });
    } else if (c.macros) {
      const food = getFood(data, ing.foodId);
      lineas.push({ clave: c.slotKey, componente: c.slotKey, foodId: ing.foodId, nombre: food ? food.name : c.label, gramos: c.macros.gramos, cuenta: true });
    }
  });
  return lineas;
}

// ---------- Cantidad propuesta ----------
// Una cantidad «de cocina»: al gramo por debajo de 30 g (aceite, frutos secos), de 5 en 5 hasta 100 g,
// de 10 en 10 hasta 300 g y de 25 en 25 por encima. Con esos pasos el redondeo nunca se aleja más de un
// 10 % de la cantidad exacta (el peor caso es 30 g: ±2,5 g = 8 %), que es el margen acordado. Cuando
// existan los envases y las unidades indivisibles (idea D2), aquí se redondeará a la unidad más cercana.
export function redondearRazonable(gramos) {
  const g = Number(gramos) || 0;
  if (g <= 0) return 0;
  const paso = g < 30 ? 1 : g < 100 ? 5 : g < 300 ? 10 : 25;
  return Math.max(paso, Math.round(g / paso) * paso);
}

const kcalDe = (food, gramos) => (food ? (Number(food.kcal) || 0) * (Number(gramos) || 0) / 100 : 0);
const gramosDefecto = (food) => ((CATEGORIAS_ALIMENTOS.find((c) => c.key === (food && food.categoria)) || {}).gramosDefecto) || 100;

// Gramos del alimento nuevo que dan las mismas kcal que la línea que sustituye. Si no hay con qué
// comparar (la línea no tenía kcal, como una verdura sin alimento, o el nuevo no tiene kcal, como el
// agua o un café solo), se propone la cantidad de partida de su carpeta del catálogo.
export function propuestaGramos(data, linea, foodIdNuevo) {
  const nuevo = getFood(data, foodIdNuevo);
  if (!nuevo) return 0;
  const kcalOriginal = kcalDe(getFood(data, linea.foodId), linea.gramos);
  if (kcalOriginal <= 0 || !(Number(nuevo.kcal) > 0)) return gramosDefecto(nuevo);
  return redondearRazonable((kcalOriginal / Number(nuevo.kcal)) * 100);
}

// Catálogo para elegir el sustituto: todos los alimentos, primero los de la misma carpeta que lo que se
// cambia y después el resto, cada grupo por nombre. No se excluye nada (si alguien cambia la carne por
// lechuga, se le deja), y el propio alimento queda fuera de la lista solo si es el mismo.
export function opcionesCambio(data, linea) {
  const original = getFood(data, linea.foodId);
  const carpeta = original ? original.categoria : null;
  const porNombre = (a, b) => a.name.localeCompare(b.name, "es");
  const todos = (data.foods || []).filter((f) => f.id !== linea.foodId);
  return {
    mismaCarpeta: carpeta ? todos.filter((f) => f.categoria === carpeta).sort(porNombre) : [],
    resto: todos.filter((f) => !carpeta || f.categoria !== carpeta).sort(porNombre),
  };
}

// ---------- Lo comido de más ----------
// «+ Comí algo más»: alimentos del catálogo que no estaban en la comida, cada uno con sus gramos. Decisiones de Pablo (1-ene-2027):
// - suman **siempre**, también la fruta y la verdura. La verdura del plato no cuenta porque viene con el menú; esto se apunta a propósito;
// - solo se apunta: no ajusta el resto del día ni el menú, y no toca `planificado` (la app no lo propuso) ni `cambios` (no sustituye a nada).
// `macros` ya los incluye, así que quien suma las kcal de un día no tiene que saber que existen. Falta el campo si no hubo ninguno, como en
// los registros de antes. Una copia de la app de antes de este cambio que vuelva a guardar la comida los pierde: el registro se sustituye entero.
//
// Los que se guardan: con gramos (vacío o 0 es que al final no se comió) y de un alimento que sigue en el catálogo (sin él no se sabe
// cuánto suma, y `macros` dejaría de incluirlos). El mismo alimento dos veces son dos: se apuntaron por separado, y suman los dos.
export function extrasLimpios(data, extras) {
  return (Array.isArray(extras) ? extras : [])
    .filter((e) => e && getFood(data, e.foodId))
    .map((e) => ({ foodId: e.foodId, gramos: Math.round(Number(e.gramos) || 0) }))
    .filter((e) => e.gramos > 0);
}

// ¿Se comió algo distinto de lo que decía el menú? Es lo que hay que mirar, y no solo `cambios`, para decir «con cambios» y para enseñar
// lo comido de verdad en vez de lo del menú: se puede comer todo tal cual y, además, otra cosa.
const tieneExtras = (registro) => Array.isArray(registro.extras) && registro.extras.length > 0;
export const tieneCambios = (registro) => !!registro && estaHecha(registro) && ((!!registro.cambios && Object.keys(registro.cambios).length > 0) || tieneExtras(registro));

// ---------- Lo comido ----------
// Aplica los cambios a las líneas de la comida y le suma lo comido de más. Devuelve:
//   lineas:      cada línea con su `cambio` (si lo hay)
//   comido:      lo que se comió de verdad: [{ foodId, gramos, cuenta }] (sin lo marcado «no lo comí»)
//   macros:      sus macros (lo que cuenta)
//   planificadas: las macros del menú para esa comida, para enseñar la diferencia
//   hayCambios
export function comidaReal(data, meal, cambios = {}, extras = []) {
  const lineas = lineasComida(data, meal).map((l) => ({ ...l, cambio: (cambios && cambios[l.clave]) || null }));
  const comido = [];
  lineas.forEach((l) => {
    if (l.cambio && l.cambio.omitido) return;
    if (l.cambio && l.cambio.foodId) {
      const food = getFood(data, l.cambio.foodId);
      const cuenta = l.cuenta || !(food && CARPETAS_SIN_KCAL.includes(food.categoria));
      comido.push({ foodId: l.cambio.foodId, gramos: Number(l.cambio.gramos) || 0, cuenta });
      return;
    }
    if (l.foodId) comido.push({ foodId: l.foodId, gramos: l.gramos, cuenta: l.cuenta });
  });
  const deMas = extrasLimpios(data, extras);
  deMas.forEach((e) => comido.push({ ...e, cuenta: true }));
  const macros = comido
    .filter((c) => c.cuenta)
    .reduce((acc, c) => addMacros(acc, macrosFor(data, { foodId: c.foodId, gramos: c.gramos })), emptyMacros());
  const hayCambios = deMas.length > 0 || lineas.some((l) => l.cambio);
  return { lineas, comido, macros, planificadas: mealTotals(data, meal), hayCambios };
}

// Los cambios de una comida ya marcada, sobre el plato como es **ahora**: `{ cambios, movidos }`. Los de un plato compuesto se guardan por su
// posición (`closedDish:1`), y si después se quita una fila del plato (al borrar un alimento del catálogo, o a mano) los de debajo suben un
// puesto: el «no lo comí» de la carne pasaría al pan. Por eso se mira qué alimento había (`antes`): si ya no está en su posición se busca en las
// demás del mismo plato, y si no está en ninguna, ese cambio no se aplica. `movidos`: alguno no estaba en su sitio. Sin `antes` (no se sabe qué
// había) vale la posición, como siempre.
export function cambiosEnSuSitio(data, meal, cambios) {
  const lineas = lineasComida(data, meal);
  const enSuSitio = ([clave, c]) => {
    const de = c && c.antes && c.antes.foodId;
    return !clave.includes(":") || !de || lineas.some((l) => l.clave === clave && l.foodId === de);
  };
  const todos = Object.entries(cambios || {});
  const puestos = Object.fromEntries(todos.filter(enSuSitio));
  const fuera = todos.filter((x) => !enSuSitio(x));
  fuera.forEach(([clave, c]) => {
    const plato = clave.split(":")[0];
    const ahora = lineas.find((l) => l.componente === plato && l.foodId === c.antes.foodId && !puestos[l.clave]);
    if (ahora) puestos[ahora.clave] = c;
  });
  return { cambios: puestos, movidos: fuera.length > 0 };
}

const redondearMacros = (m) => ({
  kcal: Math.round(m.kcal), prot: Math.round(m.prot * 10) / 10, fat: Math.round(m.fat * 10) / 10, carb: Math.round(m.carb * 10) / 10,
});

// ---------- Lo planificado ----------
// Lo que **propuso la app**, no lo que quedó después de tocar − y +: si propone 618 kcal y la persona baja el arroz, lo
// planificado sigue siendo 618. Los botones − y + cambian el menú en curso pero no su copia del historial de menús, así que se
// calcula con el hueco de esa copia. Se apunta **al marcar** la comida, porque el historial solo guarda los 8 últimos menús.
// Lo que no se sabe es null: después de un tiempo nadie podría distinguir un valor inventado de uno de verdad.

// La entrada del historial en la que está este hueco. Los ids son únicos por menú generado y deshacer los conserva, así que la
// entrada que lo tiene es la del menú en curso.
const entradaDelHueco = (historial, meal) =>
  (Array.isArray(historial) ? historial : []).find((e) => e && Array.isArray(e.slots) && e.slots.some((x) => x && x.id === meal.id)) || null;

// El hueco tal como lo propuso la app, o null. Si no está en el historial, vale el del menú solo si se sabe que nadie ha tocado
// sus raciones: el motor le puso su marca al generarlo (`_g`) y no lleva ninguna de ración cambiada (`_t`). Sin `_g` (un menú de
// antes del motor, cuyos cambios de raciones no dejaban marca) no se sabe.
export function huecoPropuesto(meal, historial) {
  const entrada = entradaDelHueco(historial, meal);
  if (entrada) return entrada.slots.find((x) => x && x.id === meal.id);
  const tocado = !!meal._t && Object.keys(meal._t).length > 0;
  return meal._g && !tocado ? meal : null;
}

// Las macros de lo propuesto, o null si no se pueden calcular enteras (un plato o un alimento que ya no está en el catálogo, o
// sin los gramos puestos): la suma de lo que queda diría que la app propuso menos de lo que propuso.
export function macrosPlanificadas(data, hueco) {
  if (!hueco) return null;
  const conDatos = (ing) => (Array.isArray(ing.composicion) && ing.composicion.length ? ing.composicion : [ing]).every((x) => getFood(data, x.foodId) && Number(x.gramos) > 0);
  const componentes = mealComponents(data, hueco);
  // Los garbanzos son los únicos que, si ya no están en el catálogo, no salen ni como línea sin datos.
  if (hueco.garbanzos && !componentes.some((c) => c.slotKey === "garbanzos")) return null;
  if (!componentes.length || !componentes.every((c) => c.sinCalculo || (c.ingredient && conDatos(c.ingredient)))) return null;
  return redondearMacros(mealTotals(data, hueco));
}

// Para qué día era este hueco, según la fecha de su menú, o null si no se sabe.
const fechaDeComida = (meal, historial) => fechaDelHueco(inicioDeEntrada(entradaDelHueco(historial, meal)), meal);
// De qué comida del menú habla un registro. `fechaMenu` solo va si se sabe: el historial guarda 8 menús, y después «semana 2, jueves»
// ya no se podría convertir en un día. Es lo que se creía al marcar: cambiar luego la fecha del menú no rehace lo ya marcado.
function delHueco(meal, historial) {
  const fechaMenu = fechaDeComida(meal, historial);
  return { slotId: meal.id, semana: meal.week ?? null, dia: meal.day ?? null, ...(fechaMenu ? { fechaMenu } : {}) };
}

// Las raciones cambiadas con − y +, por componente: `{ carbo: { antes: 1.4, ahora: 0 } }` (antes, la propuesta). `{}` si no se cambió
// ninguna y null si no se sabe qué se propuso. Sin esto, de un arroz bajado a 0 solo quedaría que se comieron menos kcal: el menú
// con esas raciones se pierde al generar otro.
function racionesCambiadas(data, meal, propuesto) {
  if (!propuesto) return null;
  const antes = new Map(mealComponents(data, propuesto).map((c) => [c.slotKey, c.raciones]));
  return Object.fromEntries(mealComponents(data, meal)
    .filter((c) => !c.sinCalculo && antes.has(c.slotKey) && antes.get(c.slotKey) !== c.raciones)
    .map((c) => [c.slotKey, { antes: antes.get(c.slotKey), ahora: c.raciones }]));
}

// El registro que se guarda al marcar la comida: «Hecha» (sin cambios) o con lo que se cambió. Los
// cambios que no cambian nada (el mismo alimento con los mismos gramos) no se guardan. `historial`: el de los menús, para lo
// planificado y el alimento original de cada cambio. `extras`: lo de «+ Comí algo más».
export function registroComida(data, meal, cambios = null, historial = null, extras = null) {
  const propuesto = huecoPropuesto(meal, historial);
  const lineasPropuestas = propuesto ? lineasComida(data, propuesto) : [];
  const antesDe = (clave) => {
    const p = lineasPropuestas.find((x) => x.clave === clave);
    return p && p.foodId ? { foodId: p.foodId, gramos: Math.round(p.gramos) } : null;
  };
  const limpios = {};
  const lineas = lineasComida(data, meal);
  Object.entries(cambios || {}).forEach(([clave, c]) => {
    const l = lineas.find((x) => x.clave === clave);
    if (!l || !c) return;
    if (c.omitido) limpios[clave] = { omitido: true, antes: antesDe(clave) };
    else if (c.foodId && !(c.foodId === l.foodId && Math.round(Number(c.gramos)) === Math.round(l.gramos))) {
      limpios[clave] = { foodId: c.foodId, gramos: Math.max(0, Math.round(Number(c.gramos) || 0)), antes: antesDe(clave) };
    }
  });
  const deMas = extrasLimpios(data, extras);
  const real = comidaReal(data, meal, limpios, deMas);
  const registro = { hecha: true, ...delHueco(meal, historial), macros: redondearMacros(real.macros), planificado: macrosPlanificadas(data, propuesto) };
  // Como `cambios`: solo si hay algo que decir (null también lo es: no se sabe).
  const raciones = racionesCambiadas(data, meal, propuesto);
  if (!raciones || Object.keys(raciones).length) registro.raciones = raciones;
  if (Object.keys(limpios).length) registro.cambios = limpios;
  if (deMas.length) registro.extras = deMas;
  return registro;
}

// ---------- «No la hice» ----------
// Las dos respuestas, como las llama la app por dentro (y la columna `respuesta` de «Descargar mis datos»).
export const NO_COMI = "no_comi";
export const OTRA_COSA = "otra_cosa";

// El último día en que pudo ponerse este menú: cuando se generó (su entrada del historial) o, si es más tarde, cuando se puso (la
// marca `_g` del hueco: «Deshacer» trae un menú viejo, que hasta entonces no era el que se veía). null si no se sabe.
function diaDelMenu(meal, historial) {
  const entrada = entradaDelHueco(historial, meal);
  const ms = [entrada ? new Date(entrada.generatedAt || NaN).getTime() : NaN, Number((meal._g || [])[0] || NaN)].filter((x) => !Number.isNaN(x));
  return ms.length ? fechaISO(new Date(Math.max(...ms))) : null;
}

// Por qué no se sabe si este hueco es el del día `fecha` (cada motivo se explica con su texto), o null si se sabe que lo es.
//
// Con la fecha del menú se sabe, salvo que ayer aún no se siguiera: uno puesto hoy, o ayer mismo, pudo ponerse después de esa comida.
// Un menú sin fecha solo dice semana 1 o 2 y día, así que a veces no se sabe:
// - ayer, con un menú de hoy: tocaba otra cosa. Con uno de ayer mismo no se sabe si es de antes o de después de esa comida, porque
//   las comidas no tienen hora; tampoco si no se sabe de cuándo es;
// - un sábado o un domingo con un menú puesto esa misma semana después del lunes: lo normal es hacerlo el fin de semana para la
//   siguiente, y entonces «domingo» es el que viene.
// Dándolo por bueno se guardaría como previsto algo que quizá no lo era, y esa comida, que está por llegar, saldría a 0 y fuera de la
// compra. Entre semana, el de hoy sí: es el que se está viendo.
export const SIN_FECHA = "sinFecha";
export const OTRO_DIA = "otroDia";
export const PUESTO_DESPUES = "puestoDespues";
export const GUARDADA_SIN_COMIDA = "guardadaSinComida";
function porQueNoSeSabe(meal, historial, fecha, hoy) {
  const puesto = diaDelMenu(meal, historial);
  const yaSeSeguia = fecha === hoy || (!!puesto && puesto < fecha);
  const suya = fechaDeComida(meal, historial);
  if (suya && suya !== fecha) return OTRO_DIA;
  if (suya) return yaSeSeguia ? null : PUESTO_DESPUES;
  const diaSemana = new Date(fecha + "T12:00:00").getDay();
  const desdeElLunes = (diaSemana + 6) % 7;
  const esDeEstaSemana = desdeElLunes < 5 || !puesto || puesto <= sumarDias(fecha, -desdeElLunes);
  return yaSeSeguia && esDeEstaSemana ? null : SIN_FECHA;
}

// ¿Manda lo ya marcado ese día (`anterior`)? Si dice de qué comida era y es de este mismo día de la semana, sí: se está corrigiendo esa
// marca, y la comida abierta puede ser la de un menú generado después o, sin fecha, la de la otra semana (la pantalla se abre en la 1).
// Una «Hecha» de la cena de otro día no sirve. Y si el menú tiene fecha y lo marcado es **otra** comida suya, se marcó con la fecha
// mal puesta: manda la que toca ese día.
function mandaLaAnterior(anterior, meal, historial, fecha) {
  if (!anterior || !anterior.slotId || anterior.dia !== meal.day) return false;
  if (anterior.slotId === meal.id || fechaDeComida(meal, historial) !== fecha) return true;
  return !entradaDelHueco(historial, meal).slots.some((x) => x && x.id === anterior.slotId);
}

// De qué comida del menú es la respuesta para el día `fecha` (hoy o ayer; `hoy`, el de la pantalla): `{ slotId, semana, dia, fechaMenu?,
// planificado }`, o null si no se sabe. `anterior`: lo que ya había marcado ese día en esa comida.
export function huecoDeNoHecha(data, meal, { historial = null, fecha, hoy, anterior = null }) {
  if (mandaLaAnterior(anterior, meal, historial, fecha)) {
    // Si es esta misma comida, con la fecha de ahora: la del menú pudo corregirse después de marcarla.
    const fechaMenu = (anterior.slotId === meal.id && fechaDeComida(meal, historial)) || anterior.fechaMenu;
    return { slotId: anterior.slotId, semana: anterior.semana ?? null, dia: anterior.dia, ...(fechaMenu ? { fechaMenu } : {}), planificado: anterior.planificado ?? null };
  }
  if (porQueNoSeSabe(meal, historial, fecha, hoy)) return null;
  return { ...delHueco(meal, historial), planificado: macrosPlanificadas(data, huecoPropuesto(meal, historial)) };
}
// Para decirlo en pantalla: por qué no se sabe de qué comida es la respuesta, o null si se sabe. Con una ya puesta (`anterior`) manda lo
// que se guardó: si se guardó sin saberlo y ahora sí se sabría (se corrigió la fecha del menú), sigue sin contar en el menú hasta que
// se quite y se ponga otra vez, y hay que decirlo (`GUARDADA_SIN_COMIDA`).
export function motivoSinHueco(data, meal, opciones) {
  const { historial, fecha, hoy, anterior } = opciones;
  const puesta = !!respuestaDe(anterior);
  if (puesta && anterior.semana) return null;
  const motivo = huecoDeNoHecha(data, meal, opciones) ? null : porQueNoSeSabe(meal, historial, fecha, hoy);
  return motivo || (puesta ? GUARDADA_SIN_COMIDA : null);
}

const SIN_HUECO = Object.freeze({ slotId: null, semana: null, dia: null, planificado: null });

// El registro de «No la hice», con las mismas opciones. Si no se sabe de qué comida era, se guarda la respuesta sin decirlo: se sabe
// que no comió, y no se inventa qué tocaba.
export function registroNoHecha(data, meal, respuesta, opciones) {
  const { planificado, ...hueco } = huecoDeNoHecha(data, meal, opciones) || SIN_HUECO;
  return respuesta === OTRA_COSA
    ? { hecha: false, otra: true, ...hueco, planificado }
    : { hecha: false, ...hueco, macros: { kcal: 0, prot: 0, fat: 0, carb: 0 }, planificado };
}

// Qué día se marca con «No la hice» desde una comida abierta: hoy, si es la de hoy; ayer, si es la de ayer (que no se cenó se sabe al
// acabar el día); en las demás, null y no se ofrece. Sin elegirlo a mano: marcar «ayer» desde la cena de hoy guardaría la cena
// equivocada. `diaSemana(fecha)`: el nombre de su día. Con la fecha del menú (`inicio`), un día suyo solo tiene una comida: la de esa
// fecha, no la de la otra semana. Un día que no es de este menú (aún no había empezado, o ya ha acabado), o cualquiera en un menú sin
// fecha, sale de su día de la semana: la respuesta se guarda sin decir de qué comida era, pero no se pierde.
export function fechaDeNoHecha(meal, hoy, diaSemana, inicio = null) {
  const suya = fechaDelHueco(inicio, meal);
  const esLaDe = (f) => (suya && estaEnElMenu(inicio, f) ? suya === f : diaSemana(f) === meal.day);
  return [hoy, sumarDias(hoy, -1)].find(esLaDe) || null;
}

// ¿Es esta la comida de hoy? Solo ella se marca («Hecha», «Cambié algo»): la marca va siempre a hoy, y en la de otro día diría que está hecha
// la que no es. Como en `fechaDeNoHecha`, con la fecha del menú hoy es un solo día de los catorce (o ninguno, si aún no ha empezado o ya ha
// acabado); sin ella, el de su nombre, en las dos semanas.
export function esLaComidaDeHoy(meal, hoy, diaSemana, inicio = null) {
  const suya = fechaDelHueco(inicio, meal);
  return suya ? suya === hoy : diaSemana(hoy) === meal.day;
}

// Lo que hay que descontar de la despensa por lo comido: el mismo formato que necesidadesComida
// (logica/lista-compra-neta.js), con `gramos: null` para lo que se apunta sin cantidad (verdura, fruta).
export function necesidadesComidaReal(data, meal, cambios, extras) {
  return comidaReal(data, meal, cambios || {}, extras).comido.map((c) => {
    const food = getFood(data, c.foodId);
    return { foodId: c.foodId, nombre: food ? food.name : c.foodId, gramos: usaCantidad(food) ? c.gramos : null };
  });
}

// ---------- Leer lo guardado ----------
// ¿Hizo la comida del menú? (Tal cual o con cambios.) Ni «No comí» ni «Comí otra cosa» lo son.
export const estaHecha = (valor) => !!valor && (valor === true || valor.hecha !== false);

// ¿Qué se sabe que comió? Sus macros, o null si no se sabe: sin marcar, «Comí otra cosa» o un registro de antes sin detalle.
// «No comí» sí se sabe: todo a 0. Quien suma lo comido de un día usa esto, nunca `estaHecha`.
export const macrosDe = (valor) => (valor && typeof valor === "object" && valor.macros && !valor.otra ? valor.macros : null);

// La respuesta de «No la hice» (`NO_COMI` u `OTRA_COSA`), o null si no es una de ellas.
export function respuestaDe(valor) {
  if (!valor || estaHecha(valor)) return null;
  return valor.otra ? OTRA_COSA : NO_COMI;
}

// Lo que dura el menú. El mismo menú se puede usar otra vuelta sin generar otro, así que una marca de hace 14 días o más es de la
// vuelta anterior: un «No comí» de entonces pondría a 0 la comida de esta.
const DIAS_DEL_MENU = 14;

// Registros por id de comida del menú: si la misma comida se marcó en dos fechas, gana la más reciente.
// Se calcula una vez por pantalla y se reutiliza para todas sus comidas. Un «No la hice» de la vuelta anterior del menú
// (`DIAS_DEL_MENU`) no cuenta, ni tampoco lo que se marcara antes que él.
export function indiceRegistros(comidasCompletadas, hoy = fechaISO(new Date())) {
  const desde = sumarDias(hoy, 1 - DIAS_DEL_MENU);
  const indice = new Map();
  Object.keys(comidasCompletadas || {}).sort().forEach((fecha) => {
    Object.values(comidasCompletadas[fecha] || {}).forEach((r) => {
      if (!r || typeof r !== "object" || !r.slotId) return;
      if (respuestaDe(r) && fecha < desde) indice.delete(r.slotId);
      else indice.set(r.slotId, r);
    });
  });
  return indice;
}

export function registroDeSlot(comidasCompletadas, slotId, hoy) {
  return (slotId && indiceRegistros(comidasCompletadas, hoy).get(slotId)) || null;
}

// ¿Se han tocado las raciones con − y + después de marcarla? Las tocadas llevan su marca en el hueco (`_t`, logica/menu-operaciones.js; «*» es
// restablecer), y el registro dice las que ya lo estaban al marcar (`raciones`; sin él no había ninguna, y null es que no se sabe).
function racionesTocadasDespues(data, meal, registro) {
  const tocadas = meal._t || {};
  if (!Object.keys(tocadas).length) return false;
  if (registro.raciones === null) return true;
  const alMarcar = registro.raciones || {};
  return mealComponents(data, meal).some((c) => {
    const suya = alMarcar[c.slotKey];
    return suya ? suya.ahora !== c.raciones : !!(tocadas[c.slotKey] || tocadas["*"]);
  });
}

// Las de una comida marcada con cambios: las que se guardaron al marcarla, que son lo que se comió. Las de ahora cambiarían al borrar un alimento o
// corregir el plato. Solo valen estas si después se han tocado sus raciones, que es decir que se comió otra cantidad (y ni así si el plato ya no
// lleva los alimentos cambiados), o en un registro de antes, sin `antes`, que tampoco apuntaba las raciones. Si son las mismas, las de ahora: las
// guardadas están redondeadas. Lo comido de más, igual: si su alimento se ha borrado del catálogo ya no se puede calcular, y valen las guardadas.
function macrosConCambios(data, meal, registro) {
  const { cambios, movidos } = cambiosEnSuSitio(data, meal, registro.cambios);
  const deAhora = comidaReal(data, meal, cambios, registro.extras).macros;
  const guardadas = registro.macros;
  const deAntes = Object.values(registro.cambios || {}).some((c) => c.antes === undefined);
  const faltaUno = (registro.extras || []).some((e) => !e || !getFood(data, e.foodId));
  if (!guardadas || (!movidos && !faltaUno && (deAntes || racionesTocadasDespues(data, meal, registro)))) return deAhora;
  const redondeadas = redondearMacros(deAhora);
  return Object.keys(redondeadas).every((k) => redondeadas[k] === guardadas[k]) ? deAhora : guardadas;
}

// Las macros de una comida del menú como se comió: las reales si se marcó con cambios; 0 si se marcó «No comí» (`noComida`);
// si no, las del menú (también con «Comí otra cosa», `otraCosa`: no se sabe qué fue). `conCifra`: si hay unas kcal que enseñar,
// aunque sean 0 (todo bajado a 0 raciones). Un hueco vacío o unos alimentos sin sus datos también suman 0, pero ahí no se sabe; si llevan algo
// de más, sí hay algo que enseñar: lo que eso suma, que el día ya cuenta.
export function totalesComidaReal(data, meal, indice = indiceRegistros(data && data.comidasCompletadas)) {
  const r = meal && indice.get(meal.id);
  const respuesta = respuestaDe(r);
  const marcas = { cambiada: tieneCambios(r), noComida: respuesta === NO_COMI, otraCosa: respuesta === OTRA_COSA };
  if (marcas.noComida) return { ...emptyMacros(), ...marcas, conCifra: true };
  const algoDeMas = marcas.cambiada && (r.extras || []).length > 0;
  const conCifra = algoDeMas || mealComponents(data, meal).some((c) => !!c.macros);
  return { ...(marcas.cambiada ? macrosConCambios(data, meal, r) : mealTotals(data, meal)), ...marcas, conCifra };
}

// Lo mismo para un día del menú (semana y día): suma lo comido de verdad en las comidas cambiadas y lo
// del menú en el resto. `cambiadas` cuenta las comidas con cambios y `noComidas`, las de «No comí», para avisarlo en pantalla.
export function totalesDiaReal(data, menu, week, day, hoy) {
  const indice = indiceRegistros(data && data.comidasCompletadas, hoy);
  let total = emptyMacros();
  let cambiadas = 0;
  let noComidas = 0;
  (menu || []).filter((s) => s.week === week && s.day === day).forEach((meal) => {
    const t = totalesComidaReal(data, meal, indice);
    if (t.cambiada) cambiadas += 1;
    if (t.noComida) noComidas += 1;
    total = addMacros(total, t);
  });
  return { ...total, cambiadas, noComidas };
}
