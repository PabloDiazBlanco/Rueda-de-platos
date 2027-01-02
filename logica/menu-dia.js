// ---------- Un día del menú ----------
// Módulo de lógica pura (sin JSX, sin React). La pantalla del menú enseña un solo día y, de él, una comida en grande (documentacion/menu.md,
// «Un día a la vez»). Aquí está lo que esa pantalla tiene que decidir: qué comida toca, cuál va antes y cuál después, qué alimentos lleva,
// qué se ha marcado y cuánto se lleva comido hoy. Nada de esto se guarda: sale del menú y de las comidas marcadas.
import { DAYS } from "comun";
import { getFood, macrosFor, composedMacros, addMacros, emptyMacros, filasSinAlimento } from "macros";
import { mealComponents, mealTotals, ingredientePorNombre } from "comida-calculo";
import { OTRA_COSA, cambiosEnSuSitio, estaHecha, extrasLimpios, huecoPropuesto, indiceRegistros, macrosDe, respuestaDe, tieneCambios, totalesComidaReal } from "comida-real";
import { sumarDias } from "entreno-calculo";

// ---------- El orden ----------
export const comidasDelDia = (menu, semana, dia) => (menu || []).filter((h) => h.week === semana && h.day === dia);

// Los catorce días seguidos, del lunes de la semana 1 al domingo de la 2.
const DIAS = [1, 2].flatMap((semana) => DAYS.map((dia) => ({ semana, dia })));
const puestoDe = (semana, dia) => DIAS.findIndex((d) => d.semana === semana && d.dia === dia);

// El día de antes (`sentido` -1) o el de después (1), o null en las puntas del menú.
export const diaDeAlLado = (semana, dia, sentido) => DIAS[puestoDe(semana, dia) + sentido] || null;

// La comida de antes o la de después, `{ semana, dia, comida, cruza }`, o null en las puntas. Tras la última de un día va la primera del siguiente, y
// `cruza` dice que se cambia de día. Un día sin comidas se salta.
export function comidaDeAlLado(menu, { semana, dia, id }, sentido) {
  const suyas = comidasDelDia(menu, semana, dia);
  const vecina = suyas[suyas.findIndex((h) => h.id === id) + sentido];
  if (vecina) return { semana, dia, comida: vecina, cruza: false };
  for (let d = diaDeAlLado(semana, dia, sentido); d; d = diaDeAlLado(d.semana, d.dia, sentido)) {
    const otras = comidasDelDia(menu, d.semana, d.dia);
    if (otras.length) return { ...d, comida: otras[sentido > 0 ? 0 : otras.length - 1], cruza: true };
  }
  return null;
}

// ---------- La que toca ----------
// Hasta qué hora (en horas, 16,5 son las 16:30) puede tocar cada comida: a partir de ahí, lo normal es que ya se haya comido o saltado, se haya
// marcado o no. La app no pregunta a qué hora se come, así que son horas holgadas de aquí; solo deciden qué se enseña primero.
const HASTA = { "Desayuno": 11.5, "Media mañana": 13, "Comida": 17, "Merienda": 20, "Cena": 24 };

// De las comidas de hoy, la que toca: la primera sin marcar a la que no se le ha pasado la hora. Así quien marca lo que come ve la siguiente, y quien no
// marca nada no se encuentra el desayuno a la hora de cenar. null si ya no queda ninguna. `marcada(comida)`: si ya tiene respuesta («Hecha» o «No la hice»).
export const comidaQueToca = (comidas, marcada, hora) => comidas.find((h) => !marcada(h) && hora < (HASTA[h.mealType] ?? 24)) || null;

// La que se enseña al llegar a un día: la que toca si es hoy (o, si ya no queda ninguna, la última); en los demás, la primera.
export function comidaAlLlegar(comidas, { esHoy, marcada, hora }) {
  if (!esHoy) return comidas[0] || null;
  return comidaQueToca(comidas, marcada, hora) || comidas[comidas.length - 1] || null;
}

// ---------- El gesto ----------
// ¿Se pasa de comida al soltar el dedo? Si se ha arrastrado la cuarta parte de la tarjeta, o menos pero de un tirón. `dx`: lo recorrido de lado; `ms`: lo
// que ha durado. Solo cuenta dónde se suelta: quien se arrepiente y vuelve no pasa.
const TIRON = { px: 40, ms: 250 };
export const pasaDeComida = ({ dx, ancho, ms }) => Math.abs(dx) >= ancho / 4 || (Math.abs(dx) >= TIRON.px && ms <= TIRON.ms);

// ---------- Lo que lleva ----------
// Los alimentos de una comida, uno a uno, para la lista y para el dibujo del plato: `{ clave, nombre, gramos, foodId, nota }`. Los platos compuestos se abren
// en lo que llevan. `nombre` null: el alimento se borró del catálogo. `gramos` null: no se sabe (una verdura sin cantidad). Las claves son las de
// `lineasComida` (logica/comida-real.js), que aquí no vale porque deja fuera lo que no tiene alimento, y en el menú hay que verlo.
function deUnComponente(data, c) {
  const con = (clave, nombre, food, gramos) => ({ clave, nombre, foodId: food ? food.id : null, gramos: gramos > 0 || gramos === 0 ? gramos : null, nota: c.note || null });
  if (c.sinCalculo) {
    const ing = ingredientePorNombre(data, c.label, "verdura");
    return [con(c.slotKey, c.label, ing && getFood(data, ing.foodId), (ing && Number(ing.gramos)) || null)];
  }
  const filas = (c.ingredient && c.ingredient.composicion) || [];
  if (!filas.length) return [con(c.slotKey, c.label, c.ingredient && getFood(data, c.ingredient.foodId), c.macros ? c.macros.gramos : null)];
  return filas.map((fila, i) => {
    const food = getFood(data, fila.foodId);
    return con(`${c.slotKey}:${i}`, food ? food.name : null, food, Number(fila.gramos) * c.raciones);
  });
}

// Con `registro` (lo marcado con «Cambié algo»), lo que se comió de verdad: `estado` «cambiado» (otro alimento u otra cantidad), «noComido» o «deMas».
export function alimentosDeLaComida(data, meal, registro = null) {
  const delMenu = mealComponents(data, meal).flatMap((c) => deUnComponente(data, c));
  if (!tieneCambios(registro)) return delMenu;
  const { cambios } = cambiosEnSuSitio(data, meal, registro.cambios);
  const conCambio = (a) => {
    const c = cambios[a.clave];
    if (!c) return a;
    if (c.omitido) return { ...a, estado: "noComido" };
    const food = getFood(data, c.foodId);
    return { ...a, nombre: food ? food.name : null, foodId: food ? food.id : null, gramos: Number(c.gramos) || 0, nota: null, estado: "cambiado" };
  };
  const deMas = extrasLimpios(data, registro.extras)
    .map((e, i) => ({ clave: `deMas:${i}`, nombre: getFood(data, e.foodId).name, foodId: e.foodId, gramos: e.gramos, nota: null, estado: "deMas" }));
  return [...delMenu.map(conCambio), ...deMas];
}

// ---------- La hoja de una comida: gramos con − y + ----------
// La persona ve y cambia gramos; lo que se guarda siguen siendo raciones del componente (`meal.raciones`), como siempre. Una línea por componente: un alimento
// suelto lleva sus gramos, y un plato compuesto (unas tostadas), los de todo él, porque su ración es del plato entero: `dentro` dice lo que lleva.
//
// Cuatro decimales y no los dos de antes: con dos, en un arroz de 150 g cada centésima son 1,5 g, y al escribir 161 saldría 160 o 162.
const redondearRacion = (n) => Math.round(n * 10000) / 10000;

// De cuánto en cuánto van el − y el +: al gramo lo que se pone a cucharadas, de 10 en 10 un plato. Depende de la cantidad del menú y no de la que hay en cada
// momento: si no, el mismo botón iría cambiando de paso al pulsarlo.
export const pasoDeGramos = (gramos) => (gramos < 30 ? 1 : gramos < 100 ? 5 : 10);

// Lo que propuso la app para cada componente, en raciones, o null si no se sabe. Sale de la copia del menú que guarda el historial (`huecoPropuesto`). Si ese
// menú ya no está y la ración la ha tocado la persona (`_t`), vale la cantidad base, que es a lo que volvía «Restablecer».
function racionDeAntes(meal, propuesto, slotKey) {
  const de = (raciones) => (raciones && raciones[slotKey] !== undefined ? Number(raciones[slotKey]) : 1);
  if (propuesto) return de(propuesto.raciones);
  return meal._t && meal._t[slotKey] ? 1 : null;
}

// `{ clave, nombre, nota, foodId, dentro, gramos, porRacion, macros, antes, paso, faltan, sinCuenta }`:
// - `gramos`, los de ahora, o null si no se saben (un alimento borrado o sin cantidad): esa línea no lleva − ni +. `porRacion`, los de una ración.
// - `antes`: `{ gramos, raciones }`, lo que propuso la app, solo si ahora es otra cosa. `dentro`: los alimentos de un plato de varios, con sus kcal.
// - `sinCuenta`: la verdura del menú, que ni suma kcal ni tiene raciones (logica/comida-calculo.js, `mealComponents`): se enseña y no se cambia.
function lineaDeLaHoja(data, meal, propuesto, c) {
  const alimentos = deUnComponente(data, c);
  const [solo] = alimentos;
  const comun = { clave: c.slotKey, nota: c.note || null, faltan: filasSinAlimento(data, c.ingredient) };
  if (c.sinCalculo) return { ...comun, nombre: solo.nombre, foodId: solo.foodId, dentro: [], gramos: solo.gramos, macros: null, antes: null, sinCuenta: true };
  const deVarios = alimentos.length > 1;
  const suyo = deVarios ? { nombre: c.label, foodId: null } : { nombre: solo.nombre || c.label, foodId: solo.foodId };
  const dentro = deVarios ? alimentos.map((a) => ({ ...a, kcal: (macrosFor(data, a) || { kcal: null }).kcal })) : [];
  const de = (raciones) => c.ingredient && composedMacros(data, c.ingredient, (c.baseFactor === undefined ? 1 : c.baseFactor) * raciones);
  const deUna = de(1);
  if (!c.macros || !deUna) return { ...comun, ...suyo, dentro, gramos: null, macros: null, antes: null };
  const gramos = Math.round(c.macros.gramos);
  const raciones = racionDeAntes(meal, propuesto, c.slotKey);
  // Alimento a alimento, como los de ahora: 40 y 125 g a 2,3 raciones son 379,5 g, pero 165 × 2,3 da 379,4999..., y un plato sin tocar saldría cambiado de 379 a 380.
  const gramosDeAntes = raciones === null ? null : Math.round(de(raciones).gramos);
  return {
    ...comun, ...suyo, dentro, gramos, porRacion: deUna.gramos, macros: c.macros, paso: pasoDeGramos(gramosDeAntes || deUna.gramos),
    antes: gramosDeAntes === null || gramosDeAntes === gramos || raciones === c.raciones ? null : { gramos: gramosDeAntes, raciones },
  };
}
export function lineasDeLaHoja(data, meal, historial = null) {
  const propuesto = huecoPropuesto(meal, historial);
  return mealComponents(data, meal).map((c) => lineaDeLaHoja(data, meal, propuesto, c));
}

// Las raciones que dejan una línea en esos gramos. Los de antes son las de antes, exactas: si no, volver a ellos con el − dejaría la comida «ajustada» por una milésima.
export const racionesParaGramos = (linea, gramos) =>
  (linea.antes && linea.antes.gramos === gramos ? linea.antes.raciones : redondearRacion(gramos / linea.porRacion));

// Las kcal de la comida como la propuso la app, o null si no se ha cambiado nada.
export function kcalDeAntes(data, meal, lineas) {
  const cambiadas = lineas.filter((l) => l.antes);
  if (!cambiadas.length) return null;
  const raciones = { ...meal.raciones, ...Object.fromEntries(cambiadas.map((l) => [l.clave, l.antes.raciones])) };
  return mealTotals(data, { ...meal, raciones }).kcal;
}

// ---------- Lo marcado ----------
// Un menú son 14 días. Sin fecha se puede usar varias vueltas seguidas, y lo marcado hace 14 días o más es de otra: ni su ✓ ni lo que se cambió entonces dicen nada
// de la comida de ahora, que es la que se va a cocinar. Con fecha (`inicio`) se sabe desde cuándo es esta, así que lo suyo cuenta también cuando ya ha
// acabado; con una semana de margen, por si la fecha se corrigió después de empezar (como en `inicioDeLoHecho`, logica/menu-fechas.js).
const DIAS_DEL_MENU = 14;
export function marcasDeEstaVuelta(comidasCompletadas, hoy, inicio = null) {
  const desde = [sumarDias(hoy, 1 - DIAS_DEL_MENU), inicio && sumarDias(inicio, -7)].filter(Boolean).sort()[0];
  return Object.fromEntries(Object.entries(comidasCompletadas || {}).filter(([fecha]) => fecha >= desde));
}

// Qué se ha marcado de cada comida, para su ✓ y su tarjeta: `marcaDe(meal, esLaDeHoy)` da el registro, o null. La de hoy es la que haya hoy de ese tipo
// (también la de antes, `true`, o la de un menú que se cambió después): es la misma que marca y quita «Hecha». Las demás, por su comida.
// `marcas`: las de `marcasDeEstaVuelta`.
export function marcasDelMenu(marcas, hoy) {
  const { [hoy]: deHoy = {}, ...antes } = marcas;
  const indice = indiceRegistros(antes, hoy);
  return (meal, esLaDeHoy) => {
    if (esLaDeHoy) return deHoy[meal.mealType] || null;
    const suyaDeHoy = Object.values(deHoy).find((r) => r && r.slotId === meal.id); // marcada hoy con el menú puesto en otra fecha
    return suyaDeHoy || indice.get(meal.id) || null;
  };
}

// Lo que se lleva comido hoy, para «383 de 1.800 kcal»: `{ ...macros, marcadas, sinSaber }`. Sale de lo marcado, nunca de lo que falta por comer. `comidas`: las de
// hoy en el menú. De una hecha, lo que se comió; de «No comí», 0; «Comí otra cosa» no se sabe cuánto fue y no suma (`sinSaber`, cuántas hay así). Lo marcado de otra comida (el
// menú se cambió después de desayunar) suma lo que se guardó, que no lleva sal, azúcares ni fibra.
export function comidoHoy(data, comidas, hoy) {
  const deHoy = ((data && data.comidasCompletadas) || {})[hoy] || {};
  const indice = indiceRegistros({ [hoy]: deHoy }, hoy);
  let total = emptyMacros();
  let marcadas = 0;
  let sinSaber = 0;
  Object.entries(deHoy).forEach(([tipo, registro]) => {
    if (!registro) return;
    marcadas += 1;
    if (respuestaDe(registro) === OTRA_COSA) sinSaber += 1;
    if (!estaHecha(registro)) return;
    const suya = comidas.find((h) => h.mealType === tipo);
    const esEsa = suya && (!registro.slotId || registro.slotId === suya.id);
    const sinDetalle = suya && !macrosDe(registro);
    if (esEsa) total = addMacros(total, totalesComidaReal(data, suya, indice));
    else total = addMacros(total, sinDetalle ? mealTotals(data, suya) : macrosDe(registro));
  });
  return { ...total, marcadas, sinSaber };
}

// La respuesta de «No la hice», para quien pinta la tarjeta sin tener que saber de registros.
export const marcadaYa = (registro) => estaHecha(registro) || !!respuestaDe(registro);

// ---------- Fibra, azúcares y sal ----------
// A qué alimentos que han contado les falta cada dato en el catálogo: se cuentan como 0, así que el total de verdad puede ser mayor y hay que decirlo.
// `alimentos`: los de `alimentosDeLaComida`.
export function datosQueFaltan(data, alimentos) {
  const foods = alimentos.filter((a) => a.foodId && a.estado !== "noComido" && a.clave !== "verdura" && macrosFor(data, a)).map((a) => getFood(data, a.foodId));
  return ["fibra", "azucares", "sal"].filter((que) => foods.some((f) => f[que] === undefined));
}
