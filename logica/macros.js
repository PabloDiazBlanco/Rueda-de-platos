// ---------- Cálculo de macros ----------
// Módulo de lógica pura (sin JSX): busca alimentos en el catálogo y calcula sus macros
// escalados por gramos/raciones. No depende de React ni de ninguna otra parte de la app.

export function getFood(data, foodId) {
  if (!foodId || !data || !Array.isArray(data.foods)) return null;
  return data.foods.find((f) => f.id === foodId) || null;
}

// Devuelve los macros de un ingrediente para una cantidad concreta de raciones.
// Los valores del catálogo son por 100 g, así que se escalan por (gramos × raciones) / 100.
// Sal, azúcares y fibra son opcionales en el catálogo (no todos los alimentos los tienen
// rellenados) — si faltan, se cuentan como 0 aquí; quien necesite saber si un dato falta de
// verdad (en vez de ser legítimamente 0) lo comprueba directamente sobre el alimento, no sobre
// este resultado ya escalado.
// 0 raciones son 0 («no me puse arroz», bajándolo del todo con el botón −), no una ración: solo lo que falta cuenta como 1.
export function macrosFor(data, ingredient, raciones = 1) {
  const food = getFood(data, ingredient && ingredient.foodId);
  if (!food || !ingredient.gramos) return null;
  const gramos = Number(ingredient.gramos) * (raciones === 0 ? 0 : Number(raciones || 1));
  const factor = gramos / 100;
  return {
    kcal: food.kcal * factor,
    prot: food.prot * factor,
    fat: food.fat * factor,
    carb: food.carb * factor,
    sal: (food.sal || 0) * factor,
    azucares: (food.azucares || 0) * factor,
    fibra: (food.fibra || 0) * factor,
    gramos,
    foodName: food.name,
  };
}

export function emptyMacros() {
  return { kcal: 0, prot: 0, fat: 0, carb: 0, sal: 0, azucares: 0, fibra: 0 };
}

export function addMacros(a, b) {
  if (!b) return a;
  return {
    kcal: a.kcal + b.kcal, prot: a.prot + b.prot, fat: a.fat + b.fat, carb: a.carb + b.carb,
    sal: (a.sal || 0) + (b.sal || 0), azucares: (a.azucares || 0) + (b.azucares || 0), fibra: (a.fibra || 0) + (b.fibra || 0),
  };
}

// Macros de un ingrediente "compuesto" (una receta hecha de varios alimentos, cada uno con sus gramos),
// como un desayuno, una merienda o un plato cerrado. Si el ingrediente no tiene composición
// (formato antiguo: un único alimento enlazado directamente), cae de forma transparente en macrosFor.
export function composedMacros(data, ingredient, raciones = 1) {
  if (ingredient && Array.isArray(ingredient.composicion) && ingredient.composicion.length) {
    let acc = { kcal: 0, prot: 0, fat: 0, carb: 0, sal: 0, azucares: 0, fibra: 0, gramos: 0 };
    let any = false;
    ingredient.composicion.forEach((item) => {
      const m = macrosFor(data, item, raciones);
      if (m) {
        acc = {
          kcal: acc.kcal + m.kcal, prot: acc.prot + m.prot, fat: acc.fat + m.fat, carb: acc.carb + m.carb,
          sal: acc.sal + m.sal, azucares: acc.azucares + m.azucares, fibra: acc.fibra + m.fibra,
          gramos: acc.gramos + m.gramos,
        };
        any = true;
      }
    });
    return any ? acc : null;
  }
  return macrosFor(data, ingredient, raciones);
}

export const fmt = (n) => (n === null || n === undefined ? "—" : Math.round(n * 10) / 10);

// ---------- Un alimento dentro de los platos ----------
// Un desayuno, una media mañana, una merienda o un plato cerrado llevan su composición: `[{ id, foodId, gramos }]`. Hasta diciembre de 2026,
// borrar un alimento del catálogo no la tocaba: la fila se quedaba apuntando a un alimento que ya no está, el plato perdía sus calorías sin
// decirlo y la lista de la compra enseñaba su identificador interno. Ahora se pregunta antes (quitarlo de los platos o cambiarlo por otro,
// ui/catalogo/borrar-alimento.jsx), y los platos que ya se quedaron así se marcan (`filasSinAlimento`).
const filasDe = (ingrediente) => (ingrediente && Array.isArray(ingrediente.composicion) ? ingrediente.composicion : []);
const esDe = (foodId) => (fila) => !!fila && fila.foodId === foodId;

// Lo demás que lleva un plato, sin contar las filas de un alimento que ya no está: con solo esas, el plato se quedaría sin calorías.
const hayOtroAlimento = (data, filas, foodId) => filas.some((f) => f && f.foodId !== foodId && !!getFood(data, f.foodId));

// Los platos que llevan ese alimento, en el orden del catálogo: [{ plato, unico }]. `unico`, si no llevan ningún otro.
export function platosConAlimento(data, foodId) {
  return ((data && data.ingredients) || [])
    .filter((ing) => filasDe(ing).some(esDe(foodId)))
    .map((plato) => ({ plato, unico: !hayOtroAlimento(data, filasDe(plato), foodId) }));
}

// Los gramos de `nuevo` con las mismas kcal que `gramos` de `viejo`, al gramo (es una receta que se guarda, no una propuesta de lo que se
// comió: no se redondea «de cocina»). Sin kcal en alguno de los dos (agua, o uno que ya no está) no hay con qué comparar: los mismos gramos.
export function gramosConLasMismasKcal(viejo, nuevo, gramos) {
  const [kcalViejo, kcalNuevo] = [viejo, nuevo].map((f) => Number(f && f.kcal) || 0);
  if (!(kcalViejo > 0) || !(kcalNuevo > 0) || !(Number(gramos) > 0)) return gramos;
  return Math.max(1, Math.round((Number(gramos) * kcalViejo) / kcalNuevo));
}

// Un plato con ese alimento cambiado por otro (`por`, su id) o quitado (`por` null). Cada fila conserva su `id`. Quitar el único alimento
// lo dejaría sin nada: se queda como está (la pantalla no lo ofrece, pero otro aparato puede haber cambiado el plato entretanto).
// `viejo`: el alimento que se quita, por si ya no está en el catálogo (lo borró otro aparato): sin sus kcal no se pueden igualar.
export function platoSinAlimento(data, plato, foodId, por, viejo = getFood(data, foodId)) {
  const filas = filasDe(plato);
  if (!filas.some(esDe(foodId))) return plato;
  if (por) {
    const nuevo = getFood(data, por);
    return { ...plato, composicion: filas.map((f) => (esDe(foodId)(f) ? { ...f, foodId: por, gramos: gramosConLasMismasKcal(viejo, nuevo, f.gramos) } : f)) };
  }
  return hayOtroAlimento(data, filas, foodId) ? { ...plato, composicion: filas.filter((f) => !esDe(foodId)(f)) } : plato;
}

// Cuántas filas de un plato apuntan a un alimento que ya no está en el catálogo.
export const filasSinAlimento = (data, ingrediente) => filasDe(ingrediente).filter((f) => f && f.foodId && !getFood(data, f.foodId)).length;
