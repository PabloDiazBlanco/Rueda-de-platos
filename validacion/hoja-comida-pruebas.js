// Casos de la hoja de una comida del menú: los gramos con − y + y lo que propuso la app (`lineasDeLaHoja` y compañía, logica/menu-dia.js), y lo que se dibuja en el
// plato del menú (`alimentosParaServir`, logica/servido.js). Los importa validacion/tests.js. No forma parte de la app. Tocarla de verdad, en ci/pruebas-app/.
// Los valores esperados se han calculado a mano antes de ejecutar los casos, con estos alimentos (por 100 g): pollo, 100 kcal; arroz, 350; pan, 250; jamón, 200; y
// aceite, 900. Una ración de pollo son 150 g y una de arroz, 100.
import { mealTotals } from "comida-calculo";
import { registroComida } from "comida-real";
import { alimentosDeLaComida, kcalDeAntes, lineasDeLaHoja, pasoDeGramos, racionesParaGramos } from "menu-dia";
import { alimentosParaServir } from "servido";
import { caso } from "./navegacion-pruebas.js";

const alimento = (id, name, kcal) => ({ id, name, categoria: "carbohidratos", kcal, prot: 0, fat: 0, carb: 0 });
const DATA = {
  foods: [alimento("pollo", "Pechuga", 100), alimento("arroz", "Arroz basmati", 350), alimento("pan", "Pan", 250), alimento("jamon", "Jamón", 200), alimento("aceite", "Aceite", 900), alimento("lechuga", "Lechuga", 15)],
  ingredients: [
    { id: "i1", name: "Pollo", category: "proteina", foodId: "pollo", gramos: 150 },
    { id: "i2", name: "Arroz", category: "carbo", foodId: "arroz", gramos: 100 },
    { id: "i3", name: "Ensalada", category: "verdura", foodId: "lechuga", gramos: 120 },
    { id: "i4", name: "Legumbre", category: "especial", foodId: "arroz", gramos: 80 },
    { id: "i5", name: "Tostadas", category: "desayuno", composicion: [{ foodId: "pan", gramos: 60 }, { foodId: "jamon", gramos: 40 }] },
    { id: "i6", name: "Tostadas rotas", category: "desayuno", composicion: [{ foodId: "pan", gramos: 60 }, { foodId: "borrado", gramos: 40 }] },
    { id: "i7", name: "Ya no está", category: "proteina", foodId: "borrado", gramos: 100 },
  ],
};
// La app propuso 1,2 raciones de pollo (180 g, 180 kcal) y 0,8 de arroz (80 g, 280 kcal): 460 kcal.
const COMIDA = { id: "c1", week: 1, day: "Lunes", mealType: "Comida", protein: "Pollo", carbo: "Arroz", verdura: "Ensalada", raciones: { protein: 1.2, carbo: 0.8 } };
const DESAYUNO = { id: "d1", week: 1, day: "Lunes", mealType: "Desayuno", item: "Tostadas", raciones: {} };
const HISTORIAL = [{ id: "h1", slots: [COMIDA, DESAYUNO] }];
const con = (meal, raciones, mas) => ({ ...meal, raciones: { ...meal.raciones, ...raciones }, ...mas });
const lineas = (meal, historial = HISTORIAL) => lineasDeLaHoja(DATA, meal, historial);
const linea = (clave, meal, historial) => lineas(meal, historial).find((l) => l.clave === clave);
const antes = (l) => (l.antes ? `${l.antes.gramos} g, ${l.antes.raciones}` : null);
const enTexto = (ls) => ls.map((l) => `${l.nombre} ${l.gramos} g${l.macros ? ` ${Math.round(l.macros.kcal)} kcal` : ""}${l.antes ? ` (antes ${l.antes.gramos})` : ""}${l.sinCuenta ? " sin cuenta" : ""}`).join(" · ");

const casosDeLineas = [
  caso("De cuánto en cuánto: al gramo lo que va a cucharadas, de 5 en 5 hasta 100 g y de 10 en 10 desde ahí", () => [1, 29, 30, 99, 100, 400].map(pasoDeGramos).join(" "), "1 1 5 5 10 10"),
  caso("Cada componente, con el nombre de su plato, sus gramos y sus kcal; la verdura, con sus gramos y sin cuenta", () => enTexto(lineas(COMIDA)),
    "Pollo 180 g 180 kcal · Arroz 80 g 280 kcal · Ensalada 120 g sin cuenta"),
  // 160 g son 1,0667 raciones de 150.
  caso("Lo cambiado dice lo de antes, que es lo del historial y no la cantidad base; lo demás, nada", () => enTexto(lineas(con(COMIDA, { protein: 1.0667 }))),
    "Pollo 160 g 160 kcal (antes 180) · Arroz 80 g 280 kcal · Ensalada 120 g sin cuenta"),
  caso("El paso es el de la cantidad de la app, aunque ahora sea otra: 80 g de arroz van de 5 en 5, también cuando ya son 120", () => ({
    arroz: linea("carbo", con(COMIDA, { carbo: 1.2 })).paso, pollo: linea("protein", con(COMIDA, { protein: 0.1 })).paso,
  }), { arroz: 5, pollo: 10 }),
  caso("Sin ese menú en el historial: lo tocado vuelve a la cantidad base, lo que no se ha tocado no dice nada, y si no se sabe, tampoco", () => ({
    tocado: antes(linea("protein", con(COMIDA, {}, { _t: { protein: 5 } }), [])), elOtro: antes(linea("carbo", con(COMIDA, {}, { _t: { protein: 5 } }), [])),
    sinMarcas: antes(linea("protein", COMIDA, [])), sinTocar: antes(linea("protein", con(COMIDA, {}, { _g: 5 }), null)),
  }), { tocado: "150 g, 1", elOtro: null, sinMarcas: null, sinTocar: null }),
  // El arroz y la legumbre van a la mitad: 50 y 40 g por ración.
  caso("Con garbanzos 50/50, la ración es la mitad, y se cuenta desde ella", () => {
    const [, arroz, legumbre] = lineas({ ...COMIDA, garbanzos: true, raciones: {} }, []);
    return { arroz: `${arroz.gramos} ${arroz.nota}`, legumbre: `${legumbre.gramos} ${legumbre.nota}`, para60: racionesParaGramos(arroz, 60) };
  }, { arroz: "50 mitad", legumbre: "40 mitad", para60: 1.2 }),
  caso("La grasa de ajuste fino, con su nota y al gramo", () => {
    const g = linea("grasaExtra", { ...COMIDA, grasaExtra: { nombre: "AOVE", foodId: "aceite", gramos: 8 } });
    return `${g.nombre} ${g.gramos} g ${Math.round(g.macros.kcal)} kcal, ${g.nota}, paso ${g.paso}`;
  }, "AOVE 8 g 72 kcal, ajusteFino, paso 1"),
];

const casosDePlatos = [
  // 60 g de pan (150 kcal) y 40 de jamón (80): 100 g y 230 kcal. Con media ración más, 150 g.
  caso("Un plato de varios alimentos es una línea con los gramos de todo él, y dentro, lo que lleva", () => {
    const [una] = lineas(DESAYUNO);
    const [media] = lineas(con(DESAYUNO, { item: 1.5 }));
    const dentro = (l) => l.dentro.map((a) => `${a.nombre} ${a.gramos} ${Math.round(a.kcal)}`).join(", ");
    return { nombre: una.nombre, gramos: una.gramos, kcal: una.macros.kcal, dentro: dentro(una), foodId: una.foodId, media: `${media.gramos} (antes ${antes(media)}): ${dentro(media)}` };
  }, { nombre: "Tostadas", gramos: 100, kcal: 230, dentro: "Pan 60 150, Jamón 40 80", foodId: null, media: "150 (antes 100 g, 1): Pan 90 225, Jamón 60 120" }),
  // 40 y 125 g a 2,3 raciones: 92 + 287,5 = 379,5 → 380 g. Multiplicar 165 por 2,3 da 379,4999..., que serían 379.
  caso("Un plato sin tocar no sale cambiado aunque sus gramos caigan en medio gramo; y desde ahí, 379 se puede escribir", () => {
    const ingredients = [{ id: "i8", name: "Cereales", category: "desayuno", composicion: [{ foodId: "pan", gramos: 40 }, { foodId: "jamon", gramos: 125 }] }];
    const meal = { ...DESAYUNO, item: "Cereales", raciones: { item: 2.3 } };
    const ver = (raciones) => lineasDeLaHoja({ ...DATA, ingredients }, { ...meal, raciones: { item: raciones } }, [{ id: "h1", slots: [meal] }])[0];
    const con379 = ver(racionesParaGramos(ver(2.3), 379));
    return { gramos: ver(2.3).gramos, antes: antes(ver(2.3)), con379: con379.gramos, suAntes: antes(con379) };
  }, { gramos: 380, antes: null, con379: 379, suAntes: "380 g, 2.3" }),
  caso("Con un alimento borrado, la línea lo dice y cuenta el resto", () => {
    const [l] = lineas({ ...DESAYUNO, item: "Tostadas rotas" }, []);
    return { faltan: l.faltan, gramos: l.gramos, kcal: l.macros.kcal, dentro: l.dentro.map((a) => `${a.nombre} ${a.kcal}`).join(", ") };
  }, { faltan: 1, gramos: 60, kcal: 150, dentro: "Pan 150, null null" }),
  caso("Sin su alimento, o si el plato ya no está en el catálogo: sin gramos, sin − ni + y con su nombre del menú", () => ["Ya no está", "Nunca estuvo"].map((protein) => {
    const l = linea("protein", { ...COMIDA, protein }, []);
    return `${l.nombre}: ${l.gramos} ${l.porRacion} ${l.macros} ${l.antes}`;
  }).join(" · "), "Ya no está: null undefined null null · Nunca estuvo: null undefined null null"),
];

const casosDeCambiar = [
  // 161 / 150 = 1,07333... → 1,0733, que vuelve a dar 160,995 g → 161.
  caso("De gramos a raciones y vuelta: lo escrito es lo que se ve, gramo a gramo, de 0 a 300", () => {
    const pollo = linea("protein", COMIDA);
    const mal = [];
    for (let g = 0; g <= 300; g++) if (linea("protein", con(COMIDA, { protein: racionesParaGramos(pollo, g) })).gramos !== g) mal.push(g);
    return { mal: mal.join(" "), de161: racionesParaGramos(pollo, 161), de0: racionesParaGramos(pollo, 0) };
  }, { mal: "", de161: 1.0733, de0: 0 }),
  // 1,2345 raciones son 185,175 g: se ven 185, y 185 / 150 sería 1,2333.
  caso("Volver con el − o el + a los gramos de antes deja la ración exacta de antes, y ya no está cambiado", () => {
    const suyo = con(COMIDA, { protein: 1.2345 });
    const historial = [{ id: "h1", slots: [suyo] }];
    const cambiada = linea("protein", con(suyo, { protein: 1 }), historial);
    const raciones = racionesParaGramos(cambiada, 185);
    return { antes: antes(cambiada), raciones, otraVez: antes(linea("protein", con(suyo, { protein: raciones }), historial)) };
  }, { antes: "185 g, 1.2345", raciones: 1.2345, otraVez: null }),
  caso("Las kcal de antes, las de la app con todo lo suyo; sin nada cambiado, ninguna", () => {
    const meal = con(COMIDA, { protein: 2, carbo: 0 });
    return { ahora: Math.round(mealTotals(DATA, meal).kcal), antes: Math.round(kcalDeAntes(DATA, meal, lineas(meal))), sinCambios: kcalDeAntes(DATA, COMIDA, lineas(COMIDA)) };
  }, { ahora: 300, antes: 460, sinCambios: null }),
];

const casosDelPlato = [
  caso("Lo que se dibuja: lo del menú; con «Cambié algo», lo no comido sale quitado, y lo de más se añade", () => {
    const texto = (registro) => alimentosParaServir(DATA, alimentosDeLaComida(DATA, COMIDA, registro)).map((a) => `${a.alimento.name} ${a.gramos}${a.quitado ? " quitado" : ""}`).join(", ");
    return { menu: texto(null), cambiado: texto(registroComida(DATA, COMIDA, { carbo: { omitido: true } }, null, [{ foodId: "pan", gramos: 50 }])) };
  }, { menu: "Pechuga 180, Arroz basmati 80, Lechuga 120", cambiado: "Pechuga 180, Arroz basmati 80 quitado, Lechuga 120, Pan 50" }),
  caso("Lo que se borró del catálogo dentro de un plato no se dibuja", () =>
    alimentosParaServir(DATA, alimentosDeLaComida(DATA, { ...DESAYUNO, item: "Tostadas rotas" }, null)).map((a) => a.alimento.name).join(), "Pan"),
];

export const gruposHojaDeComida = () => [
  { grupo: "La hoja de una comida: cada alimento con sus gramos", casos: casosDeLineas },
  { grupo: "La hoja de una comida: platos de varios alimentos y lo que falta", casos: casosDePlatos },
  { grupo: "La hoja de una comida: cambiar los gramos y volver", casos: casosDeCambiar },
  { grupo: "La hoja de una comida: lo que se dibuja en el plato", casos: casosDelPlato },
];
