// ---------- Cálculo de comidas ----------
// Módulo de lógica pura (sin JSX): a partir de una comida del menú (o del menú entero),
// calcula sus componentes con macros ya escalados, los totales, y las listas para
// exportar/imprimir o para la lista de la compra. Depende solo de macros.js.
import { getFood, macrosFor, emptyMacros, addMacros, composedMacros } from "macros";
import { t } from "i18n";

// ---------- De un nombre del menú a su ingrediente ----------
// El menú guarda cada componente por su nombre (`protein: "Pollo"`, `item: "Tostadas"`...), no por id,
// para que se lea bien. Pero el nombre no basta: dos ingredientes de carpetas distintas pueden llamarse
// igual, y el cuestionario de alta lo provoca solo (elegir «Tostadas» en el desayuno y en la merienda crea
// dos «Tostadas» con composición distinta). Buscando solo por nombre, la merienda se calculaba, se compraba
// y se descontaba con la composición del desayuno (A-H1 del diagnóstico de octubre de 2026). Cada hueco
// sale siempre de una carpeta fija, así que se busca primero en esa carpeta; si ahí no está (datos raros:
// un ingrediente que cambió de carpeta después de generar el menú), se cae al primero con ese nombre,
// como antes. No cambia nada de lo guardado.
export const CARPETA_COMIDA_LIGERA = { "Desayuno": "desayuno", "Media mañana": "media_manana", "Merienda": "merienda" };
export function carpetaDeHueco(slotKey, mealType) {
  if (slotKey === "protein") return "proteina";
  if (slotKey === "carbo") return "carbo";
  if (slotKey === "verdura") return "verdura";
  if (slotKey === "closedDish") return "cerrado";
  if (slotKey === "item") return CARPETA_COMIDA_LIGERA[mealType] || null;
  return null;
}
export function ingredientePorNombre(data, nombre, carpeta) {
  if (!data || !nombre) return null;
  const lista = data.ingredients || [];
  return (carpeta && lista.find((i) => i.name === nombre && i.category === carpeta)) || lista.find((i) => i.name === nombre) || null;
}

// Devuelve los componentes de una comida del menú, cada uno con su ingrediente, sus raciones
// y sus macros ya escalados. Es la fuente única de la que tiran el detalle de comida y las
// estadísticas del menú, para que nunca puedan discrepar entre sí.
// `slotKey` identifica cada componente dentro de la comida (así se guardan las raciones por separado).
export function mealComponents(data, meal) {
  if (!data || !meal) return [];
  const byName = (name, slotKey) => ingredientePorNombre(data, name, carpetaDeHueco(slotKey, meal.mealType));
  const raciones = meal.raciones || {};
  const rowsFor = [];

  // Fila de grasa de ajuste fino, compartida entre el plato cerrado y la comida normal.
  // meal.grasaExtra es el mecanismo actual (elige entre tus opciones de la pestaña "Grasas");
  // meal.aceiteExtra se mantiene por compatibilidad con menús generados antes de que existiera esa pestaña.
  // `note` es un código («ajusteFino», «mitad»), no un texto: la interfaz lo traduce (`menu.nota.*`). Hasta
  // octubre de 2026 el «(ajuste fino)» se pegaba aquí en español y salía así en todos los idiomas.
  function grasaExtraRow() {
    if (meal.grasaExtra) {
      return {
        slotKey: "grasaExtra",
        label: meal.grasaExtra.nombre,
        note: "ajusteFino",
        ingredient: { foodId: meal.grasaExtra.foodId, gramos: meal.grasaExtra.gramos },
      };
    }
    if (meal.aceiteExtra) {
      const aove = data.foods && data.foods.find((f) => f.id === "f_aove");
      return {
        slotKey: "aceiteExtra",
        label: aove ? aove.name : "Aceite de oliva",
        note: "ajusteFino",
        ingredient: aove ? { foodId: aove.id, gramos: meal.aceiteExtra } : null,
      };
    }
    return null;
  }

  if (meal.closedDish) {
    rowsFor.push({ slotKey: "closedDish", label: meal.closedDish, ingredient: byName(meal.closedDish, "closedDish") });
    const gRow = grasaExtraRow();
    if (gRow) rowsFor.push(gRow);
  } else if (meal.item) {
    rowsFor.push({ slotKey: "item", label: meal.item, ingredient: byName(meal.item, "item") });
  } else {
    if (meal.protein) rowsFor.push({ slotKey: "protein", label: meal.protein, ingredient: byName(meal.protein, "protein") });
    if (meal.carbo) {
      rowsFor.push({
        slotKey: "carbo",
        label: meal.carbo,
        ingredient: byName(meal.carbo, "carbo"),
        // En los días de garbanzos el carbo va al 50%, así que su ración base es la mitad.
        baseFactor: meal.garbanzos ? 0.5 : 1,
        note: meal.garbanzos ? "mitad" : null,
      });
    }
    if (meal.garbanzos) {
      const g = data.ingredients.find((i) => i.category === "especial");
      if (g) rowsFor.push({ slotKey: "garbanzos", label: g.name, ingredient: g, baseFactor: 0.5, note: "mitad" });
    }
    // La verdura se muestra (para saber qué toca), pero sin ingrediente vinculado a propósito:
    // no cuenta en el cálculo de raciones ni en los totales de macros/kcal de la comida.
    if (meal.verdura) rowsFor.push({ slotKey: "verdura", label: meal.verdura, ingredient: null, sinCalculo: true });

    const gRow = grasaExtraRow();
    if (gRow) rowsFor.push(gRow);
  }

  return rowsFor.map((r) => {
    const base = r.baseFactor === undefined ? 1 : r.baseFactor;
    const userRaciones = raciones[r.slotKey] === undefined ? 1 : Number(raciones[r.slotKey]);
    const efectivas = base * userRaciones;
    const isComposedSlot = r.slotKey === "closedDish" || r.slotKey === "item";
    return {
      ...r,
      raciones: userRaciones,
      macros: r.ingredient ? (isComposedSlot ? composedMacros(data, r.ingredient, efectivas) : macrosFor(data, r.ingredient, efectivas)) : null,
    };
  });
}

// ¿Siguen en el catálogo todos los platos de este menú? (Para poder repetirlo; el menú los guarda por su nombre.)
const LO_QUE_LLEVA_NOMBRE = ["protein", "carbo", "verdura", "closedDish", "item"];
function platosDelHueco(data, hueco) {
  const porNombre = LO_QUE_LLEVA_NOMBRE.filter((k) => hueco[k]).map((k) => ingredientePorNombre(data, hueco[k], carpetaDeHueco(k, hueco.mealType)));
  const garbanzos = hueco.garbanzos ? [(data.ingredients || []).find((i) => i.category === "especial")] : [];
  const grasa = hueco.grasaExtra ? [getFood(data, hueco.grasaExtra.foodId)] : [];
  return [...porNombre, ...garbanzos, ...grasa];
}
export const platosEnElCatalogo = (data, menu) => !!data && (menu || []).every((h) => !!h && platosDelHueco(data, h).every(Boolean));

// Suma los macros de todos los componentes de una comida.
export function mealTotals(data, meal) {
  return mealComponents(data, meal).reduce((acc, c) => addMacros(acc, c.macros), emptyMacros());
}

// Suma los macros de todas las comidas de un día concreto.
export function dayTotals(data, menu, week, day) {
  if (!menu) return emptyMacros();
  return menu
    .filter((s) => s.week === week && s.day === day)
    .reduce((acc, meal) => addMacros(acc, mealTotals(data, meal)), emptyMacros());
}

// Para exportar/imprimir: convierte una comida en una lista de "nombre (Xg)", pensada para
// cocinar con ella delante. A diferencia de mealComponents, aquí los platos compuestos
// (desayuno/merienda/plato cerrado hechos de varios ingredientes) se abren en sus componentes
// por separado, en vez de mostrar solo el total — es lo que hace falta para saber cuánto pesar
// de cada cosa. Respeta las raciones que el usuario haya ajustado para esa comida.
// `conCantidades: false` (Menú simple, Tanda 3 del rediseño) deja los mismos nombres pero sin el
// gramaje — sigue abriendo los platos compuestos en sus componentes, porque aunque no se sepa
// cuánto pesar, sigue haciendo falta saber que hay que comprar pan Y jamón, no solo "el plato".
// Lo que se lee en vez de un alimento que se borró del catálogo y aún está en un plato: «Falta un alimento (Hamburguesa)».
export function nombreDeLoQueFalta(platos, idioma) {
  return platos.length ? t(idioma, "plato.faltaAlimentoEn", { platos: platos.join(", ") }) : t(idioma, "plato.faltaAlimento");
}

export function mealExportParts(data, meal, { conCantidades = true, idioma = "es" } = {}) {
  const components = mealComponents(data, meal);
  const parts = [];
  components.forEach((c) => {
    const ing = c.ingredient;
    if (ing && Array.isArray(ing.composicion) && ing.composicion.length) {
      ing.composicion.forEach((item) => {
        const food = getFood(data, item.foodId);
        const nombre = food ? food.name : nombreDeLoQueFalta([], idioma);
        if (!conCantidades) { parts.push(nombre); return; }
        const gramos = Math.round(Number(item.gramos) * c.raciones);
        parts.push(`${nombre} (${gramos}g)`);
      });
    } else if (c.macros) {
      if (!conCantidades) { parts.push(c.label); return; }
      const suffix = c.note ? ` (${t(idioma, "menu.nota." + c.note)})` : "";
      parts.push(`${c.label}${suffix} (${Math.round(c.macros.gramos)}g)`);
    } else {
      parts.push(c.label);
    }
  });
  return parts;
}

// Agrega, para todo un menú generado (o solo una semana de él), cuántos gramos hacen falta de cada
// alimento — la lista de la compra. Igual que mealExportParts, los platos compuestos (desayuno,
// merienda, cerrados) se abren en sus alimentos reales, porque eso es lo que se compra; se agrupan
// por la categoría del ingrediente al que pertenecen (así el pan/carne/queso de una hamburguesa
// completa caen todos bajo "Platos cerrados", en vez de repartirse por categorías que no tienen).
// `conCantidades: false` (Menú simple, Tanda 3 del rediseño): mismos alimentos, mismo agrupado, pero
// el gramaje agregado no se devuelve — solo hace falta saber qué comprar, no cuánto.
export function calcularListaCompra(data, menu, weekFilter, { conCantidades = true, idioma = "es" } = {}) {
  if (!menu) return [];
  const slots = menu.filter((s) => weekFilter === "todo" || s.week === weekFilter);
  const totales = {};

  // `nombre` null: un alimento que ya no está. Su fila dice en qué platos falta.
  const faltaEn = {};
  function addItem(key, nombre, categoria, gramos, plato) {
    if (!gramos) return;
    if (!totales[key]) totales[key] = { key, nombre, categoria, gramos: 0 };
    totales[key].gramos += gramos;
    if (nombre !== null) return;
    faltaEn[key] = (faltaEn[key] || new Set()).add(plato);
    totales[key].nombre = nombreDeLoQueFalta([...faltaEn[key]], idioma);
  }

  slots.forEach((meal) => {
    mealComponents(data, meal).forEach((c) => {
      const ing = c.ingredient;
      if (!ing) return;
      const categoria = ing.category || (c.slotKey === "grasaExtra" || c.slotKey === "aceiteExtra" ? "grasa" : "especial");
      if (Array.isArray(ing.composicion) && ing.composicion.length) {
        ing.composicion.forEach((item) => {
          const food = getFood(data, item.foodId);
          const gramos = Number(item.gramos) * c.raciones;
          addItem(item.foodId, food ? food.name : null, categoria, gramos, c.label);
        });
      } else if (c.macros) {
        const food = getFood(data, ing.foodId);
        addItem(ing.id || ing.foodId || c.label, food ? food.name : c.label, categoria, c.macros.gramos);
      }
    });
  });

  const lista = Object.values(totales).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return conCantidades ? lista : lista.map(({ key, nombre, categoria }) => ({ key, nombre, categoria }));
}
