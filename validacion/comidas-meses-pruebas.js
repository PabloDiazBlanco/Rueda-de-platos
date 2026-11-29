// Casos de la subtarea S5a de R4: las comidas hechas, a un documento por mes (logica/comidas-meses.js). Diseño:
// local/auditoria-2026-11/17-r4-s5-comidas-por-meses.md (no está en el repositorio). En S5a el módulo no está todavía en el
// registro de la app: los casos usan uno de prueba con data-v1 (sin sus `ponerComida`/`quitarComida`, que aquí se sustituyen
// por las del mes) y el patrón de los meses de comidas, montado con `juntarAreas` como el de la app. `VERSIONES.datos` sigue en
// la 1, así que los casos con un data-v1 de la versión 2 le dan a `aplicar` el documento **sin pasarlo por la migración** (con
// la 1, `migrateData` lo tomaría por una versión mayor y lanzaría); los de la mudanza por el motor van en S5b. Los importa
// validacion/tests.js. No forma parte de la app.
// Los valores esperados se han calculado a mano a partir de las reglas, antes de ejecutar los casos (las cuentas, en el
// comentario de cada uno).

import { congelar } from "sincro-sellos";
import { aplicarOperacion, crearRegistro, leerDocumento } from "sincro-operaciones";
import { anadir } from "sincro-cola";
import { juntarAreas } from "sincro-registro";
import { versionConocida } from "versiones";
import { CLAVE_DATOS, CLAVES_DATOS, OPERACIONES_DATOS, datosNuevos } from "datos-operaciones";
import { PATRON_MES_ENTRENO } from "entreno-operaciones";
import {
  ANIO_MIN_COMIDAS, ANIO_MAX_COMIDAS, PATRON_MES_COMIDAS, PATRONES_COMIDAS, OPERACIONES_COMIDAS_MESES, PRIMER_MES_CON_MESES,
  claveMesComidas, mesDeClaveComidas, mesDeFechaComida, esMesComidas, mesesEntre, migrarMesComidas, mesesDelLegado,
  hayLegadoQueMudar, mesesParaExportar, mesesParaVentana, comidasAntesDe, esSuMarcaComida, fusionarComidas,
  fusionarComidasConSellos, juntarLegado, mismasComidasVistas, sellosLlevados, datosConComidas, comidasEnMeses,
} from "comidas-meses";
import { comparar, json, T0, MIN, HORA, DIA, crearMundo, crearNube, crearAparato, abrir, estadosCola, escriturasDe } from "./sincro-pruebas.js";

const D = CLAVE_DATOS;
const { ponerComida: _p, quitarComida: _q, ...DATOS_SIN_COMIDAS } = OPERACIONES_DATOS;
const REG = crearRegistro(juntarAreas([
  { area: "datos", claves: CLAVES_DATOS, operaciones: DATOS_SIN_COMIDAS },
  { area: "comidas", claves: {}, patrones: PATRONES_COMIDAS, operaciones: OPERACIONES_COMIDAS_MESES },
]));

// JSON con las claves ordenadas: el orden de los campos de un objeto no cuenta.
function orden(x) {
  if (Array.isArray(x)) return x.map(orden);
  if (!x || typeof x !== "object") return x;
  return Object.fromEntries(Object.keys(x).sort().map((k) => [k, orden(x[k])]));
}
const cj = (x) => JSON.stringify(orden(x === undefined ? null : x));

const F = "2026-11-19"; // T0 es el 19-nov-2026 a las 08:00 UTC
const KM = claveMesComidas("2026-11");
const K08 = claveMesComidas("2026-08");
const K09 = claveMesComidas("2026-09");
const K10 = claveMesComidas("2026-10");
const K12 = claveMesComidas("2026-12");
const ruta = (fecha, tipo) => `comidas.${fecha}.${tipo}`;
const R = { hecha: true, slotId: "s1", macros: { kcal: 500, prot: 30, fat: 20, carb: 50 } };
const reg = (slotId) => ({ hecha: true, slotId });

const entrada = (id, op, args, creada) => congelar({ id, op, args, creada, claves: REG.clavesDe({ op, args }) || [], estado: "pendiente" });
const poner = (id, fecha, tipo, registro, creada) => entrada(id, "ponerComida", { fecha, tipo, registro }, creada);
const quitar = (id, fecha, tipo, creada) => entrada(id, "quitarComida", { fecha, tipo }, creada);
const mudar = (id, meses, creada) => entrada(id, "pasarComidasAMeses", { meses }, creada);
// Aplica en orden, como la pantalla y la transacción; devuelve los resultados y el estado final.
function aplicar(estados, entradas, { ahora = T0 + DIA, directa = false } = {}) {
  let e = congelar({ ...estados });
  const res = [];
  for (const x of entradas) {
    const r = aplicarOperacion(REG, x, e, ahora, { directa });
    res.push(r.apartar ? "apartada:" + r.apartar : r.resultado);
    if (!r.apartar && r.estados) e = r.estados;
  }
  return { e, resultados: res.join(",") };
}
const mesVacio = (mes) => ({ version: 1, mes, comidasCompletadas: {} });

export function gruposComidasMeses() {
  return [grupoClaves(), grupoOperaciones(), grupoJuntar(), grupoMudanza(), grupoDosAparatos()];
}

function grupoClaves() {
  return {
    grupo: "Comidas por meses (R4, S5a): la clave, la fecha y el mes",
    casos: [
      {
        // La clave del mes, su patrón (anclado, 1970-2099, meses 01-12, solo «-v1», con su prefijo) y la versión que conoce
        // esta copia (la 1, por su forma, como los meses del entreno). No se solapa con el patrón del entreno.
        nombre: "La clave de un mes de comidas: el patrón, la versión conocida y que no se solapa con los meses del entreno",
        ejecutar: () => comparar(
          {
            clave: KM, mes: mesDeClaveComidas(KM), patron: PATRON_MES_COMIDAS.test(KM), extremos: PATRON_MES_COMIDAS.test(claveMesComidas("1970-01")) && PATRON_MES_COMIDAS.test(claveMesComidas("2099-12")),
            fuera: ["1969-12", "2100-01", "2026-13", "2026-00"].some((m) => PATRON_MES_COMIDAS.test(claveMesComidas(m))),
            otras: ["rueda-de-platos:comidas-2026-11-v2", "xrueda-de-platos:comidas-2026-11-v1", "rueda-de-platos:comidas-2026-11-v1x"].some((c) => PATRON_MES_COMIDAS.test(c)),
            version: versionConocida(KM), versionV2: versionConocida("rueda-de-platos:comidas-2026-11-v2"),
            noEntreno: PATRON_MES_ENTRENO.test(KM), noComidas: PATRON_MES_COMIDAS.test("rueda-de-platos:entreno-2026-11-v1"),
            rango: `${ANIO_MIN_COMIDAS}-${ANIO_MAX_COMIDAS}`, suelo: PRIMER_MES_CON_MESES,
          },
          {
            clave: "rueda-de-platos:comidas-2026-11-v1", mes: "2026-11", patron: true, extremos: true, fuera: false, otras: false,
            version: 1, versionV2: null, noEntreno: false, noComidas: false, rango: "1970-2099", suelo: "2026-11",
          }
        ),
      },
      {
        // `mesDeFechaComida`: solo un día que existe, con un año del rango. 2026 no es bisiesto (29-feb no existe); 2028 sí.
        nombre: "mesDeFechaComida: solo días que existen, de 1970 a 2099 (la única regla de «esta fecha tiene mes»)",
        ejecutar: () => {
          const casos = ["2026-11-30", "2026-02-29", "2028-02-29", "2026-02-30", "2026-13-45", "1969-12-31", "1970-01-01", "2099-12-31", "2100-01-01", "2026-1-05", "2026-11-00", "2026-04-31", null, 20261119];
          return comparar(
            { meses: casos.map((f) => mesDeFechaComida(f) || "-").join(","), esMes: ["2026-11", "1970-01", "2099-12", "2026-13", "1969-12", "2026-1", null].map((m) => (esMesComidas(m) ? "s" : "n")).join("") },
            { meses: "2026-11,-,2028-02,-,-,-,1970-01,2099-12,-,-,-,-,-,-", esMes: "sssnnnn" }
          );
        },
      },
      {
        nombre: "mesesEntre: incluidos los dos, en orden, cruzando el año; vacío si van al revés o no son meses",
        ejecutar: () => comparar(
          { cruza: mesesEntre("2026-11", "2027-02").join(","), uno: mesesEntre("2026-11", "2026-11").join(","), reves: mesesEntre("2027-01", "2026-12").join(","), malo: mesesEntre("2026-13", "2027-01").join(",") },
          { cruza: "2026-11,2026-12,2027-01,2027-02", uno: "2026-11", reves: "", malo: "" }
        ),
      },
      {
        // La migración del mes: un documento completo sale tal cual (el mismo objeto); a uno vacío se le pone la versión, el
        // mes de su clave y las comidas; los `true` de antes del 25-oct pasan a `{ hecha: true }`, conservando lo que no conoce
        // (`otro`) y los sellos; una versión que no es un número («2») queda en la 1; la 2 es mayor (lanza, R12); algo que no
        // es un documento es ilegible, nunca un mes vacío.
        nombre: "migrarMesComidas: completa lo que falta, pasa los true, conserva lo que no conoce; versión mayor y no-documento lanzan",
        ejecutar: () => {
          const completo = { version: 1, mes: "2026-11", comidasCompletadas: {}, _sellos: {} };
          const viejo = { otro: 5, comidasCompletadas: { "2026-11-03": { Comida: true, Cena: { hecha: true, slotId: "s" } } }, _sellos: { [ruta("2026-11-03", "Comida")]: [5, "a"] } };
          const lanza = (f) => {
            try {
              f();
              return "no";
            } catch (e) {
              return e.versionMayor ? "versionMayor" : e.ilegible ? "ilegible" : "otro";
            }
          };
          return comparar(
            {
              mismo: migrarMesComidas(completo, KM) === completo,
              vacio: cj(migrarMesComidas({}, KM)),
              viejo: cj(migrarMesComidas(viejo, KM)),
              texto: migrarMesComidas({ version: "2", mes: "2026-11", comidasCompletadas: {} }, KM).version,
              mayor: lanza(() => migrarMesComidas({ version: 2 }, KM)),
              lista: lanza(() => leerDocumento(REG.clave(KM), KM, "[]")),
              roto: lanza(() => leerDocumento(REG.clave(KM), KM, "{roto")),
            },
            {
              mismo: true,
              vacio: cj({ version: 1, mes: "2026-11", comidasCompletadas: {} }),
              viejo: cj({ otro: 5, version: 1, mes: "2026-11", comidasCompletadas: { "2026-11-03": { Comida: { hecha: true }, Cena: { hecha: true, slotId: "s" } } }, _sellos: { [ruta("2026-11-03", "Comida")]: [5, "a"] } }),
              texto: 1, mayor: "versionMayor", lista: "ilegible", roto: "ilegible",
            }
          );
        },
      },
      {
        // Qué meses se leen (§3.2 y §7.2 del diseño):
        // - descarga, con desde 2026-12 y hasta 2027-03, hoy 15-ene-2027: de min(2026-12, 2026-11, 2027-01) = 2026-11 a
        //   max(2027-03, 2027-01) = 2027-03 → 5 meses;
        // - descarga sin los dos campos (borrados por una reescritura a ciegas): del suelo 2026-11 a hoy → 3 meses;
        // - descarga sin data-v1, hoy 29-nov-2026: solo 2026-11;
        // - ventana con comidasDesde 2026-08, desde el 29-dic-2025 a hoy 2-ene-2028: de max(2025-12, min(2026-08, 2026-11)) =
        //   2026-08 a 2028-01 → 5 + 12 + 1 = 18 meses;
        // - ventana con comidasDesde 2024-05: de max(2025-12, 2024-05) = 2025-12 a 2028-01 → 1 + 24 + 1 = 26 meses (la de
        //   N1 de la ronda 2: hasta 26);
        // - ventana: `comidasHasta` en el futuro no cuenta (la serie acaba hoy).
        // `comidasAntesDe`: solo si `comidasDesde` es de un mes anterior al del primer día.
        nombre: "mesesParaExportar, mesesParaVentana y comidasAntesDe: el suelo de noviembre de 2026, comidasHasta y la ventana de los informes",
        ejecutar: () => {
          const v1 = mesesParaVentana({ comidasDesde: "2026-08" }, "2025-12-29", "2028-01-02");
          const v2 = mesesParaVentana({ comidasDesde: "2024-05" }, "2025-12-29", "2028-01-02");
          return comparar(
            {
              exp: mesesParaExportar({ comidasDesde: "2026-12", comidasHasta: "2027-03" }, "2027-01-15").join(","),
              sinCampos: mesesParaExportar({}, "2027-01-15").join(","),
              sinDatos: mesesParaExportar(null, "2026-11-29").join(","),
              v1: `${v1.length}:${v1[0]}..${v1[v1.length - 1]}`, v2: `${v2.length}:${v2[0]}..${v2[v2.length - 1]}`,
              sinFuturo: mesesParaVentana({ comidasDesde: "2026-11", comidasHasta: "2026-12" }, "2026-11-02", "2026-11-20").join(","),
              antes: [
                comidasAntesDe({ comidasDesde: "2024-05" }, "2025-12-29"), comidasAntesDe({ comidasDesde: "2025-12" }, "2025-12-29"),
                comidasAntesDe({}, "2025-12-29"), comidasAntesDe({ comidasDesde: "2025-11" }, "2025-12-01"),
              ].map((x) => (x ? "s" : "n")).join(""),
            },
            {
              exp: "2026-11,2026-12,2027-01,2027-02,2027-03", sinCampos: "2026-11,2026-12,2027-01", sinDatos: "2026-11",
              v1: "18:2026-08..2028-01", v2: "26:2025-12..2028-01", sinFuturo: "2026-11", antes: "snns",
            }
          );
        },
      },
    ],
  };
}

function grupoOperaciones() {
  return {
    grupo: "Comidas por meses (R4, S5a): las operaciones, según la versión de data-v1",
    casos: [
      {
        // data-v1 en la versión 1: la marca va al legado, como hasta ahora (la lógica de siempre de datos-operaciones.js):
        // la entrada y su sello [T0, p1]; el mes no se toca (sigue sin existir) y data-v1 no recibe comidasDesde. Sus claves
        // son data-v1 y el mes de la fecha.
        nombre: "Con data-v1 en la versión 1, poner una comida va al legado, exactamente como antes; el mes ni se crea",
        ejecutar: () => {
          const { e, resultados } = aplicar({ [D]: { version: 1, comidasCompletadas: {} }, [KM]: null }, [poner("p1", F, "Comida", R, T0)]);
          return comparar(
            {
              resultados, comida: cj(e[D].comidasCompletadas[F].Comida), sello: json(e[D]._sellos[ruta(F, "Comida")]), mes: json(e[KM]),
              desde: json(e[D].comidasDesde), enMeses: comidasEnMeses(e[D]), claves: REG.clavesDe({ op: "ponerComida", args: { fecha: F, tipo: "Comida" } }).join(","),
            },
            { resultados: "aplicada", comida: cj(R), sello: json([T0, "p1"]), mes: "null", desde: "null", enMeses: false, claves: `${D},${KM}` }
          );
        },
      },
      {
        // data-v1 en la versión 2: va al mes. p2 crea noviembre con la entrada y su sello, y data-v1 pasa a cubrir 2026-11; p3
        // (1-dic) crea diciembre y sube comidasHasta; p4 (31-oct) crea octubre y baja comidasDesde. data-v1 no recibe
        // comidasCompletadas.
        nombre: "Con data-v1 en la versión 2, poner una comida va a su mes, y comidasDesde/comidasHasta cubren los meses escritos",
        ejecutar: () => {
          const { e, resultados } = aplicar({ [D]: { version: 2 }, [KM]: null, [K12]: null, [K10]: null }, [
            poner("p2", F, "Comida", R, T0), poner("p3", "2026-12-01", "Cena", R, T0 + 1), poner("p4", "2026-10-31", "Desayuno", R, T0 + 2),
          ]);
          return comparar(
            { resultados, nov: cj(e[KM]), dic: cj(e[K12]), oct: cj(e[K10] && e[K10]._sellos), datos: cj(e[D]) },
            {
              resultados: "aplicada,aplicada,aplicada",
              nov: cj({ version: 1, mes: "2026-11", comidasCompletadas: { [F]: { Comida: R } }, _sellos: { [ruta(F, "Comida")]: [T0, "p2"] } }),
              dic: cj({ version: 1, mes: "2026-12", comidasCompletadas: { "2026-12-01": { Cena: R } }, _sellos: { [ruta("2026-12-01", "Cena")]: [T0 + 1, "p3"] } }),
              oct: cj({ [ruta("2026-10-31", "Desayuno")]: [T0 + 2, "p4"] }),
              datos: cj({ version: 2, comidasDesde: "2026-10", comidasHasta: "2026-12" }),
            }
          );
        },
      },
      {
        // La operación tiene que ganar al sello de la ruta en el mes **y** en data-v1, escriba donde escriba:
        // a) versión 1, el legado tiene un «quitar» de T0+1min → p5 (T0) pierde: hecha;
        // b) versión 2, el mes tiene un sello de T0+1min → p6 (T0), hecha;
        // c) versión 2 y un sello de T0+1min en data-v1 (lo que puede quedar tras una reescritura a ciegas) → p7, hecha;
        // d) la misma operación dos veces: aplicada y hecha (idempotente);
        // e) como b) pero p8 de T0+2min: gana y pone su entrada con su sello.
        nombre: "Una comida tiene que ganar a los dos sitios; la repetida sale «hecha»",
        ejecutar: () => {
          const r = ruta(F, "Comida");
          const mesQ = { version: 1, mes: "2026-11", comidasCompletadas: { [F]: {} }, _sellos: { [r]: [T0 + MIN, "q"] } };
          const a = aplicar({ [D]: { version: 1, comidasCompletadas: { [F]: {} }, _sellos: { [r]: [T0 + MIN, "q"] } }, [KM]: null }, [poner("p5", F, "Comida", R, T0)]);
          const b = aplicar({ [D]: { version: 2 }, [KM]: mesQ }, [poner("p6", F, "Comida", R, T0)]);
          const c = aplicar({ [D]: { version: 2, _sellos: { [r]: [T0 + MIN, "q"] } }, [KM]: null }, [poner("p7", F, "Comida", R, T0)]);
          const d = aplicar({ [D]: { version: 2 }, [KM]: null }, [poner("p2", F, "Comida", R, T0), poner("p2", F, "Comida", R, T0)]);
          const e = aplicar({ [D]: { version: 2 }, [KM]: mesQ }, [poner("p8", F, "Comida", R, T0 + 2 * MIN)]);
          return comparar(
            { a: a.resultados, b: b.resultados, c: c.resultados, d: d.resultados, e: e.resultados, eSello: json(e.e[KM]._sellos[r]), eComida: cj(e.e[KM].comidasCompletadas[F].Comida) },
            { a: "hecha", b: "hecha", c: "hecha", d: "aplicada,hecha", e: "aplicada", eSello: json([T0 + 2 * MIN, "p8"]), eComida: cj(R) }
          );
        },
      },
      {
        // Quitar deja su sello:
        // a) versión 2, sin mes: crea noviembre con el día vacío y el sello [T0, k1] (como hoy en data-v1, el día se queda
        //    aunque quede vacío), y data-v1 cubre 2026-11;
        // b) versión 1: quita la Comida del legado y deja la Cena, con el sello [T0, k2]; el mes no se crea;
        // c) versión 2, con la comida en el mes (p2 de T0) y k3 de T0+1min: el día queda vacío con el sello de k3, y data-v1 no
        //    cambia (ya cubría el mes).
        nombre: "Quitar una comida deja su sello en el sitio que toca, también en un mes que no existía",
        ejecutar: () => {
          const r = ruta(F, "Comida");
          const a = aplicar({ [D]: { version: 2 }, [KM]: null }, [quitar("k1", F, "Comida", T0)]);
          const b = aplicar({ [D]: { version: 1, comidasCompletadas: { [F]: { Comida: R, Cena: R } }, _sellos: {} }, [KM]: null }, [quitar("k2", F, "Comida", T0)]);
          const c0 = aplicar({ [D]: { version: 2 }, [KM]: null }, [poner("p2", F, "Comida", R, T0)]).e;
          const c = aplicar(c0, [quitar("k3", F, "Comida", T0 + MIN)]);
          return comparar(
            {
              a: a.resultados, aMes: cj(a.e[KM]), aDatos: cj(a.e[D]),
              b: b.resultados, bDia: cj(b.e[D].comidasCompletadas[F]), bSello: json(b.e[D]._sellos[r]), bMes: json(b.e[KM]),
              c: c.resultados, cDia: cj(c.e[KM].comidasCompletadas[F]), cSello: json(c.e[KM]._sellos[r]), cDatosIgual: c.e[D] === c0[D],
            },
            {
              a: "aplicada", aMes: cj({ version: 1, mes: "2026-11", comidasCompletadas: { [F]: {} }, _sellos: { [r]: [T0, "k1"] } }),
              aDatos: cj({ version: 2, comidasDesde: "2026-11", comidasHasta: "2026-11" }),
              b: "aplicada", bDia: cj({ Cena: R }), bSello: json([T0, "k2"]), bMes: "null",
              c: "aplicada", cDia: "{}", cSello: json([T0 + MIN, "k3"]), cDatosIgual: true,
            }
          );
        },
      },
      {
        // Lo demás: una fecha que no existe (30-feb) no tiene claves y se aparta («lanza»); poner y quitar son `sinCargar` y
        // ponen el mismo dato (la ruta en el mes: se compactan); la mudanza es solo directa (por la cola, «lanza») y una de la
        // cola no se puede hacer directa.
        // Y compactar de verdad (revisión del código de S5a, S2): con una `ponerComida` pendiente en la cola, añadir una
        // `quitarComida` posterior de la misma comida la quita (`anadir` de sincro-cola.js); la de otra comida, no.
        nombre: "Fecha sin mes apartada, sinCargar, compactar en la cola, y la mudanza solo como directa",
        ejecutar: () => {
          const datos = (op) => json(REG.datosDe({ op, args: { fecha: F, tipo: "Comida" } }));
          const cola = { version: 1, ops: [poner("p", F, "Comida", R, T0), poner("o", F, "Cena", R, T0)] };
          const tras = anadir(cola, quitar("q", F, "Comida", T0 + 1), REG);
          return comparar(
            {
              quitadas: tras.quitadas.join(","), quedan: tras.cola.ops.map((x) => x.id).join(","),
              mala: aplicar({ [D]: { version: 2 } }, [poner("x", "2026-02-30", "Comida", R, T0)]).resultados,
              sinCargar: `${REG.operacion("ponerComida").sinCargar}|${REG.operacion("quitarComida").sinCargar}`,
              directa: REG.operacion("pasarComidasAMeses").soloDirecta, datosPoner: datos("ponerComida"), datosQuitar: datos("quitarComida"),
              mudarPorCola: aplicar({ [D]: { version: 1 } }, [mudar("m", [], T0)]).resultados,
              ponerDirecta: aplicar({ [D]: { version: 2 }, [KM]: null }, [poner("y", F, "Comida", R, T0)], { directa: true }).resultados,
            },
            {
              quitadas: "p", quedan: "o,q",
              mala: "apartada:lanza", sinCargar: "true|true", directa: true, datosPoner: json([`${KM}|${ruta(F, "Comida")}`]),
              datosQuitar: json([`${KM}|${ruta(F, "Comida")}`]), mudarPorCola: "apartada:lanza", ponerDirecta: "apartada:lanza",
            }
          );
        },
      },
      {
        // `esSuMarcaComida` mira data-v1 y el mes: la marca [T0, p1] es de p1 en cualquiera de los dos; de p9, no; una fecha
        // sin mes, nunca.
        nombre: "esSuMarcaComida: la marca de la misma operación, en data-v1 o en el mes",
        ejecutar: () => {
          const r = ruta(F, "Comida");
          const ctx = (id) => ({ id, creada: T0, ahora: T0 });
          const a = { fecha: F, tipo: "Comida" };
          return comparar(
            {
              enDatos: esSuMarcaComida({ [D]: { _sellos: { [r]: [T0, "p1"] } }, [KM]: null }, a, ctx("p1")),
              enMes: esSuMarcaComida({ [D]: {}, [KM]: { _sellos: { [r]: [T0, "p1"] } } }, a, ctx("p1")),
              otra: esSuMarcaComida({ [D]: { _sellos: { [r]: [T0, "p1"] } }, [KM]: null }, a, ctx("p9")),
              sinMes: esSuMarcaComida({ [D]: {} }, { fecha: "2026-02-30", tipo: "Comida" }, ctx("p1")),
            },
            { enDatos: true, enMes: true, otra: false, sinMes: false }
          );
        },
      },
    ],
  };
}

function grupoJuntar() {
  const rC = ruta(F, "Comida");
  const rCe = ruta(F, "Cena");
  const RA = reg("a");
  const RB = reg("b");
  const RC = reg("c");
  return {
    grupo: "Comidas por meses (R4, S5a): lo que se ve, juntando los dos sitios",
    casos: [
      {
        // A (el legado): Comida RA [T0, a] y Cena [T0, a2] (y un sello que no es de comida, que no cuenta). B (el mes): Comida
        // RB [T0+1min, b] y un «quitar» de la Cena [T0+1min, bq]. Gana el más nuevo en cada ruta: Comida RB, la Cena no está.
        // El orden de las fuentes no cambia nada cuando los sellos son distintos. Empates: sin sello, la última fuente con la
        // entrada (X o Y según el orden); con el mismo sello, la misma entrada.
        nombre: "fusionarComidas: gana el sello más nuevo; sin entrada es un «quitar»; en un empate, la última fuente que la tiene",
        ejecutar: () => {
          const G = "2026-11-18";
          const A = { comidasCompletadas: { [F]: { Comida: RA, Cena: reg("a2") } }, _sellos: { [rC]: [T0, "a"], [rCe]: [T0, "a2"], "perfil.nombre": [T0, "x"] } };
          const B = { comidasCompletadas: { [F]: { Comida: RB } }, _sellos: { [rC]: [T0 + MIN, "b"], [rCe]: [T0 + MIN, "bq"] } };
          const X = { comidasCompletadas: { [G]: { Desayuno: reg("x") } } };
          const Y = { comidasCompletadas: { [G]: { Desayuno: reg("y") } } };
          const s = { [ruta(G, "Desayuno")]: [T0, "s"] };
          const ahora = T0 + DIA;
          return comparar(
            {
              ab: cj(fusionarComidas([A, B], ahora)), ba: cj(fusionarComidas([B, A], ahora)), sellos: cj(fusionarComidasConSellos([A, B], ahora)._sellos),
              xy: fusionarComidas([X, Y], ahora)[G].Desayuno.slotId, yx: fusionarComidas([Y, X], ahora)[G].Desayuno.slotId,
              mismoSello: fusionarComidas([{ ...X, _sellos: s }, { ...X, _sellos: s }], ahora)[G].Desayuno.slotId,
            },
            {
              ab: cj({ [F]: { Comida: RB } }), ba: cj({ [F]: { Comida: RB } }), sellos: cj({ [rC]: [T0 + MIN, "b"], [rCe]: [T0 + MIN, "bq"] }),
              xy: "y", yx: "x", mismoSello: "x",
            }
          );
        },
      },
      {
        // Un sello que va más de 24 h por delante cuenta como hora 0, como en `gana`: a las T0, el de T0+2días+1ms del legado
        // pierde contra el de T0-1h del mes (RB, en los dos órdenes); dos días después ya cuenta y gana (RA). Sale el sello tal
        // cual del que gana. Un día vacío se queda. Sin `ahora`, lanza (revisión del código de S5a, S1: si no, el tope de 24 h
        // desaparecería sin avisar).
        nombre: "fusionarComidas: un sello de más de 24 h en el futuro cuenta como hora 0; los días vacíos se quedan; sin `ahora`, lanza",
        ejecutar: () => {
          const A = { comidasCompletadas: { [F]: { Comida: RA } }, _sellos: { [rC]: [T0 + 2 * DIA + 1, "f"] } };
          const B = { comidasCompletadas: { [F]: { Comida: RB } }, _sellos: { [rC]: [T0 - HORA, "m"] } };
          const E = { comidasCompletadas: { "2026-11-10": {} } };
          let sinAhora = "no";
          try {
            fusionarComidas([A, B]);
          } catch (e) {
            sinAhora = "lanza";
          }
          return comparar(
            {
              sinAhora,
              ahora: fusionarComidas([A, B], T0)[F].Comida.slotId, alReves: fusionarComidas([B, A], T0)[F].Comida.slotId,
              despues: fusionarComidas([A, B], T0 + 2 * DIA)[F].Comida.slotId, sello: json(fusionarComidasConSellos([A, B], T0)._sellos[rC]),
              vacio: json(fusionarComidas([E, B], T0)["2026-11-10"]),
            },
            { sinAhora: "lanza", ahora: "b", alReves: "b", despues: "a", sello: json([T0 - HORA, "m"]), vacio: "{}" }
          );
        },
      },
      {
        // El legado de la visita (§5). data-v1 en la 1 con la Comida RA [T0, a] (confirmada) y la Cena RC [T0+2min, pend]
        // (pendiente en la cola): se recoge solo la Comida. La foto de data-v1 sin legado (la de después de la mudanza) no lo
        // vacía (el mismo objeto). Con el mes aún sin foto (un mes vacío), o leído una vez antes de la mudanza, se sigue viendo
        // RA; con su foto (RA, [T0, a]), RA; con un «quitar» posterior en el mes ([T0+1h, k]), ya no. Y si una copia sin S5
        // desmarca en el legado ([T0+1min, q]), se junta: la Comida desaparece y se queda ese sello.
        nombre: "El legado de la visita: no recoge lo pendiente, una foto sin legado no lo vacía y nunca va hacia atrás",
        ejecutar: () => {
          const D1 = { version: 1, comidasCompletadas: { [F]: { Comida: RA, Cena: RC } }, _sellos: { [rC]: [T0, "a"], [rCe]: [T0 + 2 * MIN, "pend"] } };
          const leg = juntarLegado(null, D1, new Set([`${T0 + 2 * MIN}|pend`]), T0);
          const D2 = { version: 2, comidasDesde: "2026-11", comidasHasta: "2026-11" };
          const leg2 = juntarLegado(leg, D2, new Set(), T0);
          const ver = (mes) => cj(fusionarComidas([leg2, D2, mes], T0)[F]);
          const legQ = juntarLegado(leg, { version: 1, comidasCompletadas: { [F]: {} }, _sellos: { [rC]: [T0 + MIN, "q"] } }, new Set(), T0);
          return comparar(
            {
              leg: cj(leg), mismo: leg2 === leg, sinFoto: ver(mesVacio("2026-11")),
              conFoto: ver({ comidasCompletadas: { [F]: { Comida: RA } }, _sellos: { [rC]: [T0, "a"] } }),
              quitado: ver({ comidasCompletadas: { [F]: {} }, _sellos: { [rC]: [T0 + HORA, "k"] } }),
              legQ: cj(legQ),
            },
            {
              leg: cj({ comidasCompletadas: { [F]: { Comida: RA } }, _sellos: { [rC]: [T0, "a"] } }), mismo: true,
              sinFoto: cj({ Comida: RA }), conFoto: cj({ Comida: RA }), quitado: "{}",
              legQ: cj({ comidasCompletadas: { [F]: {} }, _sellos: { [rC]: [T0 + MIN, "q"] } }),
            }
          );
        },
      },
      {
        // Para la descarga (D4): data-v1 con las comidas de los dos sitios dentro, en el mismo sitio de siempre. Legado: la
        // Comida RA [T0, a]; mes: la Cena RB [T0, b] y la Comida RC [T0+1min, c] (más nueva). Sin data-v1, null.
        nombre: "datosConComidas: data-v1 con las comidas de los dos sitios juntas, en el mismo sitio de siempre",
        ejecutar: () => {
          const D1 = { version: 2, perfil: { nombre: "Ana" }, comidasCompletadas: { [F]: { Comida: RA } }, _sellos: { [rC]: [T0, "a"] } };
          const M = { comidasCompletadas: { [F]: { Cena: RB, Comida: RC } }, _sellos: { [rCe]: [T0, "b"], [rC]: [T0 + MIN, "c"] } };
          const x = datosConComidas(D1, [M], T0 + DIA);
          return comparar(
            { cc: cj(x.comidasCompletadas), perfil: x.perfil.nombre, version: x.version, nulo: json(datosConComidas(null, [M], T0)) },
            { cc: cj({ [F]: { Comida: RC, Cena: RB } }), perfil: "Ana", version: 2, nulo: "null" }
          );
        },
      },
    ],
  };
}

function grupoMudanza() {
  const AH = T0 + 13 * DIA; // 2-dic-2026
  const F1 = "2026-11-20";
  const r1 = (t) => ruta(F1, t);
  const directa = (estados, meses, ahora = AH) => aplicar(estados, [mudar("m1", meses, ahora)], { ahora, directa: true });
  return {
    grupo: "Comidas por meses (R4, S5a): la mudanza (pasarComidasAMeses)",
    casos: [
      {
        // Legado: Comida del 5-ago sin sello (de antes de S2), un «quitar» de la Cena del 6-ago [T0-1d, q], la Cena del 1-dic
        // [T0+12d, c2] y un día vacío el 10-sep; y un sello que no es de comida. Meses del legado: 2026-08, 2026-09, 2026-12.
        // - Agosto: la Comida pasa sin sello (empate a hora 0, solo la tiene data-v1); del 6-ago solo el sello (sin día vacío).
        // - Diciembre: la Cena con su sello tal cual.
        // - Septiembre: nada que llevar → no se escribe (no se crea un mes vacío).
        // - data-v1: versión 2, sin comidas ni sellos de comida (se queda el del perfil), desde 2026-08 hasta 2026-12.
        // Repetida sobre el resultado: hecha. Sin septiembre en `meses`: «repetir» con él.
        nombre: "Mudanza básica: cada mes recibe lo suyo con su sello tal cual, data-v1 queda en la 2; repetida, «hecha»; si falta un mes, «repetir»",
        ejecutar: () => {
          const DA = {
            version: 1, perfil: { nombre: "Ana" },
            comidasCompletadas: { "2026-08-05": { Comida: { hecha: true } }, "2026-12-01": { Cena: reg("c") }, "2026-09-10": {} },
            _sellos: { "perfil.nombre": [T0, "p"], [ruta("2026-08-06", "Cena")]: [T0 - DIA, "q"], [ruta("2026-12-01", "Cena")]: [T0 + 12 * DIA, "c2"] },
          };
          const ini = { [D]: DA, [K08]: null, [K09]: null, [K12]: null };
          const { e, resultados } = directa(ini, ["2026-08", "2026-09", "2026-12"]);
          const otra = directa(e, []);
          const falta = aplicarOperacion(REG, mudar("m2", ["2026-08", "2026-12"], AH), congelar(ini), AH, { directa: true });
          // La segunda red (revisión del código de S5a, M2): con los meses de verdad, todos los sellos llegan; con un agosto sin
          // el sello del «quitar» del 6-ago, no (y la primera red, la de lo que se ve, no lo vería: no se ve nada en los dos).
          const despues = { "2026-08": e[K08], "2026-09": mesVacio("2026-09"), "2026-12": e[K12] };
          const sinSello = { ...despues, "2026-08": { ...e[K08], _sellos: {} } };
          return comparar(
            {
              legado: mesesDelLegado(DA).join(","), hay: `${hayLegadoQueMudar(DA)}|${hayLegadoQueMudar(e[D])}|${hayLegadoQueMudar({ version: 1 })}|${hayLegadoQueMudar(null)}`,
              resultados, ago: cj(e[K08]), dic: cj(e[K12]), sep: json(e[K09]), datos: cj(e[D]),
              otra: otra.resultados, falta: `${falta.resultado}:${(falta.repetir || []).join(",")}`,
              sellos: sellosLlevados(DA, despues, AH), sellosRoto: sellosLlevados(DA, sinSello, AH),
              vistaRoto: mismasComidasVistas(DA, [mesVacio("2026-08"), mesVacio("2026-09"), mesVacio("2026-12")], e[D], Object.values(sinSello), AH),
            },
            {
              legado: "2026-08,2026-09,2026-12", hay: "true|false|true|false", resultados: "aplicada",
              ago: cj({ version: 1, mes: "2026-08", comidasCompletadas: { "2026-08-05": { Comida: { hecha: true } } }, _sellos: { [ruta("2026-08-06", "Cena")]: [T0 - DIA, "q"] } }),
              dic: cj({ version: 1, mes: "2026-12", comidasCompletadas: { "2026-12-01": { Cena: reg("c") } }, _sellos: { [ruta("2026-12-01", "Cena")]: [T0 + 12 * DIA, "c2"] } }),
              sep: "null",
              datos: cj({ version: 2, perfil: { nombre: "Ana" }, _sellos: { "perfil.nombre": [T0, "p"] }, comidasDesde: "2026-08", comidasHasta: "2026-12" }),
              otra: "hecha", falta: `repetir:${K09}`, sellos: true, sellosRoto: false, vistaRoto: true,
            }
          );
        },
      },
      {
        // Junta con lo que ya tiene el mes, el 20-nov:
        // - Comida: data-v1 [T0+1h, d] contra el mes [T0+2h, m] → se queda la del mes (RM);
        // - Cena: «quitar» de data-v1 [T0+3h, dq] contra la del mes [T0+2h, mc] → el mes la quita, con el sello dq;
        // - Desayuno: data-v1 [T0+4h, dx], el mes nada → pasa con su sello;
        // - Merienda: los dos sin sello y el mes la tiene → se queda la del mes (RZ).
        // data-v1: versión 2, `_sellos` vacío (solo tenía los de comida), desde y hasta 2026-11. Lo que se ve, igual antes y
        // después (`mismasComidasVistas`); si el mes perdiera el Desayuno, ya no.
        nombre: "Mudanza que junta con el mes: gana el sello más nuevo en cada ruta; sin sello, se queda la del mes; la red lo comprueba",
        ejecutar: () => {
          const DB = {
            version: 1, comidasCompletadas: { [F1]: { Comida: reg("d"), Desayuno: reg("x"), Merienda: reg("y") } },
            _sellos: { [r1("Comida")]: [T0 + HORA, "d"], [r1("Cena")]: [T0 + 3 * HORA, "dq"], [r1("Desayuno")]: [T0 + 4 * HORA, "dx"] },
          };
          const MB = {
            version: 1, mes: "2026-11", comidasCompletadas: { [F1]: { Comida: reg("m"), Cena: reg("mc"), Merienda: reg("z") } },
            _sellos: { [r1("Comida")]: [T0 + 2 * HORA, "m"], [r1("Cena")]: [T0 + 2 * HORA, "mc"] },
          };
          const ahora = T0 + DIA;
          const { e, resultados } = directa({ [D]: DB, [KM]: MB }, ["2026-11"], ahora);
          const roto = { ...e[KM], comidasCompletadas: { [F1]: { Comida: reg("m"), Merienda: reg("z") } } };
          return comparar(
            {
              resultados, mes: cj(e[KM]), datos: cj(e[D]),
              red: mismasComidasVistas(DB, [MB], e[D], [e[KM]], ahora), redRota: mismasComidasVistas(DB, [MB], e[D], [roto], ahora),
            },
            {
              resultados: "aplicada",
              mes: cj({
                version: 1, mes: "2026-11", comidasCompletadas: { [F1]: { Comida: reg("m"), Desayuno: reg("x"), Merienda: reg("z") } },
                _sellos: { [r1("Comida")]: [T0 + 2 * HORA, "m"], [r1("Cena")]: [T0 + 3 * HORA, "dq"], [r1("Desayuno")]: [T0 + 4 * HORA, "dx"] },
              }),
              datos: cj({ version: 2, _sellos: {}, comidasDesde: "2026-11", comidasHasta: "2026-11" }),
              red: true, redRota: false,
            }
          );
        },
      },
      {
        // Sellos del futuro (a las T0+1d, uno de T0+4d va más de 24 h por delante: hora 0): la Comida de data-v1 «fut» pierde
        // contra la del mes [T0, m]; la Cena de data-v1 «fut2», con el mes sin nada, pasa con su sello tal cual.
        nombre: "Mudanza con un sello de más de 24 h por delante: cuenta como hora 0, y si pasa, pasa con su sello tal cual",
        ejecutar: () => {
          const DC = { version: 1, comidasCompletadas: { [F1]: { Comida: reg("d"), Cena: reg("y") } }, _sellos: { [r1("Comida")]: [T0 + 4 * DIA, "fut"], [r1("Cena")]: [T0 + 4 * DIA, "fut2"] } };
          const MC = { version: 1, mes: "2026-11", comidasCompletadas: { [F1]: { Comida: reg("m") } }, _sellos: { [r1("Comida")]: [T0, "m"] } };
          const { e, resultados } = directa({ [D]: DC, [KM]: MC }, ["2026-11"], T0 + DIA);
          return comparar(
            { resultados, mes: cj(e[KM]) },
            {
              resultados: "aplicada",
              mes: cj({ version: 1, mes: "2026-11", comidasCompletadas: { [F1]: { Comida: reg("m"), Cena: reg("y") } }, _sellos: { [r1("Comida")]: [T0, "m"], [r1("Cena")]: [T0 + 4 * DIA, "fut2"] } }),
            }
          );
        },
      },
      {
        // M1 de la revisión del código de S5a: un «quitar» de la Cena del 20-nov con un sello de T0+4d (hora 0 a las T0+1d) y el
        // mes sin nada en esa ruta: el mes recibe solo ese sello (sin día vacío), y data-v1 se queda sin él ni el día vacío. Antes
        // del arreglo, el sello desaparecía de los dos sitios. Si el mes ya tiene un sello suyo en esa ruta (un «quitar» de
        // T0-1h), se queda el suyo: el «quitar» adelantado no se lleva (límite aceptado, en el comentario de la mudanza).
        nombre: "Mudanza: un «quitar» con un sello de más de 24 h por delante pasa al mes si el mes no tiene nada en esa ruta",
        ejecutar: () => {
          const r = r1("Cena");
          const DQ = { version: 1, comidasCompletadas: { [F1]: {} }, _sellos: { [r]: [T0 + 4 * DIA, "futq"] } };
          const a = directa({ [D]: DQ, [KM]: null }, ["2026-11"], T0 + DIA);
          const conSuyo = { version: 1, mes: "2026-11", comidasCompletadas: {}, _sellos: { [r]: [T0 - HORA, "m"] } };
          const b = directa({ [D]: DQ, [KM]: conSuyo }, ["2026-11"], T0 + DIA);
          // Un «quitar» con un sello dañado (`[0, ""]`) no se lleva: el mes no se crea vacío (ronda 2 de la revisión, S4), y
          // data-v1 queda en la 2 sin él.
          const c = directa({ [D]: { version: 1, comidasCompletadas: {}, _sellos: { [r]: [0, ""] } }, [KM]: null }, ["2026-11"], T0 + DIA);
          return comparar(
            { a: a.resultados, aMes: cj(a.e[KM]), aDatos: cj(a.e[D]), bMes: cj(b.e[KM]), cMes: json(c.e[KM]), cDatos: cj(c.e[D]) },
            {
              a: "aplicada", aMes: cj({ version: 1, mes: "2026-11", comidasCompletadas: {}, _sellos: { [r]: [T0 + 4 * DIA, "futq"] } }),
              aDatos: cj({ version: 2, _sellos: {}, comidasDesde: "2026-11", comidasHasta: "2026-11" }), bMes: cj(conSuyo),
              cMes: "null", cDatos: cj({ version: 2, _sellos: {}, comidasDesde: "2026-11", comidasHasta: "2026-11" }),
            }
          );
        },
      },
      {
        // §6.3, fila 2: una marca y la mudanza, en los dos órdenes (revisión del código de S5a, S2).
        // a) Antes la marca (data-v1 en la 1): va al legado con su sello [T0, p]; la mudanza la lleva al mes con ese sello y data-v1
        //    queda en la 2 sin comidas.
        // b) Antes la mudanza (data-v1 en la 1 sin comidas, con los dos campos ya en 2026-11): queda en la 2 con ellos; la marca
        //    [T0+1d+1, p2] va al mes y data-v1 no cambia (los campos ya lo cubren: el mismo objeto).
        nombre: "Una marca y la mudanza, en los dos órdenes: la comida acaba en el mes con su sello",
        ejecutar: () => {
          const r = ruta(F, "Comida");
          const a1 = aplicar({ [D]: { version: 1, comidasCompletadas: {} }, [KM]: null }, [poner("p", F, "Comida", R, T0)]).e;
          const a2 = directa(a1, ["2026-11"], T0 + DIA);
          const b1 = directa({ [D]: { version: 1, comidasCompletadas: {}, comidasDesde: "2026-11", comidasHasta: "2026-11" }, [KM]: null }, [], T0 + DIA);
          const b2 = aplicar(b1.e, [poner("p2", F, "Comida", R, T0 + DIA + 1)]);
          return comparar(
            {
              aMes: cj(a2.e[KM]), aDatos: cj(a2.e[D]),
              b1: `${b1.resultados}|${cj(b1.e[D])}`, b2: b2.resultados, bMes: cj(b2.e[KM]), bDatosIgual: b2.e[D] === b1.e[D],
            },
            {
              aMes: cj({ version: 1, mes: "2026-11", comidasCompletadas: { [F]: { Comida: R } }, _sellos: { [r]: [T0, "p"] } }),
              aDatos: cj({ version: 2, _sellos: {}, comidasDesde: "2026-11", comidasHasta: "2026-11" }),
              b1: `aplicada|${cj({ version: 2, comidasDesde: "2026-11", comidasHasta: "2026-11" })}`, b2: "aplicada",
              bMes: cj({ version: 1, mes: "2026-11", comidasCompletadas: { [F]: { Comida: R } }, _sellos: { [r]: [T0 + DIA + 1, "p2"] } }),
              bDatosIgual: true,
            }
          );
        },
      },
      {
        // Lo que no tiene mes se queda en data-v1 (v2), con su sello, y no vuelve a pedir la mudanza. Una cuenta sin comidas
        // en la versión 1 pasa a la 2 con los dos campos a null (o los que tuviera). Sin data-v1, hecha.
        nombre: "Mudanza: lo que no tiene mes se queda en data-v1; una cuenta sin comidas pasa a la 2; sin data-v1, «hecha»",
        ejecutar: () => {
          const DD = {
            version: 1, comidasCompletadas: { "2026-13-45": { Comida: R }, "2150-01-01": { Cena: R }, [F1]: { Comida: reg("d") } },
            _sellos: { [ruta("2026-13-45", "Comida")]: [T0, "z"], [r1("Comida")]: [T0, "d"] },
          };
          const d = directa({ [D]: DD, [KM]: null }, ["2026-11"], T0 + DIA);
          const sin = directa({ [D]: { version: 1, perfil: { nombre: "Ana" } } }, [], T0 + DIA);
          const conCampos = directa({ [D]: { version: 1, comidasDesde: "2026-11", comidasHasta: "2026-12" } }, [], T0 + DIA);
          const nada = directa({ [D]: null }, [], T0 + DIA);
          return comparar(
            {
              legado: mesesDelLegado(DD).join(","), dCc: cj(d.e[D].comidasCompletadas), dSellos: cj(d.e[D]._sellos), dMes: cj(d.e[KM].comidasCompletadas),
              dHay: hayLegadoQueMudar(d.e[D]), sin: cj(sin.e[D]), conCampos: `${conCampos.e[D].comidasDesde}..${conCampos.e[D].comidasHasta}|${conCampos.e[D].version}`,
              nada: nada.resultados,
            },
            {
              legado: "2026-11", dCc: cj({ "2026-13-45": { Comida: R }, "2150-01-01": { Cena: R } }), dSellos: cj({ [ruta("2026-13-45", "Comida")]: [T0, "z"] }),
              dMes: cj({ [F1]: { Comida: reg("d") } }), dHay: false, sin: cj({ version: 2, perfil: { nombre: "Ana" }, comidasDesde: null, comidasHasta: null }),
              conCampos: "2026-11..2026-12|2", nada: "hecha",
            }
          );
        },
      },
      {
        // La reescritura a ciegas de una copia de antes del motor (I10): data-v1 vuelve a la 1 con su legado viejo, sin sellos
        // ni los dos campos. El mes ya tenía la Comida [T0+1h, s1]: se queda; la Cena del 21-nov, que solo marcó esa copia (sin
        // sello), entra. data-v1 se rehace en la 2 con desde y hasta 2026-11. Y si esa copia desmarcó la Comida después
        // ([T0+2h, q2], un «quitar» más nuevo), el mes la quita con ese sello.
        nombre: "Re-mudanza tras una reescritura a ciegas: lo del legado sin sello no pisa el mes; lo nuevo entra; un «quitar» más nuevo gana",
        ejecutar: () => {
          const ME = { version: 1, mes: "2026-11", comidasCompletadas: { [F1]: { Comida: reg("m") } }, _sellos: { [r1("Comida")]: [T0 + HORA, "s1"] } };
          const a = directa({ [D]: { version: 1, comidasCompletadas: { [F1]: { Comida: reg("d") }, "2026-11-21": { Cena: reg("n") } } }, [KM]: ME }, ["2026-11"], T0 + DIA);
          const b = directa({ [D]: { version: 1, comidasCompletadas: { [F1]: {} }, _sellos: { [r1("Comida")]: [T0 + 2 * HORA, "q2"] } }, [KM]: ME }, ["2026-11"], T0 + DIA);
          return comparar(
            { a: cj(a.e[KM].comidasCompletadas), aSellos: cj(a.e[KM]._sellos), aDatos: cj(a.e[D]), b: cj(b.e[KM].comidasCompletadas), bSellos: cj(b.e[KM]._sellos) },
            {
              a: cj({ [F1]: { Comida: reg("m") }, "2026-11-21": { Cena: reg("n") } }), aSellos: cj({ [r1("Comida")]: [T0 + HORA, "s1"] }),
              aDatos: cj({ version: 2, comidasDesde: "2026-11", comidasHasta: "2026-11" }),
              b: cj({ [F1]: {} }), bSellos: cj({ [r1("Comida")]: [T0 + 2 * HORA, "q2"] }),
            }
          );
        },
      },
    ],
  };
}

function grupoDosAparatos() {
  // Dos aparatos con la misma cuenta y data-v1 en la versión 1 (la única que puede leer esta copia en S5a: con la 2,
  // `protegerVersiones` bloquearía). Las operaciones de comidas tocan data-v1 y el mes (que no está cargado: `sinCargar`).
  async function dos() {
    const m = crearMundo();
    const nube = crearNube(m);
    // Desde S5b una cuenta nueva nace en la 2: aquí se pone la 1 a propósito (los casos de la 2, en «dos aparatos con el registro
    // de la app», abajo).
    nube.escribirACiegas(D, JSON.stringify({ ...datosNuevos(), version: 1, comidasCompletadas: {} }));
    const A = crearAparato(m, nube, { nombre: "a" });
    const B = crearAparato(m, nube, { nombre: "b" });
    const a = await abrir(m, A, { registro: REG }, [D]);
    const b = await abrir(m, B, { registro: REG }, [D]);
    return { m, nube, A, B, a, b };
  }
  const comida = (p) => {
    const v = p.motor.valor(D);
    return v && v.comidasCompletadas && v.comidasCompletadas[F] ? json(v.comidasCompletadas[F].Comida) : "null";
  };
  return {
    grupo: "Comidas por meses (R4, S5a): dos aparatos con data-v1 en la versión 1",
    casos: [
      {
        // A marca la comida (sin haber cargado el mes: `sinCargar`). Se ve al momento («aplicada»), la transacción lee el mes
        // (no existe) y solo escribe data-v1 (como hasta ahora); B la ve sin recargar; el mes no se crea y las colas se vacían.
        nombre: "Con data-v1 en la 1, una comida marcada en A va al legado (sin crear el mes) y B la ve",
        ejecutar: async () => {
          const { m, nube, a, b } = await dos();
          const r = a.motor.hacer("ponerComida", { fecha: F, tipo: "Comida", registro: R });
          await m.avanzar(10000);
          return comparar(
            {
              hecho: r && r.resultado, nube: nube.doc(D).comidasCompletadas[F] ? json(nube.doc(D).comidasCompletadas[F].Comida) : "null",
              a: comida(a), b: comida(b), mes: json(nube.texto(KM)), escriturasMes: escriturasDe(nube, KM), colas: estadosCola(a) + estadosCola(b),
            },
            { hecho: "aplicada", nube: json(R), a: json(R), b: json(R), mes: "null", escriturasMes: 0, colas: "" }
          );
        },
      },
      {
        // B, sin conexión, marca la comida con RB a las t; un minuto después A la marca con R (hecha más tarde). Al volver B, la
        // suya pierde contra el sello de A en data-v1 («hecha», sin escribir): se queda R en todos.
        nombre: "Con data-v1 en la 1, la comida hecha más tarde gana aunque llegue antes",
        ejecutar: async () => {
          const { m, nube, B, a, b } = await dos();
          B.desconectar();
          await m.avanzar(0);
          b.motor.hacer("ponerComida", { fecha: F, tipo: "Comida", registro: reg("b") });
          await m.avanzar(MIN);
          a.motor.hacer("ponerComida", { fecha: F, tipo: "Comida", registro: R });
          await m.avanzar(5000);
          B.conectar();
          await m.avanzar(10000);
          return comparar(
            { nube: json(nube.doc(D).comidasCompletadas[F].Comida), a: comida(a), b: comida(b), mes: json(nube.texto(KM)), colas: estadosCola(a) + estadosCola(b) },
            { nube: json(R), a: json(R), b: json(R), mes: "null", colas: "" }
          );
        },
      },
    ],
  };
}
