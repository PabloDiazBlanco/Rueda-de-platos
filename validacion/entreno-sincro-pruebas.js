// Casos del entreno en el motor de sincronización entre aparatos (R4, subtareas S3a y S3b). Diseño:
// local/auditoria-2026-11/15-r4-s3-entreno.md (versión 2.1, aprobado por Pablo el 22-nov-2026; §8, las pruebas). Las
// operaciones están en logica/entreno-operaciones.js; lo nuevo del motor (claves con plantilla, `sinCargar` y base
// provisional, confirmadas que esperan a las fotos de lo que escribieron, `leer` y `directa`), en logica/sincro-motor.js.
// Los importa validacion/tests.js. No forma parte de la app.
//
// Los casos de S3a montan un registro solo con el entreno (con `juntarAreas`, como el de la app), más unas operaciones de
// prueba que la app no tiene (una sobre los meses que no es `sinCargar`, otra de dos claves). Los de S3b, cuando el entreno
// ya está en el registro de la app, usan **el de verdad** (`registroDeLaApp`): lo que manda cada pantalla
// (`opGuardarRutina`, `argsEditarSesion`…), el paso de las copias viejas del aparato y la app con dos aparatos.
// Tres clases de casos, como los de data-v1 (validacion/sincro-datos-pruebas.js):
// - **cada operación sobre documentos pequeños escritos a mano**, aplicada como lo hacen la transacción y la pantalla
//   (`aplicarOperacion`): determinista, idempotente (repetida, «hecha»), descartada cuando falta lo que edita;
// - **el índice**: anotar dos veces no cambia nada, y lo incremental da lo mismo que rehacerlo;
// - **el motor con la nube falsa** (validacion/sincro-pruebas.js): un aparato y dos, con y sin conexión.
// Los valores esperados se han calculado a mano a partir de las reglas, antes de ejecutar los casos (las cuentas, en el
// comentario de cada uno). Las sesiones empiezan a mediodía UTC: en hora de España son del mismo día y mes.

import { congelar, iguales } from "sincro-sellos";
import { crearRegistro, aplicarOperacion } from "sincro-operaciones";
import { cubre, claveCola } from "sincro-cola";
import { juntarAreas, registroDeLaApp } from "sincro-registro";
import {
  claveMes, indiceVacio, reconstruirIndice, anotarSesionMotor, migrarIndiceMotor, hayQueRehacerIndice, VERSION_CALCULO_INDICE,
  leerCopiasViejasEntreno,
} from "entreno-almacen";
import {
  CLAVE_CATALOGO, CLAVE_INDICE, CLAVE_BORRADOR, CLAVES_ENTRENO, PATRONES_ENTRENO, OPERACIONES_ENTRENO, podarBorrador,
  defsDeSesion, mesDeLaSesion, estaCerrada, DIAS_CIERRES, opGuardarRutina, opEditarPropio, opPersonalizar, opAjustes, opAviso,
  opPonerBorrador, argsEditarSesion, opsDeLasCopiasViejas, hacerLasCopiasViejas, colaViejaQueQueda, copiasViejasSinPasar,
} from "entreno-operaciones";
import { ejercicioPorId } from "entreno-ejercicios";
import { comparar, json, T0, MIN, HORA, DIA, crearMundo, crearNube, crearAparato, abrir, estadosCola, escriturasDe, resultadoDe } from "./sincro-pruebas.js";

const CAT = CLAVE_CATALOGO;
const IND = CLAVE_INDICE;
const BOR = CLAVE_BORRADOR;
const M10 = "2026-10";
const M11 = "2026-11";
const M12 = "2026-12";
const K10 = claveMes(M10);
const K11 = claveMes(M11);
const K12 = claveMes(M12);
// Un ejercicio de la biblioteca de peso y repeticiones, con barra (sin «×2»): récords pesoMax, e1rm, mejorSerie y volumen.
const EJ = "ex_press_banca_barra";
const DEFS = { [EJ]: { tipo: "peso_reps", pareja: false, unilateral: false } };

// Una operación de prueba sobre los meses que **no** es `sinCargar` (en el entreno de verdad, a los meses solo llegan
// `terminarSesion` y las directas): para comprobar que sobre un mes provisional se rechaza.
const OPS_PRUEBA = {
  tocarMes: {
    claves: (a) => [claveMes(a.mes)],
    aplicar(estados, a) {
      const d = estados[claveMes(a.mes)];
      return d ? { resultado: "aplicada", estados: { [claveMes(a.mes)]: { ...d, tocado: true } } } : { resultado: "descartada" };
    },
  },
  // Escribe dos claves (el catálogo y el borrador) y, si el catálogo ya tiene su marca, da «hecha» sin volver a tocar el
  // borrador: como era `terminarSesion` antes del §14 del diseño. Sirve para comprobar la regla de las confirmadas que
  // esperan a la foto de todo lo que escribieron (M4 de la revisión de S3a).
  dosClaves: {
    claves: () => [CAT, BOR],
    aplicar(estados, a, ctx) {
      const cat = estados[CAT] || { version: 1, propios: [], personalizados: {}, rutinas: [], ajustes: {}, aviso: {}, importaciones: [] };
      if (cat.marca === ctx.id) return { resultado: "hecha" };
      const bor = estados[BOR] || { version: 1, sesion: null };
      return { resultado: "aplicada", estados: { [CAT]: { ...cat, marca: ctx.id }, [BOR]: { ...bor, marca: ctx.id } } };
    },
  },
};
const REG_E = crearRegistro(juntarAreas([{ area: "entreno", claves: CLAVES_ENTRENO, patrones: PATRONES_ENTRENO, operaciones: { ...OPERACIONES_ENTRENO, ...OPS_PRUEBA } }]));
// El registro de la app (el que crea auth-bootstrap.jsx), con el entreno dentro desde S3b.
const REG_APP = registroDeLaApp();

// Una sesión terminada: `series` series hechas del press de banca, de `kg` kg × 5.
function ses(id, { inicio = "2026-11-19T12:00:00.000Z", series = 1, kg = 100, rutinaId = null, actualizado = T0, nombre = "Empuje", lote } = {}) {
  return {
    id, nombre, rutinaId, inicio, fin: inicio, pausas: [], esfuerzo: null, nota: "", gimnasio: null,
    ejercicios: [{ inst: `${id}_e1`, ejercicioId: EJ, series: Array.from({ length: series }, (_, k) => ({ id: `${id}_s${k}`, tipo: "normal", kg, reps: 5, hecha: true })) }],
    actualizado, ...(lote ? { lote, origen: "importado:hevy" } : {}),
  };
}
const mes = (m, sesiones, extra = {}) => congelar({ version: 1, mes: m, sesiones, ...extra });
const catalogoBase = (rutinas = []) => ({ version: 1, propios: [], personalizados: {}, rutinas, ajustes: {}, aviso: {}, importaciones: [] });
const borrador = (sesion, extra = {}) => congelar({ version: 1, sesion, actualizado: sesion ? sesion.actualizado : 0, ...extra });

const entradaE = (id, op, args, creada) => congelar({ id, op, args, creada, claves: REG_E.clavesDe({ op, args }) || [], estado: "pendiente" });
// Aplica unas entradas en orden sobre unos documentos (las claves que falten, como «no existe») y devuelve lo que queda y
// cada resultado. Con `directa`, como `motor.directa`.
function aplicarE(docs, entradas, { ahora = T0 + HORA, directa = false } = {}) {
  let e = congelar({ ...docs });
  const res = [];
  for (const x of entradas) {
    const conTodas = { ...e };
    for (const c of REG_E.clavesDe(x) || []) if (!Object.prototype.hasOwnProperty.call(conTodas, c)) conTodas[c] = null;
    const r = aplicarOperacion(REG_E, x, congelar(conTodas), ahora, { directa });
    if (r.apartar) {
      res.push("apartada:" + r.apartar);
      continue;
    }
    res.push(r.resultado + (r.repetir ? ":" + r.repetir.join("+") : ""));
    e = r.estados;
  }
  return { docs: e, resultados: res.join(",") };
}
// Pide una clave y deja correr el tiempo virtual para que llegue su primera foto (la nube falsa las entrega con un
// temporizador, como Firestore, que nunca la da en el mismo momento).
async function cargarYa(m, p, clave) {
  const promesa = p.motor.cargar(clave);
  await m.avanzar(0);
  return promesa;
}
const idsDe = (m) => (m ? (m.sesiones || []).map((s) => s.id).join(",") : null);
const sellosDe = (d) => Object.keys((d && d._sellos) || {}).sort().join(",");

export function gruposEntrenoSincro() {
  return [grupoOperaciones(), grupoIndice(), grupoDirectas(), grupoMotorPlantillas(), grupoDosAparatos(), grupoPantallas(), grupoCopiasViejas(), grupoAppDosAparatos()];
}

// ---------- Operaciones del catálogo y del entreno en curso ----------
function grupoOperaciones() {
  const rutina = { id: "r1", nombre: "Empuje", carpeta: null, ejercicios: [], actualizado: "2026-11-19" };
  return {
    grupo: "Entreno (R4, S3a): las operaciones del catálogo y del entreno en curso",
    casos: [
      {
        // Crear (t1) → aplicada; la misma otra vez → hecha; editar el nombre (t2) → aplicada; editar una que no está →
        // descartada; quitar (t4) → aplicada; una creación atrasada (t3 < t4) → hecha (el sello de quitar gana); una edición
        // posterior (t5) de la quitada → descartada.
        nombre: "Rutinas: crear, repetir, editar, editar una que no está, quitar, y una creación o edición atrasadas",
        ejecutar: () => {
          const c1 = entradaE("c1", "crearRutina", { rutina }, T0 + 1);
          const { docs, resultados } = aplicarE({}, [
            c1, c1,
            entradaE("e1", "editarRutina", { id: "r1", cambios: { nombre: "Pecho" } }, T0 + 2),
            entradaE("e2", "editarRutina", { id: "r9", cambios: { nombre: "X" } }, T0 + 2),
            entradaE("q1", "quitarRutina", { id: "r1" }, T0 + 4),
            entradaE("c2", "crearRutina", { rutina }, T0 + 3),
            entradaE("e3", "editarRutina", { id: "r1", cambios: { nombre: "Z" } }, T0 + 5),
          ]);
          return comparar({ resultados, rutinas: docs[CAT].rutinas.length, sello: json(docs[CAT]._sellos["rutinas.r1"]) }, {
            resultados: "aplicada,hecha,aplicada,descartada,aplicada,hecha,descartada", rutinas: 0, sello: json([T0 + 4, "q1"]),
          });
        },
      },
      {
        // Dos aparatos editan la misma rutina: el nombre (t10) y la carpeta (t5, llega después): se quedan los dos (la
        // carpeta no tenía sello). Otro nombre hecho antes (t8) que llega el último pierde contra el de t10: hecha.
        nombre: "Rutinas: campos distintos editados en dos aparatos se quedan los dos; el mismo campo, el cambio hecho más tarde",
        ejecutar: () => {
          const base = { [CAT]: congelar({ version: 1, propios: [], personalizados: {}, rutinas: [rutina], ajustes: {}, aviso: {}, importaciones: [] }) };
          const { docs, resultados } = aplicarE(base, [
            entradaE("a", "editarRutina", { id: "r1", cambios: { nombre: "A" } }, T0 + 10),
            entradaE("b", "editarRutina", { id: "r1", cambios: { carpeta: "Lunes" } }, T0 + 5),
            entradaE("c", "editarRutina", { id: "r1", cambios: { nombre: "C" } }, T0 + 8),
          ]);
          const r = docs[CAT].rutinas[0];
          return comparar({ resultados, nombre: r.nombre, carpeta: r.carpeta }, { resultados: "aplicada,aplicada,hecha", nombre: "A", carpeta: "Lunes" });
        },
      },
      {
        // Personalizar crea la entrada del ejercicio (es de la cuenta) con el favorito con su valor; el aviso de grupos, por
        // grupo: el de pecho (t10) y el de pierna (t5, llega después) se quedan los dos; archivar un propio que no está →
        // descartada; repetir el mismo ajuste (la misma entrada) → hecha.
        nombre: "Personalizar, ajustes, avisos por grupo y archivar un propio",
        ejecutar: () => {
          const aj = entradaE("aj", "editarAjustes", { cambios: { descansoSeg: 90 } }, T0 + 3);
          const { docs, resultados } = aplicarE({}, [
            entradaE("p", "personalizar", { id: EJ, cambios: { favorito: true } }, T0 + 1),
            entradaE("g1", "ponerAviso", { cambios: { grupos: { pecho: "2026-11-19" } } }, T0 + 10),
            entradaE("g2", "ponerAviso", { cambios: { grupos: { pierna: "2026-11-18" } } }, T0 + 5),
            entradaE("ar", "archivarPropio", { id: "exp_no" }, T0 + 6),
            aj, aj,
          ]);
          const c = docs[CAT];
          return comparar({ resultados, favorito: c.personalizados[EJ].favorito, grupos: json(c.aviso.grupos), descanso: c.ajustes.descansoSeg }, {
            resultados: "aplicada,aplicada,aplicada,descartada,aplicada,hecha", favorito: true, grupos: json({ pecho: "2026-11-19", pierna: "2026-11-18" }), descanso: 90,
          });
        },
      },
      {
        // El borrador: poner X (t1) → aplicada; la misma otra vez → hecha; una más vieja (t0) → hecha; descartar X (t3, a
        // la hora 777) → aplicada, vacío, `actualizado` 777, `cerrada.X`; volver a poner X (t4) → hecha (cerrada); y una X
        // en un borrador de antes del motor con `cerradas: { X }` → hecha.
        nombre: "Entreno en curso: poner, repetir, uno más viejo, descartar y una sesión ya cerrada (también por el `cerradas` de S0b)",
        ejecutar: () => {
          const X = ses("X");
          const p1 = entradaE("p1", "ponerBorrador", { sesion: X }, T0 + 1);
          const { docs, resultados } = aplicarE({}, [
            p1, p1,
            entradaE("p0", "ponerBorrador", { sesion: { ...X, nombre: "viejo" } }, T0),
            entradaE("d", "descartarBorrador", { sesionId: "X", hora: 777 }, T0 + 3),
            entradaE("p4", "ponerBorrador", { sesion: X }, T0 + 4),
          ]);
          const viejo = aplicarE({ [BOR]: borrador(null, { cerradas: { X: 5 } }) }, [entradaE("p5", "ponerBorrador", { sesion: X }, T0 + 9)]);
          return comparar({ resultados, sesion: docs[BOR].sesion, actualizado: docs[BOR].actualizado, cerrada: estaCerrada(docs[BOR], "X"), viejo: viejo.resultados }, {
            resultados: "aplicada,hecha,hecha,aplicada,hecha", sesion: null, actualizado: 777, cerrada: true, viejo: "hecha",
          });
        },
      },
      {
        // Empezar Y reemplazando a X (en curso) cierra X: un `ponerBorrador` posterior de X (t9) → hecha. Descartar una
        // sesión que no es la que está en curso solo la marca como cerrada (Y sigue en curso).
        nombre: "Entreno en curso: reemplazar uno cierra el anterior; descartar otra sesión no vacía el borrador",
        ejecutar: () => {
          const X = ses("X");
          const Y = ses("Y");
          const { docs, resultados } = aplicarE({ [BOR]: borrador(X) }, [
            entradaE("y", "ponerBorrador", { sesion: Y, reemplaza: "X" }, T0 + 5),
            entradaE("x", "ponerBorrador", { sesion: X }, T0 + 9),
            entradaE("dz", "descartarBorrador", { sesionId: "Z", hora: 1 }, T0 + 10),
          ]);
          return comparar({ resultados, enCurso: docs[BOR].sesion.id, x: estaCerrada(docs[BOR], "X"), z: estaCerrada(docs[BOR], "Z") }, {
            resultados: "aplicada,hecha,aplicada", enCurso: "Y", x: true, z: true,
          });
        },
      },
      {
        // Compactar: un `ponerBorrador` cubre a otro anterior (los dos declaran solo la sesión en curso); no a uno con
        // `reemplaza` (declara también ese cierre) ni a un `terminarSesion` (no declara datos: no se compacta nunca).
        nombre: "Compactar: un `ponerBorrador` sustituye a otro, nunca a uno que reemplaza ni a un cierre",
        ejecutar: () => {
          const X = ses("X");
          const viejo = entradaE("v", "ponerBorrador", { sesion: X }, T0 + 1);
          const conReemplazo = entradaE("r", "ponerBorrador", { sesion: X, reemplaza: "W" }, T0 + 1);
          const terminar = entradaE("t", "terminarSesion", { sesion: X, mes: M11, defs: DEFS, pesoCorporal: 80 }, T0 + 1);
          const nuevo = entradaE("n", "ponerBorrador", { sesion: { ...X, nombre: "otro" } }, T0 + 2);
          return comparar({ a: cubre(REG_E, nuevo, viejo), b: cubre(REG_E, nuevo, conReemplazo), c: cubre(REG_E, nuevo, terminar) }, { a: true, b: false, c: false });
        },
      },
      {
        // Terminar X (2 series, 100 kg × 5) sin mes, sin índice y con X en curso: el mes se crea con X y su sello; el índice
        // parte de indiceVacio() (calculo 2, rutinas {}) con 2026-11: 1, «la última vez» de X con 2 series y pesoMax 100; el
        // borrador queda vacío con `actualizado` = el de X (T0) y X cerrada. Repetida (respuesta perdida) → hecha.
        nombre: "Terminar: mete la sesión en su mes, pone al día el índice y la cierra; repetida, no cambia nada",
        ejecutar: () => {
          const X = ses("X", { series: 2 });
          const t = entradaE("t", "terminarSesion", { sesion: X, mes: M11, defs: DEFS, pesoCorporal: 80 }, T0 + 1);
          const { docs, resultados } = aplicarE({ [BOR]: borrador(X) }, [t, t]);
          const i = docs[IND];
          return comparar({
            resultados, mes: idsDe(docs[K11]), sellosMes: sellosDe(docs[K11]), meses: json(i.meses), calculo: i.calculo, rutinas: json(i.rutinas),
            ultima: i.ejercicios[EJ].ultima.series.length, pesoMax: i.ejercicios[EJ].records.pesoMax.valor, sesion: docs[BOR].sesion, actualizado: docs[BOR].actualizado,
            cerrada: estaCerrada(docs[BOR], "X"),
          }, {
            resultados: "aplicada,hecha", mes: "X", sellosMes: "sesiones.X", meses: json({ [M11]: 1 }), calculo: VERSION_CALCULO_INDICE, rutinas: json({}),
            ultima: 2, pesoMax: 100, sesion: null, actualizado: T0, cerrada: true,
          });
        },
      },
      {
        // Una sesión borrada de su mes (sello `sesiones.X` y no está) no vuelve con un terminar atrasado: el mes y el índice
        // no se tocan; el borrador sí se cierra.
        nombre: "Terminar una sesión que se borró de su mes no la vuelve a crear",
        ejecutar: () => {
          const X = ses("X");
          const borrado = mes(M11, [], { _sellos: { "sesiones.X": [T0 + 5, "q"] } });
          const { docs, resultados } = aplicarE({ [K11]: borrado, [BOR]: borrador(X) }, [entradaE("t", "terminarSesion", { sesion: X, mes: M11, defs: DEFS, pesoCorporal: 80 }, T0 + 1)]);
          return comparar({ resultados, mesIgual: docs[K11] === borrado, indice: docs[IND], cerrada: estaCerrada(docs[BOR], "X") }, { resultados: "aplicada", mesIgual: true, indice: null, cerrada: true });
        },
      },
      {
        // D4: en el mes ya está X con 2 series (la terminó otro aparato, que también la anotó en el índice). Una terminada con 3
        // la sustituye, y el índice pasa a tener sus 3 series en «la última vez» sin contarla otra vez (1 sesión); con 1, no
        // (y, con el borrador ya cerrado y el índice ya al día, hecha); con 3 pero con X corregida en el mes (sello
        // `sesiones.X.nombre`), tampoco.
        nombre: "D4: la misma sesión terminada en dos aparatos se queda con más series, salvo que se haya corregido",
        ejecutar: () => {
          const X2 = ses("X", { series: 2 });
          const enMes = mes(M11, [X2], { _sellos: { "sesiones.X": [T0, "otro"] } });
          const indice = congelar(anotarSesionMotor(null, X2, { mes: M11, cuenta: 1, ejercicioDe: (id) => DEFS[id], pesoCorporal: 80 }));
          const cerrado = borrador(null, { _sellos: { "cerrada.X": [T0, "otro"] } });
          const terminar = (series) => entradaE("t" + series, "terminarSesion", { sesion: ses("X", { series }), mes: M11, defs: DEFS, pesoCorporal: 80 }, T0 + 5);
          const mas = aplicarE({ [K11]: enMes, [IND]: indice, [BOR]: cerrado }, [terminar(3)]);
          const menos = aplicarE({ [K11]: enMes, [IND]: indice, [BOR]: cerrado }, [terminar(1)]);
          const corregido = mes(M11, [X2], { _sellos: { "sesiones.X": [T0, "otro"], "sesiones.X.nombre": [T0 + 1, "c"] } });
          const conCorreccion = aplicarE({ [K11]: corregido, [IND]: indice, [BOR]: cerrado }, [terminar(3)]);
          const ej = mas.docs[IND].ejercicios[EJ];
          return comparar({
            mas: mas.resultados, seriesMas: mas.docs[K11].sesiones[0].ejercicios[0].series.length, ultima: ej.ultima.series.length, sesiones: ej.sesiones,
            menos: menos.resultados, corregida: conCorreccion.resultados,
          }, { mas: "aplicada", seriesMas: 3, ultima: 3, sesiones: 1, menos: "hecha", corregida: "hecha" });
        },
      },
      {
        // Un índice de una versión más nueva (calculo 3) sin `rutinas`: terminar una sesión de la rutina rt1 no crea `rutinas`
        // ni toca `calculo`, y suma el mes nuevo (2026-10: 4 se queda; 2026-11: 1).
        nombre: "Terminar no toca `calculo` ni crea `rutinas`: la señal de rehacer el índice no se pierde",
        ejecutar: () => {
          const indice = congelar({ version: 1, calculo: 3, meses: { [M10]: 4 }, ejercicios: {} });
          const { docs } = aplicarE({ [IND]: indice, [BOR]: borrador(null) }, [entradaE("t", "terminarSesion", { sesion: ses("X", { rutinaId: "rt1" }), mes: M11, defs: DEFS, pesoCorporal: 80 }, T0 + 1)]);
          return comparar({ calculo: docs[IND].calculo, rutinas: "rutinas" in docs[IND], meses: json(docs[IND].meses) }, { calculo: 3, rutinas: false, meses: json({ [M10]: 4, [M11]: 1 }) });
        },
      },
      {
        // Con el mes aún sin leer (provisional: «no existe»), el índice que ya contaba 5 sesiones en diciembre no baja a 1:
        // máx(5, 1) = 5 (§4.1 del diseño; no le suma la nueva hasta volver la red).
        nombre: "Terminar en un mes provisional no baja la cuenta del índice",
        ejecutar: () => {
          const indice = congelar({ ...indiceVacio(), meses: { [M12]: 5 } });
          const { docs } = aplicarE({ [IND]: indice, [BOR]: borrador(null) }, [entradaE("t", "terminarSesion", { sesion: ses("X", { inicio: "2026-12-01T12:00:00.000Z" }), mes: M12, defs: DEFS, pesoCorporal: 80 }, T0 + 1)]);
          return comparar({ meses: docs[IND].meses[M12], mes: idsDe(docs[K12]) }, { meses: 5, mes: "X" });
        },
      },
      {
        // La poda del borrador: un cierre de hace 61 días se va; uno de hace 10 y el sello de la sesión (100 días) se quedan.
        nombre: `La poda del borrador: los cierres de más de ${DIAS_CIERRES} días se van; lo demás, a los 400`,
        ejecutar: () => {
          const ahora = T0 + 200 * DIA;
          const doc = { version: 1, sesion: null, _sellos: { "cerrada.a": [ahora - 61 * DIA, "x"], "cerrada.b": [ahora - 10 * DIA, "y"], sesion: [ahora - 100 * DIA, "z"] } };
          return comparar({ sellos: sellosDe(podarBorrador(doc, ahora)) }, { sellos: "cerrada.b,sesion" });
        },
      },
      {
        // Lo que lleva `terminarSesion` en `defs`: el tipo de cada ejercicio de la sesión, sacado de la biblioteca; un
        // ejercicio que no existe no entra. Y `mesDeLaSesion` encuentra el mes de una sesión entre los leídos.
        nombre: "`defsDeSesion` y `mesDeLaSesion`",
        ejecutar: () => {
          const s = { ...ses("X"), ejercicios: [...ses("X").ejercicios, { inst: "i2", ejercicioId: "exp_no", series: [] }] };
          const defs = defsDeSesion(s, (id) => ejercicioPorId(null, id));
          return comparar({ defs: json(defs), mes: mesDeLaSesion({ [M10]: mes(M10, []), [M11]: mes(M11, [ses("X")]) }, "X") }, { defs: json(DEFS), mes: M11 });
        },
      },
    ],
  };
}

// ---------- El índice ----------
function grupoIndice() {
  const ejercicioDe = (id) => DEFS[id] || null;
  // Una sesión con el press de banca dos veces, una serie cada vez.
  const doble = () => ({ ...ses("D"), ejercicios: [ses("D").ejercicios[0], { ...ses("D").ejercicios[0], inst: "D_e2", series: [{ id: "D_t0", tipo: "normal", kg: 90, reps: 5, hecha: true }] }] });
  return {
    grupo: "Entreno (R4, S3a): el índice con el motor",
    casos: [
      {
        // Anotar dos veces la misma sesión (con el ejercicio repetido): «la última vez» lleva sus 2 series (100 y 90 kg), 1
        // sesión, y la segunda vez el índice sale igual.
        nombre: "Anotar dos veces la misma sesión, con un ejercicio repetido, no cambia nada",
        ejecutar: () => {
          const uno = anotarSesionMotor(null, doble(), { mes: M11, cuenta: 1, ejercicioDe, pesoCorporal: 80 });
          const dos = anotarSesionMotor(uno, doble(), { mes: M11, cuenta: 1, ejercicioDe, pesoCorporal: 80 });
          return comparar({ series: uno.ejercicios[EJ].ultima.series.map((s) => s.kg).join(","), sesiones: uno.ejercicios[EJ].sesiones, igual: iguales(uno, dos) }, { series: "100,90", sesiones: 1, igual: true });
        },
      },
      {
        // Lo incremental (s1 el 10-nov, s2 de la rutina r el 19-nov) da lo mismo que rehacer con el mes de las dos: meses
        // 2026-11: 2, «la última vez» de s2, la rutina r con s2.
        nombre: "Lo incremental da lo mismo que rehacer el índice",
        ejecutar: () => {
          const s1 = ses("s1", { inicio: "2026-11-10T12:00:00.000Z", kg: 90 });
          const s2 = ses("s2", { rutinaId: "r", kg: 95 });
          const paso1 = anotarSesionMotor(indiceVacio(), s1, { mes: M11, cuenta: 1, ejercicioDe, pesoCorporal: 80 });
          const incremental = anotarSesionMotor(paso1, s2, { mes: M11, cuenta: 2, ejercicioDe, pesoCorporal: 80 });
          const rehecho = reconstruirIndice([mes(M11, [s1, s2])], ejercicioDe, 80);
          return comparar({ igual: iguales(incremental, rehecho), meses: json(incremental.meses), ultima: incremental.ejercicios[EJ].ultima.sesionId, rutina: incremental.rutinas.r.sesionId }, { igual: true, meses: json({ [M11]: 2 }), ultima: "s2", rutina: "s2" });
        },
      },
      {
        // Rehacer con un ejercicio repetido en una sesión da lo de siempre: sus series juntas en «la última vez» y 1 sesión.
        nombre: "Rehacer con un ejercicio repetido en la sesión sigue juntando sus series",
        ejecutar: () => {
          const r = reconstruirIndice([mes(M11, [doble()])], ejercicioDe, 80);
          return comparar({ series: r.ejercicios[EJ].ultima.series.length, sesiones: r.ejercicios[EJ].sesiones }, { series: 2, sesiones: 1 });
        },
      },
      {
        // La migración del motor no toca `calculo` (3 se queda 3) ni pone `rutinas`; completa `meses` y `ejercicios`.
        // `hayQueRehacerIndice`: sin `calculo`, con uno menor o sin `rutinas`, sí; con el de esta copia y `rutinas`, o mayor,
        // no; sin índice, no.
        nombre: "La migración del índice en el motor conserva la señal, y cuándo hay que rehacerlo",
        ejecutar: () => {
          const m = migrarIndiceMotor({ version: 1, calculo: 3 });
          const C = VERSION_CALCULO_INDICE;
          const casos = [
            hayQueRehacerIndice({ meses: {}, rutinas: {} }), hayQueRehacerIndice({ calculo: C - 1, rutinas: {} }), hayQueRehacerIndice({ calculo: C }),
            hayQueRehacerIndice({ calculo: C, rutinas: {} }), hayQueRehacerIndice({ calculo: C + 1, rutinas: {} }), hayQueRehacerIndice(null),
          ];
          return comparar({ calculo: m.calculo, rutinas: "rutinas" in m, forma: json([m.meses, m.ejercicios]), casos: casos.join(",") }, {
            calculo: 3, rutinas: false, forma: json([{}, {}]), casos: "true,true,true,false,false,false",
          });
        },
      },
    ],
  };
}

// ---------- Las directas ----------
function grupoDirectas() {
  const directa = (id, op, args) => entradaE(id, op, args, T0 + 10);
  return {
    grupo: "Entreno (R4, S3a): lo que necesita todos los meses (operaciones directas)",
    casos: [
      {
        // Rehacer: octubre con s1 (90 kg) y noviembre con s2 (100 kg); el índice viejo (calculo 1, solo octubre) pasa a
        // octubre: 1, noviembre: 1, calculo de esta copia y rutinas {}; pesoMax 100. Si el índice del servidor tiene
        // septiembre y no se ha leído → repetir con él, sin escribir nada. Por la cola (sin `directa`) se aparta.
        nombre: "Rehacer el índice: con todos los meses, «repetir» si falta uno, y nunca por la cola",
        ejecutar: () => {
          const docs = { [K10]: mes(M10, [ses("s1", { inicio: "2026-10-15T12:00:00.000Z", kg: 90 })]), [K11]: mes(M11, [ses("s2")]), [IND]: congelar({ version: 1, calculo: 1, meses: { [M10]: 1 }, ejercicios: {} }) };
          const bien = aplicarE(docs, [directa("r", "recalcularIndice", { meses: [M10, M11], pesoCorporal: 80 })], { directa: true });
          const i = bien.docs[IND];
          const conSeptiembre = { ...docs, [IND]: congelar({ ...docs[IND], meses: { "2026-09": 2, [M10]: 1 } }) };
          const falta = aplicarE(conSeptiembre, [directa("r", "recalcularIndice", { meses: [M10, M11], pesoCorporal: 80 })], { directa: true });
          const cola = aplicarE(docs, [directa("r", "recalcularIndice", { meses: [M10, M11], pesoCorporal: 80 })]);
          return comparar({ bien: bien.resultados, meses: json(i.meses), calculo: i.calculo, rutinas: json(i.rutinas), pesoMax: i.ejercicios[EJ].records.pesoMax.valor, falta: falta.resultados, cola: cola.resultados }, {
            bien: "aplicada", meses: json({ [M10]: 1, [M11]: 1 }), calculo: VERSION_CALCULO_INDICE, rutinas: json({}), pesoMax: 100, falta: "repetir:" + claveMes("2026-09"), cola: "apartada:lanza",
          });
        },
      },
      {
        // Corregir X (series s0 y s1 de 100 kg): nombre «Pecho», s0 a 105 kg y quitar s1. Queda X con una serie de 105 y el
        // índice rehecho con pesoMax 105. Corregir una sesión que no está → descartada; una corrección hecha antes (t5) que
        // la anterior del nombre (t10) → hecha.
        nombre: "Corregir un entreno pasado: solo lo cambiado, con su sello; descartada si ya no está",
        ejecutar: () => {
          const docs = { [K11]: mes(M11, [ses("X", { series: 2 })]), [IND]: congelar(indiceVacio()) };
          const args = { id: "X", mes: M11, meses: [M11], pesoCorporal: 80, cambios: { nombre: "Pecho" }, series: { X_s0: { kg: 105 } }, quitarSeries: ["X_s1"] };
          const r = aplicarE(docs, [directa("e", "editarSesion", args)], { directa: true });
          const x = r.docs[K11].sesiones[0];
          const noEsta = aplicarE(docs, [directa("e", "editarSesion", { ...args, id: "Y" })], { directa: true });
          const vieja = aplicarE(r.docs, [entradaE("v", "editarSesion", { ...args, quitarSeries: [], series: {}, cambios: { nombre: "Viejo" } }, T0 + 5)], { directa: true });
          return comparar({
            r: r.resultados, nombre: x.nombre, series: x.ejercicios[0].series.map((s) => s.kg).join(","), pesoMax: r.docs[IND].ejercicios[EJ].records.pesoMax.valor,
            sellos: sellosDe(r.docs[K11]), noEsta: noEsta.resultados, vieja: vieja.resultados,
          }, {
            r: "aplicada", nombre: "Pecho", series: "105", pesoMax: 105, sellos: "sesiones.X.nombre,sesiones.X.series.X_s0.kg,sesiones.X.series.X_s1", noEsta: "descartada", vieja: "hecha",
          });
        },
      },
      {
        // Borrar X deja el sello `sesiones.X` y el índice sin noviembre; un terminar atrasado de X (t1) no la vuelve a crear.
        nombre: "Borrar un entreno pasado: deja su sello y un terminar atrasado no lo vuelve a crear",
        ejecutar: () => {
          const docs = { [K11]: mes(M11, [ses("X")], { _sellos: { "sesiones.X": [T0, "t"] } }), [IND]: congelar({ ...indiceVacio(), meses: { [M11]: 1 } }), [BOR]: borrador(null) };
          const r = aplicarE(docs, [directa("q", "quitarSesion", { id: "X", mes: M11, meses: [M11], pesoCorporal: 80 })], { directa: true });
          const luego = aplicarE(r.docs, [entradaE("t", "terminarSesion", { sesion: ses("X"), mes: M11, defs: DEFS, pesoCorporal: 80 }, T0 + 1)]);
          return comparar({ r: r.resultados, mes: idsDe(r.docs[K11]), meses: json(r.docs[IND].meses), luego: idsDe(luego.docs[K11]) }, { r: "aplicada", mes: "", meses: json({}), luego: "" });
        },
      },
      {
        // Importar (lote L, de una cuenta sin nada): un propio, i1 en octubre e i2 en noviembre. El catálogo lleva el propio
        // y el registro (2 sesiones); cada mes, su sesión; el índice, octubre: 1 y noviembre: 1. Repetida → hecha. Deshacerla
        // quita las dos sesiones (con su sello), archiva el propio, quita el registro y deja el índice sin meses.
        nombre: "Importar y deshacer la importación, en una sola transacción cada una",
        ejecutar: () => {
          const propio = { id: "exp_1", nombre: "Remo raro", tipo: "peso_reps", musculo: null, secundarios: [], equipo: "otro", archivado: false, lote: "L" };
          const args = {
            lote: "L", app: "hevy", fecha: "2026-11-19", propios: [propio], meses: [M10, M11], pesoCorporal: 80,
            porMes: { [M10]: [ses("i1", { inicio: "2026-10-05T12:00:00.000Z", lote: "L" })], [M11]: [ses("i2", { lote: "L" })] },
          };
          const imp = directa("i", "importar", args);
          const r = aplicarE({}, [imp, imp], { directa: true });
          const c = r.docs[CAT];
          const d = aplicarE(r.docs, [entradaE("d", "deshacerImportacion", { lote: "L", meses: [M10, M11], pesoCorporal: 80 }, T0 + 20)], { directa: true });
          return comparar({
            r: r.resultados, propios: c.propios.length, registro: json(c.importaciones.map((x) => [x.lote, x.sesiones])), oct: idsDe(r.docs[K10]), nov: idsDe(r.docs[K11]), meses: json(r.docs[IND].meses),
            d: d.resultados, octD: idsDe(d.docs[K10]), sellos: sellosDe(d.docs[K11]), archivado: d.docs[CAT].propios[0].archivado, registroD: d.docs[CAT].importaciones.length, mesesD: json(d.docs[IND].meses),
          }, {
            r: "aplicada,hecha", propios: 1, registro: json([["L", 2]]), oct: "i1", nov: "i2", meses: json({ [M10]: 1, [M11]: 1 }),
            d: "aplicada", octD: "", sellos: "sesiones.i2", archivado: true, registroD: 0, mesesD: json({}),
          });
        },
      },
    ],
  };
}

// ---------- El motor con claves de plantilla ----------
function grupoMotorPlantillas() {
  const FIJAS = [CAT, IND, BOR];
  // Un aparato con la cuenta: lo que haya en la nube se escribe antes de abrir.
  async function uno(docs = {}) {
    const m = crearMundo();
    const nube = crearNube(m);
    for (const [k, v] of Object.entries(docs)) nube.escribirACiegas(k, JSON.stringify(v));
    const A = crearAparato(m, nube, { nombre: "a" });
    const a = await abrir(m, A, { registro: REG_E }, FIJAS);
    return { m, nube, A, a };
  }
  return {
    grupo: "Sincronización (R4, S3a): claves con plantilla, `sinCargar`, `leer` y `directa`",
    casos: [
      {
        // Las 3 fijas se escuchan al abrir. Usar noviembre la escucha (4) y su `migrar` recibe la clave (el mes guardado sin
        // `mes` sale con 2026-11). Al soltarla, 3 y ya no se ve. Usada, «Eliminar cuenta» fallido la vuelve a escuchar (4).
        nombre: "Un mes se escucha mientras se usa, con su clave en la migración, y se suelta",
        ejecutar: async () => {
          const { m, nube, A, a } = await uno({ [K11]: { version: 1, sesiones: [] } });
          const fijas = nube.escuchasActivas(A);
          const soltar = a.motor.usar(K11);
          const v = await cargarYa(m, a, K11);
          const usada = nube.escuchasActivas(A);
          a.motor.dejarDeEscuchar();
          a.motor.volverAEscuchar();
          await m.avanzar(0);
          const otraVez = nube.escuchasActivas(A);
          soltar();
          await m.avanzar(0);
          return comparar({ fijas, mesDoc: v.mes, usada, otraVez, suelta: nube.escuchasActivas(A), valor: a.motor.valor(K11) === undefined }, { fijas: 3, mesDoc: M11, usada: 4, otraVez: 4, suelta: 3, valor: true });
        },
      },
      {
        // El caso del día 1: X en curso, sin conexión, se termina en diciembre (sin cargar). Se acepta: diciembre se ve con X,
        // el índice lo cuenta y el borrador queda vacío; `leer` lo da como incompleto; una operación que no es `sinCargar`
        // sobre diciembre lanza. Al volver la red: diciembre en la nube con X, el índice con 2026-12: 1, la cola vacía y
        // diciembre ya no se escucha (3).
        nombre: "Terminar sin conexión en un mes sin cargar: se ve al momento, sale al volver la red y el mes se suelta",
        ejecutar: async () => {
          const X = ses("X", { inicio: "2026-12-01T12:00:00.000Z" });
          const { m, nube, A, a } = await uno({ [BOR]: { version: 1, sesion: X, actualizado: T0 } });
          A.desconectar();
          await m.avanzar(0);
          const r = a.motor.hacer("terminarSesion", { sesion: X, mes: M12, defs: DEFS, pesoCorporal: 80 }).resultado;
          await m.avanzar(1000);
          const visto = { mes: idsDe(a.motor.valor(K12)), meses: a.motor.valor(IND).meses[M12], enCurso: a.motor.valor(BOR).sesion };
          const leido = await a.motor.leer([K12]);
          let lanza = "no";
          try {
            a.motor.hacer("tocarMes", { mes: M12 });
          } catch (e) {
            lanza = /aún no se ha cargado/.test(e.message) ? "sí" : e.message;
          }
          const nubeAntes = nube.texto(K12);
          A.conectar();
          await m.avanzar(5000);
          return comparar({
            r, visto: json(visto), incompletas: leido.incompletas.join(","), lanza, nubeAntes, nubeMes: idsDe(nube.doc(K12)), nubeMeses: nube.doc(IND).meses[M12], cola: estadosCola(a), escuchas: nube.escuchasActivas(A),
          }, {
            r: "aplicada", visto: json({ mes: "X", meses: 1, enCurso: null }), incompletas: K12, lanza: "sí", nubeAntes: null, nubeMes: "X", nubeMeses: 1, cola: "", escuchas: 3,
          });
        },
      },
      {
        // Terminar escribe el borrador, noviembre y el índice. Con las fotos retenidas, llega solo la de noviembre: la
        // confirmada no sale (le faltan las del índice y el borrador) y lo que se ve sigue contando la sesión en el índice;
        // al llegar las otras dos, sale.
        nombre: "Una confirmada que escribió varias claves no sale hasta tener la foto de todas",
        ejecutar: async () => {
          const X = ses("X");
          const { m, A, a } = await uno({ [BOR]: { version: 1, sesion: X, actualizado: T0 } });
          const soltar = a.motor.usar(K11);
          await cargarYa(m, a, K11);
          A.retenerFotos = true;
          a.motor.hacer("terminarSesion", { sesion: X, mes: M11, defs: DEFS, pesoCorporal: 80 });
          await m.avanzar(2000);
          A.entregarFotosDe(K11);
          await m.avanzar(0);
          const tras1 = { cola: estadosCola(a), meses: a.motor.valor(IND).meses[M11] };
          A.entregarFotosDe(IND);
          A.entregarFotosDe(BOR);
          A.retenerFotos = false;
          await m.avanzar(0);
          soltar();
          return comparar({ tras1: json(tras1), cola: estadosCola(a), meses: a.motor.valor(IND).meses[M11] }, { tras1: json({ cola: "terminarSesion:confirmada", meses: 1 }), cola: "", meses: 1 });
        },
      },
      {
        // `directa` con conexión: rehace el índice (noviembre: 1). Sin conexión, falla. `hacer` de una directa y `directa` de
        // una de la cola lanzan. Con septiembre en el índice de la nube sin leer: «repetir» con él y sin escribir nada.
        nombre: "`directa`: con y sin conexión, «repetir», y cada una por su camino",
        ejecutar: async () => {
          const { m, nube, A, a } = await uno({ [K11]: { version: 1, mes: M11, sesiones: [ses("X")] }, [IND]: { version: 1, calculo: 1, meses: {}, ejercicios: {} } });
          const bien = (await a.motor.directa("recalcularIndice", { meses: [M11], pesoCorporal: 80 })).resultado;
          const meses = json(nube.doc(IND).meses);
          let porLaCola = "no";
          try {
            a.motor.hacer("recalcularIndice", { meses: [M11], pesoCorporal: 80 });
          } catch (e) {
            porLaCola = "lanza";
          }
          const alReves = await resultadoDe(a.motor.directa("ponerBorrador", { sesion: ses("Y") }));
          nube.escribirACiegas(IND, JSON.stringify({ version: 1, calculo: 2, rutinas: {}, meses: { "2026-09": 1, [M11]: 1 }, ejercicios: {} }));
          await m.avanzar(0);
          const antes = escriturasDe(nube);
          const rep = await a.motor.directa("recalcularIndice", { meses: [M11], pesoCorporal: 80 });
          const escritas = escriturasDe(nube) - antes;
          A.desconectar();
          await m.avanzar(0);
          const sinRed = await resultadoDe(a.motor.directa("recalcularIndice", { meses: [M11], pesoCorporal: 80 }));
          return comparar({ bien, meses, porLaCola, alReves: /no es una operación directa/.test(alReves), rep: rep.resultado + ":" + rep.repetir.join("+"), escritas, sinRed }, {
            bien: "aplicada", meses: json({ [M11]: 1 }), porLaCola: "lanza", alReves: true, rep: "repetir:" + claveMes("2026-09"), escritas: 0, sinRed: "Firestore: unavailable",
          });
        },
      },
      {
        // Otro aparato crea octubre (y lo apunta en el índice) justo mientras se rehace: Firestore repite la transacción, el
        // índice que lee ya trae octubre, que no está entre sus claves → «repetir» con octubre. Con él, aplicada.
        nombre: "Un mes nuevo creado durante una directa: se repite y no se pierde",
        ejecutar: async () => {
          const { m, nube, a } = await uno({ [K11]: { version: 1, mes: M11, sesiones: [ses("X")] }, [IND]: { version: 1, calculo: 2, rutinas: {}, meses: { [M11]: 1 }, ejercicios: {} } });
          let una = true;
          nube.alLeer = async () => {
            if (!una) return;
            una = false;
            nube.escribirACiegas(K10, JSON.stringify({ version: 1, mes: M10, sesiones: [ses("O", { inicio: "2026-10-05T12:00:00.000Z" })] }));
            nube.escribirACiegas(IND, JSON.stringify({ version: 1, calculo: 2, rutinas: {}, meses: { [M10]: 1, [M11]: 1 }, ejercicios: {} }));
          };
          const rep = await a.motor.directa("recalcularIndice", { meses: [M11], pesoCorporal: 80 });
          nube.alLeer = null;
          await m.avanzar(0);
          const otra = await a.motor.directa("recalcularIndice", { meses: [M10, M11], pesoCorporal: 80 });
          return comparar({ rep: rep.resultado + ":" + rep.repetir.join("+"), otra: otra.resultado, meses: json(nube.doc(IND).meses) }, { rep: "repetir:" + K10, otra: "aplicada", meses: json({ [M10]: 1, [M11]: 1 }) });
        },
      },
      {
        // `leer`: una fija escuchada da lo que se ve; un mes sin escuchar se lee del servidor, sin quedarse escuchando (3);
        // sin conexión, un mes sin escuchar falla.
        nombre: "`leer`: lo escuchado, lo que se lee una vez sin escuchar y sin conexión",
        ejecutar: async () => {
          const { m, nube, A, a } = await uno({ [K10]: { version: 1, mes: M10, sesiones: [ses("O", { inicio: "2026-10-05T12:00:00.000Z" })] }, [IND]: { version: 1, calculo: 2, rutinas: {}, meses: { [M10]: 1 }, ejercicios: {} } });
          const r = await a.motor.leer([IND, K10, K12]);
          const escuchas = nube.escuchasActivas(A);
          A.desconectar();
          await m.avanzar(0);
          const sinRed = await resultadoDe(a.motor.leer([K10]));
          return comparar({ indice: json(r.valores[IND].meses), oct: idsDe(r.valores[K10]), dic: r.valores[K12], incompletas: r.incompletas.length, escuchas, sinRed }, {
            indice: json({ [M10]: 1 }), oct: "O", dic: null, incompletas: 0, escuchas: 3, sinRed: "Firestore: unavailable",
          });
        },
      },
      {
        // R12: octubre guardado por una versión más nueva (version 2). Rehacer el índice leyéndolo falla como versión mayor,
        // no escribe nada y bloquea el motor.
        nombre: "Una directa que lee un mes de una versión más nueva bloquea sin escribir",
        ejecutar: async () => {
          const { nube, a } = await uno({ [K10]: { version: 2, mes: M10, sesiones: [] }, [K11]: { version: 1, mes: M11, sesiones: [ses("X")] } });
          const antes = escriturasDe(nube);
          const r = await resultadoDe(a.motor.directa("recalcularIndice", { meses: [M10, M11], pesoCorporal: 80 }));
          return comparar({ r, escritas: escriturasDe(nube) - antes, bloqueado: a.motor.estado().bloqueado }, { r: "versionMayor", escritas: 0, bloqueado: true });
        },
      },
      {
        // Un mes que se estaba escuchando y existía deja de existir en el servidor: como con las claves fijas, es una cuenta
        // eliminada (ninguna parte de la app borra claves) y el motor deja de enviar.
        nombre: "Un mes que existía y desaparece del servidor cuenta como cuenta eliminada",
        ejecutar: async () => {
          const { m, nube, A, a } = await uno({ [K11]: { version: 1, mes: M11, sesiones: [ses("X")] } });
          const soltar = a.motor.usar(K11);
          await cargarYa(m, a, K11);
          await nube.paraAparato(A).delete(K11);
          await m.avanzar(0);
          soltar();
          return comparar({ eliminada: a.motor.estado().cuentaEliminada, aviso: a.avisos.some((x) => x.tipo === "cuentaEliminada" && x.clave === K11) }, { eliminada: true, aviso: true });
        },
      },
      {
        // Una clave fija de un área que encaja en el patrón de los meses del entreno: el registro no se monta.
        nombre: "`juntarAreas` lanza si una clave fija encaja en el patrón de un área",
        ejecutar: () => {
          let r = "no";
          try {
            juntarAreas([{ area: "entreno", claves: CLAVES_ENTRENO, patrones: PATRONES_ENTRENO, operaciones: {} }, { area: "otra", claves: { [K11]: { migrar: (g) => g } }, operaciones: {} }]);
          } catch (e) {
            r = /encaja en un patrón del motor \(el del área entreno\)/.test(e.message) ? "lanza" : e.message;
          }
          return comparar({ r }, { r: "lanza" });
        },
      },
      {
        // I1 de la revisión de S3a: el índice no se puede escuchar (un rechazo al leer, como App Check). Falla al abrirse (1.ª
        // apertura) y espera 5 s. Cinco cambios del catálogo en 3 s, con sus fotos, no la vuelven a abrir (sigue en 1). A los
        // 5 s, el reintento (2), que vuelve a fallar y espera 15 s. Volver a la app la abre ya (3).
        nombre: "Una escucha que falla no se reabre antes de su espera aunque lleguen fotos u operaciones; volver a la app, sí",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          nube.escribirACiegas(CAT, JSON.stringify(catalogoBase()));
          const original = nube.paraAparato;
          let aperturas = 0;
          nube.paraAparato = (ap) => {
            const n = original(ap);
            return {
              ...n,
              escuchar(clave, alFoto, alError) {
                if (clave !== IND) return n.escuchar(clave, alFoto, alError);
                aperturas++;
                m.programar(() => {
                  const e = new Error("Firestore: permission-denied");
                  e.code = "permission-denied";
                  alError(e);
                }, 0);
                return () => {};
              },
            };
          };
          const A = crearAparato(m, nube, { nombre: "a" });
          const a = await abrir(m, A, { registro: REG_E }, [CAT, BOR]);
          const alAbrir = aperturas;
          for (let i = 0; i < 5; i++) {
            a.motor.hacer("editarAjustes", { cambios: { descansoSeg: 60 + i } });
            await m.avanzar(600);
          }
          const tras3s = aperturas;
          await m.avanzar(5000);
          const tras8s = aperturas;
          a.volver();
          await m.avanzar(0);
          return comparar({ alAbrir, tras3s, tras8s, alVolver: aperturas }, { alAbrir: 1, tras3s: 1, tras8s: 2, alVolver: 3 });
        },
      },
      {
        // S1 de la ronda 2 de la revisión de S3a: noviembre se usa pero su escucha falla (espera el reintento). Tres `leer`
        // seguidos lo leen del servidor (dan X) sin reabrir la escucha: sigue en 1 apertura.
        nombre: "`leer` de un mes con la escucha en espera lo lee del servidor sin reabrirla",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          nube.escribirACiegas(K11, JSON.stringify({ version: 1, mes: M11, sesiones: [ses("X")] }));
          const original = nube.paraAparato;
          let aperturas = 0;
          nube.paraAparato = (ap) => {
            const n = original(ap);
            return {
              ...n,
              escuchar(clave, alFoto, alError) {
                if (clave !== K11) return n.escuchar(clave, alFoto, alError);
                aperturas++;
                m.programar(() => {
                  const e = new Error("Firestore: permission-denied");
                  e.code = "permission-denied";
                  alError(e);
                }, 0);
                return () => {};
              },
            };
          };
          const A = crearAparato(m, nube, { nombre: "a" });
          const a = await abrir(m, A, { registro: REG_E }, [CAT, IND, BOR]);
          const soltar = a.motor.usar(K11);
          await m.avanzar(0);
          const meses = [];
          for (let i = 0; i < 3; i++) meses.push(idsDe((await a.motor.leer([K11])).valores[K11]));
          soltar();
          return comparar({ meses: meses.join(","), aperturas }, { meses: "X,X,X", aperturas: 1 });
        },
      },
      {
        // M1 de la revisión de S3a: un entreno terminado sin conexión hace 61 días (septiembre), con la app sin abrir desde
        // entonces. Al abrir, su `terminarSesion` sale sin sellar el cierre (caería fuera de la poda de 60 días): septiembre
        // con S, el borrador sin tocar (no existe), la cola vacía y septiembre sin escuchar (3), también media hora después.
        nombre: "Un cierre de hace más de 60 días sale de la cola y no deja el mes escuchado",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube, { nombre: "a" });
          const S = ses("S", { inicio: "2026-09-18T12:00:00.000Z", actualizado: T0 - 61 * DIA });
          const args = { sesion: S, mes: "2026-09", defs: DEFS, pesoCorporal: 80 };
          // La cola de la cuenta "u1" (la de los aparatos de prueba, validacion/sincro-pruebas.js), como la dejó la otra visita.
          A.almacen.vista("prep").setItem(claveCola("u1"), JSON.stringify({ version: 1, ops: [{ id: "viejo1", op: "terminarSesion", args, creada: T0 - 61 * DIA, claves: REG_E.clavesDe({ op: "terminarSesion", args }), estado: "pendiente" }] }));
          const a = await abrir(m, A, { registro: REG_E }, [CAT, IND, BOR]);
          await m.avanzar(5000);
          await m.avanzar(30 * MIN);
          return comparar({ cola: estadosCola(a), mes: idsDe(nube.doc(claveMes("2026-09"))), borrador: nube.doc(BOR), escuchas: nube.escuchasActivas(A) }, { cola: "", mes: "S", borrador: null, escuchas: 3 });
        },
      },
      {
        // M2 de la revisión de S3a: `cargar` de un mes sin `usar` da el documento, pero el mes se suelta enseguida: su valor
        // pasa a `undefined` y vuelven a ser 3 escuchas. Quien quiera seguir viéndolo, `usar` antes.
        nombre: "`cargar` de un mes sin `usar` da el documento pero lo suelta enseguida",
        ejecutar: async () => {
          const { m, nube, A, a } = await uno({ [K11]: { version: 1, mes: M11, sesiones: [ses("X")] } });
          const v = await cargarYa(m, a, K11);
          await m.avanzar(0);
          return comparar({ doc: idsDe(v), valor: a.motor.valor(K11) === undefined, escuchas: nube.escuchasActivas(A) }, { doc: "X", valor: true, escuchas: 3 });
        },
      },
      {
        // `leer` de un mes escuchado sin foto todavía (retenida) la espera: al llegar, da el mes.
        nombre: "`leer` de un mes que se escucha pero aún no tiene foto la espera",
        ejecutar: async () => {
          const { m, A, a } = await uno({ [K11]: { version: 1, mes: M11, sesiones: [ses("X")] } });
          A.retenerFotos = true;
          const soltar = a.motor.usar(K11);
          await m.avanzar(0);
          let leido = null;
          const promesa = a.motor.leer([K11]).then((r) => { leido = r; });
          await m.avanzar(0);
          const antes = leido;
          A.soltarFotos();
          await m.avanzar(0);
          await promesa;
          soltar();
          return comparar({ antes, mes: idsDe(leido.valores[K11]) }, { antes: null, mes: "X" });
        },
      },
      {
        // M3 de la revisión de S3a: octubre se escucha sin foto (retenida) y noviembre no se escucha. Sin conexión, `leer` de los
        // dos falla por noviembre; cuando después le llega a octubre la foto de la caché, su espera también falla, pero ya está
        // recogida: ningún «unhandledrejection».
        nombre: "`leer` que falla no deja promesas sin recoger",
        ejecutar: async () => {
          const { m, A, a } = await uno();
          let sueltas = 0;
          const contar = () => { sueltas++; };
          window.addEventListener("unhandledrejection", contar);
          A.retenerFotos = true;
          const soltar = a.motor.usar(K10);
          await m.avanzar(0);
          A.desconectar();
          const r = await resultadoDe(a.motor.leer([K10, K11]));
          A.soltarFotos();
          await m.avanzar(0);
          await new Promise((x) => setTimeout(x, 50));
          window.removeEventListener("unhandledrejection", contar);
          soltar();
          return comparar({ r, sueltas }, { r: "Firestore: unavailable", sueltas: 0 });
        },
      },
      {
        // M4 de la revisión de S3a: `dosClaves` escribe el catálogo y el borrador y, si el catálogo ya tiene su marca, da
        // «hecha» sin tocar el borrador. Con las fotos retenidas, llega solo la del catálogo: aplicarla ya no cambia nada, pero
        // la entrada no sale porque le falta la foto del borrador; al llegar, sale.
        nombre: "Una confirmada espera a la foto de cada clave que escribió aunque ya no cambie nada",
        ejecutar: async () => {
          const { m, A, a } = await uno();
          A.retenerFotos = true;
          a.motor.hacer("dosClaves", {});
          await m.avanzar(2000);
          A.entregarFotosDe(CAT);
          await m.avanzar(0);
          const tras1 = estadosCola(a);
          A.entregarFotosDe(BOR);
          A.retenerFotos = false;
          await m.avanzar(0);
          return comparar({ tras1, despues: estadosCola(a) }, { tras1: "dosClaves:confirmada", despues: "" });
        },
      },
      {
        // Diciembre sin cargar: `tocarMes` (no es `sinCargar`) lanza. Con conexión y las fotos retenidas, terminar en diciembre
        // sale y se confirma; con las fotos del índice y del borrador, diciembre sigue provisional (sin foto) y la confirmada no
        // sale, aunque se ve con X; con la de diciembre, sale.
        nombre: "Un mes sin cargar: otra operación lanza, y sobre un mes provisional ninguna confirmada sale",
        ejecutar: async () => {
          const X = ses("X", { inicio: "2026-12-01T12:00:00.000Z" });
          const { m, A, a } = await uno({ [BOR]: { version: 1, sesion: X, actualizado: T0 } });
          let lanza = "no";
          try {
            a.motor.hacer("tocarMes", { mes: M12 });
          } catch (e) {
            lanza = /aún no se ha cargado/.test(e.message) ? "sí" : e.message;
          }
          A.retenerFotos = true;
          a.motor.hacer("terminarSesion", { sesion: X, mes: M12, defs: DEFS, pesoCorporal: 80 });
          await m.avanzar(2000);
          A.entregarFotosDe(IND);
          A.entregarFotosDe(BOR);
          await m.avanzar(0);
          const tras = { cola: estadosCola(a), visto: idsDe(a.motor.valor(K12)) };
          A.entregarFotosDe(K12);
          A.retenerFotos = false;
          await m.avanzar(0);
          return comparar({ lanza, tras: json(tras), despues: estadosCola(a) }, { lanza: "sí", tras: json({ cola: "terminarSesion:confirmada", visto: "X" }), despues: "" });
        },
      },
      {
        // Las fotos de terminar en el otro orden: llegan las del índice y del borrador, y la del mes la última. Mientras, la
        // confirmada no sale y lo que se ve tiene X en el mes y 1 en el índice; con la del mes, sale.
        nombre: "Terminar con las fotos en el otro orden (índice, borrador y por último el mes): lo que se ve no pierde nada",
        ejecutar: async () => {
          const X = ses("X");
          const { m, A, a } = await uno({ [BOR]: { version: 1, sesion: X, actualizado: T0 } });
          const soltar = a.motor.usar(K11);
          await cargarYa(m, a, K11);
          A.retenerFotos = true;
          a.motor.hacer("terminarSesion", { sesion: X, mes: M11, defs: DEFS, pesoCorporal: 80 });
          await m.avanzar(2000);
          A.entregarFotosDe(IND);
          A.entregarFotosDe(BOR);
          await m.avanzar(0);
          const tras2 = { cola: estadosCola(a), mes: idsDe(a.motor.valor(K11)), meses: a.motor.valor(IND).meses[M11] };
          A.entregarFotosDe(K11);
          A.retenerFotos = false;
          await m.avanzar(0);
          soltar();
          return comparar({ tras2: json(tras2), cola: estadosCola(a) }, { tras2: json({ cola: "terminarSesion:confirmada", mes: "X", meses: 1 }), cola: "" });
        },
      },
      {
        // Respuesta perdida al terminar, de las dos maneras: el SDK repite la transacción, o al motor le llega el error y la
        // reenvía. En las dos, noviembre con X una sola vez, el índice con 1 y la cola vacía.
        nombre: "Respuesta perdida al terminar un entreno: no se duplica nada",
        ejecutar: async () => {
          const resultados = [];
          for (const perder of ["repetir", "fallar"]) {
            const X = ses("X");
            const { m, nube, a } = await uno({ [BOR]: { version: 1, sesion: X, actualizado: T0 } });
            nube.perderRespuesta = perder;
            a.motor.hacer("terminarSesion", { sesion: X, mes: M11, defs: DEFS, pesoCorporal: 80 });
            await m.avanzar(20000);
            resultados.push(`${perder}:${idsDe(nube.doc(K11))}:${nube.doc(IND).meses[M11]}:${estadosCola(a)}`);
          }
          return comparar({ r: resultados.join("|") }, { r: "repetir:X:1:|fallar:X:1:" });
        },
      },
      {
        // `directa` con la cuenta eliminada en otro aparato (la nube borrada entera, que el motor ve en sus fotos): lanza como
        // cuenta eliminada y no escribe nada.
        nombre: "`directa` con la cuenta eliminada no escribe nada",
        ejecutar: async () => {
          const { m, nube, a } = await uno({ [CAT]: catalogoBase(), [K11]: { version: 1, mes: M11, sesiones: [ses("X")] } });
          nube.borrarTodo();
          await m.avanzar(0);
          const antes = escriturasDe(nube);
          const r = await resultadoDe(a.motor.directa("recalcularIndice", { meses: [M11], pesoCorporal: 80 }));
          return comparar({ r, escritas: escriturasDe(nube) - antes, eliminada: a.motor.estado().cuentaEliminada }, { r: "cuentaEliminada", escritas: 0, eliminada: true });
        },
      },
    ],
  };
}

// ---------- Dos aparatos ----------
function grupoDosAparatos() {
  const FIJAS = [CAT, IND, BOR];
  async function dos(docs = {}) {
    const m = crearMundo();
    const nube = crearNube(m);
    for (const [k, v] of Object.entries(docs)) nube.escribirACiegas(k, JSON.stringify(v));
    const A = crearAparato(m, nube, { nombre: "a" });
    const B = crearAparato(m, nube, { nombre: "b" });
    const a = await abrir(m, A, { registro: REG_E }, FIJAS);
    const b = await abrir(m, B, { registro: REG_E }, FIJAS);
    return { m, nube, A, B, a, b };
  }
  const terminar = (p, s, m = M11) => p.motor.hacer("terminarSesion", { sesion: s, mes: m, defs: DEFS, pesoCorporal: 80 }).resultado;
  const catalogo = (rutinas) => ({ version: 1, propios: [], personalizados: {}, rutinas, ajustes: {}, aviso: {}, importaciones: [] });
  return {
    grupo: "Entreno (R4, S3a): dos aparatos con el motor",
    casos: [
      {
        // X en curso en los dos. A, sin conexión, termina X; B, sin conexión y un minuto después, empieza Y y la termina.
        // Al volver la red (A primero): noviembre con X e Y, el índice con 2 y el borrador vacío con las dos cerradas.
        nombre: "Los dos terminan entrenos sin conexión: se quedan los dos y el índice cuenta los dos",
        ejecutar: async () => {
          const X = ses("X");
          const { m, nube, A, B, a, b } = await dos({ [BOR]: { version: 1, sesion: X, actualizado: T0 } });
          A.desconectar();
          B.desconectar();
          await m.avanzar(0);
          terminar(a, X);
          await m.avanzar(MIN);
          const Y = ses("Y", { inicio: "2026-11-19T13:00:00.000Z", actualizado: T0 + MIN });
          b.motor.hacer("ponerBorrador", { sesion: Y });
          terminar(b, Y);
          A.conectar();
          await m.avanzar(5000);
          B.conectar();
          await m.avanzar(5000);
          const bor = nube.doc(BOR);
          return comparar({ mes: idsDe(nube.doc(K11)), meses: nube.doc(IND).meses[M11], sesion: bor.sesion, cerradas: [estaCerrada(bor, "X"), estaCerrada(bor, "Y")].join(","), colas: estadosCola(a) + estadosCola(b) }, {
            mes: "X,Y", meses: 2, sesion: null, cerradas: "true,true", colas: "",
          });
        },
      },
      {
        // A termina X con conexión mientras B, sin conexión, la sigue tocando (más tarde). Al volver, lo de B no la vuelve a
        // poner en curso (D3): el borrador sigue vacío en los dos y en noviembre está la de A.
        nombre: "Terminada en un aparato, el otro que la seguía tocando sin conexión no la vuelve a poner en curso",
        ejecutar: async () => {
          const X = ses("X");
          const { m, nube, B, a, b } = await dos({ [BOR]: { version: 1, sesion: X, actualizado: T0 } });
          B.desconectar();
          await m.avanzar(0);
          terminar(a, X);
          await m.avanzar(5000);
          b.motor.hacer("ponerBorrador", { sesion: { ...X, nombre: "tocada en B", actualizado: T0 + MIN } });
          B.conectar();
          await m.avanzar(5000);
          return comparar({ nube: nube.doc(BOR).sesion, a: a.motor.valor(BOR).sesion, b: b.motor.valor(BOR).sesion, mes: idsDe(nube.doc(K11)), cola: estadosCola(b) }, { nube: null, a: null, b: null, mes: "X", cola: "" });
        },
      },
      {
        // Dos entrenos distintos: A tiene X en curso; B, sin conexión y después, empieza Y. Al volver B, gana Y (el último
        // tocado) y A lo ve sin recargar (D1).
        nombre: "Dos entrenos distintos en curso: se queda el último tocado y el otro aparato lo ve",
        ejecutar: async () => {
          const X = ses("X");
          const { m, nube, B, a, b } = await dos();
          a.motor.hacer("ponerBorrador", { sesion: X });
          await m.avanzar(5000);
          B.desconectar();
          await m.avanzar(MIN);
          b.motor.hacer("ponerBorrador", { sesion: ses("Y", { actualizado: T0 + MIN }) });
          B.conectar();
          await m.avanzar(5000);
          return comparar({ nube: nube.doc(BOR).sesion.id, a: a.motor.valor(BOR).sesion.id }, { nube: "Y", a: "Y" });
        },
      },
      {
        // La misma rutina: A cambia el nombre sin conexión; B, la carpeta, con conexión. Se quedan los dos. Después B la borra
        // y A, sin conexión, la vuelve a editar: al volver, la edición de A se descarta con aviso (D-R4-2).
        nombre: "Rutinas en dos aparatos: campos distintos se quedan; editar la que el otro borró avisa",
        ejecutar: async () => {
          const r1 = { id: "r1", nombre: "Empuje", carpeta: null, ejercicios: [], actualizado: "2026-11-19" };
          const { m, nube, A, a, b } = await dos({ [CAT]: catalogo([r1]) });
          A.desconectar();
          await m.avanzar(0);
          a.motor.hacer("editarRutina", { id: "r1", cambios: { nombre: "Pecho" } });
          b.motor.hacer("editarRutina", { id: "r1", cambios: { carpeta: "Lunes" } });
          await m.avanzar(5000);
          A.conectar();
          await m.avanzar(5000);
          const juntos = json([nube.doc(CAT).rutinas[0].nombre, nube.doc(CAT).rutinas[0].carpeta]);
          A.desconectar();
          await m.avanzar(0);
          b.motor.hacer("quitarRutina", { id: "r1" });
          await m.avanzar(5000);
          a.motor.hacer("editarRutina", { id: "r1", cambios: { nombre: "Otra" } });
          A.conectar();
          await m.avanzar(5000);
          return comparar({ juntos, rutinas: nube.doc(CAT).rutinas.length, aviso: a.avisos.filter((x) => x.tipo === "descartada").map((x) => x.op).join(",") }, { juntos: json(["Pecho", "Lunes"]), rutinas: 0, aviso: "editarRutina" });
        },
      },
      {
        // A importa (una directa: I1 en noviembre) mientras B, sin conexión, termina X en noviembre. Al volver B: noviembre
        // con I1 y X (por hora de inicio: I1 a las 9:00, X a las 12:00), y el índice con 2.
        nombre: "Importar en un aparato mientras el otro termina un entreno sin conexión: no se pierde ninguno",
        ejecutar: async () => {
          const X = ses("X");
          const { m, nube, B, a, b } = await dos({ [BOR]: { version: 1, sesion: X, actualizado: T0 } });
          B.desconectar();
          await m.avanzar(0);
          terminar(b, X);
          const imp = await a.motor.directa("importar", {
            lote: "L", app: "hevy", fecha: "2026-11-19", propios: [], meses: [M11], pesoCorporal: 80,
            porMes: { [M11]: [ses("I1", { inicio: "2026-11-19T09:00:00.000Z", lote: "L" })] },
          });
          B.conectar();
          await m.avanzar(5000);
          return comparar({ imp: imp.resultado, mes: idsDe(nube.doc(K11)), meses: nube.doc(IND).meses[M11], cola: estadosCola(b) }, { imp: "aplicada", mes: "I1,X", meses: 2, cola: "" });
        },
      },
      {
        // A corrige O (octubre, 100 kg → 120 kg) mientras B, sin conexión, termina X (noviembre, 100 kg). Al volver B: O con 120,
        // noviembre con X, el índice con octubre: 1 y noviembre: 1, y el récord de peso en 120 (el de O corregido; X no lo
        // supera).
        nombre: "Corregir un entreno pasado en un aparato mientras el otro termina uno nuevo sin conexión",
        ejecutar: async () => {
          const O = ses("O", { inicio: "2026-10-05T12:00:00.000Z" });
          const X = ses("X");
          const indice = reconstruirIndice([mes(M10, [O])], (id) => DEFS[id], 80);
          const { m, nube, B, a, b } = await dos({ [K10]: mes(M10, [O]), [IND]: indice, [BOR]: { version: 1, sesion: X, actualizado: T0 } });
          B.desconectar();
          await m.avanzar(0);
          terminar(b, X);
          const r = await a.motor.directa("editarSesion", { id: "O", mes: M10, meses: [M10, M11], pesoCorporal: 80, cambios: {}, series: { O_s0: { kg: 120 } } });
          B.conectar();
          await m.avanzar(5000);
          const i = nube.doc(IND);
          return comparar({ r: r.resultado, o: nube.doc(K10).sesiones[0].ejercicios[0].series[0].kg, nov: idsDe(nube.doc(K11)), meses: json(i.meses), pesoMax: i.ejercicios[EJ].records.pesoMax.valor, cola: estadosCola(b) }, {
            r: "aplicada", o: 120, nov: "X", meses: json({ [M10]: 1, [M11]: 1 }), pesoMax: 120, cola: "",
          });
        },
      },
    ],
  };
}

// ---------- Lo que manda cada pantalla (S3b) ----------
// Las funciones de logica/entreno-operaciones.js («Lo que manda cada pantalla») que deciden, con lo que se ve y lo que pide
// la pantalla, qué operación se hace, o ninguna. El hook (ui/estado/entreno.js) solo la hace.
const ejercicioDeBiblioteca = (id) => ejercicioPorId(null, id);
// Una operación en pocas letras, para comparar: su nombre y lo que la distingue.
function opEnTexto(o) {
  if (!o) return "null";
  const a = o.args || {};
  if (o.nombre === "terminarSesion") return `terminarSesion:${a.sesion.id}:${a.mes}`;
  if (o.nombre === "ponerBorrador") return `ponerBorrador:${a.sesion.id}:${a.sesion.nombre}:${a.sesion.actualizado}:${a.reemplaza || "-"}`;
  if (o.nombre === "descartarBorrador") return `descartarBorrador:${a.sesionId}:${a.hora}`;
  return `${o.nombre}:${json(a)}`;
}
const opsEnTexto = (ops) => ops.map(opEnTexto).join(",");

function grupoPantallas() {
  const r1 = { id: "r1", nombre: "Empuje", carpeta: null, ejercicios: [], actualizado: "2026-11-19" };
  return {
    grupo: "Entreno (R4, S3b): lo que manda cada pantalla",
    casos: [
      {
        // El catálogo que se ve tiene r1 con la carpeta «Lunes» (la puso otro aparato con el editor abierto aquí).
        // - crear r2 (editor abierto para crear, `antes` null) → crearRutina con la rutina entera;
        // - editar desde la copia r1 cambiando el nombre (y el día, que pone el hook) → solo el nombre y el día: la carpeta
        //   no va (en la copia y en lo guardado es la misma, null), así que la de otro aparato se queda;
        // - guardar sin tocar nada otro día (solo cambia `actualizado`) → nada;
        // - editar una que otro aparato borró → editarRutina igualmente (el motor la descarta con aviso), con el nombre y el
        //   día (no hay nada que ver con qué comparar);
        // - sin copia (undefined), lo que ya se ve → nada.
        // Aplicada la edición sobre el catálogo: Pecho, Lunes, 2026-11-20.
        nombre: "Rutinas: crear, editar solo lo cambiado desde que se abrió el editor, y guardar sin cambios no manda nada",
        ejecutar: () => {
          const cat = catalogoBase([{ ...r1, carpeta: "Lunes" }]);
          const crear = opGuardarRutina(cat, { ...r1, id: "r2" }, null);
          const editar = opGuardarRutina(cat, { ...r1, nombre: "Pecho", actualizado: "2026-11-20" }, r1);
          const sinCambios = opGuardarRutina(cat, { ...r1, actualizado: "2026-11-20" }, r1);
          const borrada = opGuardarRutina(catalogoBase([]), { ...r1, nombre: "X", actualizado: "2026-11-20" }, r1);
          const sinAntes = opGuardarRutina(cat, { ...r1, carpeta: "Lunes" }, undefined);
          const { docs } = aplicarE({ [CAT]: cat }, [entradaE("e", editar.nombre, editar.args, T0 + 1)]);
          const r = docs[CAT].rutinas[0];
          return comparar(
            { crear: opEnTexto(crear), editar: opEnTexto(editar), sinCambios: opEnTexto(sinCambios), borrada: opEnTexto(borrada), sinAntes: opEnTexto(sinAntes), queda: `${r.nombre}|${r.carpeta}|${r.actualizado}` },
            {
              crear: `crearRutina:${json({ rutina: { ...r1, id: "r2" } })}`,
              editar: `editarRutina:${json({ id: "r1", cambios: { nombre: "Pecho", actualizado: "2026-11-20" } })}`,
              sinCambios: "null",
              borrada: `editarRutina:${json({ id: "r1", cambios: { nombre: "X", actualizado: "2026-11-20" } })}`,
              sinAntes: "null",
              queda: "Pecho|Lunes|2026-11-20",
            }
          );
        },
      },
      {
        // Lo que se ve: el propio exp_1 con el equipo cambiado en otro aparato («mancuerna»), el press de banca favorito,
        // ajustes en kg con 90 s, y el aviso con pecho cerrado el 1-nov y sin pausa.
        // - el editor del propio, abierto con «barra», guarda el nombre nuevo → solo el nombre (el equipo es el de la copia);
        //   lo mismo sin cambiar nada → nada;
        // - favorito a true (ya lo es) → nada; a false → personalizar; la nota de un ejercicio sin personalizar → personalizar;
        // - ajustes: kg (ya) → nada; lb con 90 (igual) → solo la unidad;
        // - avisos: la pausa nula (ya) y el mapa de grupos igual → nada; el mapa con pierna nueva → solo pierna; silenciar →
        //   solo eso.
        // Aplicados el propio y el aviso de pierna: «Remo bajo» con «mancuerna», y pecho y pierna en los grupos.
        nombre: "Ejercicios propios, personalizar, ajustes y avisos: solo lo tocado que no es ya así",
        ejecutar: () => {
          const remo = { id: "exp_1", nombre: "Remo", tipo: "peso_reps", musculo: "espalda", secundarios: [], equipo: "barra", archivado: false };
          const cat = { ...catalogoBase(), propios: [{ ...remo, equipo: "mancuerna" }], personalizados: { [EJ]: { favorito: true } }, ajustes: { unidadPeso: "kg", descansoSeg: 90 }, aviso: { grupos: { pecho: "2026-11-01" }, pausa: null } };
          const ops = {
            propio: opEditarPropio(cat, "exp_1", { nombre: "Remo bajo", musculo: "espalda", equipo: "barra" }, remo),
            propioIgual: opEditarPropio(cat, "exp_1", { nombre: "Remo" }, remo),
            fav0: opPersonalizar(cat, EJ, { favorito: true }),
            fav1: opPersonalizar(cat, EJ, { favorito: false }),
            nota: opPersonalizar(cat, "ex_otro", { nota: "x" }),
            aj0: opAjustes(cat, { unidadPeso: "kg" }),
            aj1: opAjustes(cat, { unidadPeso: "lb", descansoSeg: 90 }),
            av0: opAviso(cat, { pausa: null, grupos: { pecho: "2026-11-01" } }),
            av1: opAviso(cat, { grupos: { pecho: "2026-11-01", pierna: "2026-11-20" } }),
            av2: opAviso(cat, { silenciadoHasta: "2026-12-01" }),
          };
          const { docs, resultados } = aplicarE({ [CAT]: cat }, [entradaE("p", ops.propio.nombre, ops.propio.args, T0 + 1), entradaE("a", ops.av1.nombre, ops.av1.args, T0 + 2)]);
          const textos = Object.fromEntries(Object.entries(ops).map(([k, o]) => [k, opEnTexto(o)]));
          const p = docs[CAT].propios[0];
          return comparar({ ...textos, resultados, propioQueda: `${p.nombre}|${p.equipo}`, grupos: json(docs[CAT].aviso.grupos) }, {
            propio: `editarPropio:${json({ id: "exp_1", cambios: { nombre: "Remo bajo" } })}`, propioIgual: "null",
            fav0: "null", fav1: `personalizar:${json({ id: EJ, cambios: { favorito: false } })}`, nota: `personalizar:${json({ id: "ex_otro", cambios: { nota: "x" } })}`,
            aj0: "null", aj1: `editarAjustes:${json({ cambios: { unidadPeso: "lb" } })}`,
            av0: "null", av1: `ponerAviso:${json({ cambios: { grupos: { pierna: "2026-11-20" } } })}`, av2: `ponerAviso:${json({ cambios: { silenciadoHasta: "2026-12-01" } })}`,
            resultados: "aplicada,aplicada", propioQueda: "Remo bajo|mancuerna", grupos: json({ pecho: "2026-11-01", pierna: "2026-11-20" }),
          });
        },
      },
      {
        // Con X en curso (actualizado T0), a la hora t = T0 + 9:
        // - la misma X con otra hora → nada (solo cambia `actualizado`);
        // - X con otro nombre → ponerBorrador con la sesión entera y `actualizado` = t;
        // - «reemplazar» X por sí misma → nada (no es otra sesión);
        // - empezar Y reemplazando X → ponerBorrador de Y con `reemplaza: X`;
        // - Y sin nada en curso → ponerBorrador de Y sin `reemplaza`;
        // - una sesión sin id → nada.
        nombre: "Entreno en curso: solo se manda si cambia algo más que la hora, con la hora de ahora y lo que reemplaza",
        ejecutar: () => {
          const X = ses("X");
          const Y = ses("Y");
          const t = T0 + 9;
          const r = [
            opPonerBorrador(X, { ...X, actualizado: T0 + 5 }, t),
            opPonerBorrador(X, { ...X, nombre: "Otro" }, t),
            opPonerBorrador(X, X, t, "X"),
            opPonerBorrador(X, Y, t, "X"),
            opPonerBorrador(null, Y, t),
            opPonerBorrador(null, { inicio: "2026-11-19T12:00:00.000Z" }, t),
          ];
          return comparar({ r: opsEnTexto(r) }, { r: `null,ponerBorrador:X:Otro:${t}:-,null,ponerBorrador:Y:Empuje:${t}:X,ponerBorrador:Y:Empuje:${t}:-,null` });
        },
      },
      {
        // Copia con que se abrió el editor: X con dos series de 100 kg × 5, la primera con RIR 2, y sin gimnasio (null).
        // Se guarda: nombre «Pecho», esfuerzo 4, el campo gimnasio quitado, la primera serie a 105 kg sin RIR y la segunda
        // quitada. → cambios { nombre, esfuerzo, actualizado: 999 }, quitar [gimnasio], series { X_s0: { kg: 105, rir: null } }
        // (el RIR que desaparece va como null), quitarSeries [X_s1]. Lo mismo sin cambios → null; otra sesión → null.
        // Aplicado (directa) sobre noviembre con la copia: «Pecho», 4, sin gimnasio, una serie de 105 con RIR null.
        nombre: "Corregir un entreno pasado: solo lo cambiado desde que se abrió el editor, serie a serie",
        ejecutar: () => {
          const base = ses("X", { series: 2 });
          const [s0, s1] = base.ejercicios[0].series;
          const antes = { ...base, ejercicios: [{ ...base.ejercicios[0], series: [{ ...s0, rir: 2 }, s1] }] };
          const { gimnasio, ...sinGimnasio } = antes;
          const despues = { ...sinGimnasio, nombre: "Pecho", esfuerzo: 4, ejercicios: [{ ...antes.ejercicios[0], series: [{ ...s0, kg: 105 }] }] };
          const args = argsEditarSesion(antes, despues, 999);
          const igual = argsEditarSesion(antes, JSON.parse(JSON.stringify(antes)), 999);
          const otra = argsEditarSesion(antes, { ...despues, id: "Y" }, 999);
          const r = aplicarE({ [K11]: mes(M11, [antes]) }, [entradaE("e", "editarSesion", { ...args, mes: M11, meses: [M11], pesoCorporal: 80 }, T0 + 1)], { directa: true });
          const s = r.docs[K11].sesiones[0];
          return comparar(
            { args: json(args), igual, otra, r: r.resultados, queda: `${s.nombre}|${s.esfuerzo}|${"gimnasio" in s}|${s.ejercicios[0].series.map((x) => `${x.kg}:${x.rir}`).join(",")}` },
            {
              args: json({ id: "X", cambios: { nombre: "Pecho", esfuerzo: 4, actualizado: 999 }, quitar: ["gimnasio"], series: { X_s0: { kg: 105, rir: null } }, quitarSeries: ["X_s1"] }),
              igual: null, otra: null, r: "aplicada", queda: "Pecho|4|false|105:null",
            }
          );
        },
      },
    ],
  };
}

// ---------- El paso de las copias viejas del aparato (S3b, diseño §5.1) ----------
function grupoCopiasViejas() {
  const X = ses("X");
  const Y = ses("Y", { inicio: "2026-11-19T14:00:00.000Z" });
  const pasar = (f) => opsEnTexto(opsDeLasCopiasViejas({ ejercicioDe: ejercicioDeBiblioteca, pesoCorporal: 80, ...f }));
  return {
    grupo: "Entreno (R4, S3b): el paso de las copias viejas del aparato",
    casos: [
      {
        // - cola vieja con A y B (sin borrador que subir: el del aparato es «no hay entreno» y en la nube tampoco hay) → un
        //   terminar por cada una, en su mes (2026-11), con los tipos de la biblioteca (DEFS) y el peso del perfil;
        // - borrador del aparato más nuevo que el de la nube (T0+10 frente a T0) → ponerBorrador del suyo;
        // - más viejo (T0 frente a T0+10) → nada: gana la nube;
        // - sin borrador en la nube → ponerBorrador del suyo (con su hora, T0);
        // - el del aparato ya está en la cola vieja (terminado aquí) → solo su terminar: no vuelve a estar en curso;
        // - nada en el aparato → nada; un borrador estropeado (sin inicio) → nada (lanzaría en cada carga).
        nombre: "Cada entreno de la cola vieja, un terminar; el borrador se decide como al abrir antes de S3b",
        ejecutar: () => {
          const A = ses("A");
          const B = ses("B", { inicio: "2026-11-19T13:00:00.000Z" });
          const ops = opsDeLasCopiasViejas({ cola: [A, B], borradorLocal: { sesion: null, actualizado: T0 + 5, cerradas: { A: T0, B: T0 + 5 } }, borradorNube: { version: 1, sesion: null, actualizado: T0 }, ejercicioDe: ejercicioDeBiblioteca, pesoCorporal: 80 });
          return comparar({
            cola: opsEnTexto(ops), defs: json(ops[0].args.defs), peso: ops[1].args.pesoCorporal,
            masNuevo: pasar({ borradorLocal: { sesion: { ...X, nombre: "aquí", actualizado: T0 + 10 }, actualizado: T0 + 10 }, borradorNube: { version: 1, sesion: { ...X, nombre: "nube" }, actualizado: T0 } }),
            masViejo: pasar({ borradorLocal: { sesion: { ...X, nombre: "aquí" }, actualizado: T0 }, borradorNube: { version: 1, sesion: { ...X, nombre: "nube", actualizado: T0 + 10 }, actualizado: T0 + 10 } }),
            sinNube: pasar({ borradorLocal: { sesion: X, actualizado: T0 }, borradorNube: null }),
            yaTerminado: pasar({ cola: [X], borradorLocal: { sesion: { ...X, actualizado: T0 + 10 }, actualizado: T0 + 10 }, borradorNube: { version: 1, sesion: X, actualizado: T0 } }),
            nada: pasar({ cola: null, borradorLocal: null, borradorNube: null }),
            estropeado: pasar({ borradorLocal: { sesion: { id: "Z" }, actualizado: T0 + 10 }, borradorNube: null }),
          }, {
            cola: "terminarSesion:A:2026-11,terminarSesion:B:2026-11", defs: json(DEFS), peso: 80,
            masNuevo: `ponerBorrador:X:aquí:${T0 + 10}:-`, masViejo: "", sinNube: `ponerBorrador:X:Empuje:${T0}:-`,
            yaTerminado: "terminarSesion:X:2026-11", nada: "", estropeado: "",
          });
        },
      },
      {
        // El «no hay entreno» del aparato (T0+10) frente a X en curso en la nube (T0):
        // - de S0b, con X cerrada aquí a las T0+10 → descartar X con la hora de ese cierre;
        // - de antes de S0b (sin `cerradas`), con X en la cola vieja → su terminar y descartar X a las T0+10 (la hora del «no
        //   hay entreno», como hacía la transición de S0b);
        // - la de la nube es otra (Y, de otro aparato), no cerrada aquí → nada: no se vacía el entreno de otro aparato;
        // - en la nube tampoco hay entreno → nada;
        // - X siguió en otro aparato después del cierre (T0+20) → nada: gana la nube.
        nombre: "Un «no hay entreno» viejo solo cierra en la cuenta una sesión cerrada en este aparato",
        ejecutar: () => {
          const conCierre = { sesion: null, actualizado: T0 + 10, cerradas: { X: T0 + 10 } };
          return comparar({
            s0b: pasar({ borradorLocal: conCierre, borradorNube: { version: 1, sesion: X, actualizado: T0 } }),
            antesDeS0b: pasar({ cola: [X], borradorLocal: { sesion: null, actualizado: T0 + 10 }, borradorNube: { version: 1, sesion: X, actualizado: T0 } }),
            otra: pasar({ borradorLocal: conCierre, borradorNube: { version: 1, sesion: Y, actualizado: T0 } }),
            sinNada: pasar({ borradorLocal: { sesion: null, actualizado: T0 + 10 }, borradorNube: { version: 1, sesion: null, actualizado: T0 } }),
            masNueva: pasar({ borradorLocal: conCierre, borradorNube: { version: 1, sesion: { ...X, actualizado: T0 + 20 }, actualizado: T0 + 20 } }),
          }, {
            s0b: `descartarBorrador:X:${T0 + 10}`, antesDeS0b: `terminarSesion:X:2026-11,descartarBorrador:X:${T0 + 10}`, otra: "", sinNada: "", masNueva: "",
          });
        },
      },
      {
        // Con el motor y el registro de la app. En la nube: noviembre con A (ya subida), el índice rehecho con ella, y el
        // borrador con Y en curso (de otro aparato, T0) y A cerrada por el `cerradas` de S0b. En el aparato a, la cola vieja
        // con A y B y un «no hay entreno» de T0+5 con las dos cerradas. a usa noviembre (como el hook, que sostiene el mes
        // actual) y pasa sus copias:
        // - terminar A → «hecha» (ya está en su mes con las mismas series, el índice ya la cuenta y está cerrada);
        // - terminar B → «aplicada»; el borrador no se toca (Y no se cerró aquí).
        // Al salir: noviembre con A y B, el índice con 2, Y sigue en curso en la nube y en b, y la cola de a vacía.
        nombre: "Con el motor: lo ya subido no se repite, lo que faltaba sale, y el entreno en curso de otro aparato se queda",
        ejecutar: async () => {
          const A = ses("A");
          const B = ses("B", { inicio: "2026-11-19T13:00:00.000Z" });
          const m = crearMundo();
          const nube = crearNube(m);
          nube.escribirACiegas(K11, JSON.stringify(mes(M11, [A])));
          nube.escribirACiegas(IND, JSON.stringify(reconstruirIndice([mes(M11, [A])], (id) => DEFS[id], 80)));
          nube.escribirACiegas(BOR, JSON.stringify({ version: 1, sesion: Y, actualizado: T0, cerradas: { A: T0 } }));
          const a = await abrir(m, crearAparato(m, nube, { nombre: "a" }), { registro: REG_APP }, [CAT, IND, BOR]);
          const b = await abrir(m, crearAparato(m, nube, { nombre: "b" }), { registro: REG_APP }, [CAT, IND, BOR]);
          a.motor.usar(K11);
          await cargarYa(m, a, K11);
          const ops = opsDeLasCopiasViejas({ cola: [A, B], borradorLocal: { sesion: null, actualizado: T0 + 5, cerradas: { A: T0, B: T0 + 5 } }, borradorNube: a.motor.valor(BOR), ejercicioDe: ejercicioDeBiblioteca, pesoCorporal: 80 });
          const resultados = ops.map((o) => a.motor.hacer(o.nombre, o.args).resultado).join(",");
          await m.avanzar(5000);
          return comparar(
            { ops: opsEnTexto(ops), resultados, mes: idsDe(nube.doc(K11)), meses: nube.doc(IND).meses[M11], enCurso: nube.doc(BOR).sesion.id, b: b.motor.valor(BOR).sesion.id, cola: estadosCola(a) },
            { ops: "terminarSesion:A:2026-11,terminarSesion:B:2026-11", resultados: "hecha,aplicada", mes: "A,B", meses: 2, enCurso: "Y", b: "Y", cola: "" }
          );
        },
      },
      {
        // Revisión de S3b, C1. Cola vieja con sesiones cuyo mes el motor no lleva (un inicio ilegible; 2202 y 1969, fuera de
        // 1970-2099) delante de una buena (B, 19-nov-2026) y de una del límite (E, 15-ene-1970 a mediodía UTC: 1970-01 en
        // cualquier zona de España). Solo B y E tienen su terminar; las otras se quedan sin operación (lanzaría al calcular
        // sus claves). El borrador del aparato lleva la de inicio ilegible, más nueva que la nube (T0+10 frente a T0): sigue
        // contando como terminada aquí, así que no vuelve a estar en curso (ningún ponerBorrador).
        nombre: "Una sesión vieja con fecha imposible no tiene operación, y no frena a las demás",
        ejecutar: () => {
          const Mala = ses("Mala", { inicio: "no-es-fecha" });
          const Lejos = ses("Lejos", { inicio: "2202-11-19T12:00:00.000Z" });
          const Antes = ses("Antes", { inicio: "1969-06-15T12:00:00.000Z" });
          const B = ses("B", { inicio: "2026-11-19T13:00:00.000Z" });
          const E = ses("E", { inicio: "1970-01-15T12:00:00.000Z" });
          return comparar({
            ops: pasar({
              cola: [Mala, Lejos, Antes, B, E],
              borradorLocal: { sesion: { ...Mala, actualizado: T0 + 10 }, actualizado: T0 + 10 },
              borradorNube: { version: 1, sesion: null, actualizado: T0 },
            }),
          }, { ops: "terminarSesion:B:2026-11,terminarSesion:E:1970-01" });
        },
      },
      {
        // Con el motor (revisión de S3b, C1). Nube vacía. El aparato hace, por este orden:
        // 1. un terminar de Lejos con su mes (2202-11), como lo habría preparado una copia sin la comprobación → lanza («No se
        //    han podido calcular las claves de terminarSesion») y se apunta en `errores`;
        // 2. el terminar de B → «aplicada» (no se para en la de antes);
        // 3. un ponerBorrador de una sesión sin inicio → «error» (la operación lanza al aplicarse): el borrador viejo se queda.
        // Resultado: una entrada en la cola (`ids`), B pasada, el borrador se queda, un error. Lo que queda de la cola vieja
        // `[Lejos, B, una sin id, null]` es solo Lejos; de `[B]`, nada (null: se borra la clave). Al salir: noviembre con B,
        // el índice con 1 en noviembre y la cola del aparato vacía.
        nombre: "Con el motor: tras una que falla se siguen haciendo las demás, y de la copia vieja solo se queda lo que no ha pasado",
        ejecutar: async () => {
          const Lejos = ses("Lejos", { inicio: "2202-11-19T12:00:00.000Z" });
          const B = ses("B", { inicio: "2026-11-19T13:00:00.000Z" });
          const m = crearMundo();
          const nube = crearNube(m);
          const a = await abrir(m, crearAparato(m, nube, { nombre: "a" }), { registro: REG_APP }, [CAT, IND, BOR]);
          const ops = [
            { nombre: "terminarSesion", args: { sesion: Lejos, mes: "2202-11", defs: DEFS, pesoCorporal: 80 } },
            { nombre: "terminarSesion", args: { sesion: B, mes: M11, defs: DEFS, pesoCorporal: 80 } },
            { nombre: "ponerBorrador", args: { sesion: { id: "Z" } } },
          ];
          const r = hacerLasCopiasViejas(a.motor, ops);
          await m.avanzar(5000);
          return comparar({
            ids: r.ids.length, pasadas: [...r.pasadas].join(","), borradorQueda: r.borradorQueda, errores: r.errores.length,
            error: r.errores[0], queda: idsDe({ sesiones: colaViejaQueQueda([Lejos, B, { nombre: "sin id" }, null], r.pasadas) }),
            nada: colaViejaQueQueda([B], r.pasadas), mes: idsDe(nube.doc(K11)), meses: nube.doc(IND).meses[M11], cola: estadosCola(a),
          }, {
            ids: 1, pasadas: "B", borradorQueda: true, errores: 1, error: "terminarSesion: No se han podido calcular las claves de terminarSesion",
            queda: "Lejos", nada: null, mes: "B", meses: 1, cola: "",
          });
        },
      },
      {
        // Revisión de S3b, C1 y C2. Copias viejas del aparato: cola `[A, B, una sin id, null]` y el borrador con X en curso.
        // - En la cola del motor, el terminar de A (ya confirmado) y un ponerBorrador de otra sesión (Y) → quedan sin pasar el
        //   terminar de B y el borrador X (lo que no es una sesión con id no cuenta);
        // - con el ponerBorrador de X también en la cola del motor → solo B;
        // - el borrador viejo «no hay entreno» → solo cuentan las de la cola (A y B, sin nada en el motor);
        // - sin copias → nada.
        // Y la lectura: la cola vieja se lee; un borrador que no es JSON, como si no estuviera (null); otra cuenta, nada.
        nombre: "Lo que queda en las copias viejas sin estar en la cola del motor (cerrar sesión y «Descargar mis datos»)",
        ejecutar: () => {
          const A = ses("A");
          const B = ses("B", { inicio: "2026-11-19T13:00:00.000Z" });
          const enTexto = (l) => l.map((c) => `${c.op}:${c.sesion.id}`).join(",");
          const entradas = [
            { id: "e1", op: "terminarSesion", args: { sesion: A, mes: M11 }, estado: "confirmada" },
            { id: "e2", op: "ponerBorrador", args: { sesion: Y }, estado: "pendiente" },
          ];
          const copias = { cola: [A, B, { nombre: "sin id" }, null], borrador: { sesion: X, actualizado: T0 } };
          const almacen = {
            "fooddraft:entreno-pendientes:cuenta-a": JSON.stringify([A]),
            "fooddraft:entreno-borrador:cuenta-a": "{roto",
          };
          const falso = { getItem: (k) => (k in almacen ? almacen[k] : null) };
          const leida = leerCopiasViejasEntreno(falso, "cuenta-a");
          const otra = leerCopiasViejasEntreno(falso, "cuenta-b");
          return comparar({
            conMotor: enTexto(copiasViejasSinPasar(copias, entradas)),
            conBorrador: enTexto(copiasViejasSinPasar(copias, [...entradas, { id: "e3", op: "ponerBorrador", args: { sesion: X }, estado: "pendiente" }])),
            sinEntreno: enTexto(copiasViejasSinPasar({ cola: [A, B], borrador: { sesion: null, actualizado: T0 } })),
            sinCopias: enTexto(copiasViejasSinPasar({ cola: null, borrador: null }, entradas)),
            leida: `${idsDe({ sesiones: leida.cola })}|${leida.borrador}`, otra: `${otra.cola}|${otra.borrador}`,
          }, {
            conMotor: "terminarSesion:B,ponerBorrador:X", conBorrador: "terminarSesion:B", sinEntreno: "terminarSesion:A,terminarSesion:B",
            sinCopias: "", leida: "A|null", otra: "null|null",
          });
        },
      },
    ],
  };
}

// ---------- La app con dos aparatos (S3b) ----------
// Dos aparatos con la misma cuenta y el registro de la app, con lo que decidirían las pantallas (las op… de
// logica/entreno-operaciones.js) sobre lo que ve cada uno.
function grupoAppDosAparatos() {
  const FIJAS = [CAT, IND, BOR];
  async function dos(docs = {}) {
    const m = crearMundo();
    const nube = crearNube(m);
    for (const [k, v] of Object.entries(docs)) nube.escribirACiegas(k, JSON.stringify(v));
    const a = await abrir(m, crearAparato(m, nube, { nombre: "a" }), { registro: REG_APP }, FIJAS);
    const b = await abrir(m, crearAparato(m, nube, { nombre: "b" }), { registro: REG_APP }, FIJAS);
    return { m, nube, a, b };
  }
  const hacerOp = (p, o) => (o ? p.motor.hacer(o.nombre, o.args).resultado : "nada");
  const avisos = (p) => p.avisos.map((x) => `${x.tipo}:${x.op}`).join(",");
  return {
    grupo: "Entreno (R4, S3b): la app con dos aparatos (el registro de la app)",
    casos: [
      {
        // A empieza X (nada en curso) y pone 105 kg en su serie: B lo ve sin recargar. B la termina con lo que ve (105 kg),
        // sin haber cargado noviembre (`sinCargar`) → aplicada. En A: el borrador vacío, noviembre (que A usa) con X a 105
        // kg y el índice que ve con 1 en noviembre; en la nube, noviembre con X. Sin avisos y con las colas vacías.
        nombre: "El entreno en vivo: lo que se apunta en uno se ve en el otro, y terminarlo en el otro lo cierra en los dos",
        ejecutar: async () => {
          const { m, nube, a, b } = await dos();
          hacerOp(a, opPonerBorrador(null, ses("X"), T0 + 1));
          await m.avanzar(5000);
          const vioB1 = b.motor.valor(BOR).sesion.id;
          const actual = a.motor.valor(BOR).sesion;
          const ej = actual.ejercicios[0];
          hacerOp(a, opPonerBorrador(actual, { ...actual, ejercicios: [{ ...ej, series: [{ ...ej.series[0], kg: 105 }] }] }, T0 + 2));
          await m.avanzar(5000);
          const s = b.motor.valor(BOR).sesion;
          const vioB2 = s.ejercicios[0].series[0].kg;
          const fin = b.motor.hacer("terminarSesion", { sesion: s, mes: M11, defs: defsDeSesion(s, ejercicioDeBiblioteca), pesoCorporal: 80 }).resultado;
          a.motor.usar(K11);
          await m.avanzar(5000);
          const mesA = a.motor.valor(K11);
          return comparar(
            {
              vioB1, vioB2, fin, borradorA: a.motor.valor(BOR).sesion, mesA: idsDe(mesA), kgA: mesA && mesA.sesiones[0].ejercicios[0].series[0].kg,
              indiceA: a.motor.valor(IND).meses[M11], nube: idsDe(nube.doc(K11)), colas: estadosCola(a) + estadosCola(b), avisos: avisos(a) + avisos(b),
            },
            { vioB1: "X", vioB2: 105, fin: "aplicada", borradorA: null, mesA: "X", kgA: 105, indiceA: 1, nube: "X", colas: "", avisos: "" }
          );
        },
      },
      {
        // A abre el editor de r1 (su copia). B cambia la carpeta con su copia y guarda (carpeta y día 2026-11-20). A cambia el
        // nombre y guarda con su copia: manda solo el nombre (ni la carpeta vieja ni el día, que ya es el que ve). Quedan los
        // dos cambios en la nube y en los dos: Pecho, Lunes, 2026-11-20. Sin avisos y con las colas vacías.
        nombre: "Una rutina con el editor abierto en un aparato y cambiada en el otro: se quedan los dos cambios",
        ejecutar: async () => {
          const r1 = { id: "r1", nombre: "Empuje", carpeta: null, ejercicios: [], actualizado: "2026-11-19" };
          const { m, nube, a, b } = await dos({ [CAT]: catalogoBase([r1]) });
          const antesA = JSON.parse(JSON.stringify(a.motor.valor(CAT).rutinas[0]));
          const antesB = JSON.parse(JSON.stringify(b.motor.valor(CAT).rutinas[0]));
          hacerOp(b, opGuardarRutina(b.motor.valor(CAT), { ...antesB, carpeta: "Lunes", actualizado: "2026-11-20" }, antesB));
          await m.avanzar(5000);
          const opA = opGuardarRutina(a.motor.valor(CAT), { ...antesA, nombre: "Pecho", actualizado: "2026-11-20" }, antesA);
          hacerOp(a, opA);
          await m.avanzar(5000);
          const ver = (c) => `${c.rutinas[0].nombre}|${c.rutinas[0].carpeta}|${c.rutinas[0].actualizado}`;
          return comparar(
            { mandaA: json(opA.args.cambios), nube: ver(nube.doc(CAT)), a: ver(a.motor.valor(CAT)), b: ver(b.motor.valor(CAT)), colas: estadosCola(a) + estadosCola(b), avisos: avisos(a) + avisos(b) },
            { mandaA: json({ nombre: "Pecho" }), nube: "Pecho|Lunes|2026-11-20", a: "Pecho|Lunes|2026-11-20", b: "Pecho|Lunes|2026-11-20", colas: "", avisos: "" }
          );
        },
      },
      {
        // O (octubre, 100 kg). A abre el editor de O (su copia). B lo corrige con su copia: el nombre «Pecho B» (directa,
        // aplicada). A cambia solo el peso de la serie a 120 y guarda con su copia: manda solo esa serie y `actualizado`, no el
        // nombre viejo (aplicada). Queda «Pecho B» con 120 kg, y el récord de peso del índice en 120.
        nombre: "Corregir un entreno pasado con el editor abierto mientras el otro lo corrige: solo va lo cambiado",
        ejecutar: async () => {
          const O = ses("O", { inicio: "2026-10-05T12:00:00.000Z" });
          const { m, nube, a, b } = await dos({ [K10]: mes(M10, [O]), [IND]: reconstruirIndice([mes(M10, [O])], (id) => DEFS[id], 80) });
          const antesA = JSON.parse(JSON.stringify((await a.motor.leer([K10])).valores[K10].sesiones[0]));
          const antesB = JSON.parse(JSON.stringify((await b.motor.leer([K10])).valores[K10].sesiones[0]));
          const argsB = argsEditarSesion(antesB, { ...antesB, nombre: "Pecho B" }, T0 + 1);
          const rB = await b.motor.directa("editarSesion", { ...argsB, mes: M10, meses: [M10], pesoCorporal: 80 });
          await m.avanzar(5000);
          const ej = antesA.ejercicios[0];
          const argsA = argsEditarSesion(antesA, { ...antesA, ejercicios: [{ ...ej, series: [{ ...ej.series[0], kg: 120 }] }] }, T0 + 2);
          const rA = await a.motor.directa("editarSesion", { ...argsA, mes: M10, meses: [M10], pesoCorporal: 80 });
          await m.avanzar(5000);
          const s = nube.doc(K10).sesiones[0];
          return comparar(
            { rB: rB.resultado, rA: rA.resultado, mandaA: json(argsA), queda: `${s.nombre}|${s.ejercicios[0].series[0].kg}`, pesoMax: nube.doc(IND).ejercicios[EJ].records.pesoMax.valor },
            { rB: "aplicada", rA: "aplicada", mandaA: json({ id: "O", cambios: { actualizado: T0 + 2 }, series: { O_s0: { kg: 120 } } }), queda: "Pecho B|120", pesoMax: 120 }
          );
        },
      },
    ],
  };
}
