// Casos de la pestaña Platos (documentacion/menu.md, «La pestaña Platos»): el reparto en % que siempre suma 100, las veces, la ficha de un plato y lo que se
// guarda solo. Los importa validacion/tests.js. No forma parte de la app. Los valores esperados, a mano.
import React from "react";
import { cargarApp } from "cargador-ui";
import { opGuardarEnCatalogo, opGrupo } from "datos-operaciones";
import {
  abrirFicha, ajusteDeLosDemas, cambiosDelReparto, cantidadPara, comidasAproximadas, comoSeCuenta, conVecesDeSemana, deCadaCuantas, moverPunto, partesDe,
  platoDeLaFicha, platosDelReparto, puntoQueSeMueve, repartir, repartoDeProteinas, topesDeSemana, vecesDelGrupo, vecesDelPlato,
} from "platos";
import { caso, pintar } from "./navegacion-pruebas.js";

const h = React.createElement;
const junto = (numeros) => numeros.join(" ");
const con = (...probabilidades) => probabilidades.map((probabilidad, i) => ({ id: "p" + i, probabilidad }));
const MOCK = [40, 25, 25, 10]; // el plato de hidratos del boceto 34

const casosDelReparto = [
  // 50, 30, 20 y 20 suman 120: les tocan 41,67, 25, 16,67 y 16,67. En enteros, 41 + 25 + 16 + 16 = 98; los dos que faltan, a los restos más grandes, en orden.
  caso("Lo que enseña cada plato es su parte de verdad, en enteros que suman 100, sume lo que sume lo guardado", () => ({
    justo: junto(partesDe(con(...MOCK))), dosAl40: junto(partesDe(con(40, 40))), tercios: junto(partesDe(con(1, 1, 1))), pasan: junto(partesDe(con(50, 30, 20, 20))),
    solo: junto(partesDe(con(25))), sinNumero: junto(partesDe(con(50, undefined))), negativo: junto(partesDe(con(50, -20))), ninguno: partesDe([]).length,
  }), { justo: "40 25 25 10", dosAl40: "50 50", tercios: "34 33 33", pasan: "42 25 17 16", solo: "100", sinNumero: "100 0", negativo: "100 0", ninguno: 0 }),
  // Con todos a 0 el sorteo los saca por igual (weightedPick, logica/seleccion.js), y es lo que se enseña.
  caso("Con todos a 0, a partes iguales, que es lo que hace el sorteo", () => junto(partesDe(con(0, 0, 0))), "34 33 33"),
  // De 40 a 50: quedan 50 para 25, 25 y 10 (60): 20,83, 20,83 y 8,33 → 20 + 20 + 8 = 48, y los dos que faltan, a los dos primeros.
  // De 40 a 0: 100 para los tres: 41,67, 41,67 y 16,67 → 41 + 41 + 16 = 98, y los dos que faltan, por orden.
  caso("Al subir uno bajan los demás, en proporción, y siempre suma 100", () => ({
    a50: junto(repartir(MOCK, 0, 50)), a0: junto(repartir(MOCK, 0, 0)), a100: junto(repartir(MOCK, 0, 100)), elDeEnMedio: junto(repartir(MOCK, 2, 25)),
    pasado: junto(repartir(MOCK, 0, 140)), deTodoOtraVez: junto(repartir([100, 0, 0], 0, 90)), unoSolo: junto(repartir([100], 0, 30)),
  }), { a50: "50 21 21 8", a0: "0 42 42 16", a100: "100 0 0 0", elDeEnMedio: "40 25 25 10", pasado: "100 0 0 0", deTodoOtraVez: "90 5 5", unoSolo: "100" }),
  caso("Con cualquier reparto y cualquier número, suma 100 y el tocado queda donde se ha puesto", () => {
    const malos = [];
    for (let semilla = 1; semilla <= 60; semilla++) {
      const pesos = Array.from({ length: 2 + (semilla % 7) }, (_, i) => (semilla * 37 + i * i * 53) % 101);
      const partes = partesDe(con(...pesos));
      for (let n = 0; n <= 100; n += 5) {
        const nuevas = repartir(partes, semilla % partes.length, n);
        if (nuevas.reduce((s, p) => s + p, 0) !== 100 || nuevas[semilla % partes.length] !== n || nuevas.some((p) => p < 0 || !Number.isInteger(p))) malos.push(`${pesos}→${n}`);
      }
    }
    return malos.join(" | ");
  }, ""),
  caso("Un punto quita a un vecino lo que le da al otro, y no pasa de lo que tienen", () => {
    const mover = (k, cuanto) => { const r = moverPunto(MOCK, k, cuanto); return `${junto(r.partes)} (${r.movido})`; };
    return { adelante: mover(1, 10), atras: mover(1, -15), tope: mover(1, 40), arriba: mover(0, -10), arribaTope: mover(0, -30), nada: mover(2, 0.3) };
  }, { adelante: "50 15 25 10 (10)", atras: "25 40 25 10 (-15)", tope: "65 0 25 10 (25)", arriba: "50 25 25 0 (-10)", arribaTope: "50 25 25 0 (-10)", nada: "40 25 25 10 (0)" }),
  // Los puntos 1 y 2 están en el mismo sitio, porque el plato del medio está a 0: hacia delante lo abre el 2 y hacia atrás, el 1.
  caso("De dos puntos en el mismo sitio se mueve el que le da sitio al plato que está a 0", () => ({
    delante: [1, 2].map((k) => puntoQueSeMueve([50, 0, 50], k, 1)).join(), detras: [1, 2].map((k) => puntoQueSeMueve([50, 0, 50], k, -1)).join(),
    normal: [0, 1, 2].map((k) => puntoQueSeMueve([50, 20, 30], k, 1)).join(), todoParaUno: puntoQueSeMueve([0, 100, 0], 0, 1),
  }), { delante: "2,2", detras: "1,1", normal: "0,1,2", todoParaUno: 1 }),
  caso("Se guarda solo lo que no está ya así", () => ({
    alguno: JSON.stringify(cambiosDelReparto(con(40, 25, 25, 10), [50, 15, 25, 10])), ninguno: cambiosDelReparto(con(40, 60), [40, 60]).length,
  }), { alguno: '[{"id":"p0","campos":{"probabilidad":50}},{"id":"p1","campos":{"probabilidad":15}}]', ninguno: 0 }),
];

// ---------- Una cuenta ----------
const proteina = (id, freqCantidad, freqPeriodo, mas) => ({ id, name: id, category: "proteina", ruleType: "frecuencia", freqCantidad, freqPeriodo, active: true, ...mas });
const delGrupo = (id, peso, vecesSemanas) => ({ id, name: id, category: "proteina", ruleType: "bloque_miembro", blockId: "g", peso, ...(vecesSemanas ? { vecesSemanas } : {}), active: true });
const hidrato = (id, probabilidad) => ({ id, name: id, category: "carbo", ruleType: "probabilidad", foodId: "f", gramos: 90, probabilidad, active: true });
const cerrado = (id, probabilidad) => ({ id, name: id, category: "cerrado", ruleType: "bloque_miembro", blockId: "c", probabilidad, active: true, composicion: [{ id: "x", foodId: "f", gramos: 100 }] });
const BASE = proteina("pollo", undefined, undefined, { ruleType: "base" });
const CUENTA = {
  foods: [{ id: "f", name: "Alimento", categoria: "otros", kcal: 100, prot: 10, fat: 1, carb: 10 }],
  ingredients: [
    BASE, proteina("huevos", 3, "ciclo"), proteina("salmon", 1, "semana"), delGrupo("picada", 2, [2, 1]), delGrupo("burger", 1, [0, 1]),
    hidrato("arroz", 40), hidrato("pasta", 25), hidrato("patata", 25), hidrato("gnocchi", 10), cerrado("lentejas", 50), cerrado("lasana", 50),
  ],
  blocks: [{ id: "c", category: "cerrado", cicloFrecuencia: 1 }, { id: "g", name: "Picado", category: "proteina", cicloFrecuencia: 4 }],
  rules: [],
};
const cambiando = (cambios) => ({ ...CUENTA, ...cambios });
const SEMANAL = cambiando({ blocks: [CUENTA.blocks[0], { ...CUENTA.blocks[1], cicloFrecuencia: 9, weeklyPattern: [{ counts: [2, 0] }, { counts: [1, 1] }] }] });
const resumen = (data) => { const r = repartoDeProteinas(data); return `${r.filas.map((f) => (f.base ? `${f.id} base` : `${f.id} ${f.veces}`)).join(", ")} | quedan ${r.quedan}, sobran ${r.sobran}`; };

const casosDeLasVeces = [
  caso("Las veces, siempre en dos semanas; y al cambiarlas, «por semana» sigue siendo por semana", () => ({
    porSemana: vecesDelPlato(proteina("a", 2, "semana")), cada2: vecesDelPlato(proteina("a", 3, "ciclo")), sinNada: vecesDelPlato({}),
    guardaSemana: cantidadPara(proteina("a", 1, "semana"), 4), guardaCiclo: cantidadPara(proteina("a", 1, "ciclo"), 5),
  }), { porSemana: 4, cada2: 3, sinNada: 0, guardaSemana: 2, guardaCiclo: 5 }),
  // 2 + 1 + 0 + 1 = 4. Con un plato sin sus números el grupo no usa su patrón y sale sus veces (logica/grupos.js).
  caso("Las de un grupo: las suyas o, con «Distinto cada semana», la suma de las de sus platos", () => ({
    veces: vecesDelGrupo(CUENTA.blocks[1], CUENTA.ingredients), semanal: vecesDelGrupo(SEMANAL.blocks[1], CUENTA.ingredients),
    faltan: vecesDelGrupo(SEMANAL.blocks[1], [delGrupo("a", 1), delGrupo("b", 1, [1, 1])]),
  }), { veces: 4, semanal: 4, faltan: 9 }),
  // 28 comidas y cenas − 1 cerrado − (4 + 3 + 2) = 18 para la base. Con huevos 25 veces: 4 + 25 + 2 = 31, y caben 27: sobran 4.
  caso("El plato de las proteínas: la base rellena lo que queda, y se dice si no caben", () => ({
    normal: resumen(CUENTA),
    sinBase: resumen(cambiando({ ingredients: CUENTA.ingredients.slice(1) })),
    noCaben: resumen(cambiando({ ingredients: [BASE, proteina("huevos", 25, "ciclo"), ...CUENTA.ingredients.slice(2)] })),
    grupoVacio: resumen(cambiando({ ingredients: [BASE] })),
  }), {
    normal: "pollo base, g 4, huevos 3, salmon 2 | quedan 18, sobran 0", sinBase: "g 4, huevos 3, salmon 2 | quedan 18, sobran 0",
    noCaben: "pollo base, huevos 25, g 4, salmon 2 | quedan 0, sobran 4", grupoVacio: "pollo base, g 4 | quedan 28, sobran 0",
  }),
  // Los hidratos salen en las 27 que no son un plato cerrado: el 40 %, 10,8. Los desayunos, en 14: el 50 %, 7.
  caso("En cuántas comidas sale más o menos un %", () => ({
    hidrato: comidasAproximadas(CUENTA, "carbo", 40), desayuno: comidasAproximadas(CUENTA, "desayuno", 50), sinCerrados: comidasAproximadas(cambiando({ blocks: [] }), "verdura", 25),
    grasa: comidasAproximadas(CUENTA, "grasa", 100), cerrado: comidasAproximadas(CUENTA, "cerrado", 50),
  }), { hidrato: 11, desayuno: 7, sinCerrados: 7, grasa: null, cerrado: null }),
  caso("«De cada 3 veces que toca», solo cuando los pesos se pueden leer así", () => {
    const de = (bloque, platos) => deCadaCuantas({ id: "g", cicloFrecuencia: 4, ...bloque }, platos);
    const dos = [delGrupo("a", 2), delGrupo("b", 1)];
    return { dos: de({}, dos), unaVez: de({ cicloFrecuencia: 1 }, dos), unPlato: de({}, dos.slice(1)), decimales: de({}, [delGrupo("a", 0.5), delGrupo("b", 1)]), ceros: de({}, [delGrupo("a", 0), delGrupo("b", 0)]) };
  }, { dos: 3, unaVez: null, unPlato: null, decimales: null, ceros: null }),
  // El grupo no pasa de 14 por semana: a la picada le dejan 14 − 0 y 14 − 1; una que ya se pasaba se queda con lo suyo.
  caso("«Distinto cada semana»: se cambia una sin tocar la otra, y hasta donde dejan los demás platos", () => ({
    una: junto(conVecesDeSemana([2, 1], 1, 3)), sinNumeros: junto(conVecesDeSemana(undefined, 0, 2)), nueva: conVecesDeSemana(CUENTA.ingredients[3].vecesSemanas, 0, 2) !== CUENTA.ingredients[3].vecesSemanas,
    topes: junto(topesDeSemana(SEMANAL.blocks[1], CUENTA.ingredients, CUENTA.ingredients[3])), pasada: junto(topesDeSemana({ id: "g" }, [delGrupo("a", 1, [20, 1]), delGrupo("b", 1, [5, 5])], delGrupo("a", 1, [20, 1]))),
  }), { una: "2 3", sinNumeros: "2 0", nueva: true, topes: "14 13", pasada: "20 9" }),
  caso("El modo de un grupo se manda solo: ni su nombre, ni sus veces, ni los números de sus platos", () =>
    JSON.stringify(opGrupo(CUENTA, "g", { semanal: false }, { semanal: true })), '{"nombre":"editarGrupo","args":{"id":"g","cambios":{},"modo":"semanal"}}'),
];

// ---------- La ficha ----------
let cuenta = 0;
const nuevoId = () => "n" + (cuenta += 1);
const abrir = (abierta, data = CUENTA) => abrirFicha(abierta, data, nuevoId);
// Abrir la ficha de un plato, cambiar algo y guardarla: lo que se manda al motor, o null.
function guardar(plato, cambios = {}, data = CUENTA) {
  const abierta = { mode: "edit", category: plato.category, ingredient: plato, blockId: plato.blockId };
  const o = opGuardarEnCatalogo({ ...data, ingredients: [...data.ingredients.filter((i) => i.id !== plato.id), plato] }, "ingredients", platoDeLaFicha({ ...abrir(abierta, data), ...cambios }, abierta, data, nuevoId), plato);
  return o && JSON.stringify(o.args);
}
const buscar = (id) => CUENTA.ingredients.find((i) => i.id === id);

const casosDeLaFicha = [
  caso("Abrir la ficha y dar a «Listo» sin cambiar nada no manda nada", () => ({
    deTodos: CUENTA.ingredients.filter((p) => guardar(p) !== null).map((p) => p.id).join(),
    sumaMal: guardar(hidrato("solo", 30), {}, cambiando({ ingredients: [hidrato("solo", 30), hidrato("otro", 30)] })), // se enseña 50 y se queda el 30
    sinIdsEnSusFilas: guardar({ ...cerrado("lentejas", 50), composicion: [{ foodId: "f", gramos: 100 }] }),
    sinPesoNiNumeros: guardar({ ...delGrupo("viejo"), peso: undefined }), deOtraVersion: guardar({ ...buscar("arroz"), campoNuevo: { a: 1 } }),
  }), { deTodos: "", sumaMal: null, sinIdsEnSusFilas: null, sinPesoNiNumeros: null, deOtraVersion: null }),
  caso("Y cambiando algo, solo eso", () => ({
    gramos: guardar(buscar("arroz"), { gramos: 95 }), parte: guardar(buscar("arroz"), { parte: 55 }), nota: guardar(buscar("arroz"), { nota: " un vaso " }),
    aBase: guardar(buscar("huevos"), { regla: "base" }), periodo: guardar(buscar("salmon"), { periodo: "ciclo", cantidad: 3 }),
    peso: guardar(buscar("picada"), { peso: 5 }), semanas: guardar(buscar("picada"), { veces: [3, 1] }), sinAlimento: guardar(buscar("arroz"), { foodId: "" }),
  }), {
    gramos: '{"id":"arroz","cambios":{"gramos":95}}', parte: '{"id":"arroz","cambios":{"probabilidad":55}}', nota: '{"id":"arroz","cambios":{"cantidad":"un vaso"}}',
    aBase: '{"id":"huevos","cambios":{"ruleType":"base"},"quitar":["freqCantidad","freqPeriodo"]}', periodo: '{"id":"salmon","cambios":{"freqCantidad":3,"freqPeriodo":"ciclo"}}',
    peso: '{"id":"picada","cambios":{"peso":5}}', semanas: '{"id":"picada","cambios":{"vecesSemanas":[3,1]}}', sinAlimento: '{"id":"arroz","cambios":{},"quitar":["foodId"]}',
  }),
  // De 40 a 55: quedan 45 para 25, 25 y 10: 18,75, 18,75 y 7,5 → 18 + 18 + 7 = 43, y los dos que faltan, a los dos primeros.
  caso("Al cambiar su %, los demás se ajustan; sin tocarlo no, aunque otro aparato los haya movido con la ficha abierta", () => {
    const abierta = { mode: "edit", category: "carbo", ingredient: buscar("arroz") };
    const ficha = abrir(abierta);
    const demas = (f, data = CUENTA) => ajusteDeLosDemas(f, abierta, data).map(({ id, campos }) => `${id} ${campos.probabilidad}`).join(", ");
    return { tocado: demas({ ...ficha, parte: 55 }), igual: demas(ficha), movidos: demas(ficha, cambiando({ ingredients: [hidrato("arroz", 10), hidrato("pasta", 90)] })) };
  }, { tocado: "pasta 19, patata 19, gnocchi 7", igual: "", movidos: "" }),
  // Uno nuevo con cuatro que ya hay entra al 20 %, y los 80 que quedan se reparten igual que antes: 32, 20, 20 y 8. En una carpeta vacía, el 100.
  caso("Uno nuevo entra a partes iguales y les hace sitio", () => {
    const abierta = { mode: "new", category: "carbo" };
    const ficha = { ...abrir(abierta), nombre: " Quinoa " };
    const { id, ...plato } = platoDeLaFicha(ficha, abierta, CUENTA, nuevoId);
    return {
      parte: ficha.parte, demas: ajusteDeLosDemas(ficha, abierta, CUENTA).map(({ campos }) => campos.probabilidad).join(), conId: !!id, plato: JSON.stringify(plato),
      elPrimero: abrir({ mode: "new", category: "verdura" }).parte, sinGrupo: abrir({ mode: "new", category: "cerrado" }, cambiando({ blocks: [] })).parte,
    };
  }, {
    parte: 20, demas: "32,20,20,8", conId: true, plato: '{"name":"Quinoa","category":"carbo","ruleType":"probabilidad","active":true,"probabilidad":20}', elPrimero: 100, sinGrupo: 100,
  }),
  // Lo que pide cada operación de crear (logica/datos-operaciones.js): un cerrado va sin grupo, que lo elige ella, y uno de un grupo, con su peso y sus números.
  caso("Uno nuevo de cada clase se crea con su operación", () => {
    const crear = (abierta, cambios) => { const ficha = { ...abrir(abierta), nombre: "X", ...cambios }; const o = opGuardarEnCatalogo(CUENTA, "ingredients", { ...platoDeLaFicha(ficha, abierta, CUENTA, nuevoId), id: "x" }, null); return `${o.nombre} ${JSON.stringify(Object.values(o.args)[0])}`; };
    return {
      proteina: crear({ mode: "new", category: "proteina" }, { foodId: "f", gramos: 100 }), miembro: crear({ mode: "new", category: "proteina", blockId: "g" }),
      cerrado: crear({ mode: "new", category: "cerrado", ingredient: { name: "X", composicion: [{ foodId: "f", gramos: 50 }, { foodId: "", gramos: 5 }] } }, {}).replace(/"id":"n\d+"/, '"id":"n"'),
    };
  }, {
    proteina: 'crearIngrediente {"id":"x","name":"X","category":"proteina","ruleType":"frecuencia","active":true,"foodId":"f","gramos":100,"freqCantidad":1,"freqPeriodo":"semana"}',
    miembro: 'crearMiembro {"id":"x","name":"X","category":"proteina","ruleType":"bloque_miembro","active":true,"blockId":"g","peso":1,"vecesSemanas":[1,1]}',
    cerrado: 'crearPlatoCerrado {"id":"x","name":"X","category":"cerrado","ruleType":"bloque_miembro","active":true,"composicion":[{"id":"n","foodId":"f","gramos":50}],"probabilidad":33}',
  }),
  // La ficha se abrió con el grupo; al guardar, ni el grupo ni el plato están ya en lo que se ve.
  caso("Si otro aparato borra el grupo con la ficha abierta, lo cambiado se manda igual, para que se descarte con su aviso", () => {
    const abierta = { mode: "edit", category: "proteina", ingredient: buscar("picada"), blockId: "g" };
    const ficha = { ...abrir(abierta), peso: 5 };
    const sinGrupo = cambiando({ blocks: [CUENTA.blocks[0]], ingredients: CUENTA.ingredients.filter((i) => i.blockId !== "g") });
    const o = opGuardarEnCatalogo(sinGrupo, "ingredients", platoDeLaFicha(ficha, abierta, sinGrupo, nuevoId), abierta.ingredient);
    return { manda: o && `${o.nombre} ${JSON.stringify(o.args)}`, sigueEnSuPeso: comoSeCuenta(abierta, sinGrupo, ficha) };
  }, { manda: 'editarIngrediente {"id":"picada","cambios":{"peso":5}}', sigueEnSuPeso: "peso" }),
  caso("Qué cuenta la ficha: un %, unas veces, el peso en su grupo o los números de cada semana", () => ({
    hidrato: comoSeCuenta({ category: "carbo" }, CUENTA), proteina: comoSeCuenta({ category: "proteina" }, CUENTA), cerrado: comoSeCuenta({ category: "cerrado", blockId: "c" }, CUENTA),
    grupo: comoSeCuenta({ category: "proteina", blockId: "g" }, CUENTA), semanal: comoSeCuenta({ category: "proteina", ingredient: buscar("picada") }, SEMANAL),
    enElReparto: platosDelReparto(cambiando({ ingredients: [hidrato("a", 1), { ...hidrato("b", 1), active: false }] }), "carbo").length,
  }), { hidrato: "reparto", proteina: "veces", cerrado: "reparto", grupo: "peso", semanal: "semanal", enElReparto: 1 }),
];

// ---------- Pintada de verdad ----------
// La pantalla de hidratos con un catálogo de mentira, que guarda en su propio estado y apunta cada plato que se le manda.
const pausa = (ms) => new Promise((listo) => setTimeout(listo, ms));
const TRAS_GUARDAR = 800; // el guardado solo espera 600 ms
async function conHidratos(pasos) {
  const { PantallaCategoria } = await cargarApp({ base: "../", entrada: "ui/catalogo/categoria.jsx", soloEntrada: true });
  const mandados = [];
  let visto = CUENTA;
  let deFuera; // lo que cambia una hoja, u otro aparato
  function Prueba() {
    const [data, setData] = React.useState(CUENTA);
    visto = data;
    const upsertIngredient = (plato) => {
      mandados.push(`${plato.id} ${plato.probabilidad}`);
      setData((d) => ({ ...d, ingredients: d.ingredients.map((i) => (i.id === plato.id ? plato : i)) }));
    };
    deFuera = (ingredients) => setData((d) => ({ ...d, ingredients }));
    return h(PantallaCategoria, { categoria: "carbo", data, catalogo: { upsertIngredient }, idioma: "es" });
  }
  return pintar(h(Prueba), async (pinta, caja) => {
    document.body.append(caja);
    const boton = (nombre) => [...caja.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") || b.textContent) === nombre);
    const enPantalla = () => [...caja.querySelectorAll('input[inputmode="numeric"]')].map((c) => c.value).join(" ");
    const guardado = () => junto(visto.ingredients.filter((i) => i.category === "carbo").map((i) => i.probabilidad));
    try {
      return await pasos({ caja, pinta, boton, enPantalla, guardado, mandados, cambiar: (f) => deFuera(f(visto.ingredients)) });
    } finally {
      caja.remove();
    }
  });
}
const casosPintados = [
  caso("Dos toques en + se ven al momento y se guardan una vez, al parar; «Deshacer» lo deja como estaba", () => conHidratos(async ({ boton, enPantalla, guardado, mandados }) => {
    const mas = () => boton("Cuánto sale arroz: más");
    mas().click(); await pausa(30);
    mas().click(); await pausa(30);
    const alMomento = `${enPantalla()} / ${guardado()}`;
    await pausa(TRAS_GUARDAR);
    const alParar = `${guardado()} (${mandados.length})`;
    boton("Deshacer").click(); await pausa(30);
    return { alMomento, alParar, deshecho: guardado(), yaNoHay: !boton("Deshacer") };
  }), { alMomento: "50 21 21 8 / 40 25 25 10", alParar: "50 21 21 8 (4)", deshecho: "40 25 25 10", yaNoHay: true }),
  caso("Deshacer antes de que se guarde lo olvida, y subir uno y bajarlo no es un cambio", () => conHidratos(async ({ boton, enPantalla, mandados }) => {
    boton("Cuánto sale arroz: más").click(); await pausa(30);
    boton("Deshacer").click(); await pausa(30);
    const olvidado = enPantalla();
    boton("Cuánto sale pasta: más").click(); await pausa(30);
    boton("Cuánto sale pasta: menos").click(); await pausa(TRAS_GUARDAR);
    return { olvidado, mandados: mandados.length, deshacer: !!boton("Deshacer"), queda: enPantalla() };
  }), { olvidado: "40 25 25 10", mandados: 0, deshacer: false, queda: "40 25 25 10" }),
  // Un + al arroz y, desde la hoja, uno nuevo. Devolver lo de antes del + dejaría 40, 25, 25 y 10 más el nuevo: 120.
  caso("Guardada una hoja encima, «Deshacer» deja de ofrecerse: devolvería un reparto que ya no toca", () => conHidratos(async ({ boton, cambiar, guardado }) => {
    boton("Cuánto sale arroz: más").click(); await pausa(TRAS_GUARDAR);
    const antes = !!boton("Deshacer");
    cambiar((todos) => [...todos.map((i) => (i.id === "arroz" ? { ...i, probabilidad: 30 } : i)), hidrato("quinoa", 20)]); await pausa(30);
    return { antes, despues: !!boton("Deshacer"), queda: guardado() };
  }), { antes: true, despues: false, queda: "30 23 23 9 20" }),
  // A 95 los demás se quedan en 2, 2 y 1. Si se partiera de ahí, al volver a 40 saldrían 24, 24 y 12.
  caso("Subir uno casi del todo, parar y volver deja a los demás como estaban", () => conHidratos(async ({ caja, boton, enPantalla, guardado }) => {
    // Sin salir de la casilla, como en un iPhone: al deshacer no se puede quedar a la vista lo escrito.
    const casilla = () => caja.querySelector('input[aria-label="Cuánto sale arroz"]');
    const escribir = (n) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(casilla(), n); casilla().dispatchEvent(new Event("input", { bubbles: true })); };
    casilla().focus();
    escribir("95"); await pausa(TRAS_GUARDAR);
    const arriba = guardado();
    escribir("40"); await pausa(TRAS_GUARDAR);
    const vuelta = guardado();
    const dondeSeEscribe = casilla();
    boton("Deshacer").click();
    // Con la ventana del navegador detrás de otra, `blur()` saca de la casilla pero el navegador no lo avisa, y el caso fallaba sin que la app tuviera nada
    // mal. El aviso lo da entonces el caso, y solo si la app ha salido de verdad: si dejara de hacerlo, seguiría saliendo en rojo.
    if (!document.hasFocus() && document.activeElement !== dondeSeEscribe) dondeSeEscribe.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    await pausa(30);
    return { arriba, vuelta, deshecho: enPantalla() };
  }), { arriba: "95 2 2 1", vuelta: "40 25 25 10", deshecho: "95 2 2 1" }),
  caso("Al salir de la pantalla se guarda lo que estuviera pendiente", () => conHidratos(async ({ boton, pinta, mandados }) => {
    boton("Cuánto sale gnocchi: más").click(); await pausa(30);
    const antes = mandados.length;
    await pinta(null);
    return { antes, despues: mandados.join(", ") };
    // De 10 a 15: 85 para 40, 25 y 25 (90): 37,78, 23,61 y 23,61 → 37 + 23 + 23 = 83, y los dos que faltan, al arroz y a la pasta.
  }), { antes: 0, despues: "arroz 38, pasta 24, patata 23, gnocchi 15" }),
  caso("Los puntos del plato van con el teclado y dicen entre qué dos están", () => conHidratos(async ({ caja, guardado }) => {
    const puntos = [...caja.querySelectorAll('[role="slider"]')];
    const de = (p) => `${p.getAttribute("aria-label")}: ${p.getAttribute("aria-valuetext")}`;
    const antes = de(puntos[1]);
    const tecla = (key) => puntos[1].dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    tecla("PageUp"); await pausa(30);
    tecla("ArrowLeft"); await pausa(30);
    const despues = de(caja.querySelectorAll('[role="slider"]')[1]);
    await pausa(TRAS_GUARDAR);
    return { cuantos: puntos.length, antes, despues, guardado: guardado() };
  }), { cuantos: 4, antes: "Entre arroz y pasta: arroz 40 %, pasta 25 %", despues: "Entre arroz y pasta: arroz 44 %, pasta 21 %", guardado: "44 21 25 10" }),
];

export const gruposPlatos = () => [
  { grupo: "Platos: el reparto en %", casos: casosDelReparto },
  { grupo: "Platos: las veces", casos: casosDeLasVeces },
  { grupo: "Platos: la ficha de un plato", casos: casosDeLaFicha },
  { grupo: "Platos: lo que se guarda solo", casos: casosPintados },
];
