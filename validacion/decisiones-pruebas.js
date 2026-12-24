// Casos del historial de decisiones (logica/decisiones.js; diseño de los cambios de forma, local/auditoria-2026-11/
// 19-cambios-de-forma.md, §2): qué apunta cada operación y con qué fecha, lo que se lee de él («Tus etapas», el resumen mensual, la
// exportación) y dos aparatos a la vez. Los importa validacion/tests.js. No forma parte de la app.
// Los valores esperados se han calculado a mano a partir de las reglas, antes de ejecutar los casos.
//
// Las cuentas de los objetivos, con el perfil ANA (mujer de 1990, 165 cm, 60 kg, escritorio, sin entrenar) en 2026. Metabolismo basal:
// 10 × 60 + 6,25 × 165 − 5 × 36 − 161 = 1290,25; × 1,25 = 1612,8125. Grasa: 0,85 × 60 = 51 g (más que su suelo, 36).
// - mantenimiento: 1613 kcal, 60 g de proteína (1 g/kg) y (1612,8125 − 240 − 459) / 4 = 228,45 → 228 g de carbohidrato;
// - definición (−15 %, 2,2 g/kg): 1370,89 → 1371 kcal, 132 g y (1370,89 − 528 − 459) / 4 = 95,97 → 96 g;
// - volumen (+12 %, 1,6 g/kg): 1806,35 → 1806 kcal, 96 g y (1806,35 − 384 − 459) / 4 = 240,84 → 241 g.
import { congelar } from "sincro-sellos";
import { aplicarOperacion } from "sincro-operaciones";
import { cubre } from "sincro-cola";
import { registroDeLaApp } from "sincro-registro";
import { CLAVE_DATOS, opPerfil, opDecisionesAlDia, datosNuevos } from "datos-operaciones";
import { calcularObjetivosPerfil } from "objetivos";
import { tramosDe, valorEnFecha, etapasDe, entradasDecisiones, esZona, zonaDelAparato} from "decisiones";
import { calcularResumenMensual, cumplimientoMacrosMes, etapaAlAcabarElMes, tiposDelDia } from "resumen-mensual";
import { construirExportacion, filasDecisiones, textoCSV, CABECERAS } from "exportacion";
import { comparar, HORA, DIA, crearMundo, crearNube, crearAparato, abrir, estadosCola, canon } from "./sincro-pruebas.js";

const D = CLAVE_DATOS;
const REG = registroDeLaApp();
const MAD = "Europe/Madrid";
const TOK = "Asia/Tokyo";
// Mediodía UTC de un día.
const dia = (f) => Date.parse(`${f}T12:00:00Z`);

const ANA = { nombre: "Ana", sexo: "mujer", anioNacimiento: 1990, altura: 165, peso: 60, palBase: "escritorio", entrenamientos: [], objetivo: "mantenimiento", calibracionKcal: 0 };
const MANT = { kcal: 1613, prot: 60, fat: 51, carb: 228 };
const DEFI = { kcal: 1371, prot: 132, fat: 51, carb: 96 };
const VOL = { kcal: 1806, prot: 96, fat: 51, carb: 241 };
const doc = (extra = {}) => ({ version: 2, perfil: ANA, objetivos: MANT, perfilOnboardingDone: true, ...extra });

const entrada = (id, op, args, creada) => congelar({ id, op, args, creada, claves: REG.clavesDe({ op, args }) || [], estado: "pendiente" });
// Aplica entradas en orden, como la transacción y la pantalla: `[id, op, args, creada]`, con `ahora` = la hora de cada una.
function aplicar(inicial, entradas, ahora = null) {
  let e = { [D]: congelar(inicial) };
  const res = [];
  for (const [id, op, args, creada] of entradas) {
    const r = aplicarOperacion(REG, entrada(id, op, args, creada), e, ahora ?? creada);
    res.push(r.apartar ? "apartada:" + r.apartar : r.resultado);
    if (!r.apartar) e = r.estados;
  }
  return { doc: e[D], dec: (e[D] && e[D].decisiones) || {}, res: res.join(",") };
}
const editar = (id, cambios, fecha, creada = dia(fecha)) => [id, "editarPerfil", { cambios, anio: 2026, ...(fecha ? { fecha } : {}) }, creada];
const alDia = (id, args, creada = dia(args.fecha)) => [id, "ponerDecisionesAlDia", args, creada];

export function gruposDecisiones() {
  return [grupoApuntar(), grupoRarezas(), grupoLeer(), grupoDosAparatos()];
}

function grupoApuntar() {
  return {
    grupo: "Historial de decisiones: qué se apunta y con qué fecha",
    casos: [
      {
        // La cuenta que pasó a definición el 1-dic (su sello) y a volumen el 10-ene: el 1-dic se conserva, porque se lee antes de
        // cambiar nada. La altura no tiene sello suyo: la fecha del alta (`perfil`, 25-nov). Los objetivos, la del último cambio.
        nombre: "El primer cambio conserva la fecha del anterior, que estaba en su sello",
        ejecutar: () => {
          const sellos = { perfil: [dia("2026-11-25"), "a"], "perfil.objetivo": [dia("2026-12-01"), "b"] };
          const r = aplicar(doc({ perfil: { ...ANA, objetivo: "definicion" }, objetivos: DEFI, _sellos: sellos }), [editar("c", { objetivo: "volumen" }, "2027-01-10")]);
          return comparar(
            { objetivo: canon(r.dec.objetivo), altura: canon(r.dec.altura), objetivos: canon(r.dec.objetivos), sinZona: r.dec.zona === undefined },
            {
              objetivo: canon({ "2026-12-01": "definicion", "2027-01-10": "volumen" }), altura: canon({ "2026-11-25": 165 }),
              objetivos: canon({ "2026-12-01": DEFI, "2027-01-10": VOL }), sinZona: true,
            }
          );
        },
      },
      {
        nombre: "Sin ningún sello no se inventa la fecha: «inicio»; un dato sin valor se apunta como null",
        ejecutar: () => {
          const r = aplicar(doc(), [editar("c", { peso: 58 }, "2027-01-10")]);
          return comparar(
            { peso: canon(r.dec.peso), altura: canon(r.dec.altura), hora: canon(r.dec.horaEntreno), datos: Object.keys(r.dec).sort().join(",") },
            { peso: canon({ inicio: 60, "2027-01-10": 58 }), altura: canon({ inicio: 165 }), hora: canon({ inicio: null }), datos: "altura,calibracionKcal,diasEntreno,entrenamientos,entrenoComida,horaEntreno,objetivo,objetivos,palBase,peso,presetComidas,repartoComidas" }
          );
        },
      },
      {
        // El historial decía definición desde el 2-ene; una copia vieja puso volumen el 5 (cambia el perfil y su sello, no el
        // historial), y el 9 la app nueva vuelve a mantenimiento: los cuatro días de volumen no se pierden.
        nombre: "Un cambio hecho desde una copia vieja de la app se apunta con la fecha de su sello",
        ejecutar: () => {
          const r = aplicar(
            doc({ perfil: { ...ANA, objetivo: "volumen" }, objetivos: VOL, _sellos: { "perfil.objetivo": [dia("2027-01-05"), "v"] }, decisiones: { objetivo: { inicio: "mantenimiento", "2027-01-02": "definicion" } } }),
            [editar("c", { objetivo: "mantenimiento" }, "2027-01-09")]
          );
          return comparar(
            { objetivo: canon(r.dec.objetivo) },
            { objetivo: canon({ inicio: "mantenimiento", "2027-01-02": "definicion", "2027-01-05": "volumen", "2027-01-09": "mantenimiento" }) }
          );
        },
      },
      {
        // El día 3 en Tokio, 81; se vuela al oeste, y allí aún es día 2 al poner 82. El último valor tiene que ser el del perfil: 82,
        // en el día 3. Y dos cambios el mismo día dejan el último, aunque sea volver al de antes.
        nombre: "La fecha nunca retrocede, y de un día queda solo el último valor",
        ejecutar: () => {
          const r = aplicar(doc({ perfil: { ...ANA, peso: 80 } }), [
            editar("a", { peso: 81 }, "2027-01-03", dia("2027-01-03")),
            editar("b", { peso: 82 }, "2027-01-02", dia("2027-01-03") + HORA),
          ]);
          const s = aplicar(r.doc, [editar("c", { peso: 90 }, "2027-01-08"), editar("d", { peso: 82 }, "2027-01-08", dia("2027-01-08") + HORA)]);
          return comparar(
            { oeste: canon(r.dec.peso), mismoDia: canon(s.dec.peso), tramos: tramosDe(s.dec.peso).length },
            { oeste: canon({ inicio: 80, "2027-01-03": 82 }), mismoDia: canon({ inicio: 80, "2027-01-03": 82, "2027-01-08": 82 }), tramos: 2 }
          );
        },
      },
      {
        // Una entrada de 2030 (un reloj adelantado): cambiar otro dato no la toca; al cambiar ese, se aparta y el valor nuevo ya no se
        // queda detrás de ella. Y una operación que diga 2030 se apunta, como mucho, mañana (el 11, con la hora de aquí en el 10).
        nombre: "Un reloj adelantado años no deja el historial atascado en el futuro",
        ejecutar: () => {
          const malo = doc({ perfil: { ...ANA, peso: 70 }, decisiones: { peso: { inicio: 60, "2030-05-01": 70 } } });
          const r = aplicar(malo, [editar("a", { altura: 166 }, "2027-01-10")]);
          const s = aplicar(r.doc, [editar("b", { peso: 71 }, "2027-01-20")]);
          const f = aplicar(doc(), [editar("c", { peso: 61 }, "2030-05-01", dia("2027-01-10"))]);
          return comparar(
            { otro: canon(r.dec.peso), nada: r.dec.apartadas === undefined, suyo: canon(s.dec.peso), apartadas: canon(s.dec.apartadas), tope: canon(f.dec.peso) },
            { otro: canon({ inicio: 60, "2030-05-01": 70 }), nada: true, suyo: canon({ inicio: 60, "2027-01-20": 71 }), apartadas: canon([{ dato: "peso", desde: "2030-05-01", valor: 70, apartada: "2027-01-20" }]), tope: canon({ inicio: 60, "2027-01-11": 61 }) }
          );
        },
      },
      {
        // El alta lo apunta todo con su fecha (no «inicio»: se sabe desde cuándo). Repetida, nada. Una operación sin fecha (de una
        // versión anterior, que esperaba en la cola) vale el día UTC en que se creó.
        nombre: "El alta apunta todo con su fecha; una operación de antes, sin fecha, con el día en que se hizo",
        ejecutar: () => {
          const alta = ["a", "guardarPerfilInicial", { perfil: ANA, anio: 2026, fecha: "2026-12-30" }, dia("2026-12-30")];
          const nueva = { ...datosNuevos(), perfil: null, perfilOnboardingDone: false };
          const r = aplicar(nueva, [alta, alta]);
          const v = aplicar(nueva, [["b", "guardarPerfilInicial", { perfil: ANA, anio: 2026 }, Date.UTC(2026, 11, 30, 23, 30)]]);
          const e = aplicar(doc(), [["c", "editarPerfil", { cambios: { peso: 61 }, anio: 2026 }, dia("2027-01-04")]]);
          return comparar(
            { res: r.res, objetivo: canon(r.dec.objetivo), objetivos: canon(r.dec.objetivos), hora: canon(r.dec.horaEntreno), vieja: canon(v.dec.peso), editar: canon(e.dec.peso) },
            {
              res: "aplicada,hecha", objetivo: canon({ "2026-12-30": "mantenimiento" }), objetivos: canon({ "2026-12-30": MANT }), hora: canon({ "2026-12-30": null }),
              vieja: canon({ "2026-12-30": 60 }), editar: canon({ inicio: 60, "2027-01-04": 61 }),
            }
          );
        },
      },
      {
        // Lo que no se sigue (el nombre) no deja entrada, pero la foto inicial se hace igual. Y lo que no se conoce del historial (un
        // dato de una versión más nueva) se conserva.
        nombre: "El nombre no se apunta, y lo desconocido del historial se conserva",
        ejecutar: () => {
          const r = aplicar(doc({ decisiones: { sexo: { inicio: "mujer" }, peso: { inicio: 60 } } }), [editar("a", { nombre: "Ana B." }, "2027-01-10")]);
          return comparar({ nombre: r.dec.nombre === undefined, sexo: canon(r.dec.sexo), peso: canon(r.dec.peso) }, { nombre: true, sexo: canon({ inicio: "mujer" }), peso: canon({ inicio: 60 }) });
        },
      },
      {
        // Cerrar un ciclo en definición (−100 de calibración) aceptando +200 y el peso nuevo, 58. Los dos cambios y los objetivos
        // que salen quedan con la fecha del cierre. Tendencia: 60 y 58 en 14 días, −1 kg por semana: −1,69 % semanal.
        // Objetivos con 58 kg y calibración 100: basal 1270,25 × 1,25 = 1587,8125; × 0,85 + 100 = 1449,64 → 1450.
        nombre: "Cerrar un ciclo apunta la calibración, el peso de referencia y los objetivos con la fecha del cierre",
        ejecutar: () => {
          const pesoTracking = {
            vecesSemana: 3, duracionSemanas: 2, cicloInicio: "2026-12-01", historial: [], recordatorioDescartadoFecha: null, historialCiclos: [], pausas: [],
            entradas: [{ id: "p1", fecha: "2026-12-01", peso: 60, atipico: false, motivo: "" }, { id: "p2", fecha: "2026-12-15", peso: 58, atipico: false, motivo: "" }],
          };
          const r = aplicar(doc({ perfil: { ...ANA, objetivo: "definicion", calibracionKcal: -100 }, objetivos: DEFI, pesoTracking }), [
            ["c", "cerrarCiclo", { cicloInicio: "2026-12-01", fecha: "2026-12-16", ajusteKcal: 200, pesoNuevo: 58, objetivo: "definicion", anio: 2026 }, dia("2026-12-16")],
          ]);
          return comparar(
            { res: r.res, calibracion: canon(r.dec.calibracionKcal), peso: canon(r.dec.peso), kcal: `${r.dec.objetivos.inicio.kcal}|${r.dec.objetivos["2026-12-16"].kcal}`, objetivo: canon(r.dec.objetivo) },
            { res: "aplicada", calibracion: canon({ inicio: -100, "2026-12-16": 100 }), peso: canon({ inicio: 60, "2026-12-16": 58 }), kcal: "1371|1450", objetivo: canon({ inicio: "definicion" }) }
          );
        },
      },
      {
        // Sin conexión, el peso cambia el día 3 y el día 5: la cola no puede juntarlos, o el día 3 desaparece. Dos del día 3, sí.
        // Una de antes (sin fecha) no se junta con una nueva. Un cambio de etapa no se junta nunca, como antes.
        nombre: "La cola junta dos cambios del mismo dato solo si son del mismo día",
        ejecutar: () => {
          const e = (id, cambios, fecha, creada) => entrada(id, "editarPerfil", { cambios, anio: 2026, ...(fecha ? { fecha } : {}) }, creada);
          const a = e("a", { peso: 61 }, "2027-01-03", 1000);
          return comparar(
            {
              mismoDia: cubre(REG, e("b", { peso: 62 }, "2027-01-03", 2000), a), otroDia: cubre(REG, e("c", { peso: 62 }, "2027-01-05", 2000), a),
              deAntes: cubre(REG, e("d", { peso: 62 }, "2027-01-05", 2000), e("e", { peso: 61 }, null, 1000)),
              etapa: cubre(REG, e("f", { objetivo: "volumen" }, "2027-01-03", 2000), e("g", { objetivo: "definicion" }, "2027-01-03", 1000)),
            },
            { mismoDia: true, otroDia: false, deAntes: false, etapa: false }
          );
        },
      },
      {
        // Al abrir la app: la primera vez hace la foto y apunta la zona; después, nada (null). En otra zona, solo la zona. Con el alta
        // a medias, sin datos o sin que el navegador diga la zona, lo que toca. Una «zona» que no lo es no se manda.
        nombre: "Al abrir la app solo se manda si hay algo que apuntar, y lo apuntado no se vuelve a pedir",
        ejecutar: () => {
          const pedir = (d, zona, fecha = "2027-01-10") => opDecisionesAlDia(d, { fecha, zona, ahora: dia(fecha) });
          const primera = pedir(doc(), MAD);
          const r = aplicar(doc(), [alDia("a", primera.args), alDia("a2", primera.args)]);
          const viaje = pedir(r.doc, TOK, "2027-01-15");
          const s = aplicar(r.doc, [alDia("b", viaje.args)]);
          return comparar(
            {
              primera: canon(primera), res: r.res, perfil: r.doc.perfil === undefined ? "" : canon(r.doc.perfil) === canon({ ...r.doc.perfil, ...ANA }), zona: canon(r.dec.zona), peso: canon(r.dec.peso),
              otraVez: canon(pedir(r.doc, MAD)), otroDia: canon(pedir(r.doc, MAD, "2027-02-10")), viaje: canon(viaje), zonas: canon(s.dec.zona), vuelta: canon(pedir(s.doc, TOK, "2027-01-15")),
              alta: canon(pedir(doc({ perfilOnboardingDone: false }), MAD)), nada: canon(pedir(null, MAD)), sinZona: canon(pedir(doc(), null)), rara: canon(pedir(r.doc, "<b>")),
              altaEnElServidor: aplicar(doc({ perfilOnboardingDone: false }), [alDia("c", primera.args)]).res,
              formas: [MAD, "UTC", "Etc/GMT+3", "America/Argentina/Buenos_Aires", "", "a b", null].map(esZona).join(","),
            },
            {
              primera: canon({ nombre: "ponerDecisionesAlDia", args: { fecha: "2027-01-10", zona: MAD } }), res: "aplicada,hecha", perfil: true, zona: canon({ "2027-01-10": MAD }), peso: canon({ inicio: 60 }),
              otraVez: "null", otroDia: "null", viaje: canon({ nombre: "ponerDecisionesAlDia", args: { fecha: "2027-01-15", zona: TOK } }), zonas: canon({ "2027-01-10": MAD, "2027-01-15": TOK }), vuelta: "null",
              alta: "null", nada: "null", sinZona: canon({ nombre: "ponerDecisionesAlDia", args: { fecha: "2027-01-10" } }), rara: "null",
              altaEnElServidor: "hecha", formas: "true,true,true,true,false,false,false",
            }
          );
        },
      },
      {
        // Quien se saltó el perfil no tiene nada suyo que apuntar: solo la zona. Al ponerlo después, todo con la fecha de ese día.
        nombre: "Sin perfil solo se apunta la zona, y al crearlo queda con la fecha de ese día",
        ejecutar: () => {
          const r = aplicar({ version: 2, perfil: null, perfilOnboardingDone: true }, [alDia("a", { fecha: "2027-01-10", zona: MAD })]);
          const antes = canon(r.dec);
          const s = aplicar(r.doc, [editar("b", ANA, "2027-01-12")]);
          return comparar({ antes, peso: canon(s.dec.peso), objetivo: canon(s.dec.objetivo) }, { antes: canon({ zona: { "2027-01-10": MAD } }), peso: canon({ "2027-01-12": 60 }), objetivo: canon({ "2027-01-12": "mantenimiento" }) });
        },
      },
      {
        // La zona la dice el navegador. Uno que no la diga, o que lance al pedírsela, deja `null`: no se apunta nada.
        nombre: "La zona del aparato sale del navegador, y si no la dice es null",
        ejecutar: () => {
          const original = Intl.DateTimeFormat;
          const con = (f) => {
            Intl.DateTimeFormat = f;
            try { return String(zonaDelAparato()); } finally { Intl.DateTimeFormat = original; }
          };
          return comparar(
            {
              dada: con(() => ({ resolvedOptions: () => ({ timeZone: TOK }) })), sin: con(() => ({ resolvedOptions: () => ({}) })),
              lanza: con(() => { throw new Error("sin Intl"); }), real: esZona(zonaDelAparato()),
            },
            { dada: TOK, sin: "null", lanza: "null", real: true }
          );
        },
      },
      {
        nombre: "La pantalla manda el día de quien cambia el perfil",
        ejecutar: () => comparar(
          { o: canon(opPerfil(doc(), { ...ANA, peso: 61 }, ANA, { anio: 2027, fecha: "2027-01-03" })) },
          { o: canon({ nombre: "editarPerfil", args: { cambios: { peso: 61 }, anio: 2027, fecha: "2027-01-03" } }) }
        ),
      },
    ],
  };
}

function grupoRarezas() {
  return {
    grupo: "Historial de decisiones: sellos de otros datos, relojes y datos mal escritos",
    casos: [
      {
        // El alta es del 25-nov y después solo se tocó un alimento (5-dic): los objetivos son del 25-nov, no del 5-dic. Un sello de
        // `perfilOnboardingDone` (6-dic) tampoco es del perfil, aunque empiece igual.
        nombre: "La fecha de los objetivos sale de los sellos del perfil, no de los de otros datos",
        ejecutar: () => {
          const sellos = { perfil: [dia("2026-11-25"), "a"], "foods.f1.kcal": [dia("2026-12-05"), "b"], perfilOnboardingDone: [dia("2026-12-06"), "c"] };
          const r = aplicar(doc({ _sellos: sellos }), [alDia("d", { fecha: "2027-01-10", zona: MAD })]);
          return comparar(
            { objetivos: canon(r.dec.objetivos), sello: canon(r.doc._sellos["decisiones.zona"]) },
            { objetivos: canon({ "2026-11-25": MANT }), sello: canon([dia("2027-01-10"), "d"]) }
          );
        },
      },
      {
        // El 10 a las 12 UTC, el tope es el 11. Al cambiar los dos datos, la entrada del 11 se queda (al este ya es ese día) y el valor
        // nuevo va encima, porque la fecha no retrocede; la del 12 se aparta, y el nuevo va al 11, la última que queda. La zona de un
        // reloj adelantado también se aparta: si no, no se podría apuntar ninguna más.
        nombre: "Mañana vale y pasado mañana no, también en la zona",
        ejecutar: () => {
          const r = aplicar(doc({ decisiones: { peso: { "2027-01-11": 60 }, altura: { "2027-01-11": 170, "2027-01-12": 165 }, zona: { "2030-01-01": TOK } } }), [editar("a", { peso: 61, altura: 166 }, "2027-01-10")]);
          return comparar(
            { peso: canon(r.dec.peso), altura: canon(r.dec.altura), zona: canon(r.dec.zona), apartadas: r.dec.apartadas.map((x) => `${x.dato} ${x.desde} ${x.valor}`).join(", ") },
            { peso: canon({ "2027-01-11": 61 }), altura: canon({ "2027-01-11": 166 }), zona: canon({ "2027-01-10": TOK }), apartadas: "altura 2027-01-12 165, zona 2030-01-01 Asia/Tokyo" }
          );
        },
      },
      {
        // El reloj de este aparato va atrasado: aquí es 26-ago y el historial, bueno, llega al 1-dic. Abrir la app no toca nada (ni la
        // zona, ni lo que parece un cambio de una copia vieja). Si la persona cambia la etapa, sus dos entradas posteriores se apartan
        // (no se pierden) y los otros datos se quedan como estaban. La etapa de una copia vieja, con el sello del 20-dic: igual, se deja.
        nombre: "Abrir la app con el reloj atrasado no borra ni mueve nada, y un cambio aparta lo que parece futuro sin perderlo",
        ejecutar: () => {
          const objetivo = { "2026-06-01": "volumen", "2026-09-10": "definicion", "2026-12-01": "mantenimiento" };
          const decisiones = { objetivo, peso: { "2026-06-01": 84, "2026-12-01": 60 }, zona: { "2026-12-01": MAD } };
          const sellos = { perfil: [dia("2026-06-01"), "a"], "perfil.objetivo": [dia("2026-12-01"), "b"], "perfil.peso": [dia("2026-12-01"), "b"], "decisiones.zona": [dia("2026-12-01"), "c"] };
          const d = doc({ decisiones, _sellos: sellos });
          const abrir = aplicar(d, [alDia("x", { fecha: "2026-08-26", zona: TOK })]);
          const vieja = aplicar({ ...d, perfil: { ...ANA, objetivo: "volumen" }, _sellos: { ...sellos, "perfil.objetivo": [dia("2026-12-20"), "v"] } }, [alDia("x", { fecha: "2026-08-26", zona: TOK })]);
          const cambia = aplicar(d, [editar("y", { objetivo: "definicion" }, "2026-08-26")]);
          return comparar(
            {
              abrir: ["objetivo", "peso", "zona"].map((k) => canon(abrir.dec[k])).join(" "), sello: canon(abrir.doc._sellos["decisiones.zona"]), vieja: canon(vieja.dec.objetivo),
              etapa: canon(cambia.dec.objetivo), peso: canon(cambia.dec.peso), apartadas: canon(cambia.dec.apartadas.filter((x) => x.dato === "objetivo")),
            },
            {
              abrir: [objetivo, decisiones.peso, decisiones.zona].map(canon).join(" "), sello: canon([dia("2026-12-01"), "c"]), vieja: canon(objetivo),
              etapa: canon({ "2026-06-01": "volumen", "2026-08-26": "definicion" }), peso: canon(decisiones.peso),
              apartadas: canon([{ dato: "objetivo", desde: "2026-09-10", valor: "definicion", apartada: "2026-08-26" }, { dato: "objetivo", desde: "2026-12-01", valor: "mantenimiento", apartada: "2026-08-26" }]),
            }
          );
        },
      },
      {
        // La primera vez, con un sello del futuro (el 20-dic, visto el 1-dic): al abrir no se apunta ese dato, y se hará cuando el reloj
        // cuadre. Si la persona lo cambia, no se sabe desde cuándo valía lo de antes: `inicio`, y no la fecha del alta.
        nombre: "La foto inicial no se inventa la fecha de un sello del futuro",
        ejecutar: () => {
          const d = doc({ _sellos: { perfil: [dia("2026-11-25"), "a"], "perfil.peso": [dia("2026-12-20"), "b"] } });
          const abrir = aplicar(d, [alDia("x", { fecha: "2026-12-01" })]);
          const cambia = aplicar(d, [editar("y", { peso: 61 }, "2026-12-01")]);
          const luego = aplicar(abrir.doc, [alDia("z", { fecha: "2026-12-21" })]);
          return comparar(
            { abrir: String(abrir.dec.peso), altura: canon(abrir.dec.altura), cambia: canon(cambia.dec.peso), luego: canon(luego.dec.peso) },
            { abrir: "undefined", altura: canon({ "2026-11-25": 165 }), cambia: canon({ inicio: 60, "2026-12-01": 61 }), luego: canon({ "2026-12-20": 60 }) }
          );
        },
      },
      {
        // En definición desde el 25-nov, con el idioma cambiado el 22-dic: los objetivos son del 25-nov. Con el peso del 5-dic, del 5-dic.
        nombre: "Cambiar el idioma no hace más nuevos los objetivos; cambiar el peso, sí",
        ejecutar: () => {
          const con = (extra) => aplicar(doc({ _sellos: { perfil: [dia("2026-11-25"), "a"], "perfil.idioma": [dia("2026-12-22"), "b"], ...extra } }), [alDia("x", { fecha: "2027-01-02" })]).dec;
          return comparar(
            { idioma: Object.keys(con({}).objetivos).join(), peso: Object.keys(con({ "perfil.peso": [dia("2026-12-05"), "c"] }).objetivos).join() },
            { idioma: "2026-11-25", peso: "2026-12-05" }
          );
        },
      },
      {
        // Cada dato del perfil, cambiado solo él: si mueve los objetivos (los calcula la función de verdad), su sello les pone la fecha
        // (5-dic); si no, se quedan con la del alta (25-nov). Si algún día la fórmula usa otro dato, este caso lo dice. `actividad` solo
        // cuenta en un perfil sin `palBase`.
        nombre: "La fecha de los objetivos la ponen justo los datos que los mueven",
        ejecutar: () => {
          const { palBase: _palBase, ...antiguo } = ANA;
          const cambios = {
            objetivo: "volumen", calibracionKcal: 100, palBase: "de_pie", entrenamientos: [{ tipo: "pesas", horas: 1, frecuenciaSemanal: 3 }], peso: 70, altura: 180, sexo: "hombre", anioNacimiento: 1980, actividad: "alto",
            nombre: "Eva", idioma: "gl", avatar: "hombre", presetComidas: "cinco-5", repartoComidas: { Comida: 1 }, diasEntreno: ["Lunes"], horaEntreno: "tarde", entrenoComida: { momento: "antes", comida: "Cena" }, notificacionesPush: true, avisoDescongelar: true,
          };
          const mueven = [];
          const fechan = [];
          for (const [campo, valor] of Object.entries(cambios)) {
            const perfil = campo === "actividad" ? antiguo : ANA;
            const kcal = (p) => canon(calcularObjetivosPerfil(p, 2026));
            if (kcal({ ...perfil, actividad: "ligero" }) !== kcal({ ...perfil, actividad: "ligero", [campo]: valor })) mueven.push(campo);
            const r = aplicar(doc({ perfil, _sellos: { perfil: [dia("2026-11-25"), "a"], [`perfil.${campo}`]: [dia("2026-12-05"), "b"] } }), [alDia("x", { fecha: "2027-01-02" })]);
            if (Object.keys(r.dec.objetivos).join() === "2026-12-05") fechan.push(campo);
          }
          const espera = "objetivo,calibracionKcal,palBase,entrenamientos,peso,altura,sexo,anioNacimiento,actividad";
          return comparar({ mueven: mueven.join(), fechan: fechan.join() }, { mueven: espera, fechan: espera });
        },
      },
      {
        // Una entrada del futuro y, además, un cambio de una copia vieja sin sello: al abrir no se toca (escribiría encima de la entrada).
        // Con el sello del alta en el futuro, la foto espera. Y abrir otra vez sin nada nuevo es «hecha», no otra escritura.
        nombre: "Al abrir, lo dudoso espera, y sin nada que apuntar no hay escritura",
        ejecutar: () => {
          const futura = { inicio: "mantenimiento", "2030-01-01": "definicion" };
          const r = aplicar(doc({ perfil: { ...ANA, objetivo: "volumen" }, decisiones: { objetivo: futura } }), [alDia("x", { fecha: "2027-01-09" })]);
          const s = aplicar(doc({ _sellos: { perfil: [dia("2027-03-01"), "a"] } }), [alDia("x", { fecha: "2027-01-09" })]);
          const dos = aplicar(doc(), [alDia("x", { fecha: "2027-01-09" }), alDia("y", { fecha: "2027-01-10" })]);
          return comparar({ objetivo: canon(r.dec.objetivo), alta: canon(s.dec), dos: dos.res }, { objetivo: canon(futura), alta: canon({}), dos: "aplicada,hecha" });
        },
      },
      {
        // Una copia vieja cambia la etapa con un sello anterior a lo apuntado (o sin sello): se apunta el día en que se ve, el 9-ene.
        // Con la fecha del sello se escribiría encima del 5-ene, y la definición se perdería.
        nombre: "Un cambio de una copia vieja con una fecha imposible no escribe encima del valor de antes",
        ejecutar: () => {
          const con = (sellos) => canon(aplicar(doc({ perfil: { ...ANA, objetivo: "volumen" }, _sellos: sellos, decisiones: { objetivo: { inicio: "mantenimiento", "2027-01-05": "definicion" } } }), [alDia("x", { fecha: "2027-01-09" })]).dec.objetivo);
          const espera = canon({ inicio: "mantenimiento", "2027-01-05": "definicion", "2027-01-09": "volumen" });
          return comparar({ anterior: con({ "perfil.objetivo": [dia("2027-01-02"), "v"] }), sinSello: con({}) }, { anterior: espera, sinSello: espera });
        },
      },
      {
        // La zona que ya está no renueva su sello aunque haya otra cosa que apuntar, y una puesta al día sin zona no pone ninguno.
        nombre: "El sello de la zona solo cambia cuando cambia la zona",
        ejecutar: () => {
          const d = doc({ decisiones: { zona: { "2027-01-01": MAD } }, _sellos: { "decisiones.zona": [dia("2027-01-01"), "z"] } });
          const misma = aplicar(d, [alDia("x", { fecha: "2027-01-10", zona: MAD })]);
          const sin = aplicar(doc(), [alDia("x", { fecha: "2027-01-10" })]);
          return comparar(
            { res: misma.res, misma: canon(misma.doc._sellos["decisiones.zona"]), sin: sin.res, sello: canon(sin.doc._sellos && sin.doc._sellos["decisiones.zona"]) },
            { res: "aplicada", misma: canon([dia("2027-01-01"), "z"]), sin: "aplicada", sello: canon(undefined) }
          );
        },
      },
      {
        // Un perfil muy antiguo dice «moderado» en `actividad`: el historial apunta su equivalente, «de pie». Al guardarlo con el
        // formulario de ahora (escritorio), el de antes queda.
        nombre: "La actividad de un perfil muy antiguo se apunta con su nombre de ahora",
        ejecutar: () => {
          const { palBase: _palBase, ...antiguo } = ANA;
          const r = aplicar(doc({ perfil: { ...antiguo, actividad: "moderado" } }), [editar("a", { palBase: "escritorio" }, "2027-01-10")]);
          return comparar({ palBase: canon(r.dec.palBase), hora: canon(r.dec.horaEntreno) }, { palBase: canon({ inicio: "de_pie", "2027-01-10": "escritorio" }), hora: canon({ inicio: null }) });
        },
      },
      {
        // Cerrar un ciclo sin aceptar ningún cambio no toca el historial ni los objetivos (aunque las fórmulas dieran hoy otra cosa).
        nombre: "Cerrar un ciclo sin aceptar nada no apunta nada",
        ejecutar: () => {
          const pesoTracking = {
            vecesSemana: 3, duracionSemanas: 2, cicloInicio: "2026-12-01", historial: [], recordatorioDescartadoFecha: null, historialCiclos: [], pausas: [],
            entradas: [{ id: "p1", fecha: "2026-12-01", peso: 60, atipico: false, motivo: "" }, { id: "p2", fecha: "2026-12-15", peso: 60, atipico: false, motivo: "" }],
          };
          const r = aplicar(doc({ objetivos: { ...MANT, kcal: 1600 }, pesoTracking }), [
            ["c", "cerrarCiclo", { cicloInicio: "2026-12-01", fecha: "2026-12-16", ajusteKcal: 0, pesoNuevo: null, objetivo: "mantenimiento", anio: 2026 }, dia("2026-12-16")],
          ]);
          return comparar({ res: r.res, historial: r.doc.decisiones === undefined, kcal: r.doc.objetivos.kcal }, { res: "aplicada", historial: true, kcal: 1600 });
        },
      },
      {
        // Una operación con la fecha o la zona mal escritas se aparta (no se guarda nada): una fecha rara en el historial no se podría
        // ordenar. Y lo que ya hubiera mal escrito en un documento no cuenta como fecha.
        nombre: "Una operación con la fecha o la zona mal escritas se aparta, y una clave que no es una fecha no cuenta",
        ejecutar: () => {
          const con = (op, args) => aplicar(op === "guardarPerfilInicial" ? { ...datosNuevos(), perfil: null, perfilOnboardingDone: false } : doc(), [["a", op, args, dia("2027-01-10")]]).res;
          const mala = (op, args) => con(op, args).startsWith("apartada:");
          return comparar(
            {
              editar: mala("editarPerfil", { cambios: { peso: 61 }, anio: 2026, fecha: "3-1-2027" }), alta: mala("guardarPerfilInicial", { perfil: ANA, anio: 2026, fecha: 5 }),
              sinFecha: mala("ponerDecisionesAlDia", { zona: MAD }), zona: mala("ponerDecisionesAlDia", { fecha: "2027-01-10", zona: "a b" }), sinZona: con("ponerDecisionesAlDia", { fecha: "2027-01-10" }),
              zonas: ["9Europa", "Europe/Madrid<b>", " UTC"].map(esZona).join(","), tramos: canon(tramosDe({ "2027-01-05": 1, "x2027-01-06": 2, "2027-01-07T10": 3 })),
            },
            { editar: true, alta: true, sinFecha: true, zona: true, sinZona: "aplicada", zonas: "false,false,false", tramos: canon([{ desde: "2027-01-05", hasta: null, valor: 1 }]) }
          );
        },
      },
    ],
  };
}

// Una cuenta con dos etapas: volumen desde el 1-dic y definición desde el 3-ene, con cambios en medio.
const HISTORIAL = {
  objetivo: { "2026-12-01": "volumen", "2027-01-03": "definicion" },
  objetivos: { "2026-12-01": VOL, "2026-12-20": { ...VOL, kcal: 1830 }, "2027-01-03": DEFI },
  peso: { "2026-12-01": 60, "2026-12-20": 61 },
  altura: { inicio: 165 },
  calibracionKcal: { "2026-12-01": 0 },
  entrenamientos: { "2026-12-01": [], "2027-01-03": [{ tipo: "pesas", horas: 1, frecuenciaSemanal: 3 }] },
  repartoComidas: { "2026-12-01": { Comida: 0.5, Cena: 0.5 }, "2027-01-03": { Desayuno: 0.2, Comida: 0.4, Cena: 0.4 } },
  presetComidas: { "2026-12-01": "dos", "2027-01-03": "tres" },
};

function grupoLeer() {
  return {
    grupo: "Historial de decisiones: etapas, resumen mensual y exportación",
    casos: [
      {
        nombre: "Los tramos juntan las entradas iguales, «inicio» va el primero y antes de la primera fecha no se sabe",
        ejecutar: () => {
          const d = { "2027-01-10": "b", inicio: "a", "2027-01-05": "a", "2027-02-01": "a" };
          const v = (f, h = { x: d }) => String(valorEnFecha(h, "x", f));
          return comparar(
            {
              tramos: canon(tramosDe(d)), nada: tramosDe(undefined).length, antes: v("2020-01-01"), justo: v("2027-01-10"), entre: v("2027-01-31"), despues: v("2027-03-01"),
              noSeSabe: v("2026-01-01", { x: { "2027-01-05": "a" } }), sinDato: v("2027-01-01", {}), sinHistorial: v("2027-01-01", null),
            },
            {
              tramos: canon([{ desde: null, hasta: "2027-01-09", valor: "a" }, { desde: "2027-01-10", hasta: "2027-01-31", valor: "b" }, { desde: "2027-02-01", hasta: null, valor: "a" }]),
              nada: 0, antes: "a", justo: "b", entre: "b", despues: "a", noSeSabe: "undefined", sinDato: "undefined", sinHistorial: "undefined",
            }
          );
        },
      },
      {
        // Definición, la primera (la de ahora): 1371 kcal y 61 kg todo el rato. El día que empezó cambiaron también los entrenamientos y
        // el reparto: son decisiones aparte, y se cuentan; las kcal no, porque vienen de la etapa. Volumen: de 1806 a 1830 kcal y de 60 a
        // 61 kg, por el cambio de peso del 20-dic. La plantilla del reparto no se cuenta (lo dice el reparto).
        nombre: "«Tus etapas»: fechas, kcal y peso de cada una, y qué más cambió mientras duró",
        ejecutar: () => {
          const [ahora, antes, ...mas] = etapasDe(HISTORIAL);
          const ver = (e) => `${e.etapa}|${e.desde}|${e.hasta}|${e.kcal.de}-${e.kcal.a}|${e.peso.de}-${e.peso.a}`;
          const cambios = (e) => e.cambios.map((c) => `${c.fecha} ${c.dato}`).join(", ");
          return comparar(
            { ahora: ver(ahora), cambiosAhora: cambios(ahora), antes: ver(antes), cambiosAntes: cambios(antes), pesoAntes: `${antes.cambios[0].antes}→${antes.cambios[0].valor}`, mas: mas.length, sin: etapasDe(undefined).length },
            {
              ahora: "definicion|2027-01-03|null|1371-1371|61-61", cambiosAhora: "2027-01-03 entrenamientos, 2027-01-03 repartoComidas",
              antes: "volumen|2026-12-01|2027-01-02|1806-1830|60-61", cambiosAntes: "2026-12-20 peso, 2026-12-20 objetivos", pesoAntes: "60→61", mas: 0, sin: 0,
            }
          );
        },
      },
      {
        // Sin saber desde cuándo: la etapa de antes sale sin fecha de comienzo, con lo que se sabe. Sin elegir (null) es mantenimiento.
        // Un dato que no se conocía hasta mitad de la etapa se cuenta sin «antes».
        nombre: "Una etapa de la que no se sabe el comienzo lo dice, y no se inventa el valor anterior",
        ejecutar: () => {
          const e = etapasDe({ objetivo: { inicio: null, "2027-01-03": "mantenimiento", "2027-02-01": "volumen" }, peso: { "2027-01-10": 70 }, objetivos: { inicio: null } });
          return comparar(
            { n: e.length, vieja: `${e[1].etapa}|${e[1].desde}|${e[1].hasta}|${e[1].kcal.de}|${e[1].peso.a}`, cambio: `${e[1].cambios.length}|${e[1].cambios[0].dato}|${e[1].cambios[0].antes}` },
            { n: 2, vieja: "mantenimiento|null|2027-01-31|null|70", cambio: "1|peso|undefined" }
          );
        },
      },
      {
        // Volumen del 1 al 20 de enero. La altura cambia el último día de la etapa (entra) y el día siguiente (ya es de la otra). Los
        // cambios salen por fecha, aunque sean de datos distintos. Las kcal no se sabían al empezar: la primera es la del día 5.
        nombre: "Los cambios de una etapa salen por orden de fecha, con el último día dentro y las kcal en números",
        ejecutar: () => {
          const e = etapasDe({
            objetivo: { "2027-01-01": "volumen", "2027-01-21": "definicion" }, altura: { inicio: 165, "2027-01-20": 166, "2027-01-21": 167 },
            calibracionKcal: { inicio: 0, "2027-01-15": 100 }, palBase: { inicio: "escritorio", "2027-01-10": "de_pie" }, objetivos: { inicio: null, "2027-01-05": VOL, "2027-01-15": { ...VOL, kcal: 1906 } },
          })[1];
          return comparar(
            { cambios: e.cambios.map((c) => `${c.fecha} ${c.dato} ${c.antes}→${c.valor}`).join(", "), kcal: `${e.kcal.de}-${e.kcal.a}` },
            {
              cambios: "2027-01-05 objetivos null→1806, 2027-01-10 palBase escritorio→de_pie, 2027-01-15 calibracionKcal 0→100, 2027-01-15 objetivos 1806→1906, 2027-01-20 altura 165→166",
              kcal: "1806-1906",
            }
          );
        },
      },
      {
        // De volumen (+100 de calibración) a definición el 21-ene: la calibración vuelve a 0 por la etapa, y no es otra decisión. El peso
        // de referencia cambia el último día del volumen, el 20: «60 → 61» lo incluye.
        nombre: "La calibración que vuelve a 0 con la etapa no se cuenta aparte, y el último día de una etapa es suyo",
        ejecutar: () => {
          const [ahora, antes] = etapasDe({ objetivo: { "2027-01-01": "volumen", "2027-01-21": "definicion" }, calibracionKcal: { "2027-01-01": 100, "2027-01-21": 0 }, peso: { "2027-01-01": 60, "2027-01-20": 61 } });
          return comparar({ ahora: ahora.cambios.length, peso: `${antes.peso.de}-${antes.peso.a}` }, { ahora: 0, peso: "60-61" });
        },
      },
      {
        // Quien se saltó el perfil y solo cambió el idioma: ni etapa elegida ni calorías. Si luego lo rellena, sale desde ese día.
        nombre: "Sin etapa elegida ni calorías no hay ninguna etapa que enseñar",
        ejecutar: () => {
          const r = aplicar({ version: 2, perfil: null, perfilOnboardingDone: true }, [editar("a", { idioma: "gl" }, "2026-12-25")]);
          const s = aplicar(r.doc, [editar("b", { ...ANA, objetivo: "volumen" }, "2027-01-10")]);
          return comparar(
            { saltado: etapasDe(r.dec).length, luego: etapasDe(s.dec).map((e) => `${e.etapa} ${e.desde}`).join(), sinElegir: etapasDe({ objetivo: { inicio: null }, objetivos: { inicio: MANT } }).length },
            { saltado: 0, luego: "volumen 2027-01-10", sinElegir: 1 }
          );
        },
      },
      {
        // Diciembre mirado en enero, ya en definición y con tres comidas. El 5 y el 21 de diciembre se hicieron las dos comidas de
        // entonces. Objetivo de carbohidrato de entonces, 241 (90 %: 216,9): el 5 se comieron 220 (llega) y el 21, 200 (no). Proteína, 96
        // (86,4): 90 y 90, llegan los dos. Con lo de ahora (132 g de proteína y Desayuno) no se podría juzgar ningún día.
        nombre: "El cumplimiento de macros juzga cada día con los objetivos y el reparto de ese día",
        ejecutar: () => {
          const reg = (prot, carb) => ({ hecha: true, macros: { kcal: 0, prot, carb, fat: 30 } });
          const cc = { "2026-12-05": { Comida: reg(45, 110), Cena: reg(45, 110) }, "2026-12-21": { Comida: reg(45, 100), Cena: reg(45, 100) } };
          const ahora = ["Desayuno", "Comida", "Cena"];
          const r = cumplimientoMacrosMes(cc, "2026-12", DEFI, ahora, HISTORIAL);
          const sin = cumplimientoMacrosMes(cc, "2026-12", DEFI, ahora);
          return comparar(
            { dias: r.dias, incompletos: r.incompletos, prot: r.prot.pct, carb: r.carb.pct, fat: r.fat.pct, sinHistorial: `${sin.dias}|${sin.incompletos}`, sinReparto: cumplimientoMacrosMes({ "2026-12-05": Object.fromEntries(["Desayuno", "Comida", "Merienda", "Cena"].map((t) => [t, reg(30, 60)])), "2026-12-06": cc["2026-12-05"] }, "2026-12", MANT, []).dias },
            { dias: 2, incompletos: 0, prot: 100, carb: 50, fat: 100, sinHistorial: "0|2", sinReparto: 1 }
          );
        },
      },
      {
        // Enero de 2027 hasta el 10: el 1 y el 2, dos comidas; del 3 al 10, tres: 2 × 2 + 8 × 3 = 28. Hechas 7: 25 %. Diciembre entero, con
        // dos: 62. Noviembre no se sabe (el historial empieza el 1-dic): el reparto de ahora, 3 × 30 = 90, y no hay otro reparto que contar.
        nombre: "Las comidas esperadas suman el reparto de cada día",
        ejecutar: () => {
          const cc = Object.fromEntries(["03", "04"].map((d) => [`2027-01-${d}`, { Desayuno: true, Comida: true, Cena: true }]).concat([["2027-01-01", { Cena: true }]]));
          const data = { perfil: { repartoComidas: HISTORIAL.repartoComidas["2027-01-03"] }, decisiones: HISTORIAL, comidasCompletadas: cc };
          const de = (mes) => { const r = calcularResumenMensual(data, mes, new Date(2027, 0, 10)); return `${r.esperadas}|${r.porcentaje}|${r.otroReparto}`; };
          return comparar(
            { enero: de("2027-01"), diciembre: de("2026-12"), noviembre: de("2026-11"), tipos: `${tiposDelDia(data, "2027-01-02").join("+")} ${tiposDelDia(data, "2027-01-03").join("+")}` },
            { enero: "28|25|true", diciembre: "62|0|true", noviembre: "90|0|false", tipos: "Comida+Cena Desayuno+Comida+Cena" }
          );
        },
      },
      {
        nombre: "Un mes pasado enseña la etapa con la que acabó; el de ahora y los que no se saben (también «inicio»), la de ahora",
        ejecutar: () => {
          const en = (mes, h = HISTORIAL) => canon(etapaAlAcabarElMes(h, mes, new Date(2027, 1, 5)));
          return comparar(
            { diciembre: en("2026-12"), enero: en("2027-01"), ahora: en("2027-02"), noviembre: en("2026-11"), sinHistorial: en("2026-12", null), sinKcal: en("2026-12", { objetivo: { "2026-12-01": "volumen" } }), sinEtapa: en("2026-12", { objetivos: { "2026-12-01": VOL } }), kcalNull: en("2026-12", { objetivo: { "2026-12-01": "volumen" }, objetivos: { "2026-12-01": null } }), inicio: en("2026-12", { objetivo: { inicio: "volumen" }, objetivos: { inicio: VOL } }) },
            { diciembre: canon({ etapa: "volumen", kcal: 1830 }), enero: canon({ etapa: "definicion", kcal: 1371 }), ahora: "null", noviembre: "null", sinHistorial: "null", sinKcal: "null", sinEtapa: "null", kcalNull: "null", inicio: "null" }
          );
        },
      },
      {
        // Una cuenta de antes del historial que cambia de etapa el 10-ene: diciembre solo se conoce por `inicio`, y no se afirma, aunque
        // haya fechas después. Enero, sí. Y una entrada del último día del mes (31-dic) vale para ese mes.
        nombre: "Lo que solo se conoce por «inicio» no se da por sabido, aunque después haya fechas",
        ejecutar: () => {
          const en = (h, mes) => canon(etapaAlAcabarElMes(h, mes, new Date(2027, 1, 5)));
          const vieja = { objetivo: { inicio: "volumen", "2027-01-10": "definicion" }, objetivos: { inicio: { ...VOL, kcal: 1830 }, "2027-01-10": DEFI } };
          const justo = { objetivo: { "2026-12-31": "volumen" }, objetivos: { "2026-12-31": VOL } };
          return comparar(
            { diciembre: en(vieja, "2026-12"), enero: en(vieja, "2027-01"), justo: en(justo, "2026-12") },
            { diciembre: "null", enero: canon({ etapa: "definicion", kcal: 1371 }), justo: canon({ etapa: "volumen", kcal: 1806 }) }
          );
        },
      },
      {
        // Una fila por dato y día; los objetivos, en cuatro. «No se sabe desde cuándo» y «sin valor» son casillas vacías, nunca 0.
        nombre: "La exportación saca una fila por dato y día, con lo que no se sabe en blanco",
        ejecutar: () => {
          const decisiones = { objetivo: { inicio: "volumen" }, horaEntreno: { "2027-01-03": null }, diasEntreno: { "2027-01-03": ["Lunes"] }, objetivos: { "2027-01-03": DEFI }, zona: { "2027-01-03": MAD } };
          const exp = construirExportacion({ ahora: dia("2027-01-10"), datos: { version: 2, decisiones, _sellos: { "decisiones.zona": [1, "a"] } } });
          return comparar(
            { csv: textoCSV(CABECERAS.decisiones, filasDecisiones(exp)).slice(1), enJson: canon(exp.datos), entradas: entradasDecisiones(decisiones).length, sin: filasDecisiones(construirExportacion({ ahora: 0 })).length },
            {
              csv: ["dato,desde,valor", "objetivo,,volumen", 'diasEntreno,2027-01-03,"[""Lunes""]"', "horaEntreno,2027-01-03,", "objetivos_kcal,2027-01-03,1371", "objetivos_prot_g,2027-01-03,132", "objetivos_grasa_g,2027-01-03,51", "objetivos_carb_g,2027-01-03,96", "zona,2027-01-03,Europe/Madrid", ""].join("\r\n"),
              enJson: canon({ version: 2, decisiones }), entradas: 5, sin: 0,
            }
          );
        },
      },
    ],
  };
}

function grupoDosAparatos() {
  async function dos(inicial) {
    const m = crearMundo();
    const nube = crearNube(m);
    nube.escribirACiegas(D, JSON.stringify(inicial));
    const A = crearAparato(m, nube, { nombre: "a" });
    const B = crearAparato(m, nube, { nombre: "b" });
    const a = await abrir(m, A, { registro: REG }, [D]);
    const b = await abrir(m, B, { registro: REG }, [D]);
    // Lo que hace useDatos al abrir la app y al volver a ella, con la zona y el día de cada aparato.
    const volver = (p, zona) => {
      const ahora = m.ahora();
      const o = opDecisionesAlDia(p.motor.valor(D), { fecha: new Date(ahora).toISOString().slice(0, 10), zona, ahora });
      if (o) p.motor.hacer(o.nombre, o.args);
      return !!o;
    };
    return { m, nube, A, B, a, b, volver };
  }
  const dec = (nube) => nube.doc(D).decisiones;
  return {
    grupo: "Historial de decisiones con dos aparatos",
    casos: [
      {
        // Los dos se abren a la vez: cada uno manda la foto y su zona (T0 es el 19-nov). El segundo en llegar gana la zona del día. Con
        // los dos abiertos una hora no se contestan: ni una escritura más. Al volver a A, en Madrid, se apunta otra vez, y nada más.
        nombre: "Dos aparatos abiertos en zonas distintas no se contestan sin fin",
        ejecutar: async () => {
          const { m, nube, a, b, volver } = await dos(doc());
          volver(a, MAD);
          await m.avanzar(5000);
          volver(b, TOK);
          await m.avanzar(5000);
          const primeras = nube.escrituras.length;
          const zona1 = canon(dec(nube).zona);
          await m.avanzar(HORA);
          const quietos = nube.escrituras.length;
          volver(a, MAD);
          await m.avanzar(HORA);
          return comparar(
            { primeras, zona1, quietos, final: nube.escrituras.length, zona2: canon(dec(nube).zona), peso: canon(dec(nube).peso), colas: estadosCola(a) + estadosCola(b) },
            { primeras: 2, zona1: canon({ "2026-11-19": TOK }), quietos: 2, final: 3, zona2: canon({ "2026-11-19": MAD }), peso: canon({ inicio: 60 }), colas: "" }
          );
        },
      },
      {
        // A se abre en Tokio sin conexión el 19. B, el 21, apunta Madrid. Al volver A, su zona es más vieja: pierde, y no pisa la de B.
        nombre: "Un aparato que vuelve tras días sin conexión no pisa la zona que otro apuntó después",
        ejecutar: async () => {
          const { m, nube, A, a, b, volver } = await dos(doc());
          A.desconectar();
          await m.avanzar(0);
          volver(a, TOK);
          await m.avanzar(2 * DIA);
          volver(b, MAD);
          await m.avanzar(5000);
          A.conectar();
          await m.avanzar(HORA);
          return comparar(
            { nube: canon(dec(nube).zona), a: canon(a.motor.valor(D).decisiones.zona), b: canon(b.motor.valor(D).decisiones.zona), colas: estadosCola(a) + estadosCola(b) },
            { nube: canon({ "2026-11-21": MAD }), a: canon({ "2026-11-21": MAD }), b: canon({ "2026-11-21": MAD }), colas: "" }
          );
        },
      },
      {
        // Sin conexión, A pone 61 kg el 19 y 62 el 21; mientras, B sube la altura el 20. Al volver A quedan los dos pesos con su día y la
        // altura. Los objetivos, uno por cada cambio, sin retroceder: el del 19 llega después del del 20, y se queda en el 20.
        nombre: "Dos cambios de días distintos hechos sin conexión quedan los dos en el historial",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dos(doc());
          const cambiar = (p, cambios, fecha) => p.motor.hacer("editarPerfil", { cambios, anio: 2026, fecha });
          A.desconectar();
          await m.avanzar(0);
          cambiar(a, { peso: 61 }, "2026-11-19");
          await m.avanzar(DIA);
          cambiar(b, { altura: 166 }, "2026-11-20");
          await m.avanzar(DIA);
          cambiar(a, { peso: 62 }, "2026-11-21");
          await m.avanzar(5000);
          A.conectar();
          await m.avanzar(HORA);
          const d = dec(nube);
          return comparar(
            { peso: canon(d.peso), altura: canon(d.altura), objetivos: Object.keys(d.objetivos).join(","), ultimo: d.objetivos["2026-11-21"] && d.objetivos["2026-11-21"].kcal === nube.doc(D).objetivos.kcal, iguales: canon(a.motor.valor(D).decisiones) === canon(d) && canon(b.motor.valor(D).decisiones) === canon(d) },
            { peso: canon({ inicio: 60, "2026-11-19": 61, "2026-11-21": 62 }), altura: canon({ inicio: 165, "2026-11-20": 166 }), objetivos: "inicio,2026-11-20,2026-11-21", ultimo: true, iguales: true }
          );
        },
      },
    ],
  };
}
