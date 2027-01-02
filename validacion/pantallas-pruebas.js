// Casos de los cálculos que hacen falta desde que Compra, Informes y Perfil son pantallas (local/ideas/inicio-escritorio/diseno.md, §2.5):
// qué lista de la compra se abre y en qué semana, y las cuentas del mes de Informes. Los importa validacion/tests.js. No forma parte de la app.
// Los valores esperados se han calculado a mano antes de ejecutar los casos. Un calendario: el 28-dic-2026 es lunes, así que un menú que
// empieza ese día acaba el domingo 10-ene-2027.
import { destinoMenuDeHoy, menuEnUso } from "menu-en-uso";
import { semanaAlAbrir } from "menu-fechas";
import { sumarMeses } from "entreno-calculo";
import { comidasPorDiaDelMes } from "resumen-mensual";
import { comparar } from "./sincro-pruebas.js";

const caso = (nombre, obtener, esperado) => ({ nombre, ejecutar: () => comparar(obtener(), esperado) });

const menu = (generatedAt) => ({ menu: [{ id: "h1" }], fecha: { generatedAt } });
const ANTES = menu("2026-12-01T10:00:00.000Z");
const DESPUES = menu("2026-12-20T10:00:00.000Z");
const enTexto = ({ enUso, otro }) => `${enUso}/${otro}`;
const elige = (apuntado, completo, simple) => enTexto(menuEnUso({ apuntado, completo, simple }));

function grupoMenuEnUso() {
  return {
    grupo: "Compra: qué lista se abre",
    casos: [
      caso("Con los dos menús, manda el último que se ha usado en este aparato, aunque sea el que se generó antes", () => ({
        completo: elige("completo", ANTES, DESPUES), simple: elige("simple", DESPUES, ANTES),
      }), { completo: "completo/simple", simple: "simple/completo" }),
      caso("Sin nada apuntado (un aparato nuevo), el que se generó el último; y si empatan, el completo", () => ({
        completo: elige(null, DESPUES, ANTES), simple: elige(null, ANTES, DESPUES), empate: elige(null, ANTES, ANTES), raro: elige("otro", ANTES, DESPUES),
      }), { completo: "completo/simple", simple: "simple/completo", empate: "completo/simple", raro: "simple/completo" }),
      caso("Un menú del que no se sabe cuándo se generó cuenta como el más antiguo", () => ({
        sinFecha: elige(null, { menu: [{ id: "h1" }], fecha: null }, ANTES), ilegible: elige(null, menu("ayer"), ANTES), ninguno: elige(null, menu(undefined), menu(undefined)),
      }), { sinFecha: "simple/completo", ilegible: "simple/completo", ninguno: "completo/simple" }),
      caso("Si solo hay uno, ese, aunque el apuntado sea el otro, y no se ofrece ninguno más", () => ({
        completo: elige("simple", ANTES, { menu: null, fecha: null }), simple: elige("completo", { menu: [], fecha: null }, ANTES),
        apuntado: elige("simple", undefined, ANTES),
      }), { completo: "completo/null", simple: "simple/null", apuntado: "simple/null" }),
      caso("Sin ningún menú, ninguna lista", () => ({
        apuntado: elige("completo", { menu: null, fecha: null }, { menu: [], fecha: null }), nada: elige(null, undefined, undefined),
      }), { apuntado: "null/null", nada: "null/null" }),
      caso("«Menús» y «Menú de hoy» abren la pantalla del menú en uso; sin ninguno, la última que se abrió o la del completo", () => ({
        completo: destinoMenuDeHoy({ apuntado: "completo", completo: ANTES, simple: DESPUES }), simple: destinoMenuDeHoy({ apuntado: "simple", completo: DESPUES, simple: ANTES }),
        soloSimple: destinoMenuDeHoy({ apuntado: "completo", completo: null, simple: ANTES }), ninguno: destinoMenuDeHoy({ apuntado: "simple", completo: null, simple: null }), nuevo: destinoMenuDeHoy({ apuntado: null, completo: null, simple: null }),
      }), { completo: "menu", simple: "menu-simple", soloSimple: "menu-simple", ninguno: "menu-simple", nuevo: "menu" }),
      // El menú empieza el lunes 28-dic: la semana 1 acaba el 3-ene y la 2 empieza el 4-ene. Acabado (desde el 11-ene) o sin fecha, la que se eligió.
      caso("En qué semana se abre: la que toca hoy; acabado o sin fecha, la última que se eligió", () => ({
        antes: semanaAlAbrir("2026-12-28", "2026-12-26", 2), primera: semanaAlAbrir("2026-12-28", "2027-01-03", 2), segunda: semanaAlAbrir("2026-12-28", "2027-01-04", 1),
        ultimo: semanaAlAbrir("2026-12-28", "2027-01-10", 1), acabado: semanaAlAbrir("2026-12-28", "2027-01-11", 2), sinFecha: semanaAlAbrir(null, "2027-01-04", 2),
      }), { antes: 1, primera: 1, segunda: 2, ultimo: 2, acabado: 2, sinFecha: 2 }),
    ],
  };
}

function grupoInformes() {
  // Dos comidas al día (Comida y Cena). El 5 de febrero de 2026 es «hoy».
  const hoy = new Date(2026, 1, 5, 12);
  const febrero = (comidasCompletadas, repartoComidas = { Comida: 0.5, Cena: 0.5 }) =>
    comidasPorDiaDelMes({ perfil: { repartoComidas }, comidasCompletadas }, "2026-02", hoy);
  const valores = (dias, n) => dias.slice(0, n).map((d) => String(d.valor)).join(" ");
  return {
    grupo: "Informes: las cuentas del mes",
    casos: [
      caso("Sumar y restar meses, también cruzando el año", () => ({
        siguiente: sumarMeses("2026-12", 1), anterior: sumarMeses("2026-01", -1), unAnio: sumarMeses("2026-03", -12), igual: sumarMeses("2026-09", 0),
      }), { siguiente: "2027-01", anterior: "2025-12", unAnio: "2025-03", igual: "2026-09" }),
      caso("La gráfica de las comidas: un día por cada uno del mes, y los que no han llegado, sin dato (no 0)", () => {
        const dias = febrero({});
        return { cuantos: dias.length, primero: dias[0].fecha, ultimo: dias[27].fecha, valores: valores(dias, 7) };
      }, { cuantos: 28, primero: "2026-02-01", ultimo: "2026-02-28", valores: "0 0 0 0 0 null null" }),
      caso("Qué parte se hizo: solo cuentan las que tocaban ese día, y una que no se hizo no cuenta", () => valores(febrero({
        "2026-02-01": { Comida: true, Cena: true },
        "2026-02-02": { Comida: true, Desayuno: true },
        "2026-02-03": { Comida: { hecha: false }, Cena: { hecha: true } },
        "2026-02-05": { Cena: true },
      }), 6), "100 50 50 0 50 null"),
      // Sin reparto en el perfil se cuentan cuatro al día: 3 de 4, el 75 %; con cinco marcadas no se pasa del 100 %. Un tercio, 33 %.
      caso("Sin reparto, cuatro al día como mucho; y el porcentaje, redondeado", () => ({
        sinReparto: valores(febrero({
          "2026-02-01": { Desayuno: true, Comida: true, Cena: true },
          "2026-02-02": { Desayuno: true, "Media mañana": true, Comida: true, Merienda: true, Cena: true },
        }, {}), 3),
        tercio: valores(febrero({ "2026-02-01": { Cena: true } }, { Desayuno: 0.3, Comida: 0.4, Cena: 0.3 }), 1),
      }), { sinReparto: "75 100 0", tercio: "33" }),
    ],
  };
}

export const gruposPantallas = () => [grupoMenuEnUso(), grupoInformes()];
