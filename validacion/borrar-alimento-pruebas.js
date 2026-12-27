// Casos de borrar un alimento que está en la composición de algún plato (logica/macros.js, «Un alimento dentro de los platos», y la operación
// `quitarAlimentoDePlatos` de logica/despensa-operaciones.js): quitarlo de ellos o cambiarlo por otro con las mismas calorías, y cómo se
// enseñan los platos a los que ya les falta uno. Los importa validacion/tests.js. No forma parte de la app.
// Los valores esperados se han calculado a mano a partir de las reglas, antes de ejecutar los casos.
//
// Por 100 g: pan 250 kcal, carne 200, pavo 125, queso 400, agua 0. La hamburguesa (plato cerrado) lleva 100 g de pan y 200 de carne:
// 250 + 400 = 650 kcal. El tartar (también cerrado), solo 50 g de carne. «Carne» es además un ingrediente suelto enlazado a la carne.
import { congelar } from "sincro-sellos";
import { aplicarOperacion } from "sincro-operaciones";
import { registroDeLaApp } from "sincro-registro";
import { CLAVE_DATOS, datosNuevos } from "datos-operaciones";
import { CLAVE_DESPENSA, opQuitarAlimentoConDespensa, opQuitarAlimentoDePlatos, opComprar } from "despensa-operaciones";
import { despensaVacia } from "despensa";
import { composedMacros, platosConAlimento, platoSinAlimento, gramosConLasMismasKcal, filasSinAlimento } from "macros";
import { mealExportParts, calcularListaCompra } from "comida-calculo";
import { calcularListaNeta } from "lista-compra-neta";
import { registroComida, totalesComidaReal, totalesDiaReal, cambiosEnSuSitio } from "comida-real";
import { comparar, T0, DIA } from "./sincro-pruebas.js";

const REG = registroDeLaApp();
const alimento = (id, name, kcal) => ({ id, name, kcal, prot: 10, fat: 5, carb: 5, categoria: "proteinas" });
const FOODS = [alimento("pan", "Pan", 250), alimento("carne", "Carne", 200), alimento("pavo", "Pavo", 125), alimento("queso", "Queso", 400), alimento("agua", "Agua", 0)];
const plato = (id, name, composicion) => ({ id, name, category: "cerrado", ruleType: "bloque_miembro", active: true, composicion });
const HAMBURGUESA = plato("ham", "Hamburguesa", [{ id: "f1", foodId: "pan", gramos: 100 }, { id: "f2", foodId: "carne", gramos: 200 }]);
const TARTAR = plato("tar", "Tartar", [{ id: "f3", foodId: "carne", gramos: 50 }]);
const SUELTO = { id: "ing", name: "Carne", category: "proteina", foodId: "carne", gramos: 150 };
const datos = (extra = {}) => congelar({ ...datosNuevos(), foods: FOODS, ingredients: [HAMBURGUESA, TARTAR, SUELTO], ...extra });

const filas = (p) => p.composicion.map((f) => `${f.id}:${f.foodId}:${f.gramos}`).join(" ");
const deId = (d, id) => d.ingredients.find((i) => i.id === id);
const resumen = (d) => `${filas(deId(d, "ham"))} | ${filas(deId(d, "tar"))} | ${deId(d, "ing").foodId || "sin enlazar"} | ${d.foods.map((f) => f.id).join(",")}`;
const ANTES = "f1:pan:100 f2:carne:200 | f3:carne:50 | carne | pan,carne,pavo,queso,agua";

// Aplica unas operaciones ([id, { nombre, args }, minuto]) una detrás de otra, como la pantalla y la transacción.
function aplicar(d, operaciones) {
  let estados = congelar({ [CLAVE_DATOS]: d, [CLAVE_DESPENSA]: despensaVacia() });
  const resultados = operaciones.map(([id, o, minuto]) => {
    const entrada = { id, op: o.nombre, args: o.args, creada: T0 + minuto * 60000, claves: REG.clavesDe({ op: o.nombre, args: o.args }), estado: "pendiente" };
    const r = aplicarOperacion(REG, congelar(entrada), estados, T0 + DIA);
    if (r.apartar) return `apartada:${r.apartar}`;
    estados = r.estados;
    return r.resultado;
  });
  return { d: estados[CLAVE_DATOS], despensa: estados[CLAVE_DESPENSA], resultados: resultados.join(",") };
}
const quitar = (por, id = "carne") => opQuitarAlimentoDePlatos(FOODS.find((f) => f.id === id), por);
const quitarSinMas = (id) => opQuitarAlimentoConDespensa(id);
const editarHamburguesa = (composicion) => ({ nombre: "editarIngrediente", args: { id: "ham", cambios: { composicion } } });

// Un menú con la hamburguesa, y el catálogo al que ya le falta la carne.
const MENU = [{ id: "h1", week: 1, day: "Lunes", mealType: "Comida", closedDish: "Hamburguesa" }, { id: "h2", week: 1, day: "Martes", mealType: "Comida", closedDish: "Tartar" }];
const sinCarne = () => datos({ foods: FOODS.filter((f) => f.id !== "carne") });

// Una hamburguesa con la carne en la primera fila: 400 kcal de carne y 250 de pan. `_g`: el menú lo puso el motor, así que se sabe qué proponía.
const CARNE_ANTES = { ...HAMBURGUESA, composicion: [HAMBURGUESA.composicion[1], HAMBURGUESA.composicion[0]] };
const CENA = { id: "h1", week: 1, day: "Lunes", mealType: "Comida", closedDish: "Hamburguesa", _g: [T0, "g"] };
// Marcada con unos cambios, y lo que se ve de ella (kcal y a qué fila va cada cambio) antes y después de aplicar una operación al catálogo.
function marcada(cambios, operacion, composicion = CARNE_ANTES.composicion) {
  const d = datos({ ingredients: [{ ...CARNE_ANTES, composicion }, TARTAR, SUELTO] });
  const registro = registroComida(d, CENA, cambios);
  const como = (x) => {
    const con = { ...x, comidasCompletadas: { "2026-11-20": { Comida: registro } } };
    const dia = totalesDiaReal(con, [CENA], 1, "Lunes", "2026-11-20");
    const kcal = totalesComidaReal(con, CENA).kcal;
    return `${kcal}${dia.kcal === kcal ? "" : ` (día ${dia.kcal})`} [${Object.keys(cambiosEnSuSitio(x, CENA, registro.cambios).cambios).join()}]`;
  };
  return `${como(d)} → ${como(aplicar(d, [["q", operacion, 1]]).d)}`;
}

export function gruposBorrarAlimento() {
  return [{
    grupo: "Borrar un alimento que está en algún plato",
    casos: [
      {
        nombre: "En qué platos está, y en cuáles es lo único que hay (los ingredientes sueltos no cuentan)",
        ejecutar: () => {
          const en = (id) => platosConAlimento(datos(), id).map((p) => `${p.plato.name}${p.unico ? " (único)" : ""}`).join(", ");
          return comparar({ carne: en("carne"), pan: en("pan"), queso: en("queso"), sinDatos: platosConAlimento(null, "carne").length }, { carne: "Hamburguesa, Tartar (único)", pan: "Hamburguesa", queso: "", sinDatos: 0 });
        },
      },
      {
        // 200 × 200 / 125 = 320; 1 × 125 / 400 = 0,3 → 1 como mínimo; sin kcal en uno de los dos, o sin gramos, los mismos.
        nombre: "Los gramos con las mismas calorías, al gramo",
        ejecutar: () => {
          const de = (a, b, g) => gramosConLasMismasKcal(FOODS.find((f) => f.id === a), FOODS.find((f) => f.id === b), g);
          return comparar(
            { pavo: de("carne", "pavo", 200), texto: de("carne", "pavo", "200"), minimo: de("pavo", "queso", 1), aAgua: de("carne", "agua", 200), deAgua: de("agua", "carne", 200), borrado: de("nada", "pavo", 200), sinGramos: de("carne", "pavo", undefined) },
            { pavo: 320, texto: 320, minimo: 1, aAgua: 200, deAgua: 200, borrado: 200, sinGramos: undefined }
          );
        },
      },
      {
        nombre: "Cambiarlo por otro: en todos los platos, con las mismas kcal y cada fila con su id",
        ejecutar: () => {
          const { d, resultados } = aplicar(datos(), [["q", quitar("pavo"), 1]]);
          return comparar(
            { resultados, queda: resumen(d), kcal: composedMacros(d, deId(d, "ham")).kcal },
            // Tartar: 50 × 200 / 125 = 80.
            { resultados: "aplicada", queda: "f1:pan:100 f2:pavo:320 | f3:pavo:80 | sin enlazar | pan,pavo,queso,agua", kcal: 650 }
          );
        },
      },
      {
        nombre: "Quitarlo de los platos: sale de la hamburguesa, y el plato que no lleva nada más se queda como está",
        ejecutar: () => {
          const { d, resultados } = aplicar(datos(), [["q", quitar(null), 1]]);
          return comparar(
            { resultados, queda: resumen(d), faltan: `${filasSinAlimento(d, deId(d, "ham"))},${filasSinAlimento(d, deId(d, "tar"))}` },
            { resultados: "aplicada", queda: "f1:pan:100 | f3:carne:50 | sin enlazar | pan,pavo,queso,agua", faltan: "0,1" }
          );
        },
      },
      {
        nombre: "Repetida no hace nada más; si el otro alimento ya no existe, se descarta y no se borra nada",
        ejecutar: () => {
          const dos = aplicar(datos(), [["q", quitar("pavo"), 1], ["q", quitar("pavo"), 1]]);
          const una = aplicar(datos(), [["q", quitar("pavo"), 1]]);
          const sin = aplicar(datos(), [["b", quitar(null, "pavo"), 1], ["q", quitar("pavo"), 2]]);
          return comparar(
            { dos: dos.resultados, igual: resumen(dos.d) === resumen(una.d), sin: sin.resultados, queda: resumen(sin.d) },
            { dos: "aplicada,hecha", igual: true, sin: "aplicada,descartada", queda: "f1:pan:100 f2:carne:200 | f3:carne:50 | carne | pan,carne,queso,agua" }
          );
        },
      },
      {
        // Lo que otro aparato cambió antes en la hamburguesa se conserva. Lo que cambie después, con la carne aún puesta, manda: falta uno.
        nombre: "Con el plato cambiado en otro aparato: antes, se conserva; después, manda y queda marcado que falta uno",
        ejecutar: () => {
          const conQueso = [...HAMBURGUESA.composicion, { id: "f9", foodId: "queso", gramos: 30 }];
          const antes = aplicar(datos(), [["e", editarHamburguesa(conQueso), 1], ["q", quitar("pavo"), 2]]).d;
          const despues = aplicar(datos(), [["q", quitar("pavo"), 1], ["e", editarHamburguesa(conQueso), 2]]).d;
          return comparar(
            { antes: filas(deId(antes, "ham")), despues: filas(deId(despues, "ham")), faltan: filasSinAlimento(despues, deId(despues, "ham")) },
            { antes: "f1:pan:100 f2:pavo:320 f9:queso:30", despues: "f1:pan:100 f2:carne:200 f9:queso:30", faltan: 1 }
          );
        },
      },
      {
        // Un cambio hecho sin conexión **antes** del borrado y que llega después manda igual: la composición va entera.
        nombre: "Con dos aparatos: un cambio del plato que llega tarde, o el sustituto borrado sin haber visto el cambio, dejan el plato marcado",
        ejecutar: () => {
          const tarde = aplicar(datos(), [["q", quitar("pavo"), 5], ["e", editarHamburguesa([...HAMBURGUESA.composicion]), 2]]).d;
          const sinVerlo = aplicar(datos(), [["q", quitar("pavo"), 1], ["b", quitarSinMas("pavo"), 2]]).d;
          const como = (d) => `${filas(deId(d, "ham"))}, ${["ham", "tar"].map((id) => filasSinAlimento(d, deId(d, id))).join("+")}`;
          return comparar({ tarde: como(tarde), sinVerlo: como(sinVerlo) }, { tarde: "f1:pan:100 f2:carne:200, 1+0", sinVerlo: "f1:pan:100 f2:pavo:320, 1+1" });
        },
      },
      {
        // El otro aparato lo borró sin tocar los platos. Las kcal de la carne ya no están en el catálogo: van en la operación (200 × 200 / 125 = 320).
        nombre: "Si otro aparato ya lo había borrado, los platos se arreglan igual, con los gramos aceptados: gane el borrado que gane",
        ejecutar: () => {
          const con = (minutoOtro, por) => { const { d, resultados } = aplicar(datos(), [["b", quitarSinMas("carne"), minutoOtro], ["q", quitar(por), 5], ["q", quitar(por), 5]]); return `${resultados} ${filas(deId(d, "ham"))} ${filas(deId(d, "tar"))}`; };
          const sinPavo = aplicar(datos(), [["b", quitarSinMas("carne"), 9], ["p", quitarSinMas("pavo"), 9], ["q", quitar("pavo"), 5]]);
          return comparar(
            { antes: con(1, "pavo"), despues: con(9, "pavo"), quitado: con(9, null), sinPavo: `${sinPavo.resultados} ${filas(deId(sinPavo.d, "ham"))}` },
            {
              antes: "aplicada,aplicada,hecha f1:pan:100 f2:pavo:320 f3:pavo:80", despues: "aplicada,aplicada,hecha f1:pan:100 f2:pavo:320 f3:pavo:80",
              quitado: "aplicada,aplicada,hecha f1:pan:100 f3:carne:50", sinPavo: "aplicada,aplicada,hecha f1:pan:100 f2:carne:200",
            }
          );
        },
      },
      {
        // Con el pan ya borrado, a la hamburguesa solo le queda la carne: quitarla la dejaría sin ninguna caloría.
        nombre: "Una fila de un alimento que ya no está no cuenta como otro alimento: la carne es lo único, y no se quita",
        ejecutar: () => {
          const d = datos({ foods: FOODS.filter((f) => f.id !== "pan") });
          return comparar(
            { unicos: platosConAlimento(d, "carne").map((p) => p.unico).join(), queda: filas(deId(aplicar(d, [["q", quitar(null), 1]]).d, "ham")) },
            { unicos: "true,true", queda: "f1:pan:100 f2:carne:200" }
          );
        },
      },
      {
        // Lo comido no cambia por borrar después un alimento. Pan por 60 g de queso: 400 de la carne + 240.
        nombre: "Una comida ya marcada con «Cambié algo» conserva sus calorías, y cada cambio sigue en su alimento",
        ejecutar: () => comparar(
          {
            sinCarne: marcada({ "closedDish:0": { omitido: true } }, quitar(null)),
            panPorQueso: marcada({ "closedDish:1": { foodId: "queso", gramos: 60 } }, quitar(null)),
            losDos: marcada({ "closedDish:0": { omitido: true }, "closedDish:1": { omitido: true } }, quitar(null)),
            porPavo: marcada({ "closedDish:0": { omitido: true } }, quitar("pavo")),
            otraCosa: marcada({ "closedDish:0": { omitido: true } }, quitar(null, "agua")),
          },
          {
            sinCarne: "250 [closedDish:0] → 250 []", panPorQueso: "640 [closedDish:1] → 640 [closedDish:0]", losDos: "0 [closedDish:0,closedDish:1] → 0 [closedDish:0]",
            porPavo: "250 [closedDish:0] → 250 []", otraCosa: "250 [closedDish:0] → 250 [closedDish:0]",
          }
        ),
      },
      {
        // El alimento borrado no es el que se cambió: ningún cambio se mueve de su sitio, y aun así lo comido no cambia. Con dos panes, al subir las
        // filas en la posición del cambio cae el otro. 400 de la carne, 250 del pan, 400 de 100 g de queso; 400 + 125 con los dos panes.
        nombre: "También si se borra otro alimento del plato, o el que se comió en su lugar",
        ejecutar: () => {
          const sinCarneEn = { "closedDish:0": { omitido: true } };
          const queso = { "closedDish:0": { foodId: "queso", gramos: 100 } };
          const dosPanes = [...CARNE_ANTES.composicion, { id: "f8", foodId: "pan", gramos: 50 }];
          const kcal = (x) => x.replace(/ \[[^\]]*\]/g, "");
          return comparar(
            {
              pan: kcal(marcada(sinCarneEn, quitar(null, "pan"))), quesoPan: kcal(marcada(queso, quitar(null, "pan"))), panPorAgua: kcal(marcada(sinCarneEn, quitar("agua", "pan"))),
              dosPanes: kcal(marcada({ "closedDish:1": { omitido: true } }, quitar(null), dosPanes)), elQueso: kcal(marcada(queso, quitarSinMas("queso"))),
            },
            { pan: "250 → 250", quesoPan: "650 → 650", panPorAgua: "250 → 250", dosPanes: "525 → 525", elQueso: "650 → 650" }
          );
        },
      },
      {
        // Sin la carne, 250 de pan. A la mitad después de marcarla, 125. Bajada a la mitad antes de marcarla, lo guardado son 125; y si luego se
        // sube a 1, 250. Sin saber las de entonces (null), se calcula. Sin `antes`, vale la posición.
        nombre: "Las raciones tocadas después de marcar siguen contando, y las de antes no; sin saber qué alimento había, manda la posición",
        ejecutar: () => {
          const d = datos({ ingredients: [CARNE_ANTES, TARTAR, SUELTO] });
          const registro = registroComida(d, CENA, { "closedDish:0": { omitido: true } });
          const kcal = (r, hueco, x = d) => totalesComidaReal({ ...x, comidasCompletadas: { "2026-11-20": { Comida: r } } }, hueco).kcal;
          const aMitad = { ...CENA, raciones: { closedDish: 0.5 }, _t: { closedDish: [T0 + 1, "r"] } };
          const deMitad = { ...registro, macros: { kcal: 125, prot: 5, fat: 2.5, carb: 2.5 }, raciones: { closedDish: { antes: 1, ahora: 0.5 } } };
          const sinPan = aplicar(d, [["q", quitar(null, "pan"), 1]]).d;
          const restablecida = { ...CENA, _t: { "*": [T0 + 2, "r"] } };
          const sinAntes = { "closedDish:0": { omitido: true, antes: null }, "closedDish:7": { omitido: true }, carbo: { omitido: true, antes: { foodId: "otro", gramos: 1 } } };
          return comparar(
            {
              mitad: kcal(registro, aMitad), yaEstaba: kcal(deMitad, aMitad, sinPan), subida: kcal(deMitad, { ...aMitad, raciones: { closedDish: 1 } }), restablecida: kcal(deMitad, restablecida),
              noSeSabe: kcal({ ...registro, raciones: null }, aMitad), noSeSabeSinTocar: kcal({ ...registro, raciones: null }, CENA, sinPan), restablecidaIgual: kcal(registro, restablecida),
              claves: Object.keys(cambiosEnSuSitio(d, CENA, sinAntes).cambios).join(), movidos: cambiosEnSuSitio(d, CENA, sinAntes).movidos, nada: JSON.stringify(cambiosEnSuSitio(d, CENA, null)) },
            { mitad: 125, yaEstaba: 125, subida: 250, restablecida: 250, noSeSabe: 125, noSeSabeSinTocar: 250, restablecidaIgual: 250, claves: "closedDish:0,closedDish:7,carbo", movidos: false, nada: '{"cambios":{},"movidos":false}' }
          );
        },
      },
      {
        nombre: "La operación de siempre no toca los platos, y cambiarlo por sí mismo no vale",
        ejecutar: () => {
          const vieja = aplicar(datos(), [["q", opQuitarAlimentoConDespensa("carne"), 1]]);
          const mal = aplicar(datos(), [["q", quitar("carne"), 1]]);
          return comparar(
            { vieja: `${vieja.resultados} ${resumen(vieja.d)}`, apartada: mal.resultados.startsWith("apartada"), intacto: resumen(mal.d) },
            { vieja: "aplicada f1:pan:100 f2:carne:200 | f3:carne:50 | sin enlazar | pan,pavo,queso,agua", apartada: true, intacto: ANTES }
          );
        },
      },
      {
        nombre: "Un plato que no lo lleva, o sin composición, se devuelve tal cual",
        ejecutar: () => comparar(
          { otro: platoSinAlimento(datos(), HAMBURGUESA, "queso", null) === HAMBURGUESA, suelto: platoSinAlimento(datos(), SUELTO, "carne", "pavo") === SUELTO, sinPlato: filasSinAlimento(datos(), null) },
          { otro: true, suelto: true, sinPlato: 0 }
        ),
      },
      {
        // Hamburguesa (200 g) y tartar (50 g) sin la carne: una sola fila de 250 g, que dice los dos.
        nombre: "Los platos a los que ya les falta uno: «Falta un alimento», nunca su id, en compartir y en las dos listas",
        ejecutar: () => {
          const d = sinCarne();
          const lista = (l, g) => l.map((x) => `${x.nombre}${g(x)}`).join(" | ");
          return comparar(
            {
              compartir: mealExportParts(d, MENU[0]).join(", "), ingles: mealExportParts(d, MENU[0], { conCantidades: false, idioma: "en" }).join(", "),
              compra: lista(calcularListaCompra(d, MENU, 1), (x) => ` ${x.gramos}`), compraIngles: lista(calcularListaCompra(d, MENU, 1, { conCantidades: false, idioma: "en" }), () => ""),
              neta: lista(calcularListaNeta(d, MENU, 1, despensaVacia()), (x) => ` ${x.comprar}`), netaIngles: lista(calcularListaNeta(d, MENU, 1, despensaVacia(), { idioma: "en" }), () => ""),
            },
            {
              compartir: "Pan (100g), Falta un alimento (200g)", ingles: "Pan, A food is missing",
              compra: "Falta un alimento (Hamburguesa, Tartar) 250 | Pan 100", compraIngles: "A food is missing (Hamburguesa, Tartar) | Pan",
              neta: "Falta un alimento (Hamburguesa, Tartar) 250 | Pan 100", netaIngles: "A food is missing (Hamburguesa, Tartar) | Pan",
            }
          );
        },
      },
      {
        nombre: "Tachar en la compra el alimento que falta no mete nada en la despensa, y la fila sigue ahí, tachada",
        ejecutar: () => {
          const d = sinCarne();
          const fila = calcularListaNeta(d, MENU, 1, despensaVacia())[0];
          const { despensa, resultados } = aplicar(d, [["c", opComprar(despensaVacia(), fila, null, { fecha: "2026-11-20" }), 1]]);
          const despues = calcularListaNeta(d, MENU, 1, despensa)[0];
          return comparar({ resultados, articulos: despensa.items.length, comprado: despues.comprado, comprar: despues.comprar }, { resultados: "aplicada", articulos: 0, comprado: true, comprar: 250 });
        },
      },
    ],
  }];
}
