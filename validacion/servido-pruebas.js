// Casos del plato servido (logica/servido.js y ui/servido/): qué dibujo lleva cada alimento, de qué tamaño según los gramos, en qué se sirve y
// que nada se salga del plato. Los importa validacion/tests.js. No forma parte de la app. Los valores esperados, a mano.
import React from "react";
import { FOODS_SEED } from "datos-iniciales";
import { PIEZAS, PIEZA_DE_LA_CARPETA, PIEZA_DE_LA_SEMILLA, MAXIMO_EN_EL_PLATO, alimentosDeComida, escalaDe, piezaDe, platoDeComida, platoServido } from "servido";
import { caso, pintar } from "./navegacion-pruebas.js";

const SEMILLA = Object.fromEntries(FOODS_SEED.map((f) => [f.id, f]));
// Un alimento por su id de la semilla o, si no está, uno de la gente con ese nombre.
const de = (quien) => SEMILLA[quien] || { id: "propio", name: quien };
const con = (...pares) => pares.map(([quien, gramos, quitado]) => ({ alimento: de(quien), gramos, quitado }));
const pieza = (plato, clave) => [...plato.piezas, ...plato.encima, ...plato.bebidas].find((p) => p.pieza === clave);
const radio = (clave, ...pares) => pieza(platoServido(con(...pares)), clave).r;
const nombres = (lista) => lista.map((name) => piezaDe({ id: "propio", name })).join(" ");

const COMIDA = [["f_pechuga_pollo", 160], ["f_arroz_basmati", 90], ["f_ensalada", 150], ["f_aove", 10]];

// ---------- Qué pieza ----------
const casosDePieza = [
  caso("Los 43 del catálogo base tienen su pieza, y todas existen", () => ({
    conPieza: FOODS_SEED.filter((f) => PIEZA_DE_LA_SEMILLA[f.id] && PIEZAS[piezaDe(f)]).length,
    deMas: Object.keys(PIEZA_DE_LA_SEMILLA).filter((id) => !SEMILLA[id]).length,
  }), { conPieza: 43, deMas: 0 }),
  caso("Uno del catálogo base al que se le cambió el nombre sigue siendo el mismo", () => piezaDe({ ...SEMILLA.f_salmon, name: "El del súper" }), "salmon"),
  caso("Los de la gente, por el nombre: manda lo que es y no de qué está hecho, esté donde esté", () =>
    nombres(["Zumo de naranja", "Orange juice", "Pan de hamburguesa", "Queso de cabra", "Chocolate con leche", "Leche de avena", "Ensalada de pasta", "Crema de cacahuete", "Crema de calabacín", "Tomate frito"]),
  "zumo zumo bollo queso chocolate leche ensalada cremaDeCacahuete pure salsa"),
  caso("Gana lo más largo: patatas fritas, tortilla de trigo, judías verdes, arroz integral", () =>
    nombres(["Patatas fritas", "Patatas", "Tortilla de trigo", "Tortilla de patatas", "Judías verdes", "Judías", "Arroz integral", "Arroz"]),
  "patatasFritas patata tortitas tortilla judiasVerdes alubias granoDorado arroz"),
  caso("En los cinco idiomas, con tildes, ñ y plurales", () => nombres(["Maduixes", "Strawberries", "Piña", "Ñoquis", "Oilasko", "Queixo", "Pa de pagès", "Brócoli", "TÉ VERDE"]),
    "fresas fresas melon gnocchi pollo queso barra brocoli infusion"),
  caso("Lo de detrás de la preposición es con qué va, y no cuenta", () =>
    nombres(["Atún en agua", "Tuna in water", "Tonyina en aigua", "Atún en auga", "Tuna in olive oil", "Sardines in olive oil", "Merluza en salsa verde", "Mejillones en salsa de tomate", "Pasta con tomate frito", "Lentejas con chorizo", "Macarrones con queso", "Pollo con queso", "Solomillo al vino", "Yogur con proteína en polvo", "Macarrons i formatge", "Atún (en aceite)"]),
  "atun atun atun atun atun sardinas pescado gambas pasta lentejas pasta pollo filete yogur pasta atun"),
  caso("Salvo si la lleva dentro; y si delante no hay nada conocido, el nombre entero", () =>
    nombres(["Arroz con leche", "Café con leche", "Chocolate con leche", "Proteína en polvo", "Cacahuete en polvo", "Bol con arroz", "Cola de rape", "Colas de gambas", "Coca-Cola", "Cola cao"]),
  "yogur cafe chocolate polvo polvo arroz pescado gambas zumo polvo"),
  caso("Los plurales en catalán", () =>
    nombres(["Patates", "Galetes", "Torrades", "Cebes", "Pastanagues", "Cigrons", "Peres", "Salsitxes", "Hamburgueses", "Gambes", "Mandonguilles", "Amanides", "Albergínies", "Carxofes", "Mongetes tendres"]),
  "patata galletas tostada cebolla zanahoria garbanzos pera salchicha hamburguesa gambas picada ensalada calabacin verduras judiasVerdes"),
  caso("En euskera, con el artículo y en plural", () =>
    nombres(["Arrautzak", "Patatak", "Tomateak", "Sagarrak", "Makarroiak", "Txitxirioak", "Azenarioak", "Tipulak", "Piperrak", "Sardinak", "Bananak", "Platanoak", "Laranjak", "Udareak", "Mahatsak"]),
  "huevo patata tomate manzana pasta garbanzos zanahoria cebolla pimiento sardinas platano platano naranja pera uvas"),
  caso("Y lo demás del euskera y del gallego", () =>
    nombres(["Jogurtak", "Espinakak", "Txanpinoiak", "Zerealak", "Oilaskoa", "Olioa", "Ura", "Oliba-olioa", "Olibak", "Iogur", "Noces", "Améndoas", "Patacas", "Ovos", "Mexillóns"]),
  "yogur espinacas setas cerealesClaros pollo aceite agua aceite aceitunas yogur frutosSecos frutosSecos patata huevo gambas"),
  caso("«Tostadas» no siempre son tostadas, ni «fruits secs» es fruta", () =>
    nombres(["Ametlles torrades", "Almendras tostadas", "Pipas tostadas", "Tostadas", "Fruits secs", "Froitos secos", "Fruitu lehorrak", "Fruitu lehorra", "Fruta", "Froita"]),
  "frutosSecos frutosSecos semillas tostada frutosSecos frutosSecos frutosSecos frutosSecos fruta fruta"),
  caso("Palabras sueltas de cada idioma", () =>
    nombres(["Pan hamburguesa integral", "Patacas fritas", "Troita", "Albercocs", "Fideus", "Melokotoiak", "Txerrikia", "Berries", "Sweetcorn", "Bistec", "Mac and cheese"]),
  "bollo patatasFritas tortilla melon espaguetis melon filete arandanos maiz filete pasta"),
  caso("Solo palabras enteras: la panceta no es pan, ni un pastel, pasta", () => nombres(["Panceta", "Pastel", "Colines"]), "jamon galletas generico"),
  caso("El pavo de la carpeta de embutido son lonchas; la hamburguesa y la picada de ave, claras", () => [
    piezaDe({ name: "Pavo", categoria: "proteinas" }), piezaDe({ name: "Pavo", categoria: "embutido_fiambre" }), piezaDe({ name: "Hamburguesa de pavo" }), piezaDe({ name: "Hamburguesa" }), piezaDe({ name: "Carne picada de pollo" }),
  ].join(" "), "pollo fiambre hamburguesaClara hamburguesa picadaClara"),
  caso("Si el nombre no dice nada, la de su carpeta; sin carpeta, la neutra", () => ({
    carpetas: ["proteinas", "vegetales", "frutas", "lacteos"].map((categoria) => piezaDe({ name: "Xyz", categoria })).join(" "),
    sinNada: [piezaDe({ name: "Xyz" }), piezaDe({ name: "" }), piezaDe({}), piezaDe(null)].join(" "),
    existen: Object.values(PIEZA_DE_LA_CARPETA).filter((p) => !PIEZAS[p]).length,
  }), { carpetas: "filete verduras fruta yogur", sinNada: "generico generico generico generico", existen: 0 }),
];

// ---------- El tamaño ----------
// El arroz se dibuja con 34 de radio para 80 g. Crece la superficie: el doble de gramos, √2 de radio.
const casosDeTamano = [
  caso("El radio va con la raíz de los gramos, entre 0,6 y 1,6", () => [20, 28.8, 80, 125, 180, 400].map((g) => Math.round(escalaDe(g, 80) * 100) / 100).join(" "), "0.6 0.6 1 1.25 1.5 1.6"),
  caso("200 g de arroz se ven más grandes que 60 g", () => ({ con80: radio("arroz", ["f_arroz_basmati", 80]), con180: radio("arroz", ["f_arroz_basmati", 180]), con20: radio("arroz", ["f_arroz_basmati", 20]) }), { con80: 34, con180: 51, con20: 20.4 }),
  caso("Y también con el plato lleno: de 30 a 210 g, cada vez más grande", () => {
    const radios = [30, 60, 90, 120, 150, 180, 210].map((g) => radio("arroz", ["f_arroz_basmati", g], ["f_salmon", 200], ["f_ensalada", 150]));
    return radios.every((r, i) => !i || r > radios[i - 1]);
  }, true),
  caso("Cuando no caben, encogen todos lo mismo: la patata y el atún guardan la proporción", () => {
    const p = platoServido(con(["f_patata", 1000], ["f_atun", 400], ["f_pechuga_pollo", 600], ["f_ensalada", 600]));
    // Todos pasan del tope (1,6): quedan en la proporción de sus radios, 35 y 25.
    return Math.round((pieza(p, "patata").r / pieza(p, "atun").r) * 10) / 10;
  }, 1.4),
  caso("Los huevos se cuentan: 60 g, uno; 120, dos; 30, uno; y como mucho cinco", () => [60, 120, 30, 180, 900].map((g) => pieza(platoServido(con(["f_huevo", g])), "huevo").n).join(" "), "1 2 1 3 5"),
  caso("Sin gramos, la ración corriente; con 0 g, no hay", () => {
    const sin = (gramos) => radio("arroz", ["f_arroz_basmati", gramos]);
    return { sin: [sin(null), sin(undefined), sin(""), sin("patata")].join(" "), texto: sin("80"), cero: platoServido(con(["f_arroz_basmati", 0], ["f_salmon", -5])).piezas.length };
  }, { sin: "34 34 34 34", texto: 34, cero: 0 }),
  caso("Dos filas del mismo alimento son un solo montón, con la suma", () => {
    const p = platoServido(con(["f_arroz_basmati", 40], ["Arroz", 40]));
    return { piezas: p.piezas.length, r: p.piezas[0].r };
  }, { piezas: 1, r: 34 }),
];

// ---------- En qué se sirve ----------
const enQue = (nombre, ...pares) => platoServido(con(...pares), { nombre }).recipiente;
const casosDeRecipiente = [
  caso("Yogur, cereales y fruta, en bol; con jamón o con pan, en plato", () => [
    enQue("", ["f_yogur_prot", 200], ["f_cereales_cacao", 40], ["f_platano", 120]), enQue("", ["f_yogur_prot", 125]), enQue("", ["f_cereales_cacao", 40], ["Leche", 200]),
    enQue("", ["f_yogur_prot", 125], ["f_pan_molde", 60]), enQue("", ["f_manzana", 150]),
  ].join(" "), "bol bol bol llano llano"),
  caso("Los guisos y las cremas, en plato hondo; el puré con merluza es guarnición", () => [
    enQue("", ["Lentejas", 180], ["Chorizo", 30]), enQue("", ["f_pure_verduras", 250], ["f_aove", 5]), enQue("Estofado de la abuela", ["Ternera", 150], ["f_patata", 200]),
    enQue("", ["Ternera", 150], ["f_patata", 200]), enQue("", ["f_merluza", 150], ["f_pure_verduras", 200]), enQue("", ["f_garbanzos_cocidos", 75], ["f_ensalada", 150]),
  ].join(" "), "hondo hondo hondo llano llano llano"),
  caso("Yogur con miel o con mermelada, en bol", () => [["Miel", 20], ["Mermelada de fresa", 20]].map((x) => enQue("", ["f_yogur_prot", 125], x)).join(" "), "bol bol"),
  caso("El nombre solo manda si empieza por el guiso o lo dice: unas tostadas con jamón cocido no lo son", () => [
    enQue("Tostada con crema de cacahuete", ["f_pan_molde", 60], ["Crema de cacahuete", 20]), enQue("Tostadas con jamón cocido", ["f_pan_molde", 60], ["Jamón cocido", 40]),
    enQue("Ensalada con huevo cocido", ["f_ensalada", 150], ["f_huevo", 60]), enQue("Ensalada de lentejas", ["Lentejas", 150], ["f_tomate", 100]), enQue("Crema de cacahuete con plátano", ["Crema de cacahuete", 20], ["f_platano", 120]),
    enQue("Cocido madrileño", ["Ternera", 150]), enQue("Crema de calabaza", ["Ternera", 50]), enQue("Ternera guisada", ["Ternera", 150]), enQue("Chicken soup", ["f_pechuga_pollo", 100]), enQue("Las lentejas de mamá", ["Ternera", 50]),
  ].join(" "), "llano llano llano llano llano hondo hondo hondo hondo hondo"),
  caso("Un wrap al curry no va en caldo; un pollo al curry, sí", () => [enQue("Wrap de pollo al curry", ["Wrap", 60], ["f_pechuga_pollo", 100]), enQue("Pollo al curry", ["f_pechuga_pollo", 150], ["f_arroz_basmati", 80])].join(" "), "llano hondo"),
  caso("La proteína en polvo con leche va dentro del vaso", () => { const p = platoServido(con(["Leche", 250], ["Proteína en polvo", 30])); return `${p.recipiente} ${p.bebidas.length} ${p.encima.length}`; }, "vaso 1 0"),
  caso("El café, en taza; con tostadas, la taza en una esquina del plato", () => {
    const solo = platoServido(con(["f_cafe_leche", 200]));
    const desayuno = platoServido(con(["f_cafe_leche", 200], ["f_pan_molde", 60]));
    return { solo: solo.recipiente, enMedio: solo.bebidas[0].x === 0 && solo.bebidas[0].y === 0, zumo: enQue("", ["Zumo", 200]), desayuno: desayuno.recipiente, taza: desayuno.bebidas[0].pieza, arriba: desayuno.bebidas[0].y < -50, sobreElPlato: desayuno.piezas.length };
  }, { solo: "taza", enMedio: true, zumo: "vaso", desayuno: "llano", taza: "cafe", arriba: true, sobreElPlato: 1 }),
  caso("El yogur llena el bol, y la crema, el plato hondo: no ocupan sitio", () => {
    const bol = platoServido(con(["f_yogur_prot", 125], ["f_platano", 120]));
    const crema = platoServido(con(["f_pure_verduras", 200], ["f_anacardos", 15]));
    return { bol: bol.fondo.pieza, r: bol.fondo.r, encima: bol.piezas.map((p) => p.pieza).join(" "), crema: crema.fondo.pieza, conLaCrema: crema.piezas.map((p) => p.pieza).join(" ") };
  }, { bol: "yogur", r: 58, encima: "platano", crema: "pure", conLaCrema: "anacardos" }),
  caso("Sin nada que servir, un plato vacío", () => [[], null, undefined, [null]].map((l) => { const p = platoServido(l); return `${p.recipiente}${p.piezas.length + p.encima.length + p.bebidas.length}`; }).join(" "), "llano0 llano0 llano0 llano0"),
];

// ---------- El sitio ----------
// Lo que una pieza se sale del centro, y cuánto se pisan dos (0, nada; 1, una encima de otra).
const alcance = (c) => Math.hypot(Math.abs(c.x) + c.largo, c.y) + c.r;
const sePisan = (a, b) => 1 - Math.hypot(Math.max(0, Math.abs(a.x - b.x) - a.largo - b.largo), a.y - b.y) / (a.r + b.r);
// Hasta dónde puede llegar algo en cada recipiente: el interior del llano mide 80 de radio, y el del hondo y el del bol, 71.
const LIMITE = { llano: 86, hondo: 72, bol: 72 };
// Comidas de dos a siete cosas, con pocos y con muchos gramos, recorriendo todo el catálogo.
function muchasComidas() {
  const comidas = [];
  for (let n = 2; n <= MAXIMO_EN_EL_PLATO; n++) {
    FOODS_SEED.forEach((_, i) => [1, 5, 11].forEach((paso) => [20, 100, 300].forEach((g) => {
      comidas.push(platoServido(Array.from({ length: n }, (__, k) => ({ alimento: FOODS_SEED[(i + k * paso) % FOODS_SEED.length], gramos: g * (1 + (k % 3) / 2) }))));
    })));
  }
  return comidas;
}

const casosDeSitio = [
  caso("Como en el boceto: el arroz a la izquierda, la ensalada a la derecha y el pollo delante", () => {
    const p = platoServido(con(...COMIDA));
    const [arroz, ensalada, pollo] = ["arroz", "ensalada", "pollo"].map((x) => pieza(p, x));
    return { izquierda: arroz.x < -10 && arroz.y < 0, derecha: ensalada.x > 10 && ensalada.y < 0, delante: pollo.y > 20, elUltimo: p.piezas.at(-1).pieza, encima: p.encima.map((x) => x.pieza).join(" ") };
  }, { izquierda: true, derecha: true, delante: true, elUltimo: "pollo", encima: "aceite" }),
  caso("Uno solo, en medio", () => { const [c] = platoServido(con(["f_pasta", 100])).piezas; return [c.x, c.y].join(" "); }, "0 0"),
  caso("El queso rallado cae sobre la pasta", () => { const p = platoServido(con(["f_pasta", 80], ["f_mozzarella", 30], ["f_atun", 100])); return pieza(p, "quesoRallado").x === pieza(p, "pasta").x && pieza(p, "quesoRallado").y === pieza(p, "pasta").y; }, true),
  caso("La misma comida sale siempre igual", () => new Set([1, 2, 3].map(() => JSON.stringify(platoServido(con(...COMIDA))))).size, 1),
  caso("En más de dos mil comidas, nada llega al borde del plato ni tapa a su vecino más de un cuarto", () => {
    const todas = muchasComidas();
    const seSale = todas.filter((p) => p.piezas.some((c) => !(alcance(c) < LIMITE[p.recipiente]))).length;
    const seTapa = todas.filter((p) => p.piezas.some((a, i) => p.piezas.slice(i + 1).some((b) => !(sePisan(a, b) < 0.27)))).length;
    return { bastantes: todas.length > 2000, seSale, seTapa };
  }, { bastantes: true, seSale: 0, seTapa: 0 }),
  caso("Tampoco en el bol y en el plato hondo", () => {
    const frutas = ["f_manzana", "f_platano", "f_naranja", "f_pera", "f_fresas", "f_uvas", "f_cereales_cacao", "f_anacardos", "f_choco85"];
    const verduras = ["Lentejas", "f_tomate", "f_cebolla", "f_pimiento", "f_patata", "Zanahoria", "Chorizo"];
    const platos = [20, 100, 300].flatMap((g) => [2, 4, 6].flatMap((n) => [
      ...frutas.map((_, i) => platoServido(con(["f_yogur_prot", 125], ...Array.from({ length: n }, (__, k) => [frutas[(i + k) % frutas.length], g])))),
      ...verduras.map((_, i) => platoServido(con(...Array.from({ length: n }, (__, k) => [verduras[(i + k) % verduras.length], g])), { nombre: "Guiso" })),
    ]));
    return { recipientes: [...new Set(platos.map((p) => p.recipiente))].join(" "), seSale: platos.filter((p) => p.piezas.some((c) => !(alcance(c) < LIMITE[p.recipiente]))).length };
  }, { recipientes: "bol hondo", seSale: 0 }),
  caso("Con demasiadas cosas salen las siete más grandes, y se dice cuántas faltan", () => {
    // Diez, todas con 80 g y sin nada que vaya por encima ni de beber: faltan tres.
    const p = platoServido(con(...["f_pechuga_pollo", "f_pasta", "f_ensalada", "f_tomate", "f_huevo", "f_jamon", "f_garbanzos_cocidos", "f_manzana", "f_pan_molde", "f_choco85"].map((x) => [x, 80])));
    return { piezas: p.piezas.length, sinSitio: p.sinSitio };
  }, { piezas: 7, sinSitio: 3 }),
];

// ---------- De una comida del menú ----------
const DATOS = {
  foods: [SEMILLA.f_pechuga_pollo, SEMILLA.f_arroz_basmati, SEMILLA.f_ensalada, SEMILLA.f_aove, SEMILLA.f_salmon, SEMILLA.f_choco85, SEMILLA.f_pan_molde, SEMILLA.f_jamon, { id: "len", name: "Lentejas", categoria: "legumbres", kcal: 100, prot: 9, fat: 1, carb: 20 }],
  ingredients: [
    { id: "1", name: "Pollo", category: "proteina", foodId: "f_pechuga_pollo", gramos: 150 },
    { id: "2", name: "Arroz", category: "carbo", foodId: "f_arroz_basmati", gramos: 80 },
    { id: "3", name: "Ensalada", category: "verdura", foodId: "f_ensalada", gramos: 150 },
    { id: "4", name: "Merluza", category: "proteina", foodId: "borrado", gramos: 150 },
    { id: "5", name: "Tostadas", category: "merienda", composicion: [{ id: "a", foodId: "f_pan_molde", gramos: 60 }, { id: "b", foodId: "f_jamon", gramos: 40 }, { id: "c", foodId: "borrado", gramos: 40 }] },
    { id: "6", name: "Potaje", category: "cerrado", composicion: [{ id: "d", foodId: "f_arroz_basmati", gramos: 30 }, { id: "e", foodId: "f_pechuga_pollo", gramos: 50 }] },
  ],
};
const MENU = { id: "h", mealType: "Comida", protein: "Pollo", carbo: "Arroz", verdura: "Ensalada", grasaExtra: { nombre: "Aceite", foodId: "f_aove", gramos: 10 } };
const lineas = (meal, opciones) => alimentosDeComida(DATOS, meal, opciones).map((x) => `${x.clave}:${piezaDe(x.alimento)}:${x.gramos === null ? "?" : Math.round(x.gramos)}${x.quitado ? ":quitado" : ""}`).join(" ");

const casosDeMenu = [
  caso("Los alimentos de una comida, con sus raciones y las claves de «Cambié algo»", () => lineas({ ...MENU, raciones: { carbo: 1.5 } }), "protein:pollo:150 carbo:arroz:120 verdura:ensalada:150 grasaExtra:aceite:10"),
  caso("Lo cambiado sale cambiado, lo que no se comió, marcado, y lo de más, al final", () =>
    lineas(MENU, { cambios: { protein: { foodId: "f_salmon", gramos: 180 }, verdura: { omitido: true } }, extras: [{ foodId: "f_choco85", gramos: 20 }, { foodId: "borrado", gramos: 5 }, null] }),
  "protein:salmon:180 carbo:arroz:80 verdura:ensalada:150:quitado grasaExtra:aceite:10 extra:0:chocolate:20"),
  caso("El arroz bajado a 0 no se sirve", () => { const p = platoDeComida(DATOS, { ...MENU, raciones: { carbo: 0 } }); return p.piezas.map((x) => x.pieza).sort().join(" "); }, "ensalada pollo"),
  caso("Un alimento borrado se dibuja por el nombre que dejó; una verdura sin alimento, también", () => lineas({ id: "h", mealType: "Cena", protein: "Merluza", verdura: "Brócoli al vapor" }), "protein:pescado:? verdura:brocoli:?"),
  caso("Y si el nombre no dice nada, por su hueco del menú", () => lineas({ id: "h", mealType: "Cena", verdura: "Lo de siempre" }), "verdura:verduras:?"),
  caso("Un plato compuesto se abre en lo que lleva, menos lo que ya no está", () => lineas({ id: "h", mealType: "Merienda", item: "Tostadas" }), "item:0:tostada:60 item:1:jamon:40"),
  caso("El nombre del plato cuenta: un potaje va en plato hondo", () => platoDeComida(DATOS, { id: "h", mealType: "Comida", closedDish: "Potaje" }).recipiente, "hondo"),
  caso("Lo que no se comió conserva su sitio: el resto del plato no se mueve", () => {
    const antes = platoDeComida(DATOS, MENU);
    const despues = platoDeComida(DATOS, MENU, { cambios: { verdura: { omitido: true } } });
    const sitios = (p) => p.piezas.map((x) => `${x.pieza}${x.x},${x.y},${x.r}`).join(" ");
    return { igual: sitios(antes) === sitios(despues), quitada: pieza(despues, "ensalada").quitado };
  }, { igual: true, quitada: true }),
  caso("Con dos panes, quitar uno encoge el montón en su sitio y no mueve lo demás", () => {
    // De 90 g de pan a 60: de tres rebanadas a dos.
    const panes = (quitado) => platoServido([...con(["Pan integral", 60]), ...con(["f_pan_molde", 30, quitado], ["f_jamon", 40])]);
    const [antes, despues] = [panes(false), panes(true)].map((p) => ({ pan: pieza(p, "tostada"), jamon: pieza(p, "jamon") }));
    return {
      n: `${antes.pan.n} ${despues.pan.n}`, mismoSitio: antes.pan.x === despues.pan.x && antes.pan.y === despues.pan.y, encoge: despues.pan.r < antes.pan.r, sinPuntos: !despues.pan.quitado,
      jamonIgual: JSON.stringify(antes.jamon) === JSON.stringify(despues.jamon), piezas: panes(true).piezas.length,
    };
  }, { n: "3 2", mismoSitio: true, encoge: true, sinPuntos: true, jamonIgual: true, piezas: 2 }),
  caso("Sin comida o sin datos, nada", () => alimentosDeComida(null, null).length + alimentosDeComida(DATOS, null).length, 0),
];

// ---------- Los dibujos ----------
// Se pintan de verdad, y se mira que no quede ningún número roto (un `NaN` en un dibujo no da error: la pieza desaparece).
const casosDeDibujo = ({ PlatoServido, DIBUJOS_SERVIDOS }) => {
  const h = React.createElement;
  const svg = (elemento) => pintar(elemento, (_, caja) => caja.innerHTML);
  const ROTO = /NaN|undefined|Infinity|null/;
  return [
    caso("Cada pieza tiene su dibujo, y no sobra ninguno", () => ({
      faltan: Object.keys(PIEZAS).filter((p) => !DIBUJOS_SERVIDOS[p]).join(" "), sobran: Object.keys(DIBUJOS_SERVIDOS).filter((p) => !PIEZAS[p]).join(" "),
    }), { faltan: "", sobran: "" }),
    caso("Ninguno se rompe, ni con poco ni con mucho", async () => {
      const rotos = [];
      for (const [clave, p] of Object.entries(PIEZAS)) {
        for (const [escala, n] of [[0.25, 1], [0.6, 1], [1, 2], [1.6, p.max]]) {
          const html = await svg(h("svg", null, DIBUJOS_SERVIDOS[clave]({ r: p.r * escala, largo: p.largo * escala, n })));
          if (html.length < 60 || ROTO.test(html)) rotos.push(`${clave}×${escala}`);
        }
      }
      return rotos.join(" ");
    }, ""),
    // Una forma sin `fill` sale negra, y React quita el atributo si el color no existe: no deja rastro en el texto. Las líneas
    // rectas no cuentan: no encierran nada que rellenar.
    caso("Ninguna forma se queda sin color", async () => {
      const sinColor = [];
      for (const [clave, p] of Object.entries(PIEZAS)) {
        const sobran = await pintar(h("svg", null, DIBUJOS_SERVIDOS[clave]({ r: p.r, largo: p.largo, n: p.max })), (_, caja) =>
          [...caja.querySelectorAll("path, circle, ellipse, rect, polygon")].filter((f) => !f.closest("[fill]") && !/^[MLHVl0-9\s,.-]+$/.test(f.getAttribute("d") || "x")).length);
        if (sobran) sinColor.push(clave);
      }
      return sinColor.join(" ");
    }, ""),
    caso("El plato entero: con lo que no se comió a puntos, y callado para el lector de pantalla salvo que se le dé una etiqueta", async () => {
      const normal = await svg(h(PlatoServido, { alimentos: con(...COMIDA), tamano: 58 }));
      const cambiado = await svg(h(PlatoServido, { alimentos: con(["f_salmon", 180], ["f_ensalada", 150, true]), etiqueta: "Tu comida" }));
      return {
        roto: ROTO.test(normal + cambiado), medida: /width="58"/.test(normal), callado: /aria-hidden="true"/.test(normal), sinPuntos: !/stroke-dasharray/.test(normal),
        puntos: /stroke-dasharray/.test(cambiado), leido: /role="img"/.test(cambiado) && /aria-label="Tu comida"/.test(cambiado),
      };
    }, { roto: false, medida: true, callado: true, sinPuntos: true, puntos: true, leido: true }),
  ];
};

export const gruposServido = (mod) => [
  { grupo: "Platos servidos: qué dibujo lleva cada alimento", casos: casosDePieza },
  { grupo: "Platos servidos: el tamaño según los gramos", casos: casosDeTamano },
  { grupo: "Platos servidos: en qué se sirve", casos: casosDeRecipiente },
  { grupo: "Platos servidos: el sitio de cada cosa", casos: casosDeSitio },
  { grupo: "Platos servidos: de una comida del menú", casos: casosDeMenu },
  { grupo: "Platos servidos: los dibujos", casos: casosDeDibujo(mod) },
];
