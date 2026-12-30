// Casos de la subtarea S2b de R4: los datos principales (data-v1) pasan al motor de sincronización entre aparatos. Lo que
// decide cada pantalla (qué operación manda, o ninguna si no cambia nada: «Lo que manda cada pantalla», al final de
// logica/datos-operaciones.js), el registro de la app (logica/sincro-registro.js) y la app con dos aparatos sobre la nube
// falsa de validacion/sincro-pruebas.js, con **el registro de verdad**: el mismo que crea auth-bootstrap.jsx. Los importa
// validacion/tests.js. No forma parte de la app.
// Los valores esperados se han calculado a mano a partir de las reglas, antes de ejecutar los casos (las cuentas, en el
// comentario de cada uno).

import { congelar } from "sincro-sellos";
import { aplicarOperacion } from "sincro-operaciones";
import { migrateData, CAMPOS_PERFIL_COMPLETABLES } from "migraciones";
import { FOODS_SEED } from "datos-iniciales";
import {
  CLAVE_DATOS, CLAVES_DATOS, OPERACIONES_DATOS, cambiosParaEditar, opPerfil, opRepetirCuestionario, opPesada,
  opPausarCiclo, opReanudarCiclo, opConfigPeso, opDescartarRecordatorio, opCerrarCiclo, opGuardarEnCatalogo,
  opQuitarDelCatalogo, opBloque, opComida, opFila, opReiniciarLista, argsCerrarCiclo,
} from "datos-operaciones";
import { CLAVE_DIARIO, CLAVE_FAVORITOS, CLAVES_CUERPO, OPERACIONES_CUERPO } from "cuerpo-diario";
import { OPERACIONES_ENTRENO } from "entreno-operaciones";
import { AREAS_DEL_MOTOR, juntarAreas, registroDeLaApp } from "sincro-registro";
import { OPERACIONES_COMIDAS_MESES, claveMesComidas, mesesDelLegado } from "comidas-meses";
import { comparar, json, T0, MIN, HORA, DIA, crearMundo, crearNube, crearAparato, abrir, estadosCola, escriturasDe } from "./sincro-pruebas.js";

const D = CLAVE_DATOS;
const REG = registroDeLaApp();
const F = "2026-11-19";
// Una operación como la deja `hacer` en la cola, para aplicarla como lo hacen la pantalla y la transacción.
const entrada = (id, o, creada) => congelar({ id, op: o.nombre, args: o.args, creada, claves: REG.clavesDe({ op: o.nombre, args: o.args }) || [], estado: "pendiente" });
function aplicar(doc, entradas, ahora = T0 + HORA) {
  let e = { [D]: congelar(doc) };
  const res = [];
  for (const x of entradas) {
    const r = aplicarOperacion(REG, x, e, ahora);
    res.push(r.apartar ? "apartada:" + r.apartar : r.resultado);
    if (!r.apartar) e = r.estados;
  }
  return { doc: e[D], resultados: res.join(",") };
}
const ver = (o) => (o ? json(o) : "null");

// Un perfil completo (el de sincro-datos-pruebas.js). Metabolismo basal (Mifflin-St Jeor, mujer, 2026, edad 36):
// 10 × 60 + 6,25 × 165 − 5 × 36 − 161 = 1290,25 → 1290; con 59 kg, 1280,25 → 1280.
const ANA = { nombre: "Ana", sexo: "mujer", anioNacimiento: 1990, altura: 165, peso: 60, palBase: "escritorio", entrenamientos: [], objetivo: "mantenimiento", calibracionKcal: 0 };
const P0 = { id: "p0", fecha: "2026-11-10", peso: 81, atipico: false, motivo: "" };
const pesoBase = (extra = {}) => ({ vecesSemana: 3, duracionSemanas: 3, cicloInicio: "2026-11-10", entradas: [P0], historial: [], recordatorioDescartadoFecha: null, historialCiclos: [], pausas: [], ...extra });

export function gruposSincronizacionApp() {
  return [grupoPantallas(), grupoRegistro(), grupoAppDosAparatos()];
}

function grupoPantallas() {
  return {
    grupo: "Sincronización (R4, S2b): lo que manda cada pantalla",
    casos: [
      {
        // antes {a:1,b:2,c:3,d:4} → después {a:1,b:20,c:3,e:5}: cambian b y e, se quita d. Frente a lo que se ve
        // ({a:1,b:2,c:30,d:4,e:5}): b sigue cambiando (2 ≠ 20); e ya es 5 (no se manda); d está, así que se quita. c no va
        // aunque lo que se ve sea 30: la pantalla no lo ha tocado. Sin cambios, null. Con d en noQuitar, solo b; si d ya
        // no está en lo que se ve, tampoco se quita; con b en ignorar, solo d.
        nombre: "cambiosParaEditar: solo lo cambiado desde la copia de la pantalla que no es ya lo que se ve; quitar solo lo que está",
        ejecutar: () => {
          const antes = { a: 1, b: 2, c: 3, d: 4 };
          const despues = { a: 1, b: 20, c: 3, e: 5 };
          const actual = { a: 1, b: 2, c: 30, d: 4, e: 5 };
          return comparar(
            {
              normal: ver(cambiosParaEditar(antes, despues, actual)),
              igual: ver(cambiosParaEditar(antes, { ...antes }, actual)),
              noQuitar: ver(cambiosParaEditar(antes, despues, actual, { noQuitar: ["d"] })),
              sinD: ver(cambiosParaEditar(antes, despues, { a: 1, b: 2 })),
              ignorar: ver(cambiosParaEditar(antes, despues, actual, { ignorar: ["b"] })),
            },
            {
              normal: json({ cambios: { b: 20 }, quitar: ["d"] }), igual: "null", noQuitar: json({ cambios: { b: 20 } }),
              sinD: json({ cambios: { b: 20, e: 5 } }), ignorar: json({ cambios: {}, quitar: ["d"] }),
            }
          );
        },
      },
      {
        // §5.3 del diseño: Perfil abierto desde ayer con peso 60 (`antes`); entretanto otro aparato ha puesto 59. La
        // pantalla guarda `{ ...perfil de ahora, nombre: "Ana B.", peso: 60 (el de su campo, sin tocar) }`. Frente a
        // `antes`, solo cambia el nombre: se manda solo él, y aplicado deja peso 59 y bmr 1280. Si se comparara con lo de
        // ahora (sin `antes`), el peso 60 viajaría también y devolvería el perfil a lo de ayer: por eso las pantallas pasan
        // su copia.
        nombre: "opPerfil: un Perfil abierto desde hace rato manda solo lo que se ha tocado, no los valores viejos del formulario",
        ejecutar: () => {
          const ahora = { version: 1, perfil: { ...ANA, peso: 59 }, perfilOnboardingDone: true };
          const pantalla = { ...ahora.perfil, nombre: "Ana B.", peso: ANA.peso };
          const o = opPerfil(ahora, pantalla, ANA, { anio: 2026 });
          const r = aplicar(ahora, [entrada("e1", o, T0)]);
          const sinAntes = opPerfil(ahora, pantalla, undefined, { anio: 2026 });
          return comparar(
            { o: ver(o), r: r.resultados, perfil: `${r.doc.perfil.nombre}|${r.doc.perfil.peso}|${r.doc.objetivos.bmr}`, sinAntes: ver(sinAntes && sinAntes.args.cambios) },
            {
              o: json({ nombre: "editarPerfil", args: { cambios: { nombre: "Ana B." }, anio: 2026 } }), r: "aplicada", perfil: "Ana B.|59|1280",
              sinAntes: json({ nombre: "Ana B.", peso: 60 }),
            }
          );
        },
      },
      {
        // Ajustes tras esperar el permiso de las notificaciones: la pantalla guarda `{ ...perfilViejo, avisoDescongelar:
        // true }` con el `perfil` de antes de esperar, y lo pasa como copia. Entretanto otro aparato cambió el nombre (X) y
        // el idioma (en): no se mandan, solo el aviso. Si el aviso ya está activado en lo que se ve, nada. Quien saltó el
        // alta (sin perfil, `antes` null) y cambia el idioma: se manda el idioma (editarPerfil crea el perfil). Lo que
        // traiga la calibración no se manda nunca: tocar «Guardar» con solo eso no hace nada.
        nombre: "opPerfil: tras una espera, solo el campo de la pantalla; sin perfil, lo crea; la calibración nunca",
        ejecutar: () => {
          const viejo = { ...ANA, idioma: "es", avisoDescongelar: false };
          const ahora = { version: 1, perfil: { ...viejo, nombre: "X", idioma: "en" } };
          const yaActivado = { version: 1, perfil: { ...ahora.perfil, avisoDescongelar: true } };
          return comparar(
            {
              ajustes: ver(opPerfil(ahora, { ...viejo, avisoDescongelar: true }, viejo, { anio: 2026 })),
              yaEstaba: ver(opPerfil(yaActivado, { ...viejo, avisoDescongelar: true }, viejo, { anio: 2026 })),
              sinPerfil: ver(opPerfil({ version: 1 }, { idioma: "en" }, null, { anio: 2026 })),
              calibracion: ver(opPerfil(ahora, { ...ahora.perfil, calibracionKcal: 500 }, ahora.perfil, { anio: 2026 })),
            },
            {
              ajustes: json({ nombre: "editarPerfil", args: { cambios: { avisoDescongelar: true }, anio: 2026 } }), yaEstaba: "null",
              sinPerfil: json({ nombre: "editarPerfil", args: { cambios: { idioma: "en" }, anio: 2026 } }), calibracion: "null",
            }
          );
        },
      },
      {
        // Sugerencia S2 de la revisión de S2a: una pantalla que construyera el perfil sin los campos que completa la
        // migración (el reparto, el idioma, los avisos, el preentreno, el dibujo) no los quita: volverían con su valor por
        // defecto en la foto siguiente, así que quitarlos no serviría de nada. `antes` es el perfil migrado de ANA; la
        // pantalla manda ANA con otro nombre y sin `palBase`: cambia el nombre y se quita solo `palBase`, que la migración
        // no completa. Aplicado, el reparto se queda (las 4 comidas del clásico).
        nombre: "opPerfil: nunca quita lo que completa la migración (sugerencia S2 de S2a), y sí lo demás",
        ejecutar: () => {
          const doc = migrateData({ version: 1, perfil: ANA, perfilOnboardingDone: true }).data;
          const { palBase, ...sinPalBase } = ANA;
          const o = opPerfil(doc, { ...sinPalBase, nombre: "Nueva" }, doc.perfil, { anio: 2026 });
          const r = aplicar(doc, [entrada("e1", o, T0)]);
          return comparar(
            { args: ver(o.args), r: r.resultados, reparto: Object.keys(r.doc.perfil.repartoComidas).join(","), palBase: r.doc.perfil.palBase === undefined },
            { args: json({ cambios: { nombre: "Nueva" }, quitar: ["palBase"], anio: 2026 }), r: "aplicada", reparto: "Desayuno,Comida,Merienda,Cena", palBase: true }
          );
        },
      },
      {
        // La lista de lo que la migración completa en un perfil es exactamente lo que completa migrateData en uno vacío:
        // repartoComidas y presetComidas (el reparto), idioma, notificacionesPush, avisoDescongelar, horaEntreno,
        // entrenoComida y diasEntreno (8). Si la migración completara uno nuevo, este caso avisa.
        nombre: "CAMPOS_PERFIL_COMPLETABLES es justo lo que migrateData completa en un perfil vacío",
        ejecutar: () => comparar(
          Object.keys(migrateData({ version: 1, perfil: {} }).data.perfil).sort().join(","),
          [...CAMPOS_PERFIL_COMPLETABLES].sort().join(",")
        ),
      },
      {
        // «Repetir el cuestionario» con el alta ya abierta (otro aparato lo repitió): nada; con el alta terminada, la
        // operación.
        nombre: "opRepetirCuestionario: con el alta ya abierta, nada",
        ejecutar: () => comparar(
          { abierta: ver(opRepetirCuestionario({ perfilOnboardingDone: false })), terminada: ver(opRepetirCuestionario({ perfilOnboardingDone: true })) },
          { abierta: "null", terminada: json({ nombre: "repetirCuestionario", args: {} }) }
        ),
      },
      {
        // El ciclo tiene p0 (10-nov, 81). Hoy (19-nov) sin pesada: una nueva con el id nuevo «n1». Con la de hoy ya
        // apuntada (h1, 80), el mismo peso no manda nada; otro peso corrige h1 (su id). Atípica con motivo: va con ellos.
        nombre: "opPesada: una nueva con su id; la de hoy, por su id; el mismo peso, nada",
        ejecutar: () => {
          const sin = { pesoTracking: pesoBase() };
          const con = { pesoTracking: pesoBase({ entradas: [P0, { id: "h1", fecha: F, peso: 80, atipico: false, motivo: "" }] }) };
          return comparar(
            {
              nueva: ver(opPesada(sin, { peso: 80 }, { fecha: F, idNuevo: "n1" })),
              igual: ver(opPesada(con, { peso: 80, atipico: false, motivo: "" }, { fecha: F, idNuevo: "n2" })),
              corrige: ver(opPesada(con, { peso: 79.5, atipico: true, motivo: "Viaje" }, { fecha: F, idNuevo: "n3" })),
            },
            {
              nueva: json({ nombre: "ponerPesada", args: { id: "n1", fecha: F, peso: 80, atipico: false, motivo: "" } }), igual: "null",
              corrige: json({ nombre: "ponerPesada", args: { id: "h1", fecha: F, peso: 79.5, atipico: true, motivo: "Viaje" } }),
            }
          );
        },
      },
      {
        // Pausar lo que ya está en pausa, reanudar lo que no lo está, poner la frecuencia que ya hay (3) o cerrar el aviso
        // ya cerrado hoy: nada. Lo contrario, la operación. Sin ciclo abierto no hay nada que cerrar; con él, lo mismo que
        // argsCerrarCiclo.
        nombre: "Peso: pausar, reanudar, la configuración, el aviso y el cierre no mandan nada si ya está así",
        ejecutar: () => {
          const libre = { pesoTracking: pesoBase() };
          const enPausa = { pesoTracking: pesoBase({ pausas: [{ inicio: "2026-11-15", fin: null, motivo: "" }], recordatorioDescartadoFecha: F }) };
          const sinCiclo = { pesoTracking: pesoBase({ cicloInicio: null, entradas: [] }) };
          const cierre = opCerrarCiclo(libre, { aplicarKcal: false, actualizarPeso: true }, { fecha: F, anio: 2026 });
          return comparar(
            {
              pausar: `${ver(opPausarCiclo(enPausa, "x", { fecha: F }))}|${ver(opPausarCiclo(libre, "viaje", { fecha: F }))}`,
              reanudar: `${ver(opReanudarCiclo(libre, { fecha: F }))}|${ver(opReanudarCiclo(enPausa, { fecha: F }))}`,
              config: `${ver(opConfigPeso(libre, { vecesSemana: 3 }))}|${ver(opConfigPeso(libre, { vecesSemana: 2 }))}`,
              aviso: `${ver(opDescartarRecordatorio(enPausa, { fecha: F }))}|${ver(opDescartarRecordatorio(libre, { fecha: F }))}`,
              cierre: `${ver(opCerrarCiclo(sinCiclo, { aplicarKcal: true, actualizarPeso: true }, { fecha: F, anio: 2026 }))}|${cierre.nombre}|${json(cierre.args) === json(argsCerrarCiclo(libre, { aplicarKcal: false, actualizarPeso: true }, { fecha: F, anio: 2026 }))}`,
            },
            {
              pausar: `null|${json({ nombre: "pausarCiclo", args: { fecha: F, motivo: "viaje" } })}`,
              reanudar: `null|${json({ nombre: "reanudarCiclo", args: { fecha: F } })}`,
              config: `null|${json({ nombre: "configurarPeso", args: { cambios: { vecesSemana: 2 } } })}`,
              aviso: `null|${json({ nombre: "descartarRecordatorio", args: { fecha: F } })}`,
              cierre: "null|cerrarCiclo|true",
            }
          );
        },
      },
      {
        // El editor de X se abrió con { kcal 100, sal 1 } (`antes`); entretanto otro aparato le cambió el nombre (X2). Se
        // guarda con kcal 120 y la sal vacía: se mandan kcal y «quitar sal», no el nombre. Si X ya no está en lo que se ve
        // (lo borró el otro aparato), se manda lo mismo y la operación se descarta (aviso de D-R4-2) en vez de volver a
        // crearlo. Abierto para crear (antes null): crear con el objeto entero. Sin `antes` (la afinidad desde el menú):
        // editar el que hay con ese id, o crear. Sin cambios, nada.
        nombre: "opGuardarEnCatalogo: crear y editar según cómo se abrió el editor; editar lo borrado en el otro aparato se descarta",
        ejecutar: () => {
          const antes = { id: "f_x", name: "X", kcal: 100, sal: 1 };
          const nuevo = { ...antes, kcal: 120, sal: undefined };
          const ahora = { version: 1, foods: [{ ...antes, name: "X2" }], rules: [{ id: "r1", itemIds: ["a", "b"], level: "alta" }] };
          const borrado = { version: 1, foods: [] };
          const editar = opGuardarEnCatalogo(ahora, "foods", nuevo, antes);
          const sobreBorrado = opGuardarEnCatalogo(borrado, "foods", nuevo, antes);
          return comparar(
            {
              editar: ver(editar),
              sobreBorrado: `${ver(sobreBorrado)}|${aplicar(borrado, [entrada("e1", sobreBorrado, T0)]).resultados}`,
              crear: ver(opGuardarEnCatalogo(ahora, "foods", { id: "f_n", name: "N", kcal: 50 }, null)),
              reglaYa: ver(opGuardarEnCatalogo(ahora, "rules", { id: "r1", itemIds: ["a", "b"], level: "nula" })),
              reglaNueva: ver(opGuardarEnCatalogo(ahora, "rules", { id: "r2", itemIds: ["a", "c"], level: "baja" })),
              igual: ver(opGuardarEnCatalogo(ahora, "foods", { ...antes }, antes)),
              quitar: ver(opQuitarDelCatalogo("ingredients", "i1")),
            },
            {
              editar: json({ nombre: "editarAlimento", args: { id: "f_x", cambios: { kcal: 120 }, quitar: ["sal"] } }),
              sobreBorrado: `${json({ nombre: "editarAlimento", args: { id: "f_x", cambios: { kcal: 120 }, quitar: ["sal"] } })}|descartada`,
              crear: json({ nombre: "crearAlimento", args: { alimento: { id: "f_n", name: "N", kcal: 50 } } }),
              reglaYa: json({ nombre: "editarRegla", args: { id: "r1", cambios: { level: "nula" } } }),
              reglaNueva: json({ nombre: "crearRegla", args: { regla: { id: "r2", itemIds: ["a", "c"], level: "baja" } } }),
              igual: "null",
              quitar: json({ nombre: "quitarIngrediente", args: { id: "i1" } }),
            }
          );
        },
      },
      {
        // El bloque b1 tiene cicloFrecuencia 2: poner 2, nada; 3, la operación. Un bloque que ya no está: se manda (se
        // descartará con aviso).
        nombre: "opBloque: solo lo que no es ya así",
        ejecutar: () => {
          const d = { blocks: [{ id: "b1", name: "Pollo", cicloFrecuencia: 2 }] };
          return comparar(
            { igual: ver(opBloque(d, "b1", { cicloFrecuencia: 2 })), cambia: ver(opBloque(d, "b1", { cicloFrecuencia: 3 })), falta: ver(opBloque(d, "b9", { cicloFrecuencia: 3 })) },
            {
              igual: "null", cambia: json({ nombre: "editarBloque", args: { id: "b1", cambios: { cicloFrecuencia: 3 } } }),
              falta: json({ nombre: "editarBloque", args: { id: "b9", cambios: { cicloFrecuencia: 3 } } }),
            }
          );
        },
      },
      {
        // Hoy tiene la Comida marcada (R1). «Hecha» con R1 otra vez: nada; con otro registro (R2, «Cambié algo»): poner.
        // Quitar la Comida: quitar; quitar la Cena (no está): nada. Sin registro (alternar): la Comida se quita y la Cena se
        // marca como `{ hecha: true }`.
        nombre: "opComida: poner, quitar y alternar como antes; lo que ya está así, nada",
        ejecutar: () => {
          const R1 = { hecha: true, slotId: "s1", macros: { kcal: 600, prot: 40, fat: 20, carb: 60 } };
          const R2 = { ...R1, cambios: { "protein": { foodId: "f_pollo", gramos: 150 } } };
          const d = { comidasCompletadas: { [F]: { Comida: R1 } } };
          const c = (registro, tipo = "Comida") => ver(opComida(d, { fecha: F, tipo, registro }));
          return comparar(
            { mismo: c(R1), otro: c(R2), quitar: c(null), quitarNada: c(null, "Cena"), alternaQuita: c(undefined), alternaPone: c(undefined, "Cena") },
            {
              mismo: "null", otro: json({ nombre: "ponerComida", args: { fecha: F, tipo: "Comida", registro: R2 } }),
              quitar: json({ nombre: "quitarComida", args: { fecha: F, tipo: "Comida" } }), quitarNada: "null",
              alternaQuita: json({ nombre: "quitarComida", args: { fecha: F, tipo: "Comida" } }),
              alternaPone: json({ nombre: "ponerComida", args: { fecha: F, tipo: "Cena", registro: { hecha: true } } }),
            }
          );
        },
      },
      {
        // La lista simple es la de G1 con el arroz tachado: tocar el arroz lo destacha (marcada false), tocar la pasta la
        // tacha; las dos con G1. Reiniciar a G1 con algo tachado, o a G2: la operación; a la misma G1 ya vacía, nada. Un
        // generadoEn que no es texto cuenta como null.
        nombre: "opFila y opReiniciarLista: lo contrario de lo que se ve, con su menú; reiniciar lo que ya está vacío, nada",
        ejecutar: () => {
          const L = "listaCompraSimple";
          const d = { [L]: { marcados: { arroz: true }, generadoEn: "G1" } };
          const vacia = { [L]: { marcados: {}, generadoEn: "G1" } };
          return comparar(
            {
              destacha: ver(opFila(d, L, "arroz").args), tacha: ver(opFila(d, L, "pasta").args),
              conMarcas: ver(opReiniciarLista(d, L, "G1")), otro: ver(opReiniciarLista(vacia, L, "G2")), igual: ver(opReiniciarLista(vacia, L, "G1")),
              sinFecha: ver(opReiniciarLista(d, L, undefined)),
            },
            {
              destacha: json({ lista: L, generadoEn: "G1", fila: "arroz", marcada: false }), tacha: json({ lista: L, generadoEn: "G1", fila: "pasta", marcada: true }),
              conMarcas: json({ nombre: "reiniciarLista", args: { lista: L, generadoEn: "G1" } }),
              otro: json({ nombre: "reiniciarLista", args: { lista: L, generadoEn: "G2" } }), igual: "null",
              sinFecha: json({ nombre: "reiniciarLista", args: { lista: L, generadoEn: null } }),
            }
          );
        },
      },
    ],
  };
}

function grupoRegistro() {
  return {
    grupo: "Sincronización (R4, S2b): el registro de la app",
    casos: [
      {
        // Lleva las doce claves fijas (el período; data-v1, el diario, los favoritos; desde S3b, el catálogo, el índice y el borrador del
        // entreno; desde S4a, los dos menús y sus dos historiales; y desde S4b, la despensa), el patrón de los meses del entreno
        // y las 84 operaciones: 7 de Cuerpo (poner y quitar sueño, pasos y favorito, y la de sueño de antes), 30 de data-v1 (7 del perfil y el alta, con la del historial de decisiones, 6
        // del peso, 15 del catálogo —10 de antes y las 5 de los grupos del diseño 14— y 2 de listas; las 2 de comidas pasaron en
        // S5b al área de las comidas por meses, con el mismo nombre), 3 de las comidas por meses (poner y quitar una comida, y la
        // mudanza, directa), 17 del
        // entreno (9 del catálogo, 3 del entreno en curso y terminar, y 5 directas), 4 de los menús (generar, deshacer, las
        // raciones de un hueco y el día en que empieza) y 16 de la despensa (12 suyas —añadir, editar, mover, quitar, confirmar, quitar la
        // confirmación, comprar, destachar y 4 de la limpieza— y 4 que tocan también data-v1: marcar y desmarcar una comida,
        // borrar un alimento y quitarlo de los platos); y desde la etapa 6 de la auditoría, el período, con su clave y sus 5 (marcar y quitar un día, dar el
        // permiso, subir lo del móvil y borrar), y las 2 de la apariencia (editarla y el muñeco de serie), que van en data-v1. Cada operación de data-v1 toca solo data-v1, y las de Cuerpo, solo la suya; un mes del entreno es de
        // plantilla, y terminar un entreno toca el borrador, su mes y el índice; un mes de comidas también es de plantilla, poner una
        // comida toca data-v1 y su mes, y marcarla con la despensa, además la despensa. Es un caso de inventario: cuenta lo que hay en
        // el registro, y por eso cambia cuando una subtarea pasa claves al motor (S3b, S4a, S4b, S5b, el período), con el valor nuevo contado a mano.
        nombre: "registroDeLaApp: las claves y las operaciones de Cuerpo, de data-v1, del entreno, de los menús, de la despensa y del período",
        ejecutar: () => {
          const { claves, operaciones } = juntarAreas(AREAS_DEL_MOTOR);
          const deDatos = Object.keys(OPERACIONES_DATOS).every((n) => json(REG.clavesDe({ op: n, args: {} })) === json([D]));
          const mes = "rueda-de-platos:entreno-2026-11-v1";
          const KM = claveMesComidas("2026-11");
          return comparar(
            {
              claves: REG.clavesFijas().sort().join(","), n: Object.keys(operaciones).length, nClaves: Object.keys(claves).length,
              cuerpo: Object.keys(OPERACIONES_CUERPO).length, datos: Object.keys(OPERACIONES_DATOS).length, deDatos,
              sueno: json(REG.clavesDe({ op: "ponerSueno", args: { fecha: F } })), migra: REG.clave(D) === CLAVES_DATOS[D],
              entreno: Object.keys(OPERACIONES_ENTRENO).length, mesDePlantilla: REG.esDePatron(mes) && !!REG.clave(mes),
              terminar: json(REG.clavesDe({ op: "terminarSesion", args: { mes: "2026-11" } })),
              comidas: Object.keys(OPERACIONES_COMIDAS_MESES).length, mesComidas: REG.esDePatron(KM) && !!REG.clave(KM),
              poner: json(REG.clavesDe({ op: "ponerComida", args: { fecha: F, tipo: "Comida" } })),
              conDespensa: json(REG.clavesDe({ op: "ponerComidaConDespensa", args: { fecha: F, tipo: "Comida" } })),
            },
            {
              claves: [
                CLAVE_DIARIO, D, CLAVE_FAVORITOS, "rueda-de-platos:entreno-catalogo-v1", "rueda-de-platos:entreno-indice-v1", "rueda-de-platos:entreno-borrador-v1",
                "rueda-de-platos:menu-v1", "rueda-de-platos:history-v1", "rueda-de-platos:menu-simple-v1", "rueda-de-platos:history-simple-v1",
                "rueda-de-platos:despensa-v1", "rueda-de-platos:periodo-v1",
              ].sort().join(","),
              n: 84, nClaves: 12, cuerpo: 7, datos: 30, deDatos: true, sueno: json([CLAVE_DIARIO]), migra: true,
              entreno: 17, mesDePlantilla: true, terminar: json(["rueda-de-platos:entreno-borrador-v1", mes, "rueda-de-platos:entreno-indice-v1"]),
              comidas: 3, mesComidas: true, poner: json([D, KM]), conDespensa: json([D, KM, "rueda-de-platos:despensa-v1"]),
            }
          );
        },
      },
      {
        // Dos áreas con la misma operación o la misma clave: lanza (una taparía a la otra en silencio).
        nombre: "juntarAreas: una operación o una clave en dos áreas lanza",
        ejecutar: () => {
          const lanza = (areas) => {
            try {
              juntarAreas(areas);
              return "no";
            } catch (e) {
              return "lanza";
            }
          };
          const op = { claves: () => [D], aplicar: () => ({ resultado: "hecha" }) };
          return comparar(
            {
              op: lanza([{ area: "a", claves: {}, operaciones: { x: op } }, { area: "b", claves: {}, operaciones: { x: op } }]),
              clave: lanza([{ area: "a", claves: CLAVES_CUERPO, operaciones: {} }, { area: "b", claves: CLAVES_CUERPO, operaciones: {} }]),
              bien: lanza(AREAS_DEL_MOTOR),
            },
            { op: "lanza", clave: "lanza", bien: "no" }
          );
        },
      },
      {
        // R2-S3 del diseño: el tamaño de `_sellos` con un año de uso. 365 días con las 4 comidas del clásico marcadas y 156
        // pesadas (3 a la semana), con ids de operación de 12 caracteres (como los de entornoDelNavegador) y de pesada de 8
        // (como uid()). Cada sello en JSON es `"<ruta>":[<13 cifras>,"<12>"]` = largo de la ruta + 33. Rutas:
        // comidas.<fecha>.Desayuno 27 → 60, .Comida 25 → 58, .Merienda 27 → 60, .Cena 23 → 56: 234 por día, 85 410 al año;
        // pesadas.<id> 16 → 49, 156 × 49 = 7644. 1616 sellos: 93 054 + 1615 comas + 2 llaves = 94 671 caracteres. Las
        // comidas marcadas (un registro de 91 caracteres; con sus claves, unos 421 por día: ~153 700 al año), las pesadas
        // (~77 cada una: ~12 000), la semilla y el perfil suman unos 275 000: menos de un tercio del tope de las reglas
        // (1 048 000 / 3 = 349 333).
        // Desde R4 · S5b (diseño 17, §9): ese año se hace con data-v1 en la versión 1 (como hasta ahora: todo en data-v1) y
        // después se muda (`pasarComidasAMeses`, directa). Queda:
        // - data-v1 sin `comidasCompletadas` y solo con los 156 sellos de las pesadas: 156 × 49 + 155 comas + 2 llaves = 7801
        //   caracteres; su largo es exactamente el de antes menos `"comidasCompletadas":` y su valor con su coma (21 + 1), menos lo
        //   que adelgaza `_sellos` (94 671 − 7801) y más los dos campos nuevos (`,"comidasDesde":"2026-01"` y
        //   `,"comidasHasta":"2026-12"`, 25 cada uno); por debajo de 40 000 (de ~275 000);
        // - 12 meses. Enero, 31 días: sus sellos, 31 × 234 + 123 comas + 2 = 7379 caracteres y 124 sellos; sus comidas, cada día
        //   `"2026-01-dd":` (13) + un objeto con las 4 (2 llaves + 102 + 100 + 102 + 98 + 3 comas = 407) = 420, × 31 + 30 comas + 2
        //   = 13 052; el documento, `{"version":1,` (13) + `"mes":"2026-01",` (16) + `"comidasCompletadas":` (21) + 13 052 +
        //   `,"_sellos":` (11) + 7379 + `}` (1) = 20 493. Febrero (28 días): sellos 28 × 234 + 111 + 2 = 6665.
        nombre: "Un año de uso con el motor: _sellos mide lo calculado, data-v1 cabe de sobra y, tras la mudanza, adelgaza a ~35 000 (R2-S3, S5b)",
        ejecutar: () => {
          let doc = migrateData({ version: 1, perfil: ANA, perfilOnboardingDone: true }).data;
          let n = 0;
          const idOp = () => String(++n).padStart(12, "o");
          const R = { hecha: true, slotId: "abcdefgh", macros: { kcal: 650, prot: 40.5, fat: 20.5, carb: 70.5 } };
          const inicio = Date.UTC(2026, 0, 1, 12);
          const KMES = Array.from({ length: 12 }, (_, i) => claveMesComidas(`2026-${String(i + 1).padStart(2, "0")}`));
          let estados = { [D]: congelar(doc), ...Object.fromEntries(KMES.map((k) => [k, null])) };
          const hacer = (nombre, args, creada) => {
            const r = aplicarOperacion(REG, { id: idOp(), op: nombre, args, creada, claves: [D], estado: "pendiente" }, estados, creada);
            if (r.apartar || r.resultado !== "aplicada") throw new Error(`${nombre}: ${r.apartar || r.resultado}`);
            estados = r.estados;
          };
          for (let d = 0; d < 365; d++) {
            const t = inicio + d * DIA;
            const fecha = new Date(t).toISOString().slice(0, 10);
            ["Desayuno", "Comida", "Merienda", "Cena"].forEach((tipo, i) => hacer("ponerComida", { fecha, tipo, registro: R }, t + i * HORA));
            if (d % 7 === 0 || d % 7 === 2 || d % 7 === 4) {
              if (d < 364) hacer("ponerPesada", { id: "p" + String(d).padStart(7, "0"), fecha, peso: 80, atipico: false, motivo: "" }, t + 30 * MIN);
            }
          }
          doc = estados[D];
          const sellos = JSON.stringify(doc._sellos).length;
          const total = JSON.stringify(doc).length;
          // La mudanza, al día siguiente del último.
          const fin = inicio + 365 * DIA;
          const meses = mesesDelLegado(doc);
          const r = aplicarOperacion(REG, { id: "mudanza0001", op: "pasarComidasAMeses", args: { meses }, creada: fin, claves: [], estado: "pendiente" }, estados, fin, { directa: true });
          const D2 = r.estados[D];
          const ene = r.estados[claveMesComidas("2026-01")];
          const feb = r.estados[claveMesComidas("2026-02")];
          const total2 = JSON.stringify(D2).length;
          const esperado2 = total - (JSON.stringify(doc.comidasCompletadas).length + 22) - (sellos - 7801) + 50;
          return comparar(
            {
              nSellos: Object.keys(doc._sellos).length, sellos, cabe: total < 349333, registro: JSON.stringify(R).length,
              mudanza: r.resultado, meses: meses.length, nSellos2: Object.keys(D2._sellos).length, sellos2: JSON.stringify(D2._sellos).length,
              sinComidas: D2.comidasCompletadas === undefined, cuadra: total2 === esperado2, delgado: total2 < 40000,
              enero: JSON.stringify(ene).length, sellosEnero: Object.keys(ene._sellos).length, sellosFebrero: JSON.stringify(feb._sellos).length,
            },
            {
              nSellos: 1616, sellos: 94671, cabe: true, registro: 91,
              mudanza: "aplicada", meses: 12, nSellos2: 156, sellos2: 7801, sinComidas: true, cuadra: true, delgado: true,
              enero: 20493, sellosEnero: 124, sellosFebrero: 6665,
            }
          );
        },
      },
    ],
  };
}

function grupoAppDosAparatos() {
  // Dos aparatos con la misma cuenta y el registro de la app (el de auth-bootstrap.jsx), con lo que decidirían las
  // pantallas (las op… de logica/datos-operaciones.js) sobre lo que ve cada uno. `doc`: lo que ya hay en la nube.
  async function dos(doc) {
    const m = crearMundo();
    const nube = crearNube(m);
    if (doc) nube.escribirACiegas(D, JSON.stringify(doc));
    const A = crearAparato(m, nube, { nombre: "a" });
    const B = crearAparato(m, nube, { nombre: "b" });
    const claves = [D, CLAVE_DIARIO, CLAVE_FAVORITOS];
    const a = await abrir(m, A, { registro: REG }, claves);
    const b = await abrir(m, B, { registro: REG }, claves);
    return { m, nube, A, B, a, b };
  }
  const valor = (p) => p.motor.valor(D);
  const hacer = (p, o) => (o ? p.motor.hacer(o.nombre, o.args).resultado : "nada");
  const avisos = (p) => p.avisos.map((x) => `${x.tipo}:${x.op}`).join(",");
  const conPerfil = (extra = {}) => ({ version: 1, perfil: ANA, perfilOnboardingDone: true, ...extra });
  return {
    grupo: "Sincronización (R4, S2b): la app con dos aparatos",
    casos: [
      {
        // A abre Perfil (su copia: peso 60). B, desde Objetivo y actividad o el cierre de un ciclo, pone 59 (sin copia: lo que
        // ve). A, sin tocar el peso, cambia el nombre y guarda `{ ...perfil de ahora, nombre, peso: 60 del formulario }`
        // con su copia. Quedan los dos cambios en la nube y en las dos pantallas: Ana A, 59 kg, bmr 1280. Sin avisos y
        // con las colas vacías.
        nombre: "El perfil desde las dos: el formulario abierto en A solo manda el nombre y el peso que puso B se queda",
        ejecutar: async () => {
          const { m, nube, a, b } = await dos(conPerfil());
          const copiaA = valor(a).perfil;
          hacer(b, opPerfil(valor(b), { ...valor(b).perfil, peso: 59 }, undefined, { anio: 2026 }));
          await m.avanzar(10000);
          const vioA = valor(a).perfil.peso;
          hacer(a, opPerfil(valor(a), { ...valor(a).perfil, nombre: "Ana A", peso: copiaA.peso }, copiaA, { anio: 2026 }));
          await m.avanzar(10000);
          const ver2 = (x) => `${x.perfil.nombre}|${x.perfil.peso}|${x.objetivos.bmr}`;
          return comparar(
            { vioA, nube: ver2(nube.doc(D)), a: ver2(valor(a)), b: ver2(valor(b)), colas: estadosCola(a) + estadosCola(b), avisos: avisos(a) + avisos(b) },
            { vioA: 59, nube: "Ana A|59|1280", a: "Ana A|59|1280", b: "Ana A|59|1280", colas: "", avisos: "" }
          );
        },
      },
      {
        // Lo que se hace en A aparece en B sin recargar (su suscripción avisa): una pesada de hoy (pa1, 80,2), la Comida
        // marcada y el arroz tachado en la lista de G1. Y al revés: B tacha la pasta y A la ve. Cuatro operaciones de A en
        // una sola tanda: una escritura de data-v1; la de B, otra.
        nombre: "Una pesada, una comida y la lista: lo de un aparato se ve en el otro sin recargar",
        ejecutar: async () => {
          const L = "listaCompraSimple";
          const { m, nube, a, b } = await dos(conPerfil({ pesoTracking: pesoBase(), [L]: { marcados: {}, generadoEn: "G1" } }));
          let avisosB = 0;
          b.motor.suscribir(D, () => avisosB++);
          const R = { hecha: true, slotId: "s1", macros: { kcal: 600, prot: 40, fat: 20, carb: 60 } };
          hacer(a, opPesada(valor(a), { peso: 80.2 }, { fecha: F, idNuevo: "pa1" }));
          hacer(a, opComida(valor(a), { fecha: F, tipo: "Comida", registro: R }));
          hacer(a, opFila(valor(a), L, "arroz"));
          await m.avanzar(10000);
          const enB = `${valor(b).pesoTracking.entradas.map((e) => `${e.id}:${e.peso}`).join(",")}|${valor(b).comidasCompletadas[F].Comida.slotId}|${Object.keys(valor(b)[L].marcados).join(",")}`;
          hacer(b, opFila(valor(b), L, "pasta"));
          await m.avanzar(10000);
          return comparar(
            { enB, avisoB: avisosB > 0, enA: Object.keys(valor(a)[L].marcados).sort().join(","), escrituras: escriturasDe(nube, D), colas: estadosCola(a) + estadosCola(b) },
            { enB: "p0:81,pa1:80.2|s1|arroz", avisoB: true, enA: "arroz,pasta", escrituras: 2, colas: "" }
          );
        },
      },
      {
        // El mismo registro lleva Cuerpo y data-v1, en grupos de envío distintos: si el servidor rechaza data-v1 (las
        // reglas), la comida marcada en A se aparta (Sin guardar, sinGuardar la saca) pero el sueño sale igual y B lo ve.
        nombre: "Cuerpo y data-v1 en el mismo motor: un rechazo de data-v1 no frena el sueño",
        ejecutar: async () => {
          const { m, nube, a, b } = await dos(conPerfil());
          nube.rechazar = (clave) => (clave === D ? "permission-denied" : null);
          a.motor.hacer("ponerSueno", { fecha: F, horas: 7, calidad: 8 });
          hacer(a, opComida(valor(a), { fecha: F, tipo: "Cena", registro: { hecha: true } }));
          await m.avanzar(30000);
          const sueno = b.motor.valor(CLAVE_DIARIO);
          return comparar(
            { suenoB: sueno && sueno.dias[F] ? sueno.dias[F].sueno.horas : null, cenaNube: !!(nube.doc(D).comidasCompletadas || {})[F], sinGuardar: a.motor.sinGuardar().map((x) => `${x.op}:${x.motivo}`).join(",") },
            { suenoB: 7, cenaNube: false, sinGuardar: "ponerComida:rechazada" }
          );
        },
      },
      {
        // A abre el editor del alimento X (su copia). B lo borra. A guarda kcal 120 con su copia: X ya no está en lo que ve
        // A, la operación se descarta al hacerla y sale el aviso de D-R4-2 (una vez, en A). X no vuelve en ninguna parte y A
        // no escribe nada.
        nombre: "Editar un alimento que el otro aparato acaba de borrar: aviso de D-R4-2 y no vuelve a crearse",
        ejecutar: async () => {
          const { m, nube, a, b } = await dos(conPerfil({ foods: [{ id: "f_x", name: "X", kcal: 100, categoria: "proteinas" }] }));
          const copia = valor(a).foods.find((f) => f.id === "f_x");
          hacer(b, opQuitarDelCatalogo("foods", "f_x"));
          await m.avanzar(10000);
          const antesA = escriturasDe(nube, D);
          const r = hacer(a, opGuardarEnCatalogo(valor(a), "foods", { ...copia, kcal: 120 }, copia));
          await m.avanzar(10000);
          const hay = (x) => x.foods.some((f) => f.id === "f_x");
          return comparar(
            { r, avisosA: avisos(a), avisosB: avisos(b), hay: `${hay(nube.doc(D))}|${hay(valor(a))}|${hay(valor(b))}`, escriturasA: escriturasDe(nube, D) - antesA },
            { r: "descartada", avisosA: "descartada:editarAlimento", avisosB: "", hay: "false|false|false", escriturasA: 0 }
          );
        },
      },
      {
        // Una cuenta sin data-v1 en el servidor: abrir no escribe nada (antes, useDatos guardaba los datos de partida a los
        // 0,5 s); A salta el alta y la operación crea el documento, ya migrado (la semilla), que B ve. Desde R4 · S5b, en la
        // versión 2 (una cuenta nueva guarda ya las comidas por meses).
        nombre: "Una cuenta sin data-v1: abrir no escribe nada y la primera operación lo crea",
        ejecutar: async () => {
          const { m, nube, a, b } = await dos(null);
          await m.avanzar(10000);
          const alAbrir = `${escriturasDe(nube, D)}|${valor(a)}|${valor(b)}`;
          a.motor.hacer("saltarPerfil", {});
          await m.avanzar(10000);
          const d = nube.doc(D);
          return comparar(
            { alAbrir, nube: `${d.version}|${d.perfilOnboardingDone}|${d.foods.length}`, b: !!valor(b).perfilOnboardingDone },
            { alAbrir: "0|null|null", nube: `2|true|${FOODS_SEED.length}`, b: true }
          );
        },
      },
    ],
  };
}
