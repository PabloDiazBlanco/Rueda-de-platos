// Casos de la pantalla del menú, un día cada vez (logica/menu-dia.js) y de la fibra, los azúcares y la sal del día (`nutrientesDelDia`, logica/salud-publica.js).
// Los importa validacion/tests.js. No forma parte de la app. Arrastrar de verdad, con el dedo, en ci/pruebas-app/menu-un-dia.spec.mjs.
// Los valores esperados se han calculado a mano antes de ejecutar los casos, con estos alimentos (por 100 g): pollo, 100 kcal y 20 de proteína; arroz, 350 kcal,
// 80 de hidratos, 1 de fibra y 0,5 de sal; pan, 250 kcal, 50 de hidratos, 4 de fibra, 3 de azúcares y 1 de sal; jamón, 200 kcal, 30 de proteína y 5 de sal; y
// manzana, 50 kcal, 12 de hidratos, sin apuntar su fibra, sus azúcares ni su sal. El 28-dic-2026 es lunes.
import {
  alimentosDeLaComida, comidaAlLlegar, comidaDeAlLado, comidaQueToca, comidasDelDia, comidoHoy, datosQueFaltan, diaDeAlLado, marcadaYa, marcasDeEstaVuelta, marcasDelMenu, pasaDeComida,
} from "menu-dia";
import { nutrientesDelDia } from "salud-publica";
import { indiceRegistros, registroComida, registroNoHecha, totalesComidaReal, totalesDiaReal, NO_COMI, OTRA_COSA } from "comida-real";
import { caso } from "./navegacion-pruebas.js";

const DATA = {
  foods: [
    { id: "pollo", name: "Pechuga de pollo", categoria: "carnes", kcal: 100, prot: 20, fat: 0, carb: 0, fibra: 0, azucares: 0, sal: 0 },
    { id: "arroz", name: "Arroz basmati", categoria: "carbohidratos", kcal: 350, prot: 0, fat: 0, carb: 80, fibra: 1, azucares: 0, sal: 0.5 },
    { id: "pan", name: "Pan", categoria: "carbohidratos", kcal: 250, prot: 0, fat: 0, carb: 50, fibra: 4, azucares: 3, sal: 1 },
    { id: "jamon", name: "Jamón", categoria: "carnes", kcal: 200, prot: 30, fat: 0, carb: 0, fibra: 0, azucares: 0, sal: 5 },
    { id: "lechuga", name: "Lechuga iceberg", categoria: "vegetales", kcal: 15, prot: 0, fat: 0, carb: 3 },
    { id: "manzana", name: "Manzana", categoria: "frutas", kcal: 50, prot: 0, fat: 0, carb: 12 },
  ],
  ingredients: [
    { id: "i1", name: "Pollo", category: "proteina", foodId: "pollo", gramos: 150 },
    { id: "i2", name: "Arroz", category: "carbo", foodId: "arroz", gramos: 100 },
    { id: "i3", name: "Ensalada", category: "verdura", foodId: "lechuga", gramos: 120 },
    { id: "i4", name: "Tomate", category: "verdura" },
    { id: "i5", name: "Tostadas", category: "desayuno", composicion: [{ foodId: "pan", gramos: 60 }, { foodId: "jamon", gramos: 40 }, { foodId: "borrado", gramos: 10 }] },
    { id: "i6", name: "Garbanzos", category: "especial", foodId: "arroz", gramos: 100 },
  ],
  comidasCompletadas: {},
};
const hueco = (id, week, day, mealType, extra) => ({ id, week, day, mealType, protein: null, carbo: null, verdura: null, closedDish: null, item: null, raciones: {}, ...extra });
const POLLO = { protein: "Pollo", carbo: "Arroz", verdura: "Ensalada" }; // 150 + 350 = 500 kcal
const TOSTADAS = { item: "Tostadas" }; // 150 + 80 = 230 kcal
// Lunes y martes de la semana 1, y el lunes de la 2: el resto de días, sin comidas.
const MENU = [
  hueco("l1", 1, "Lunes", "Desayuno", TOSTADAS), hueco("l2", 1, "Lunes", "Comida", POLLO), hueco("l3", 1, "Lunes", "Cena", POLLO),
  hueco("m1", 1, "Martes", "Desayuno", TOSTADAS), hueco("m2", 1, "Martes", "Cena", POLLO),
  hueco("s1", 2, "Lunes", "Comida", POLLO),
];
const de = (id) => MENU.find((h) => h.id === id);
const LUNES = comidasDelDia(MENU, 1, "Lunes");
const HOY = "2026-12-28";

const alLado = (semana, dia, id, sentido) => {
  const v = comidaDeAlLado(MENU, { semana, dia, id }, sentido);
  return v && `${v.semana} ${v.dia} ${v.comida.id}${v.cruza ? " (otro día)" : ""}`;
};
const nombreDe = (d) => d && `${d.semana} ${d.dia}`;
const enTexto = (alimentos) => alimentos.map((a) => `${a.nombre}:${a.gramos}${a.estado ? `:${a.estado}` : ""}`).join(" ");
const red = (m) => ({ kcal: Math.round(m.kcal), prot: Math.round(m.prot), carb: Math.round(m.carb), fibra: Math.round(m.fibra * 10) / 10, sal: Math.round(m.sal * 10) / 10 });
const con = (marcas, data = DATA) => ({ ...data, comidasCompletadas: marcas });

const casosDelOrden = [
  caso("El día de al lado: seguidos, pasando de la semana 1 a la 2, y nada más allá de las puntas", () => ({
    antes: nombreDe(diaDeAlLado(1, "Lunes", -1)), sigue: nombreDe(diaDeAlLado(1, "Martes", 1)), cambiaDeSemana: nombreDe(diaDeAlLado(1, "Domingo", 1)),
    vuelve: nombreDe(diaDeAlLado(2, "Lunes", -1)), fin: nombreDe(diaDeAlLado(2, "Domingo", 1)),
  }), { antes: null, sigue: "1 Miércoles", cambiaDeSemana: "2 Lunes", vuelve: "1 Domingo", fin: null }),
  caso("La comida de al lado: la siguiente del día; tras la cena, la primera del día siguiente; y hacia atrás, la última del de antes", () => ({
    delDia: alLado(1, "Lunes", "l1", 1), cruza: alLado(1, "Lunes", "l3", 1), vuelve: alLado(1, "Martes", "m1", -1), atras: alLado(1, "Lunes", "l2", -1),
  }), { delDia: "1 Lunes l2", cruza: "1 Martes m1 (otro día)", vuelve: "1 Lunes l3 (otro día)", atras: "1 Lunes l1" }),
  caso("Los días sin comidas se saltan, y en las puntas del menú no hay más", () => ({
    salta: alLado(1, "Martes", "m2", 1), saltaAtras: alLado(2, "Lunes", "s1", -1), principio: alLado(1, "Lunes", "l1", -1), final: alLado(2, "Lunes", "s1", 1),
  }), { salta: "2 Lunes s1 (otro día)", saltaAtras: "1 Martes m2 (otro día)", principio: null, final: null }),
  caso("Se pasa de comida con la cuarta parte de la tarjeta, o con un tirón; si no, vuelve", () => ({
    cuarta: pasaDeComida({ dx: -90, ancho: 360, ms: 900 }), falta: pasaDeComida({ dx: -89, ancho: 360, ms: 900 }), tiron: pasaDeComida({ dx: 40, ancho: 360, ms: 250 }),
    tironCorto: pasaDeComida({ dx: 39, ancho: 360, ms: 100 }), lento: pasaDeComida({ dx: 40, ancho: 360, ms: 251 }),
  }), { cuarta: true, falta: false, tiron: true, tironCorto: false, lento: false }),
];

const sinMarcar = () => false;
const marcadas = (...ids) => (h) => ids.includes(h.id);
const tocaA = (hora, marcada = sinMarcar) => (comidaQueToca(LUNES, marcada, hora) || { id: null }).id;
const casosDeLaQueToca = [
  caso("La que toca: la primera sin marcar a la que no se le ha pasado la hora", () => ({
    temprano: tocaA(8), limite: tocaA(11.49), pasado: tocaA(11.5), tarde: tocaA(17), noche: tocaA(23.9),
  }), { temprano: "l1", limite: "l1", pasado: "l2", tarde: "l3", noche: "l3" }),
  caso("Quien marca ve la siguiente, aunque aún no sea su hora; con todas marcadas, ninguna", () => ({
    desayunado: tocaA(8, marcadas("l1")), comido: tocaA(14, marcadas("l1", "l2")), todas: tocaA(21, marcadas("l1", "l2", "l3")), seLaSalto: tocaA(14, marcadas("l2")),
  }), { desayunado: "l2", comido: "l3", todas: null, seLaSalto: "l3" }),
  caso("Al llegar a un día: hoy, la que toca o la última; los demás, la primera; sin comidas, ninguna", () => {
    const llega = (comidas, esHoy, marcada, hora) => (comidaAlLlegar(comidas, { esHoy, marcada, hora }) || { id: null }).id;
    return { hoy: llega(LUNES, true, sinMarcar, 14), acabado: llega(LUNES, true, () => true, 14), otro: llega(LUNES, false, sinMarcar, 14), vacio: llega([], true, sinMarcar, 14) };
  }, { hoy: "l2", acabado: "l3", otro: "l1", vacio: null }),
];

const casosDeLoQueLleva = [
  caso("Lo que lleva una comida, con sus gramos: la verdura con los suyos, si los tiene, y sin ellos si no", () => ({
    normal: enTexto(alimentosDeLaComida(DATA, de("l2"))), sinGramos: enTexto(alimentosDeLaComida(DATA, hueco("x", 1, "Lunes", "Cena", { protein: "Pollo", verdura: "Tomate" }))),
    masRaciones: enTexto(alimentosDeLaComida(DATA, { ...de("l2"), raciones: { protein: 2, carbo: 0 } })),
    garbanzos: alimentosDeLaComida(DATA, hueco("x", 1, "Lunes", "Cena", { carbo: "Arroz", garbanzos: true })).map((a) => `${a.nombre}:${a.gramos}:${a.nota}`).join(" "),
  }), {
    normal: "Pollo:150 Arroz:100 Ensalada:120", sinGramos: "Pollo:150 Tomate:null", masRaciones: "Pollo:300 Arroz:0 Ensalada:120", garbanzos: "Arroz:50:mitad Garbanzos:50:mitad",
  }),
  caso("Un plato se abre en lo que lleva, y un alimento borrado del catálogo sale sin nombre; un plato que ya no está, con el suyo y sin gramos", () => ({
    tostadas: enTexto(alimentosDeLaComida(DATA, de("l1"))), perdido: enTexto(alimentosDeLaComida(DATA, hueco("x", 1, "Lunes", "Cena", { closedDish: "Lasaña" }))), vacio: alimentosDeLaComida(DATA, hueco("x", 1, "Lunes", "Cena")).length,
  }), { tostadas: "Pan:60 Jamón:40 null:10", perdido: "Lasaña:null", vacio: 0 }),
  caso("Con «Cambié algo», lo que se comió: lo cambiado, lo que no y lo de más", () => {
    const registro = registroComida(DATA, de("l2"), { protein: { foodId: "jamon", gramos: 75 }, verdura: { omitido: true } }, null, [{ foodId: "manzana", gramos: 200 }]);
    return { cambiada: enTexto(alimentosDeLaComida(DATA, de("l2"), registro)), talCual: enTexto(alimentosDeLaComida(DATA, de("l2"), registroComida(DATA, de("l2")))) };
  }, { cambiada: "Jamón:75:cambiado Arroz:100 Ensalada:120:noComido Manzana:200:deMas", talCual: "Pollo:150 Arroz:100 Ensalada:120" }),
  caso("Qué datos faltan: solo de lo que ha contado (ni la verdura del menú ni lo que no se comió)", () => {
    const fruta = [{ clave: "item:0", foodId: "manzana", gramos: 100 }];
    return {
      completos: datosQueFaltan(DATA, alimentosDeLaComida(DATA, de("l2"))).join(), fruta: datosQueFaltan(DATA, fruta).join(), noComida: datosQueFaltan(DATA, [{ ...fruta[0], estado: "noComido" }]).join(), sinGramos: datosQueFaltan(DATA, [{ ...fruta[0], gramos: 0 }]).join(),
    };
  }, { completos: "", fruta: "fibra,azucares,sal", noComida: "", sinGramos: "" }),
];

const casosDeLoMarcado = [
  caso("Lo marcado de cada comida: la de hoy, la que haya hoy de su tipo, aunque sea de otro menú o de las de antes (`true`); las demás, por su comida", () => {
    const suya = { hecha: true, slotId: "m1" };
    const marcaDe = marcasDelMenu({ [HOY]: { Desayuno: true, Comida: { hecha: true, slotId: "otro" } }, "2026-12-27": { Desayuno: suya, Cena: true } }, HOY);
    return {
      deAntes: marcaDe(de("l1"), true), deOtroMenu: marcaDe(de("l2"), true).slotId, sinMarcar: marcaDe(de("l3"), true), laDeOtroDia: marcaDe(de("m1"), false) === suya, sinSaberDeCual: marcaDe(de("m2"), false),
      // La comida de hoy no es la del martes: que hoy haya un desayuno hecho no le pone el ✓ al suyo.
      noEsLaDeHoy: marcaDe({ ...de("m1"), id: "m9" }, false),
    };
  }, { deAntes: true, deOtroMenu: "otro", sinMarcar: null, laDeOtroDia: true, sinSaberDeCual: null, noEsLaDeHoy: null }),
  caso("El ✓ de hace 14 días o más es de otra vuelta del menú; y el de hoy de una comida de otro día (la fecha se cambió) sí cuenta", () => ({
    trece: !!marcasDelMenu(marcasDeEstaVuelta({ "2026-12-15": { Cena: { hecha: true, slotId: "m2" } } }, HOY), HOY)(de("m2"), false),
    catorce: !!marcasDelMenu(marcasDeEstaVuelta({ "2026-12-14": { Cena: { hecha: true, slotId: "m2" } } }, HOY), HOY)(de("m2"), false),
    hoyDeOtroDia: !!marcasDelMenu({ [HOY]: { Cena: { hecha: true, slotId: "m2" } } }, HOY)(de("m2"), false),
  }), { trece: true, catorce: false, hoyDeOtroDia: true }),
  // El 28-dic menos 13 días es el 15-dic. Un menú que empezó el 7-dic y acabó el 20 conserva lo suyo desde una semana antes, el 30-nov.
  caso("De esta vuelta: sin fecha, los últimos 14 días; con ella, desde una semana antes de empezar, aunque ya haya acabado", () => {
    const marcas = Object.fromEntries(["2026-11-29", "2026-11-30", "2026-12-14", "2026-12-15", HOY].map((f) => [f, {}]));
    const dias = (inicio) => Object.keys(marcasDeEstaVuelta(marcas, HOY, inicio)).join(" ");
    return { sinFecha: dias(null), acabado: dias("2026-12-07"), deEstaSemana: dias(HOY), sinMarcas: Object.keys(marcasDeEstaVuelta(undefined, HOY)).length };
  }, { sinFecha: "2026-12-15 2026-12-28", acabado: "2026-11-30 2026-12-14 2026-12-15 2026-12-28", deEstaSemana: "2026-12-15 2026-12-28", sinMarcas: 0 }),
  caso("Lo que se cambió en la vuelta anterior no sale en la comida de ahora: ni en su lista, ni en sus kcal, ni en las del día", () => {
    const sinPollo = registroComida(DATA, de("l2"), { protein: { omitido: true } });
    const conMarcas = (fecha) => con(marcasDeEstaVuelta({ [fecha]: { Comida: sinPollo } }, HOY));
    const ver = (data) => {
      const indice = indiceRegistros(data.comidasCompletadas, HOY);
      return `${enTexto(alimentosDeLaComida(data, de("l2"), indice.get("l2")))} = ${totalesComidaReal(data, de("l2"), indice).kcal}, el día ${totalesDiaReal(data, MENU, 1, "Lunes", HOY).kcal}`;
    };
    return { anterior: ver(conMarcas("2026-12-14")), esta: ver(conMarcas("2026-12-15")) };
  }, { // el lunes: 230 del desayuno, 500 de la comida y 500 de la cena; sin el pollo, 150 menos
    anterior: "Pollo:150 Arroz:100 Ensalada:120 = 500, el día 1230", esta: "Pollo:150:noComido Arroz:100 Ensalada:120 = 350, el día 1080",
  }),
  caso("Con respuesta: «Hecha» y las dos de «No la hice»; sin marcar, no", () => ({
    hecha: marcadaYa({ hecha: true }), deAntes: marcadaYa(true), noComi: marcadaYa({ hecha: false, macros: {} }), otra: marcadaYa({ hecha: false, otra: true }), nada: marcadaYa(null),
  }), { hecha: true, deAntes: true, noComi: true, otra: true, nada: false }),
];

// Las tostadas: 60 g de pan (150 kcal, 30 de hidratos, 2,4 de fibra, 0,6 de sal) y 40 de jamón (80 kcal, 12 de proteína, 2 de sal).
const TOSTADAS_COMIDAS = { kcal: 230, prot: 12, carb: 30, fibra: 2.4, sal: 2.6, marcadas: 1 };
const llevo = (marcas) => { const r = comidoHoy(con({ [HOY]: marcas }), LUNES, HOY); return { ...red(r), marcadas: r.marcadas }; };
const SIN_MACROS = { kcal: 0, prot: 0, carb: 0, fibra: 0, sal: 0 };
const casosDeLoComido = [
  caso("Lo que se lleva hoy: lo marcado, nunca lo que falta; sin marcar nada, nada", () => llevo({}), { ...SIN_MACROS, marcadas: 0 }),
  caso("El desayuno hecho", () => llevo({ Desayuno: registroComida(DATA, de("l1")) }), TOSTADAS_COMIDAS),
  caso("Uno de antes, que solo dice `true`, cuenta lo del menú", () => llevo({ Desayuno: true }), TOSTADAS_COMIDAS),
  // 150 g de pollo (150 kcal, 30 de proteína); el arroz no; y una manzana de 200 g de más (100 kcal, 24 de hidratos).
  caso("Con cambios, lo que se comió de verdad, con lo de más", () => llevo({ Comida: registroComida(DATA, de("l2"), { carbo: { omitido: true } }, null, [{ foodId: "manzana", gramos: 200 }]) }),
    { kcal: 250, prot: 30, carb: 24, fibra: 0, sal: 0, marcadas: 1 }),
  caso("«No comí» suma 0 y «Comí otra cosa» no se sabe: ninguna suma, pero las dos están marcadas", () => {
    const opciones = { fecha: HOY, hoy: HOY, historial: [] };
    const marcas = { Comida: registroNoHecha(DATA, de("l2"), NO_COMI, opciones), Cena: registroNoHecha(DATA, de("l3"), OTRA_COSA, opciones) };
    return { ...llevo(marcas), sinSaber: comidoHoy(con({ [HOY]: marcas }), LUNES, HOY).sinSaber };
  }, { ...SIN_MACROS, marcadas: 2, sinSaber: 1 }),
  caso("Lo marcado antes de cambiar de menú suma lo que se guardó, también si el de ahora no tiene esa comida", () => llevo({
    Comida: { hecha: true, slotId: "viejo", macros: { kcal: 700, prot: 40, fat: 20, carb: 90 } }, Merienda: { hecha: true, slotId: "viejo2", macros: { kcal: 100, prot: 5, fat: 1, carb: 10 } },
  }), { kcal: 800, prot: 45, carb: 100, fibra: 0, sal: 0, marcadas: 2 }),
];

const nutrientes = (totales, kcal) => Object.fromEntries(nutrientesDelDia(totales, kcal).map((n) => [n.clave, `${n.valor}/${n.tope} ${n.tipo}${n.fuera ? " fuera" : ""}`]));
const casosDeNutrientes = [
  // El 10 % de 1.800 kcal son 180, y a 4 kcal el gramo, 45 g de azúcares; con las 2.000 de referencia, 50.
  caso("Fibra, azúcares y sal del día: un mínimo y dos máximos, y los azúcares, según las kcal del objetivo", () => nutrientes({ fibra: 5, azucares: 14, sal: 0.6 }, 1800),
    { fibra: "5/25 minimo", azucares: "14/45 maximo", sal: "0.6/5 maximo" }),
  caso("Fuera, solo lo que pasa de su máximo: quedarse corto de fibra no lo es, y llegar justo tampoco", () => ({ pasado: JSON.stringify(nutrientes({ fibra: 40, azucares: 50.5, sal: 5.1 }, null)), justo: JSON.stringify(nutrientes({ azucares: 50, sal: 5 })) }), {
    pasado: '{"fibra":"40/25 minimo","azucares":"50.5/50 maximo fuera","sal":"5.1/5 maximo fuera"}', justo: '{"fibra":"0/25 minimo","azucares":"50/50 maximo","sal":"5/5 maximo"}',
  }),
];

export const gruposMenuDia = () => [
  { grupo: "Un día del menú: el orden de las comidas y el gesto", casos: casosDelOrden },
  { grupo: "Un día del menú: la comida que toca", casos: casosDeLaQueToca },
  { grupo: "Un día del menú: lo que lleva una comida", casos: casosDeLoQueLleva },
  { grupo: "Un día del menú: lo marcado", casos: casosDeLoMarcado },
  { grupo: "Un día del menú: lo que se lleva comido hoy", casos: casosDeLoComido },
  { grupo: "Un día del menú: fibra, azúcares y sal", casos: casosDeNutrientes },
];
