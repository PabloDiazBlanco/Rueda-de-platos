// Casos del período en la cuenta (logica/periodo.js y el libro de firmas de logica/consentimientos.js; diseño en
// local/auditoria-2026-11/21-periodo-en-la-nube.md, §10): qué se guarda, quién puede guardarlo, qué queda al retirar el permiso y
// qué toca firmar. Los importa validacion/tests.js. No forma parte de la app.
// Los valores esperados se han calculado a mano a partir de las reglas, antes de ejecutar los casos.
//
// La previsión de siempre (`prediccionPeriodo`) tiene sus casos en tests.js; que un fallo no salga en el registro de errores, en
// registro-errores-pruebas.js; las reglas de Firestore, en functions/pruebas-reglas/.
import { aplicarOperacion } from "sincro-operaciones";
import { cubre } from "sincro-cola";
import { congelar } from "sincro-sellos";
import { registroDeLaApp } from "sincro-registro";
import {
  CLAVE_PERIODO, migrarPeriodoCuenta, listasDelPeriodo, opDiaPeriodo, queHacerConLaCopia, permisoDelPeriodo, permisoTrasBorrar, prediccionPeriodo,
} from "periodo";
import {
  VERSION_TEXTO_PERIODO, idFirmaPeriodo, pidePermisoPeriodo, siguienteFirmaAlDar, siguienteFirmaAlRetirar,
} from "consentimientos";
import { construirSerie } from "cuerpo-series";
import { comparar, T0, MIN, HORA, crearMundo, crearNube, crearAparato, abrir, estadosCola, resultadoDe, canon } from "./sincro-pruebas.js";

const K = CLAVE_PERIODO;
const REG = registroDeLaApp();
const V = "2027-01-05";
const V2 = "2027-03-01";
const MIO = "2026-12-01";
const OTRO = "2026-12-09";

const activar = (firma, version = V) => ["activarPeriodo", { version, firma }];
const poner = (fecha, dato, desde = 1) => ["ponerDiaPeriodo", { fecha, dato, desde }];
const quitar = (fecha, dato, desde = 1) => ["quitarDiaPeriodo", { fecha, dato, desde }];
const importar = (regla, relaciones = []) => ["importarPeriodo", { regla, relaciones }];
const borrar = (desde = 1, firma = desde) => ["borrarPeriodo", { desde, firma }];

// Pasa operaciones, en orden, sobre un documento (null = no existe). Cada una, con su minuto y su id; sin decirlos, un minuto más
// que la anterior y `o1`, `o2`...
function pasar(doc, ...ops) {
  let estados = { [K]: doc };
  const resultados = ops.map(([op, args, minuto, id], i) => {
    const entrada = congelar({ id: id || `o${i + 1}`, op, args, creada: T0 + (minuto ?? i + 1) * MIN, claves: [K], estado: "pendiente" });
    const r = aplicarOperacion(REG, entrada, estados, T0 + 24 * HORA, { directa: !!REG.operacion(op).soloDirecta });
    if (r.estados) estados = r.estados;
    return r.apartar || r.resultado;
  });
  return { doc: estados[K], resultados: resultados.join(",") };
}
const en = ([op, args], minuto, id) => [op, args, minuto, id];
const listas = (doc) => {
  const { regla, relaciones } = listasDelPeriodo(doc);
  return `${regla.join(" ")}|${relaciones.join(" ")}`;
};
const sellosDe = (doc) => Object.keys((doc && doc._sellos) || {}).sort().join(" ");

export function gruposPeriodoNube() {
  return [grupoDias(), grupoPermiso(), grupoFirmas(), grupoAparatos()];
}

function grupoDias() {
  return {
    grupo: "Período en la cuenta: los días",
    casos: [
      {
        nombre: "Sin permiso, marcar, quitar e importar se descartan y el documento no aparece",
        ejecutar: () => {
          const x = pasar(null, poner(MIO, "regla"), quitar(MIO, "regla"), importar([MIO]), poner(MIO, "regla", 0));
          return comparar({ r: x.resultados, doc: x.doc }, { r: "descartada,descartada,descartada,descartada", doc: null });
        },
      },
      {
        // El 1-dic, las dos cosas; quitar las relaciones deja la regla y los dos sellos. Quitar también la regla: el día desaparece.
        nombre: "Marcar crea el día; quitar un dato deja el otro y su sello; un día sin nada desaparece",
        ejecutar: () => {
          const x = pasar(null, activar(1), poner(MIO, "regla"), poner(MIO, "relaciones"), quitar(MIO, "relaciones"));
          const y = pasar(x.doc, en(quitar(MIO, "regla"), 9, "z"));
          return comparar(
            { r: x.resultados, doc: canon(x.doc), vacio: canon(y.doc.dias), sellos: sellosDe(y.doc) },
            {
              r: "aplicada,aplicada,aplicada,aplicada",
              doc: canon({
                version: 1, permiso: { activo: true, version: V, firma: 1, desde: 1 }, dias: { [MIO]: { regla: {} } },
                _sellos: { [`dias.${MIO}.regla`]: [T0 + 2 * MIN, "o2"], [`dias.${MIO}.relaciones`]: [T0 + 4 * MIN, "o4"] },
              }),
              vacio: "{}", sellos: `dias.${MIO}.regla dias.${MIO}.relaciones`,
            }
          );
        },
      },
      {
        // Marcada en el minuto 2 y quitada en el 5; llega después una marca hecha en el 3: no vuelve. Y la del 2, repetida, tampoco.
        nombre: "Gana lo hecho más tarde, llegue cuando llegue; repetir no cambia nada",
        ejecutar: () => {
          const x = pasar(null, en(activar(1), 1), en(poner(MIO, "regla"), 2, "a"), en(quitar(MIO, "regla"), 5, "b"), en(poner(MIO, "regla"), 3, "c"), en(poner(MIO, "regla"), 2, "a"));
          return comparar({ r: x.resultados, dias: canon(x.doc.dias) }, { r: "aplicada,aplicada,aplicada,hecha,hecha", dias: "{}" });
        },
      },
      {
        nombre: "Marcar un día que ya tiene detalle (de una versión más nueva) lo conserva; quitarlo se lo lleva y deja lo que no se conoce",
        ejecutar: () => {
          const base = { ...pasar(null, activar(1)).doc, dias: { [MIO]: { regla: { flujo: 3 }, animo: { nota: "x" } } } };
          return comparar(
            { puesto: canon(pasar(base, poner(MIO, "regla")).doc.dias), quitado: canon(pasar(base, quitar(MIO, "regla")).doc.dias) },
            { puesto: canon({ [MIO]: { regla: { flujo: 3 }, animo: { nota: "x" } } }), quitado: canon({ [MIO]: { animo: { nota: "x" } } }) }
          );
        },
      },
      {
        // En la cuenta: regla del 1-dic, y relaciones del 1-dic puestas y quitadas. El móvil trae regla 2-nov y 1-dic, relaciones 1-dic
        // y 5-nov, una fecha mal escrita y un día futuro. Entran 2-nov, 5-nov y el futuro; ni el 1-dic de relaciones ni «ayer».
        nombre: "Subir lo del móvil: solo lo que no está y nadie ha quitado, sin sello; repetido, «hecha»",
        ejecutar: () => {
          const base = pasar(null, activar(1), poner(MIO, "regla"), poner(MIO, "relaciones"), quitar(MIO, "relaciones")).doc;
          const subir = importar(["2026-11-02", MIO, "ayer", "2030-01-01"], [MIO, "2026-11-05"]);
          const x = pasar(base, en(subir, 8), en(subir, 9));
          return comparar(
            { r: x.resultados, listas: listas(x.doc), sellos: sellosDe(x.doc) },
            { r: "aplicada,hecha", listas: `2026-11-02 ${MIO} 2030-01-01|2026-11-05`, sellos: `dias.${MIO}.regla dias.${MIO}.relaciones` }
          );
        },
      },
      {
        // El 1-dic ya está en la cuenta, sin sello y con el detalle de una versión más nueva: subir la copia del móvil no lo vacía.
        nombre: "Subir lo del móvil no toca un día que ya estaba, con su detalle",
        ejecutar: () => {
          const base = { ...pasar(null, activar(1)).doc, dias: { [MIO]: { regla: { flujo: 3 } } } };
          const solo = pasar(base, importar([MIO]));
          const conOtro = pasar(base, importar([MIO, "2026-11-02"], [MIO]));
          return comparar(
            { solo: solo.resultados, igual: solo.doc === base, conOtro: canon(conOtro.doc.dias) },
            { solo: "hecha", igual: true, conOtro: canon({ [MIO]: { regla: { flujo: 3 }, relaciones: {} }, "2026-11-02": { regla: {} } }) }
          );
        },
      },
      {
        nombre: "Un día o un dato mal escritos, o una firma que no es un número, apartan la operación sin tocar nada",
        ejecutar: () => {
          const base = pasar(null, activar(1)).doc;
          const x = pasar(base, poner("ayer", "regla"), poner(MIO, "peso"), quitar(MIO, "__proto__"), ["activarPeriodo", { version: V, firma: "2" }], ["activarPeriodo", { firma: 2 }]);
          return comparar({ r: x.resultados, igual: x.doc === base }, { r: "lanza,lanza,lanza,lanza,lanza", igual: true });
        },
      },
      {
        nombre: "En la cola, quitar un dato sustituye a marcarlo; otro dato u otro día, no",
        ejecutar: () => {
          const e = ([op, args], id, ms) => congelar({ id, op, args, creada: T0 + ms, claves: [K], estado: "pendiente" });
          const puesta = e(poner(MIO, "regla"), "a", 0);
          const cubreA = (op) => cubre(REG, e(op, "b", 5), puesta);
          return comparar(
            { mismo: cubreA(quitar(MIO, "regla")), dato: cubreA(quitar(MIO, "relaciones")), dia: cubreA(quitar(OTRO, "regla")) },
            { mismo: true, dato: false, dia: false }
          );
        },
      },
      {
        // Hoy, 9-dic. Marcar hoy o antes, sí; mañana, no; quitar uno futuro que ya estaba (de antes de esta norma), sí.
        nombre: "Tocar un día: marca o quita con el `desde` de ahora; no se marca lo que aún no ha llegado; sin permiso, nada",
        ejecutar: () => {
          const doc = pasar(null, activar(1), poner(MIO, "regla"), poner("2026-12-20", "regla")).doc;
          const toca = (d, fecha, dato) => { const o = opDiaPeriodo(d, fecha, dato, OTRO); return o && `${o.op} ${o.args.fecha} ${o.args.dato} ${o.args.desde}`; };
          return comparar(
            {
              hoy: toca(doc, OTRO, "relaciones"), ya: toca(doc, MIO, "regla"), otroDato: toca(doc, MIO, "relaciones"), manana: toca(doc, "2026-12-10", "regla"), futuro: toca(doc, "2026-12-20", "regla"),
              sinDoc: toca(null, MIO, "regla"), retirado: toca(pasar(doc, borrar()).doc, MIO, "regla"), nuevo: toca(pasar(doc, borrar(), activar(3)).doc, MIO, "regla"),
            },
            {
              hoy: `ponerDiaPeriodo ${OTRO} relaciones 1`, ya: `quitarDiaPeriodo ${MIO} regla 1`, otroDato: `ponerDiaPeriodo ${MIO} relaciones 1`, manana: null, futuro: "quitarDiaPeriodo 2026-12-20 regla 1",
              sinDoc: null, retirado: null, nuevo: `ponerDiaPeriodo ${MIO} regla 3`,
            }
          );
        },
      },
      {
        // Dos reglas, 3-nov y 1-dic (28 días): la siguiente, el 29-dic. Con las listas de siempre y con la forma nueva, lo mismo.
        nombre: "La previsión y los informes dan lo mismo con la forma nueva que con las dos listas",
        ejecutar: () => {
          const regla = ["2026-11-03", "2026-11-04", MIO, "2026-12-02"];
          const doc = pasar(null, activar(1), importar([...regla].reverse(), [OTRO])).doc;
          const serie = (periodo) => construirSerie({ periodo, hoy: OTRO });
          const nueva = listasDelPeriodo(doc);
          return comparar(
            { listas: listas(doc), fecha: prediccionPeriodo(nueva).fecha, igual: canon(serie(nueva)) === canon(serie({ version: 1, regla, relaciones: [OTRO] })), sinDoc: listas(null) },
            { listas: `${regla.join(" ")}|${OTRO}`, fecha: "2026-12-29", igual: true, sinDoc: "|" }
          );
        },
      },
      {
        nombre: "La migración: sin documento, un período sin permiso; lo mal escrito fuera y lo desconocido dentro",
        ejecutar: () => {
          const m = migrarPeriodoCuenta({
            version: 1, permiso: { activo: "sí", version: 7, firma: -1, desde: 2.5, nuevo: 1 }, extra: 1, _sellos: { x: [1, "a"] },
            dias: { ayer: { regla: {} }, [MIO]: { regla: true, animo: 2 }, [OTRO]: { regla: null }, "2026-12-10": 5 },
          });
          const vacio = { version: 1, permiso: { activo: false, version: null, firma: 0, desde: 0 }, dias: {} };
          return comparar(
            { nulo: canon(migrarPeriodoCuenta(null)), lista: canon(migrarPeriodoCuenta([1])), m: canon(m) },
            { nulo: canon(vacio), lista: canon(vacio), m: canon({ version: 1, permiso: { activo: false, version: null, firma: 0, desde: 0, nuevo: 1 }, extra: 1, _sellos: { x: [1, "a"] }, dias: { [MIO]: { animo: 2 } } }) }
          );
        },
      },
    ],
  };
}

function grupoPermiso() {
  const conDatos = () => pasar(null, activar(1), poner(MIO, "regla"), poner(OTRO, "relaciones")).doc;
  return {
    grupo: "Período en la cuenta: dar y retirar el permiso",
    casos: [
      {
        // Los sellos llevan la fecha en el nombre: si quedara uno, seguiría escrito qué día hubo algo. Un campo que esta copia no
        // conoce, también fuera. Sin documento no hay nada que retirar: «descartada», y así no se firma una retirada.
        nombre: "Retirar vacía el documento: ni días, ni sellos, ni campos de una versión más nueva; solo queda el permiso",
        ejecutar: () => {
          const x = pasar({ ...conDatos(), sintomas: { [OTRO]: 1 } }, borrar(), borrar());
          return comparar(
            { r: x.resultados, doc: canon(x.doc), fechas: /2026-12/.test(JSON.stringify(x.doc)), sinDoc: pasar(null, borrar()).resultados },
            { r: "aplicada,hecha", doc: canon({ version: 1, permiso: { activo: false, version: V, firma: 1, desde: 1 }, dias: {} }), fechas: false, sinDoc: "descartada" }
          );
        },
      },
      {
        // La marca es de antes de retirar, pero con una hora muy posterior (un reloj adelantado): llegue antes o después de volver a
        // dar permiso, se descarta. La hecha con el permiso nuevo (firma 3) entra.
        nombre: "Lo de antes de retirar no vuelve, tampoco con un reloj adelantado; lo del permiso nuevo sí entra",
        ejecutar: () => {
          const vieja = en(poner("2026-12-10", "relaciones"), 600, "vieja");
          const x = pasar(conDatos(), en(borrar(), 5), vieja, en(activar(3), 7), vieja, en(poner("2026-12-11", "regla", 3), 8));
          return comparar({ r: x.resultados, listas: listas(x.doc), permiso: canon(x.doc.permiso) }, { r: "aplicada,descartada,aplicada,descartada,aplicada", listas: "2026-12-11|", permiso: canon({ activo: true, version: V, firma: 3, desde: 3 }) });
        },
      },
      {
        // Activar con una firma ya conocida: «hecha» si el permiso sigue activo, «descartada» si se ha retirado (la pantalla no puede
        // decir que está guardado).
        nombre: "Un borrado o una activación atrasados no tocan el permiso nuevo ni reactivan uno retirado",
        ejecutar: () => {
          const nuevo = pasar(conDatos(), borrar(), activar(3), poner(MIO, "regla", 3)).doc;
          const x = pasar(nuevo, borrar(1), activar(1), activar(3));
          const retirado = pasar(conDatos(), borrar(), activar(1));
          return comparar({ r: x.resultados, igual: x.doc === nuevo, retirado: retirado.resultados, activo: retirado.doc.permiso.activo }, { r: "descartada,hecha,hecha", igual: true, retirado: "aplicada,descartada", activo: false });
        },
      },
      {
        // Un documento con días y sin `activo` (o con el permiso roto): borrar tiene que vaciarlo, no decir que ya estaba.
        nombre: "Borrar vacía también un documento estropeado, con días y el permiso sin activar",
        ejecutar: () => {
          const { activo, ...sinActivo } = conDatos().permiso;
          const x = pasar(migrarPeriodoCuenta({ ...conDatos(), permiso: sinActivo }), borrar());
          const y = pasar(migrarPeriodoCuenta({ ...conDatos(), permiso: 5 }), borrar());
          return comparar(
            { antes: activo, x: x.resultados, docX: canon(x.doc), y: y.resultados, docY: canon(y.doc) },
            {
              antes: true, x: "aplicada", docX: canon({ version: 1, permiso: { activo: false, version: V, firma: 1, desde: 1 }, dias: {} }),
              y: "aplicada", docY: canon({ version: 1, permiso: { activo: false, version: null, firma: 1, desde: 0 }, dias: {} }),
            }
          );
        },
      },
      {
        // Borrado con la última firma en 1; otro aparato firma la 2 («dar») y no la activa; se repite el borrado leyendo ya la 2. El
        // documento se queda con la 2, y activarla no vale: hay que firmar otra vez.
        nombre: "Repetir un borrado apunta la firma más alta: un «dar» sin activar no reactiva después",
        ejecutar: () => {
          const x = pasar(conDatos(), borrar(1, 1), borrar(1, 2), activar(2));
          return comparar({ r: x.resultados, permiso: canon(x.doc.permiso) }, { r: "aplicada,aplicada,descartada", permiso: canon({ activo: false, version: V, firma: 2, desde: 1 }) });
        },
      },
      {
        // Se acepta otro texto (firma 2) sin haber retirado: `desde` sigue en 1, una marca que esperaba con ese número entra, y se
        // puede retirar.
        nombre: "Un texto nuevo sin haber retirado: sube la firma y no `desde`; lo que esperaba en la cola entra",
        ejecutar: () => {
          const x = pasar(conDatos(), activar(2, V2), poner("2026-12-12", "regla"));
          return comparar(
            { r: x.resultados, permiso: canon(x.doc.permiso), listas: listas(x.doc), borrar: pasar(x.doc, borrar(1, 2)).resultados },
            { r: "aplicada,aplicada", permiso: canon({ activo: true, version: V2, firma: 2, desde: 1 }), listas: `${MIO} 2026-12-12|${OTRO}`, borrar: "aplicada" }
          );
        },
      },
      {
        // La primera vez se cortó antes de activar (firma 1) y al volver el texto era otro (firma 2): nunca se ha retirado nada, así
        // que `desde` es 1 y lo del móvil sube. Tras retirar y volver a dar, no.
        nombre: "La copia del móvil sube si el permiso nunca se retiró, aunque la primera activación sea la firma 2; si se retiró, no",
        ejecutar: () => {
          const x = pasar(null, activar(2, V2), importar(["2026-11-02"]));
          const y = pasar(conDatos(), borrar(), activar(3), importar(["2026-11-02"]));
          return comparar({ desde: x.doc.permiso.desde, x: x.resultados, dias: listas(x.doc), y: y.resultados, nada: listas(y.doc) }, { desde: 1, x: "aplicada,aplicada", dias: "2026-11-02|", y: "aplicada,aplicada,descartada", nada: "|" });
        },
      },
      {
        nombre: "Qué hacer con la copia del móvil: esperar si nunca se dio, subirla si nunca se retiró, borrarla si se retiró alguna vez",
        ejecutar: () => {
          const doc = conDatos();
          return comparar(
            { sinLeer: queHacerConLaCopia(null), vacio: queHacerConLaCopia(migrarPeriodoCuenta(null)), activo: queHacerConLaCopia(doc), renovado: queHacerConLaCopia(pasar(doc, activar(2, V2)).doc), retirado: queHacerConLaCopia(pasar(doc, borrar()).doc), otraVez: queHacerConLaCopia(pasar(doc, borrar(), activar(3)).doc) },
            { sinLeer: "esperar", vacio: "esperar", activo: "subir", renovado: "subir", retirado: "borrar", otraVez: "borrar" }
          );
        },
      },
    ],
  };
}

function grupoFirmas() {
  const permiso = (activo, firma, version = V) => ({ activo, version, firma, desde: 1 });
  const NUNCA = permisoDelPeriodo(null);
  const u = (n, accion, version = V) => ({ n, accion, version });
  const texto = (f) => f && `${f.n} ${f.datos.accion} ${f.datos.version}`;
  const dar = (ultima, p, version = V) => texto(siguienteFirmaAlDar(ultima, p, version));
  const retirar = (ultima, p) => texto(siguienteFirmaAlRetirar(ultima, p));
  return {
    grupo: "Período en la cuenta: el libro de firmas",
    casos: [
      {
        nombre: "La forma de una firma (la que exigen las reglas), su nombre y la versión del texto",
        ejecutar: () => comparar(
          { firma: canon(siguienteFirmaAlDar(null, NUNCA, V)), id: idFirmaPeriodo(12), version: /^\d{4}-\d{2}-\d{2}$/.test(VERSION_TEXTO_PERIODO), porDefecto: siguienteFirmaAlDar(null, NUNCA).datos.version === VERSION_TEXTO_PERIODO },
          { firma: canon({ n: 1, datos: { tipo: "periodo", accion: "dar", version: V } }), id: "periodo-12", version: true, porDefecto: true }
        ),
      },
      {
        nombre: "La pantalla del permiso sale sin permiso, retirado o con el texto de antes",
        ejecutar: () => comparar(
          { nunca: pidePermisoPeriodo(NUNCA, V), activo: pidePermisoPeriodo(permiso(true, 1), V), retirado: pidePermisoPeriodo(permiso(false, 1), V), textoNuevo: pidePermisoPeriodo(permiso(true, 1), V2), sinVersion: pidePermisoPeriodo(permiso(true, 1, null), V) },
          { nunca: true, activo: false, retirado: true, textoNuevo: true, sinVersion: true }
        ),
      },
      {
        // Aceptado el texto de marzo (V2), en una copia de la app que solo conoce el de enero (V): ni lo pide ni firma encima. Si
        // después se retira, volver a dar desde esa copia sí firma el suyo, que es el que enseña.
        nombre: "Una copia sin actualizar no pide firmar su texto viejo encima de uno posterior",
        ejecutar: () => comparar(
          { pide: pidePermisoPeriodo(permiso(true, 2, V2), V), activo: dar(u(2, "dar", V2), permiso(true, 2, V2)), sinActivar: dar(u(2, "dar", V2), permiso(true, 1)), retirado: dar(u(3, "retirar", V2), permiso(false, 2, V2)) },
          { pide: false, activo: null, sinActivar: null, retirado: `4 dar ${V}` }
        ),
      },
      {
        // Cada fila, la última firma del libro frente al documento.
        nombre: "Al dar: la primera; nada si ya está firmada y falta activar; antes la retirada pendiente; la siguiente si se retiró o el texto es otro",
        ejecutar: () => comparar(
          {
            primera: dar(null, NUNCA), sinActivar: dar(u(1, "dar"), NUNCA), sinActivarOtroTexto: dar(u(1, "dar"), NUNCA, V2),
            retirada: dar(u(2, "retirar"), permiso(false, 1)), segundaSinActivar: dar(u(3, "dar"), permiso(false, 1)),
            pendiente: dar(u(1, "dar"), permiso(false, 1)), yaActivo: dar(u(1, "dar"), permiso(true, 1)), textoNuevo: dar(u(1, "dar"), permiso(true, 1), V2),
          },
          {
            primera: `1 dar ${V}`, sinActivar: null, sinActivarOtroTexto: `2 dar ${V2}`,
            retirada: `3 dar ${V}`, segundaSinActivar: null,
            pendiente: `2 retirar ${V}`, yaActivo: null, textoNuevo: `2 dar ${V2}`,
          }
        ),
      },
      {
        // «otroAparato»: tras borrar este, otro firmó la retirada (2) y volvió a dar (3). Firmar ahora «retirar» dejaría su permiso
        // activo con la última firma en retirada.
        nombre: "Al retirar: solo si la última firma es «dar» y el documento ya la conocía; ni dos veces, ni sobre un permiso nuevo de otro aparato",
        ejecutar: () => comparar(
          {
            normal: retirar(u(1, "dar"), permiso(false, 1)), yaFirmada: retirar(u(2, "retirar"), permiso(false, 1)), otroAparato: retirar(u(3, "dar"), permiso(false, 1)),
            activo: retirar(u(1, "dar"), permiso(true, 1)), nunca: retirar(null, NUNCA), sinActivar: retirar(u(1, "dar"), NUNCA),
          },
          { normal: `2 retirar ${V}`, yaFirmada: null, otroAparato: null, activo: null, nunca: null, sinActivar: null }
        ),
      },
      {
        // El documento conoce ya la retirada (firma 2): no hay nada a medias. No se firma otra, y volver a dar es la 3.
        nombre: "Con la última firma en «retirar» no se firma otra retirada, aunque el documento ya la conozca",
        ejecutar: () => comparar(
          { retirar: retirar(u(2, "retirar"), permiso(false, 2)), dar: dar(u(2, "retirar"), permiso(false, 2)) },
          { retirar: null, dar: `3 dar ${V}` }
        ),
      },
      {
        // Un texto nuevo firmado (2) y cortado antes de activar; después se retira. El borrado lleva la última firma leída (2) y el
        // documento la recuerda: la retirada se firma (3) y volver a dar pide una nueva (4), no vale la 2.
        nombre: "Retirar después de una renovación a medias se firma, y volver a dar pide una firma nueva",
        ejecutar: () => {
          const doc = pasar(null, activar(1), poner(MIO, "regla"), borrar(1, 2)).doc;
          return comparar(
            { firma: doc.permiso.firma, retirar: retirar(u(2, "dar", V2), doc.permiso), dar1: dar(u(2, "dar", V2), doc.permiso, V2), dar2: dar(u(3, "retirar", V2), doc.permiso, V2), dar3: dar(u(4, "dar", V2), doc.permiso, V2) },
            { firma: 2, retirar: `3 retirar ${V2}`, dar1: `3 retirar ${V2}`, dar2: `4 dar ${V2}`, dar3: null }
          );
        },
      },
    ],
  };
}

// Dos aparatos con el motor de verdad y la nube falsa.
function grupoAparatos() {
  const abrirDos = async (desfase = 0) => {
    const mundo = crearMundo();
    const nube = crearNube(mundo);
    const A = crearAparato(mundo, nube, { nombre: "a" });
    const B = crearAparato(mundo, nube, { nombre: "b", desfase });
    const a = await abrir(mundo, A, { registro: REG }, [K]);
    const b = await abrir(mundo, B, { registro: REG }, [K]);
    const directa = async (p, [op, args]) => (await p.motor.directa(op, args)).resultado;
    const hacer = (p, [op, args]) => p.motor.hacer(op, args).resultado;
    return { mundo, nube, A, B, a, b, directa, hacer };
  };
  return {
    grupo: "Período en la cuenta: dos aparatos",
    casos: [
      {
        nombre: "Dar permiso en uno y marcar: el otro lo ve; y al retirar, los dos se quedan sin nada",
        ejecutar: async () => {
          const { mundo, nube, a, b, directa, hacer } = await abrirDos();
          const r = [await directa(a, activar(1))];
          await mundo.avanzar(MIN);
          r.push(hacer(b, poner(MIO, "regla")));
          await mundo.avanzar(MIN);
          const visto = listas(a.motor.valor(K));
          r.push(await directa(a, borrar()));
          await mundo.avanzar(MIN);
          return comparar(
            { r: r.join(","), visto, enB: listas(b.motor.valor(K)), activo: permisoDelPeriodo(b.motor.valor(K)).activo, fechas: /2026-12/.test(nube.texto(K)) },
            { r: "aplicada,aplicada,aplicada", visto: `${MIO}|`, enB: "|", activo: false, fechas: false }
          );
        },
      },
      {
        // B marca sin conexión; A retira y vuelve a dar permiso; B recupera la red. Con su reloj en hora, dos horas adelantado y dos
        // atrasado: la marca se descarta y se avisa.
        nombre: "Marcar sin conexión, y retirar y volver a dar en el otro: la marca no vuelve, vaya como vaya el reloj",
        ejecutar: async () => {
          const salen = [];
          for (const desfase of [0, 2 * HORA, -2 * HORA]) {
            const { mundo, nube, B, a, b, directa, hacer } = await abrirDos(desfase);
            await directa(a, activar(1));
            await mundo.avanzar(MIN);
            B.desconectar();
            hacer(b, poner(OTRO, "relaciones"));
            await mundo.avanzar(MIN);
            await directa(a, borrar());
            await directa(a, activar(3));
            B.conectar();
            await mundo.avanzar(10 * MIN);
            salen.push([listas(nube.doc(K)), listas(b.motor.valor(K)), estadosCola(b), b.avisos.filter((x) => x.tipo === "descartada").map((x) => x.op).join(" ")].join("/"));
          }
          return comparar({ salen: salen.join(" · ") }, { salen: Array(3).fill("|/|//ponerDiaPeriodo").join(" · ") });
        },
      },
      {
        // Es el motivo de que sean directas: por la cola, el borrado se habría perdido al cerrar sesión.
        nombre: "Retirar y cerrar sesión en el acto: el servidor ya está vacío",
        ejecutar: async () => {
          const { nube, a, directa, hacer, mundo } = await abrirDos();
          await directa(a, activar(1));
          await mundo.avanzar(MIN);
          hacer(a, poner(OTRO, "relaciones"));
          await mundo.avanzar(MIN);
          const antes = listas(nube.doc(K));
          await directa(a, borrar());
          await a.motor.cerrar({ borrarCola: true });
          return comparar({ antes, despues: listas(nube.doc(K)), sellos: sellosDe(nube.doc(K)), activo: nube.doc(K).permiso.activo }, { antes: `|${OTRO}`, despues: "|", sellos: "", activo: false });
        },
      },
      {
        // `directa` no devuelve el documento, y lo que se ve cambia cuando llega la foto. Para firmar la retirada en ese momento, el
        // permiso sale de `permisoTrasBorrar`, y es el mismo que ha quedado en el servidor.
        nombre: "Recién borrado, antes de que llegue la foto, ya se sabe qué retirada firmar",
        ejecutar: async () => {
          const { mundo, nube, a, directa } = await abrirDos();
          await directa(a, activar(1));
          await mundo.avanzar(MIN);
          const antes = permisoDelPeriodo(a.motor.valor(K));
          const r = await directa(a, borrar(antes.desde, 1));
          const queda = permisoTrasBorrar(antes, 1);
          const firma = siguienteFirmaAlRetirar({ n: 1, accion: "dar", version: V }, queda);
          return comparar({ r, igual: canon(queda) === canon(nube.doc(K).permiso), firma: `${firma.n} ${firma.datos.accion}` }, { r: "aplicada", igual: true, firma: "2 retirar" });
        },
      },
      {
        // Libro: dar (1), retirar (2), dar (3), con el permiso activo desde la 3. B se quedó sin red viendo el de la 1; al volver, manda
        // retirar con lo que veía antes de que le llegue nada. Se descarta, el permiso nuevo y su día siguen, y la firma que le toca al
        // documento de verdad es ninguna.
        nombre: "Retirar con un permiso que ya no es el de ahora se descarta: ni borra ni deja nada que firmar",
        ejecutar: async () => {
          const { mundo, nube, B, a, b, directa, hacer } = await abrirDos();
          await directa(a, activar(1));
          await mundo.avanzar(MIN);
          B.desconectar();
          await directa(a, borrar());
          await directa(a, activar(3));
          await mundo.avanzar(MIN); // hasta que le llega la foto, A aún no ve el permiso nuevo y no puede marcar
          hacer(a, poner(OTRO, "regla", 3));
          await mundo.avanzar(MIN);
          const vista = permisoDelPeriodo(b.motor.valor(K)).desde;
          B.conectar();
          const r = await directa(b, borrar(vista, 3));
          await mundo.avanzar(MIN);
          const ahora = permisoDelPeriodo(nube.doc(K));
          return comparar(
            { vista, r, listas: listas(nube.doc(K)), activo: ahora.activo, firma: siguienteFirmaAlRetirar({ n: 3, accion: "dar", version: V }, ahora) },
            { vista: 1, r: "descartada", listas: `${OTRO}|`, activo: true, firma: null }
          );
        },
      },
      {
        nombre: "Sin conexión, dar, subir y borrar fallan en el momento y no quedan para después; nunca van por la cola",
        ejecutar: async () => {
          const { mundo, nube, A, a, directa, hacer } = await abrirDos();
          await directa(a, activar(1));
          await mundo.avanzar(MIN);
          hacer(a, poner(MIO, "regla"));
          await mundo.avanzar(MIN);
          A.desconectar();
          const fallan = [];
          for (const op of [activar(2), importar(["2026-11-02"]), borrar()]) fallan.push((await resultadoDe(directa(a, op))) !== "ok");
          const cola = estadosCola(a);
          A.conectar();
          await mundo.avanzar(10 * MIN);
          const porLaCola = [activar(2), importar([]), borrar()].map((op) => { try { hacer(a, op); return "va"; } catch { return "no"; } });
          return comparar({ fallan: fallan.join(","), cola, nube: listas(nube.doc(K)), firma: nube.doc(K).permiso.firma, porLaCola: porLaCola.join(",") }, { fallan: "true,true,true", cola: "", nube: `${MIO}|`, firma: 1, porLaCola: "no,no,no" });
        },
      },
      {
        // La escritura llega y la respuesta no: la app recibe un error. Repetir da «hecha» y no toca nada.
        nombre: "Respuesta perdida al borrar: ya está borrado, y repetirlo no hace daño",
        ejecutar: async () => {
          const { mundo, nube, a, directa, hacer } = await abrirDos();
          await directa(a, activar(1));
          await mundo.avanzar(MIN);
          hacer(a, poner(MIO, "regla"));
          await mundo.avanzar(MIN);
          nube.perderRespuesta = "fallar";
          const primera = await resultadoDe(directa(a, borrar()));
          const trasUna = nube.texto(K);
          const segunda = await directa(a, borrar());
          return comparar({ falla: primera !== "ok", vacio: listas(JSON.parse(trasUna)), segunda, igual: nube.texto(K) === trasUna }, { falla: true, vacio: "|", segunda: "hecha", igual: true });
        },
      },
      {
        // Los dos traen lo suyo: A, regla del 2-nov y del 1-dic; B, regla del 1-dic y relaciones del 9. Entre medias, en la cuenta se
        // quita el 2-nov. Queda la unión, sin el quitado.
        nombre: "Dos móviles suben lo que tenían: se juntan, y lo que se quitó entre medias no reaparece",
        ejecutar: async () => {
          const { mundo, nube, a, b, directa, hacer } = await abrirDos();
          await directa(a, activar(1));
          const r = [await directa(a, importar(["2026-11-02", MIO]))];
          await mundo.avanzar(MIN);
          hacer(a, quitar("2026-11-02", "regla"));
          await mundo.avanzar(MIN);
          r.push(await directa(b, importar(["2026-11-02", MIO], [OTRO])));
          await mundo.avanzar(MIN);
          return comparar({ r: r.join(","), nube: listas(nube.doc(K)), enA: listas(a.motor.valor(K)) }, { r: "aplicada,aplicada", nube: `${MIO}|${OTRO}`, enA: `${MIO}|${OTRO}` });
        },
      },
      {
        // Un documento que no es JSON: Período falla y el diario del cuerpo carga igual.
        nombre: "Un documento del período estropeado no impide cargar lo demás",
        ejecutar: async () => {
          const mundo = crearMundo();
          const nube = crearNube(mundo);
          nube.escribirACiegas(K, "{roto");
          const p = await abrir(mundo, crearAparato(mundo, nube, { nombre: "a" }), { registro: REG }, []);
          const periodo = resultadoDe(p.motor.cargar(K));
          const diario = resultadoDe(p.motor.cargar("rueda-de-platos:cuerpo-diario-v1"));
          await mundo.avanzar(MIN);
          return comparar({ periodo: await periodo, diario: await diario, intacto: nube.texto(K) }, { periodo: "ilegible", diario: "ok", intacto: "{roto" });
        },
      },
    ],
  };
}
