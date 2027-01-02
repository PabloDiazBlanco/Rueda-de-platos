// Casos del editor de rutina, la pantalla de terminar y la Lista de Entrenar: qué semana enseña el mapa de Progreso, qué meses hacen falta para los últimos
// entrenos y, con las pantallas de verdad, que lo que se ve en las casillas de una rutina es lo que se guarda. Los importa validacion/tests.js. No forma
// parte de la app.
import React from "react";
import { cargarApp } from "cargador-ui";
import { t } from "i18n";
import { semanaDelMapa, mesesDeLosUltimos } from "entreno-calculo";
import { conIdsDePantalla, sinIdsDePantalla } from "entreno-sesion";
import { ejercicioPorId } from "entreno-ejercicios";
import { comparar } from "./sincro-pruebas.js";
import { pintar } from "./navegacion-pruebas.js";

const h = React.createElement;
const caso = (nombre, ejecutar, esperado) => ({ nombre, ejecutar: async () => comparar(await ejecutar(), esperado) });
const ejercicioDe = (id) => ejercicioPorId(null, id);

// ---------- La semana del mapa ----------
// Hoy es el miércoles 2 de diciembre de 2026: la semana va del lunes 30 de noviembre al domingo 6 de diciembre, y la pasada, del 23 al 29 de noviembre.
const HOY = new Date(2026, 11, 2, 12).getTime();
const sesion = (mes, dia, tipo = "normal", ejercicioId = "ex_press_banca_barra") => ({
  id: `s_${mes}_${dia}`, nombre: "Torso", inicio: new Date(2026, mes - 1, dia, 12).toISOString(),
  ejercicios: [{ ejercicioId, series: [{ id: "a", tipo, kg: 50, reps: 8, hecha: true }] }],
});
const semana = (sesiones, inicioSemana) => semanaDelMapa(sesiones, ejercicioDe, HOY, inicioSemana);
const ESTA = { desde: "2026-11-30", hasta: "2026-12-06", pasada: false };
const PASADA = { desde: "2026-11-23", hasta: "2026-11-29", pasada: true };

const casosDeLaSemana = [
  caso("Con un entreno el lunes, la semana de siempre aunque la pasada tenga más", () => semana([sesion(11, 30), sesion(11, 24), sesion(11, 26)]), ESTA),
  caso("Sin ninguno esta semana, la pasada, y lo dice", () => semana([sesion(11, 29)]), PASADA),
  caso("Solo el calentamiento, que no cuenta: también la pasada", () => semana([sesion(12, 1, "calentamiento"), sesion(11, 23)]), PASADA),
  caso("La pasada tampoco tiene: se queda esta, no se va a la de hace dos", () => semana([sesion(11, 22)]), ESTA),
  caso("Sin ningún entreno, esta", () => semana([]), ESTA),
  // Empezando en domingo, esta va del 29 de noviembre al 5 de diciembre: el del 29 ya es de ahora.
  caso("Con la semana empezando en domingo, el del domingo es de esta", () => semana([sesion(11, 29)], 0), { desde: "2026-11-29", hasta: "2026-12-05", pasada: false }),
];

// ---------- Los meses de los últimos entrenos ----------
const casosDeLosMeses = [
  caso("El mes actual ya tiene seis: no se lee ninguno más", () => mesesDeLosUltimos({ "2026-12": 6, "2026-11": 9 }, "2026-12", 6), ["2026-12"]),
  caso("El día 1, con el mes vacío, el pasado", () => mesesDeLosUltimos({ "2026-11": 9, "2026-10": 9 }, "2026-12", 6), ["2026-12", "2026-11"]),
  // 2 + 3 = 5, falta uno: septiembre. Octubre está a cero (se borró lo que tenía) y no se pide.
  caso("Los que hagan falta hasta llegar a seis, saltando los vacíos", () => mesesDeLosUltimos({ "2026-08": 4, "2026-09": 1, "2026-10": 0, "2026-11": 3, "2026-12": 2 }, "2026-12", 6), ["2026-12", "2026-11", "2026-09"]),
  caso("Un mes de después (un entreno con la fecha adelantada) no cuenta", () => mesesDeLosUltimos({ "2027-01": 8, "2026-11": 2 }, "2026-12", 6), ["2026-12", "2026-11"]),
  caso("Sin índice, solo el actual", () => mesesDeLosUltimos(undefined, "2026-12", 6), ["2026-12"]),
];

// ---------- El editor ----------
const serie = (kg, reps = 5) => ({ tipo: "normal", kg, reps });
const RUTINA = {
  id: "r1", nombre: "Torso", carpeta: null, campoDeOtraVersion: 7,
  ejercicios: [
    { ejercicioId: "ex_press_banca_barra", descansoSeg: 150, nota: "Codos", superserie: null, series: [serie(60), serie(70), serie(80)] },
    { ejercicioId: "ex_curl_barra", descansoSeg: 90, nota: "", superserie: null, series: [serie(25, 10)] },
  ],
};
let pantallas = null;
const pantalla = async (cual) => {
  pantallas = pantallas || cargarApp({ base: "../", entrada: "ui/pantallas/entreno.jsx", cacheTransformado: false, soloEntrada: true });
  return (await pantallas).PANTALLAS_ENTRENO[cual];
};
const deprisa = () => new Promise((r) => { setTimeout(r, 0); });

// Abre el editor de la rutina con un entreno de mentira que apunta lo que se guarda, y llama a `probar` con las manos para tocarlo.
async function conEditor(probar) {
  const Editor = await pantalla("entreno-rutina");
  const guardado = [];
  const entreno = {
    catalogo: { rutinas: [structuredClone(RUTINA)], ejercicios: [], personalizados: {} }, borrador: null,
    ajustes: { unidadPeso: "kg", unidadDistancia: "km", inicioSemana: 1, rir: false },
    ejercicioDe, anteriorDe: () => null, descansoInicial: () => 120, recordsDe: () => null,
    guardarRutina: (rutina, antes) => guardado.push({ rutina, antes }),
  };
  return pintar(null, async (pinta, caja) => {
    await pinta(h("main", null, h(Editor, { idioma: "es", entreno, volverA: () => {}, params: { id: "r1" } })));
    const manos = {
      guardado,
      casillas: () => [...caja.querySelectorAll("input")].map((i) => i.value).join(" "),
      async tocar(busca) {
        const nombre = (b) => b.getAttribute("aria-label") || b.textContent;
        const boton = [...caja.querySelectorAll("button"), ...document.body.querySelectorAll("button")].find((b) => nombre(b).includes(busca));
        if (!boton) throw new Error(`no hay ningún botón «${busca}»`);
        boton.click();
        await deprisa();
      },
      async escribir(etiqueta, valor) {
        const i = caja.querySelector(`input[aria-label="${etiqueta}"]`);
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, valor);
        i.dispatchEvent(new Event("input", { bubbles: true }));
        await deprisa();
      },
    };
    return probar(manos);
  });
}
const PRESS = t("es", "entreno.comun.nSeries", { n: 3 });
const kilos = (g) => g[0].rutina.ejercicios[0].series.map((s) => s.kg).join(" ");

const casosDelEditor = [
  caso("Los identificadores de pantalla son todos distintos y se quitan enteros: queda la misma rutina", () => {
    const con = conIdsDePantalla(RUTINA);
    const ids = con.ejercicios.flatMap((e) => [e.idPantalla, ...e.series.map((s) => s.idPantalla)]);
    return { distintos: new Set(ids.filter(Boolean)).size, igual: JSON.stringify(sinIdsDePantalla(con)) === JSON.stringify(RUTINA) };
  }, { distintos: 6, igual: true }), // 2 ejercicios y 4 series
  caso("Ponerlos otra vez no cambia los que ya están (un ejercicio recién añadido no mueve a los demás)", () => {
    const con = conIdsDePantalla(RUTINA);
    return JSON.stringify(conIdsDePantalla(con)) === JSON.stringify(con);
  }, true),
  caso("Al abrirlo está todo plegado: no hay ninguna casilla", () => conEditor(async (m) => m.casillas()), ""),
  caso("Guardar sin tocar nada manda lo mismo que había, sin nada de la pantalla", () => conEditor(async (m) => {
    await m.tocar(PRESS);
    await m.tocar(t("es", "common.guardar"));
    const [{ rutina, antes }] = m.guardado;
    return { veces: m.guardado.length, igual: JSON.stringify(rutina) === JSON.stringify(RUTINA), antes: JSON.stringify(antes) === JSON.stringify(RUTINA) };
  }), { veces: 1, igual: true, antes: true }),
  // Antes se veían 60 y 70, y se guardaban 70 y 80.
  caso("Al quitar la primera de 60, 70 y 80 se ven 70 y 80, y es lo que se guarda", () => conEditor(async (m) => {
    await m.tocar(PRESS);
    const antes = m.casillas();
    await m.tocar(t("es", "entreno.sesion.tipoSerieDe", { serie: "1" }));
    await m.tocar(t("es", "entreno.sesion.quitarSerie"));
    const seVen = m.casillas();
    await m.tocar(t("es", "common.guardar"));
    return { antes, seVen, guarda: kilos(m.guardado) };
  }), { antes: "60 5 70 5 80 5", seVen: "70 5 80 5", guarda: "70 80" }),
  caso("Lo escrito en una casilla es lo que se guarda, con la coma decimal", () => conEditor(async (m) => {
    await m.tocar(PRESS);
    await m.escribir("kg · 2", "72,5");
    await m.tocar(t("es", "common.guardar"));
    return kilos(m.guardado);
  }), "60 72.5 80"),
];

export function gruposFitdraftEstetica() {
  return [
    { grupo: "FitDraft: la semana del mapa de Progreso", casos: casosDeLaSemana },
    { grupo: "FitDraft: los meses de los últimos entrenos", casos: casosDeLosMeses },
    { grupo: "FitDraft: el editor de rutina, en la pantalla", casos: casosDelEditor },
  ];
}
