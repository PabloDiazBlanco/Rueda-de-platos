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
//     macros: { kcal, prot, fat, carb },  // lo comido, redondeado: sirve aunque ese menú ya no exista
//     planificado: { kcal, prot, fat, carb } | null,   // lo que propuso la app para esa comida (abajo, «Lo planificado»)
//     cambios: { [clave de la línea]: ({ foodId, gramos } | { omitido: true }) + antes } }   // solo si hubo cambios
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

// ---------- Lo comido ----------
// Aplica los cambios a las líneas de la comida. Devuelve:
//   lineas:      cada línea con su `cambio` (si lo hay)
//   comido:      lo que se comió de verdad: [{ foodId, gramos, cuenta }] (sin lo marcado «no lo comí»)
//   macros:      sus macros (lo que cuenta)
//   planificadas: las macros del menú para esa comida, para enseñar la diferencia
//   hayCambios
export function comidaReal(data, meal, cambios = {}) {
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
  const macros = comido
    .filter((c) => c.cuenta)
    .reduce((acc, c) => addMacros(acc, macrosFor(data, { foodId: c.foodId, gramos: c.gramos })), emptyMacros());
  const hayCambios = lineas.some((l) => l.cambio);
  return { lineas, comido, macros, planificadas: mealTotals(data, meal), hayCambios };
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
  if (!componentes.length || !componentes.every((c) => c.sinCalculo || (c.ingredient && conDatos(c.ingredient)))) return null;
  return redondearMacros(mealTotals(data, hueco));
}

// De qué comida del menú habla un registro.
const delHueco = (meal) => ({ slotId: meal.id, semana: meal.week ?? null, dia: meal.day ?? null });

// El registro que se guarda al marcar la comida: «Hecha» (sin cambios) o con lo que se cambió. Los
// cambios que no cambian nada (el mismo alimento con los mismos gramos) no se guardan. `historial`: el de los menús, para lo
// planificado y el alimento original de cada cambio.
export function registroComida(data, meal, cambios = null, historial = null) {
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
  const real = comidaReal(data, meal, limpios);
  const registro = { hecha: true, ...delHueco(meal), macros: redondearMacros(real.macros), planificado: macrosPlanificadas(data, propuesto) };
  if (Object.keys(limpios).length) registro.cambios = limpios;
  return registro;
}

// ---------- «No la hice» ----------
// Las dos respuestas, como las llama la app por dentro (y la columna `respuesta` de «Descargar mis datos»).
export const NO_COMI = "no_comi";
export const OTRA_COSA = "otra_cosa";

const SIN_HUECO = Object.freeze({ slotId: null, semana: null, dia: null });

// ¿Este hueco ya estaba en el menú el día `fecha`? El de hoy, sí: es el que se ve. El de ayer, solo si el menú es de antes de
// ayer: si se ha generado hoy, ayer tocaba otra cosa; y si se generó ayer mismo (lo normal, un domingo por la tarde para la
// semana), no se sabe si antes o después de esa comida, porque las comidas no tienen hora. Dándolo por bueno se guardaría como
// previsto algo que quizá no lo era, y la comida de ese hueco, que está por llegar, saldría a 0 y fuera de la compra.
function estabaEnElMenu(meal, historial, fecha, hoy) {
  if (fecha >= hoy) return true;
  const entrada = entradaDelHueco(historial, meal);
  const cuando = new Date((entrada ? entrada.generatedAt : (meal._g || [])[0]) || NaN);
  return !Number.isNaN(cuando.getTime()) && fechaISO(cuando) < fecha;
}

// El registro de «No la hice» para el día `fecha` (hoy o ayer; `hoy`, el de la pantalla). Si la comida abierta no estaba en el
// menú ese día, se guarda la respuesta sin decir de qué comida era: se sabe que no comió, y no se inventa qué tocaba.
export function registroNoHecha(data, meal, respuesta, { historial = null, fecha, hoy }) {
  const estaba = estabaEnElMenu(meal, historial, fecha, hoy);
  const hueco = estaba ? delHueco(meal) : SIN_HUECO;
  const planificado = estaba ? macrosPlanificadas(data, huecoPropuesto(meal, historial)) : null;
  return respuesta === OTRA_COSA
    ? { hecha: false, otra: true, ...hueco, planificado }
    : { hecha: false, ...hueco, macros: { kcal: 0, prot: 0, fat: 0, carb: 0 }, planificado };
}

// Qué día se marca con «No la hice» desde una comida abierta: el menú no tiene fechas, así que sale de su día de la semana. Si
// es el de hoy, hoy; si es el de ayer, ayer (que no se cenó se sabe al acabar el día); en las demás, null y no se ofrece. Sin
// elegirlo a mano: marcar «ayer» desde la cena de hoy guardaría la cena equivocada. `diaSemana(fecha)`: el nombre de su día.
export function fechaDeNoHecha(meal, hoy, diaSemana) {
  return [hoy, sumarDias(hoy, -1)].find((f) => diaSemana(f) === meal.day) || null;
}

// Lo que hay que descontar de la despensa por lo comido: el mismo formato que necesidadesComida
// (logica/lista-compra-neta.js), con `gramos: null` para lo que se apunta sin cantidad (verdura, fruta).
export function necesidadesComidaReal(data, meal, cambios) {
  return comidaReal(data, meal, cambios).comido.map((c) => {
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

// Las macros de una comida del menú como se comió: las reales si se marcó con cambios; 0 si se marcó «No comí» (`noComida`);
// si no, las del menú (también con «Comí otra cosa»: no se sabe qué fue).
export function totalesComidaReal(data, meal, indice = indiceRegistros(data && data.comidasCompletadas)) {
  const r = meal && indice.get(meal.id);
  if (r && r.cambios && Object.keys(r.cambios).length) return { ...comidaReal(data, meal, r.cambios).macros, cambiada: true, noComida: false };
  if (respuestaDe(r) === NO_COMI) return { ...emptyMacros(), cambiada: false, noComida: true };
  return { ...mealTotals(data, meal), cambiada: false, noComida: false };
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
