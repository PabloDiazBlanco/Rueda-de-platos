// Casos de la fecha del menú (logica/menu-fechas.js, `ponerInicioMenu` y lo que manda la pantalla en logica/menu-operaciones.js, y «No la
// hice» con fecha en logica/comida-real.js; diseño, local/auditoria-2026-11/20-fecha-del-menu.md) y de la compra sin los días de antes
// (el 23, 23-compra-dias-anteriores.md). Los importa validacion/tests.js. No forma parte de la app.
// Los valores esperados se han calculado a mano, con un calendario, antes de ejecutar los casos: el 28-dic-2026 es lunes; el menú M
// empieza ese día, así que va del 28-dic al domingo 10-ene-2027. El 21-dic, el 4-ene y el 11-ene también son lunes.
import { aplicarOperacion } from "sincro-operaciones";
import { congelar } from "sincro-sellos";
import { registroDeLaApp } from "sincro-registro";
import { CLAVE_DATOS, datosNuevos } from "datos-operaciones";
import { DAYS } from "comun";
import { MENUS, CLAVES_MENUS, opGenerar, opRepetir, opInicio, hechoDesde, sePuedeRepetir, selloMaximoHistorial, migrarHistorial } from "menu-operaciones";
import {
  inicioValido, inicioDelMenu, entradaDelMenu, fechaConocida, fechaDelDia, fechaDelHueco, posicionEn, posicionDelDiaPedido, inicioPorDefecto, inicioAlGenerar, opcionesDeInicio, finDelMenu, inicioDeLoHecho,
  huecosDeLaCompra, diasDeLaCompra,
} from "menu-fechas";
import { registroComida, registroNoHecha, motivoSinHueco, fechaDeNoHecha, NO_COMI, OTRA_COSA } from "comida-real";
import { calcularListaNeta } from "lista-compra-neta";
import { calcularListaCompra } from "comida-calculo";
import { despensaVacia, menuEstaConfirmado } from "despensa";
import { construirExportacion } from "exportacion";
import { comparar, json, MIN, HORA, DIA, T0, crearMundo, crearNube, crearAparato, abrir, estadosCola, canon } from "./sincro-pruebas.js";

const D = CLAVE_DATOS;
const MK = MENUS.completo.menu;
const HK = MENUS.completo.historial;
const REG = registroDeLaApp();
const M = "2026-12-28";
const local = (...a) => new Date(...a).toISOString();

// El catálogo: 100 g de arroz por ración, 350 kcal.
const DATA = {
  foods: [{ id: "arroz", name: "Arroz", categoria: "carbohidratos", kcal: 350, prot: 7, fat: 1, carb: 78 }, { id: "aceite", name: "Aceite", categoria: "grasas", kcal: 900, prot: 0, fat: 100, carb: 0 }],
  ingredients: [
    { id: "i1", name: "Arroz", category: "carbo", foodId: "arroz", gramos: 100 },
    { id: "i2", name: "Bol", category: "cerrado", composicion: [{ foodId: "arroz", gramos: 100 }] },
    { id: "i3", name: "Tostadas", category: "desayuno", composicion: [{ foodId: "arroz", gramos: 50 }] },
    { id: "i4", name: "Garbanzos", category: "especial", foodId: "arroz", gramos: 100 },
  ],
  comidasCompletadas: {},
};
const cena = (id, week, day, extra = {}) => ({ id, week, day, mealType: "Cena", protein: null, carbo: "Arroz", verdura: null, closedDish: null, item: null, raciones: {}, ...extra });
// Las 14 cenas del menú: `<prefijo>1-Lunes` … `<prefijo>2-Domingo`.
const huecos = (prefijo = "m") => [1, 2].flatMap((s) => DAYS.map((d) => cena(`${prefijo}${s}-${d}`, s, d)));
const entrada = (id, slots, inicio, generatedAt = local(2026, 11, 27, 12)) => ({ id, generatedAt, ...(inicio === undefined ? {} : { inicio }), slots });
const historialM = (...generado) => [entrada("eM", huecos(), M, generado.length ? local(...generado) : undefined)];

export function gruposFechaDelMenu() {
  return [grupoFechas(), grupoGenerar(), grupoNoLaHice(), grupoOperaciones(), grupoPantalla(), grupoCompra(), grupoDosAparatos()];
}

function grupoFechas() {
  return {
    grupo: "La fecha del menú: qué día es cada comida y dónde se abre",
    casos: [
      {
        nombre: "Las fechas de un menú que empieza el 28-dic, cruzando el año",
        ejecutar: () => {
          const f = (s, d) => fechaDelHueco(M, { week: s, day: d });
          return comparar(
            { s1l: f(1, "Lunes"), s1j: f(1, "Jueves"), s1d: f(1, "Domingo"), s2l: f(2, "Lunes"), s2d: f(2, "Domingo"), fin: finDelMenu(M) },
            { s1l: "2026-12-28", s1j: "2026-12-31", s1d: "2027-01-03", s2l: "2027-01-04", s2d: "2027-01-10", fin: "2027-01-10" }
          );
        },
      },
      {
        // En España el reloj se adelanta el 28-mar-2027 y se atrasó el 25-oct-2026, los dos domingos.
        nombre: "El cambio de hora no mueve ningún día",
        ejecutar: () => comparar(
          { marzo: [fechaDelDia("2027-03-22", 1, "Domingo"), fechaDelDia("2027-03-22", 2, "Lunes")].join(), octubre: [fechaDelDia("2026-10-19", 1, "Domingo"), fechaDelDia("2026-10-19", 2, "Lunes")].join() },
          { marzo: "2027-03-28,2027-03-29", octubre: "2026-10-25,2026-10-26" }
        ),
      },
      {
        nombre: "Sin fecha, con una mala, o en una semana o un día que no existen: no se sabe",
        ejecutar: () => comparar(
          { sin: fechaDelDia(null, 1, "Lunes"), martes: fechaDelDia("2026-12-29", 1, "Lunes"), semana3: fechaDelDia(M, 3, "Lunes"), semana0: fechaDelDia(M, 0, "Lunes"), dia: fechaDelDia(M, 1, "Monday"), hueco: fechaDelHueco(M, null) },
          { sin: null, martes: null, semana3: null, semana0: null, dia: null, hueco: null }
        ),
      },
      {
        // El «30 de febrero» se lee como el 2 de marzo de 2026, que es lunes: hay que ver que, vuelta a escribir, no es la misma.
        nombre: "Solo vale un lunes de verdad, escrito AAAA-MM-DD",
        ejecutar: () => comparar(
          {
            lunes: inicioValido(M), falta: inicioValido(undefined), nulo: inicioValido(null), martes: inicioValido("2026-12-29"), domingo: inicioValido("2026-12-27"),
            febrero: inicioValido("2026-02-30"), numero: inicioValido(20261228), corta: inicioValido("2026-1-5"), conHora: inicioValido(M + "T00:00:00"), delante: inicioValido("x" + M), texto: inicioValido("2026-99-99"),
          },
          { lunes: true, falta: false, nulo: false, martes: false, domingo: false, febrero: false, numero: false, corta: false, conHora: false, delante: false, texto: false }
        ),
      },
      {
        nombre: "Dónde se abre: antes de empezar, cada semana, el último día y ya acabado",
        ejecutar: () => {
          const p = (hoy, i = M) => { const x = posicionEn(i, hoy); return `${x.estado}|${x.semana}|${x.dia}`; };
          return comparar(
            { d27: p("2026-12-27"), d28: p("2026-12-28"), d3: p("2027-01-03"), d4: p("2027-01-04"), d10: p("2027-01-10"), d11: p("2027-01-11"), sin: p("2027-01-06", null) },
            { d27: "antes|1|Lunes", d28: "dentro|1|Lunes", d3: "dentro|1|Domingo", d4: "dentro|2|Lunes", d10: "dentro|2|Domingo", d11: "despues|1|Lunes", sin: "sin|1|Miércoles" }
          );
        },
      },
      {
        nombre: "El día que pide un aviso: el de este menú, aunque aún no haya empezado; si no es suyo o no se sabe, ninguno",
        ejecutar: () => {
          const p = (fecha, i = M) => { const x = posicionDelDiaPedido(i, fecha); return x && Object.entries(x).join("|"); };
          return comparar(
            {
              primero: p("2026-12-28"), d3: p("2027-01-03"), d4: p("2027-01-04"), ultimo: p("2027-01-10"),
              vispera: p("2026-12-27"), despues: p("2027-01-11"), sinFecha: p("2026-12-28", null), sinPedir: p(undefined), nulo: p(null), vacio: p(""),
              noExiste: p("2026-12-32"), febrero: p("2027-02-30", "2027-02-22"), texto: p("2026-12-xx"), conHora: p("2026-12-28T10:00"),
            },
            {
              primero: "semana,1|dia,Lunes", d3: "semana,1|dia,Domingo", d4: "semana,2|dia,Lunes", ultimo: "semana,2|dia,Domingo",
              vispera: null, despues: null, sinFecha: null, sinPedir: null, nulo: null, vacio: null,
              noExiste: null, febrero: null, texto: null, conHora: null,
            }
          );
        },
      },
      {
        // Un menú que no está en su historial (lo escribió una copia de antes) no tiene la fecha del primero de la lista: es otro menú.
        nombre: "La fecha es la de su entrada del historial; si ninguna cuadra, no se sabe",
        ejecutar: () => {
          const h = [entrada("e2", huecos("z"), "2027-01-11"), ...historialM()];
          return comparar(
            {
              suya: inicioDelMenu(huecos(), h), entrada: entradaDelMenu(huecos(), h).id, otro: inicioDelMenu(huecos("q"), h), mala: inicioDelMenu(huecos(), [entrada("eM", huecos(), "2026-12-29")]),
              sin: inicioDelMenu(huecos(), [entrada("eM", huecos())]), nada: inicioDelMenu(null, null), rotas: inicioDelMenu(huecos(), [null, {}, { slots: [] }, { slots: [null] }]),
            },
            { suya: M, entrada: "eM", otro: null, mala: null, sin: null, nada: null, rotas: null }
          );
        },
      },
      {
        // Recién generado, si la foto del menú llega antes que la del historial, un instante no hay entrada. Mientras sea el mismo menú, vale lo
        // de antes (el mismo objeto: no se vuelve a pintar nada). Con otro menú, no.
        nombre: "El menú llega antes que su historial: la fecha del mismo menú no se pierde ni un instante",
        ejecutar: () => {
          const DEL_27 = local(2026, 11, 27, 12); // cuándo se generan las entradas de estos casos, si no se dice otra cosa
          const a = fechaConocida(null, huecos(), historialM());
          const sinEntrada = fechaConocida(a, huecos(), []);
          const otro = fechaConocida(a, huecos("z"), historialM());
          const cambiada = fechaConocida(a, huecos(), [entrada("eM", huecos(), "2027-01-04")]);
          // Otro menú con la misma fecha es otro (la pantalla vuelve a hoy), y uno sin fecha del que llega su entrada ya tiene dónde guardarla.
          const otroIgual = fechaConocida(a, huecos("z"), [entrada("eZ", huecos("z"), M)]);
          const llegaSinFecha = fechaConocida(fechaConocida(null, huecos(), []), huecos(), [entrada("eM", huecos())]);
          // Cuándo se generó también se recuerda y también se compara: si solo cambia eso, es otra fecha (la compra depende de ella).
          const otraHora = fechaConocida(a, huecos(), historialM(2026, 11, 30, 9));
          const sinHora = fechaConocida(null, huecos(), [entrada("eM", huecos(), M, null)]);
          // Llega la entrada de un menú sin ninguna de las dos fechas: aun así ya hay dónde guardarla, y eso también cuenta como un cambio.
          const llegaSinNada = fechaConocida(fechaConocida(null, huecos(), []), huecos(), [entrada("eM", huecos(), undefined, null)]);
          return comparar(
            { a: json(a), igual: fechaConocida(a, huecos(), historialM()) === a, sinEntrada: sinEntrada === a, otro: json(otro), cambiada: cambiada.inicio, sinMenu: json(fechaConocida(null, null, [])), otroIgual: json(otroIgual), llegaSinFecha: json(llegaSinFecha), otraHora: json(otraHora), sinHora: json(sinHora), llegaSinNada: json(llegaSinNada) },
            {
              a: json({ hueco: "m1-Lunes", hayEntrada: true, inicio: M, generatedAt: DEL_27 }), igual: true, sinEntrada: true, otro: json({ hueco: "z1-Lunes", hayEntrada: false, inicio: null, generatedAt: null }),
              cambiada: "2027-01-04", sinMenu: json({ hueco: null, hayEntrada: false, inicio: null, generatedAt: null }),
              otroIgual: json({ hueco: "z1-Lunes", hayEntrada: true, inicio: M, generatedAt: DEL_27 }), llegaSinFecha: json({ hueco: "m1-Lunes", hayEntrada: true, inicio: null, generatedAt: DEL_27 }),
              otraHora: json({ hueco: "m1-Lunes", hayEntrada: true, inicio: M, generatedAt: local(2026, 11, 30, 9) }), sinHora: json({ hueco: "m1-Lunes", hayEntrada: true, inicio: M, generatedAt: null }),
              llegaSinNada: json({ hueco: "m1-Lunes", hayEntrada: true, inicio: null, generatedAt: null }),
            }
          );
        },
      },
    ],
  };
}

function grupoGenerar() {
  return {
    grupo: "La fecha del menú: la que se pone al generar y las que se pueden elegir",
    casos: [
      {
        nombre: "Por defecto, de lunes a viernes esta semana; sábado y domingo, la que viene",
        ejecutar: () => comparar(
          { jue: inicioPorDefecto("2026-12-24"), vie: inicioPorDefecto("2026-12-25"), sab: inicioPorDefecto("2026-12-26"), dom: inicioPorDefecto("2026-12-27"), lun: inicioPorDefecto("2026-12-28") },
          { jue: "2026-12-21", vie: "2026-12-21", sab: "2026-12-28", dom: "2026-12-28", lun: "2026-12-28" }
        ),
      },
      {
        // El jueves 24. Se hereda si aún no ha empezado (el 28) o si es de hoy (el 14, puesto a mano). No si es de otro día, si pasa del lunes que
        // viene (el 4-ene: lo puso un reloj adelantado), si no tiene fecha o si no hay menú: entonces, la de por defecto, el 21.
        nombre: "«Generar otro menú» hereda la fecha del que aún no ha empezado o es de hoy, y nunca más allá del lunes que viene",
        ejecutar: () => {
          const con = (inicio, ...cuando) => inicioAlGenerar(huecos(), [entrada("eM", huecos(), inicio, local(...cuando))], "2026-12-24");
          return comparar(
            {
              noEmpezado: con(M, 2026, 11, 20, 9), deHoy: con("2026-12-14", 2026, 11, 24, 8), deOtroDia: con("2026-12-14", 2026, 11, 15, 8), lejos: con("2027-01-04", 2026, 11, 24, 8),
              sinFecha: con(undefined, 2026, 11, 24, 8), sinMenu: inicioAlGenerar(null, [], "2026-12-24"), sinHora: inicioAlGenerar(huecos(), [entrada("eM", huecos(), "2026-12-14", null)], "2026-12-24"),
            },
            { noEmpezado: M, deHoy: "2026-12-14", deOtroDia: "2026-12-21", lejos: "2026-12-21", sinFecha: "2026-12-21", sinMenu: "2026-12-21", sinHora: "2026-12-21" }
          );
        },
      },
      {
        // El martes 12-ene, con M acabado: el 11 y el 18 son otra vuelta (+14 y +21), el 4 corrige (+7). El miércoles 30-dic, con M en marcha:
        // el 28 es el suyo, el 21 (-7) y el 4 (+7) corrigen. El lunes, el de esta semana todavía «empieza».
        // Sin nada hecho, ninguno es otra vuelta. Corregido al 4-ene con lo hecho desde el 28: el 11 ya son 14 días y repite, como el 18.
        nombre: "¿En qué semana estás?: los tres lunes, cuál está puesto y cuáles son otra vuelta",
        ejecutar: () => {
          const ver = (inicio, hoy, puede = true, hecho = inicio) => opcionesDeInicio(inicio, hoy, puede, hecho).map((o) => `${o.clave}:${o.inicio}${o.repite ? ":repite" : ""}${o.elegida ? ":puesta" : ""}${o.empezado ? ":empezado" : ""}`).join(" ");
          return comparar(
            { acabado: ver(M, "2027-01-12"), sinPlatos: ver(M, "2027-01-12", false), enMarcha: ver(M, "2026-12-30"), lunes: ver(M, "2026-12-28", false), sinFecha: ver(null, "2026-12-30", false), sinHacer: ver(M, "2027-01-12", false, null), corregido: ver("2027-01-04", "2027-01-12", true, M) },
            {
              acabado: "semana1:2027-01-11:repite:empezado semana2:2027-01-04:empezado todavia:2027-01-18:repite", sinPlatos: "semana2:2027-01-04:empezado",
              enMarcha: "semana1:2026-12-28:puesta:empezado semana2:2026-12-21:empezado todavia:2027-01-04", lunes: "semana1:2026-12-28:puesta semana2:2026-12-21:empezado todavia:2027-01-04",
              sinFecha: "semana1:2026-12-28:empezado semana2:2026-12-21:empezado todavia:2027-01-04",
              sinHacer: "semana1:2027-01-11:empezado semana2:2027-01-04:empezado todavia:2027-01-18",
              corregido: "semana1:2027-01-11:repite:empezado semana2:2027-01-04:puesta:empezado todavia:2027-01-18:repite",
            }
          );
        },
      },
    ],
  };
}

function grupoNoLaHice() {
  const nombre = (f) => DAYS[(new Date(f + "T12:00:00").getDay() + 6) % 7];
  const hueco = (s, d) => huecos().find((h) => h.week === s && h.day === d);
  // Lo que pasa al abrir esa cena ese día: «sin enlace», o el día que marca, el hueco que guarda, para qué día era y, si no se sabe, por qué.
  const ver = (s, d, hoy, historial, anterior = null) => {
    const h = hueco(s, d);
    const fecha = fechaDeNoHecha(h, hoy, nombre, inicioDelMenu(huecos(), historial));
    if (!fecha) return "sin enlace";
    const opciones = { historial, fecha, hoy, anterior };
    const r = registroNoHecha(DATA, h, OTRA_COSA, opciones);
    return [fecha === hoy ? "hoy" : "ayer", r.slotId, r.fechaMenu, motivoSinHueco(DATA, h, opciones)].filter((x) => x !== undefined && x !== null).join("|");
  };
  const DEL_27 = historialM(2026, 11, 27, 12);
  return {
    grupo: "La fecha del menú: «Hecha» y «No la hice»",
    casos: [
      {
        nombre: "Un día del menú solo tiene una cena: la de su fecha, no la de la otra semana",
        ejecutar: () => comparar(
          { s1hoy: ver(1, "Jueves", "2026-12-31", DEL_27), s1ayer: ver(1, "Jueves", "2027-01-01", DEL_27), s2: ver(2, "Jueves", "2026-12-31", DEL_27), s2ayer: ver(2, "Jueves", "2027-01-08", DEL_27), primerDia: ver(2, "Lunes", "2026-12-28", DEL_27), ultimoDia: ver(1, "Domingo", "2027-01-10", DEL_27) },
          { s1hoy: "hoy|m1-Jueves|2026-12-31", s1ayer: "ayer|m1-Jueves|2026-12-31", s2: "sin enlace", s2ayer: "ayer|m2-Jueves|2027-01-07", primerDia: "sin enlace", ultimoDia: "sin enlace" }
        ),
      },
      {
        // Generado el miércoles 30 para la semana del 28: el martes, ese menú aún no existía. El de ayer mismo, no se sabe si antes o después.
        nombre: "Ayer, con un menú puesto hoy o ayer, no se sabe si ya se seguía",
        ejecutar: () => {
          const del30 = historialM(2026, 11, 30, 9);
          return comparar(
            { martes: ver(1, "Martes", "2026-12-30", del30), miercoles: ver(1, "Miércoles", "2026-12-30", del30), alDiaSiguiente: ver(1, "Miércoles", "2026-12-31", del30), despues: ver(1, "Jueves", "2027-01-01", del30) },
            { martes: "ayer|puestoDespues", miercoles: "hoy|m1-Miércoles|2026-12-30", alDiaSiguiente: "ayer|puestoDespues", despues: "ayer|m1-Jueves|2026-12-31" }
          );
        },
      },
      {
        // Los días de fuera del menú (el domingo 27 y el lunes 11): se guarda la respuesta desde cualquiera de las dos semanas, sin decir la comida.
        nombre: "Un día que no es del menú se puede contestar, sin inventar qué comida era",
        ejecutar: () => {
          const del26 = historialM(2026, 11, 26, 12);
          return comparar(
            {
              antes: ver(1, "Domingo", "2026-12-27", del26), suDomingo: ver(1, "Domingo", "2027-01-03", del26), lunes28: ver(1, "Lunes", "2026-12-28", DEL_27),
              ayer1: ver(1, "Domingo", "2026-12-28", DEL_27), ayer2: ver(2, "Domingo", "2026-12-28", DEL_27), ultimo: ver(2, "Domingo", "2027-01-11", DEL_27), elOtro: ver(1, "Domingo", "2027-01-11", DEL_27),
              acabado1: ver(1, "Lunes", "2027-01-11", DEL_27), acabado2: ver(2, "Lunes", "2027-01-11", DEL_27), otroDia: ver(1, "Martes", "2027-01-11", DEL_27),
            },
            {
              antes: "hoy|otroDia", suDomingo: "hoy|m1-Domingo|2027-01-03", lunes28: "hoy|m1-Lunes|2026-12-28", ayer1: "ayer|otroDia", ayer2: "ayer|otroDia",
              ultimo: "ayer|m2-Domingo|2027-01-10", elOtro: "sin enlace", acabado1: "hoy|otroDia", acabado2: "hoy|otroDia", otroDia: "sin enlace",
            }
          );
        },
      },
      {
        // Sin fecha, como siempre: el sábado de la semana en que se generó no se sabe, y entre semana vale la que se ve, sea cual sea la semana.
        nombre: "Un menú sin fecha sigue como estaba, con su motivo",
        ejecutar: () => {
          const sin = [entrada("eM", huecos(), undefined, local(2026, 11, 30, 9))];
          return comparar(
            { jueves1: ver(1, "Jueves", "2026-12-31", sin), jueves2: ver(2, "Jueves", "2026-12-31", sin), sabado: ver(1, "Sábado", "2027-01-02", sin), ayer: ver(1, "Martes", "2026-12-30", sin) },
            { jueves1: "hoy|m1-Jueves", jueves2: "hoy|m2-Jueves", sabado: "hoy|sinFecha", ayer: "ayer|sinFecha" }
          );
        },
      },
      {
        // Marcado el 31 en el jueves de la semana 1 con la fecha mal puesta. Al corregirla (empezó el 21), el 31 es el jueves de la semana 2: la
        // otra respuesta va a ese hueco. Lo de un menú anterior («viejo») se conserva, con su fecha. Y lo de la misma comida, con la de ahora.
        nombre: "Corregir una marca: manda la comida de ese día si lo marcado es otra del mismo menú; lo de un menú anterior se conserva",
        ejecutar: () => {
          const corregido = [entrada("eM", huecos(), "2026-12-21", local(2026, 11, 20, 12))];
          const de = (slotId, extra = {}) => ({ hecha: false, slotId, semana: 1, dia: "Jueves", fechaMenu: "2026-12-31", planificado: null, ...extra });
          // La misma comida, ayer, con el menú vuelto a poner hoy: ya no se sabría, pero lo guardado lo dice. Y sin fecha manda siempre lo guardado,
          // aunque esté abierta la de la otra semana (la pantalla se abre en la 1).
          const deHoy = [entrada("eM", huecos(), "2026-12-21", local(2027, 0, 1, 9))];
          const sinFecha = [entrada("eM", huecos(), undefined, local(2026, 11, 20, 12))];
          return comparar(
            {
              otra: ver(2, "Jueves", "2026-12-31", corregido, de("m1-Jueves")), viejo: ver(2, "Jueves", "2026-12-31", corregido, de("viejo", { fechaMenu: "2026-12-24" })), viejoSinFecha: ver(2, "Jueves", "2026-12-31", corregido, de("viejo", { fechaMenu: undefined })),
              misma: ver(2, "Jueves", "2026-12-31", corregido, de("m2-Jueves", { fechaMenu: "2027-01-07" })), sinHueco: ver(2, "Jueves", "2026-12-31", corregido, de(null)),
              ayerPuestoHoy: ver(2, "Jueves", "2027-01-01", deHoy, de("m2-Jueves")), sinFecha: ver(1, "Jueves", "2026-12-31", sinFecha, de("m2-Jueves", { semana: 2, fechaMenu: undefined })),
            },
            { otra: "hoy|m2-Jueves|2026-12-31", viejo: "hoy|viejo|2026-12-24", viejoSinFecha: "hoy|viejo", misma: "hoy|m2-Jueves|2026-12-31", sinHueco: "hoy|m2-Jueves|2026-12-31", ayerPuestoHoy: "ayer|m2-Jueves|2026-12-31", sinFecha: "hoy|m2-Jueves" }
          );
        },
      },
      {
        // El menú empieza el lunes 28 y el domingo 27 se dice «No comí»: ese día no es suyo y se guarda sin comida. Al corregir la fecha al 21, el 27
        // es el domingo de la semana 1: ya se sabría, pero lo guardado sigue sin contar. Si sigue sin saberse, el motivo de siempre. Una «Hecha» no
        // es una respuesta, y una respuesta con su semana ya dice cuál era.
        nombre: "Una respuesta guardada sin saber la comida lo dice aunque ahora ya se sepa, hasta que se quita y se pone otra vez",
        ejecutar: () => {
          const h = hueco(1, "Domingo");
          const opciones = (inicio, anterior = null) => ({ historial: [entrada("eM", huecos(), inicio, local(2026, 11, 20, 12))], fecha: "2026-12-27", hoy: "2026-12-27", anterior });
          const guardada = registroNoHecha(DATA, h, NO_COMI, opciones(M));
          const motivo = (inicio, anterior) => motivoSinHueco(DATA, h, opciones(inicio, anterior));
          const otraVez = registroNoHecha(DATA, h, NO_COMI, opciones("2026-12-21"));
          return comparar(
            {
              slotId: guardada.slotId, igual: motivo(M, guardada), corregida: motivo("2026-12-21", guardada), otra: motivo("2026-12-21", { ...guardada, otra: true }), hecha: motivo("2026-12-21", { hecha: true }),
              quitada: motivo("2026-12-21", null), otraVez: `${otraVez.slotId}|${motivo("2026-12-21", otraVez)}`, conSemana: motivo(M, { ...otraVez, dia: "Lunes" }),
            },
            { slotId: null, igual: "otroDia", corregida: "guardadaSinComida", otra: "guardadaSinComida", hecha: null, quitada: null, otraVez: "m1-Domingo|null", conSemana: null }
          );
        },
      },
      {
        // El martes 29 se cena lo del jueves 31: la marca lo dice. Sin fecha en el menú, el campo no está (no es null).
        nombre: "«Hecha» guarda para qué día era la comida, aunque se haga otro",
        ejecutar: () => {
          const con = registroComida(DATA, hueco(1, "Jueves"), null, DEL_27);
          const sin = registroComida(DATA, hueco(1, "Jueves"), null, [entrada("eM", huecos())]);
          const noComi = registroNoHecha(DATA, hueco(1, "Jueves"), NO_COMI, { historial: DEL_27, fecha: "2026-12-31", hoy: "2026-12-31" });
          return comparar(
            { con: canon(con), sin: "fechaMenu" in sin, noComi: canon(noComi) },
            {
              con: canon({ hecha: true, slotId: "m1-Jueves", semana: 1, dia: "Jueves", fechaMenu: "2026-12-31", macros: { kcal: 350, prot: 7, fat: 1, carb: 78 }, planificado: { kcal: 350, prot: 7, fat: 1, carb: 78 } }), sin: false,
              noComi: canon({ hecha: false, slotId: "m1-Jueves", semana: 1, dia: "Jueves", fechaMenu: "2026-12-31", macros: { kcal: 0, prot: 0, fat: 0, carb: 0 }, planificado: { kcal: 350, prot: 7, fat: 1, carb: 78 } }),
            }
          );
        },
      },
    ],
  };
}

// Una operación sobre los tres documentos, a `T0 + n` minutos.
const op = (id, nombre, args, n) => ({ id, op: nombre, args, creada: T0 + n * MIN });
const poner = (id, idEntrada, inicio, n) => op(id, "ponerInicioMenu", { menu: "completo", idEntrada, inicio }, n);
const gen = (id, ent, n) => op(id, "generarMenu", { menu: "completo", entrada: ent }, n);
const VACIO = () => congelar({ [MK]: null, [HK]: null, [D]: datosNuevos() });
function aplicar(estados, ...ops) {
  let e = estados;
  const resultados = ops.map((o) => { const r = aplicarOperacion(REG, o, e, T0 + DIA); if (r.apartar) return "apartada"; e = r.estados; return r.resultado; });
  return { e, r: resultados.join() };
}
const E1 = entrada("e1", huecos("a"), M);
const E2 = entrada("e2", huecos("b"), M);
const fechas = (h) => (h || []).map((e) => `${e.id}:${e.inicio || "-"}`).join();

function grupoOperaciones() {
  return {
    grupo: "La fecha del menú: la operación ponerInicioMenu",
    casos: [
      {
        nombre: "Pone la fecha y su sello; repetida o más vieja no hace nada, y una más nueva gana",
        ejecutar: () => {
          const { e, r } = aplicar(VACIO(), gen("g1", E1, 1), poner("i1", "e1", "2027-01-04", 5), poner("i1", "e1", "2027-01-04", 5), poner("i0", "e1", "2026-12-21", 3));
          const despues = aplicar(e, poner("i2", "e1", "2026-12-21", 6));
          return comparar(
            { r, fecha: fechas(e[HK]), sello: json(e[HK][0]._i), lo_demas: json([e[HK][0].id, e[HK][0].generatedAt, e[HK][0].slots.length]), nueva: `${despues.r}|${fechas(despues.e[HK])}`, menuIgual: despues.e[MK] === e[MK] },
            { r: "aplicada,aplicada,hecha,hecha", fecha: "e1:2027-01-04", sello: json([T0 + 5 * MIN, "i1"]), lo_demas: json(["e1", E1.generatedAt, 14]), nueva: "aplicada|e1:2026-12-21", menuIgual: true }
          );
        },
      },
      {
        // Cambiar e2 y deshacer hasta e1: el cambio de e2, si es de antes de deshacer, ya no hace falta (hecha); si es de después, otro aparato no
        // había visto que se deshizo (descartada, con aviso). Generar otro y deshacer: e1 vuelve con la fecha cambiada.
        nombre: "Deshacer trae la fecha que tenía cada menú, y cambiar la de uno ya deshecho avisa solo si se hizo después",
        ejecutar: () => {
          const { e, r } = aplicar(VACIO(), gen("g1", E1, 1), poner("i1", "e1", "2027-01-04", 2), gen("g2", E2, 3), op("d1", "deshacerMenu", { menu: "completo", idEntrada: "e2", idAnterior: "e1" }, 10));
          return comparar(
            { r, fecha: fechas(e[HK]), menu: e[MK][0].id, antes: aplicar(e, poner("ix", "e2", "2027-01-11", 9)).r, despues: aplicar(e, poner("iy", "e2", "2027-01-11", 11)).r },
            { r: "aplicada,aplicada,aplicada,aplicada", fecha: "e1:2027-01-04", menu: "a1-Lunes", antes: "hecha", despues: "descartada" }
          );
        },
      },
      {
        nombre: "Una fecha que no es un lunes, sin entrada o de un menú que no existe se aparta: no se guarda",
        ejecutar: () => {
          const { e } = aplicar(VACIO(), gen("g1", E1, 1));
          const mala = (args) => aplicar(e, op("x", "ponerInicioMenu", args, 5)).r;
          return comparar(
            { martes: mala({ menu: "completo", idEntrada: "e1", inicio: "2026-12-29" }), sinEntrada: mala({ menu: "completo", inicio: M }), otro: mala({ menu: "otro", idEntrada: "e1", inicio: M }), claves: REG.clavesDe(poner("x", "e1", M, 1)).join() },
            { martes: "apartada", sinEntrada: "apartada", otro: "apartada", claves: `${MK},${HK}` }
          );
        },
      },
      {
        // 5 min y 2 días por delante: la segunda es de un reloj disparatado y no cuenta. Sin ningún cambio de fecha, 0.
        nombre: "El reloj del motor ve los cambios de fecha del historial",
        ejecutar: () => comparar(
          {
            dos: selloMaximoHistorial([{ id: "a", _i: [T0 + 5 * MIN, "x"] }, { id: "b", _i: [T0 + 2 * DIA, "y"] }, { id: "c" }, null], T0) - T0,
            justo: selloMaximoHistorial([{ _i: [T0 + DIA, "x"] }], T0) - T0, ninguna: selloMaximoHistorial([E1], T0), vacio: selloMaximoHistorial(null, T0), registrada: CLAVES_MENUS[HK].selloMaximo([{ _i: [T0, "x"] }], T0) - T0,
          },
          { dos: 5 * MIN, justo: DIA, ninguna: 0, vacio: 0, registrada: 0 }
        ),
      },
      {
        nombre: "La descarga lleva la fecha del menú y de cada comida, sin la marca del motor; la migración no la toca",
        ejecutar: () => {
          const { e } = aplicar(VACIO(), gen("g1", E1, 1), poner("i1", "e1", "2027-01-04", 2));
          const hecha = registroComida(DATA, huecos("a")[3], null, e[HK]);
          const exp = construirExportacion({ ahora: T0, datos: { comidasCompletadas: { "2027-01-07": { Cena: hecha } } }, menus: { completo: { menu: e[MK], historial: e[HK] } } });
          const x = exp.menus.completo.historial[0];
          return comparar(
            { inicio: x.inicio, marca: "_i" in x, comida: exp.datos.comidasCompletadas["2027-01-07"].Cena.fechaMenu, version: exp.versionFormato, migrada: migrarHistorial(e[HK])[0] === e[HK][0] },
            { inicio: "2027-01-04", marca: false, comida: "2027-01-07", version: 4, migrada: true }
          );
        },
      },
    ],
  };
}

function grupoPantalla() {
  let n = 0;
  const nuevo = () => ({ id: "e9", generatedAt: "G9", idHueco: () => `n${++n}` });
  const que = (o) => (o ? `${o.nombre}:${o.args.inicio || o.args.entrada.inicio}` : "nada");
  return {
    grupo: "La fecha del menú: lo que manda la pantalla (cambiar la fecha o repetir)",
    casos: [
      {
        // M es del 28-dic, con su primera cena hecha ese día: el 4-ene son 7 días (corregir); el 11, 14, y el 18, 21 (otra vuelta: un menú
        // nuevo). Hacia atrás siempre es corregir.
        nombre: "Menos de 14 días mueve la fecha; 14 o más repite el menú",
        ejecutar: () => {
          const HECHA = { ...DATA, comidasCompletadas: { "2026-12-28": { Cena: { hecha: true, slotId: "m1-Lunes" } } } };
          const con = (inicio, h = historialM(), datos = HECHA) => que(opInicio("completo", huecos(), h, inicio, datos, nuevo()));
          return comparar(
            {
              mas7: con("2027-01-04"), mas14: con("2027-01-11"), mas21: con("2027-01-18"), menos7: con("2026-12-21"), igual: con(M), martes: con("2026-12-29"),
              sinFecha: con("2027-01-18", [entrada("eM", huecos())]), sinEntrada: con("2027-01-04", []), sinPlatos: con("2027-01-11", historialM(), { ...HECHA, ingredients: [] }), otroMenu: que(opInicio("otro", huecos(), historialM(), "2027-01-04", DATA, nuevo())),
              datos: json(opInicio("completo", huecos(), historialM(), "2027-01-04", DATA, nuevo()).args),
            },
            {
              mas7: "ponerInicioMenu:2027-01-04", mas14: "generarMenu:2027-01-11", mas21: "generarMenu:2027-01-18", menos7: "ponerInicioMenu:2026-12-21", igual: "nada", martes: "nada",
              sinFecha: "ponerInicioMenu:2027-01-18", sinEntrada: "nada", sinPlatos: "nada", otroMenu: "nada", datos: json({ menu: "completo", idEntrada: "eM", inicio: "2027-01-04" }),
            }
          );
        },
      },
      {
        // Las 14 cenas de M, hechas cada una en su día. El 12-ene: «Semana 2» (4-ene, +7) corrige y después «Semana 1» (11-ene, otros +7) está a
        // 14 días de lo hecho: repite. Sin nada hecho, el 11 y el 18 solo corrigen. Con M en marcha y la primera cena hecha el 28: «Semana 2» por
        // error (21-dic) y «Todavía no» (4-ene) son +14 de fecha, pero 7 desde lo hecho: corrige. El simple no marca comidas: cuenta su fecha.
        nombre: "Otra vuelta se cuenta desde lo que se hizo, no desde la última fecha puesta",
        ejecutar: () => {
          const marcas = (dias) => ({ ...DATA, comidasCompletadas: Object.fromEntries(huecos().slice(0, dias).map((h) => [fechaDelHueco(M, h), { Cena: { hecha: true, slotId: h.id } }])) });
          const pasar = (menu, desde, hasta, datos) => que(opInicio(menu, huecos(), [entrada("eM", huecos(), desde)], hasta, datos, nuevo()));
          return comparar(
            {
              paso1: pasar("completo", M, "2027-01-04", marcas(14)), paso2: pasar("completo", "2027-01-04", "2027-01-11", marcas(14)),
              sinHacer14: pasar("completo", M, "2027-01-11", DATA), sinHacer21: pasar("completo", M, "2027-01-18", DATA), sinDatos: pasar("completo", M, "2027-01-11", null),
              error1: pasar("completo", M, "2026-12-21", marcas(1)), error2: pasar("completo", "2026-12-21", "2027-01-04", marcas(1)),
              atras: pasar("completo", "2027-01-18", "2027-01-11", marcas(14)),
              simple7: pasar("simple", M, "2027-01-04", DATA), simple14: pasar("simple", M, "2027-01-11", DATA),
              desdeSimple: hechoDesde("simple", huecos(), "2027-01-04", marcas(14)), desdeCompleto: hechoDesde("completo", huecos(), "2027-01-04", marcas(14)),
            },
            {
              paso1: "ponerInicioMenu:2027-01-04", paso2: "generarMenu:2027-01-11", sinHacer14: "ponerInicioMenu:2027-01-11", sinHacer21: "ponerInicioMenu:2027-01-18", sinDatos: "ponerInicioMenu:2027-01-11",
              error1: "ponerInicioMenu:2026-12-21", error2: "ponerInicioMenu:2027-01-04", atras: "ponerInicioMenu:2027-01-11",
              simple7: "ponerInicioMenu:2027-01-04", simple14: "generarMenu:2027-01-11", desdeSimple: "2027-01-04", desdeCompleto: M,
            }
          );
        },
      },
      {
        // S1 jueves el 31-dic y S2 martes el 5-ene llevan al 28-dic. La cena del lunes 28 adelantada al domingo 27: por el día sería el 21, pero era
        // para el 28. S1 jueves marcado el 31 con la fecha una semana atrasada (para el 24): el 28, por el día. Sin `fechaMenu`, solo cuenta el día.
        // No cuentan: sin `slotId`, de otro menú, un `true` de antes ni un día vacío. «No comí» con su comida, sí.
        nombre: "Cuándo se empezó de verdad: el primer lunes que sale de las comidas marcadas de este menú",
        ejecutar: () => {
          const de = (comidas) => inicioDeLoHecho(huecos(), comidas);
          const m = (slotId, fechaMenu) => ({ Cena: { hecha: true, slotId, ...(fechaMenu ? { fechaMenu } : {}) } });
          return comparar(
            {
              s1: de({ "2026-12-31": m("m1-Jueves") }), s2: de({ "2027-01-05": m("m2-Martes") }), adelantada: de({ "2026-12-27": m("m1-Lunes", M) }), sinSaber: de({ "2026-12-27": m("m1-Lunes") }), atrasada: de({ "2026-12-31": m("m1-Jueves", "2026-12-24") }),
              primera: de({ "2027-01-14": m("m1-Jueves"), "2026-12-31": m("m1-Jueves") }), noComi: de({ "2026-12-31": { Cena: { hecha: false, slotId: "m1-Jueves" } } }),
              ninguna: de({ "2026-12-28": { Cena: { hecha: false, slotId: null } }, "2026-12-29": m("viejo"), "2026-12-30": { Cena: true, Comida: null }, "2026-12-31": null }), nada: de(null), sinMenu: inicioDeLoHecho(null, { "2026-12-31": m("m1-Jueves") }),
            },
            { s1: M, s2: M, adelantada: M, sinSaber: "2026-12-21", atrasada: M, primera: M, noComi: M, ninguna: null, nada: null, sinMenu: null }
          );
        },
      },
      {
        // Un menú de antes de tener fecha, usado sin generar otro: marcas del lunes 9-nov y del 28-dic. Con la fecha puesta por error en el
        // 21-dic, pasar al 28 corrige (el 9-nov es de otra vuelta: queda antes del 14-dic). Con la buena, el 11-ene sí es otra vuelta (28 + 14).
        // El borde, con la fecha en el 28-dic: lo del 21 (7 días antes) cuenta y lo del 14 (14 días antes), no.
        nombre: "Lo marcado en una vuelta anterior del mismo menú no convierte una corrección en un menú nuevo",
        ejecutar: () => {
          const el = (...fechasDe) => Object.fromEntries(fechasDe.map((f) => [f, { Cena: { hecha: true, slotId: "m1-Lunes" } }]));
          const pasar = (desde, hasta) => que(opInicio("completo", huecos(), [entrada("eM", huecos(), desde)], hasta, { ...DATA, comidasCompletadas: el("2026-11-09", M) }, nuevo()));
          return comparar(
            { corrige: pasar("2026-12-21", M), otraVuelta: pasar(M, "2027-01-11"), siete: inicioDeLoHecho(huecos(), el("2026-12-21", M), M), catorce: inicioDeLoHecho(huecos(), el("2026-12-14", M), M), soloVieja: inicioDeLoHecho(huecos(), el("2026-11-09"), M) },
            { corrige: `ponerInicioMenu:${M}`, otraVuelta: "generarMenu:2027-01-11", siete: "2026-12-21", catorce: M, soloVieja: null }
          );
        },
      },
      {
        nombre: "Repetir: ids nuevos y distintos, los mismos platos, las raciones que se ven y ninguna marca del motor",
        ejecutar: () => {
          const visto = huecos().map((h) => ({ ...h, raciones: { carbo: 1.5 }, _g: [1, "g"], _t: { carbo: [2, "x"] } }));
          n = 0;
          const e = opRepetir("completo", visto, DATA, { ...nuevo(), inicio: "2027-01-11" }).args.entrada;
          return comparar(
            { ids: new Set(e.slots.map((h) => h.id)).size, primero: canon(e.slots[0]), ultimo: `${e.slots[13].id}|${e.slots[13].week}|${e.slots[13].day}`, entrada: [e.id, e.generatedAt, e.inicio].join() },
            { ids: 14, primero: canon(cena("n1", 1, "Lunes", { raciones: { carbo: 1.5 } })), ultimo: "n14|2|Domingo", entrada: "e9,G9,2027-01-11" }
          );
        },
      },
      {
        // Tostadas solo está en desayuno: vale por su nombre, como en todo el menú. La grasa añadida va por el id de su alimento.
        nombre: "No se puede repetir si falta algún plato en el catálogo",
        ejecutar: () => {
          const con = (extra, datos = DATA) => sePuedeRepetir([cena("x", 1, "Lunes"), cena("y", 1, "Martes", { carbo: null, ...extra })], datos);
          return comparar(
            {
              todos: con({ closedDish: "Bol" }), item: con({ mealType: "Desayuno", item: "Tostadas" }), garbanzos: con({ garbanzos: true }), grasa: con({ grasaExtra: { nombre: "Aceite", foodId: "aceite", gramos: 5 } }), vacio: con({}),
              carbo: con({ carbo: "Quinoa" }), proteina: con({ protein: "Pavo" }), verdura: con({ verdura: "Kale" }), cerrado: con({ closedDish: "Pizza" }), sinItem: con({ mealType: "Desayuno", item: "Gofres" }),
              sinGarbanzos: con({ garbanzos: true }, { ...DATA, ingredients: DATA.ingredients.filter((i) => i.category !== "especial") }), sinGrasa: con({ grasaExtra: { nombre: "Mantequilla", foodId: "mantequilla", gramos: 5 } }),
              sinDatos: con({}, null), sinCatalogo: con({}, {}), sinMenu: sePuedeRepetir([], DATA), nada: opRepetir("completo", [cena("x", 1, "Lunes", { carbo: "Quinoa" })], DATA, nuevo()),
            },
            {
              todos: true, item: true, garbanzos: true, grasa: true, vacio: true, carbo: false, proteina: false, verdura: false, cerrado: false, sinItem: false,
              sinGarbanzos: false, sinGrasa: false, sinDatos: false, sinCatalogo: false, sinMenu: false, nada: null,
            }
          );
        },
      },
      {
        // 14 cenas de 100 g. Con todas hechas en la primera vuelta no se pide nada; el repetido, con sus ids, pide los 1400 g, como uno nuevo.
        nombre: "La compra después de repetir pide las 14 comidas aunque la primera vuelta esté hecha entera",
        ejecutar: () => {
          const consumos = Object.fromEntries(huecos().map((h) => [fechaDelHueco(M, h), { Cena: { slotId: h.id, items: [] } }]));
          const despensa = { ...despensaVacia(), consumos };
          const pide = (menu) => calcularListaNeta(DATA, menu, "todo", despensa).map((f) => `${f.nombre} ${f.comprar}`).join();
          return comparar({ laMisma: pide(huecos()), repetido: pide(opRepetir("completo", huecos(), DATA, { ...nuevo(), inicio: "2027-01-11" }).args.entrada.slots) }, { laMisma: "", repetido: "Arroz 1400" });
        },
      },
      {
        // Lo que se quita es lo de antes de **generar** el menú (grupo «La compra sin los días de antes del menú»), no lo que ha ido pasando
        // después: la cuenta no sabe qué día es hoy. 700 g por semana, 700 en casa y nada marcado. El ciclo entero pide 1400 y faltan 700. La
        // semana 2 sola pide 700 y hay 700: 0.
        nombre: "La compra no cambia al pasar los días: las comidas de después de generar el menú, sin marcar, siguen contando",
        ejecutar: () => {
          const despensa = { ...despensaVacia(), items: [{ id: "a", foodId: "arroz", zona: "despensa", gramos: 700 }] };
          const falta = (alcance) => calcularListaNeta(DATA, huecos(), alcance, despensa)[0].comprar;
          return comparar({ ciclo: falta("todo"), semana2: falta(2) }, { ciclo: 700, semana2: 0 });
        },
      },
      {
        nombre: "Generar lleva la fecha solo si es un lunes de verdad",
        ejecutar: () => {
          const e = (inicio) => { const x = opGenerar("completo", huecos(), { id: "e9", generatedAt: "G9", inicio }).args.entrada; return "inicio" in x ? x.inicio : "sin"; };
          return comparar({ con: e(M), martes: e("2026-12-29"), sin: e(undefined) }, { con: M, martes: "sin", sin: "sin" });
        },
      },
    ],
  };
}

// La compra sin los días de antes del menú (diseño 23). El menú J empieza el lunes 21-dic-2026 y se genera el jueves 24: quedan jueves,
// viernes, sábado y domingo (24 a 27) y la semana 2 entera (28-dic a 3-ene), que son 4 + 7 = 11 cenas de 100 g de arroz.
function grupoCompra() {
  const J = "2026-12-21";
  const DEL_24 = local(2026, 11, 24, 12);
  const fecha = (generatedAt = DEL_24, inicio = J) => ({ hueco: "m1-Lunes", hayEntrada: true, inicio, generatedAt });
  const casa = (gramos, extra = {}) => ({ ...despensaVacia(), items: gramos ? [{ id: "a", foodId: "arroz", zona: "despensa", gramos }] : [], ...extra });
  // Como lo hacen las dos pantallas: se filtra el menú y se pide la lista de siempre.
  const neta = (despensa, alcance, f, menu = huecos()) => {
    const fila = calcularListaNeta(DATA, huecosDeLaCompra(menu, f), alcance, despensa)[0];
    return fila ? [fila.necesito, fila.tengo, fila.comprar].join("|") : "nada";
  };
  const simple = (alcance, f, menu = huecos()) => calcularListaCompra(DATA, huecosDeLaCompra(menu, f), alcance).map((x) => `${x.nombre} ${x.gramos}`).join() || "nada";
  // Cuántas cenas quedan de cada semana.
  const quedan = (f) => [1, 2].map((s) => huecosDeLaCompra(huecos(), f).filter((h) => h.week === s).length).join("+");
  const dias = (f, alcance) => { const x = diasDeLaCompra(f, alcance); return x && [x.desde, x.hasta, x.recortada && "recortada", x.pasada && "pasada"].filter(Boolean).join(" "); };
  return {
    grupo: "La compra sin los días de antes del menú",
    casos: [
      {
        // El ejemplo del diseño: 200 g en casa. La semana 1 pedía 700 y faltaban 500; con 4 días pide 400 y faltan 200. La semana 2 sigue igual
        // (700, faltan 500) y el ciclo pasa de 1400 (faltan 1200) a 1100 (faltan 900). «Sin fecha» es lo de antes del cambio.
        nombre: "Generado un jueves, la semana 1 pide de jueves a domingo: 400 g, y con 200 en casa, comprar 200",
        ejecutar: () => {
          const con = (f) => [1, 2, "todo"].map((a) => neta(casa(200), a, f)).join(" ");
          return comparar({ antes: con(fecha(DEL_24, null)), ahora: con(fecha()) }, { antes: "700|200|500 700|200|500 1400|200|1200", ahora: "400|200|200 700|200|500 1100|200|900" });
        },
      },
      {
        // La misma cuenta en el Menú simple, que no resta lo de casa: 400, 700 y 1100 g (la pantalla no enseña los gramos). El lunes lleva además
        // aceite: un alimento que solo hacía falta un día ya pasado desaparece de la lista.
        nombre: "El Menú simple, con la misma regla; lo que solo hacía falta un día pasado no sale",
        ejecutar: () => {
          const conAceite = huecos().map((h) => (h.id === "m1-Lunes" ? { ...h, grasaExtra: { nombre: "Aceite", foodId: "aceite", gramos: 5 } } : h));
          const nombres = (f) => calcularListaCompra(DATA, huecosDeLaCompra(conAceite, f), 1, { conCantidades: false }).map((x) => x.nombre).join();
          return comparar(
            { s1: simple(1, fecha()), s2: simple(2, fecha()), todo: simple("todo", fecha()), nombres: nombres(fecha()), nombresAntes: nombres(fecha(DEL_24, null)) },
            { s1: "Arroz 400", s2: "Arroz 700", todo: "Arroz 1100", nombres: "Arroz", nombresAntes: "Aceite,Arroz" }
          );
        },
      },
      {
        // El límite aceptado (C5). El lunes compró 700 g y comió 300 antes de generar otro menú el jueves. Si los marcó, la despensa dice 400 y el
        // ciclo (1100) pide 700, que es lo que falta de verdad; la semana 1 (400) pide 0. Si no los marcó, dice 700 y pide 400: faltan 300.
        nombre: "Otro menú a mitad de semana: exacto para quien marcó lo que comió; a quien no, le pide de menos (límite aceptado)",
        ejecutar: () => {
          const pide = (gramos, f) => [1, 2, "todo"].map((a) => neta(casa(gramos), a, f).split("|")[2]).join();
          const antes = fecha(DEL_24, null);
          return comparar(
            { marcoAntes: pide(400, antes), marco: pide(400, fecha()), noMarcoAntes: pide(700, antes), noMarco: pide(700, fecha()) },
            { marcoAntes: "300,300,1000", marco: "0,300,700", noMarcoAntes: "0,0,700", noMarco: "0,0,400" }
          );
        },
      },
      {
        // Una cena del menú ya marcada (el jueves 24) no se cuenta, como siempre: 11 - 1 = 10 cenas, 1000 g. Las de después de generar que nadie ha
        // marcado siguen ahí: la regla no mira qué día es hoy.
        nombre: "Una comida ya marcada sigue sin contar, y las que se quedan sin marcar después de generar el menú siguen contando",
        ejecutar: () => comparar({ una: neta(casa(0, { consumos: { "2026-12-24": { Cena: { slotId: "m1-Jueves", items: [] } } } }), "todo", fecha()) }, { una: "1000|0|1000" }),
      },
      {
        // «Confirmado» mira el primer hueco del menú, que aquí es el del lunes 21, ya quitado: con el menú filtrado dejaría de estarlo y no se
        // podría tachar nada. Por eso useDespensa filtra solo la lista. El menú entero no se toca.
        nombre: "El menú sigue confirmado aunque su primer día ya no entre en la compra, y no se cambia",
        ejecutar: () => {
          const menu = huecos();
          const despensa = casa(0, { menuConfirmadoId: "m1-Lunes" });
          const compra = huecosDeLaCompra(menu, fecha());
          return comparar(
            { entero: menuEstaConfirmado(despensa, menu), filtrado: menuEstaConfirmado(despensa, compra), primero: compra[0].id, huecos: menu.length },
            { entero: true, filtrado: false, primero: "m1-Jueves", huecos: 14 }
          );
        },
      },
      {
        // El día de generarlo cuenta entero: el jueves a las 00:05 y a las 23:55 quedan los mismos 4 días. El martes 22 quedan 6; el domingo 27 (con
        // la semana corregida, que por defecto sería la siguiente), 1. El lunes 28, ninguno de la semana 1 y los 7 de la 2; el último día, 1.
        nombre: "Cuántos días quedan según cuándo se genera; el día de generarlo cuenta entero, también de noche",
        ejecutar: () => {
          const el = (...cuando) => quedan(fecha(local(...cuando)));
          return comparar(
            {
              lunes: el(2026, 11, 21, 23, 55), martes: el(2026, 11, 22, 8), pronto: el(2026, 11, 24, 0, 5), tarde: el(2026, 11, 24, 23, 55), domingo: el(2026, 11, 27, 20),
              semana2: el(2026, 11, 28, 0, 5), miercoles2: el(2026, 11, 30, 9), ultimo: el(2027, 0, 3, 23, 55),
            },
            { lunes: "7+7", martes: "6+7", pronto: "4+7", tarde: "4+7", domingo: "1+7", semana2: "0+7", miercoles2: "0+5", ultimo: "0+1" }
          );
        },
      },
      {
        // Sábado 26 para el lunes 28: nada que quitar. Corregido después el del jueves 24: a «voy por la semana 2» (el 14), se va la 1 y quedan 4
        // de la 2; a «todavía no» (el 28), todo. Sin una de las dos fechas, o con una que no se entiende, como siempre: todo.
        nombre: "Generado en fin de semana, con la semana corregida después o sin saber alguna de las dos fechas",
        ejecutar: () => comparar(
          {
            sabado: quedan(fecha(local(2026, 11, 26, 12), M)), semana2: quedan(fecha(DEL_24, "2026-12-14")), todavia: quedan(fecha(DEL_24, M)),
            sinInicio: quedan(fecha(DEL_24, null)), sinHora: quedan(fecha(null)), rota: quedan(fecha("ayer")), sinMenu: huecosDeLaCompra(null, fecha()),
          },
          { sabado: "7+7", semana2: "0+4", todavia: "7+7", sinInicio: "7+7", sinHora: "7+7", rota: "7+7", sinMenu: null }
        ),
      },
      {
        // El menú acaba el domingo 3-ene. Generado «el 4» o «el 20», el reloj estaba mal: todo. Generado el 3, su último día, sí se cree.
        nombre: "Un día de generar posterior al final del menú es de un reloj mal puesto: cuenta todo, en vez de dejar la compra vacía",
        ejecutar: () => comparar(
          { el3: quedan(fecha(local(2027, 0, 3, 12))), el4: quedan(fecha(local(2027, 0, 4, 0, 5))), el20: quedan(fecha(local(2027, 0, 20, 12))), pide: neta(casa(0), "todo", fecha(local(2027, 0, 20, 12))) },
          { el3: "0+1", el4: "7+7", el20: "7+7", pide: "1400|0|1400" }
        ),
      },
      {
        // Un hueco del que no se sabe el día (un día o una semana que no existen) no se puede dar por pasado: se pide.
        nombre: "Un hueco del que no se sabe el día se queda en la compra",
        ejecutar: () => comparar(
          { ids: huecosDeLaCompra([cena("a", 1, "Lunes"), cena("b", 1, "Monday"), cena("c", 3, "Lunes"), cena("d", 1, "Jueves")], fecha()).map((h) => h.id).join() },
          { ids: "b,c,d" }
        ),
      },
      {
        // Lo que dice debajo de los botones. La semana 1 empieza el 24 y se avisa; la 2, entera, sin aviso. «Voy por la semana 2» (el 14): la 1 es
        // toda de antes y enseña sus fechas de siempre, sin aviso; la 2 (21 a 27) y el ciclo empiezan el 24.
        nombre: "Las fechas de la lista empiezan en el primer día que cuenta; una semana entera de antes del menú conserva las suyas",
        ejecutar: () => {
          const tres = (f) => [1, 2, "todo"].map((a) => dias(f, a));
          return comparar(
            { jueves: json(tres(fecha())), semana2: json(tres(fecha(DEL_24, "2026-12-14"))), lunes: json(tres(fecha(local(2026, 11, 21, 9)))), sinInicio: json(tres(fecha(DEL_24, null))) },
            {
              jueves: json(["2026-12-24 2026-12-27 recortada", "2026-12-28 2027-01-03", "2026-12-24 2027-01-03 recortada"]),
              semana2: json(["2026-12-14 2026-12-20 pasada", "2026-12-24 2026-12-27 recortada", "2026-12-24 2026-12-27 recortada"]),
              lunes: json(["2026-12-21 2026-12-27", "2026-12-28 2027-01-03", "2026-12-21 2027-01-03"]),
              sinInicio: json([null, null, null]),
            }
          );
        },
      },
      {
        // Los dos bordes: generado el domingo 27, la semana 1 es solo ese día; el lunes 28, ya es toda de antes y la 2 no pierde nada.
        nombre: "Generado el último día de la semana 1 o el primero de la 2",
        ejecutar: () => {
          const con = (...cuando) => [1, 2].map((a) => dias(fecha(local(...cuando)), a)).join(", ");
          return comparar(
            { domingo: con(2026, 11, 27, 20), lunes: con(2026, 11, 28, 9), compra: [1, 2].map((a) => simple(a, fecha(local(2026, 11, 28, 9)))).join() },
            { domingo: "2026-12-27 2026-12-27 recortada, 2026-12-28 2027-01-03", lunes: "2026-12-21 2026-12-27 pasada, 2026-12-28 2027-01-03", compra: "nada,Arroz 700" }
          );
        },
      },
      {
        // Repetir el menú el jueves 7-ene (J acabó el 3) es generarlo ese día: el nuevo empieza el lunes 4 y no pide lunes, martes ni miércoles.
        nombre: "Repetir un menú cuenta desde el día en que se repite",
        ejecutar: () => {
          let n = 0;
          const e = opRepetir("completo", huecos(), DATA, { id: "e9", generatedAt: local(2027, 0, 7, 12), idHueco: () => `n${++n}`, inicio: inicioPorDefecto("2027-01-07") }).args.entrada;
          const f = fechaConocida(null, e.slots, [e]);
          return comparar({ dias: dias(f, 1), pide: neta(casa(0), 1, f, e.slots) }, { dias: "2027-01-07 2027-01-10 recortada", pide: "400|0|400" });
        },
      },
    ],
  };
}

function grupoDosAparatos() {
  async function dos() {
    const m = crearMundo();
    const nube = crearNube(m);
    nube.escribirACiegas(D, JSON.stringify(datosNuevos()));
    const A = crearAparato(m, nube, { nombre: "a" });
    const B = crearAparato(m, nube, { nombre: "b" });
    const claves = [D, MK, HK];
    const a = await abrir(m, A, { registro: REG }, claves);
    const b = await abrir(m, B, { registro: REG }, claves);
    const generar = async (p, e) => { p.motor.hacer("generarMenu", { menu: "completo", entrada: e }); await m.avanzar(10000); };
    const fecha = (p, idEntrada, inicio) => p.motor.hacer("ponerInicioMenu", { menu: "completo", idEntrada, inicio }).resultado;
    return { m, A, B, a, b, generar, fecha };
  }
  const visto = (p) => fechas(p.motor.valor(HK));
  return {
    grupo: "La fecha del menú: dos aparatos",
    casos: [
      {
        // A, sin conexión, la cambia dos veces: en la cola queda una. B la cambia después: gana la suya aunque llegue antes a la nube.
        nombre: "Sin conexión, dos cambios quedan en uno, y al volver gana el que se hizo más tarde",
        ejecutar: async () => {
          const { m, A, a, b, generar, fecha } = await dos();
          await generar(a, E1);
          A.desconectar();
          fecha(a, "e1", "2026-12-21"); await m.avanzar(2000);
          fecha(a, "e1", "2027-01-04"); await m.avanzar(2000);
          const cola = estadosCola(a);
          const enA = visto(a);
          fecha(b, "e1", "2026-12-14"); await m.avanzar(5000);
          A.conectar(); await m.avanzar(3 * MIN);
          return comparar({ cola, enA, a: visto(a), b: visto(b), colas: estadosCola(a) + estadosCola(b), avisos: a.avisos.length + b.avisos.length }, { cola: "ponerInicioMenu:pendiente", enA: "e1:2027-01-04", a: "e1:2026-12-14", b: "e1:2026-12-14", colas: "", avisos: 0 });
        },
      },
      {
        // Son dos entradas distintas del historial: ninguno de los dos cambios tapa al otro en la cola.
        nombre: "Sin conexión, los cambios de dos menús distintos no se juntan en uno",
        ejecutar: async () => {
          const { m, A, a, b, generar, fecha } = await dos();
          await generar(a, E1);
          await generar(a, E2);
          A.desconectar();
          fecha(a, "e1", "2026-12-21"); await m.avanzar(2000);
          fecha(a, "e2", "2027-01-04"); await m.avanzar(2000);
          const cola = estadosCola(a);
          A.conectar(); await m.avanzar(3 * MIN);
          return comparar({ cola, b: visto(b), colas: estadosCola(a) }, { cola: "ponerInicioMenu:pendiente,ponerInicioMenu:pendiente", b: "e2:2027-01-04,e1:2026-12-21", colas: "" });
        },
      },
      {
        // El reloj de B va 1 hora atrasado. Su cambio, hecho después de ver el de A, tiene que ganar.
        nombre: "Un aparato con el reloj atrasado puede corregir la fecha que puso el otro",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          nube.escribirACiegas(D, JSON.stringify(datosNuevos()));
          nube.escribirACiegas(HK, JSON.stringify([{ ...E1, _i: [T0, "otro"] }]));
          nube.escribirACiegas(MK, JSON.stringify(E1.slots));
          const b = await abrir(m, crearAparato(m, nube, { nombre: "b", desfase: -HORA }), { registro: REG }, [D, MK, HK]);
          const r = b.motor.hacer("ponerInicioMenu", { menu: "completo", idEntrada: "e1", inicio: "2027-01-04" }).resultado;
          await m.avanzar(10000);
          return comparar({ r, b: visto(b), nube: fechas(nube.doc(HK)) }, { r: "aplicada", b: "e1:2027-01-04", nube: "e1:2027-01-04" });
        },
      },
      {
        nombre: "Uno genera y el otro cambia la fecha del menú de antes: el nuevo no cambia; y cambiarla y deshacer seguido no deja nada pendiente",
        ejecutar: async () => {
          const { m, A, a, b, generar, fecha } = await dos();
          await generar(a, E1);
          A.desconectar();
          fecha(a, "e1", "2027-01-04"); await m.avanzar(2000);
          await generar(b, E2);
          A.conectar(); await m.avanzar(3 * MIN);
          const trasGenerar = visto(b);
          fecha(a, "e2", "2026-12-21");
          a.motor.hacer("deshacerMenu", { menu: "completo", idEntrada: "e2", idAnterior: "e1" });
          await m.avanzar(5 * MIN);
          return comparar({ trasGenerar, a: visto(a), b: visto(b), colas: estadosCola(a) + estadosCola(b), avisos: a.avisos.length + b.avisos.length }, { trasGenerar: "e2:2026-12-28,e1:2027-01-04", a: "e1:2027-01-04", b: "e1:2027-01-04", colas: "", avisos: 0 });
        },
      },
    ],
  };
}
