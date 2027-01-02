// ---------- Los platos de la pestaña Platos: el reparto en %, las veces y la ficha de uno ----------
// Módulo de lógica pura (sin JSX, sin React). Lo que hacen las pantallas con esto: documentacion/menu.md, «La pestaña Platos».
//
// **El reparto siempre suma 100.** Hidratos, verduras, grasas, desayunos, medias mañanas, meriendas y platos cerrados se sortean por su
// `probabilidad`, que hasta enero de 2027 escribía la persona y cuadraba a mano. El menú nunca la ha leído como un % de verdad, sino como un peso:
// divide cada una entre la suma de todas (`weightedPick`, `pickWithRules` y `allocateCounts`, logica/seleccion.js). Así que dos hidratos al 40 %
// salen la mitad de las veces cada uno, y la pantalla decía 40. Ahora se enseña la parte que le toca a cada uno de verdad (`partesDe`), y al cambiar
// una se ajustan las demás (`repartir`). **Lo guardado no cambia de forma ni se toca por mirar**: sigue siendo `probabilidad`, y solo se escribe
// cuando la persona cambia algo.
import { platosDelGrupo, grupoDeCerrados, usaPatron, tienePatron, numerosValidos, TOPE_SEMANA } from "grupos";

const lista = (x) => (Array.isArray(x) ? x : []);
const numero = (x) => Math.max(0, Number(x) || 0);

// Las carpetas que se reparten en %. Las demás van por veces: las proteínas, sueltas y en grupos, y los especiales.
export const CON_REPARTO = ["carbo", "verdura", "grasa", "desayuno", "media_manana", "merienda", "cerrado"];
export const tieneReparto = (categoria) => CON_REPARTO.includes(categoria);
// Las que son platos completos: se componen de varios alimentos, en vez de enlazar uno solo.
const COMPUESTAS = ["desayuno", "media_manana", "merienda", "cerrado"];
export const seCompone = (categoria) => COMPUESTAS.includes(categoria);

// Comidas y cenas de las dos semanas: los huecos que se reparten las proteínas y los platos cerrados.
export const HUECOS = 28;
const DIAS = 14;

// Los platos de una carpeta que entran en su reparto, los mismos que mira el generador: los sueltos o, en los cerrados, los de su grupo. Uno con
// `active: false` (ninguna pantalla lo pone hoy, pero lo guardado hace mucho podría) no entra: el menú tampoco lo saca.
export function platosDelReparto(data, categoria) {
  if (categoria === "cerrado") {
    const grupo = grupoDeCerrados(data.blocks);
    return grupo ? platosDelGrupo(data.ingredients, grupo.id) : [];
  }
  return lista(data.ingredients).filter((i) => i.category === categoria && i.ruleType !== "bloque_miembro" && i.active !== false);
}

// Reparte `total` en enteros según los pesos, con el método del resto mayor: la suma sale siempre justa. Con todos los pesos a 0, a partes
// iguales, que es lo que hace el sorteo entonces.
export function enEnteros(pesos, total) {
  if (!pesos.length) return [];
  const suma = pesos.reduce((s, p) => s + p, 0);
  const validos = suma > 0 ? pesos : pesos.map(() => 1);
  const entre = suma > 0 ? suma : pesos.length;
  const justos = validos.map((p) => (p * total) / entre);
  const partes = justos.map(Math.floor);
  const faltan = total - partes.reduce((s, p) => s + p, 0);
  justos
    .map((j, i) => ({ i, resto: Math.round((j - partes[i]) * 1e6) })) // redondeado: dos restos iguales no se distinguen por la cola de los decimales binarios
    .sort((a, b) => b.resto - a.resto || a.i - b.i)
    .slice(0, faltan)
    .forEach(({ i }) => { partes[i] += 1; });
  return partes;
}

// El % de cada plato, de verdad: enteros que suman 100.
export const partesDe = (platos) => enEnteros(platos.map((p) => numero(p.probabilidad)), 100);

// Poner el plato `i` en `nuevo` %: lo que sobra o falta se reparte entre los demás sin cambiar la proporción entre ellos. Con uno solo no hay nada
// que repartir: sale siempre.
export function repartir(partes, i, nuevo) {
  if (partes.length < 2) return partes.map(() => 100);
  const suyo = Math.min(100, Math.max(0, Math.round(nuevo)));
  const demas = enEnteros(partes.filter((_, j) => j !== i), 100 - suyo);
  return partes.map((_, j) => (j === i ? suyo : demas[j > i ? j - 1 : j]));
}

// ---------- Los puntos del plato ----------
// El punto `k` separa el plato `k - 1` del `k`, en el sentido del reloj (el 0, el último del primero). Arrastrarlo quita a uno lo que le da al otro.

// El punto que se mueve de verdad al arrastrar el `k` hacia un lado (`sentido` 1, el del reloj). Un plato al 0 % tiene sus dos puntos uno encima
// del otro y solo se puede coger el de arriba: se mueve el que le da sitio a él. Si no, desde el dibujo no se podría sacar del 0.
export function puntoQueSeMueve(partes, k, sentido) {
  const n = partes.length;
  let punto = k;
  for (let vueltas = 1; vueltas < n; vueltas++) {
    const vecino = sentido > 0 ? punto : (punto - 1 + n) % n;
    if (partes[vecino] > 0) break;
    punto = (punto + sentido + n) % n;
  }
  return punto;
}

// Mueve el punto `k` tantos % en el sentido del reloj (o al revés, en negativo), hasta donde dejen sus dos vecinos. `movido`: cuánto se ha podido.
export function moverPunto(partes, k, cuanto) {
  const antes = (k - 1 + partes.length) % partes.length;
  const movido = Math.min(partes[k], Math.max(-partes[antes], Math.round(cuanto))) + 0; // `+ 0`: nunca -0
  const nuevas = [...partes];
  nuevas[antes] += movido;
  nuevas[k] -= movido;
  return { partes: nuevas, movido };
}

// Lo que hay que guardar para que el reparto sea `partes`: solo los platos que no lo tienen ya así.
export const cambiosDelReparto = (platos, partes) =>
  platos.map((p, i) => ({ id: p.id, campos: { probabilidad: partes[i] } })).filter(({ campos }, i) => platos[i].probabilidad !== campos.probabilidad);

// ---------- Por veces ----------

// Las veces de un grupo de proteína en las dos semanas: las suyas o, si va «Distinto cada semana», la suma de las de sus platos.
export function vecesDelGrupo(bloque, ingredientes) {
  if (!usaPatron(bloque, ingredientes)) return numero(bloque.cicloFrecuencia);
  return platosDelGrupo(ingredientes, bloque.id).reduce((s, p) => s + p.vecesSemanas[0] + p.vecesSemanas[1], 0);
}
export const esPorSemana = (plato) => plato.freqPeriodo === "semana";
// Las de un plato suelto, también en las dos semanas: «1 por semana» son 2.
export const vecesDelPlato = (plato) => numero(plato.freqCantidad) * (esPorSemana(plato) ? 2 : 1);
// Y lo que se guarda para que salga `veces`, sin cambiarlo de «por semana» a «cada 2 semanas» ni al revés.
export const cantidadPara = (plato, veces) => (esPorSemana(plato) ? Math.max(1, Math.round(veces / 2)) : veces);

// Las proteínas de la pantalla, sueltas y en grupos, y cómo se llenan con ellas las comidas y cenas.
// - `base`: la que rellena lo que queda. Si hay más de una puesta, la primera, que es la que lee el generador.
// - `quedan`: las comidas que son para la base o, sin ella, las que se quedan sin proteína.
// - `sobran`: las que no caben. El generador coloca primero los cerrados y después las demás por orden; las últimas salen menos.
export function repartoDeProteinas(data) {
  const ingredientes = lista(data.ingredients);
  const sueltas = ingredientes.filter((i) => i.category === "proteina" && i.ruleType !== "bloque_miembro");
  const base = sueltas.find((i) => i.ruleType === "base") || null;
  const porVeces = [
    ...lista(data.blocks).filter((b) => b.category === "proteina").map((bloque) => {
      const platos = ingredientes.filter((i) => i.blockId === bloque.id);
      return { id: bloque.id, bloque, platos, veces: vecesDelGrupo(bloque, ingredientes), cuentan: platosDelGrupo(ingredientes, bloque.id).length > 0 };
    }),
    ...sueltas.filter((i) => i.ruleType !== "base").map((plato) => ({ id: plato.id, plato, veces: vecesDelPlato(plato), cuentan: plato.active !== false })),
  ].sort((a, b) => b.veces - a.veces);
  const puestas = porVeces.reduce((s, f) => s + (f.cuentan ? f.veces : 0), 0);
  const caben = HUECOS - vecesDeCerrados(data);
  return {
    filas: [...sueltas.filter((i) => i.ruleType === "base").map((plato) => ({ id: plato.id, plato, base: true })), ...porVeces],
    base, quedan: Math.max(0, caben - puestas), sobran: Math.max(0, puestas - caben),
  };
}

// Las comidas que se llevan los platos cerrados. Un grupo vacío no aparta ninguna (menu-generador.js, paso 1).
export function vecesDeCerrados(data) {
  const grupo = grupoDeCerrados(data.blocks);
  return grupo && platosDelGrupo(data.ingredients, grupo.id).length ? Math.min(HUECOS, numero(grupo.cicloFrecuencia)) : 0;
}

// En cuántas comidas de las dos semanas sale, más o menos, un plato con ese %. `null` donde no se puede decir: la grasa solo sale en las comidas a
// las que les falta, y un cerrado depende de las veces del grupo.
export function comidasAproximadas(data, categoria, parte) {
  if (categoria === "grasa" || categoria === "cerrado" || !tieneReparto(categoria)) return null;
  const comidas = seCompone(categoria) ? DIAS : HUECOS - vecesDeCerrados(data);
  return Math.round((parte * comidas) / 100);
}

// ---------- Un grupo por dentro ----------

// De cada cuántas veces que toca el grupo se cuentan los pesos de sus platos («de cada 3 veces, 2 carne picada y 1 hamburguesa»). `null` si no se
// puede decir así: con 1 vez cada 2 semanas no hay reparto (sale uno, sin repetir el de la vez anterior), y con pesos a 0 o con decimales, tampoco.
export function deCadaCuantas(bloque, ingredientes) {
  if (bloque.cicloFrecuencia === 1) return null;
  const pesos = platosDelGrupo(ingredientes, bloque.id).map((p) => numero(p.peso));
  const total = pesos.reduce((s, p) => s + p, 0);
  return pesos.length > 1 && total > 0 && pesos.every(Number.isInteger) ? total : null;
}

// Cambiar las veces de un plato en una de las dos semanas (`cual`, 0 o 1). Se guardan siempre las dos: a uno que no las tenía se le pone un 0 en la
// otra, a la vista, en cuanto se toca una. Sin tocarlo, nunca se inventan (logica/grupos.js).
export function conVecesDeSemana(vecesSemanas, cual, veces) {
  const nuevas = numerosValidos(vecesSemanas) ? [...vecesSemanas] : [0, 0];
  nuevas[cual] = veces;
  return nuevas;
}

// Hasta dónde puede subir un plato cada semana sin que el grupo pase de las 14 comidas y cenas: lo que dejan los demás, y nunca menos de lo que tiene.
export function topesDeSemana(bloque, ingredientes, plato) {
  const otros = platosDelGrupo(ingredientes, bloque.id).filter((p) => p.id !== plato.id && numerosValidos(p.vecesSemanas));
  const suyas = numerosValidos(plato.vecesSemanas) ? plato.vecesSemanas : [0, 0];
  return [0, 1].map((s) => Math.max(suyas[s], TOPE_SEMANA - otros.reduce((t, p) => t + p.vecesSemanas[s], 0), 0));
}

// ---------- La ficha de un plato ----------
// Crear o editar un plato en la hoja que sube. `abierta`: `{ mode, category, blockId, ingredient }`, lo que hay en `editing` (ui/estado/catalogo.js).

// El grupo del plato, si es de uno de proteína. Uno cerrado no cuenta: su grupo lo elige la operación al guardarse (crearPlatoCerrado). Con la `ficha` ya
// abierta, si otro aparato borra el grupo vale el de cuando se abrió: así lo cambiado se manda igual, se descarta y sale el aviso de D-R4-2, en vez de
// perderse sin decir nada.
export function grupoDeLaFicha(abierta, data, ficha) {
  if (abierta.category === "cerrado") return null;
  const id = abierta.blockId || (abierta.ingredient && abierta.ingredient.blockId);
  return (id && lista(data.blocks).find((b) => b.id === id)) || (ficha && ficha.grupo) || null;
}

// Cada fila de la composición se cambia y se quita por su id, así que la que llega sin él (las de «¿Qué cocino?» → «Guardar como plato cerrado», y las
// que se guardaron así antes) recibe uno al abrir. Los inventados aquí se apuntan: ver `composicionAGuardar`.
function filasConId(composicion, nuevoId) {
  const inventados = [];
  const filas = lista(composicion).map((fila) => {
    if (fila.id) return { ...fila };
    const id = nuevoId();
    inventados.push(id);
    return { ...fila, id };
  });
  return { filas, inventados };
}

const oNulo = (x) => (x === undefined || x === null || x === "" || !Number.isFinite(Number(x)) ? null : Number(x));
const reglaDeSerie = (abierta) => (tieneReparto(abierta.category) ? "probabilidad" : "frecuencia");

// Lo que enseña la ficha al abrirse. El % es el de verdad; en uno nuevo, a partes iguales con los que ya hay.
export function abrirFicha(abierta, data, nuevoId) {
  const plato = abierta.ingredient || {};
  const enReparto = tieneReparto(abierta.category) ? platosDelReparto(data, abierta.category) : [];
  const sitio = enReparto.findIndex((p) => p.id === plato.id);
  const { filas, inventados } = filasConId(plato.composicion, nuevoId);
  const esNuevo = !abierta.ingredient;
  const parte = sitio >= 0 ? partesDe(enReparto)[sitio] : Math.round(100 / (enReparto.length + 1));
  return {
    nombre: plato.name || "",
    foodId: plato.foodId || "",
    gramos: oNulo(plato.gramos),
    nota: plato.cantidad || "",
    composicion: filas,
    inventados,
    regla: plato.ruleType || reglaDeSerie(abierta),
    cantidad: oNulo(plato.freqCantidad) ?? 1,
    periodo: plato.freqPeriodo || "semana",
    parte,
    parteAlAbrir: parte, // para saber si se ha tocado, aunque otro aparato cambie el reparto con la ficha abierta
    peso: esNuevo ? 1 : oNulo(plato.peso),
    veces: esNuevo ? [1, 1] : plato.vecesSemanas,
    grupo: grupoDeLaFicha(abierta, data),
  };
}

// Las filas con su alimento y sus gramos. Al editar, si solo se distinguen de las que se abrieron en los ids inventados al abrir, se guardan las de
// antes tal cual: así, guardar sin cambiar nada no manda nada, y un cambio de esa composición hecho en otro aparato no se pisa.
function composicionAGuardar(ficha, previa) {
  const filas = ficha.composicion.filter((f) => f.foodId && f.gramos).map((f) => ({ id: f.id, foodId: f.foodId, gramos: Number(f.gramos) }));
  const igual = (fila, antes) =>
    (ficha.inventados.includes(fila.id) ? !antes.id : fila.id === antes.id) && fila.foodId === antes.foodId && fila.gramos === Number(antes.gramos);
  return Array.isArray(previa) && previa.length === filas.length && filas.every((f, i) => igual(f, previa[i] || {})) ? previa : filas;
}

// Lo que maneja la ficha. Un campo que no está aquí es de una versión más nueva de la app: se copia tal cual, porque se manda solo lo cambiado
// (ui/estado/catalogo.js) y uno que faltara se borraría.
const DE_LA_FICHA = [
  "id", "name", "category", "ruleType", "active", "cantidad", "composicion", "foodId", "gramos", "peso", "blockId",
  "freqCantidad", "freqPeriodo", "probabilidad", "vecesSemanas",
];
const loQueNoConoce = (plato) => Object.fromEntries(Object.entries(plato).filter(([campo]) => !DE_LA_FICHA.includes(campo)));
const conservar = (plato, campos) => Object.fromEntries(campos.filter((campo) => plato[campo] !== undefined).map((campo) => [campo, plato[campo]]));

// Un plato de un grupo de proteína lleva siempre su peso y sus dos números, se vean o no: si otro aparato cambia cómo sale el grupo a la vez, el
// plato sale igualmente. Uno de antes que no los tiene se queda sin ellos mientras no se toquen.
function numerosDelMiembro(ficha) {
  return {
    ...(ficha.peso !== null ? { peso: ficha.peso } : {}),
    ...(numerosValidos(ficha.veces) ? { vecesSemanas: ficha.veces } : {}),
  };
}

// El plato que se guarda con lo que dice la ficha.
export function platoDeLaFicha(ficha, abierta, data, nuevoId) {
  const plato = abierta.ingredient || {};
  const { category } = abierta;
  const cerrado = category === "cerrado";
  const grupo = grupoDeLaFicha(abierta, data, ficha);
  const deUnGrupo = cerrado || !!abierta.blockId || !!plato.blockId;
  const suelto = !deUnGrupo;
  // El % solo se escribe si se ha cambiado: sin tocarlo se queda el guardado, aunque sea de los que no sumaban 100.
  const parteIgual = abierta.mode === "edit" && plato.probabilidad !== undefined && ficha.parte === ficha.parteAlAbrir;
  const blockId = abierta.blockId || plato.blockId;
  return {
    ...loQueNoConoce(plato),
    id: plato.id || nuevoId(),
    name: ficha.nombre.trim(),
    category,
    ruleType: deUnGrupo ? "bloque_miembro" : ficha.regla,
    active: true,
    cantidad: ficha.nota.trim() || undefined,
    ...(seCompone(category)
      ? { composicion: composicionAGuardar(ficha, abierta.mode === "edit" ? plato.composicion : null) }
      : { foodId: ficha.foodId || undefined, gramos: ficha.gramos || undefined }),
    ...conservar(plato, ["peso", "vecesSemanas"]),
    ...(blockId ? { blockId } : {}),
    ...(grupo ? numerosDelMiembro(ficha) : {}),
    ...(suelto && ficha.regla === "frecuencia" ? { freqCantidad: ficha.cantidad, freqPeriodo: ficha.periodo } : {}),
    ...(cerrado || (suelto && ficha.regla === "probabilidad") ? { probabilidad: parteIgual ? plato.probabilidad : ficha.parte } : {}),
  };
}

// Lo que hay que cambiar en los demás platos de su carpeta para que el reparto siga sumando 100 con este al % de la ficha. Nada si no se ha tocado.
export function ajusteDeLosDemas(ficha, abierta, data) {
  if (!tieneReparto(abierta.category)) return [];
  const platos = platosDelReparto(data, abierta.category);
  const sitio = abierta.mode === "edit" && abierta.ingredient ? platos.findIndex((p) => p.id === abierta.ingredient.id) : -1;
  const partes = partesDe(platos);
  if (sitio < 0) return cambiosDelReparto(platos, enEnteros(partes, 100 - ficha.parte));
  if (ficha.parte === ficha.parteAlAbrir) return [];
  const nuevas = repartir(partes, sitio, ficha.parte);
  return cambiosDelReparto(platos, nuevas).filter(({ id }) => id !== platos[sitio].id);
}

// Cómo se cuenta en la ficha lo que sale el plato: «reparto» (%), «semanal» o «peso» (dentro de un grupo) o «veces».
export function comoSeCuenta(abierta, data, ficha) {
  if (tieneReparto(abierta.category)) return "reparto";
  const grupo = grupoDeLaFicha(abierta, data, ficha);
  if (!grupo) return "veces";
  return tienePatron(grupo) ? "semanal" : "peso";
}
