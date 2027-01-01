// Casos de «+ Comí algo más» y de qué comida es la de hoy (logica/comida-real.js, «Lo comido de más» y `esLaComidaDeHoy`): qué se guarda, qué se
// enseña, la despensa, la descarga y dos aparatos. Los importa validacion/tests.js. No forma parte de la app.
// Los valores esperados se han calculado a mano a partir de las reglas, antes de ejecutar los casos.
//
// El catálogo, por 100 g (kcal, proteína, grasa, carbohidrato): pollo 100, 20, 2, 0 · arroz 350, 7, 1, 78 · pan 250, 8, 2, 50 · brócoli 30, 3, 0, 4
// (verdura) · plátano 90, 1, 0, 20 (fruta) · chocolate 600, 7, 42, 46.
// La comida: 150 g de pollo (150, 30, 3, 0), 80 g de arroz (280, 5,6, 0,8, 62,4) y 200 g de brócoli, que no cuenta = 430, 35,6, 3,8 y 62,4 (MENU_TAL_CUAL).
import { aplicarOperacion } from "sincro-operaciones";
import { congelar } from "sincro-sellos";
import { registroDeLaApp } from "sincro-registro";
import { CLAVE_DATOS, datosNuevos } from "datos-operaciones";
import { claveMesComidas, datosConComidas, migrarMesComidas } from "comidas-meses";
import { despensaVacia } from "despensa";
import { CLAVE_DESPENSA, opComidaConDespensa } from "despensa-operaciones";
import { registroComida, tieneCambios, macrosDe, totalesComidaReal, totalesDiaReal, esLaComidaDeHoy } from "comida-real";
import { construirExportacion, filasComidasHechas, CABECERAS } from "exportacion";
import { comparar, HORA, crearMundo, crearNube, crearAparato, abrir, estadosCola, canon } from "./sincro-pruebas.js";

const D = CLAVE_DATOS;
const PK = CLAVE_DESPENSA;
const REG = registroDeLaApp();
const F = "2027-01-01"; // viernes
const KM = claveMesComidas("2027-01");

const DATA = {
  foods: [
    { id: "pollo", name: "Pollo", categoria: "proteinas", kcal: 100, prot: 20, fat: 2, carb: 0 },
    { id: "arroz", name: "Arroz", categoria: "carbohidratos", kcal: 350, prot: 7, fat: 1, carb: 78 },
    { id: "pan", name: "Pan", categoria: "panes", kcal: 250, prot: 8, fat: 2, carb: 50 },
    { id: "brocoli", name: "Brócoli", categoria: "vegetales", kcal: 30, prot: 3, fat: 0, carb: 4 },
    { id: "platano", name: "Plátano", categoria: "frutas", kcal: 90, prot: 1, fat: 0, carb: 20 },
    { id: "choco", name: "Chocolate", categoria: "otros", kcal: 600, prot: 7, fat: 42, carb: 46 },
  ],
  ingredients: [
    { id: "i1", name: "Pollo", category: "proteina", foodId: "pollo", gramos: 150 },
    { id: "i2", name: "Arroz", category: "carbo", foodId: "arroz", gramos: 80 },
    { id: "i3", name: "Brócoli", category: "verdura", foodId: "brocoli", gramos: 200 },
  ],
  comidasCompletadas: {},
};
const SIN_CHOCOLATE = { ...DATA, foods: DATA.foods.filter((f) => f.id !== "choco") };
const MENU_TAL_CUAL = { kcal: 430, prot: 35.6, fat: 3.8, carb: 62.4 };

const hueco = (extra = {}) => ({ id: "m1", week: 1, day: "Viernes", mealType: "Cena", protein: "Pollo", carbo: "Arroz", verdura: "Brócoli", ...extra });
const HISTORIAL = [{ id: "e1", generatedAt: new Date(2026, 11, 28, 10).toISOString(), slots: [hueco()] }];
const CHOCO_20 = { foodId: "choco", gramos: 20 }; // 120 kcal, 1,4, 8,4 y 9,2
const registrar = (extras, cambios = null, data = DATA) => registroComida(data, hueco(), cambios, HISTORIAL, extras);

export function gruposComiAlgoMas() {
  return [grupoRegistro(), grupoPantalla(), grupoComidaDeHoy(), grupoDespensa(), grupoDosAparatos()];
}

function grupoRegistro() {
  return {
    grupo: "«Comí algo más»: qué se guarda",
    casos: [
      {
        // Chocolate 20 g (120, 1,4, 8,4, 9,2) y plátano 120 g (108, 1,2, 0, 24): 430 + 228 = 658 · 38,2 · 12,2 · 95,6.
        nombre: "Solo algo de más: `macros` lo incluye, lo planificado no cambia y no hay `cambios`",
        ejecutar: () => {
          const r = registrar([CHOCO_20, { foodId: "platano", gramos: 120 }]);
          return comparar(
            { macros: canon(r.macros), planificado: canon(r.planificado), extras: canon(r.extras), cambios: "cambios" in r, tiene: tieneCambios(r), sabida: macrosDe(r) === r.macros },
            {
              macros: canon({ kcal: 658, prot: 38.2, fat: 12.2, carb: 95.6 }), planificado: canon(MENU_TAL_CUAL),
              extras: canon([CHOCO_20, { foodId: "platano", gramos: 120 }]), cambios: false, tiene: true, sabida: true,
            }
          );
        },
      },
      {
        // El del plato no cuenta; 100 g más, sí: 30, 3, 0 y 4.
        nombre: "La verdura de más suma siempre, aunque la del plato no cuente",
        ejecutar: () => comparar({ macros: canon(registrar([{ foodId: "brocoli", gramos: 100 }]).macros) }, { macros: canon({ kcal: 460, prot: 38.6, fat: 3.8, carb: 66.4 }) }),
      },
      {
        // Pan 60 g por el arroz (150, 4,8, 1,2, 30) y el chocolate: 150 + 150 + 120 = 420 · 30 + 4,8 + 1,4 = 36,2 · 3 + 1,2 + 8,4 = 12,6 · 39,2.
        nombre: "Un cambio y algo de más a la vez: cada uno en su campo",
        ejecutar: () => {
          const r = registrar([CHOCO_20], { carbo: { foodId: "pan", gramos: 60 } });
          return comparar(
            { macros: canon(r.macros), cambios: canon(r.cambios), extras: canon(r.extras) },
            {
              macros: canon({ kcal: 420, prot: 36.2, fat: 12.6, carb: 39.2 }),
              cambios: canon({ carbo: { foodId: "pan", gramos: 60, antes: { foodId: "arroz", gramos: 80 } } }), extras: canon([CHOCO_20]),
            }
          );
        },
      },
      {
        // 20 + 10 g: 180 kcal, 2,1, 12,6 y 13,8 → 610 · 37,7 · 16,4 · 76,2.
        nombre: "El mismo alimento dos veces son dos, y suman los dos",
        ejecutar: () => {
          const r = registrar([CHOCO_20, { foodId: "choco", gramos: 10 }]);
          return comparar({ macros: canon(r.macros), n: r.extras.length }, { macros: canon({ kcal: 610, prot: 37.7, fat: 16.4, carb: 76.2 }), n: 2 });
        },
      },
      {
        nombre: "Sin gramos, a 0 o de un alimento que no está en el catálogo no se guarda: queda igual que «Hecha»; 12,6 g son 13",
        ejecutar: () => {
          const nada = registrar([{ foodId: "choco", gramos: "" }, { foodId: "choco", gramos: 0 }, { foodId: "choco", gramos: 0.4 }, { foodId: "pan", gramos: -5 }, { foodId: "borrado", gramos: 50 }, null]);
          return comparar(
            { igual: canon(nada) === canon(registrar(null)), campo: "extras" in nada, tiene: tieneCambios(nada), redondeo: registrar([{ foodId: "choco", gramos: "12.6" }]).extras[0].gramos },
            { igual: true, campo: false, tiene: false, redondeo: 13 }
          );
        },
      },
      {
        nombre: "Volver a guardar lo ya guardado, sin tocar nada, da el mismo registro",
        ejecutar: () => {
          const r = registrar([CHOCO_20], { protein: { omitido: true } });
          return comparar({ igual: canon(registrar(r.extras, r.cambios)) === canon(r) }, { igual: true });
        },
      },
      {
        nombre: "«Con cambios»: los registros de antes, sin el campo, siguen igual; «No la hice» nunca",
        ejecutar: () => comparar(
          {
            antiguo: tieneCambios({ hecha: true }), nada: tieneCambios(null), suelto: tieneCambios(true), cambio: tieneCambios({ hecha: true, cambios: { carbo: { omitido: true } } }),
            vacios: tieneCambios({ hecha: true, cambios: {}, extras: [] }), noHecha: tieneCambios({ hecha: false, extras: [CHOCO_20] }),
          },
          { antiguo: false, nada: false, suelto: false, cambio: true, vacios: false, noHecha: false }
        ),
      },
      {
        nombre: "El documento del mes se lee con los extras tal cual, sin tocarlo ni subir su versión",
        ejecutar: () => {
          const mes = { version: 1, mes: "2027-01", comidasCompletadas: { [F]: { Cena: registrar([CHOCO_20]) } } };
          return comparar({ igual: canon(migrarMesComidas(mes, KM)) === canon(mes) }, { igual: true });
        },
      },
      {
        // `con_cambios` 1 también con solo extras. El alimento borrado, con su id. Un registro de antes, vacío.
        nombre: "comidas-hechas: `extras`, la última columna, dice qué fue de más y cuánto; vacía si no hubo",
        ejecutar: () => {
          const exp = construirExportacion({ ahora: 0, datos: { foods: SIN_CHOCOLATE.foods, comidasCompletadas: { [F]: {
            Desayuno: { hecha: true }, Comida: registrar(null), Cena: registrar([{ foodId: "platano", gramos: 120 }, CHOCO_20]),
          } } } });
          const filas = filasComidasHechas(exp);
          return comparar(
            { ultima: CABECERAS.comidasHechas.at(-1), ancho: filas.every((f) => f.length === CABECERAS.comidasHechas.length), extras: filas.map((f) => f.at(-1)).join("|"), conCambios: filas.map((f) => f[7]).join("|"), kcal: filas[2][3] },
            { ultima: "extras", ancho: true, extras: "||Plátano 120 g + choco 20 g", conCambios: "|0|1", kcal: 658 }
          );
        },
      },
    ],
  };
}

function grupoPantalla() {
  const ver = (registro, { data = DATA, meal = hueco() } = {}) => {
    const con = { ...data, comidasCompletadas: { [F]: { Cena: registro } } };
    const una = totalesComidaReal(con, meal);
    const dia = totalesDiaReal(con, [meal], 1, "Viernes", F);
    return `${Math.round(una.kcal)}|${una.cambiada}|${Math.round(dia.kcal)}|${dia.cambiadas}`;
  };
  return {
    grupo: "«Comí algo más»: lo que se ve en el menú",
    casos: [
      {
        nombre: "La comida sale «con cambios» y con sus kcal de verdad (430 + 120), y el día las suma",
        ejecutar: () => comparar({ con: ver(registrar([CHOCO_20])), sin: ver(registrar(null)) }, { con: "550|true|550|1", sin: "430|false|430|0" }),
      },
      {
        // El arroz bajado a media ración después de marcarla: 140 kcal menos, 410. Con el chocolate ya borrado no se puede volver a calcular
        // (daría 290, como si no se hubiera comido): valen las guardadas.
        nombre: "Con el alimento borrado del catálogo, las kcal guardadas; también si después se tocan las raciones",
        ejecutar: () => {
          const r = registrar([CHOCO_20]);
          const menosArroz = hueco({ raciones: { carbo: 0.5 }, _g: [1, "g"], _t: { carbo: [2, "x"] } });
          return comparar(
            { borrado: ver(r, { data: SIN_CHOCOLATE }), raciones: ver(r, { meal: menosArroz }), lasDos: ver(r, { data: SIN_CHOCOLATE, meal: menosArroz }) },
            { borrado: "550|true|550|1", raciones: "410|true|410|1", lasDos: "550|true|550|1" }
          );
        },
      },
      {
        // Un plato que ya no está en el catálogo y un hueco vacío suman 0 y no enseñan cifra; con 20 g de chocolate, 120 kcal, las que cuenta el día.
        nombre: "Un plato sin datos o un hueco vacío, con algo de más: sus kcal se enseñan; sin nada de más, no hay cifra",
        ejecutar: () => {
          const sinDatos = hueco({ protein: "Otro plato", carbo: null, verdura: null });
          const vacio = hueco({ protein: null, carbo: null, verdura: null });
          const cifra = (meal, extras) => {
            const con = { ...DATA, comidasCompletadas: { [F]: { Cena: registroComida(DATA, meal, null, HISTORIAL, extras) } } };
            const una = totalesComidaReal(con, meal);
            return `${una.conCifra}|${una.kcal}|${totalesDiaReal(con, [meal], 1, "Viernes", F).kcal}`;
          };
          return comparar(
            { sinDatos: cifra(sinDatos, [CHOCO_20]), vacio: cifra(vacio, [CHOCO_20]), nada: cifra(sinDatos, null) },
            { sinDatos: "true|120|120", vacio: "true|120|120", nada: "false|0|0" }
          );
        },
      },
    ],
  };
}

function grupoComidaDeHoy() {
  const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
  const diaSemana = (f) => DIAS[new Date(f + "T12:00:00").getDay()];
  // Los viernes de las dos semanas y el jueves de la primera.
  const ver = (hoy, inicio) => [hueco(), hueco({ week: 2 }), hueco({ day: "Jueves" })].map((h) => (esLaComidaDeHoy(h, hoy, diaSemana, inicio) ? "sí" : "no")).join(" ");
  return {
    grupo: "Qué comida es la de hoy (la única que se marca)",
    casos: [
      {
        // El menú empieza el lunes 28-dic-2026: el 1-ene es el viernes de la semana 1 y el 8-ene, el de la 2.
        nombre: "Con la fecha del menú, una sola de las dos semanas",
        ejecutar: () => comparar({ uno: ver("2027-01-01", "2026-12-28"), dos: ver("2027-01-08", "2026-12-28") }, { uno: "sí no no", dos: "no sí no" }),
      },
      {
        // El 25-dic es el viernes de antes de empezar y el 15-ene, el de después de acabar (acaba el domingo 10).
        nombre: "Con fecha, si aún no ha empezado o ya ha acabado, ninguna",
        ejecutar: () => comparar({ antes: ver("2026-12-25", "2026-12-28"), despues: ver("2027-01-15", "2026-12-28") }, { antes: "no no no", despues: "no no no" }),
      },
      {
        nombre: "Sin fecha, el día de la semana, en las dos",
        ejecutar: () => comparar({ viernes: ver("2027-01-01", null), jueves: ver("2026-12-31", null) }, { viernes: "sí sí no", jueves: "no no sí" }),
      },
    ],
  };
}

// ---------- La despensa ----------
// En casa: 500 g de arroz, 600 de pollo, 100 de chocolate y un plátano (la fruta va sin cantidad). La comida gasta 80 de arroz y 150 de pollo.
const enCasa = (extra = {}) => ({
  ...despensaVacia(), menuConfirmadoId: "m1",
  items: [
    { id: "a", foodId: "arroz", zona: "despensa", gramos: 500 }, { id: "p", foodId: "pollo", zona: "nevera", gramos: 600 },
    { id: "c", foodId: "choco", zona: "despensa", gramos: 100 }, { id: "f", foodId: "platano", zona: "despensa", tengo: true },
  ],
  ...extra,
});
const queda = (P) => P.items.map((i) => i.gramos ?? i.tengo).join("|");
const opDe = (comidas, P, registro) => opComidaConDespensa(
  { ...DATA, comidasCompletadas: comidas }, P, [hueco()], { fecha: F, tipo: "Cena", registro, meal: hueco(), cambios: (registro && registro.cambios) || null }
);

// Una persona que va marcando: lo que queda en casa después de cada registro (null: la desmarca).
function pasos(P, registros) {
  let e = { [D]: congelar(datosNuevos()), [PK]: congelar(P), [KM]: null };
  return registros.map((registro, i) => {
    const creada = Date.parse(`${F}T10:00:00Z`) + i * HORA;
    const o = opDe(datosConComidas(e[D], [e[KM]], creada).comidasCompletadas, e[PK], registro);
    if (!o) return "nada que mandar";
    e = aplicarOperacion(REG, congelar({ id: `o${i}`, op: o.nombre, args: o.args, creada, claves: REG.clavesDe({ op: o.nombre, args: o.args }), estado: "pendiente" }), e, creada).estados;
    return queda(e[PK]);
  }).join(" ");
}

function grupoDespensa() {
  return {
    grupo: "«Comí algo más» y la despensa",
    casos: [
      {
        // 20 g de chocolate y 50 de arroz de más: arroz 500 − 80 − 50 = 370. El plátano no lleva cantidad: sigue estando.
        nombre: "Descuenta lo de más, sumado a lo del plato si es lo mismo, y al desmarcar lo devuelve todo",
        ejecutar: () => comparar(
          { v: pasos(enCasa(), [registrar([CHOCO_20, { foodId: "arroz", gramos: 50 }, { foodId: "platano", gramos: 120 }]), null]) },
          { v: "370|450|80|true 500|600|100|true" }
        ),
      },
      {
        nombre: "De «Hecha» a algo de más, corregir los gramos y quitarlo; guardar lo mismo no manda nada",
        ejecutar: () => comparar(
          { v: pasos(enCasa(), [registrar(null), registrar([CHOCO_20]), registrar([{ foodId: "choco", gramos: 30 }]), registrar([{ foodId: "choco", gramos: 30 }]), registrar(null)]) },
          { v: "420|450|100|true 420|450|80|true 420|450|70|true nada que mandar 420|450|100|true" }
        ),
      },
      {
        nombre: "Con el menú sin confirmar no se descuenta, como siempre",
        ejecutar: () => comparar({ v: pasos(enCasa({ menuConfirmadoId: null }), [registrar([CHOCO_20])]) }, { v: "500|600|100|true" }),
      },
    ],
  };
}

function grupoDosAparatos() {
  return {
    grupo: "«Comí algo más» con dos aparatos",
    casos: [
      {
        // A apunta el chocolate; le llega a B. Sin conexión en A, B la vuelve a guardar sin los extras (lo que haría también una copia de la app
        // de antes, que no los conoce): gana lo último, entero, y el chocolate vuelve a casa. No se mezclan los dos registros.
        nombre: "Llega al otro entero; si este la vuelve a guardar sin ellos, se pierden en los dos y la despensa los devuelve",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          nube.escribirACiegas(D, JSON.stringify(datosNuevos()));
          nube.escribirACiegas(PK, JSON.stringify(enCasa()));
          const A = crearAparato(m, nube, { nombre: "a" });
          const a = await abrir(m, A, { registro: REG }, [D, PK]);
          const b = await abrir(m, crearAparato(m, nube, { nombre: "b" }), { registro: REG }, [D, PK]);
          for (const p of [a, b]) p.motor.usar(KM);
          await m.avanzar(1000);
          const marca = (p, registro) => {
            const o = opDe(datosConComidas(p.motor.valor(D), [p.motor.valor(KM)], m.ahora()).comidasCompletadas, p.motor.valor(PK), registro);
            p.motor.hacer(o.nombre, o.args);
          };
          const ver = () => [nube.doc.bind(nube), a.motor.valor.bind(a.motor), b.motor.valor.bind(b.motor)].map((de) => {
            const r = de(KM).comidasCompletadas[F].Cena;
            return `${r.macros.kcal} ${canon(r.extras || null)} ${queda(de(PK))}`;
          });
          marca(a, registrar([CHOCO_20]));
          await m.avanzar(10000);
          const primero = canon(ver());
          A.desconectar();
          marca(b, registrar(null));
          await m.avanzar(10000);
          A.conectar();
          await m.avanzar(10000);
          const con = `550 ${canon([CHOCO_20])} 420|450|80|true`;
          const sin = "430 null 420|450|100|true";
          return comparar({ primero, final: canon(ver()), colas: estadosCola(a) + estadosCola(b) }, { primero: canon([con, con, con]), final: canon([sin, sin, sin]), colas: "" });
        },
      },
    ],
  };
}
