// Casos de prueba para las funciones de cálculo de app.jsx. No forma parte de la app en sí
// (no se enlaza desde index.html ni se registra en el service worker) — es una herramienta de
// mantenimiento para comprobar, tras cualquier cambio en app.jsx, que los cálculos siguen dando
// los mismos resultados conocidos. Los valores "esperado" de aquí abajo se verificaron a mano
// antes de guardarlos como referencia (agosto de 2026).
import { DAYS, primerEmoji } from "comun";
import { cumplimientoMacrosMes } from "resumen-mensual";
import { migrarPeriodo, iniciosDeRegla, prediccionPeriodo } from "periodo";
import { objetivosPorComida, recomendacionPreentreno } from "objetivos";
import { migrateData } from "migraciones";
import { FOODS_SEED } from "datos-iniciales";
import { mealComponents, ingredientePorNombre } from "comida-calculo";
import { allocateCounts } from "seleccion";
import { formatFechaCorta, esDiaSugeridoPeso as esDiaDePesaje } from "peso";
import { CUESTIONARIO_PASOS_BASE, pasosCuestionario, construirIngredientesDesdeCuestionario, huecosProteinaSemana, arquetiposSinAlimentos } from "cuestionario";
import {
  despensaVacia, migrarDespensa, anadirItem, editarItem, quitarAlimento, menuEstaConfirmado, confirmarMenu,
  quitarConfirmacion, descontarComida, devolverComida, marcarComprado, desmarcarComprado,
  sellarCambios, racionMedia, alertasStock, anadirLimpieza, alternarLimpieza, quitarLimpieza, quitarLimpiezaComprada,
  resumenDespensaParaIA, zonasDe, nombreDeZona,
} from "despensa";
import { opComprar } from "despensa-operaciones";
import { necesidadesComida, calcularListaNeta } from "lista-compra-neta";
import { esBebida, huecoDe, formaDe, repartirEnHuecos, dibujoPropio, frutasDelFrutero } from "nevera";
import { t, tieneTraduccion, clavesDeIdioma, IDIOMAS_DISPONIBLES } from "i18n";
import {
  EJERCICIOS_SEMILLA, TIPOS_EJERCICIO, GRUPOS_MUSCULARES, EQUIPOS, camposDeTipo, listaEjercicios, buscarEjercicios,
  posibleDuplicado,
} from "entreno-ejercicios";
import { NOMBRES_EJERCICIOS, nombreEjercicio, nombresParaEmparejar } from "entreno-nombres";
import { leerCSV, detectarFormato, fechaHevy, fechaLyfta, segundosDeTexto, prepararImportacion, construirImportacion } from "entreno-importar";
import {
  e1rm, e1rmFiable, volumenSerie, volumenSesion, duracionEfectiva, seriesPorMusculo, validarSerie,
  mejoresDeEjercicioEnSesion, recordsBatidos, anteriorDe, semanaDe, recordsEnVivo, seriesConRecord, semanasRecientes,
  pesoAPantalla, pesoDePantalla, distanciaAPantalla, distanciaDePantalla, resumenEntrenoMes, discosPorLado,
  anteriorEquivalente, repsLadoDebil, anioEntrenoValido,
} from "entreno-calculo";
import {
  nuevaSesion, anadirSerie, marcarHecha, desmarcar, ajustarDescanso, saltarDescanso, sustituirHoy, pausar,
  terminarSesion, cambiosEstructurales, aplicarARutina, rutinaDesdeSesion, anadirEjercicios, descansoEjercicio,
  gruposSuperserie, grupoDe, unirSuperserie, separarSuperserie, superserieCon, ordenDeSeries, siguienteSerie,
} from "entreno-sesion";
import {
  claveMes, mesDe, migrarCatalogo, anadirSesionAMes, fusionarMeses, reconstruirIndice, actualizarIndiceConSesion,
  elegirBorrador, borradorParaSubir, anotarCierre, decidirBorradorAlCargar, encolar, quitarDeCola, migrarIndice, mesesAReconstruir, indiceVacio,
  migrarLocalesEntreno, clavesLocalesEntreno, migrarMes, migrarBorrador, VERSION_BORRADOR,
} from "entreno-almacen";
import {
  VERSIONES as VERSIONES_DATOS, versionConocida, versionGuardada, esVersionMayor, revisarLectura, protegerVersiones,
  leerMenuGuardado, leerHistorialGuardado,
} from "versiones";
import { CLAVE_VIGILADA, TOPE_DOCUMENTO, AVISO_DESDE, LLENO_DESDE, revisarTamano, vigilarTamano } from "tamano-datos";
import { CLAVE_DATOS } from "datos-operaciones";
import { initialData } from "datos-iniciales";
import { DESPENSA_VERSION } from "despensa";
import { VERSION_DIARIO, VERSION_FAVORITOS } from "cuerpo-diario";
import { VERSION_PERIODO, VERSION_PERIODO_CUENTA, migrarPeriodoCuenta } from "periodo";
import {
  lineasComida, redondearRazonable, propuestaGramos, opcionesCambio, comidaReal, registroComida, necesidadesComidaReal,
  estaHecha, registroDeSlot, totalesDiaReal,
} from "comida-real";
import {
  declaradoPorSemana, informeCruzadoMes, sesionesPorSemana, evaluarAvisoActividad, ultimaVezPorGrupo, gruposSinEntrenar,
  INFORMES, informesVisibles, pesoFinDeSemana, desviacionPeso,
} from "informes";
import {
  migrarDiario, apuntarSueno, quitarSueno, apuntarPasos, ultimoSueno, ultimosDias, calidadDeCara, caraDeCalidad,
  migrarFavoritos, ponerEnFavoritos, quitarDeFavoritos, tieneFavorito, idDeConstructor,
} from "cuerpo-diario";
import {
  construirSerie, valores, variable, pista, pearson, porCategoria, tablaXYZ, PREGUNTAS, FORMAS, TEMAS, resolverMontaje, completarHuecos,
} from "cuerpo-series";
import { SLUG_A_GRUPO, GRUPOS_MAPA, nivelSeries, colorSeries, generoMapa, seriesDeRutina, valoresDeEjercicio } from "mapa-corporal";
// Los trazados del mapa corporal son un archivo de datos de ui/ sin JSX: se importa directamente.
import { TRAZADOS_MIT } from "../ui/comun/mapa-trazados.js";
// Lo mismo con el cálculo de medidas de las fotos que se mandan a la IA (sin JSX ni imports).
import { medidasReducidas, LADO_MAXIMO_FOTO } from "../ui/comun/reducir-foto.js";
import {
  ZONAS, ESTACIONES, ESTACION_DE, SITIOS, ENTRADA_DENTRO, zonaDeMusculo, estacionDeEjercicio, ejerciciosDeZona, libre, aEstrella,
  puntoDe, paradasDeRutina, pasoEntreEjercicios, ultimaVezPorZona, estadoZonas, situacionMonitor, fraseMonitor, rutinaDeHoy,
  diasEntrenadosSemana,
} from "gimnasio";
import {
  MAX_DISPOSITIVOS, quiereAvisos, firmaBuzon, buzonAlDia, tokensConSitio, claveFirmaBuzon, claveTokenDeAntesBorrado,
  CLAVE_ESTRENAR_TOKEN, estadoDelPermiso, avisoEsteAparato, planSincronizacion, decidirBuzon, firmaAlQuitarAvisos,
  decidirAlSalir, datosPesajeBuzon, camposBuzon, avisoDeLaDireccion, destinoDeAviso,
} from "buzon-avisos";
import {
  EDAD_MINIMA, EDAD_MAXIMA, VERSIONES, TIPOS, idsConsentimientos, consentimientosPendientes, evaluarAnioNacimiento,
  edadSuficiente, documentosAFirmar, anioDeclarado, rangoAnioNacimiento, resumenFirmas, fechaDeFirma,
  VERSIONES_ANTERIORES, idsFirmasGuardadas, POLITICA_ACTUALIZADA, avisarDeLaPolitica,
} from "consentimientos";
import { crc32, crearZip, leerZip, fechaDos } from "zip";
import { entornoFirebase, HOSTS_LOCALES, PROYECTO_EMULADOR, EMULADORES } from "entorno-firebase";
import {
  FORMATO_EXPORTACION, VERSION_EXPORTACION, construirExportacion, archivosExportacion, sesionesParaExportar, marcasATexto,
  isoDeTexto, valorNumero, campoCSV, textoCSV, CABECERAS, horaLocal as horaLocalExportacion, nombreArchivoExportacion,
  textoLeeme, filasPesadas, filasCiclosPeso, filasComidasHechas, filasEntrenos, filasSeries, filasSuenoPasos, filasPeriodo,
  filasAlimentos,
} from "exportacion";
import { columnaExcel, textoXml, celdaXml, partesXlsx, crearXlsx } from "xlsx";
// El motor de sincronización entre aparatos (R4) tiene sus casos aparte, con la nube falsa de Firestore.
import { gruposSincronizacion } from "./sincro-pruebas.js";
import { gruposSincronizacionDatos } from "./sincro-datos-pruebas.js";
import { gruposSincronizacionApp } from "./sincro-pantallas-pruebas.js";
import { gruposGruposCatalogo } from "./grupos-pruebas.js";
import { gruposEntrenoSincro } from "./entreno-sincro-pruebas.js";
import { gruposMenusDespensaSincro } from "./menus-despensa-sincro-pruebas.js";
import { gruposComidasMeses } from "./comidas-meses-pruebas.js";
import { gruposRegistroErrores } from "./registro-errores-pruebas.js";
import { gruposLibrerias } from "./librerias-pruebas.js";
import { gruposPropiedadesMigraciones } from "./migraciones-propiedades-pruebas.js";
import { gruposDecisiones } from "./decisiones-pruebas.js";
import { gruposNoLaHice } from "./no-la-hice-pruebas.js";
import { gruposFechaDelMenu } from "./fecha-menu-pruebas.js";
import { gruposSuenoPasos } from "./sueno-pasos-pruebas.js";
import { gruposPeriodoNube } from "./periodo-nube-pruebas.js";
import { gruposEntrenoPlan } from "./entreno-plan-pruebas.js";
import { gruposSeriesCalentamiento } from "./series-calentamiento-pruebas.js";
import { gruposIdiomas } from "./idiomas-pruebas.js";
import { gruposBorrarAlimento } from "./borrar-alimento-pruebas.js";
import { congelar } from "sincro-sellos";
import { VERSION_COLA } from "sincro-cola";

// Compara solo las claves presentes en `esperado` (no exige igualdad total del objeto), y admite
// una tolerancia para comparar decimales que vienen de cálculos en coma flotante.
function comparar(actual, esperado, tolerancia = 0.01) {
  const diffs = [];
  for (const key of Object.keys(esperado)) {
    const a = actual ? actual[key] : undefined;
    const e = esperado[key];
    const iguales =
      typeof e === "number" && typeof a === "number"
        ? Math.abs(a - e) <= tolerancia
        : a === e;
    if (!iguales) diffs.push(`${key}: esperado ${JSON.stringify(e)}, obtenido ${JSON.stringify(a)}`);
  }
  return { ok: diffs.length === 0, diffs };
}

// Perfil base reutilizado por varios casos. La edad se calcula relativa al año actual (no un año
// fijo) para que el caso de prueba no "envejezca" con el calendario real.
function perfilBase(overrides = {}) {
  const anioNacimiento = new Date().getFullYear() - 31; // fuerza edad = 31 siempre
  return {
    anioNacimiento, altura: 180, peso: 90, sexo: "hombre", palBase: "escritorio",
    objetivo: "definicion", entrenamientos: [{ tipo: "pesas", horas: 1, frecuenciaSemanal: 5 }],
    calibracionKcal: 0,
    ...overrides,
  };
}

// `carga` (opcional) lo pasa validacion/index.html tras cargar la interfaz con cargador-ui.js: qué
// archivos de ui/ se cargaron de verdad y qué lista ui/archivos.json.
export function crearGrupos(mod, carga) {
  const {
    calcularObjetivosPerfil, calcularTendenciaPeso, evaluarTendencia, esCambioRadical,
    esDiaSugeridoPeso, calcularListaCompra, resumenNutrientesSemana, calcularResumenMensual,
  } = mod;

  return [
    ...(carga ? [{
      // Desde octubre de 2026 la interfaz está repartida en ui/ y la carga cargador-ui.js. La lista
      // ui/archivos.json la usa también sw.js para el modo sin conexión: un archivo que se carga
      // pero no está en la lista funcionaría con conexión y fallaría sin ella; uno que está en la
      // lista pero ya no se usa haría fallar la instalación del service worker si se borra.
      grupo: "Carga de la interfaz (ui/archivos.json)",
      casos: [
        {
          nombre: "Todo archivo de ui/ que carga la app está en ui/archivos.json",
          ejecutar: () => {
            const faltan = carga.archivosCargados.filter((f) => !carga.archivosLista.includes(f));
            return comparar({ faltanEnLaLista: faltan.join(", ") }, { faltanEnLaLista: "" });
          },
        },
        {
          nombre: "Todo archivo de ui/archivos.json se usa de verdad",
          ejecutar: () => {
            const sobran = carga.archivosLista.filter((f) => !carga.archivosCargados.includes(f));
            return comparar({ sobranEnLaLista: sobran.join(", ") }, { sobranEnLaLista: "" });
          },
        },
      ],
    }] : []),
    {
      grupo: "calcularObjetivosPerfil",
      casos: [
        {
          nombre: "Definición · 90kg · pesas 5x/semana · sin calibración",
          ejecutar: () => {
            // Recalibrado 19/09/2026: en definición el suelo de carbohidrato deja de escalar por
            // carga de entrenamiento y pasa a un valor plano de 2,6 g/kg (antes 4,0 g/kg, tramo de
            // 3-5 sesiones) — aquí sí se alcanza cediendo parte de la grasa disponible (90g → 65,8g,
            // sin llegar a su suelo de 54g), a diferencia del tramo más ambicioso de antes.
            const r = calcularObjetivosPerfil(perfilBase());
            return comparar(r, { kcal: 2320, prot: 198, fat: 66, carb: 234, ajustePct: -15, bmr: 1875, carbMinNotMet: false });
          },
        },
        {
          nombre: "Igual, con calibración +200 kcal (suaviza el déficit)",
          ejecutar: () => {
            const r = calcularObjetivosPerfil(perfilBase({ calibracionKcal: 200 }));
            return comparar(r, { kcal: 2520, ajustePct: -7.7 });
          },
        },
        {
          nombre: "Igual, con calibración −100 kcal (debe quedar clampada al techo −17%)",
          ejecutar: () => {
            const r = calcularObjetivosPerfil(perfilBase({ calibracionKcal: -100 }));
            return comparar(r, { kcal: 2265, ajustePct: -17 });
          },
        },
        {
          nombre: "Igual, con calibración +2000 kcal extrema (debe quedar clampada al techo +15%)",
          ejecutar: () => {
            const r = calcularObjetivosPerfil(perfilBase({ calibracionKcal: 2000 }));
            return comparar(r, { kcal: 3139, ajustePct: 15 });
          },
        },
        {
          nombre: "Mantenimiento · 70kg · sin entrenamiento (referencia sin ajustes)",
          ejecutar: () => {
            const r = calcularObjetivosPerfil({
              anioNacimiento: new Date().getFullYear() - 31, altura: 170, peso: 70, sexo: "mujer",
              palBase: "escritorio", objetivo: "mantenimiento", entrenamientos: [],
            });
            return comparar(r, { ajustePct: 0, carbMin: null });
          },
        },
        {
          nombre: "Mantenimiento · 70kg · día a día exigente · sin entrenamiento (el suelo de grasa se respeta sin pasar por el ajuste de carbohidrato)",
          ejecutar: () => {
            // Regresión del bug de grasa corregido el 18/09/2026: sin entrenamiento, carbMin es
            // null y el bloque que antes era la ÚNICA vía para hacer cumplir el suelo de grasa
            // nunca se ejecuta. Con un TDEE alto (día a día "exigente", PAL 1,65) el 20% de las kcal
            // (65,7g) supera al 0,85 g/kg de la tabla (59,5g) — antes de la corrección, fat se
            // quedaba en 59,5g, por debajo de su propio suelo, en silencio.
            const r = calcularObjetivosPerfil({
              anioNacimiento: new Date().getFullYear() - 20, altura: 190, peso: 70, sexo: "hombre",
              palBase: "exigente", objetivo: "mantenimiento", entrenamientos: [],
            });
            return comparar(r, { kcal: 2958, prot: 70, fat: 66, carb: 522, carbMin: null, ajustePct: 0, bmr: 1793 });
          },
        },
        {
          nombre: "Mantenimiento · 95kg · pesas 6x/semana (suelo de carbohidrato por carga de entrenamiento, tramo alto)",
          ejecutar: () => {
            // Recalibrado 19/09/2026: fuera de definición, el suelo de carbohidrato ya no escala por
            // número de sesiones sino por kcal de entrenamiento/kg de peso al día (aquí 6*95*1*6/7÷95
            // ≈ 5,14 kcal/kg/día, tramo "alto" de CARGA_ENTRENAMIENTO_NIVELES → 4,5 g/kg = 427,5g).
            // Ni cediendo toda la grasa disponible hasta su suelo (118,75g → 63,98g) se llega del
            // todo — comprueba que el mecanismo de ajuste funciona igual con el nuevo suelo.
            const r = calcularObjetivosPerfil({
              anioNacimiento: new Date().getFullYear() - 31, altura: 178, peso: 95, sexo: "hombre",
              palBase: "escritorio", objetivo: "mantenimiento", entrenamientos: [{ tipo: "pesas", horas: 1, frecuenciaSemanal: 6 }],
            });
            return comparar(r, { kcal: 2879, prot: 152, fat: 83, carb: 380, carbMinNotMet: false, ajustePct: 0 });
          },
        },
      ],
    },
    {
      grupo: "Seguimiento de peso — tendencia y evaluación",
      casos: [
        {
          // A-H5 (diagnóstico de octubre de 2026): en catalán, gallego y euskera salían meses españoles.
          nombre: "formatFechaCorta en los cinco idiomas (en euskera, el mes delante)",
          ejecutar: () => comparar(
            Object.fromEntries(["es", "en", "ca", "gl", "eu"].map((i) => [i, formatFechaCorta("2026-10-28", i)])),
            { es: "28 oct", en: "28 Oct", ca: "28 oct.", gl: "28 out.", eu: "urr. 28" }
          ),
        },
        {
          nombre: "Definición, ritmo dentro de lo esperado → óptimo",
          ejecutar: () => {
            const entradas = [
              { fecha: "2026-08-01", peso: 80.0, atipico: false },
              { fecha: "2026-08-04", peso: 79.7, atipico: false },
              { fecha: "2026-08-08", peso: 79.5, atipico: false },
              { fecha: "2026-08-11", peso: 79.1, atipico: false },
              { fecha: "2026-08-15", peso: 78.8, atipico: false },
              { fecha: "2026-08-18", peso: 78.5, atipico: false },
              { fecha: "2026-08-21", peso: 78.2, atipico: false },
            ];
            const t = calcularTendenciaPeso(entradas);
            const ev = evaluarTendencia(t.pctSemana, "definicion");
            return comparar({ pctSemana: t.pctSemana, nivel: ev.nivel }, { pctSemana: -0.79, nivel: "optimo" }, 0.05);
          },
        },
        {
          nombre: "Definición, ritmo demasiado rápido → acción (+200 kcal)",
          ejecutar: () => {
            const entradas = [
              { fecha: "2026-08-01", peso: 80.0, atipico: false },
              { fecha: "2026-08-08", peso: 78.5, atipico: false },
              { fecha: "2026-08-15", peso: 77.0, atipico: false },
              { fecha: "2026-08-21", peso: 75.8, atipico: false },
            ];
            const t = calcularTendenciaPeso(entradas);
            const ev = evaluarTendencia(t.pctSemana, "definicion");
            return comparar({ nivel: ev.nivel, sugerenciaKcal: ev.sugerenciaKcal }, { nivel: "accion", sugerenciaKcal: 200 });
          },
        },
        {
          nombre: "Pesada atípica excluida del cálculo de tendencia",
          ejecutar: () => {
            const entradas = [
              { fecha: "2026-08-01", peso: 80.0, atipico: false },
              { fecha: "2026-08-04", peso: 79.8, atipico: false },
              { fecha: "2026-08-06", peso: 82.5, atipico: true },
              { fecha: "2026-08-08", peso: 79.5, atipico: false },
              { fecha: "2026-08-15", peso: 79.0, atipico: false },
              { fecha: "2026-08-21", peso: 78.6, atipico: false },
            ];
            const t = calcularTendenciaPeso(entradas);
            return comparar({ n: t.n, pctSemana: t.pctSemana }, { n: 5, pctSemana: -0.622 }, 0.05);
          },
        },
        {
          nombre: "Volumen, ganancia demasiado lenta → ineficaz (+100 kcal)",
          ejecutar: () => {
            const entradas = [
              { fecha: "2026-08-01", peso: 70.0, atipico: false },
              { fecha: "2026-08-08", peso: 70.05, atipico: false },
              { fecha: "2026-08-15", peso: 70.1, atipico: false },
              { fecha: "2026-08-21", peso: 70.12, atipico: false },
            ];
            const t = calcularTendenciaPeso(entradas);
            const ev = evaluarTendencia(t.pctSemana, "volumen");
            return comparar({ nivel: ev.nivel, sugerenciaKcal: ev.sugerenciaKcal }, { nivel: "ineficaz", sugerenciaKcal: 100 });
          },
        },
        {
          nombre: "Definición pero el peso sube → dirección contraria (−200 kcal)",
          ejecutar: () => {
            const entradas = [
              { fecha: "2026-08-01", peso: 80.0, atipico: false },
              { fecha: "2026-08-08", peso: 80.3, atipico: false },
              { fecha: "2026-08-15", peso: 80.6, atipico: false },
            ];
            const t = calcularTendenciaPeso(entradas);
            const ev = evaluarTendencia(t.pctSemana, "definicion");
            return comparar({ nivel: ev.nivel, sugerenciaKcal: ev.sugerenciaKcal }, { nivel: "direccion-contraria", sugerenciaKcal: -200 });
          },
        },
        {
          nombre: "Mantenimiento → sin evaluación (no hay dirección esperada)",
          ejecutar: () => {
            const ev = evaluarTendencia(1.2, "mantenimiento");
            return comparar({ esNull: ev === null }, { esNull: true });
          },
        },
        {
          nombre: "Cambio radical: +2,7kg tras 79,8kg se detecta (≥1,5%)",
          ejecutar: () => {
            const entradas = [{ fecha: "2026-08-04", peso: 79.8, atipico: false }];
            const detectado = esCambioRadical(82.5, entradas, "2026-08-06");
            return comparar({ detectado }, { detectado: true });
          },
        },
        {
          nombre: "Cambio pequeño: +0,3kg tras 79,8kg NO se marca como radical",
          ejecutar: () => {
            const entradas = [{ fecha: "2026-08-04", peso: 79.8, atipico: false }];
            const detectado = esCambioRadical(80.1, entradas, "2026-08-06");
            return comparar({ detectado }, { detectado: false });
          },
        },
        {
          nombre: "Días sugeridos: lunes cuenta para 2x y 3x/semana",
          ejecutar: () => {
            const lunes = new Date("2026-08-24T12:00:00"); // lunes
            return comparar(
              { dos: esDiaSugeridoPeso(2, lunes), tres: esDiaSugeridoPeso(3, lunes) },
              { dos: true, tres: true }
            );
          },
        },
        {
          nombre: "Días sugeridos: martes no cuenta para ninguno de los dos",
          ejecutar: () => {
            const martes = new Date("2026-08-25T12:00:00");
            return comparar(
              { dos: esDiaSugeridoPeso(2, martes), tres: esDiaSugeridoPeso(3, martes) },
              { dos: false, tres: false }
            );
          },
        },
      ],
    },
    {
      grupo: "calcularListaCompra",
      casos: [
        {
          nombre: "Desglosa un plato cerrado (hamburguesa) en sus alimentos reales",
          ejecutar: () => {
            const { data, menu } = escenarioListaCompra();
            const items = calcularListaCompra(data, menu, 1);
            const porNombre = Object.fromEntries(items.map((i) => [i.nombre, i]));
            return comparar(
              {
                pan: porNombre["Pan de hamburguesa"]?.gramos,
                carne: porNombre["Carne de ternera"]?.gramos,
                queso: porNombre["Queso"]?.gramos,
                categoriaCarne: porNombre["Carne de ternera"]?.categoria,
              },
              { pan: 80, carne: 150, queso: 30, categoriaCarne: "cerrado" }
            );
          },
        },
        {
          nombre: "Multiplica por las raciones ajustadas de una comida",
          ejecutar: () => {
            const { data, menu } = escenarioListaCompra();
            const items = calcularListaCompra(data, menu, 2);
            const pollo = items.find((i) => i.nombre === "Pechuga de pollo");
            return comparar({ gramos: pollo?.gramos }, { gramos: 300 });
          },
        },
        {
          nombre: "El ciclo completo suma ambas semanas",
          ejecutar: () => {
            const { data, menu } = escenarioListaCompra();
            const items = calcularListaCompra(data, menu, "todo");
            const arroz = items.find((i) => i.nombre === "Arroz");
            const pollo = items.find((i) => i.nombre === "Pechuga de pollo");
            return comparar({ arroz: arroz?.gramos, pollo: pollo?.gramos }, { arroz: 160, pollo: 450 });
          },
        },
      ],
    },
    {
      grupo: "resumenNutrientesSemana",
      casos: [
        {
          nombre: "Sal por encima del límite, fibra en rango, azúcar óptimo (referencia 2000 kcal)",
          ejecutar: () => {
            const { data, menu } = escenarioNutrientesSalud();
            const r = resumenNutrientesSemana(data, menu, 1);
            return comparar(
              { sal: r.sal.media, nivelSal: r.sal.nivel, fibra: r.fibra.media, nivelFibra: r.fibra.nivel, azucares: r.azucares.media, nivelAzucar: r.azucares.nivel },
              { sal: 6.1, nivelSal: "demasiado", fibra: 31, nivelFibra: "optimo", azucares: 3, nivelAzucar: "optimo" }
            );
          },
        },
        {
          nombre: "Azúcar ajustado a un objetivo de kcal propio, y aviso de dato faltante",
          ejecutar: () => {
            const { data, menu } = escenarioNutrientesSalud({ azucaresAltoEnSal: 20, carboSinDatos: true });
            const r = resumenNutrientesSemana(data, menu, 1, 1500);
            return comparar(
              {
                nivelAzucar: r.azucares.nivel, nivelFibra: r.fibra.nivel,
                faltaSal: r.faltanDatos.sal.length, faltaFibra: r.faltanDatos.fibra.length,
              },
              { nivelAzucar: "aceptable", nivelFibra: "insuficiente", faltaSal: 1, faltaFibra: 1 }
            );
          },
        },
      ],
    },
    {
      // Fase 4 (reparto de comidas configurable): objetivosPorComida ya no lee la constante
      // global REPARTO_COMIDAS, sino el reparto que le pase cada perfil — estos casos prueban
      // repartos distintos al clásico de 4 comidas (2 comidas a partes iguales, 3 comidas con
      // pesos desiguales), no solo el de siempre.
      grupo: "objetivosPorComida (repartos personalizados)",
      casos: [
        {
          nombre: "2 comidas (Comida/Cena) al 50/50 reparte el objetivo diario a partes iguales",
          ejecutar: () => {
            const objetivosDiarios = { kcal: 2000, prot: 150, fat: 70, carb: 200 };
            const reparto = { Comida: 0.5, Cena: 0.5 };
            const comida = objetivosPorComida(objetivosDiarios, "Comida", reparto);
            const cena = objetivosPorComida(objetivosDiarios, "Cena", reparto);
            return comparar(
              { comidaKcal: comida.kcal, comidaProt: comida.prot, cenaKcal: cena.kcal, cenaCarb: cena.carb },
              { comidaKcal: 1000, comidaProt: 75, cenaKcal: 1000, cenaCarb: 100 }
            );
          },
        },
        {
          nombre: "3 comidas con pesos desiguales (60/10/30) reparte proporcionalmente",
          ejecutar: () => {
            const objetivosDiarios = { kcal: 2000, prot: 150, fat: 70, carb: 200 };
            const reparto = { Comida: 0.6, Merienda: 0.1, Cena: 0.3 };
            const comida = objetivosPorComida(objetivosDiarios, "Comida", reparto);
            const merienda = objetivosPorComida(objetivosDiarios, "Merienda", reparto);
            const cena = objetivosPorComida(objetivosDiarios, "Cena", reparto);
            return comparar(
              { comidaKcal: comida.kcal, meriendaKcal: merienda.kcal, meriendaProt: merienda.prot, cenaKcal: cena.kcal },
              { comidaKcal: 1200, meriendaKcal: 200, meriendaProt: 15, cenaKcal: 600 }
            );
          },
        },
        {
          nombre: "Una comida que no está en el reparto elegido devuelve null",
          ejecutar: () => {
            const objetivosDiarios = { kcal: 2000, prot: 150, fat: 70, carb: 200 };
            const r = objetivosPorComida(objetivosDiarios, "Desayuno", { Comida: 0.5, Cena: 0.5 });
            return comparar({ esNull: r === null }, { esNull: true });
          },
        },
        {
          nombre: "D3: preentreno — después de una comida no hace falta; antes, comer algo; solo la franja, la general; sin respuesta, nada",
          ejecutar: () => {
            const reparto = { Desayuno: 0.2, Comida: 0.35, Merienda: 0.15, Cena: 0.3 };
            const tipo = (p) => { const r = recomendacionPreentreno(p); return r ? `${r.tipo}${r.comida ? ":" + r.comida : ""}` : "nada"; };
            return comparar(
              {
                despues: tipo({ repartoComidas: reparto, entrenoComida: { momento: "despues", comida: "Comida" }, horaEntreno: "tarde" }),
                antes: tipo({ repartoComidas: reparto, entrenoComida: { momento: "antes", comida: "Cena" } }),
                franja: tipo({ repartoComidas: reparto, horaEntreno: "manana", entrenoComida: null }),
                comidaQueYaNoEsta: tipo({ repartoComidas: { Comida: 0.5, Cena: 0.5 }, entrenoComida: { momento: "antes", comida: "Merienda" }, horaEntreno: "noche" }),
                nada: tipo({ repartoComidas: reparto, horaEntreno: null, entrenoComida: null }), sinPerfil: tipo(null),
              },
              { despues: "noHace:Comida", antes: "comer:Cena", franja: "general", comidaQueYaNoEsta: "general", nada: "nada", sinPerfil: "nada" }
            );
          },
        },
      ],
    },
    {
      grupo: "«¿Qué cocino?»: la despensa que se manda (E2)",
      casos: [
        {
          nombre: "Una línea por alimento con algo en casa: gramos sumados de sus zonas (en kg desde 1000), «sí» sin cantidad, sin lo acabado ni lo que no está en el catálogo",
          ejecutar: () => {
            const foods = [
              { id: "f_arroz", name: "Arroz", categoria: "carbohidratos" }, { id: "f_pollo", name: "Pollo", categoria: "proteinas" },
              { id: "f_tomate", name: "Tomate", categoria: "vegetales" }, { id: "f_pera", name: "Pera", categoria: "frutas" },
            ];
            const despensa = { items: [
              { id: "1", foodId: "f_arroz", zona: "despensa", gramos: 800 }, { id: "2", foodId: "f_arroz", zona: "despensa", gramos: 450 },
              { id: "3", foodId: "f_pollo", zona: "nevera", gramos: 300 }, { id: "4", foodId: "f_pollo", zona: "congelador", gramos: 0 },
              { id: "5", foodId: "f_tomate", zona: "nevera", tengo: true }, { id: "6", foodId: "f_pera", zona: "nevera", tengo: false },
              { id: "7", foodId: "f_borrado", zona: "nevera", gramos: 100 },
            ] };
            const r = resumenDespensaParaIA(despensa, foods);
            return comparar({ lineas: r.map((x) => `${x.nombre}:${x.cantidad}`).join(","), ids: r.map((x) => x.id).join(",") }, { lineas: "Arroz:1.3 kg,Pollo:300 g,Tomate:sí", ids: "f_arroz,f_pollo,f_tomate" });
          },
        },
      ],
    },
    {
      // I1 (25-oct-2026): inicios de regla = días de regla cuyo día anterior no lo es; siguiente inicio = último
      // + distancia entre los dos últimos (o + 28 con uno solo).
      grupo: "Período (I1)",
      casos: [
        {
          nombre: "Inicios y predicción: con dos inicios (1-oct y 30-oct, 29 días) → 28-nov; con uno → +28; sin ninguno → null",
          ejecutar: () => {
            const dos = { regla: ["2026-10-01", "2026-10-02", "2026-10-03", "2026-10-30", "2026-10-31", "2026-11-01"] };
            const uno = { regla: ["2026-10-05", "2026-10-06"] };
            const p = prediccionPeriodo(dos);
            const q = prediccionPeriodo(uno);
            return comparar(
              { inicios: iniciosDeRegla(dos.regla).join(","), fecha: p.fecha, ciclo: p.ciclo, base: p.base, fechaUno: q.fecha, baseUno: q.base, nada: prediccionPeriodo({ regla: [] }) },
              { inicios: "2026-10-01,2026-10-30", fecha: "2026-11-28", ciclo: 29, base: "dos", fechaUno: "2026-11-02", baseUno: "uno", nada: null }
            );
          },
        },
        {
          nombre: "La migración de la copia del móvil quita fechas mal escritas y repetidas y ordena",
          ejecutar: () => {
            const m = migrarPeriodo({ regla: ["2026-10-09", "x", "2026-10-02", "2026-10-09"], relaciones: "no" });
            return comparar(
              { migrada: m.regla.join(","), relacionesMigradas: m.relaciones.length, version: m.version },
              { migrada: "2026-10-02,2026-10-09", relacionesMigradas: 0, version: 1 }
            );
          },
        },
      ],
    },
    {
      // B2 (25-oct-2026): días del mes con todas las comidas marcadas y macros guardadas; «llegar» = al
      // menos el 90 % del objetivo del día. Objetivo: 150 g de proteína, 200 de carbohidratos y 70 de grasa.
      grupo: "Resúmenes: cumplimiento de macros (B2)",
      casos: [
        {
          nombre: "3 días válidos: proteína 2 de 3 (67 %), carbohidratos 3 de 3, grasa 1 de 3; sin detalle e incompletos no cuentan",
          ejecutar: () => {
            const reg = (prot, carb, fat) => ({ hecha: true, slotId: "x", macros: { kcal: 0, prot, carb, fat } });
            const dia = (p, c, g) => ({ Comida: reg(p / 2, c / 2, g / 2), Cena: reg(p / 2, c / 2, g / 2) });
            const comidasCompletadas = {
              "2026-10-01": dia(140, 190, 60),   // prot 140 ≥ 135 ✓, carb 190 ≥ 180 ✓, grasa 60 < 63 ✗
              "2026-10-02": dia(120, 250, 80),   // prot 120 < 135 ✗, carb ✓, grasa 80 ≥ 63 ✓
              "2026-10-03": dia(160, 180, 40),   // prot ✓, carb 180 = 180 ✓ (justo el 90 %), grasa ✗
              "2026-10-04": { Comida: { hecha: true }, Cena: reg(70, 90, 30) },   // sin detalle
              "2026-10-05": { Comida: reg(70, 90, 30) },                           // incompleto
              "2026-09-30": dia(150, 200, 70),   // otro mes
            };
            const r = cumplimientoMacrosMes(comidasCompletadas, "2026-10", { prot: 150, carb: 200, fat: 70 }, ["Comida", "Cena"]);
            return comparar(
              { dias: r.dias, sinDetalle: r.sinDetalle, incompletos: r.incompletos, prot: r.prot.pct, carb: r.carb.pct, fat: r.fat.pct, sinObjetivos: cumplimientoMacrosMes(comidasCompletadas, "2026-10", null, ["Comida", "Cena"]).dias },
              { dias: 3, sinDetalle: 1, incompletos: 1, prot: 67, carb: 100, fat: 33, sinObjetivos: 0 }
            );
          },
        },
      ],
    },
    {
      // El número de "comidas al día" del resumen mensual (f3-11) dejó de pedirse aparte en Perfil
      // (frep-7): ahora se cuenta solo a partir de perfil.repartoComidas. Estos casos comprueban
      // que un reparto de 2 comidas cambia de verdad cuántas "tocaban" ese mes, y que un perfil sin
      // repartoComidas todavía cae al valor de siempre (4) en vez de romperse.
      grupo: "calcularResumenMensual (reparto de comidas configurable)",
      casos: [
        {
          nombre: "Reparto de 2 comidas: comidasPorDia se deriva del perfil, no de un número aparte",
          ejecutar: () => {
            const data = {
              perfil: { repartoComidas: { Comida: 0.5, Cena: 0.5 } },
              comidasCompletadas: {
                "2026-09-01": { Comida: true },
                "2026-09-02": { Comida: true, Cena: true },
              },
            };
            const r = calcularResumenMensual(data, "2026-09", new Date(2026, 8, 10));
            return comparar(r, { comidasPorDia: 2, completadas: 3, esperadas: 20, porcentaje: 15 });
          },
        },
        {
          nombre: "Sin repartoComidas en el perfil, cae al valor por defecto de siempre (4)",
          ejecutar: () => {
            const data = { perfil: {}, comidasCompletadas: {} };
            const r = calcularResumenMensual(data, "2026-09", new Date(2026, 8, 10));
            return comparar(r, { comidasPorDia: 4, esperadas: 40 });
          },
        },
      ],
    },
    {
      // Añadido en octubre de 2026, al sacar migrateData de app.jsx a logica/migraciones.js. Los
      // valores esperados salen de leer migrateData bloque a bloque (ver sus comentarios): cada caso
      // prueba un parche concreto y, sobre todo, que nunca se pisa lo que el usuario ya tenía.
      grupo: "migrateData (datos guardados de versiones anteriores)",
      casos: [
        {
          nombre: "Cuenta sin nada guardado: completa catálogo, reglas, peso, listas y comidas completadas",
          ejecutar: () => {
            const { data, changed } = migrateData({});
            const idsSemilla = FOODS_SEED.map((f) => f.id).sort().join(",");
            return comparar(
              {
                changed,
                catalogoCompleto: data.foods.map((f) => f.id).sort().join(",") === idsSemilla,
                reglas: JSON.stringify(data.rules),
                pesadas: data.pesoTracking.entradas.length,
                vecesSemana: data.pesoTracking.vecesSemana,
                listaCompra: JSON.stringify(data.listaCompra),
                listaCompraSimple: JSON.stringify(data.listaCompraSimple),
                comidasCompletadas: JSON.stringify(data.comidasCompletadas),
                sinPerfilInventado: data.perfil === undefined,
              },
              {
                changed: true, catalogoCompleto: true, reglas: "[]", pesadas: 0, vecesSemana: 3,
                listaCompra: JSON.stringify({ marcados: {}, generadoEn: null }),
                listaCompraSimple: JSON.stringify({ marcados: {}, generadoEn: null }),
                comidasCompletadas: "{}", sinPerfilInventado: true,
              }
            );
          },
        },
        {
          nombre: "Perfil antiguo: recibe el reparto clásico, idioma español y notificaciones desactivadas",
          ejecutar: () => {
            const { data } = migrateData({ perfil: { nombre: "Antiguo" } });
            return comparar(
              { reparto: JSON.stringify(data.perfil.repartoComidas), preset: data.perfil.presetComidas, idioma: data.perfil.idioma, push: data.perfil.notificacionesPush, nombre: data.perfil.nombre },
              { reparto: JSON.stringify({ Desayuno: 0.2, Comida: 0.35, Merienda: 0.15, Cena: 0.3 }), preset: "clasico-4", idioma: "es", push: false, nombre: "Antiguo" }
            );
          },
        },
        {
          nombre: "Perfil ya configurado: no se toca el reparto, el idioma ni las notificaciones elegidas",
          ejecutar: () => {
            const perfil = { repartoComidas: { Comida: 0.5, Cena: 0.5 }, presetComidas: "intermitente-2", idioma: "en", notificacionesPush: true };
            const { data } = migrateData({ perfil });
            return comparar(
              { reparto: JSON.stringify(data.perfil.repartoComidas), preset: data.perfil.presetComidas, idioma: data.perfil.idioma, push: data.perfil.notificacionesPush },
              { reparto: JSON.stringify({ Comida: 0.5, Cena: 0.5 }), preset: "intermitente-2", idioma: "en", push: true }
            );
          },
        },
        {
          nombre: "Alimento del catálogo editado a mano: conserva nombre y macros, solo completa los campos nuevos",
          ejecutar: () => {
            const { data } = migrateData({ foods: [{ id: "f_pasta", name: "Mi pasta", kcal: 999, prot: 1, fat: 1, carb: 1 }] });
            const pasta = data.foods.find((f) => f.id === "f_pasta");
            return comparar(
              { ...pasta, totalAlimentos: data.foods.length },
              { name: "Mi pasta", kcal: 999, prot: 1, carb: 1, sal: 0.1, azucares: 3.5, fibra: 4, grasaSaturada: 0.3, categoria: "carbohidratos", totalAlimentos: FOODS_SEED.length }
            );
          },
        },
        {
          nombre: "Alimento creado por el usuario: se conserva y se añade el resto del catálogo",
          ejecutar: () => {
            const { data } = migrateData({ foods: [{ id: "f_mio", name: "Mi alimento", kcal: 50, prot: 2, fat: 1, carb: 8 }] });
            return comparar(
              { existe: data.foods.some((f) => f.id === "f_mio" && f.name === "Mi alimento"), total: data.foods.length },
              { existe: true, total: FOODS_SEED.length + 1 }
            );
          },
        },
        {
          nombre: "Ingredientes antiguos sin alimento vinculado: se vinculan por nombre, sin pisar los ya vinculados",
          ejecutar: () => {
            const { data } = migrateData({
              ingredients: [
                { id: "a", name: "Pasta" },
                { id: "b", name: "Garbanzos" },
                { id: "c", name: "Arroz", foodId: "f_otro", gramos: 50 },
                { id: "d", name: "Inventado" },
              ],
            });
            const [a, b, c, d] = data.ingredients;
            return comparar(
              { aFood: a.foodId, aG: a.gramos, bFood: b.foodId, bG: b.gramos, cFood: c.foodId, cG: c.gramos, dFood: d.foodId },
              { aFood: "f_pasta", aG: 80, bFood: "f_garbanzos_cocidos", bG: 120, cFood: "f_otro", cG: 50, dFood: undefined }
            );
          },
        },
        {
          nombre: "Bloque antiguo de pollo picado: recibe su patrón semanal (2+0 / 1+1); otros bloques no",
          ejecutar: () => {
            const { data } = migrateData({ blocks: [{ id: "b1", name: "Pollo picado / hamburguesa de pollo" }, { id: "b2", name: "Otro bloque" }] });
            return comparar(
              { pollo: JSON.stringify(data.blocks[0].weeklyPattern), otro: data.blocks[1].weeklyPattern },
              { pollo: JSON.stringify([{ counts: [2, 0] }, { counts: [1, 1] }]), otro: undefined }
            );
          },
        },
        // ---- Grupos «Distinto cada semana» (diseño 14, grupos del catálogo): los números pasan a cada plato ----
        // La regla (logica/grupos.js): se ponen por posición solo si el patrón cuadra con los platos activos, y el patrón se
        // rehace con los de los platos solo si todos los tienen. Valores calculados a mano en cada caso.
        {
          // El «Pollo picado» de Pablo: carne picada (1.º) y hamburguesa (2.º) con 2+0 / 1+1 → picada 2 y 1, hamburguesa
          // 0 y 1, y el patrón queda igual (se rehace con esos mismos números). La explicación (`distribucion`) se queda
          // guardada. Una segunda pasada no cambia nada de los grupos, y lo recibido (congelado) no se toca.
          nombre: "Grupos con patrón de antes: cada plato recibe sus números de su posición, el patrón queda igual y no cambia lo recibido",
          ejecutar: () => {
            const guardado = congelar({
              blocks: [{ id: "bp", name: "Pollo picado / hamburguesa de pollo", category: "proteina", cicloFrecuencia: 4, distribucion: "Texto de Pablo", weeklyPattern: [{ counts: [2, 0] }, { counts: [1, 1] }] }],
              ingredients: [{ id: "p", name: "Carne picada de pollo", category: "proteina", ruleType: "bloque_miembro", blockId: "bp", peso: 3 }, { id: "h", name: "Hamburguesa de pollo", category: "proteina", ruleType: "bloque_miembro", blockId: "bp", peso: 1 }],
            });
            const una = migrateData(guardado).data;
            const dos = migrateData(una).data;
            const grupos = (d) => JSON.stringify([d.blocks, d.ingredients.map((i) => i.vecesSemanas)]);
            return comparar(
              { numeros: JSON.stringify(una.ingredients.map((i) => i.vecesSemanas)), patron: JSON.stringify(una.blocks[0].weeklyPattern), texto: una.blocks[0].distribucion, otraPasada: grupos(dos) === grupos(una), recibido: guardado.ingredients[0].vecesSemanas },
              { numeros: JSON.stringify([[2, 1], [0, 1]]), patron: JSON.stringify([{ counts: [2, 0] }, { counts: [1, 1] }]), texto: "Texto de Pablo", otraPasada: true, recibido: undefined }
            );
          },
        },
        {
          // Descuadre de antes de este cambio: un grupo con 3 platos y 2 números por semana (se añadió uno) y otro con 1
          // plato (se quitó uno). Ninguno tenía números. No se inventa nada: los platos siguen sin números y los patrones,
          // igual. (El generador, como hoy, cae a las veces: ronda 1 de la revisión del diseño, I1.)
          nombre: "Descuadre de antes (un plato de más o de menos, sin números): no se toca nada",
          ejecutar: () => {
            const P = [{ counts: [2, 0] }, { counts: [1, 1] }];
            const { data } = migrateData({
              blocks: [{ id: "g3", category: "proteina", cicloFrecuencia: 4, weeklyPattern: P }, { id: "g1", category: "proteina", cicloFrecuencia: 4, weeklyPattern: P }],
              ingredients: [{ id: "a", blockId: "g3" }, { id: "b", blockId: "g3" }, { id: "c", blockId: "g3" }, { id: "d", blockId: "g1" }],
            });
            return comparar(
              { numeros: JSON.stringify(data.ingredients.map((i) => i.vecesSemanas ?? null)), patrones: JSON.stringify(data.blocks.map((b) => b.weeklyPattern)) },
              { numeros: JSON.stringify([null, null, null, null]), patrones: JSON.stringify([P, P]) }
            );
          },
        },
        {
          // Lo que puede dejar una copia de la app de antes de este cambio (su editor borra los campos que no conoce):
          // - edita la hamburguesa y le quita sus números: el patrón cuadra (2 platos; la picada, 2 y 1, coincide con su
          //   posición), así que los recupera, 0 y 1;
          // - añade un tercer plato sin números a un grupo con números: el patrón no cuadra (3 platos, 2 números), así que el
          //   nuevo se queda sin números y el patrón, sin tocar (el grupo no usa su patrón hasta que se completen);
          // - números desplazados: la picada tiene 1 y 1 y su posición dice 2 y 1: no cuadra, la hamburguesa se queda sin.
          nombre: "Lo que deja una copia de antes: recupera los números quitados al editar; uno añadido sin números, o desplazado, no se inventa",
          ejecutar: () => {
            const P = [{ counts: [2, 0] }, { counts: [1, 1] }];
            const grupo = (id) => ({ id, category: "proteina", cicloFrecuencia: 4, weeklyPattern: P });
            const editado = migrateData({ blocks: [grupo("e")], ingredients: [{ id: "p", blockId: "e", vecesSemanas: [2, 1] }, { id: "h", blockId: "e" }] }).data;
            const anadido = migrateData({ blocks: [grupo("n")], ingredients: [{ id: "p", blockId: "n", vecesSemanas: [2, 1] }, { id: "h", blockId: "n", vecesSemanas: [0, 1] }, { id: "x", blockId: "n" }] }).data;
            const desplazado = migrateData({ blocks: [grupo("d")], ingredients: [{ id: "p", blockId: "d", vecesSemanas: [1, 1] }, { id: "h", blockId: "d" }] }).data;
            const nums = (d) => JSON.stringify(d.ingredients.map((i) => i.vecesSemanas ?? null));
            return comparar(
              { editado: nums(editado), anadido: nums(anadido), patronAnadido: JSON.stringify(anadido.blocks[0].weeklyPattern), desplazado: nums(desplazado), patronDesplazado: JSON.stringify(desplazado.blocks[0].weeklyPattern) },
              { editado: JSON.stringify([[2, 1], [0, 1]]), anadido: JSON.stringify([[2, 1], [0, 1], null]), patronAnadido: JSON.stringify(P), desplazado: JSON.stringify([[1, 1], null]), patronDesplazado: JSON.stringify(P) }
            );
          },
        },
        {
          // Con todos los números puestos (1 y 2, 3 y 0), el patrón se rehace con ellos aunque el guardado diga otra cosa
          // (9 y 9): una semana [1, 3], la otra [2, 0].
          nombre: "Con los números de todos los platos, el patrón se rehace con ellos",
          ejecutar: () => {
            const { data } = migrateData({
              blocks: [{ id: "g", category: "proteina", cicloFrecuencia: 4, weeklyPattern: [{ counts: [9, 9] }, { counts: [9, 9] }] }],
              ingredients: [{ id: "p", blockId: "g", vecesSemanas: [1, 2] }, { id: "h", blockId: "g", vecesSemanas: [3, 0] }],
            });
            return comparar({ patron: JSON.stringify(data.blocks[0].weeklyPattern) }, { patron: JSON.stringify([{ counts: [1, 3] }, { counts: [2, 0] }]) });
          },
        },
        {
          // Datos raros (la app no los escribe así, pero lo guardado hace mucho podría):
          // - p con números mal formados (un texto) cuenta como «sin números»; q está inactivo (`active: false`) y no cuenta
          //   para la posición; r tiene 0 y 1. Los activos son p y r: 2 platos, 2 números por semana, r coincide con su
          //   posición (0 y 1) → p recibe 2 y 1, q no se toca, y al rehacer se conserva el campo `nota` de la primera semana;
          // - un patrón de una sola semana (otra forma) no se toca, ni sus platos.
          nombre: "Datos raros: números mal formados cuentan como sin números, los inactivos no cuentan y un patrón de otra forma no se toca",
          ejecutar: () => {
            const { data } = migrateData({
              blocks: [
                { id: "g", category: "proteina", cicloFrecuencia: 4, weeklyPattern: [{ counts: [2, 0], nota: "x" }, { counts: [1, 1] }] },
                { id: "u", category: "proteina", cicloFrecuencia: 2, weeklyPattern: [{ counts: [1] }] },
              ],
              ingredients: [{ id: "p", blockId: "g", vecesSemanas: "2,1" }, { id: "q", blockId: "g", active: false }, { id: "r", blockId: "g", vecesSemanas: [0, 1] }, { id: "s", blockId: "u" }],
            });
            return comparar(
              { numeros: JSON.stringify(data.ingredients.map((i) => i.vecesSemanas ?? null)), patron: JSON.stringify(data.blocks[0].weeklyPattern), otra: JSON.stringify(data.blocks[1].weeklyPattern) },
              { numeros: JSON.stringify([[2, 1], null, [0, 1], null]), patron: JSON.stringify([{ counts: [2, 0], nota: "x" }, { counts: [1, 1] }]), otra: JSON.stringify([{ counts: [1] }]) }
            );
          },
        },
        {
          // Un documento que ya va por el motor (con `_sellos`): el «Pollo picado» sin patrón (alguien lo pasó a «X veces»)
          // no lo recupera, ni su explicación. Y una hamburguesa cuyos números se habían cambiado con el motor (el sello de
          // `ingredients.h.vecesSemanas`) y que una copia de antes ha dejado sin ellos los recupera de su posición, 0 y 1:
          // ninguna operación quita los números, así que ese sello no quiere decir «los quitó la persona» (ronda 1 de la
          // revisión del código, M1).
          nombre: "Con el motor: el «Pollo picado» sin patrón no lo recupera, y los números que borra una copia de antes vuelven aunque tuvieran sello",
          ejecutar: () => {
            const pollo = migrateData({ _sellos: {}, blocks: [{ id: "b1", name: "Pollo picado / hamburguesa de pollo", cicloFrecuencia: 4 }] }).data.blocks[0];
            const quitados = migrateData({
              _sellos: { "ingredients.h.vecesSemanas": [1000, "x"] },
              blocks: [{ id: "g", category: "proteina", cicloFrecuencia: 4, weeklyPattern: [{ counts: [2, 0] }, { counts: [1, 1] }] }],
              ingredients: [{ id: "p", blockId: "g", vecesSemanas: [2, 1] }, { id: "h", blockId: "g" }],
            }).data;
            return comparar(
              { patron: pollo.weeklyPattern, texto: pollo.distribucion, h: JSON.stringify(quitados.ingredients[1].vecesSemanas) },
              { patron: undefined, texto: undefined, h: JSON.stringify([0, 1]) }
            );
          },
        },
        {
          nombre: "Seguimiento de peso antiguo: añade historial y pausas sin tocar pesadas ni configuración",
          ejecutar: () => {
            const { data } = migrateData({ pesoTracking: { vecesSemana: 2, entradas: [{ fecha: "2026-01-01", peso: 70 }] } });
            const pt = data.pesoTracking;
            return comparar(
              { historial: JSON.stringify(pt.historial), pausas: JSON.stringify(pt.pausas), pesadas: pt.entradas.length, peso: pt.entradas[0].peso, vecesSemana: pt.vecesSemana },
              { historial: "[]", pausas: "[]", pesadas: 1, peso: 70, vecesSemana: 2 }
            );
          },
        },
        {
          nombre: "Migrar dos veces da lo mismo: la segunda pasada no detecta nada que cambiar",
          ejecutar: () => {
            const primera = migrateData({ perfil: { nombre: "X" }, ingredients: [{ id: "a", name: "Pasta" }], pesoTracking: { entradas: [] } });
            const antes = JSON.stringify(primera.data);
            const segunda = migrateData(JSON.parse(antes));
            return comparar({ changed: segunda.changed, igual: JSON.stringify(segunda.data) === antes }, { changed: false, igual: true });
          },
        },
        {
          nombre: "C8: el aviso para descongelar empieza desactivado en los perfiles de antes y no se toca si ya estaba",
          ejecutar: () => comparar(
            { viejo: migrateData({ perfil: { nombre: "X" } }).data.perfil.avisoDescongelar, activado: migrateData({ perfil: { nombre: "Y", avisoDescongelar: true } }).data.perfil.avisoDescongelar, sinPerfil: migrateData({}).data.perfil },
            { viejo: false, activado: true, sinPerfil: undefined }
          ),
        },
        {
          nombre: "FitDraft: el perfil de antes recibe el avatar de su sexo (sin sexo, hombre); uno elegido no se toca; uno raro se corrige",
          ejecutar: () => {
            const avatar = (perfil) => migrateData({ perfil }).data.perfil.avatar;
            return comparar(
              { mujer: avatar({ nombre: "A", sexo: "mujer" }), hombre: avatar({ nombre: "B", sexo: "hombre" }), sinSexo: avatar({ nombre: "C" }),
                elegido: avatar({ nombre: "D", sexo: "mujer", avatar: "hombre" }), raro: avatar({ nombre: "E", sexo: "mujer", avatar: "gato" }),
                sinPerfil: migrateData({}).data.perfil, segunda: migrateData(migrateData({ perfil: { nombre: "F", sexo: "mujer" } }).data).changed },
              { mujer: "mujer", hombre: "hombre", sinSexo: "hombre", elegido: "hombre", raro: "mujer", sinPerfil: undefined, segunda: false }
            );
          },
        },
        {
          nombre: "D3: el perfil de antes queda sin respuesta de preentreno (null, null, sin días) sin tocar lo contestado",
          ejecutar: () => {
            const viejo = migrateData({ perfil: { nombre: "X", repartoComidas: { Comida: 0.5, Cena: 0.5 } } }).data.perfil;
            const contestado = migrateData({ perfil: { nombre: "Y", repartoComidas: { Comida: 1 }, horaEntreno: "tarde", entrenoComida: { momento: "antes", comida: "Comida" }, diasEntreno: ["Lunes"] } }).data.perfil;
            return comparar(
              { hora: viejo.horaEntreno, comida: viejo.entrenoComida, dias: JSON.stringify(viejo.diasEntreno), horaY: contestado.horaEntreno, diasY: contestado.diasEntreno.join(","), comidaY: contestado.entrenoComida.comida },
              { hora: null, comida: null, dias: "[]", horaY: "tarde", diasY: "Lunes", comidaY: "Comida" }
            );
          },
        },
        {
          nombre: "F3: los alimentos de la semilla sin emoji reciben el suyo; uno cambiado o borrado a propósito, o uno propio, no se tocan",
          ejecutar: () => {
            const { data, changed } = migrateData({
              foods: [
                { id: "f_huevo", name: "Huevo entero (crudo)", categoria: "proteinas", kcal: 140, prot: 12.7, fat: 9.5, carb: 0.3 },
                { id: "f_atun", name: "Atún", categoria: "proteinas", kcal: 105, prot: 22.5, fat: 1.2, carb: 0, emoji: "🐟" },
                { id: "f_pasta", name: "Pasta", categoria: "carbohidratos", kcal: 357, prot: 11, fat: 1.5, carb: 70, emoji: "" },
                { id: "f_mio", name: "Mi bizcocho", categoria: "snacks_procesados", kcal: 400, prot: 6, fat: 20, carb: 50 },
              ],
            });
            const de = (id) => data.foods.find((f) => f.id === id).emoji;
            return comparar(
              { changed, huevo: de("f_huevo"), atun: de("f_atun"), pasta: de("f_pasta"), mio: de("f_mio"), platano: de("f_platano") },
              { changed: true, huevo: "🥚", atun: "🐟", pasta: "", mio: undefined, platano: "🍌" }
            );
          },
        },
        {
          nombre: "F3: cada alimento de la semilla trae su emoji y no se repite ninguno",
          ejecutar: () => {
            const emojis = FOODS_SEED.map((f) => f.emoji);
            return comparar(
              { todos: emojis.every((e) => typeof e === "string" && e.length > 0), distintos: new Set(emojis).size === emojis.length, n: emojis.length },
              { todos: true, distintos: true, n: FOODS_SEED.length }
            );
          },
        },
        {
          nombre: "F3: primerEmoji guarda el primero completo (tono de piel, unidos, bandera, tecla) e ignora letras",
          ejecutar: () => comparar(
            {
              varios: primerEmoji("abc 🍕🍔"), tono: primerEmoji("👍🏽x"), unidos: primerEmoji("🧑‍🍳"), bandera: primerEmoji("🇪🇸🇫🇷"),
              tecla: primerEmoji("1️⃣"), letras: primerEmoji("hola"), vacio: primerEmoji(""), nulo: primerEmoji(null),
            },
            { varios: "🍕", tono: "👍🏽", unidos: "🧑‍🍳", bandera: "🇪🇸", tecla: "1️⃣", letras: "", vacio: "", nulo: "" }
          ),
        },
      ],
    },
    {
      // El motor (generateMenu) es aleatorio y no tiene casos con valores fijos; sus piezas deterministas, sí.
      grupo: "Motor de menús: reparto exacto (allocateCounts)",
      casos: [
        {
          // A-H4 (diagnóstico de octubre de 2026): un peso 0 contaba como 1 y una opción al 0 % recibía huecos.
          // 14 huecos, pesos 10/0/0/0 → todo al primero (antes: 11, 1, 1, 1).
          nombre: "A-H4: peso 0 = 0 huecos; sin peso = 1; todos a 0 = reparto uniforme",
          ejecutar: () => {
            const n = (miembros, total) => allocateCounts(miembros, "p", total).map((a) => a.count).join(",");
            return comparar(
              { ceros: n([{ p: 10 }, { p: 0 }, { p: 0 }, { p: 0 }], 14), sinPeso: n([{}, { p: 3 }], 8), todosCero: n([{ p: 0 }, { p: 0 }], 14), restoMayor: n([{ p: 1 }, { p: 1 }, { p: 1 }], 14) },
              { ceros: "14,0,0,0", sinPeso: "2,6", todosCero: "7,7", restoMayor: "5,5,4" }
            );
          },
        },
      ],
    },
    {
      // Añadido en octubre de 2026, al sacar el cuestionario de catálogo de app.jsx a
      // logica/cuestionario.js. Probabilidades calculadas a mano con el mismo método que el código:
      // cada elección pesa su nivel sobre la suma, redondeado, y la última se queda con el resto
      // hasta 100 (así siempre suman exactamente 100).
      grupo: "Cuestionario de catálogo (alta de cuenta nueva)",
      casos: [
        {
          nombre: "Pasos con el reparto clásico de 4 comidas: los 5 base + desayuno y merienda",
          ejecutar: () => {
            const p = pasosCuestionario({ Desayuno: 0.2, Comida: 0.35, Merienda: 0.15, Cena: 0.3 });
            return comparar({ pasos: p.join(",") }, { pasos: [...CUESTIONARIO_PASOS_BASE, "desayuno", "merienda"].join(",") });
          },
        },
        {
          nombre: "Pasos con 5 comidas: añade también media mañana, en el orden del día",
          ejecutar: () => {
            const p = pasosCuestionario({ Desayuno: 0.2, "Media mañana": 0.1, Comida: 0.3, Merienda: 0.1, Cena: 0.3 });
            return comparar({ extra: p.slice(CUESTIONARIO_PASOS_BASE.length).join(",") }, { extra: "desayuno,media_manana,merienda" });
          },
        },
        {
          nombre: "Pasos sin desayuno (3 comidas): no pregunta por el desayuno",
          ejecutar: () => {
            const p = pasosCuestionario({ Comida: 0.4, Merienda: 0.2, Cena: 0.4 });
            return comparar({ extra: p.slice(CUESTIONARIO_PASOS_BASE.length).join(",") }, { extra: "merienda" });
          },
        },
        {
          nombre: "Proteína elegida: regla de frecuencia semanal con el nivel elegido y sus gramos de partida",
          ejecutar: () => {
            const [salmon] = construirIngredientesDesdeCuestionario({ frecuencias: { f_salmon: 2 }, pesosCarbo: {}, pesosVerdura: {}, pesosGrasa: {} });
            return comparar(salmon, { name: "Salmón", category: "proteina", ruleType: "frecuencia", freqCantidad: 2, freqPeriodo: "semana", foodId: "f_salmon", gramos: 150, active: true });
          },
        },
        {
          nombre: "A9: más de 3 veces por semana; la predeterminada pasa a ser la «base» del motor; huecos de proteína según el reparto",
          ejecutar: () => {
            const r = construirIngredientesDesdeCuestionario({ frecuencias: { f_salmon: 5, f_pechuga_pollo: 2 }, pesosCarbo: {}, pesosVerdura: {}, pesosGrasa: {}, predeterminado: "f_pechuga_pollo" });
            const salmon = r.find((i) => i.foodId === "f_salmon");
            const pollo = r.find((i) => i.foodId === "f_pechuga_pollo");
            const sinBase = construirIngredientesDesdeCuestionario({ frecuencias: { f_salmon: 2 }, pesosCarbo: {}, pesosVerdura: {}, pesosGrasa: {}, predeterminado: "f_pechuga_pollo" });
            return comparar(
              {
                salmon: `${salmon.ruleType}:${salmon.freqCantidad}`, pollo: pollo.ruleType, polloSinFrecuencia: pollo.freqCantidad === undefined, sinBase: sinBase.map((i) => i.ruleType).join(","),
                cuatro: huecosProteinaSemana({ Desayuno: 0.2, Comida: 0.35, Merienda: 0.15, Cena: 0.3 }), soloComida: huecosProteinaSemana({ Desayuno: 0.3, Comida: 0.7 }), sinReparto: huecosProteinaSemana(null),
              },
              { salmon: "frecuencia:5", pollo: "base", polloSinFrecuencia: true, sinBase: "frecuencia", cuatro: 14, soloComida: 7, sinReparto: 14 }
            );
          },
        },
        {
          // A-H1 (diagnóstico de octubre de 2026): elegir el mismo arquetipo en dos comidas ligeras crea dos
          // ingredientes con el mismo nombre en carpetas distintas. Antes, la merienda se calculaba, se compraba
          // y se descontaba con la composición del desayuno (el primero con ese nombre).
          nombre: "A-H1: «Tostadas» en desayuno y en merienda con composiciones distintas → cada comida usa la suya",
          ejecutar: () => {
            const ingredients = construirIngredientesDesdeCuestionario({
              frecuencias: {}, pesosCarbo: {}, pesosVerdura: {}, pesosGrasa: {},
              comidasLigeras: {
                desayuno: { tostadas: { nivel: 1, grupos: [["f_pan_molde"], ["f_jamon"]] } },
                merienda: { tostadas: { nivel: 1, grupos: [["f_pan_molde"], ["f_mozzarella"]] } },
              },
            });
            const data = { foods: FOODS_SEED, ingredients };
            const alimentosDe = (mealType) => {
              const [c] = mealComponents(data, { mealType, item: "Tostadas" });
              return `${c.ingredient.category}:${c.ingredient.composicion.map((x) => x.foodId).join("+")}`;
            };
            return comparar(
              { nombres: ingredients.map((i) => i.name).join(","), desayuno: alimentosDe("Desayuno"), merienda: alimentosDe("Merienda"), verdura: (ingredientePorNombre(data, "Tostadas", "verdura") || {}).category },
              { nombres: "Tostadas,Tostadas", desayuno: "desayuno:f_pan_molde+f_jamon", merienda: "merienda:f_pan_molde+f_mozzarella", verdura: "desayuno" }
            );
          },
        },
        {
          // Bug conocido del cuestionario (B1 de 07, H2 de 03): un arquetipo marcado sin alimentos no genera nada
          // y, si era el último, los demás no sumaban 100 (antes, tostadas 50 %). Ahora el reparto es solo entre
          // los que tienen algo, y la pantalla no deja avanzar mientras haya uno vacío.
          nombre: "Cuestionario: un arquetipo marcado y vacío no cuenta en el reparto (suma 100) y se detecta",
          ejecutar: () => {
            const merienda = { tostadas: { nivel: 1, grupos: { 0: ["f_pan_molde"] } }, combinado: { nivel: 1, grupos: {} } };
            const r = construirIngredientesDesdeCuestionario({ frecuencias: {}, pesosCarbo: {}, pesosVerdura: {}, pesosGrasa: {}, comidasLigeras: { merienda } });
            const tres = construirIngredientesDesdeCuestionario({
              frecuencias: {}, pesosCarbo: {}, pesosVerdura: {}, pesosGrasa: {},
              comidasLigeras: { desayuno: { tostadas: { nivel: 2, grupos: { 0: ["f_pan_molde"] } }, cereales_lacteo: { nivel: 1, grupos: { 0: [] } }, combinado: { nivel: 1, grupos: { 0: ["f_jamon"] } } } },
            });
            return comparar(
              {
                merienda: r.map((i) => `${i.name}:${i.probabilidad}`).join(","),
                desayuno: tres.map((i) => i.probabilidad).join(","),
                vacios: arquetiposSinAlimentos(merienda).join(","),
                vaciosTres: arquetiposSinAlimentos({ cereales_lacteo: { nivel: 1, grupos: { 0: [], 1: [] } }, tostadas: { nivel: 1, grupos: { 1: ["f_jamon"] } }, combinado: { nivel: 1, grupos: { 1: ["f_jamon"] } } }).join(","),
                ninguno: arquetiposSinAlimentos(null).length + arquetiposSinAlimentos({}).length,
              },
              { merienda: "Tostadas:100", desayuno: "67,33", vacios: "combinado", vaciosTres: "cereales_lacteo,combinado", ninguno: 0 }
            );
          },
        },
        {
          nombre: "Dos carbohidratos con pesos 2 y 1: 67% y 33% (el último ajusta el redondeo)",
          ejecutar: () => {
            const r = construirIngredientesDesdeCuestionario({ frecuencias: {}, pesosCarbo: { f_pasta: 2, f_arroz_basmati: 1 }, pesosVerdura: {}, pesosGrasa: {} });
            return comparar(
              { n: r.length, pasta: r[0].probabilidad, arroz: r[1].probabilidad, nombres: r.map((i) => i.name).join(","), gramos: r.map((i) => i.gramos).join(",") },
              { n: 2, pasta: 67, arroz: 33, nombres: "Pasta,Arroz", gramos: "80,80" }
            );
          },
        },
        {
          nombre: "Tres verduras con el mismo peso: 33%, 33% y 34% (suman 100)",
          ejecutar: () => {
            const r = construirIngredientesDesdeCuestionario({ frecuencias: {}, pesosCarbo: {}, pesosVerdura: { f_ensalada: 1, f_tomate: 1, f_pimiento: 1 }, pesosGrasa: {} });
            return comparar({ probs: r.map((i) => i.probabilidad).join(","), categoria: r[0].category }, { probs: "33,33,34", categoria: "verdura" });
          },
        },
        {
          nombre: "Tostadas elegidas en desayuno: un plato con composición y gramos por defecto de cada carpeta",
          ejecutar: () => {
            const r = construirIngredientesDesdeCuestionario({
              frecuencias: {}, pesosCarbo: {}, pesosVerdura: {}, pesosGrasa: {},
              comidasLigeras: { desayuno: { tostadas: { nivel: 1, grupos: [["f_pan_molde"], ["f_pavo", "f_mozzarella"]] } } },
            });
            return comparar(
              { n: r.length, nombre: r[0].name, categoria: r[0].category, prob: r[0].probabilidad, alimentos: r[0].composicion.map((c) => c.foodId).join(","), gramos: r[0].composicion.map((c) => c.gramos).join(",") },
              { n: 1, nombre: "Tostadas", categoria: "desayuno", prob: 100, alimentos: "f_pan_molde,f_pavo,f_mozzarella", gramos: "60,30,125" }
            );
          },
        },
        {
          nombre: "Arquetipo marcado sin ningún alimento dentro: no genera plato (solo el que sí tiene composición)",
          ejecutar: () => {
            const r = construirIngredientesDesdeCuestionario({
              frecuencias: {}, pesosCarbo: {}, pesosVerdura: {}, pesosGrasa: {},
              comidasLigeras: { merienda: { tostadas: { nivel: 2, grupos: [[], []] }, cereales_lacteo: { nivel: 1, grupos: [["f_cereales_cacao"], ["f_yogur_prot"]] } } },
            });
            return comparar({ n: r.length, nombre: r[0] && r[0].name, prob: r[0] && r[0].probabilidad }, { n: 1, nombre: "Cereales con lácteo", prob: 100 });
          },
        },
      ],
    },
    {
      // Añadido en octubre de 2026 con la Fase A de la despensa (logica/despensa.js y
      // logica/lista-compra-neta.js). Todos usan escenarioDespensa() (más abajo, con las necesidades
      // de cada comida calculadas a mano en su comentario). Lo que más importa proteger: que la
      // lista neta nunca cuente dos veces lo ya cocinado, y que desmarcar una comida o destachar una
      // compra deje la despensa exactamente como estaba.
      grupo: "Despensa y lista de la compra neta",
      casos: [
        {
          nombre: "Sin nada en casa: una fila por alimento y «comprar» = «necesitas»",
          ejecutar: () => {
            const { data, menu } = escenarioDespensa();
            const filas = calcularListaNeta(data, menu, 1, despensaVacia());
            const pollo = filas.find((f) => f.foodId === "f_pollo");
            const arroz = filas.find((f) => f.foodId === "f_arroz");
            // Semana 1: Arroz, Lechuga, Manzana, Pan, Pechuga de pollo, Queso y Tomate (7 filas).
            return comparar(
              { filas: filas.length, polloNecesito: pollo?.necesito, polloTengo: pollo?.tengo, polloComprar: pollo?.comprar, arrozComprar: arroz?.comprar, categoria: pollo?.categoria },
              { filas: 7, polloNecesito: 600, polloTengo: 0, polloComprar: 600, arrozComprar: 120, categoria: "proteinas" }
            );
          },
        },
        {
          nombre: "El mismo alimento desde ingredientes distintos (y con raciones) se suma en una sola fila",
          ejecutar: () => {
            const { data, menu } = escenarioDespensa();
            const filas = calcularListaNeta(data, menu, 1, despensaVacia());
            const pan = filas.filter((f) => f.foodId === "f_pan");
            const pollo = filas.filter((f) => f.foodId === "f_pollo");
            // Pan: 80 × 1,5 (bocadillo) + 60 (tostada) = 180.
            return comparar({ filasPan: pan.length, pan: pan[0]?.necesito, filasPollo: pollo.length }, { filasPan: 1, pan: 180, filasPollo: 1 });
          },
        },
        {
          nombre: "Lo que hay en casa se resta: de sobra (comprar 0), repartido en dos zonas y a cero",
          ejecutar: () => {
            const { data, menu } = escenarioDespensa();
            const despensa = conItems([
              { id: "a", foodId: "f_arroz", zona: "despensa", gramos: 1000 },
              { id: "b", foodId: "f_pollo", zona: "nevera", gramos: 200 },
              { id: "c", foodId: "f_pollo", zona: "congelador", gramos: 300 },
              { id: "d", foodId: "f_queso", zona: "nevera", gramos: 0 },
            ]);
            const filas = calcularListaNeta(data, menu, 1, despensa);
            const fila = (id) => filas.find((f) => f.foodId === id) || {};
            return comparar(
              { arrozTengo: fila("f_arroz").tengo, arrozComprar: fila("f_arroz").comprar, polloTengo: fila("f_pollo").tengo, polloComprar: fila("f_pollo").comprar, quesoTengo: fila("f_queso").tengo, quesoComprar: fila("f_queso").comprar },
              { arrozTengo: 1000, arrozComprar: 0, polloTengo: 500, polloComprar: 100, quesoTengo: 0, quesoComprar: 30 }
            );
          },
        },
        {
          nombre: "Verdura y fruta sin cantidad: salen si no las tienes; la verdura sin alimento vinculado, siempre",
          ejecutar: () => {
            const { data, menu } = escenarioDespensa();
            const despensa = conItems([{ id: "t", foodId: "f_tomate", zona: "nevera", tengo: true }]);
            const filas = calcularListaNeta(data, menu, 1, despensa);
            const tomate = filas.find((f) => f.foodId === "f_tomate") || {};
            const manzana = filas.find((f) => f.foodId === "f_manzana") || {};
            const lechuga = filas.find((f) => f.key === "nombre:Lechuga") || {};
            return comparar(
              { tomateTengo: tomate.tengo, tomateComprar: tomate.comprar, manzanaSinCantidad: manzana.sinCantidad, manzanaComprar: manzana.comprar, lechugaFood: lechuga.foodId, lechugaComprar: lechuga.comprar, lechugaCategoria: lechuga.categoria },
              { tomateTengo: true, tomateComprar: false, manzanaSinCantidad: true, manzanaComprar: true, lechugaFood: null, lechugaComprar: true, lechugaCategoria: "vegetales" }
            );
          },
        },
        {
          nombre: "Coherencia con calcularListaCompra: los mismos gramos de cada alimento para el mismo menú",
          ejecutar: () => {
            const { data, menu } = escenarioDespensa();
            const neta = Object.fromEntries(calcularListaNeta(data, menu, "todo", despensaVacia()).filter((f) => !f.sinCantidad).map((f) => [f.nombre, f.necesito]));
            // La lista de siempre puede sacar el mismo alimento en dos filas (por ingrediente): se suman.
            const clasica = {};
            calcularListaCompra(data, menu, "todo").forEach((i) => { clasica[i.nombre] = (clasica[i.nombre] || 0) + i.gramos; });
            const distintos = Object.keys(neta).filter((n) => Math.round(clasica[n]) !== neta[n]);
            // Ciclo completo: pollo 600 + 150 (semana 2) = 750; arroz 120 + 80 = 200; pan 180; queso 30.
            return comparar(
              { distintos: distintos.join(", "), pollo: neta["Pechuga de pollo"], arroz: neta["Arroz"], pan: neta["Pan"], queso: neta["Queso"] },
              { distintos: "", pollo: 750, arroz: 200, pan: 180, queso: 30 }
            );
          },
        },
        {
          nombre: "Cocinar no cuenta dos veces: sale de la despensa y deja de hacer falta a la vez",
          ejecutar: () => {
            const { data, menu } = escenarioDespensa();
            const antes = confirmarMenu(conItems([
              { id: "p", foodId: "f_pollo", zona: "nevera", gramos: 200 },
              { id: "a", foodId: "f_arroz", zona: "despensa", gramos: 1000 },
            ]), menu, HOY);
            const lunes = menu[0];
            const despues = descontarComida(antes, { fecha: HOY, mealType: lunes.mealType, slotId: lunes.id, necesidades: necesidadesComida(data, lunes) });
            const pAntes = calcularListaNeta(data, menu, 1, antes).find((f) => f.foodId === "f_pollo");
            const filas = calcularListaNeta(data, menu, 1, despues);
            const pollo = filas.find((f) => f.foodId === "f_pollo");
            const arroz = filas.find((f) => f.foodId === "f_arroz");
            // Lunes: 150 de pollo y 80 de arroz. Pollo: necesitas 600 → 450, tienes 200 → 50,
            // comprar 400 antes y después. Arroz: necesitas 40, tienes 920.
            return comparar(
              { comprarAntes: pAntes.comprar, necesito: pollo.necesito, tengo: pollo.tengo, comprar: pollo.comprar, arrozNecesito: arroz.necesito, arrozTengo: arroz.tengo },
              { comprarAntes: 400, necesito: 450, tengo: 50, comprar: 400, arrozNecesito: 40, arrozTengo: 920 }
            );
          },
        },
        {
          nombre: "Descontar nunca baja de cero, y desmarcar devuelve exactamente lo descontado",
          ejecutar: () => {
            const { data, menu } = escenarioDespensa();
            const inicial = conItems([
              { id: "a", foodId: "f_pollo", zona: "nevera", gramos: 100 },
              { id: "b", foodId: "f_pollo", zona: "congelador", gramos: 20 },
            ]);
            const martes = menu[3]; // pide 300 g de pollo (ración 2) y 40 de arroz, que no hay
            const hecha = descontarComida(inicial, { fecha: HOY, mealType: martes.mealType, slotId: martes.id, necesidades: necesidadesComida(data, martes) });
            const consumo = hecha.consumos[HOY][martes.mealType];
            const vuelta = devolverComida(hecha, { fecha: HOY, mealType: martes.mealType });
            return comparar(
              {
                nevera: hecha.items[0].gramos, congelador: hecha.items[1].gramos,
                descontado: consumo.items.map((x) => `${x.itemId}:${x.gramos}`).join(","),
                igualQueAntes: JSON.stringify(vuelta.items) === JSON.stringify(inicial.items), consumos: JSON.stringify(vuelta.consumos),
              },
              { nevera: 0, congelador: 0, descontado: "a:100,b:20", igualQueAntes: true, consumos: "{}" }
            );
          },
        },
        {
          nombre: "Tachar un alimento que no tenías lo crea en su zona; destachar lo borra",
          ejecutar: () => {
            const { data, menu } = escenarioDespensa();
            const d0 = confirmarMenu(despensaVacia(), menu, HOY);
            const fila = calcularListaNeta(data, menu, 1, d0).find((f) => f.foodId === "f_pollo");
            const d1 = marcarComprado(d0, fila, data.foods.find((f) => f.id === "f_pollo"));
            const tachada = calcularListaNeta(data, menu, 1, d1).find((f) => f.foodId === "f_pollo");
            const d2 = desmarcarComprado(d1, tachada);
            // La fila tachada no desaparece: sigue diciendo comprar 600, ahora como comprada.
            return comparar(
              { zona: d1.items[0]?.zona, gramos: d1.items[0]?.gramos, comprar: tachada.comprar, comprado: tachada.comprado, itemsAlDestachar: d2.items.length, compras: JSON.stringify(d2.compras) },
              { zona: "nevera", gramos: 600, comprar: 600, comprado: true, itemsAlDestachar: 0, compras: "{}" }
            );
          },
        },
        {
          nombre: "Tachar un alimento que ya tenías le suma lo comprado; destachar se lo quita",
          ejecutar: () => {
            const { data, menu } = escenarioDespensa();
            const d0 = confirmarMenu(conItems([{ id: "a", foodId: "f_pollo", zona: "nevera", gramos: 200 }]), menu, HOY);
            const fila = calcularListaNeta(data, menu, 1, d0).find((f) => f.foodId === "f_pollo");
            const d1 = marcarComprado(d0, fila, data.foods.find((f) => f.id === "f_pollo"));
            const tachada = calcularListaNeta(data, menu, 1, d1).find((f) => f.foodId === "f_pollo");
            const d2 = desmarcarComprado(d1, tachada);
            return comparar(
              { tras: d1.items[0].gramos, delta: d1.compras.f_pollo.delta, tengo: tachada.tengo, comprar: tachada.comprar, alDestachar: d2.items.map((i) => `${i.id}:${i.gramos}`).join(",") },
              { tras: 600, delta: 400, tengo: 200, comprar: 400, alDestachar: "a:200" }
            );
          },
        },
        {
          nombre: "Tachar fruta la pone como «tengo» sin cantidad; destachar la quita",
          ejecutar: () => {
            const { data, menu } = escenarioDespensa();
            const d0 = confirmarMenu(despensaVacia(), menu, HOY);
            const fila = calcularListaNeta(data, menu, 1, d0).find((f) => f.foodId === "f_manzana");
            const d1 = marcarComprado(d0, fila, data.foods.find((f) => f.id === "f_manzana"));
            const tachada = calcularListaNeta(data, menu, 1, d1).find((f) => f.foodId === "f_manzana");
            const d2 = desmarcarComprado(d1, tachada);
            return comparar(
              { tengoGuardado: d1.items[0]?.tengo, sinGramos: d1.items[0]?.gramos === undefined, comprado: tachada.comprado, itemsAlDestachar: d2.items.length },
              { tengoGuardado: true, sinGramos: true, comprado: true, itemsAlDestachar: 0 }
            );
          },
        },
        {
          nombre: "La fruta comprada va al frutero; la que estaba acabada en la nevera vuelve allí, y la verdura, a la nevera",
          ejecutar: () => {
            const de = (id) => FOODS_SEED.find((f) => f.id === id);
            const fila = (id) => ({ key: id, foodId: id, sinCantidad: true, comprar: 0 });
            const zonas = (id, items) => {
              const d = { ...despensaVacia(), menuConfirmadoId: "m1", items };
              return marcarComprado(d, fila(id), de(id)).items.map((i) => `${i.zona}:${i.tengo}`).join(",");
            };
            const enNevera = [{ id: "a", foodId: "f_uvas", zona: "nevera", tengo: false }];
            const deLaPantalla = (id) => opComprar(despensaVacia(), fila(id), de(id), { fecha: HOY }).args.zona;
            return comparar(
              { uvas: zonas("f_uvas", []), uvasAcabadas: zonas("f_uvas", enNevera), tomate: zonas("f_tomate", []), operacion: ["f_uvas", "f_tomate", "f_arroz_basmati"].map(deLaPantalla).join(",") },
              { uvas: "despensa:true", uvasAcabadas: "nevera:true", tomate: "nevera:true", operacion: "despensa,nevera,despensa" }
            );
          },
        },
        {
          nombre: "Confirmar guarda el menú; generar otro lo deja en borrador y «Deshacer» lo recupera",
          ejecutar: () => {
            const { menu } = escenarioDespensa();
            const d = confirmarMenu(despensaVacia(), menu, HOY);
            const otro = menu.map((s) => ({ ...s, id: "n_" + s.id }));
            const sinConfirmar = quitarConfirmacion({ ...d, compras: { f_pollo: { itemId: "x", delta: 1, creado: false } } });
            return comparar(
              { guardado: d.menuConfirmadoId, confirmado: menuEstaConfirmado(d, menu), conOtro: menuEstaConfirmado(d, otro), alDeshacer: menuEstaConfirmado(d, menu), quitado: menuEstaConfirmado(sinConfirmar, menu), compras: JSON.stringify(sinConfirmar.compras) },
              { guardado: menu[0].id, confirmado: true, conOtro: false, alDeshacer: true, quitado: false, compras: "{}" }
            );
          },
        },
        {
          nombre: "Confirmar otro menú solo conserva los consumos de hoy y los de ese menú, y empieza la lista de cero",
          ejecutar: () => {
            const { menu } = escenarioDespensa();
            const d = confirmarMenu({
              ...despensaVacia(),
              consumos: {
                "2026-10-01": { Comida: { slotId: "de-otro-menu", items: [] } },
                "2026-10-10": { Comida: { slotId: menu[0].id, items: [] } },
                [HOY]: { Cena: { slotId: "de-otro-menu", items: [] } },
              },
              compras: { f_pollo: { itemId: "x", delta: 100, creado: false } },
            }, menu, HOY);
            return comparar({ fechas: Object.keys(d.consumos).sort().join(","), compras: JSON.stringify(d.compras) }, { fechas: `2026-10-10,${HOY}`, compras: "{}" });
          },
        },
        {
          nombre: "Borrar un alimento del catálogo lo quita de la despensa, de las compras y de los consumos",
          ejecutar: () => {
            const d = quitarAlimento({
              ...despensaVacia(),
              items: [{ id: "p", foodId: "f_pollo", zona: "nevera", gramos: 100 }, { id: "a", foodId: "f_arroz", zona: "despensa", gramos: 500 }],
              compras: { f_pollo: { itemId: "p", delta: 100, creado: false } },
              consumos: { [HOY]: { Comida: { slotId: "s", items: [{ itemId: "p", foodId: "f_pollo", zona: "nevera", gramos: 50 }, { itemId: "a", foodId: "f_arroz", zona: "despensa", gramos: 80 }] } } },
            }, "f_pollo");
            return comparar(
              { items: d.items.map((i) => i.foodId).join(","), compras: JSON.stringify(d.compras), consumo: d.consumos[HOY].Comida.items.map((x) => x.foodId).join(",") },
              { items: "f_arroz", compras: "{}", consumo: "f_arroz" }
            );
          },
        },
        {
          nombre: "Añadir: zona por defecto según la carpeta, se suma en la misma zona y se junta al mover",
          ejecutar: () => {
            const { data } = escenarioDespensa();
            const food = (id) => data.foods.find((f) => f.id === id);
            let d = anadirItem(despensaVacia(), food("f_pollo"), { gramos: 200 });
            d = anadirItem(d, food("f_pollo"), { gramos: 300 });
            d = anadirItem(d, food("f_arroz"), { gramos: 1000 });
            d = anadirItem(d, food("f_manzana"));
            d = anadirItem(d, food("f_pollo"), { zona: "congelador", gramos: 100 });
            const enCongelador = d.items.find((i) => i.zona === "congelador").id;
            const movido = editarItem(d, enCongelador, { zona: "nevera" });
            return comparar(
              {
                resumen: d.items.map((i) => `${i.foodId}@${i.zona}:${i.gramos ?? (i.tengo ? "tengo" : "no")}`).join(","),
                trasMover: movido.items.filter((i) => i.foodId === "f_pollo").map((i) => `${i.zona}:${i.gramos}`).join(","),
              },
              { resumen: "f_pollo@nevera:500,f_arroz@despensa:1000,f_manzana@nevera:tengo,f_pollo@congelador:100", trasMover: "nevera:600" }
            );
          },
        },
        {
          nombre: "Migración de despensa-v1: sin nada guardado, con campos que faltan, y dos pasadas",
          ejecutar: () => {
            const vacia = migrarDespensa(null);
            const { despensa: d, changed } = migrarDespensa({ items: [{ foodId: "f_x", gramos: "150" }, { gramos: 3 }], menuConfirmadoId: "m1" });
            const segunda = migrarDespensa(JSON.parse(JSON.stringify(d)));
            return comparar(
              {
                vacia: JSON.stringify(vacia.despensa), vaciaCambia: vacia.changed, changed, version: d.version, items: d.items.length,
                gramos: d.items[0].gramos, zona: d.items[0].zona, conId: !!d.items[0].id, menu: d.menuConfirmadoId,
                consumos: JSON.stringify(d.consumos), compras: JSON.stringify(d.compras), segundaCambia: segunda.changed,
              },
              {
                vacia: JSON.stringify(despensaVacia()), vaciaCambia: true, changed: true, version: 1, items: 1,
                gramos: 150, zona: "despensa", conId: true, menu: "m1", consumos: "{}", compras: "{}", segundaCambia: false,
              }
            );
          },
        },
      ],
    },
    {
      // Añadido en octubre de 2026 con tres mejoras de la despensa (logica/despensa.js): la fecha de la
      // última vez que se tocó cada cosa (para el futuro aviso F2), el aviso de «queda poco» con la
      // ración media de los platos del usuario, y la lista de limpieza de debajo del fregadero. Usa el
      // mismo escenarioDespensa() que el grupo anterior (pollo: 150 g en «Pollo» y 100 g en el bocadillo;
      // pan: 60 g en la tostada y 80 g en el bocadillo).
      grupo: "Despensa: queda poco, limpieza y fechas",
      casos: [
        {
          nombre: "Fecha de cambio: se pone a lo nuevo y a lo que cambió; lo que no cambió conserva la suya",
          ejecutar: () => {
            const antes = conItems([
              { id: "a", foodId: "f_pollo", zona: "nevera", gramos: 100, actualizado: "2026-10-01" },
              { id: "b", foodId: "f_arroz", zona: "despensa", gramos: 200, actualizado: "2026-10-01" },
            ]);
            const despues = conItems([
              { id: "a", foodId: "f_pollo", zona: "nevera", gramos: 50, actualizado: "2026-10-01" },
              { id: "b", foodId: "f_arroz", zona: "despensa", gramos: 200, actualizado: "2026-10-01" },
              { id: "c", foodId: "f_pan", zona: "despensa", gramos: 300 },
            ]);
            const sellada = sellarCambios(antes, despues, HOY);
            const movido = sellarCambios(despues, editarItem(despues, "b", { zona: "congelador" }), HOY);
            return comparar(
              { fechas: sellada.items.map((i) => `${i.id}:${i.actualizado}`).join(","), alMover: movido.items.find((i) => i.id === "b").actualizado },
              { fechas: `a:${HOY},b:2026-10-01,c:${HOY}`, alMover: HOY }
            );
          },
        },
        {
          nombre: "Migración: lista de limpieza vacía y la fecha de hoy a lo que no tenía; una segunda pasada no cambia nada",
          ejecutar: () => {
            const { despensa: d, changed } = migrarDespensa({
              items: [
                { id: "a", foodId: "f_x", zona: "nevera", gramos: 100 },
                { id: "b", foodId: "f_y", zona: "nevera", gramos: 50, actualizado: "2026-10-01" },
              ],
            }, HOY);
            const segunda = migrarDespensa(JSON.parse(JSON.stringify(d)), "2026-12-31");
            return comparar(
              { changed, a: d.items[0].actualizado, b: d.items[1].actualizado, limpieza: JSON.stringify(d.limpieza), segundaCambia: segunda.changed },
              { changed: true, a: HOY, b: "2026-10-01", limpieza: "[]", segundaCambia: false }
            );
          },
        },
        {
          nombre: "Ración media: la de los platos del usuario y, si no la usa ninguno, la de su carpeta",
          ejecutar: () => {
            const { data } = escenarioDespensa();
            const conExtra = { ...data, foods: [...data.foods, { id: "f_nueces", name: "Nueces", categoria: "frutos_secos" }, { id: "f_raro", name: "Raro" }] };
            // Pollo: (150 + 100) / 2 = 125. Pan: (60 + 80) / 2 = 70. Arroz: 80. Nueces: sin platos,
            // 30 g de su carpeta. Raro: sin platos ni carpeta, sin mínimo.
            return comparar(
              { pollo: racionMedia("f_pollo", conExtra), pan: racionMedia("f_pan", conExtra), arroz: racionMedia("f_arroz", conExtra), nueces: racionMedia("f_nueces", conExtra), raro: racionMedia("f_raro", conExtra) },
              { pollo: 125, pan: 70, arroz: 80, nueces: 30, raro: null }
            );
          },
        },
        {
          nombre: "Queda poco: menos de una ración es «poco», nada es «acabado» y las zonas se suman",
          ejecutar: () => {
            const { data } = escenarioDespensa();
            const d = conItems([
              { id: "1", foodId: "f_pollo", zona: "nevera", gramos: 60 },
              { id: "2", foodId: "f_pollo", zona: "congelador", gramos: 40 },
              { id: "3", foodId: "f_arroz", zona: "despensa", gramos: 200 },
              { id: "4", foodId: "f_pan", zona: "despensa", gramos: 0 },
              { id: "5", foodId: "f_tomate", zona: "nevera", tengo: false },
              { id: "6", foodId: "f_manzana", zona: "nevera", tengo: true },
              { id: "7", foodId: "f_queso", zona: "nevera", gramos: 30 },
            ]);
            // Pollo: 60 + 40 = 100 < 125 → poco. Arroz: 200 ≥ 80. Pan: 0 → acabado. Tomate: se acabó.
            // Manzana: queda. Queso: 30, justo una ración, da para una vez.
            const alertas = alertasStock(d, data);
            const pollo = alertas.find((a) => a.foodId === "f_pollo") || {};
            return comparar(
              { lista: alertas.map((a) => `${a.nombre}:${a.estado}`).join(","), polloGramos: pollo.gramos, polloRacion: pollo.racion, polloZonas: (pollo.zonas || []).join(",") },
              { lista: "Pan:acabado,Pechuga de pollo:poco,Tomate:acabado", polloGramos: 100, polloRacion: 125, polloZonas: "nevera,congelador" }
            );
          },
        },
        {
          nombre: "Limpieza: añadir sin repetir, tachar, volver a apuntar lo comprado, quitar y vaciar lo comprado",
          ejecutar: () => {
            let d = anadirLimpieza(despensaVacia(), "  Lavavajillas ");
            d = anadirLimpieza(d, "lavavajillas");
            d = anadirLimpieza(d, "Lejía");
            const lavavajillas = d.limpieza[0].id;
            d = alternarLimpieza(d, lavavajillas);
            const tachado = d.limpieza[0].comprado;
            d = anadirLimpieza(d, "LAVAVAJILLAS");
            const otraVezPendiente = !d.limpieza[0].comprado;
            d = alternarLimpieza(d, lavavajillas);
            const sinComprado = quitarLimpiezaComprada(d);
            const vacia = quitarLimpieza(sinComprado, sinComprado.limpieza[0].id);
            return comparar(
              { nombres: d.limpieza.map((c) => c.nombre).join(","), tachado, otraVezPendiente, trasVaciar: sinComprado.limpieza.map((c) => c.nombre).join(","), alFinal: vacia.limpieza.length, enBlanco: anadirLimpieza(despensaVacia(), "   ").limpieza.length },
              { nombres: "Lavavajillas,Lejía", tachado: true, otraVezPendiente: true, trasVaciar: "Lejía", alFinal: 0, enBlanco: 0 }
            );
          },
        },
      ],
    },
    {
      // Añadido en octubre de 2026 con la Fase B de la despensa (la nevera dibujada, logica/nevera.js):
      // dónde va cada alimento y con qué dibujo. Los nombres son los del catálogo base (FOODS_SEED) o
      // casos típicos escritos a mano; lo esperado es lo que haría cualquiera al guardar la compra.
      grupo: "Colocación en la nevera",
      casos: [
        {
          nombre: "Bebidas por el nombre: la leche y el gazpacho sí; un queso de leche o el tomate frito, no",
          ejecutar: () => comparar(
            { leche: esBebida("Leche entera"), gazpacho: esBebida("Gazpacho"), cafe: esBebida("Café con leche (taza 200 ml)"), queso: esBebida("Queso de leche cruda"), tomateFrito: esBebida("Tomate frito") },
            { leche: true, gazpacho: true, cafe: true, queso: false, tomateFrito: false }
          ),
        },
        {
          nombre: "Nevera: bebidas y huevos a la puerta, lácteos, carne y embutido en sus baldas, fruta y verdura al cajón",
          ejecutar: () => {
            const f = (id) => FOODS_SEED.find((x) => x.id === id);
            const leche = { id: "x", name: "Leche semidesnatada", categoria: "lacteos" };
            return comparar(
              {
                leche: huecoDe(leche, "nevera"), huevo: huecoDe(f("f_huevo"), "nevera"), yogur: huecoDe(f("f_yogur_prot"), "nevera"),
                pollo: huecoDe(f("f_pechuga_pollo"), "nevera"), salmon: huecoDe(f("f_salmon"), "nevera"), pavo: huecoDe(f("f_pavo"), "nevera"),
                tomate: huecoDe(f("f_tomate"), "nevera"), manzana: huecoDe(f("f_manzana"), "nevera"), gnocchi: huecoDe(f("f_gnocchi"), "nevera"),
              },
              { leche: "puerta", huevo: "puerta", yogur: "lacteos", pollo: "carne", salmon: "carne", pavo: "embutido", tomate: "frutaVerdura", manzana: "frutaVerdura", gnocchi: "otros" }
            );
          },
        },
        {
          nombre: "Despensa y congelador: cada cosa en su estante o cajón",
          ejecutar: () => {
            const f = (id) => FOODS_SEED.find((x) => x.id === id);
            return comparar(
              {
                arroz: huecoDe(f("f_arroz_basmati"), "despensa"), garbanzos: huecoDe(f("f_garbanzos_cocidos"), "despensa"), atun: huecoDe(f("f_atun"), "despensa"),
                aceite: huecoDe(f("f_aove"), "despensa"), pan: huecoDe(f("f_pan_molde"), "despensa"), patata: huecoDe(f("f_patata"), "despensa"),
                manzana: huecoDe(f("f_manzana"), "despensa"),
                polloCongelado: huecoDe(f("f_pechuga_pollo"), "congelador"), fresas: huecoDe(f("f_fresas"), "congelador"), panCongelado: huecoDe(f("f_pan_molde"), "congelador"),
                sinAlimento: huecoDe(null, "nevera"),
              },
              { arroz: "cereales", garbanzos: "conservas", atun: "conservas", aceite: "aceites", pan: "pan", patata: "pan", manzana: "frutero", polloCongelado: "carne", fresas: "frutaVerdura", panCongelado: "otros", sinAlimento: "otros" }
            );
          },
        },
        {
          nombre: "Dibujo de cada alimento: por el nombre (con o sin tildes) y, si no dice nada, por su carpeta",
          ejecutar: () => {
            const f = (id) => FOODS_SEED.find((x) => x.id === id);
            return comparar(
              {
                platano: formaDe(f("f_platano")), sinTilde: formaDe({ name: "platano maduro", categoria: "frutas" }), sardinas: formaDe(f("f_sardinas")),
                panBrioche: formaDe(f("f_pan_brioche")), ensalada: formaDe(f("f_ensalada")), pera: formaDe(f("f_pera")), pavo: formaDe(f("f_pavo")),
                patatasFritas: formaDe({ name: "Patatas fritas", categoria: "snacks_procesados" }), raro: formaDe({ name: "Cosa rara", categoria: "nada" }), sinAlimento: formaDe(null),
              },
              { platano: "platano", sinTilde: "platano", sardinas: "lata", panBrioche: "pan", ensalada: "lechuga", pera: "fruta", pavo: "fiambre", patatasFritas: "snack", raro: "generico", sinAlimento: "generico" }
            );
          },
        },
        {
          nombre: "Repartir en huecos: en orden, con las baldas vacías que siempre se pintan y «otros» solo si hace falta",
          ejecutar: () => {
            const foods = FOODS_SEED;
            const items = [
              { id: "1", foodId: "f_yogur_prot", zona: "nevera", gramos: 500 },
              { id: "2", foodId: "f_huevo", zona: "nevera", gramos: 360 },
              { id: "3", foodId: "f_queso_cottage", zona: "nevera", gramos: 200 },
              { id: "4", foodId: "f_arroz_basmati", zona: "despensa", gramos: 1000 },
            ];
            const nevera = repartirEnHuecos(items, foods, "nevera");
            const conOtros = repartirEnHuecos([...items, { id: "5", foodId: "f_gnocchi", zona: "nevera", gramos: 400 }], foods, "nevera");
            return comparar(
              {
                huecos: nevera.map((h) => h.clave).join(","),
                lacteos: nevera.find((h) => h.clave === "lacteos").entradas.map((e) => e.item.id).join(","),
                puerta: nevera.find((h) => h.clave === "puerta").entradas.map((e) => e.forma).join(","),
                conOtros: conOtros.map((h) => h.clave).join(","),
                despensa: repartirEnHuecos(items, foods, "despensa").map((h) => `${h.clave}:${h.entradas.length}`).join(","),
                conFruta: repartirEnHuecos([...items, { id: "6", foodId: "f_pera", zona: "despensa", tengo: false }], foods, "despensa").map((h) => `${h.clave}:${h.entradas.length}`).join(","),
              },
              {
                huecos: "puerta,lacteos,carne,embutido,frutaVerdura", lacteos: "3,1", puerta: "huevos",
                conOtros: "puerta,lacteos,carne,embutido,otros,frutaVerdura", despensa: "cereales:1,conservas:0,aceites:0,pan:0",
                conFruta: "cereales:1,conservas:0,aceites:0,pan:0,frutero:1",
              }
            );
          },
        },
        {
          // Estética de la cocina (26-oct-2026): los 43 alimentos de la semilla llevan dibujo propio; los
          // del usuario, no (siguen con su emoji). Si el usuario cambió el emoji de uno de la semilla, se
          // respeta el suyo; si lo borró, vuelve el dibujo.
          nombre: "Dibujo propio: todos los de la semilla, ninguno de los del usuario, y el emoji cambiado a mano manda",
          ejecutar: () => {
            const f = (id) => FOODS_SEED.find((x) => x.id === id);
            const conDibujo = FOODS_SEED.filter((x) => dibujoPropio(x, FOODS_SEED) === x.id).length;
            const items = [{ id: "1", foodId: "f_huevo", zona: "nevera", gramos: 360 }, { id: "2", foodId: "f_mio", zona: "nevera", gramos: 100 }];
            const foods = [...FOODS_SEED, { id: "f_mio", name: "Kéfir de cabra", categoria: "lacteos", emoji: "🐐" }];
            const puerta = repartirEnHuecos(items, foods, "nevera", FOODS_SEED).find((h) => h.clave === "puerta");
            return comparar(
              {
                conDibujo, total: FOODS_SEED.length,
                propio: dibujoPropio({ id: "f_mio", name: "Mi tarta", categoria: "snacks_procesados" }, FOODS_SEED),
                emojiCambiado: dibujoPropio({ ...f("f_salmon"), emoji: "🐡" }, FOODS_SEED),
                emojiBorrado: dibujoPropio({ ...f("f_salmon"), emoji: "" }, FOODS_SEED),
                sinSemilla: dibujoPropio(f("f_salmon")),
                enLaPuerta: puerta.entradas.map((e) => `${e.item.foodId}:${e.dibujo}`).join(","),
              },
              {
                conDibujo: 43, total: 43, propio: null, emojiCambiado: null, emojiBorrado: "f_salmon", sinSemilla: null,
                enLaPuerta: "f_huevo:f_huevo,f_mio:null",
              }
            );
          },
        },
        {
          // Decisión de Pablo (dic-2026): cada fruta se ve donde se ha puesto. Antes, el frutero enseñaba también la de la nevera.
          nombre: "Frutero: la fruta que se ha puesto en él y queda, sin la de la nevera ni la congelada, como mucho 5",
          ejecutar: () => {
            const items = [
              { id: "1", foodId: "f_manzana", zona: "nevera", tengo: true },
              { id: "2", foodId: "f_manzana", zona: "despensa", tengo: true },
              { id: "3", foodId: "f_fresas", zona: "congelador", gramos: 300 },
              { id: "4", foodId: "f_pera", zona: "nevera", tengo: false },
              { id: "5", foodId: "f_platano", zona: "despensa", gramos: 400 },
              { id: "6", foodId: "f_tomate", zona: "nevera", tengo: true },
              { id: "7", foodId: "f_uvas", zona: "despensa", gramos: 0 },
              { id: "8", foodId: "f_naranja", zona: "nevera", tengo: true },
              { id: "9", foodId: "f_arroz_basmati", zona: "despensa", gramos: 500 },
            ];
            const muchas = ["f_manzana", "f_platano", "f_naranja", "f_pera", "f_fresas", "f_uvas"].map((id, i) => ({ id: String(i), foodId: id, zona: "despensa", tengo: true }));
            return comparar(
              {
                frutas: frutasDelFrutero(items, FOODS_SEED, FOODS_SEED).map((e) => e.food.id).join(","),
                dibujo: frutasDelFrutero(items, FOODS_SEED, FOODS_SEED)[0].dibujo,
                cuantas: frutasDelFrutero(muchas, FOODS_SEED, FOODS_SEED).length,
                vacio: frutasDelFrutero([], FOODS_SEED, FOODS_SEED).length,
              },
              { frutas: "f_manzana,f_platano", dibujo: "f_manzana", cuantas: 5, vacio: 0 }
            );
          },
        },
        {
          nombre: "Dónde se puede poner cada cosa: la fruta, en el frutero o la nevera; la que ya está congelada no pierde su sitio",
          ejecutar: () => {
            const [uvas, arroz] = ["f_uvas", "f_arroz_basmati"].map((id) => FOODS_SEED.find((x) => x.id === id));
            const nombres = (food, actual) => zonasDe(food, actual).map((z) => nombreDeZona(food, z)).join(",");
            return comparar(
              { uvas: nombres(uvas), uvasEnNevera: nombres(uvas, "nevera"), uvasCongeladas: nombres(uvas, "congelador"), arroz: nombres(arroz), sinAlimento: nombres(null, "despensa") },
              {
                uvas: "frutero,nevera", uvasEnNevera: "frutero,nevera", uvasCongeladas: "frutero,nevera,congelador",
                arroz: "despensa,nevera,congelador", sinAlimento: "despensa,nevera,congelador",
              }
            );
          },
        },
      ],
    },
    grupoNavegacion(mod),
    grupoEntrenoBiblioteca(),
    grupoEntrenoNombres(),
    grupoEntrenoCalculos(),
    grupoEntrenoSesion(),
    grupoEntrenoAlmacen(),
    grupoInformes(),
    grupoAvisoActividad(),
    grupoComidaReal(),
    grupoImportar(),
    grupoCuerpoDiario(),
    grupoCuerpoSeries(),
    grupoCuerpoInformes(),
    grupoMapaCorporal(),
    grupoGimnasio(),
    grupoBuzonAvisos(),
    grupoConsentimientos(),
    grupoEntornoFirebase(),
    grupoFotosIA(),
    grupoZip(),
    grupoExportacion(),
    grupoXlsx(),
    grupoVersiones(carga),
    grupoTamanoDatos(),
    ...gruposRegistroErrores(),
    ...gruposLibrerias(),
    ...gruposPropiedadesMigraciones(),
    ...gruposDecisiones(),
    ...gruposNoLaHice(),
    ...gruposFechaDelMenu(),
    ...gruposSuenoPasos(),
    ...gruposPeriodoNube(),
    ...gruposEntrenoPlan(),
    ...gruposSeriesCalentamiento(),
    ...gruposIdiomas(),
    ...gruposBorrarAlimento(),
    ...gruposSincronizacion(),
    ...gruposSincronizacionDatos(),
    ...gruposSincronizacionApp(),
    ...gruposGruposCatalogo(),
    ...gruposEntrenoSincro(),
    ...gruposMenusDespensaSincro(),
    ...gruposComidasMeses(),
  ];
}

// ---------- Fotos para la IA (auditoría de noviembre de 2026, etapa 3: R14) ----------
// Medidas a las que se reduce una foto antes de mandarla a Gemini (ui/comun/reducir-foto.js). Que la foto reducida no
// lleve los datos ocultos del móvil (EXIF) y salga derecha se comprueba a mano en el navegador: necesita un <canvas>.
// Cuentas a mano: 1600 / 4000 = 0,4 → 3000 × 0,4 = 1200; 1600 / 4032 = 0,39683 → 3024 × 0,39683 = 1200,0.
function grupoFotosIA() {
  const medidas = (a, b) => {
    const m = medidasReducidas(a, b);
    return m ? `${m.ancho}x${m.alto}` : null;
  };
  return {
    grupo: "Fotos para la IA: más pequeñas y sin datos ocultos",
    casos: [
      {
        nombre: "El lado largo se queda en 1600 px, con la misma proporción, en horizontal y en vertical",
        ejecutar: () => comparar(
          {
            lado: LADO_MAXIMO_FOTO,
            horizontal: medidas(4000, 3000), vertical: medidas(3000, 4000),
            movil12mpx: medidas(4032, 3024), cuadrada: medidas(3000, 3000),
            // 1600 / 4000 = 0,4 → 1 × 0,4 = 0,4, que redondea a 0: como mínimo 1 px.
            tira: medidas(4000, 1),
          },
          { lado: 1600, horizontal: "1600x1200", vertical: "1200x1600", movil12mpx: "1600x1200", cuadrada: "1600x1600", tira: "1600x1" }
        ),
      },
      {
        nombre: "Una foto ya pequeña no se amplía; medidas imposibles no dan medidas",
        ejecutar: () => comparar(
          {
            pequena: medidas(1000, 800), justa: medidas(1600, 900),
            cero: medidas(0, 100), negativa: medidas(-5, 100), sinNumero: medidas(NaN, 100), sinAlto: medidas(100),
          },
          { pequena: "1000x800", justa: "1600x900", cero: null, negativa: null, sinNumero: null, sinAlto: null }
        ),
      },
    ],
  };
}

// Fecha fija para los casos de la despensa (los consumos se guardan por fecha).
const HOY = "2026-10-15";

function conItems(items) {
  return { ...despensaVacia(), items };
}

// Escenario de la despensa. Necesidades de cada comida (gramos ya con sus raciones):
// - m0 · S1 lunes Comida: Pollo 150 + Arroz 80 + Tomate (verdura con alimento, sin cantidad).
// - m1 · S1 lunes Cena: Bocadillo de pollo × 1,5 → Pan 120 + Pollo 150.
// - m2 · S1 martes Desayuno: Tostada con queso → Pan 60 + Queso 30 + Manzana (fruta, sin cantidad).
// - m3 · S1 martes Comida: Pollo × 2 = 300 + Arroz × 0,5 = 40 + Lechuga (verdura sin alimento).
// - m4 · S2 lunes Comida: Pollo 150 + Arroz 80 + Tomate.
// Semana 1: pollo 600, arroz 120, pan 180, queso 30. Ciclo completo: pollo 750, arroz 200.
function escenarioDespensa() {
  const data = {
    foods: [
      { id: "f_pollo", name: "Pechuga de pollo", categoria: "proteinas", kcal: 165, prot: 31, fat: 3.6, carb: 0 },
      { id: "f_arroz", name: "Arroz", categoria: "carbohidratos", kcal: 353, prot: 8, fat: 1, carb: 78 },
      { id: "f_pan", name: "Pan", categoria: "panes", kcal: 265, prot: 9, fat: 3.5, carb: 48 },
      { id: "f_queso", name: "Queso", categoria: "lacteos", kcal: 285, prot: 21, fat: 21, carb: 1 },
      { id: "f_tomate", name: "Tomate", categoria: "vegetales", kcal: 18, prot: 0.9, fat: 0.2, carb: 3.9 },
      { id: "f_manzana", name: "Manzana", categoria: "frutas", kcal: 52, prot: 0.3, fat: 0.2, carb: 14 },
    ],
    ingredients: [
      { id: "ing_pollo", name: "Pollo", category: "proteina", foodId: "f_pollo", gramos: 150 },
      { id: "ing_arroz", name: "Arroz", category: "carbo", foodId: "f_arroz", gramos: 80 },
      { id: "ing_tomate", name: "Tomate", category: "verdura", foodId: "f_tomate", gramos: 150 },
      { id: "ing_lechuga", name: "Lechuga", category: "verdura" },
      {
        id: "ing_tostada", name: "Tostada con queso", category: "desayuno",
        composicion: [{ id: "c1", foodId: "f_pan", gramos: 60 }, { id: "c2", foodId: "f_queso", gramos: 30 }, { id: "c3", foodId: "f_manzana", gramos: 150 }],
      },
      {
        id: "ing_bocadillo", name: "Bocadillo de pollo", category: "cerrado",
        composicion: [{ id: "c4", foodId: "f_pan", gramos: 80 }, { id: "c5", foodId: "f_pollo", gramos: 100 }],
      },
    ],
  };
  const menu = [
    { id: "m0", week: 1, day: "Lunes", mealType: "Comida", protein: "Pollo", carbo: "Arroz", verdura: "Tomate", raciones: {} },
    { id: "m1", week: 1, day: "Lunes", mealType: "Cena", closedDish: "Bocadillo de pollo", raciones: { closedDish: 1.5 } },
    { id: "m2", week: 1, day: "Martes", mealType: "Desayuno", item: "Tostada con queso", raciones: {} },
    { id: "m3", week: 1, day: "Martes", mealType: "Comida", protein: "Pollo", carbo: "Arroz", verdura: "Lechuga", raciones: { protein: 2, carbo: 0.5 } },
    { id: "m4", week: 2, day: "Lunes", mealType: "Comida", protein: "Pollo", carbo: "Arroz", verdura: "Tomate", raciones: {} },
  ];
  return { data, menu };
}

// Datos + menú de ejemplo mínimos y fijos, reutilizados por los casos de la lista de la compra.
function escenarioListaCompra() {
  const data = {
    foods: [
      { id: "f_pollo", name: "Pechuga de pollo", kcal: 165, prot: 31, fat: 3.6, carb: 0 },
      { id: "f_arroz", name: "Arroz", kcal: 130, prot: 2.7, fat: 0.3, carb: 28 },
      { id: "f_pan", name: "Pan de hamburguesa", kcal: 280, prot: 9, fat: 4, carb: 50 },
      { id: "f_carne_ternera", name: "Carne de ternera", kcal: 250, prot: 26, fat: 15, carb: 0 },
      { id: "f_queso", name: "Queso", kcal: 350, prot: 25, fat: 27, carb: 2 },
    ],
    ingredients: [
      { id: "ing_pollo", name: "Pollo (carne)", category: "proteina", foodId: "f_pollo", gramos: 150 },
      { id: "ing_arroz", name: "Arroz", category: "carbo", foodId: "f_arroz", gramos: 80 },
      {
        id: "ing_hamburguesa", name: "Hamburguesa completa con pan", category: "cerrado",
        composicion: [
          { id: "c1", foodId: "f_pan", gramos: 80 },
          { id: "c2", foodId: "f_carne_ternera", gramos: 150 },
          { id: "c3", foodId: "f_queso", gramos: 30 },
        ],
      },
    ],
  };
  const menu = [
    { id: "m1", week: 1, day: "Lunes", mealType: "Comida", protein: "Pollo (carne)", carbo: "Arroz", verdura: "Ensalada", raciones: {} },
    { id: "m2", week: 1, day: "Martes", mealType: "Cena", closedDish: "Hamburguesa completa con pan", raciones: {} },
    { id: "m3", week: 2, day: "Lunes", mealType: "Comida", protein: "Pollo (carne)", carbo: "Arroz", verdura: "Ensalada", raciones: { protein: 2 } },
  ];
  return { data, menu };
}

// Alimento A: alto en sal (6 g/100g). Alimento B: rico en fibra (30 g/100g) y con todos los
// campos rellenados. Alimento C (opcional, por defecto no se usa): sin sal/azúcares/fibra
// registrados en el catálogo, para probar el aviso de dato incompleto. Todos los ingredientes
// llevan 100 g de base, así que a 1 ración el factor de escalado es exactamente 1 — los valores
// de cada comida son directamente los del alimento por 100 g, sin necesidad de calcular a mano.
function escenarioNutrientesSalud({ azucaresAltoEnSal, carboSinDatos } = {}) {
  const data = {
    foods: [
      { id: "f_altoensal", name: "Alto en sal", kcal: 100, prot: 5, fat: 2, carb: 10, sal: 6, azucares: azucaresAltoEnSal ?? 2, fibra: 1 },
      { id: "f_ricoenfibra", name: "Rico en fibra", kcal: 200, prot: 10, fat: 5, carb: 20, sal: 0.1, azucares: 1, fibra: 30 },
      { id: "f_sindatos", name: "Sin datos de sal, azúcares y fibra", kcal: 150, prot: 8, fat: 3, carb: 15 },
    ],
    ingredients: [
      { id: "ing_altoensal", name: "Alto en sal", category: "proteina", foodId: "f_altoensal", gramos: 100 },
      { id: "ing_ricoenfibra", name: "Rico en fibra", category: "carbo", foodId: "f_ricoenfibra", gramos: 100 },
      { id: "ing_sindatos", name: "Sin datos", category: "carbo", foodId: "f_sindatos", gramos: 100 },
    ],
  };
  const carbo = carboSinDatos ? "Sin datos" : "Rico en fibra";
  const menu = DAYS.map((day) => ({
    id: `m_${day}`, week: 1, day, mealType: "Comida",
    protein: "Alto en sal", carbo, verdura: null, garbanzos: false, raciones: {},
  }));
  return { data, menu };
}

// ---------- Navegación por áreas (octubre de 2026) ----------
// La descripción de ui/marco/navegacion.js se escribe a mano (ver su cabecera), así que estas pruebas
// son lo que evita que una pantalla nueva se quede sin área, sin pestaña y sin entrada en el menú.

// Prefijos de las claves de i18n creadas para la navegación por áreas y el módulo de entreno (anexo B
// del plan): todas deben existir en los cinco idiomas, porque en pantalla una que falte no se nota. También las de
// «Antes de empezar» (consentimientos y edad mínima, etapa 2 de la auditoría) y las de la política de privacidad: un
// texto legal que cae al español en otro idioma no informa a quien consiente.
const PREFIJOS_NUEVOS = [
  "area.", "barra.", "header.tuEntreno", "header.tuCuerpo", "header.tuCuenta", "entreno.", "musculo.", "equipo.",
  "tipoEjercicio.", "tipoSerie.", "cuerpo.", "feedback.ejercicio", "fitdraft.", "antesDeEmpezar.",
  "perfilView.anioFueraDeRango", "ajustes.privacidad.", "privacidad.", "foto.", "premiumView.pendiente",
  "premiumView.avisoMetodos", "exportacion.", "avisoPolitica.",
];

function clavesSinTraducir(claves) {
  const faltan = [];
  claves.forEach((clave) => {
    IDIOMAS_DISPONIBLES.forEach(({ key }) => { if (!tieneTraduccion(key, clave)) faltan.push(`${key}:${clave}`); });
  });
  return faltan;
}

function grupoNavegacion(mod) {
  const { AREAS, COMUNES, areaDe, pestanaDe, DESTINOS } = mod;
  const pestanas = AREAS.flatMap((a) => a.pestanas);
  return {
    grupo: "Navegación por áreas",
    casos: [
      {
        nombre: "Todo destino está en una pestaña, en el menú de un área o en la zona común",
        ejecutar: () => {
          const huerfanos = DESTINOS.filter((d) =>
            !pestanas.some((p) => p.incluye.includes(d)) &&
            !AREAS.some((a) => a.menu.some((m) => m.destino === d)) &&
            !COMUNES.some((c) => c.destino === d));
          return comparar({ huerfanos: huerfanos.join(", ") }, { huerfanos: "" });
        },
      },
      {
        nombre: "Todo destino de pestañas, menús y zona común existe en PANTALLAS",
        ejecutar: () => {
          const usados = [
            ...pestanas.flatMap((p) => [p.destino, ...p.incluye]),
            ...AREAS.flatMap((a) => a.menu.map((m) => m.destino)),
            ...COMUNES.map((c) => c.destino),
          ];
          const inexistentes = [...new Set(usados.filter((d) => !DESTINOS.includes(d)))];
          return comparar({ inexistentes: inexistentes.join(", ") }, { inexistentes: "" });
        },
      },
      {
        nombre: "areaDe y pestanaDe de algunos destinos conocidos",
        ejecutar: () => comparar(
          {
            proteina: areaDe("proteina"), pestanaProteina: pestanaDe("proteina"), ajustes: areaDe("ajustes"),
            peso: areaDe("perfil-peso"), cocinaVitro: pestanaDe("cocinar-desde-cocina"),
          },
          { proteina: "fooddraft", pestanaProteina: "comidas", ajustes: null, peso: "cuerpo", cocinaVitro: "despensa" }
        ),
      },
      {
        nombre: "Ningún destino aparece en dos pestañas",
        ejecutar: () => {
          const vistos = {};
          const repetidos = [];
          pestanas.forEach((p) => p.incluye.forEach((d) => { if (vistos[d]) repetidos.push(d); vistos[d] = true; }));
          return comparar({ repetidos: repetidos.join(", ") }, { repetidos: "" });
        },
      },
      {
        nombre: "La raíz de cada pestaña está en su propio «incluye»",
        ejecutar: () => {
          const mal = pestanas.filter((p) => !p.incluye.includes(p.destino)).map((p) => p.clave);
          return comparar({ mal: mal.join(", ") }, { mal: "" });
        },
      },
      {
        nombre: "Traducciones completas de lo nuevo (navegación y prefijos nuevos, cinco idiomas)",
        ejecutar: () => {
          const deNavegacion = [
            ...AREAS.flatMap((a) => [a.etiqueta, a.titulo, ...a.pestanas.map((p) => p.etiqueta), ...a.menu.map((m) => m.etiqueta)]),
            ...COMUNES.flatMap((c) => [c.etiqueta, c.etiquetaPremium].filter(Boolean)),
            "header.tuCuenta",
          ];
          const porPrefijo = clavesDeIdioma("es").filter((k) => PREFIJOS_NUEVOS.some((p) => k.startsWith(p)));
          const faltan = clavesSinTraducir([...new Set([...deNavegacion, ...porPrefijo])]);
          return comparar({ faltan: faltan.join(", ") }, { faltan: "" });
        },
      },
    ],
  };
}

// ---------- Entreno (octubre de 2026) ----------
// Valores esperados calculados a mano a partir del anexo A del plan (local/ideas/gimnasio/04-plan-de-ejecucion.md).

// Nombres mínimos para probar la búsqueda sin depender del módulo de nombres; el resto cae a su id con
// espacios («ex press banca barra»), que no contiene ninguna de las palabras buscadas aquí salvo donde se
// espera.
const NOMBRES_PRUEBA = {
  ex_jalon_pecho: "Jalón al pecho (polea)",
  ex_jalon_estrecho: "Jalón con agarre estrecho",
  ex_press_inclinado_barra: "Press inclinado con barra",
  ex_press_inclinado_mancuernas: "Press inclinado con mancuernas",
  ex_curl_inclinado: "Curl inclinado con mancuernas",
};
const nombrePrueba = (e) => NOMBRES_PRUEBA[e.id] || e.nombre || e.id.replace(/_/g, " ");

function grupoEntrenoBiblioteca() {
  const lista = listaEjercicios(null);
  const ids = (r) => r.map((e) => e.id).sort().join(",");
  return {
    grupo: "Entreno: biblioteca",
    casos: [
      {
        nombre: "80 ejercicios semilla con ids únicos que empiezan por ex_",
        ejecutar: () => comparar(
          { total: EJERCICIOS_SEMILLA.length, unicos: new Set(EJERCICIOS_SEMILLA.map((e) => e.id)).size, malos: EJERCICIOS_SEMILLA.filter((e) => !e.id.startsWith("ex_")).length },
          { total: 80, unicos: 80, malos: 0 }
        ),
      },
      {
        nombre: "Todo tipo, músculo, secundario y equipo pertenece a su lista",
        ejecutar: () => {
          const malos = EJERCICIOS_SEMILLA.filter((e) =>
            !TIPOS_EJERCICIO.includes(e.tipo) || !GRUPOS_MUSCULARES.includes(e.musculo) || !EQUIPOS.includes(e.equipo) ||
            e.secundarios.some((m) => !GRUPOS_MUSCULARES.includes(m) || m === "cardio")).map((e) => e.id);
          return comparar({ malos: malos.join(",") }, { malos: "" });
        },
      },
      {
        nombre: "camposDeTipo de asistido y de distancia + duración",
        ejecutar: () => comparar(
          { asistido: camposDeTipo("asistido_reps").join(","), distancia: camposDeTipo("distancia_duracion").join(","), reps: camposDeTipo("reps").join(",") },
          { asistido: "kg,reps", distancia: "km,seg", reps: "reps" }
        ),
      },
      {
        nombre: "Búsqueda: sin tilde, por prefijos, con una errata y sin resultados",
        ejecutar: () => comparar(
          {
            jalon: buscarEjercicios(lista, "jalon", nombrePrueba).some((e) => e.id === "ex_jalon_pecho"),
            pressInclin: ids(buscarEjercicios(lista, "press inclin", nombrePrueba)),
            errata: buscarEjercicios(lista, "jalon pexho", nombrePrueba).map((e) => e.id)[0],
            nada: buscarEjercicios(lista, "xyz", nombrePrueba).length,
          },
          { jalon: true, pressInclin: "ex_press_inclinado_barra,ex_press_inclinado_mancuernas", errata: "ex_jalon_pecho", nada: 0 }
        ),
      },
      {
        nombre: "Filtro por músculo principal: bíceps devuelve 6",
        ejecutar: () => comparar({ n: buscarEjercicios(lista, "", nombrePrueba, { musculo: "biceps" }).length }, { n: 6 }),
      },
      {
        nombre: "posibleDuplicado(«Jalon al pecho») avisa del jalón de la biblioteca",
        ejecutar: () => {
          const d = posibleDuplicado("Jalon al pecho", lista, nombrePrueba);
          const n = posibleDuplicado("Remo en mi máquina rara", lista, nombrePrueba);
          return comparar({ duplicado: d && d.id, nuevo: n }, { duplicado: "ex_jalon_pecho", nuevo: null });
        },
      },
      {
        nombre: "listaEjercicios oculta un propio archivado y aplica el favorito de personalizados",
        ejecutar: () => {
          const l = listaEjercicios({
            propios: [
              { id: "exp_1", nombre: "Remo en mi máquina", tipo: "peso_reps", musculo: "espalda_alta", secundarios: [], equipo: "maquina", archivado: false },
              { id: "exp_2", nombre: "Viejo", tipo: "reps", musculo: "pecho", secundarios: [], equipo: "otro", archivado: true },
            ],
            personalizados: { ex_jalon_pecho: { favorito: true, notaFija: "Agarre abierto" } },
          });
          const jalon = l.find((e) => e.id === "ex_jalon_pecho");
          return comparar(
            { total: l.length, propio: l.some((e) => e.id === "exp_1" && e.propio), archivado: l.some((e) => e.id === "exp_2"), favorito: jalon.favorito, nota: jalon.notaFija },
            { total: 81, propio: true, archivado: false, favorito: true, nota: "Agarre abierto" }
          );
        },
      },
    ],
  };
}

function grupoEntrenoNombres() {
  const lista = listaEjercicios(null);
  return {
    grupo: "Entreno: nombres de los ejercicios",
    casos: [
      {
        nombre: "Todo ejercicio de la semilla tiene nombre en los cinco idiomas (y no sobra ninguno)",
        ejecutar: () => {
          const faltan = [];
          IDIOMAS_DISPONIBLES.forEach(({ key }) => EJERCICIOS_SEMILLA.forEach((e) => {
            if (!NOMBRES_EJERCICIOS[key] || !NOMBRES_EJERCICIOS[key][e.id]) faltan.push(`${key}:${e.id}`);
          }));
          const sobran = Object.keys(NOMBRES_EJERCICIOS.es).filter((id) => !EJERCICIOS_SEMILLA.some((e) => e.id === id));
          return comparar({ faltan: faltan.join(","), sobran: sobran.join(",") }, { faltan: "", sobran: "" });
        },
      },
      {
        nombre: "nombreEjercicio: propio, de la semilla en euskera, id inexistente en euskera y desconocido",
        ejecutar: () => comparar(
          {
            propio: nombreEjercicio({ id: "exp_1", nombre: "Remo en mi máquina", propio: true }, "en"),
            eu: nombreEjercicio("ex_plancha", "eu"),
            cae: nombreEjercicio("ex_plancha", "xx"),
            desconocido: nombreEjercicio("ex_no_existe", "eu"),
          },
          { propio: "Remo en mi máquina", eu: "Plantxa", cae: "Plancha", desconocido: "ex_no_existe" }
        ),
      },
      {
        nombre: "Búsqueda con los nombres reales: «press inclin» encuentra los dos press inclinados",
        ejecutar: () => {
          const r = buscarEjercicios(lista, "press inclin", (e) => nombreEjercicio(e, "es")).map((e) => e.id).sort();
          return comparar({ r: r.join(",") }, { r: "ex_press_inclinado_barra,ex_press_inclinado_mancuernas" });
        },
      },
    ],
  };
}

// `ejercicioDe` sintético para los cálculos (no depende de la biblioteca).
const EJERCICIOS_PRUEBA = {
  banca: { tipo: "peso_reps", musculo: "pecho", secundarios: ["triceps", "hombros"] },
  curl: { tipo: "peso_reps", musculo: "biceps", secundarios: ["antebrazos"] },
  cinta: { tipo: "distancia_duracion", musculo: "cardio", secundarios: [] },
};
const ejercicioPrueba = (id) => EJERCICIOS_PRUEBA[id] || null;
const serieP = (tipo, kg, reps, hecha = true, extra = {}) => ({ id: Math.random().toString(36).slice(2), tipo, kg, reps, seg: null, km: null, rir: null, hecha, ...extra });

function grupoEntrenoCalculos() {
  return {
    grupo: "Entreno: cálculos",
    casos: [
      {
        nombre: "1RM estimado (Epley, con RIR) y fiabilidad",
        ejecutar: () => comparar(
          { uno: e1rm(100, 1), cinco: e1rm(100, 5), conRir: e1rm(59, 11, 2), cero: e1rm(60, 0), fiable: e1rmFiable(10, 2), noFiable: e1rmFiable(11, 2) },
          // 100 × (1 + 5/30) = 116,67 → 116,7; 59 × (1 + 13/30) = 84,57 → 84,6.
          { uno: 100, cinco: 116.7, conRir: 84.6, cero: null, fiable: true, noFiable: false }
        ),
      },
      {
        nombre: "Volumen: solo series hechas que no son de calentamiento",
        ejecutar: () => {
          const sesion = { ejercicios: [{ ejercicioId: "banca", series: [serieP("normal", 60, 10), serieP("calentamiento", 40, 10), serieP("normal", 60, 8, false)] }] };
          return comparar({ v: volumenSesion(sesion, ejercicioPrueba, 80) }, { v: 600 });
        },
      },
      {
        // 27-oct-2026. A mano: 20 kg por mancuerna × 10 = 400 kg de volumen; 1RM con 40 kg y 10 reps =
        // 40 × (1 + 10/30) = 53,3; el peso máximo se queda en 20 (lo tecleado). Unilateral 10/8 a 20 kg: volumen
        // 20 × 18 = 360; 1RM con el lado débil (8): 20 × (1 + 8/30) = 25,3; mejor serie 20 × 8 = 160.
        nombre: "×2 con dos mancuernas y series unilaterales: volumen, 1RM y récords",
        ejecutar: () => {
          const conPareja = { tipo: "peso_reps", pareja: true };
          const par = serieP("normal", 20, 10);
          const mPar = mejoresDeEjercicioEnSesion({ series: [par] }, conPareja, 80);
          const lado = { ...serieP("normal", 20, 8), lados: true, repsIzq: 10, repsDer: 8 };
          const mLado = mejoresDeEjercicioEnSesion({ series: [lado] }, "peso_reps", 80);
          // Ejercicio unilateral por naturaleza: una serie sin `lados` cuenta las mismas repeticiones a cada lado.
          const uni = { tipo: "peso_reps", unilateral: true };
          const deFabrica = (id) => EJERCICIOS_SEMILLA.find((e) => e.id === id);
          return comparar(
            {
              volPar: volumenSerie(par, conPareja, 80), volTexto: volumenSerie(par, "peso_reps", 80),
              e1rmPar: mPar.e1rm, pesoMaxPar: mPar.pesoMax, mejorPar: mPar.mejorSerie.valor,
              volLado: volumenSerie(lado, "peso_reps", 80), e1rmLado: mLado.e1rm, mejorLado: mLado.mejorSerie.valor,
              volUniDefecto: volumenSerie(serieP("normal", 10, 12), uni, 80), volUniApagado: volumenSerie({ ...serieP("normal", 10, 12), lados: false }, uni, 80),
              debil: [repsLadoDebil(10, 8), repsLadoDebil(null, 7), repsLadoDebil(null, null)].join(" "),
              bancaMancuernas: !!deFabrica("ex_press_banca_mancuernas").pareja, remoUnaMano: [!!deFabrica("ex_remo_mancuerna").pareja, !!deFabrica("ex_remo_mancuerna").unilateral].join(" "),
              bancaBarra: !!deFabrica("ex_press_banca_barra").pareja,
              indiceViejo: migrarIndice({ version: 1, meses: {}, ejercicios: {}, rutinas: {} }).reconstruir,
            },
            {
              volPar: 400, volTexto: 200, e1rmPar: 53.3, pesoMaxPar: 20, mejorPar: 400,
              volLado: 360, e1rmLado: 25.3, mejorLado: 160, volUniDefecto: 240, volUniApagado: 120,
              debil: "8 7 ", bancaMancuernas: true, remoUnaMano: "false true", bancaBarra: false, indiceViejo: true,
            }
          );
        },
      },
      {
        nombre: "Volumen por tipo: peso corporal, lastre, asistido y duración",
        ejecutar: () => comparar(
          {
            reps: volumenSerie(serieP("normal", null, 10), "reps", 80),
            repsSinPeso: volumenSerie(serieP("normal", null, 10), "reps", null),
            lastre: volumenSerie(serieP("normal", 10, 5), "lastre_reps", 80),
            asistido: volumenSerie(serieP("normal", 30, 8), "asistido_reps", 80),
            asistidoDeMas: volumenSerie(serieP("normal", 100, 8), "asistido_reps", 80),
            duracion: volumenSerie(serieP("normal", null, null, true, { seg: 60 }), "duracion", 80),
          },
          // (80 + 10) × 5 = 450; (80 − 30) × 8 = 400; máx(0, 80 − 100) × 8 = 0.
          { reps: 800, repsSinPeso: 0, lastre: 450, asistido: 400, asistidoDeMas: 0, duracion: 0 }
        ),
      },
      {
        nombre: "duracionEfectiva descuenta las pausas (también una aún abierta)",
        ejecutar: () => {
          const h = (hm) => `2026-10-23T${hm}:00.000Z`;
          const s1 = { inicio: h("10:00"), fin: null, pausas: [{ inicio: h("10:20"), fin: h("10:30") }] };
          const s2 = { ...s1, pausas: [...s1.pausas, { inicio: h("10:50"), fin: null }] };
          return comparar({ una: duracionEfectiva(s1, h("11:00")), dos: duracionEfectiva(s2, h("11:00")) }, { una: 3000, dos: 2400 });
        },
      },
      {
        nombre: "Series por músculo: principal 1, secundarios 0,5, sin calentamiento ni cardio",
        ejecutar: () => {
          const sesion = {
            inicio: "2026-10-23T17:00:00.000Z",
            ejercicios: [
              { ejercicioId: "banca", series: [serieP("normal", 60, 10), serieP("normal", 60, 10), serieP("fallo", 60, 8), serieP("calentamiento", 40, 10)] },
              { ejercicioId: "curl", series: [serieP("normal", 30, 10), serieP("normal", 30, 9)] },
              { ejercicioId: "cinta", series: [serieP("normal", null, null, true, { km: 3, seg: 1200 })] },
            ],
          };
          const r = seriesPorMusculo([sesion], ejercicioPrueba, null, null);
          return comparar({ ...r, cardio: r.cardio ?? 0 }, { pecho: 3, triceps: 1.5, hombros: 1.5, biceps: 2, antebrazos: 1, cardio: 0 });
        },
      },
      {
        nombre: "validarSerie: peso alto con y sin histórico, repeticiones de más y a cero",
        ejecutar: () => {
          const avisos = (v, h) => validarSerie(v, "peso_reps", h).avisos.join(",");
          return comparar(
            {
              a250: avisos({ kg: 250, reps: 5 }, { pesoMax: 100 }), a251: avisos({ kg: 251, reps: 5 }, { pesoMax: 100 }),
              a1005: avisos({ kg: 1005, reps: 5 }, { pesoMax: 100 }), s400: avisos({ kg: 400, reps: 5 }, {}),
              s401: avisos({ kg: 401, reps: 5 }, {}), reps101: avisos({ kg: 60, reps: 101 }, { pesoMax: 100 }),
              reps0: avisos({ kg: 60, reps: 0 }, { pesoMax: 100 }),
            },
            { a250: "", a251: "peso_alto", a1005: "peso_alto", s400: "", s401: "peso_alto", reps101: "reps_altas", reps0: "sin_reps" }
          );
        },
      },
      {
        nombre: "Récords: 62,5 × 6 bate solo el peso máximo; 62,5 × 12 bate también el 1RM",
        ejecutar: () => {
          const previos = { pesoMax: 60, e1rm: 80 };
          const batidos = (reps) => recordsBatidos(previos, mejoresDeEjercicioEnSesion({ series: [serieP("normal", 62.5, reps)] }, "peso_reps", 80)).map((r) => r.clave).join(",");
          // 1RM de 62,5 × 6 = 62,5 × 1,2 = 75 (< 80); de 62,5 × 12 = 62,5 × 1,4 = 87,5 (> 80).
          return comparar({ seis: batidos(6), doce: batidos(12) }, { seis: "pesoMax", doce: "pesoMax,e1rm" });
        },
      },
      {
        nombre: "Récord en vivo: 62,5 × 6 bate el peso máximo; la siguiente, 62,5 × 12, solo el 1RM",
        ejecutar: () => {
          const ej = { series: [serieP("normal", 62.5, 6), serieP("normal", 62.5, 12)] };
          const previos = { pesoMax: { valor: 60 }, e1rm: { valor: 80 } };
          const claves = (i) => recordsEnVivo(ej, ej.series[i].id, "peso_reps", 80, previos).map((r) => r.clave).join(",");
          // La 2.ª no bate el peso máximo (62,5 = 62,5 de la serie anterior), pero su 1RM (87,5) sí supera a 80 y a 75.
          return comparar({ primera: claves(0), segunda: claves(1), sinPrevios: recordsEnVivo(ej, ej.series[0].id, "peso_reps", 80, {}).length }, { primera: "pesoMax", segunda: "e1rm", sinPrevios: 0 });
        },
      },
      {
        nombre: "Medallas del historial: la serie que tiene hoy el récord de su sesión",
        ejecutar: () => {
          const ej = { series: [serieP("normal", 60, 10), serieP("normal", 65, 8)] };
          const registro = { records: { pesoMax: { valor: 65, sesionId: "s1" }, mejorSerie: { kg: 60, reps: 12, valor: 720, sesionId: "s3" } } };
          const enS1 = seriesConRecord(registro, "s1", ej, "peso_reps", 80);
          return comparar({ n: enS1.size, esLa65: enS1.has(ej.series[1].id), enOtra: seriesConRecord(registro, "s9", ej, "peso_reps", 80).size }, { n: 1, esLa65: true, enOtra: 0 });
        },
      },
      {
        nombre: "anteriorDe: las series de la última vez, o nada sin historial",
        ejecutar: () => {
          const indice = { ejercicios: { banca: { ultima: { sesionId: "s1", fecha: "2026-10-21", series: [{ tipo: "normal", kg: 60, reps: 10 }] } } } };
          return comparar({ con: anteriorDe(indice, "banca").length, kg: anteriorDe(indice, "banca")[0].kg, sin: anteriorDe(indice, "curl").length }, { con: 1, kg: 60, sin: 0 });
        },
      },
      {
        nombre: "semanasRecientes: entrenos y volumen de las 3 últimas semanas (lunes como inicio)",
        ejecutar: () => {
          const ses = (dia, kg) => ({ inicio: `2026-10-${dia}T17:00:00.000Z`, ejercicios: [{ ejercicioId: "banca", series: [serieP("normal", kg, 10)] }] });
          // Hoy viernes 23: semanas del 5, del 12 y del 19. El 4 (domingo) es de la semana del 28-9 y queda fuera.
          const r = semanasRecientes([ses("04", 50), ses("06", 60), ses("13", 60), ses("15", 62), ses("20", 65)], ejercicioPrueba, 80, 1, "2026-10-23", 3);
          return comparar(
            { semanas: r.map((s) => s.semana).join(","), entrenos: r.map((s) => s.entrenos).join(","), volumen: r.map((s) => s.volumen).join(",") },
            { semanas: "2026-10-05,2026-10-12,2026-10-19", entrenos: "1,2,1", volumen: "600,1220,650" }
          );
        },
      },
      {
        nombre: "Libras y millas: conversión y vuelta sin perder lo tecleado",
        ejecutar: () => comparar(
          {
            cienKgEnLb: pesoAPantalla(100, "lb"), lb135EnKg: pesoDePantalla(135, "lb"), idaYVuelta: pesoAPantalla(pesoDePantalla(135, "lb"), "lb"),
            enKg: pesoAPantalla(61.3, "kg"), cincoMi: distanciaDePantalla(5, "mi"), vueltaMi: distanciaAPantalla(distanciaDePantalla(5, "mi"), "mi"),
            vacio: pesoDePantalla("", "lb"),
          },
          // 100 / 0,45359237 = 220,46 → 220,5; 135 × 0,45359237 = 61,2350 kg; 5 × 1,609344 = 8,047 km.
          { cienKgEnLb: 220.5, lb135EnKg: 61.235, idaYVuelta: 135, enKg: 61.3, cincoMi: 8.047, vueltaMi: 5, vacio: null },
          0.0001
        ),
      },
      {
        nombre: "resumenEntrenoMes: entrenos, días, volumen, tiempo, récords del mes y músculos más trabajados",
        ejecutar: () => {
          const ses = (inicio, fin, ejercicios) => ({ inicio, fin, pausas: [], ejercicios });
          const sesiones = [
            ses("2026-10-05T17:00:00.000Z", "2026-10-05T18:00:00.000Z", [{ ejercicioId: "banca", series: [serieP("normal", 60, 10), serieP("normal", 60, 10)] }]),
            ses("2026-10-05T19:00:00.000Z", "2026-10-05T19:30:00.000Z", [{ ejercicioId: "curl", series: [serieP("normal", 20, 10)] }]),
            ses("2026-10-07T17:00:00.000Z", "2026-10-07T17:45:00.000Z", [{ ejercicioId: "banca", series: [serieP("normal", 62.5, 8)] }]),
          ];
          const indice = { ejercicios: { banca: { records: { pesoMax: { valor: 62.5, fecha: "2026-10-07" }, e1rm: { valor: 80, fecha: "2026-09-20" } } } } };
          const r = resumenEntrenoMes(sesiones, ejercicioPrueba, 80, { indice, mes: "2026-10" });
          // Volumen: 1200 + 200 + 500 = 1900. Tiempo: 60 + 30 + 45 min = 8100 s. Pecho 3, tríceps y hombros 1,5, bíceps 1.
          return comparar(
            { sesiones: r.sesiones, dias: r.dias, volumen: r.volumen, duracion: r.duracionSeg, records: r.records, primero: r.topMusculos[0].musculo, series: r.topMusculos[0].series, n: r.topMusculos.length },
            { sesiones: 3, dias: 2, volumen: 1900, duracion: 8100, records: 1, primero: "pecho", series: 3, n: 3 }
          );
        },
      },
      {
        nombre: "Calculadora de discos: 100 kg = 25 + 15 por lado; 62,5 = 20 + 1,25; 101 deja 1 kg; 15 no llega a la barra",
        ejecutar: () => {
          const lado = (kg) => discosPorLado(kg).porLado.join("+");
          // (100 − 20) / 2 = 40 = 25 + 15; (62,5 − 20) / 2 = 21,25 = 20 + 1,25; (101 − 20) / 2 = 40,5 → 25 + 15 y sobra 0,5 por lado.
          return comparar(
            { cien: lado(100), sesenta: lado(62.5), barra: lado(20), cientoUno: lado(101), restoCientoUno: discosPorLado(101).resto, quince: discosPorLado(15).posible },
            { cien: "25+15", sesenta: "20+1.25", barra: "", cientoUno: "25+15", restoCientoUno: 1, quince: false }
          );
        },
      },
      {
        nombre: "semanaDe: el viernes 23-10-2026 es de la semana del lunes 19 (o del domingo 18)",
        ejecutar: () => comparar({ lunes: semanaDe("2026-10-23", 1), domingo: semanaDe("2026-10-23", 0), elPropioLunes: semanaDe("2026-10-19", 1) }, { lunes: "2026-10-19", domingo: "2026-10-18", elPropioLunes: "2026-10-19" }),
      },
    ],
  };
}

// Rutina de prueba: press de banca con 1 calentamiento + 3 normales, y jalón con 3 normales y su propio
// descanso de 105 s. Hora fija: 23-10-2026 a las 18:00 UTC.
const AHORA_SESION = Date.UTC(2026, 9, 23, 18, 0, 0);
const RUTINA_PRUEBA = {
  id: "rt_torso", nombre: "Torso", actualizado: "2026-10-20",
  ejercicios: [
    { ejercicioId: "ex_press_banca_barra", descansoSeg: null, nota: "", series: [{ tipo: "calentamiento" }, { tipo: "normal" }, { tipo: "normal" }, { tipo: "normal" }] },
    { ejercicioId: "ex_jalon_pecho", descansoSeg: 105, nota: "", series: [{ tipo: "normal" }, { tipo: "normal" }, { tipo: "normal" }] },
  ],
};
const AJUSTES_PRUEBA = { precargar: true, descansoSeg: 120, descansoCalentamientoSeg: 60 };
const ANTERIOR_BANCA = [{ kg: 32, reps: 8 }, { kg: 61.3, reps: 10 }, { kg: 59, reps: 6 }, { kg: 54.3, reps: 7 }];
const anteriorPrueba = (id) => (id === "ex_press_banca_barra" ? ANTERIOR_BANCA : []);

// La sesión de la rutina con todas sus series marcadas (como si se hubiera hecho entera).
function sesionCompleta() {
  let s = nuevaSesion({ rutina: RUTINA_PRUEBA, ahora: AHORA_SESION, ajustes: AJUSTES_PRUEBA, anteriorDe: anteriorPrueba });
  s.ejercicios.forEach((ej) => ej.series.forEach((sr) => { s = marcarHecha(s, ej.inst, sr.id, AHORA_SESION, AJUSTES_PRUEBA); }));
  return s;
}

function grupoEntrenoSesion() {
  return {
    grupo: "Entreno: sesión en curso",
    casos: [
      {
        nombre: "nuevaSesion desde una rutina: 2 ejercicios, 7 series sin hacer; precarga en orden o vacía",
        ejecutar: () => {
          const con = nuevaSesion({ rutina: RUTINA_PRUEBA, ahora: AHORA_SESION, ajustes: AJUSTES_PRUEBA, anteriorDe: anteriorPrueba });
          const sin = nuevaSesion({ rutina: RUTINA_PRUEBA, ahora: AHORA_SESION, ajustes: { ...AJUSTES_PRUEBA, precargar: false }, anteriorDe: anteriorPrueba });
          const series = con.ejercicios.flatMap((e) => e.series);
          return comparar(
            {
              ejercicios: con.ejercicios.length, series: series.length, hechas: series.filter((x) => x.hecha).length,
              precargadas: con.ejercicios[0].series.map((x) => `${x.kg}x${x.reps}`).join(" "),
              vacias: sin.ejercicios[0].series.every((x) => x.kg === null && x.reps === null),
              nombre: con.nombre, rutinaId: con.rutinaId,
            },
            { ejercicios: 2, series: 7, hechas: 0, precargadas: "32x8 61.3x10 59x6 54.3x7", vacias: true, nombre: "Torso", rutinaId: "rt_torso" }
          );
        },
      },
      {
        nombre: "marcarHecha arranca el descanso (60 s calentamiento, 105 s del ejercicio); ±15, saltar y desmarcar",
        ejecutar: () => {
          const s0 = nuevaSesion({ rutina: RUTINA_PRUEBA, ahora: AHORA_SESION, ajustes: AJUSTES_PRUEBA, anteriorDe: anteriorPrueba });
          const [banca, jalon] = s0.ejercicios;
          const sW = marcarHecha(s0, banca.inst, banca.series[0].id, AHORA_SESION, AJUSTES_PRUEBA);
          const sJ = marcarHecha(s0, jalon.inst, jalon.series[0].id, AHORA_SESION, AJUSTES_PRUEBA);
          const sMas = ajustarDescanso(sJ, 15);
          const sDes = desmarcar(sW, banca.inst, banca.series[0].id);
          return comparar(
            {
              calentamiento: sW.descanso.hasta - AHORA_SESION, ejercicio: sJ.descanso.hasta - AHORA_SESION, mas15: sMas.descanso.hasta - AHORA_SESION,
              saltado: saltarDescanso(sJ).descanso, desmarcada: sDes.ejercicios[0].series[0].hecha, conserva: sDes.ejercicios[0].series[0].kg,
            },
            { calentamiento: 60000, ejercicio: 105000, mas15: 120000, saltado: null, desmarcada: false, conserva: 32 }
          );
        },
      },
      {
        nombre: "sustituirHoy cambia el ejercicio, recuerda el original y conserva las series",
        ejecutar: () => {
          const s0 = nuevaSesion({ rutina: RUTINA_PRUEBA, ahora: AHORA_SESION, ajustes: AJUSTES_PRUEBA, anteriorDe: anteriorPrueba });
          const s1 = sustituirHoy(s0, s0.ejercicios[1].inst, "ex_jalon_estrecho");
          return comparar(
            { id: s1.ejercicios[1].ejercicioId, original: s1.ejercicios[1].sustituyeA, series: s1.ejercicios[1].series.length },
            { id: "ex_jalon_estrecho", original: "ex_jalon_pecho", series: 3 }
          );
        },
      },
      {
        nombre: "terminarSesion quita lo no hecho, pone el fin y cierra la pausa abierta",
        ejecutar: () => {
          let s = nuevaSesion({ rutina: RUTINA_PRUEBA, ahora: AHORA_SESION, ajustes: AJUSTES_PRUEBA, anteriorDe: anteriorPrueba });
          const banca = s.ejercicios[0];
          s = marcarHecha(s, banca.inst, banca.series[1].id, AHORA_SESION, AJUSTES_PRUEBA);
          s = marcarHecha(s, banca.inst, banca.series[2].id, AHORA_SESION, AJUSTES_PRUEBA);
          s = pausar(s, AHORA_SESION + 30 * 60000);
          const fin = AHORA_SESION + 45 * 60000;
          const t = terminarSesion(s, fin, { nombre: "Torso corto", esfuerzo: 3 });
          return comparar(
            { ejercicios: t.ejercicios.length, series: t.ejercicios[0].series.length, fin: t.fin, pausaCerrada: t.pausas[0].fin, nombre: t.nombre, descanso: t.descanso },
            { ejercicios: 1, series: 2, fin: new Date(fin).toISOString(), pausaCerrada: new Date(fin).toISOString(), nombre: "Torso corto", descanso: undefined }
          );
        },
      },
      {
        nombre: "cambiosEstructurales: igual → no; una serie más → sí; sustituido solo hoy → no",
        ejecutar: () => {
          const s = sesionCompleta();
          const conSerie = anadirSerie(s, s.ejercicios[0].inst);
          const sustituida = sustituirHoy(s, s.ejercicios[1].inst, "ex_jalon_estrecho");
          return comparar(
            { igual: cambiosEstructurales(s, RUTINA_PRUEBA), serieMas: cambiosEstructurales(conSerie, RUTINA_PRUEBA), sustituida: cambiosEstructurales(sustituida, RUTINA_PRUEBA) },
            { igual: false, serieMas: true, sustituida: false }
          );
        },
      },
      {
        nombre: "aplicarARutina copia ejercicios y series (sin el sustituido solo hoy); rutinaDesdeSesion",
        ejecutar: () => {
          let s = sesionCompleta();
          s = anadirSerie(s, s.ejercicios[0].inst);
          s = sustituirHoy(s, s.ejercicios[1].inst, "ex_jalon_estrecho");
          const r = aplicarARutina(RUTINA_PRUEBA, s, "2026-10-23");
          const nueva = rutinaDesdeSesion(sesionCompleta(), "Mi torso", "2026-10-23");
          return comparar(
            {
              seriesBanca: r.ejercicios[0].series.length, segundo: r.ejercicios[1].ejercicioId, descansoJalon: r.ejercicios[1].descansoSeg,
              plantillaKg: r.ejercicios[0].series[1].kg, nueva: nueva.nombre, nuevaEjercicios: nueva.ejercicios.length, nuevaSeries: nueva.ejercicios[0].series.length,
            },
            { seriesBanca: 5, segundo: "ex_jalon_pecho", descansoJalon: 105, plantillaKg: 61.3, nueva: "Mi torso", nuevaEjercicios: 2, nuevaSeries: 4 }
          );
        },
      },
      // ---------- Gimnasio (G2, 25-oct-2026) ----------
      {
        nombre: "G2: terminarSesion guarda el gimnasio sin espacios de más; vacío es null; sin pasarlo, conserva el que tenía",
        ejecutar: () => {
          const s = nuevaSesion({ rutina: RUTINA_PRUEBA, ahora: AHORA_SESION, ajustes: AJUSTES_PRUEBA });
          const fin = AHORA_SESION + 3600000;
          const conGym = terminarSesion(s, fin, { gimnasio: "  Basic-Fit   Gran Vía " });
          return comparar(
            {
              gym: conGym.gimnasio, vacio: terminarSesion(s, fin, { gimnasio: "   " }).gimnasio, sinPasar: terminarSesion({ ...s, gimnasio: "VivaGym" }, fin, {}).gimnasio,
              nunca: terminarSesion(s, fin).gimnasio, ajusteDefecto: migrarCatalogo(null).valor.ajustes.gimnasio,
            },
            { gym: "Basic-Fit Gran Vía", vacio: null, sinPasar: "VivaGym", nunca: null, ajusteDefecto: "" }
          );
        },
      },
      // ---------- Superseries (G11, 25-oct-2026) ----------
      {
        nombre: "G11: unir con el siguiente, sumar un tercero, separar; solo los seguidos forman grupo",
        ejecutar: () => {
          const lista = ["a", "b", "c", "d"].map((x) => ({ ejercicioId: x, superserie: null }));
          const ab = unirSuperserie(lista, 0);
          const abc = unirSuperserie(ab, 1);
          const sinB = separarSuperserie(abc, 1);
          const forma = (l) => gruposSuperserie(l).map((g) => (g.fin > g.inicio ? `[${l.slice(g.inicio, g.fin + 1).map((e) => e.ejercicioId).join("")}]` : l[g.inicio].ejercicioId)).join(" ");
          return comparar(
            { ab: forma(ab), abc: forma(abc), sinB: forma(sinB), mismoId: abc[0].superserie === abc[2].superserie, grupoD: grupoDe(abc, 3), numero: grupoDe(abc, 2).numero, ultimoSinSiguiente: unirSuperserie(lista, 3) === lista },
            { ab: "[ab] c d", abc: "[abc] d", sinB: "a b c d", mismoId: true, grupoD: null, numero: 1, ultimoSinSiguiente: true }
          );
        },
      },
      {
        nombre: "Superserie «con…» (27-oct): el elegido se coloca tras el grupo, sale del suyo y no se duplica",
        ejecutar: () => {
          const lista = ["a", "b", "c", "d", "e"].map((x) => ({ ejercicioId: x, superserie: null }));
          const forma = (l) => gruposSuperserie(l).map((g) => (g.fin > g.inicio ? `[${l.slice(g.inicio, g.fin + 1).map((e) => e.ejercicioId).join("")}]` : l[g.inicio].ejercicioId)).join(" ");
          // a con d: d sube detrás de a. b con a (a va antes): a baja detrás de b.
          const ad = superserieCon(lista, 0, 3);
          const ba = superserieCon(lista, 1, 0);
          // Con un grupo ya hecho [ad], e se suma detrás de d; c con [ad] (pidiéndolo desde d) también.
          const ade = superserieCon(ad, 0, 4);
          const desdeD = superserieCon(ad, 1, 3);
          // d sale de [ad] para irse con e: [ad] se deshace.
          const de = superserieCon(ad, 4, 1);
          return comparar(
            { ad: forma(ad), ba: forma(ba), ade: forma(ade), desdeD: forma(desdeD), de: forma(de), mismo: superserieCon(ad, 0, 1) === ad, total: ade.length },
            { ad: "[ad] b c e", ba: "[ba] c d e", ade: "[ade] b c", desdeD: "[adc] b e", de: "a b c [ed]", mismo: true, total: 5 }
          );
        },
      },
      {
        nombre: "G11: orden por rondas (A1 B1 A2 B2 A3 y luego el siguiente ejercicio) y a dónde salta el foco al marcar",
        ejecutar: () => {
          const ej = (inst, n, superserie = null) => ({ inst, ejercicioId: inst, superserie, series: Array.from({ length: n }, (_, k) => ({ id: `${inst}${k + 1}`, hecha: false })) });
          const s = { ejercicios: [ej("A", 3, "ss1"), ej("B", 2, "ss1"), ej("C", 2)] };
          const orden = ordenDeSeries(s).map((x) => x.id).join(" ");
          const trasA1 = siguienteSerie(s, "A", "A1").id;
          const trasB1 = siguienteSerie(s, "B", "B1").id;
          const trasA3 = siguienteSerie(s, "A", "A3").id;
          // Si B2 ya estaba hecha, tras A2 se salta a A3.
          const conB2 = { ejercicios: [ej("A", 3, "ss1"), { ...ej("B", 2, "ss1"), series: [{ id: "B1", hecha: false }, { id: "B2", hecha: true }] }, ej("C", 2)] };
          const sinSuperserie = { ejercicios: [ej("A", 2), ej("B", 2)] };
          return comparar(
            { orden, trasA1, trasB1, trasA3, saltaHecha: siguienteSerie(conB2, "A", "A2").id, normal: ordenDeSeries(sinSuperserie).map((x) => x.id).join(" "), alFinal: siguienteSerie(s, "C", "C2") },
            { orden: "A1 B1 A2 B2 A3 C1 C2", trasA1: "B1", trasB1: "A2", trasA3: "C1", saltaHecha: "A3", normal: "A1 A2 B1 B2", alFinal: null }
          );
        },
      },
      {
        nombre: "G11: la superserie viaja de la rutina a la sesión y vuelve con aplicarARutina; crearla durante el entreno es un cambio de la rutina",
        ejecutar: () => {
          const rutina = { ...RUTINA_PRUEBA, ejercicios: RUTINA_PRUEBA.ejercicios.map((re) => ({ ...re, descansoSeg: re.descansoSeg ?? 120 })) };
          let s = nuevaSesion({ rutina, ahora: AHORA_SESION, ajustes: AJUSTES_PRUEBA, anteriorDe: anteriorPrueba });
          s.ejercicios.forEach((e) => e.series.forEach((sr) => { s = marcarHecha(s, e.inst, sr.id, AHORA_SESION, AJUSTES_PRUEBA); }));
          const unida = { ...s, ejercicios: unirSuperserie(s.ejercicios, 0) };
          const r = aplicarARutina(rutina, unida, "2026-10-25");
          const s2 = nuevaSesion({ rutina: r, ahora: AHORA_SESION, ajustes: AJUSTES_PRUEBA });
          return comparar(
            { antes: cambiosEstructurales(s, rutina), despues: cambiosEstructurales(unida, rutina), enRutina: !!r.ejercicios[0].superserie && r.ejercicios[0].superserie === r.ejercicios[1].superserie, enSesion: !!grupoDe(s2.ejercicios, 1), igualTrasAplicar: cambiosEstructurales(unida, r) },
            { antes: false, despues: true, enRutina: true, enSesion: true, igualTrasAplicar: false }
          );
        },
      },
      // ---------- Descanso de cada ejercicio (G3, 25-oct-2026) ----------
      {
        nombre: "G3: un ejercicio añadido sin rutina entra con el descanso de su ficha o el de los ajustes; descansoEjercicio cambia el de las series siguientes",
        ejecutar: () => {
          const descansoDe = (id) => (id === "ex_jalon_pecho" ? 75 : null);
          let s = nuevaSesion({ ahora: AHORA_SESION, ajustes: AJUSTES_PRUEBA });
          s = anadirEjercicios(s, ["ex_press_banca_barra", "ex_jalon_pecho"], { ajustes: AJUSTES_PRUEBA, descansoDe });
          const antes = s.ejercicios.map((e) => e.descansoSeg).join(",");
          const banca = s.ejercicios[0];
          const s90 = descansoEjercicio(s, banca.inst, 90);
          const marcada = marcarHecha(s90, banca.inst, banca.series[0].id, AHORA_SESION, AJUSTES_PRUEBA);
          const sinDescanso = marcarHecha(descansoEjercicio(s, banca.inst, 0), banca.inst, banca.series[0].id, AHORA_SESION, AJUSTES_PRUEBA);
          // 120 = ajustes (banca sin descanso propio), 75 = el de la ficha del jalón; tras cambiarlo a 90, la
          // serie marcada descansa 90 s; con 0, no arranca ninguno.
          return comparar(
            { antes, despues: s90.ejercicios[0].descansoSeg, otro: s90.ejercicios[1].descansoSeg, ms: marcada.descanso.hasta - AHORA_SESION, cero: sinDescanso.descanso },
            { antes: "120,75", despues: 90, otro: 75, ms: 90000, cero: null }
          );
        },
      },
      {
        nombre: "G3: un descanso cambiado durante el entreno cuenta como cambio de la rutina y aplicarARutina lo guarda",
        ejecutar: () => {
          const rutina = { ...RUTINA_PRUEBA, ejercicios: RUTINA_PRUEBA.ejercicios.map((re) => ({ ...re, descansoSeg: re.descansoSeg ?? 120 })) };
          let s = nuevaSesion({ rutina, ahora: AHORA_SESION, ajustes: AJUSTES_PRUEBA, anteriorDe: anteriorPrueba });
          s.ejercicios.forEach((ej) => ej.series.forEach((sr) => { s = marcarHecha(s, ej.inst, sr.id, AHORA_SESION, AJUSTES_PRUEBA); }));
          const cambiada = descansoEjercicio(s, s.ejercicios[1].inst, 90);
          const r = aplicarARutina(rutina, cambiada, "2026-10-25");
          return comparar(
            { igual: cambiosEstructurales(s, rutina), cambiada: cambiosEstructurales(cambiada, rutina), banca: r.ejercicios[0].descansoSeg, jalon: r.ejercicios[1].descansoSeg },
            { igual: false, cambiada: true, banca: 120, jalon: 90 }
          );
        },
      },
    ],
  };
}

// Sesión mínima terminada para los casos del almacén: un ejercicio con sus series (todas hechas).
// localStorage de mentira (getItem/setItem/removeItem sobre un objeto), para probar migraciones de claves del
// dispositivo sin tocar el de verdad.
function falsoLocalStorage(inicial = {}) {
  const d = { ...inicial };
  return {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null),
    setItem: (k, v) => { d[k] = String(v); },
    removeItem: (k) => { delete d[k]; },
  };
}

function sesionAlmacen(id, inicio, series, { actualizado = 1, ejercicioId = "banca", nombre = "Torso" } = {}) {
  return { id, nombre, inicio, fin: inicio, pausas: [], actualizado, ejercicios: [{ inst: "ei_" + id, ejercicioId, nota: "", series: series.map(([kg, reps]) => serieP("normal", kg, reps)) }] };
}

function grupoEntrenoAlmacen() {
  const septiembre = { version: 1, mes: "2026-09", sesiones: [sesionAlmacen("s1", "2026-09-10T17:00:00.000Z", [[60, 10], [65, 8]])] };
  const octubre = { version: 1, mes: "2026-10", sesiones: [sesionAlmacen("s2", "2026-10-05T17:00:00.000Z", [[62.5, 8]]), sesionAlmacen("s3", "2026-10-20T17:00:00.000Z", [[60, 12]])] };
  return {
    grupo: "Entreno: almacén",
    casos: [
      {
        nombre: "claveMes y mesDe (hora local)",
        ejecutar: () => comparar(
          { clave: claveMes("2026-10"), mes: mesDe("2026-10-23T17:55:00.000Z") },
          { clave: "rueda-de-platos:entreno-2026-10-v1", mes: "2026-10" }
        ),
      },
      {
        nombre: "migrarCatalogo: vacío con ajustes por defecto; completa sin pisar lo elegido",
        ejecutar: () => {
          const vacio = migrarCatalogo(null);
          const viejo = migrarCatalogo({ version: 1, propios: [], personalizados: {}, rutinas: [], ajustes: { precargar: false, descansoSeg: 90 }, aviso: {} });
          return comparar(
            { changed: vacio.changed, precargar: vacio.valor.ajustes.precargar, descanso: vacio.valor.ajustes.descansoSeg, inicioViejo: viejo.valor.ajustes.inicioSemana, precargarViejo: viejo.valor.ajustes.precargar, descansoViejo: viejo.valor.ajustes.descansoSeg, cambioViejo: viejo.changed },
            { changed: true, precargar: true, descanso: 120, inicioViejo: 1, precargarViejo: false, descansoViejo: 90, cambioViejo: true }
          );
        },
      },
      {
        nombre: "migrarCatalogo (FitDraft): el paseo del descanso empieza encendido en los catálogos de antes; apagado se queda apagado",
        ejecutar: () => {
          const viejo = migrarCatalogo({ version: 1, propios: [], personalizados: {}, rutinas: [], ajustes: { descansoSeg: 90 }, aviso: {} });
          const apagado = migrarCatalogo({ version: 1, propios: [], personalizados: {}, rutinas: [], ajustes: { paseoDescanso: false }, aviso: {} });
          return comparar(
            { nuevo: migrarCatalogo(null).valor.ajustes.paseoDescanso, viejo: viejo.valor.ajustes.paseoDescanso, cambio: viejo.changed, apagado: apagado.valor.ajustes.paseoDescanso },
            { nuevo: true, viejo: true, cambio: true, apagado: false }
          );
        },
      },
      {
        nombre: "migrarCatalogo (G3): el descanso «de siempre» de una rutina pasa a ser el de la ficha del ejercicio o el de los ajustes; un número se conserva",
        ejecutar: () => {
          const guardado = {
            version: 1, ajustes: { descansoSeg: 90 }, aviso: {},
            personalizados: { ex_press_banca_barra: { descansoSeg: 150 } },
            propios: [{ id: "exp_a", nombre: "Mi máquina", tipo: "peso_reps", descansoSeg: 45 }],
            rutinas: [{ id: "r1", nombre: "A", ejercicios: [
              { ejercicioId: "ex_press_banca_barra", descansoSeg: null, series: [] },
              { ejercicioId: "ex_jalon_pecho", series: [] },
              { ejercicioId: "exp_a", descansoSeg: null, series: [] },
              { ejercicioId: "ex_curl_barra", descansoSeg: 75, series: [] },
            ] }],
          };
          const m = migrarCatalogo(guardado);
          const otraVez = migrarCatalogo(m.valor);
          return comparar(
            { descansos: m.valor.rutinas[0].ejercicios.map((re) => re.descansoSeg).join(","), changed: m.changed, segunda: otraVez.changed, original: guardado.rutinas[0].ejercicios[0].descansoSeg },
            { descansos: "150,90,45,75", changed: true, segunda: false, original: null }
          );
        },
      },
      {
        nombre: "anadirSesionAMes ordena por inicio y, con el mismo id, gana el actualizado mayor",
        ejecutar: () => {
          let m = { version: 1, mes: "2026-10", sesiones: [] };
          m = anadirSesionAMes(m, sesionAlmacen("b", "2026-10-20T17:00:00.000Z", [[60, 10]], { actualizado: 5 }));
          m = anadirSesionAMes(m, sesionAlmacen("a", "2026-10-05T17:00:00.000Z", [[60, 10]]));
          const masNueva = anadirSesionAMes(m, sesionAlmacen("b", "2026-10-20T17:00:00.000Z", [[70, 10]], { actualizado: 9 }));
          const masVieja = anadirSesionAMes(m, sesionAlmacen("b", "2026-10-20T17:00:00.000Z", [[50, 10]], { actualizado: 2 }));
          return comparar(
            { orden: m.sesiones.map((x) => x.id).join(","), nueva: masNueva.sesiones[1].ejercicios[0].series[0].kg, vieja: masVieja.sesiones[1].ejercicios[0].series[0].kg, total: masNueva.sesiones.length },
            { orden: "a,b", nueva: 70, vieja: 60, total: 2 }
          );
        },
      },
      {
        nombre: "fusionarMeses une por id y gana el actualizado mayor",
        ejecutar: () => {
          const a = { version: 1, mes: "2026-10", sesiones: [sesionAlmacen("x", "2026-10-01T10:00:00.000Z", [[40, 10]], { actualizado: 1 }), sesionAlmacen("y", "2026-10-03T10:00:00.000Z", [[40, 10]])] };
          const b = { version: 1, mes: "2026-10", sesiones: [sesionAlmacen("x", "2026-10-01T10:00:00.000Z", [[45, 10]], { actualizado: 3 }), sesionAlmacen("z", "2026-10-02T10:00:00.000Z", [[40, 10]])] };
          const f = fusionarMeses(a, b);
          return comparar({ ids: f.sesiones.map((x) => x.id).join(","), x: f.sesiones[0].ejercicios[0].series[0].kg }, { ids: "x,z,y", x: 45 });
        },
      },
      {
        nombre: "reconstruirIndice: «anterior» de la sesión más reciente, récords máximos y sesiones por mes",
        ejecutar: () => {
          const ind = reconstruirIndice([septiembre, octubre], ejercicioPrueba, 80);
          const b = ind.ejercicios.banca;
          // Peso máximo 65 (s1); 1RM: 60 × 1,4 = 84 (s3) > 65 × (1 + 8/30) = 82,3 (s1); mejor serie 60 × 12 = 720 (s3);
          // mejor volumen de sesión: s1 = 600 + 520 = 1120.
          return comparar(
            {
              ultima: b.ultima.sesionId, kgUltima: b.ultima.series[0].kg, sesiones: b.sesiones, sep: ind.meses["2026-09"], oct: ind.meses["2026-10"],
              pesoMax: b.records.pesoMax.valor, pesoMaxDe: b.records.pesoMax.sesionId, e1rm: b.records.e1rm.valor, mejorSerie: b.records.mejorSerie.valor, volumen: b.records.volumenSesion.valor,
            },
            { ultima: "s3", kgUltima: 60, sesiones: 3, sep: 1, oct: 2, pesoMax: 65, pesoMaxDe: "s1", e1rm: 84, mejorSerie: 720, volumen: 1120 }
          );
        },
      },
      {
        nombre: "actualizarIndiceConSesion da lo mismo que reconstruir con esa sesión añadida",
        ejecutar: () => {
          const nueva = sesionAlmacen("s4", "2026-10-23T17:00:00.000Z", [[70, 5], [60, 10]]);
          const incremental = actualizarIndiceConSesion(reconstruirIndice([septiembre, octubre], ejercicioPrueba, 80), nueva, ejercicioPrueba, 80);
          const completo = reconstruirIndice([septiembre, anadirSesionAMes(octubre, nueva)], ejercicioPrueba, 80);
          return comparar({ iguales: JSON.stringify(incremental) === JSON.stringify(completo), pesoMax: incremental.ejercicios.banca.records.pesoMax.valor }, { iguales: true, pesoMax: 70 });
        },
      },
      {
        // Riesgo D3 (diagnóstico de octubre de 2026): la app se abre sin conexión en el gimnasio, el índice no
        // se lee y en memoria queda uno vacío; al terminar, el índice calculado solo conoce octubre. Antes se
        // escribía tal cual y julio, agosto y septiembre quedaban huérfanos para siempre. Ahora el hook une los
        // meses del índice de la nube con los del calculado antes de reconstruir.
        nombre: "D3: índice de la nube con 3 meses + carga fallida + sesión nueva → se releen y conservan los 3 meses",
        ejecutar: () => {
          const mesDoc = (mes, id, dia) => ({ version: 1, mes, sesiones: [sesionAlmacen(id, `${mes}-${dia}T17:00:00.000Z`, [[60, 10]])] });
          const julio = mesDoc("2026-07", "j1", "08"), agosto = mesDoc("2026-08", "a1", "12");
          const remoto = reconstruirIndice([julio, agosto, septiembre], ejercicioPrueba, 80);
          const nueva = sesionAlmacen("s9", "2026-10-28T17:00:00.000Z", [[62.5, 8]]);
          const calculadoSobreVacio = actualizarIndiceConSesion(indiceVacio(), nueva, ejercicioPrueba, 80);
          // Lo que hace el hook: base = el de la nube; meses = los suyos ∪ los del calculado ∪ el actual.
          const meses = mesesAReconstruir([remoto], [...mesesAReconstruir([calculadoSobreVacio]), "2026-10"]);
          const docs = { "2026-07": julio, "2026-08": agosto, "2026-09": septiembre, "2026-10": { version: 1, mes: "2026-10", sesiones: [nueva] } };
          const final = reconstruirIndice(meses.map((m) => docs[m]), ejercicioPrueba, 80);
          return comparar(
            { soloCalculado: mesesAReconstruir([calculadoSobreVacio]).join(","), meses: meses.join(","), mesesFinal: Object.keys(final.meses).sort().join(","), sesiones: final.ejercicios.banca.sesiones },
            { soloCalculado: "2026-10", meses: "2026-07,2026-08,2026-09,2026-10", mesesFinal: "2026-07,2026-08,2026-09,2026-10", sesiones: 4 }
          );
        },
      },
      {
        nombre: "mesesAReconstruir: sin repetir, en orden, ignora meses a 0 y huecos de `extra`",
        ejecutar: () => {
          const a = { meses: { "2026-09": 2, "2026-05": 1, "2026-06": 0 } };
          const b = { meses: { "2026-09": 1, "2026-10": 3 } };
          return comparar({ r: mesesAReconstruir([a, b, null], ["2026-10", "2026-01", null]).join(",") }, { r: "2026-01,2026-05,2026-09,2026-10" });
        },
      },
      {
        // Riesgo D7: las copias del dispositivo sin cuenta pasan a la primera cuenta que abre y desaparecen de la
        // clave vieja (otra cuenta del mismo móvil ya no las hereda). Una segunda llamada no mueve nada.
        nombre: "D7: borrador y cola sin cuenta → a la primera cuenta que abre; la clave vieja se vacía",
        ejecutar: () => {
          const almacen = falsoLocalStorage({
            "fooddraft:entreno-borrador": JSON.stringify({ sesion: { id: "b1" }, actualizado: 5 }),
            "fooddraft:entreno-pendientes": JSON.stringify([{ id: "c1" }, { id: "c2" }]),
          });
          const movidas = migrarLocalesEntreno(almacen, "uidA");
          const otraVez = migrarLocalesEntreno(almacen, "uidB");
          const colaA = JSON.parse(almacen.getItem("fooddraft:entreno-pendientes:uidA"));
          const borrA = JSON.parse(almacen.getItem("fooddraft:entreno-borrador:uidA"));
          return comparar(
            { movidas, otraVez, colaA: colaA.map((s) => s.id).join(","), borrA: borrA.sesion.id, viejaCola: almacen.getItem("fooddraft:entreno-pendientes"), viejoBorr: almacen.getItem("fooddraft:entreno-borrador"), deB: almacen.getItem("fooddraft:entreno-pendientes:uidB") },
            { movidas: 2, otraVez: 0, colaA: "c1,c2", borrA: "b1", viejaCola: null, viejoBorr: null, deB: null }
          );
        },
      },
      {
        nombre: "D7: si la cuenta ya tenía copia propia, las colas se juntan por id y gana el borrador más reciente",
        ejecutar: () => {
          const almacen = falsoLocalStorage({
            "fooddraft:entreno-borrador": JSON.stringify({ sesion: { id: "viejo" }, actualizado: 5 }),
            "fooddraft:entreno-pendientes": JSON.stringify([{ id: "c1" }, { id: "c2" }]),
            "fooddraft:entreno-borrador:uidA": JSON.stringify({ sesion: { id: "nuevo" }, actualizado: 9 }),
            "fooddraft:entreno-pendientes:uidA": JSON.stringify([{ id: "c2" }, { id: "c3" }]),
          });
          migrarLocalesEntreno(almacen, "uidA");
          const cola = JSON.parse(almacen.getItem("fooddraft:entreno-pendientes:uidA")).map((s) => s.id).sort().join(",");
          return comparar({ cola, borrador: JSON.parse(almacen.getItem("fooddraft:entreno-borrador:uidA")).sesion.id, claves: clavesLocalesEntreno("x").cola }, { cola: "c1,c2,c3", borrador: "nuevo", claves: "fooddraft:entreno-pendientes:x" });
        },
      },
      // ---------- «Anterior» equivalente (G4, 25-oct-2026) ----------
      {
        nombre: "G4: «anterior» de la última sesión de la misma rutina; rutina nueva, sin rutina o ejercicio que no estaba, la última vez a secas",
        ejecutar: () => {
          const ses = (id, inicio, rutinaId, ejercicios) => ({
            id, nombre: "x", rutinaId, inicio, fin: inicio, pausas: [], actualizado: 1,
            ejercicios: ejercicios.map(([eid, series], k) => ({ inst: `ei_${id}_${k}`, ejercicioId: eid, nota: "", series: series.map(([kg, reps]) => serieP("normal", kg, reps)) })),
          });
          // Lunes, «Pecho» con la banca de primero; jueves, «Torso» con la banca de segundo (más cansado);
          // viernes, un entreno suelto sin rutina.
          const oct = { version: 1, mes: "2026-10", sesiones: [
            ses("p1", "2026-10-19T17:00:00.000Z", "rt_pecho", [["banca", [[80, 8], [80, 7]]]]),
            ses("t1", "2026-10-22T17:00:00.000Z", "rt_torso", [["curl", [[30, 10]]], ["banca", [[70, 10], [70, 9]]]]),
            ses("l1", "2026-10-23T17:00:00.000Z", null, [["banca", [[60, 12]]]]),
          ] };
          const ind = reconstruirIndice([oct], ejercicioPrueba, 80);
          const txt = (series) => series.map((s) => `${s.kg}x${s.reps}`).join(" ");
          return comparar(
            {
              pecho: txt(anteriorEquivalente(ind, "banca", { rutinaId: "rt_pecho" })), torso: txt(anteriorEquivalente(ind, "banca", { rutinaId: "rt_torso" })),
              nueva: txt(anteriorEquivalente(ind, "banca", { rutinaId: "rt_nueva" })), sinRutina: txt(anteriorEquivalente(ind, "banca")),
              noEstaba: txt(anteriorEquivalente(ind, "curl", { rutinaId: "rt_pecho" })),
            },
            { pecho: "80x8 80x7", torso: "70x10 70x9", nueva: "60x12", sinRutina: "60x12", noEstaba: "30x10" }
          );
        },
      },
      {
        nombre: "G4: el mismo ejercicio dos veces en una rutina, cada uno con el suyo al precargar; un índice de antes de G4 pide reconstruirse",
        ejecutar: () => {
          const sesion = {
            id: "d1", nombre: "Doble", rutinaId: "rt_doble", inicio: "2026-10-20T17:00:00.000Z", fin: "2026-10-20T18:00:00.000Z", pausas: [], actualizado: 1,
            ejercicios: [
              { inst: "a", ejercicioId: "banca", nota: "", series: [serieP("normal", 90, 5)] },
              { inst: "b", ejercicioId: "banca", nota: "", series: [serieP("normal", 60, 12)] },
            ],
          };
          const ind = reconstruirIndice([{ version: 1, mes: "2026-10", sesiones: [sesion] }], ejercicioPrueba, 80);
          const rutina = { id: "rt_doble", nombre: "Doble", ejercicios: [
            { ejercicioId: "banca", descansoSeg: 120, series: [{ tipo: "normal" }] },
            { ejercicioId: "banca", descansoSeg: 120, series: [{ tipo: "normal" }] },
          ] };
          const s = nuevaSesion({ rutina, ahora: AHORA_SESION, ajustes: { precargar: true, descansoSeg: 120 }, anteriorDe: (id, ctx) => anteriorEquivalente(ind, id, ctx) });
          const viejo = migrarIndice({ version: 1, meses: { "2026-10": 1 }, ejercicios: {} });
          return comparar(
            { primero: s.ejercicios[0].series[0].kg, segundo: s.ejercicios[1].series[0].kg, reconstruir: viejo.reconstruir, rutinas: typeof viejo.valor.rutinas, actual: migrarIndice(ind).reconstruir },
            { primero: 90, segundo: 60, reconstruir: true, rutinas: "object", actual: false }
          );
        },
      },
      {
        nombre: "elegirBorrador y la cola de envíos pendientes",
        ejecutar: () => {
          const local = { id: "ses_1", actualizado: 200 };
          const nube = { id: "ses_1", actualizado: 100 };
          let cola = encolar([], local);
          cola = encolar(cola, { ...local, actualizado: 300 });
          return comparar(
            { gana: elegirBorrador(local, nube).actualizado, soloNube: elegirBorrador(null, nube).actualizado, ninguno: elegirBorrador(null, null), cola: cola.length, ultima: cola[0].actualizado, vacia: quitarDeCola(cola, "ses_1").length },
            { gana: 200, soloNube: 100, ninguno: null, cola: 1, ultima: 300, vacia: 0 }
          );
        },
      },
      {
        // R4, arreglo S0b: qué se escribe en la nube como borrador. Valores esperados a mano. La nube tiene ses_1,
        // cambiada por última vez en t = 1000. `cierre(c, t)` es un «no hay entreno» de este aparato con los cierres c.
        // - Una sesión en curso se sube siempre (como antes): sale ella misma (ses_2).
        // - Cerró ses_1 en 2000 (después de su último cambio): se vacía la nube, con la hora de ese cierre, 2000.
        // - En la nube hay otra sesión (ses_9, la de otro aparato): nada (null). Es el fallo que se arregla.
        // - Sin cierres apuntados: null. Cierre de ses_1 en 900, antes de su último cambio (otro aparato siguió): null.
        // - En la nube no hay entreno (no existe, o `sesion: null`): no hace falta escribir, null.
        // - Envoltorio de antes, sin `actualizado` fuera: vale el de la sesión (1500). Cierre en 2000: 2000; en 1200: null.
        // - Dos cierres sin conexión (ses_1 en 2000 y ses_2 en 3000) y en la nube la ses_1 que se quedó en la cola de
        //   Firestore (revisión, ronda 1, hallazgo 1): se vacía con la hora del cierre de ses_1, 2000 (no 3000).
        // - Sin envoltorio propio: null.
        nombre: "R4 · un «no hay entreno» no pisa el entreno en curso de otro aparato (borradorParaSubir)",
        ejecutar: () => {
          const nube = { version: 1, sesion: { id: "ses_1", actualizado: 1000 }, actualizado: 1000 };
          const cierre = (cerradas, actualizado) => ({ sesion: null, actualizado, ...(cerradas ? { cerradas } : {}) });
          const viejo = { sesion: { id: "ses_1", actualizado: 1500 } };
          const hora = (r) => (r ? r.actualizado : null);
          const enCurso = borradorParaSubir({ sesion: { id: "ses_2", actualizado: 500 }, actualizado: 500 }, nube);
          return comparar(
            {
              sesionSeSube: enCurso && enCurso.sesion.id,
              cierraLaMisma: hora(borradorParaSubir(cierre({ ses_1: 2000 }, 2000), nube)),
              otraSesion: hora(borradorParaSubir(cierre({ ses_1: 2000 }, 2000), { version: 1, sesion: { id: "ses_9", actualizado: 1500 }, actualizado: 1500 })),
              sinCierres: hora(borradorParaSubir(cierre(null, 2000), nube)),
              otroSiguio: hora(borradorParaSubir(cierre({ ses_1: 900 }, 900), nube)),
              nubeNoExiste: hora(borradorParaSubir(cierre({ ses_1: 2000 }, 2000), null)),
              nubeSinEntreno: hora(borradorParaSubir(cierre({ ses_1: 2000 }, 2000), { version: 1, sesion: null, actualizado: 1500 })),
              formatoViejo: hora(borradorParaSubir(cierre({ ses_1: 2000 }, 2000), viejo)),
              formatoViejoPosterior: hora(borradorParaSubir(cierre({ ses_1: 1200 }, 1200), viejo)),
              dosCierres: hora(borradorParaSubir(cierre({ ses_1: 2000, ses_2: 3000 }, 3000), nube)),
              sinPropio: hora(borradorParaSubir(null, nube)),
            },
            {
              sesionSeSube: "ses_2", cierraLaMisma: 2000, otraSesion: null, sinCierres: null, otroSiguio: null,
              nubeNoExiste: null, nubeSinEntreno: null, formatoViejo: 2000, formatoViejoPosterior: null, dosCierres: 2000,
              sinPropio: null,
            }
          );
        },
      },
      {
        // R4, arreglo S0b: los cierres que recuerda un aparato. Se apuntan c0…c11 a las horas 0, 10…110: se quedan los
        // 10 más recientes (c2…c11). Volver a apuntar c5 (hora 200) cambia su hora sin sumar ninguno. Apuntar c12 (300)
        // echa al más viejo que queda, c2 (20), y c3 (30) sigue. Desde nada, un solo cierre.
        nombre: "R4 · los últimos cierres del aparato (anotarCierre)",
        ejecutar: () => {
          let c = {};
          for (let i = 0; i < 12; i++) c = anotarCierre(c, "c" + i, i * 10);
          const doce = c;
          const repetido = anotarCierre(doce, "c5", 200);
          const otro = anotarCierre(repetido, "c12", 300);
          return comparar(
            {
              cuantos: Object.keys(doce).length, c0: "c0" in doce, c1: "c1" in doce, c2: "c2" in doce, c11: doce.c11,
              trasRepetir: repetido.c5, cuantosTrasRepetir: Object.keys(repetido).length,
              c2TrasOtro: "c2" in otro, c3TrasOtro: "c3" in otro, desdeVacio: JSON.stringify(anotarCierre(undefined, "x", 5)),
            },
            {
              cuantos: 10, c0: false, c1: false, c2: true, c11: 110, trasRepetir: 200, cuantosTrasRepetir: 10,
              c2TrasOtro: false, c3TrasOtro: true, desdeVacio: '{"x":5}',
            }
          );
        },
      },
      {
        // R4, arreglo S0b: qué se hace con el borrador al abrir. Valores esperados a mano:
        // a) El aparato cerró X en 2000; la nube tiene X de 1000: no se enseña nada, y se sube el cierre (2000 > 1000).
        // b) Lo mismo, pero la nube tiene Y de otro aparato, de 3000: se enseña Y, no se sube nada, y el cierre de X
        //    sigue apuntado (2000).
        // c) Sesión S del aparato de 5000; nube S de 4000: se enseña S y se sube (se cerró la app antes de que saliera).
        // d) Igual, pero sin poder leer la nube: se enseña S y no se intenta subir.
        // e) Sesión S del aparato de 4000; nube S de 5000 (otro aparato siguió): gana la nube (5000), no se sube.
        // f) Transición: «no hay entreno» de la versión anterior (2000, sin cierres) y en la nube X (1000), que está en
        //    la cola de terminados de este aparato: se apunta el cierre de X con 2000 y se sube.
        // g) El aparato cerró X en 1000 (está en su cola); la nube tiene X de 3000 (otro aparato siguió): no se enseña
        //    (ya está terminado aquí), lo propio es el cierre de 1000 y no se sube.
        // h) Nada en ningún sitio: nada.
        nombre: "R4 · el borrador al abrir la app (decidirBorradorAlCargar)",
        ejecutar: () => {
          const nubeDe = (id, t) => ({ version: 1, sesion: { id, actualizado: t }, actualizado: t });
          const cierreX = { sesion: null, actualizado: 2000, cerradas: { X: 2000 } };
          const S5000 = { sesion: { id: "S", actualizado: 5000 }, actualizado: 5000 };
          const S4000 = { sesion: { id: "S", actualizado: 4000 }, actualizado: 4000 };
          const ra = decidirBorradorAlCargar(cierreX, nubeDe("X", 1000));
          const rb = decidirBorradorAlCargar(cierreX, nubeDe("Y", 3000));
          const rc = decidirBorradorAlCargar(S5000, nubeDe("S", 4000));
          const rd = decidirBorradorAlCargar(S5000, null, { nubeLeida: false });
          const re = decidirBorradorAlCargar(S4000, nubeDe("S", 5000));
          const rf = decidirBorradorAlCargar({ sesion: null, actualizado: 2000 }, nubeDe("X", 1000), { enCola: ["X"] });
          const rg = decidirBorradorAlCargar({ sesion: null, actualizado: 1000, cerradas: { X: 1000 } }, nubeDe("X", 3000), { enCola: ["X"] });
          const rh = decidirBorradorAlCargar(null, null);
          return comparar(
            {
              aSesion: ra.sesion, aSubir: ra.subir, aHora: ra.propio.actualizado,
              bSesion: rb.sesion.id, bSubir: rb.subir, bCierreX: rb.propio.cerradas.X,
              cSesion: rc.sesion.id, cSubir: rc.subir, cHora: rc.propio.actualizado,
              dSesion: rd.sesion.id, dSubir: rd.subir,
              eHora: re.propio.actualizado, eSubir: re.subir,
              fSesion: rf.sesion, fSubir: rf.subir, fCierreX: rf.propio.cerradas.X,
              gSesion: rg.sesion, gSubir: rg.subir, gHora: rg.propio.actualizado,
              hSesion: rh.sesion, hPropio: rh.propio, hSubir: rh.subir,
            },
            {
              aSesion: null, aSubir: true, aHora: 2000,
              bSesion: "Y", bSubir: false, bCierreX: 2000,
              cSesion: "S", cSubir: true, cHora: 5000,
              dSesion: "S", dSubir: false,
              eHora: 5000, eSubir: false,
              fSesion: null, fSubir: true, fCierreX: 2000,
              gSesion: null, gSubir: false, gHora: 1000,
              hSesion: null, hPropio: null, hSubir: false,
            }
          );
        },
      },
    ],
  };
}

// ---------- Informes cruzados (fase K2) ----------
// Un mes de 30 días (septiembre de 2026, ya terminado): 12 sesiones de 1 h en 10 días distintos; peso
// 80 kg; en el perfil, 4 sesiones de pesas de 1 h a la semana; 4 comidas al día, todas hechas los días con
// entreno y 2 de 4 los demás.
function escenarioInforme() {
  const perfil = {
    anioNacimiento: new Date().getFullYear() - 31, altura: 180, peso: 80, sexo: "hombre", palBase: "escritorio",
    objetivo: "mantenimiento", entrenamientos: [{ tipo: "pesas", horas: 1, frecuenciaSemanal: 4 }], calibracionKcal: 0,
    repartoComidas: { Desayuno: 0.2, Comida: 0.35, Merienda: 0.15, Cena: 0.3 },
  };
  const dia = (d) => `2026-09-${String(d).padStart(2, "0")}`;
  const comidasCompletadas = {};
  for (let d = 1; d <= 30; d++) {
    comidasCompletadas[dia(d)] = d <= 10 ? { Desayuno: true, Comida: true, Merienda: true, Cena: true } : { Comida: true, Cena: true };
  }
  const sesion = (d, hora) => ({ id: `s${d}${hora}`, inicio: `${dia(d)}T${hora}:00:00.000Z`, fin: `${dia(d)}T${String(Number(hora) + 1).padStart(2, "0")}:00:00.000Z`, pausas: [], ejercicios: [] });
  const sesiones = [...Array.from({ length: 10 }, (_, i) => sesion(i + 1, "08")), sesion(1, "17"), sesion(2, "17")];
  return { data: { perfil, comidasCompletadas, pesoTracking: null }, sesiones };
}

function grupoInformes() {
  return {
    grupo: "Informes cruzados",
    casos: [
      {
        nombre: "declaradoPorSemana suma solo las sesiones de pesas del perfil",
        ejecutar: () => comparar(
          { n: declaradoPorSemana({ entrenamientos: [{ tipo: "pesas", frecuenciaSemanal: 3 }, { tipo: "correr", frecuenciaSemanal: 2 }, { tipo: "pesas", frecuenciaSemanal: 1 }] }), vacio: declaradoPorSemana(null) },
          { n: 4, vacio: 0 }
        ),
      },
      {
        nombre: "Declarado frente a real: 2,8 sesiones/semana registradas y 192 kcal/día frente a 274",
        ejecutar: () => {
          const { data, sesiones } = escenarioInforme();
          const r = informeCruzadoMes({ data, sesionesMes: sesiones, sesionesMesAnterior: [], ejercicioDe: ejercicioPrueba, mesISO: "2026-09", hoy: "2026-10-05" });
          // 12 ÷ 30 × 7 = 2,8; 12 h × 6 MET × 80 kg ÷ 30 días = 192; 6 × 80 × 1 h × 4 ÷ 7 = 274,3 → 274 (el objetivo redondea).
          return comparar(
            { dias: r.dias, sesiones: r.sesiones, horas: r.horas, declaradas: r.declarado.declaradasSemana, registradas: r.declarado.registradasSemana, estimadas: r.declarado.kcalEstimadas, declaradasKcal: r.declarado.kcalDeclaradas },
            { dias: 30, sesiones: 12, horas: 12, declaradas: 4, registradas: 2.8, estimadas: 192, declaradasKcal: 274 }
          );
        },
      },
      {
        nombre: "Constancia: 100 % de comidas hechas en días con entreno frente a 50 % sin entreno",
        ejecutar: () => {
          const { data, sesiones } = escenarioInforme();
          const r = informeCruzadoMes({ data, sesionesMes: sesiones, sesionesMesAnterior: [], ejercicioDe: ejercicioPrueba, mesISO: "2026-09", hoy: "2026-10-05" });
          return comparar({ con: r.constancia.conEntreno, sin: r.constancia.sinEntreno, diasCon: r.constancia.diasCon, diasSin: r.constancia.diasSin }, { con: 100, sin: 50, diasCon: 10, diasSin: 20 });
        },
      },
      {
        nombre: "Mes frente a mes: diferencia de sesiones respecto al mes anterior",
        ejecutar: () => {
          const { data, sesiones } = escenarioInforme();
          const r = informeCruzadoMes({ data, sesionesMes: sesiones, sesionesMesAnterior: sesiones.slice(0, 9), ejercicioDe: ejercicioPrueba, mesISO: "2026-09", hoy: "2026-10-05" });
          return comparar({ sesiones: r.variacion.sesiones, mesAnterior: r.anterior.mes, volumen: r.variacion.volumenPct }, { sesiones: 3, mesAnterior: "2026-08", volumen: null });
        },
      },
    ],
  };
}

// ---------- Aviso de actividad (fase K3) ----------
// Hoy: viernes 23-10-2026. Las 3 últimas semanas completas empiezan el 28-9, el 5-10 y el 12-10.
const SEMANAS_AVISO = ["2026-09-28", "2026-10-05", "2026-10-12"];
const semanasCon = (ns) => ns.map((n, i) => ({ inicio: SEMANAS_AVISO[i], n }));
const avisoDe = (declarado, ns, extra = {}) => {
  const r = evaluarAvisoActividad({ declaradoSemana: declarado, semanas: semanasCon(ns), totalRegistradas: 10, hoy: "2026-10-23", aviso: {}, ...extra });
  return r ? r.tipo : "nada";
};

function grupoAvisoActividad() {
  return {
    grupo: "Aviso de actividad",
    casos: [
      {
        nombre: "sesionesPorSemana: las 3 últimas semanas completas, sin cardio ni la semana actual",
        ejecutar: () => {
          const ej = (id) => ({ ejercicioId: id, series: [serieP("normal", 50, 10)] });
          const ses = (dia, id) => ({ inicio: `2026-10-${dia}T17:00:00.000Z`, ejercicios: [ej(id)] });
          // 6-10: banca (cuenta); 7-10: solo cinta (no cuenta); 13 y 15-10: banca; 20-10: semana actual (no cuenta).
          const r = sesionesPorSemana([ses("06", "banca"), ses("07", "cinta"), ses("13", "banca"), ses("15", "curl"), ses("20", "banca")], ejercicioPrueba, 1, "2026-10-23", 3);
          return comparar({ inicios: r.map((s) => s.inicio).join(","), n: r.map((s) => s.n).join(",") }, { inicios: SEMANAS_AVISO.join(","), n: "0,1,2" });
        },
      },
      {
        nombre: "«Menos»: declara 4 y registra [1,1,1]; con [1,3,1] no avisa",
        ejecutar: () => comparar({ menos: avisoDe(4, [1, 1, 1]), mezcla: avisoDe(4, [1, 3, 1]) }, { menos: "menos", mezcla: "nada" }),
      },
      {
        nombre: "No avisa con una pausa en la 2.ª semana, con 3 sesiones en total, silenciado o recién descartado",
        ejecutar: () => comparar(
          {
            pausa: avisoDe(4, [1, 1, 1], { aviso: { pausa: { desde: "2026-10-07", hasta: "2026-10-09" } } }),
            pocas: avisoDe(4, [1, 1, 1], { totalRegistradas: 3 }),
            silenciado: avisoDe(4, [1, 1, 1], { aviso: { silenciadoHasta: "2026-10-24" } }),
            descartado: avisoDe(4, [1, 1, 1], { aviso: { descartadoEl: "2026-10-15" } }),
            descartadoHaceTiempo: avisoDe(4, [1, 1, 1], { aviso: { descartadoEl: "2026-10-01" } }),
          },
          { pausa: "nada", pocas: "nada", silenciado: "nada", descartado: "nada", descartadoHaceTiempo: "menos" }
        ),
      },
      {
        nombre: "«Más»: declara 2 y registra [4,4,4]; declara 0 y registra [2,3,2]; declara 4 y [2,2,2] no avisa",
        ejecutar: () => comparar({ mas: avisoDe(2, [4, 4, 4]), ceroDeclarado: avisoDe(0, [2, 3, 2]), limite: avisoDe(4, [2, 2, 2]) }, { mas: "mas", ceroDeclarado: "mas", limite: "nada" }),
      },
      // ---------- Grupos sin entrenar (G8, 25-oct-2026) ----------
      // Hoy: 25-10-2026. 21 días antes es el 4-10.
      {
        nombre: "G8: última vez por grupo desde el índice y la cola (solo el músculo principal; abdomen y cardio no cuentan)",
        ejecutar: () => {
          const musculos = { banca: "pecho", curl: "biceps", cinta: "cardio", sentadilla: "cuadriceps", remo: "dorsales", plancha: "abdomen" };
          const ejercicioDe = (id) => (musculos[id] ? { musculo: musculos[id] } : null);
          const indice = { ejercicios: {
            banca: { ultima: { fecha: "2026-10-20" } }, curl: { ultima: { fecha: "2026-09-30" } }, cinta: { ultima: { fecha: "2026-10-24" } },
            sentadilla: { ultima: { fecha: "2026-09-01" } }, remo: { ultima: { fecha: "2026-10-01" } }, plancha: { ultima: { fecha: "2026-10-24" } },
          } };
          const cola = [{ inicio: "2026-10-03T17:00:00.000Z", ejercicios: [{ ejercicioId: "remo", series: [{ hecha: true }] }, { ejercicioId: "curl", series: [{ hecha: false }] }] }];
          const u = ultimaVezPorGrupo(indice, ejercicioDe, cola);
          return comparar(
            { pecho: u.pecho, brazos: u.brazos, pierna: u.pierna, espalda: u.espalda, hombros: u.hombros, grupos: Object.keys(u).sort().join(",") },
            { pecho: "2026-10-20", brazos: "2026-09-30", pierna: "2026-09-01", espalda: "2026-10-03", hombros: undefined, grupos: "brazos,espalda,pecho,pierna" }
          );
        },
      },
      {
        nombre: "G8: avisa de los grupos con 21 días o más, del más olvidado al menos; nunca entrenado o sin nada reciente no avisa",
        ejecutar: () => {
          const ultimaVez = { pecho: "2026-10-20", brazos: "2026-09-30", pierna: "2026-09-01", espalda: "2026-10-04", hombros: "2026-10-05" };
          const r = gruposSinEntrenar({ ultimaVez, hoy: "2026-10-25", aviso: {} });
          // pierna 54 días, brazos 25, espalda justo 21; hombros 20 (aún no); pecho 5.
          const todoViejo = gruposSinEntrenar({ ultimaVez: { pecho: "2026-09-01", pierna: "2026-09-02" }, hoy: "2026-10-25", aviso: {} });
          return comparar(
            { grupos: r.map((x) => x.grupo).join(","), dias: r.map((x) => x.dias).join(","), todoViejo: todoViejo.length, nunca: gruposSinEntrenar({ ultimaVez: {}, hoy: "2026-10-25" }).length },
            { grupos: "pierna,brazos,espalda", dias: "54,25,21", todoViejo: 0, nunca: 0 }
          );
        },
      },
      {
        nombre: "G8: un grupo cerrado no vuelve a salir en 14 días; una pausa en esas 3 semanas no avisa",
        ejecutar: () => {
          const ultimaVez = { pecho: "2026-10-20", pierna: "2026-09-01", brazos: "2026-09-30" };
          const grupos = (aviso, hoy = "2026-10-25") => gruposSinEntrenar({ ultimaVez, hoy, aviso }).map((x) => x.grupo).join(",");
          return comparar(
            {
              cerradoAyer: grupos({ grupos: { pierna: "2026-10-24" } }),
              cerradoHace14: grupos({ grupos: { pierna: "2026-10-11" } }),
              pausaAbierta: grupos({ pausa: { desde: "2026-10-22", hasta: null } }),
              pausaVieja: grupos({ pausa: { desde: "2026-08-01", hasta: "2026-08-15" } }),
            },
            { cerradoAyer: "brazos", cerradoHace14: "pierna,brazos", pausaAbierta: "", pausaVieja: "pierna,brazos" }
          );
        },
      },
    ],
  };
}

// ---------- Lo comido de verdad (B1 + B3, 25-oct-2026) ----------
// Una comida con pollo (150 g), pasta (80 g) y ensalada (150 g, la verdura: no cuenta en las kcal), y un
// desayuno compuesto de pan de molde (60 g) y pavo (40 g). Kcal del catálogo semilla: pollo 165, pasta
// 357, ensalada 25, ñoquis 156, patata 77, tomate 18, pavo 90, jamón 212 (por 100 g).
function escenarioComidaReal() {
  const data = {
    foods: FOODS_SEED.map((f) => ({ ...f })),
    ingredients: [
      { id: "i_pollo", name: "Pollo", category: "proteina", foodId: "f_pechuga_pollo", gramos: 150 },
      { id: "i_pasta", name: "Pasta", category: "carbo", foodId: "f_pasta", gramos: 80 },
      { id: "i_ensalada", name: "Ensalada", category: "verdura", foodId: "f_ensalada", gramos: 150 },
      { id: "i_tostadas", name: "Tostadas", category: "desayuno", composicion: [{ id: "c1", foodId: "f_pan_molde", gramos: 60 }, { id: "c2", foodId: "f_pavo", gramos: 40 }] },
    ],
    comidasCompletadas: {},
  };
  const comida = { id: "m1", week: 1, day: "Lunes", mealType: "Comida", protein: "Pollo", carbo: "Pasta", verdura: "Ensalada" };
  const desayuno = { id: "m2", week: 1, day: "Lunes", mealType: "Desayuno", item: "Tostadas" };
  return { data, comida, desayuno };
}

function grupoComidaReal() {
  return {
    grupo: "Lo comido de verdad (B1 + B3)",
    casos: [
      {
        nombre: "Líneas de una comida (la verdura no cuenta) y, sin cambios, lo comido es lo del menú: 247,5 + 285,6 = 533,1 kcal",
        ejecutar: () => {
          const { data, comida, desayuno } = escenarioComidaReal();
          const l = lineasComida(data, comida);
          const real = comidaReal(data, comida, {});
          return comparar(
            {
              claves: l.map((x) => x.clave).join(","), gramos: l.map((x) => x.gramos).join(","), cuentan: l.map((x) => x.cuenta).join(","),
              kcal: real.macros.kcal, menu: real.planificadas.kcal, hayCambios: real.hayCambios,
              desayuno: lineasComida(data, desayuno).map((x) => `${x.clave}=${x.foodId}`).join(","),
            },
            { claves: "protein,carbo,verdura", gramos: "150,80,150", cuentan: "true,true,false", kcal: 533.1, menu: 533.1, hayCambios: false, desayuno: "item:0=f_pan_molde,item:1=f_pavo" }
          );
        },
      },
      {
        nombre: "Cantidad propuesta con las mismas kcal, redondeada sin pasar del ±10 %",
        ejecutar: () => {
          const { data, comida, desayuno } = escenarioComidaReal();
          const [, pasta, verdura] = lineasComida(data, comida);
          const [, pavo] = lineasComida(data, desayuno);
          // Pasta: 285,6 kcal ÷ 1,56 (ñoquis) = 183,1 g → de 10 en 10: 180. Ensalada: 37,5 kcal ÷ 0,77 (patata) =
          // 48,7 g → de 5 en 5: 50. Pavo: 36 kcal ÷ 2,12 (jamón) = 17,0 g → al gramo: 17.
          return comparar(
            {
              nyoquis: propuestaGramos(data, pasta, "f_gnocchi"), patata: propuestaGramos(data, verdura, "f_patata"), jamon: propuestaGramos(data, pavo, "f_jamon"),
              r8: redondearRazonable(8.4), r47: redondearRazonable(47), r183: redondearRazonable(183), r312: redondearRazonable(312), r0: redondearRazonable(0),
            },
            { nyoquis: 180, patata: 50, jamon: 17, r8: 8, r47: 45, r183: 180, r312: 300, r0: 0 }
          );
        },
      },
      {
        nombre: "Cambios: 300 g de ñoquis por la pasta = 715,5 kcal; sin el pollo = 285,6; la verdura por patata cuenta y por tomate no",
        ejecutar: () => {
          const { data, comida } = escenarioComidaReal();
          const kcal = (cambios) => Math.round(comidaReal(data, comida, cambios).macros.kcal * 10) / 10;
          return comparar(
            {
              nyoquis: kcal({ carbo: { foodId: "f_gnocchi", gramos: 300 } }),
              sinPollo: kcal({ protein: { omitido: true } }),
              patata: kcal({ verdura: { foodId: "f_patata", gramos: 50 } }),
              tomate: kcal({ verdura: { foodId: "f_tomate", gramos: 150 } }),
            },
            { nyoquis: 715.5, sinPollo: 285.6, patata: 571.6, tomate: 533.1 }
          );
        },
      },
      {
        nombre: "Para elegir: primero la misma carpeta y después el resto, sin repetir el propio alimento",
        ejecutar: () => {
          const { data, comida } = escenarioComidaReal();
          const pasta = lineasComida(data, comida)[1];
          const o = opcionesCambio(data, pasta);
          const total = o.mismaCarpeta.length + o.resto.length;
          return comparar(
            { primera: o.mismaCarpeta.every((f) => f.categoria === "carbohidratos"), sinPasta: ![...o.mismaCarpeta, ...o.resto].some((f) => f.id === "f_pasta"), total, todos: data.foods.length - 1 },
            { primera: true, sinPasta: true, total: data.foods.length - 1, todos: data.foods.length - 1 }
          );
        },
      },
      {
        nombre: "registroComida guarda la comida, sus macros y solo los cambios de verdad; la despensa descuenta lo comido",
        ejecutar: () => {
          const { data, comida } = escenarioComidaReal();
          const sinCambios = registroComida(data, comida);
          const igual = registroComida(data, comida, { carbo: { foodId: "f_pasta", gramos: 80 } });
          const cambiado = registroComida(data, comida, { carbo: { foodId: "f_gnocchi", gramos: 300 }, protein: { omitido: true } });
          const nec = necesidadesComidaReal(data, comida, cambiado.cambios);
          return comparar(
            {
              hecha: sinCambios.hecha, slot: sinCambios.slotId, kcal: sinCambios.macros.kcal, sinClave: sinCambios.cambios === undefined, igualSinCambios: igual.cambios === undefined,
              kcalCambiado: cambiado.macros.kcal, claves: Object.keys(cambiado.cambios).sort().join(","),
              necesidades: nec.map((n) => `${n.foodId}:${n.gramos}`).join(","),
            },
            {
              hecha: true, slot: "m1", kcal: 533, sinClave: true, igualSinCambios: true, kcalCambiado: 468, claves: "carbo,protein",
              necesidades: "f_gnocchi:300,f_ensalada:null",
            }
          );
        },
      },
      {
        nombre: "Despensa: al guardar los cambios devuelve lo de la pasta y descuenta los ñoquis; al desmarcar, todo vuelve",
        ejecutar: () => {
          const { data, comida } = escenarioComidaReal();
          let d = conItems([{ id: "a", foodId: "f_pasta", zona: "despensa", gramos: 500 }, { id: "b", foodId: "f_gnocchi", zona: "nevera", gramos: 400 }, { id: "c", foodId: "f_pechuga_pollo", zona: "nevera", gramos: 600 }]);
          d = descontarComida(d, { fecha: HOY, mealType: "Comida", slotId: "m1", necesidades: necesidadesComida(data, comida) });
          const trasHecha = d.items.map((i) => i.gramos).join(",");
          const cambios = registroComida(data, comida, { carbo: { foodId: "f_gnocchi", gramos: 300 } }).cambios;
          d = descontarComida(d, { fecha: HOY, mealType: "Comida", slotId: "m1", necesidades: necesidadesComidaReal(data, comida, cambios) });
          const trasCambios = d.items.map((i) => i.gramos).join(",");
          d = devolverComida(d, { fecha: HOY, mealType: "Comida" });
          return comparar(
            { trasHecha, trasCambios, trasDesmarcar: d.items.map((i) => i.gramos).join(",") },
            { trasHecha: "420,400,450", trasCambios: "500,100,450", trasDesmarcar: "500,400,600" }
          );
        },
      },
      {
        nombre: "Las kcal del día del menú usan lo comido de verdad en la comida cambiada (715,5 + 195 del desayuno)",
        ejecutar: () => {
          const { data, comida, desayuno } = escenarioComidaReal();
          // Desayuno: pan 265 × 0,6 = 159 + pavo 90 × 0,4 = 36 → 195 kcal.
          data.comidasCompletadas = { "2026-10-25": { Comida: registroComida(data, comida, { carbo: { foodId: "f_gnocchi", gramos: 300 } }) } };
          const t = totalesDiaReal(data, [comida, desayuno], 1, "Lunes");
          const sinNada = totalesDiaReal({ ...data, comidasCompletadas: {} }, [comida, desayuno], 1, "Lunes");
          return comparar(
            { kcal: Math.round(t.kcal * 10) / 10, cambiadas: t.cambiadas, menu: Math.round(sinNada.kcal * 10) / 10, encontrado: registroDeSlot(data.comidasCompletadas, "m1").slotId },
            { kcal: 910.5, cambiadas: 1, menu: 728.1, encontrado: "m1" }
          );
        },
      },
      {
        nombre: "migrateData: cada comida hecha `true` pasa a { hecha: true } sin tocar las que ya son registros; dos pasadas, igual",
        ejecutar: () => {
          const registro = { hecha: true, slotId: "x", macros: { kcal: 500, prot: 30, fat: 10, carb: 60 } };
          const { data, changed } = migrateData({ comidasCompletadas: { "2026-10-20": { Comida: true, Cena: registro }, "2026-10-21": { Desayuno: true } } });
          const segunda = migrateData(JSON.parse(JSON.stringify(data)));
          return comparar(
            {
              changed, comida: JSON.stringify(data.comidasCompletadas["2026-10-20"].Comida), cena: data.comidasCompletadas["2026-10-20"].Cena.slotId,
              desayuno: JSON.stringify(data.comidasCompletadas["2026-10-21"].Desayuno), segunda: segunda.changed, hecha: estaHecha(data.comidasCompletadas["2026-10-21"].Desayuno),
              viejoHecho: estaHecha(true), nada: estaHecha(undefined),
            },
            { changed: true, comida: '{"hecha":true}', cena: "x", desayuno: '{"hecha":true}', segunda: false, hecha: true, viejoHecho: true, nada: false }
          );
        },
      },
    ],
  };
}

// ---------- Importar de Hevy y Lyfta (G10, 25-oct-2026) ----------
// CSV **inventados** con el mismo formato que las exportaciones reales (que nunca se copian al repositorio):
// cabeceras, fechas, tipos de serie, RPE/RIR, superseries, comas dentro de comillas y cardio.
const CSV_HEVY = [
  '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"',
  '"Pierna","Mar 3, 2026, 6:30 PM","Mar 3, 2026, 7:40 PM","Buen día","Squat (Barbell)",,"",0,"warmup",40,10,,,',
  '"Pierna","Mar 3, 2026, 6:30 PM","Mar 3, 2026, 7:40 PM","Buen día","Squat (Barbell)",,"",1,"normal",80,8,,,8',
  '"Pierna","Mar 3, 2026, 6:30 PM","Mar 3, 2026, 7:40 PM","Buen día","Leg Extension (Machine)",0,"",0,"normal",50,12,,,',
  '"Pierna","Mar 3, 2026, 6:30 PM","Mar 3, 2026, 7:40 PM","Buen día","Lying Leg Curl (Machine)",0,"",0,"failure",40,10,,,10',
  '"Pierna","Mar 3, 2026, 6:30 PM","Mar 3, 2026, 7:40 PM","Buen día","Zancada inventada, con coma",,"",0,"normal",20,10,,,',
  '"Cardio","Mar 5, 2026, 12:10 AM","Mar 5, 2026, 12:40 AM","","Treadmill",,"",0,"normal",,,3.2,1800,',
].join("\n");

const CSV_LYFTA = [
  "Title,Date,Duration,Description,Notes,Exercise,Exercise Note,Superset id,Weight,Reps,RIR/RPE,Distance,Time,Set Type,RecordLevel: gold/silver/bronze,RecordType: 1RM / max_weight / volume / reps",
  "Torso,2026-09-10 07:15:00,01:05:30,,,Pulldown,,,30.000,10,,,,WARMUP_SET,,",
  'Torso,2026-09-10 07:15:00,01:05:30,,,Pulldown,,,55.500,9,1,,,NORMAL_SET,"2,1","1,3"',
  "Torso,2026-09-10 07:15:00,01:05:30,,,Lever Seated Fly,,2,50.000,12,8,,,NORMAL_SET,,",
  "Torso,2026-09-10 07:15:00,01:05:30,,,Cable one arm row,,2,12.000,12,0,,,NORMAL_SET,,",
  "Torso,2026-09-10 07:15:00,01:05:30,,,Captains Chair Straight Leg Raise,,,,15,0,,,NORMAL_SET,,",
  "Torso,2026-09-10 07:15:00,01:05:30,,,Walking,,,,,,2.5,15:00,NORMAL_SET,,",
].join("\r\n");

const opcionesImportar = (existentes = []) => ({ lista: listaEjercicios(null), nombresDe: nombresParaEmparejar, existentes });
const horaLocal = (iso) => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };

function grupoImportar() {
  return {
    grupo: "Entreno: importar de Hevy y Lyfta (G10)",
    casos: [
      {
        nombre: "leerCSV: BOM, «;», comillas dobladas, separador dentro de comillas y CRLF; detectarFormato",
        ejecutar: () => {
          const filas = leerCSV("﻿a;b\r\n\"x;y\";\"di \"\"hola\"\"\"\r\n");
          return comparar(
            {
              filas: JSON.stringify(filas), hevy: detectarFormato(leerCSV(CSV_HEVY)[0]), lyfta: detectarFormato(leerCSV(CSV_LYFTA)[0]),
              otro: detectarFormato(["fecha", "entreno", "ejercicio"]),
            },
            { filas: JSON.stringify([["a", "b"], ["x;y", 'di "hola"']]), hevy: "hevy", lyfta: "lyfta", otro: null }
          );
        },
      },
      {
        nombre: "Fechas y duraciones: «Mar 3, 2026, 6:30 PM», «12:10 AM», «2026-09-10 07:15:00», «01:23:33» y «15:00»",
        ejecutar: () => comparar(
          {
            tarde: horaLocal(fechaHevy("Mar 3, 2026, 6:30 PM")), medianoche: horaLocal(fechaHevy("Mar 5, 2026, 12:10 AM")),
            mediodia: horaLocal(fechaHevy("Jun 14, 2026, 12:05 PM")), europeo: horaLocal(fechaHevy("14 Jun 2026, 09:03")),
            lyfta: horaLocal(fechaLyfta("2026-09-10 07:15:00")), largo: segundosDeTexto("01:23:33"), corto: segundosDeTexto("15:00"), malo: fechaHevy("ayer"),
          },
          { tarde: "3/3 18:30", medianoche: "3/5 0:10", mediodia: "6/14 12:05", europeo: "6/14 9:03", lyfta: "9/10 7:15", largo: 5013, corto: 900, malo: null }
        ),
      },
      {
        // Las reglas de Firestore solo aceptan meses de entreno de 1970 a 2099 (ANIO_MIN_ENTRENO y
        // ANIO_MAX_ENTRENO): una fecha fuera se trata como ilegible y su fila se descarta. Esperados a mano: los
        // bordes (1 de enero de 1970 y 31 de diciembre de 2099, en hora local) valen; un día antes y un día
        // después, no; «0202», «0525» y «2100» tampoco. En el CSV mezclado quedan solo las 6 filas de «Torso»
        // (1 entreno); «Basura» (año 0202) y «Futuro» (año 2100) desaparecen sin hacer fallar el resto.
        nombre: "Fechas de años absurdos (fuera de 1970-2099): se descartan al importar sin hacer fallar el resto",
        ejecutar: () => {
          const mezclado = [
            CSV_LYFTA,
            "Basura,0202-03-03 10:00:00,00:30:00,,,Pulldown,,,40.000,10,,,,NORMAL_SET,,",
            "Futuro,2100-01-01 10:00:00,00:30:00,,,Pulldown,,,40.000,10,,,,NORMAL_SET,,",
          ].join("\r\n");
          const p = prepararImportacion(mezclado, opcionesImportar());
          return comparar(
            {
              hevy0202: fechaHevy("Mar 3, 0202, 6:30 PM"), lyfta0525: fechaLyfta("0525-03-03 10:00:00"),
              lyfta2100: fechaLyfta("2100-01-01 00:00:00"), lyfta1969: fechaLyfta("1969-12-31 23:59:00"),
              borde1970: horaLocal(fechaLyfta("1970-01-01 00:00:00")), borde2099: horaLocal(fechaLyfta("2099-12-31 23:59:00")),
              valido2026: anioEntrenoValido(new Date(2026, 9, 23, 18, 0).getTime()), invalido202: anioEntrenoValido(new Date(2026, 0, 1).setFullYear(202)),
              entrenos: p.entrenos.length, titulos: p.entrenos.map((e) => e.titulo).join(","),
            },
            {
              hevy0202: null, lyfta0525: null, lyfta2100: null, lyfta1969: null, borde1970: "1/1 0:00", borde2099: "12/31 23:59",
              valido2026: true, invalido202: false, entrenos: 1, titulos: "Torso",
            }
          );
        },
      },
      {
        nombre: "Hevy: sesiones, series (calentamiento, al fallo), RIR = 10 − RPE, superserie y emparejamiento con la biblioteca",
        ejecutar: () => {
          const p = prepararImportacion(CSV_HEVY, opcionesImportar());
          const [pierna, cardio] = p.entrenos;
          const id = (n) => (p.ejercicios.find((x) => x.nombre === n) || {}).ejercicioId;
          return comparar(
            {
              formato: p.formato, entrenos: p.entrenos.length, series: p.series, inicio: horaLocal(pierna.inicio), fin: horaLocal(pierna.fin),
              tipos: pierna.ejercicios[0].series.map((s) => s.tipo).join(","), rir: pierna.ejercicios[0].series[1].rir, fallo: `${pierna.ejercicios[2].series[0].tipo}:${pierna.ejercicios[2].series[0].rir}`,
              superserie: pierna.ejercicios.map((e) => e.superserie || "-").join(","), cardio: `${cardio.ejercicios[0].series[0].km}km ${cardio.ejercicios[0].series[0].seg}s`,
              sentadilla: id("Squat (Barbell)"), extension: id("Leg Extension (Machine)"), femoral: id("Lying Leg Curl (Machine)"), cinta: id("Treadmill"),
              inventado: id("Zancada inventada, con coma"),
            },
            {
              formato: "hevy", entrenos: 2, series: 6, inicio: "3/3 18:30", fin: "3/3 19:40", tipos: "calentamiento,normal", rir: 2, fallo: "fallo:0",
              superserie: "-,0,0,-", cardio: "3.2km 1800s", sentadilla: "ex_sentadilla", extension: "ex_extension_cuadriceps", femoral: "ex_femoral_tumbado",
              cinta: "ex_cinta", inventado: null,
            }
          );
        },
      },
      {
        nombre: "Lyfta: fin = inicio + duración, RIR tal cual (y RPE ≥ 6 convertido), «Time» en minutos, alias de Lyfta y ejercicio propio nuevo",
        ejecutar: () => {
          const p = prepararImportacion(CSV_LYFTA, opcionesImportar());
          const [s] = p.entrenos;
          const id = (n) => (p.ejercicios.find((x) => x.nombre === n) || {}).ejercicioId;
          const r = construirImportacion(p, { lote: "lot_prueba", ahora: 1, hoy: "2026-10-25" });
          const sesion = r.sesiones[0];
          return comparar(
            {
              entrenos: p.entrenos.length, inicio: horaLocal(s.inicio), finMin: (new Date(s.fin) - new Date(s.inicio)) / 1000,
              rir: s.ejercicios[0].series[1].rir, rpe8: s.ejercicios[1].series[0].rir, caminar: `${s.ejercicios[4].series[0].km}km ${s.ejercicios[4].series[0].seg}s`,
              jalon: id("Pulldown"), aperturas: id("Lever Seated Fly"), piernas: id("Captains Chair Straight Leg Raise"), andar: id("Walking"), nuevo: id("Cable one arm row"),
              propios: r.propios.map((e) => `${e.nombre}:${e.tipo}:${e.lote}`).join(","), origen: sesion.origen, lote: sesion.lote,
              superserie: sesion.ejercicios.map((e) => e.superserie || "-").join(","), ejercicioNuevo: sesion.ejercicios[2].ejercicioId === r.propios[0].id,
              todasHechas: sesion.ejercicios.every((e) => e.series.every((x) => x.hecha)),
            },
            {
              entrenos: 1, inicio: "9/10 7:15", finMin: 3930, rir: 1, rpe8: 2, caminar: "2.5km 900s",
              jalon: "ex_jalon_pecho", aperturas: "ex_aperturas_maquina", piernas: "ex_elevacion_piernas", andar: "ex_caminar", nuevo: null,
              propios: "Cable one arm row:peso_reps:lot_prueba", origen: "importado:lyfta", lote: "lot_prueba",
              superserie: "-,ss_lot_prueba_2,ss_lot_prueba_2,-,-", ejercicioNuevo: true, todasHechas: true,
            }
          );
        },
      },
      {
        nombre: "Reimportar no duplica (mismo nombre y misma hora, ±5 min); elegir un ejercicio de la biblioteca en vez de crear uno",
        ejecutar: () => {
          const p = prepararImportacion(CSV_LYFTA, opcionesImportar());
          const r = construirImportacion(p, { lote: "lot_a", decisiones: { "Cable one arm row": "ex_remo_mancuerna" } });
          const otraVez = prepararImportacion(CSV_LYFTA, opcionesImportar(r.sesiones));
          const casiIgual = prepararImportacion(CSV_LYFTA, opcionesImportar([{ nombre: "torso", inicio: new Date(new Date(r.sesiones[0].inicio).getTime() + 3 * 60000).toISOString() }]));
          const otraHora = prepararImportacion(CSV_LYFTA, opcionesImportar([{ nombre: "Torso", inicio: new Date(new Date(r.sesiones[0].inicio).getTime() + 60 * 60000).toISOString() }]));
          return comparar(
            { propios: r.propios.length, elegido: r.sesiones[0].ejercicios[2].ejercicioId, otraVez: `${otraVez.entrenos.length}/${otraVez.repetidos}`, casiIgual: casiIgual.repetidos, otraHora: otraHora.repetidos },
            { propios: 0, elegido: "ex_remo_mancuerna", otraVez: "0/1", casiIgual: 1, otraHora: 0 }
          );
        },
      },
    ],
  };
}

// ---------- Área Cuerpo: sueño, pasos, favoritos, informes, constructor y mapa corporal (26-oct-2026) ----------
// Los valores esperados se calcularon a mano con los datos de cada caso (ver los comentarios de cada uno).

function grupoCuerpoDiario() {
  return {
    grupo: "Cuerpo: sueño, pasos y favoritos",
    casos: [
      {
        // `apuntarSueno` es la de la versión 1, que queda para `ponerSueno`; la de ahora (0-24 h), en sueno-pasos-pruebas.js.
        nombre: "Sueño, como lo apuntaba la versión 1: al cuarto más cercano y dentro de 3-11 h; pasos vacíos = sin dato; la última noche y los últimos días",
        ejecutar: () => {
          let d = migrarDiario(null).diario;
          d = apuntarSueno(d, "2026-10-20", 7.3, 6); // 7,3 × 4 = 29,2 → 29 cuartos = 7 h 15
          d = apuntarSueno(d, "2026-10-21", 2, 10); // menos de 3 h → 3 h
          d = apuntarPasos(d, "2026-10-21", 8420);
          const conPasos = d.dias["2026-10-21"].pasos;
          d = apuntarPasos(d, "2026-10-21", ""); // vacío borra el dato (no es 0)
          const ultima = ultimoSueno(d, "2026-10-22");
          const dias = ultimosDias(d, "2026-10-21", 3);
          const sinNoche = quitarSueno(d, "2026-10-21"); // el día se queda sin nada: desaparece
          return comparar(
            { h20: d.dias["2026-10-20"].sueno.horas, c20: d.dias["2026-10-20"].sueno.calidad, h21: d.dias["2026-10-21"].sueno.horas, conPasos, pasosBorrados: d.dias["2026-10-21"].pasos === undefined,
              ultima: `${ultima.fecha}:${ultima.horas}:${ultima.calidad}`, fechas: dias.map((x) => x.fecha).join(","), primero: dias[0].sueno, segundo: dias[1].sueno.horas,
              quedan: Object.keys(sinNoche.dias).join(",") },
            { h20: 7.25, c20: 6, h21: 3, conPasos: 8420, pasosBorrados: true, ultima: "2026-10-21:3:10", fechas: "2026-10-19,2026-10-20,2026-10-21", primero: null, segundo: 7.25, quedan: "2026-10-20" }
          );
        },
      },
      {
        nombre: "Las cinco caras se guardan como 2, 4, 6, 8 y 10; la migración del diario quita lo imposible sin perder lo bueno",
        ejecutar: () => {
          const m = migrarDiario({ version: 0, dias: { x: { sueno: { horas: 7 } }, "2026-10-01": { sueno: { horas: "8" }, pasos: -5 }, "2026-10-02": {}, "2026-10-03": { pasos: 12000.4 } } });
          return comparar(
            { caras: [0, 1, 2, 3, 4].map(calidadDeCara).join(","), deCalidad: [2, 6, 10, 3].map(caraDeCalidad).join(","), fechas: Object.keys(m.diario.dias).join(","),
              horas: m.diario.dias["2026-10-01"].sueno.horas, calidad: m.diario.dias["2026-10-01"].sueno.calidad, sinPasos: m.diario.dias["2026-10-01"].pasos === undefined,
              pasos: m.diario.dias["2026-10-03"].pasos, changed: m.changed, version: m.diario.version, vacio: Object.keys(migrarDiario(null).diario.dias).length },
            { caras: "2,4,6,8,10", deCalidad: "0,2,4,1", fechas: "2026-10-01,2026-10-03", horas: 8, calidad: null, sinPasos: true, pasos: 12000, changed: true, version: 2, vacio: 0 }
          );
        },
      },
      {
        // Desde R4 (S1b) la estrella son dos cosas, poner y quitar (un «alternar» repetido deshace lo hecho): poner una
        // que ya está no cambia nada (el mismo objeto), y quitar una que no está, tampoco.
        nombre: "Favoritos: la estrella pone arriba y quita; la migración deja solo los bien formados y sin repetir; id estable del constructor",
        ejecutar: () => {
          const spec = { pregunta: "suenoKcal", forma: "relacion", huecos: { v2: "kcal", v1: "sueno" }, periodo: "dia", vista: "a" };
          const idCons = idDeConstructor(spec);
          let f = migrarFavoritos(null).favoritos;
          f = ponerEnFavoritos(f, { id: "ce-prot", tipo: "pre" });
          f = ponerEnFavoritos(f, { id: idCons, tipo: "cons", spec });
          const orden = f.lista.map((x) => x.tipo).join(",");
          const sinPre = quitarDeFavoritos(f, "ce-prot");
          const repetidos = ponerEnFavoritos(f, { id: "ce-prot", tipo: "pre" }) === f && quitarDeFavoritos(sinPre, "ce-prot") === sinPre;
          const m = migrarFavoritos({ version: 1, lista: [{ id: "a", tipo: "pre" }, { id: "a", tipo: "pre" }, { id: "b", tipo: "cons" }, { id: "c", tipo: "x" }, { id: "d", tipo: "cons", spec: { pregunta: "libre" } }] });
          return comparar(
            { idCons, orden, tiene: tieneFavorito(f, "ce-prot"), quedan: sinPre.lista.length, yaNo: tieneFavorito(sinPre, "ce-prot"), repetidos, migrados: m.favoritos.lista.map((x) => x.id).join(","), changed: m.changed },
            { idCons: "cons:suenoKcal:v1=sueno&v2=kcal:dia:a", orden: "cons,pre", tiene: true, quedan: 1, yaNo: false, repetidos: true, migrados: "a,d", changed: true }
          );
        },
      },
    ],
  };
}

// Una cuenta pequeña de prueba (hoy = miércoles 28-oct-2026; las semanas empiezan en lunes): dos comidas al
// día, pesajes (uno atípico), un entreno el martes 27, sueño, pasos y una regla el 20-21.
function serieDePrueba() {
  const macros = (kcal, prot, carb, fat) => ({ hecha: true, macros: { kcal, prot, carb, fat } });
  const ejercicioDe = (id) => EJERCICIOS_SEMILLA.find((e) => e.id === id) || null;
  return construirSerie({
    data: {
      perfil: { repartoComidas: { Comida: 0.6, Cena: 0.4 } },
      comidasCompletadas: {
        "2026-10-26": { Comida: macros(900, 50, 100, 30), Cena: macros(700, 40, 60, 25) },
        "2026-10-27": { Comida: true }, // marcada antes de B1+B3: cuenta como hecha, pero sin macros
        "2026-10-28": {},
      },
      pesoTracking: { historial: [{ fecha: "2026-10-19", peso: 80 }, { fecha: "2026-10-21", peso: 79.6 }], entradas: [{ fecha: "2026-10-26", peso: 79 }, { fecha: "2026-10-27", peso: 90, atipico: true }] },
    },
    sesiones: [{
      id: "s1", inicio: "2026-10-27T18:00:00", fin: "2026-10-27T19:00:00", pausas: [], esfuerzo: 4,
      ejercicios: [{ ejercicioId: "ex_press_banca_barra", series: [{ tipo: "normal", kg: 100, reps: 5, hecha: true }, { tipo: "calentamiento", kg: 120, reps: 5, hecha: true }] }],
    }],
    ejercicioDe, pesoCorporal: 80, indice: null,
    diario: { version: 1, dias: { "2026-10-26": { sueno: { horas: 6.5, calidad: 4 } }, "2026-10-27": { sueno: { horas: 8, calidad: 8 }, pasos: 9000 } } },
    periodo: { regla: ["2026-10-20", "2026-10-21"] },
    hoy: "2026-10-28", inicioSemana: 1,
  });
}

function grupoCuerpoSeries() {
  return {
    grupo: "Cuerpo: la serie de cada día y la estadística honesta",
    casos: [
      {
        nombre: "La serie junta lo de verdad: kcal solo de días completos con macros, peso sin atípicos, entreno desde la primera sesión, fase del período",
        ejecutar: () => {
          const s = serieDePrueba();
          const dia = (f) => s.dias.find((d) => d.fecha === f);
          const d26 = dia("2026-10-26"), d27 = dia("2026-10-27"), d28 = dia("2026-10-28");
          return comparar(
            { dias: s.dias.length, semanas: s.semanas.length, kcal26: d26.kcal, prot26: d26.prot, hidr26: d26.hidr, grasa26: d26.grasa, hechas26: d26.hechas, hechas27: d27.hechas, hechas28: d28.hechas,
              hechas25: dia("2026-10-25").hechas, kcal27: d27.kcal, peso26: d26.peso, peso27: d27.peso, entreno26: d26.entreno, entreno27: d27.entreno, entreno28: d28.entreno,
              volumen27: d27.volumen, rm27: d27.rm.ex_press_banca_barra, duracion27: d27.duracion, esfuerzo27: d27.esfuerzo, pecho27: d27.series.pecho, triceps27: d27.series.triceps,
              sueno26: d26.sueno, pasos27: d27.pasos, fase19: dia("2026-10-19").fase, fase20: dia("2026-10-20").fase, fase28: d28.fase, cicloDia28: d28.cicloDia },
            // 900+700 = 1600 kcal; 100 kg × 5 = 500 kg = 0,5 t (el calentamiento no cuenta); Epley 100 × (1 + 5/30) = 116,7;
            // del 19-oct (lunes del primer pesaje) al 28 = 10 días en 2 semanas; el 28 es el día 9 desde el inicio del 20.
            { dias: 10, semanas: 2, kcal26: 1600, prot26: 90, hidr26: 160, grasa26: 55, hechas26: 100, hechas27: 50, hechas28: 0, hechas25: null, kcal27: null, peso26: 79, peso27: null,
              entreno26: null, entreno27: "con", entreno28: "sin", volumen27: 0.5, rm27: 116.7, duracion27: 60, esfuerzo27: 4, pecho27: 1, triceps27: 0.5, sueno26: 6.5, pasos27: 9000,
              fase19: null, fase20: "regla", fase28: "folicular", cicloDia28: 9 }
          );
        },
      },
      {
        nombre: "Por semana: media del peso, suma de entrenos y «cambio de peso» = media de esta semana menos la de la anterior",
        ejecutar: () => {
          const s = serieDePrueba();
          const peso = valores(s, "peso", "semana");
          const d = valores(s, "dPeso", "semana");
          const ses = valores(s, "sesiones", "dia"); // «entrenos» solo existe por semana: aunque se pida por día
          return comparar(
            { peso1: peso[0].valor, peso2: peso[1].valor, delta1: d[0].valor, delta2: d[1].valor, ses1: ses[0].valor, ses2: ses[1].valor, nSes: ses.length, rm: variable("rm:ex_press_banca_barra").agg, serie: variable("series:pecho").soloSemana },
            { peso1: 79.8, peso2: 79, delta1: null, delta2: -0.8, ses1: null, ses2: 1, nSes: 2, rm: "max", serie: true }
          );
        },
      },
      {
        nombre: "Pista: con menos de 14 días o 6 semanas, «aún no hay suficiente»; |r| < 0,2 sin relación; 0,2-0,4 débil; 0,4-0,6 pista; ≥ 0,6 clara",
        ejecutar: () => {
          const c = (p) => `${p.tipo}${p.fuerza ? ":" + p.fuerza : ""}${p.sube === null ? "" : p.sube ? ":sube" : ":baja"}`;
          return comparar(
            { poco: c(pista(0.9, 13, "dia")), pocoSemana: c(pista(0.9, 5, "semana")), nada: c(pista(0.15, 20, "dia")), debil: c(pista(0.2, 14, "dia")), media: c(pista(0.5, 14, "dia")), clara: c(pista(-0.65, 6, "semana")),
              r1: pearson([[1, 2], [2, 4], [3, 6]]), rMenos1: pearson([[1, 3], [2, 2], [3, 1]]), pocos: pearson([[1, 2], [2, 3]]) },
            { poco: "poco", pocoSemana: "poco", nada: "nada", debil: "pista:debil:sube", media: "pista:media:sube", clara: "pista:clara:baja", r1: 1, rMenos1: -1, pocos: 0 }
          );
        },
      },
      {
        nombre: "Medias por categoría (con / sin entreno) y tabla «más / menos X e Y: media de Z» con cuántas semanas hay detrás",
        ejecutar: () => {
          const s = serieDePrueba();
          const g = porCategoria(s, "entreno", "duracion");
          // Diez semanas a mano: proteína, entrenos y peso medio de cada una (cambio de peso desde la 2.ª).
          const P = [100, 150, 100, 150, 100, 150, 100, 150, 150, 150], S = [1, 1, 3, 3, 1, 1, 3, 3, 3, 3];
          const W = [80, 79.5, 79.4, 78.6, 78.6, 78.4, 78.3, 77.5, 77, 76.7];
          const semanas = P.map((p, k) => ({ inicio: `2026-0${Math.floor(k / 4) + 1}-${String(1 + (k % 4) * 7).padStart(2, "0")}`, dias: [{ prot: p, sesiones: S[k], peso: W[k] }] }));
          const tabla = tablaXYZ({ dias: [], semanas }, ["prot", "sesiones", "dPeso"], "semana", Infinity);
          // Medianas: proteína 150 y entrenos 3. «Más y más» (≥ las dos): semanas 3, 7, 8 y 9 → −0,8 −0,8 −0,5 −0,3 = −0,6 de media.
          return comparar(
            { sin: `${g[0].cat}:${g[0].n}`, con: `${g[1].cat}:${g[1].n}:${g[1].media}`, mx: tabla.medianaX, my: tabla.medianaY, aaN: tabla.celdas.aa.n, aa: tabla.celdas.aa.media, abN: tabla.celdas.ab.n, ab: tabla.celdas.ab.media, bbN: tabla.celdas.bb.n },
            { sin: "sin:0", con: "con:1:60", mx: 150, my: 3, aaN: 4, aa: -0.6, abN: 2, ab: null, bbN: 1 }
          );
        },
      },
    ],
  };
}

function grupoCuerpoInformes() {
  return {
    grupo: "Cuerpo: informes predefinidos y constructor",
    casos: [
      {
        nombre: "15 informes (11 sin ciclo: los tres del ciclo y «peso, kcal y sueño con las fases»); fin de semana = lunes − viernes; el peso de un día frente a los de alrededor",
        ejecutar: () => {
          const dias = [
            { fecha: "2026-10-16", dow: 4, peso: 80 }, { fecha: "2026-10-17", dow: 5, peso: null }, { fecha: "2026-10-18", dow: 6, peso: null },
            { fecha: "2026-10-19", dow: 0, peso: 81 }, { fecha: "2026-10-20", dow: 1, peso: null },
          ];
          const vecinos = [{ peso: 80 }, { peso: null }, { peso: 81 }, { peso: 80.5 }, { peso: null }, { peso: 79.5 }];
          const ids = INFORMES.map((it) => it.id);
          return comparar(
            // Los id, uno a uno: con ellos se buscan los textos y se guardan las estrellas en la cuenta, así que cambiar uno pierde favoritos.
            { total: INFORMES.length, ids: ids.join(" "), sinCiclo: informesVisibles(false).length, conCiclo: informesVisibles(true).length,
              finde: pesoFinDeSemana({ dias }, Infinity).map((q) => `${q.fecha}:${q.valor}`).join(","), desv: desviacionPeso(vecinos, 2), sinVecinos: desviacionPeso([{ peso: 80 }, { peso: 81 }], 0) },
            // vecinos del índice 2 (81): 80, 80,5 y 79,5 → media 80 → +1
            { total: 15, ids: "ce-prot ce-hidr ce-hechas pc-balance pc-finde pc-siguiente pe-fuerza pe-relativa pe-volumen ci-peso ci-comida ci-rinde m-sueno m-ciclo m-prot", sinCiclo: 11, conCiclo: 15, finde: "2026-10-19:1", desv: 1, sinVecinos: null }
          );
        },
      },
      {
        nombre: "Con pocos datos, los informes dicen «aún no hay suficiente» (y nunca rompen); el balance describe el cambio de peso, pero su relación con las kcal aún no",
        ejecutar: () => {
          const s = serieDePrueba();
          const r = INFORMES.map((it) => it.calc(s, { semanas: 13, periodo: "dia", objetivos: { kcal: 2000, prot: 120, carb: 200, fat: 60 } }));
          const de = (id) => r[INFORMES.findIndex((it) => it.id === id)];
          const prot = de("ce-prot"), balance = de("pc-balance");
          // Balance: dos semanas con pesaje (79,8 → 79 = −0,8 kg) y un solo día completo de comida (1.600 kcal).
          return comparar(
            { suficientes: INFORMES.filter((it, i) => r[i].suficiente).map((it) => it.id).join(","), todosConGrafica: r.every((x) => x.grafica && x.grafica.tipo), protCon: prot.cifras.nCon, protRef: prot.cifras.ref,
              balance: balance.cifras.cambio, balanceKcal: balance.cifras.kcalMedia, balancePista: balance.pista.tipo },
            { suficientes: "pc-balance", todosConGrafica: true, protCon: 0, protRef: 120, balance: -0.8, balanceKcal: 1600, balancePista: "poco" }
          );
        },
      },
      {
        nombre: "Constructor: 25 preguntas por temas; «entrenos» obliga a ir por semana; los marcadores toman el ejercicio y el músculo con datos",
        ejecutar: () => {
          const s = serieDePrueba();
          const m1 = resolverMontaje({ forma: "relacion", huecos: { v1: "sesiones", v2: "kcal" }, periodo: "dia" });
          const m2 = resolverMontaje({ forma: "categoria", huecos: { v1: "sueno", c: "fase" }, periodo: "semana" });
          const m3 = resolverMontaje({ forma: "libre", huecos: { v1: "sueno", v2: "kcal", v3: "esfuerzo", v4: "" }, periodo: "dia" });
          const h = completarHuecos({ v1: "rm", v2: "serie" }, s);
          return comparar(
            { preguntas: PREGUNTAS.length, ids: new Set(PREGUNTAS.map((p) => p.id)).size, formas: PREGUNTAS.every((p) => FORMAS[p.forma]), temas: TEMAS.every((x) => PREGUNTAS.some((p) => p.tema === x)),
              p1: `${m1.periodo}:${m1.soloSemana}`, p2: `${m2.forma}:${m2.periodo}:${m2.cat}:${m2.ids.join("/")}`, p3: `${m3.ids.length}:${m3.periodo}`, rm: h.v1, serie: h.v2 },
            { preguntas: 25, ids: 25, formas: true, temas: true, p1: "semana:sesiones", p2: "categoria:dia:fase:sueno", p3: "3:dia", rm: "rm:ex_press_banca_barra", serie: "series:pecho" }
          );
        },
      },
    ],
  };
}

const SLUGS_SIN_MUSCULO = ["head", "hair", "neck", "hands", "feet", "knees", "ankles", "tibialis"];

function grupoMapaCorporal() {
  return {
    grupo: "Cuerpo: mapa corporal",
    casos: [
      {
        nombre: "Los trazos van a los 14 grupos (oblicuos y abdominales → abdomen; upper-back → dorsales; trapecio → espalda alta), y los 14 se ven en hombre y en mujer",
        ejecutar: () => {
          const grupos = new Set(Object.values(SLUG_A_GRUPO));
          const sinGrupo = [];
          const faltan = [];
          ["hombre", "mujer"].forEach((g) => {
            const vistos = new Set();
            ["frente", "espalda"].forEach((lado) => Object.keys(TRAZADOS_MIT[g][lado].partes).forEach((slug) => {
              if (SLUG_A_GRUPO[slug]) vistos.add(SLUG_A_GRUPO[slug]);
              else if (!SLUGS_SIN_MUSCULO.includes(slug)) sinGrupo.push(`${g}:${slug}`);
            }));
            GRUPOS_MAPA.forEach((m) => { if (!vistos.has(m)) faltan.push(`${g}:${m}`); });
          });
          return comparar(
            { grupos: grupos.size, iguales: GRUPOS_MAPA.every((m) => grupos.has(m)), obliques: SLUG_A_GRUPO.obliques, abs: SLUG_A_GRUPO.abs, upper: SLUG_A_GRUPO["upper-back"], trapecio: SLUG_A_GRUPO.trapezius,
              sinGrupo: sinGrupo.join(","), faltan: faltan.join(","), contornos: ["hombre", "mujer"].every((g) => TRAZADOS_MIT[g].frente.contorno && TRAZADOS_MIT[g].espalda.contorno) },
            { grupos: 14, iguales: true, obliques: "abdomen", abs: "abdomen", upper: "dorsales", trapecio: "espalda_alta", sinGrupo: "", faltan: "", contornos: true }
          );
        },
      },
      {
        nombre: "Escala de cinco verdes (0 · 1-3 · 4-6 · 7-9 · 10+); series de una rutina; principal y secundarios de un ejercicio; hombre o mujer",
        ejecutar: () => {
          const ejercicioDe = (id) => EJERCICIOS_SEMILLA.find((e) => e.id === id) || null;
          const rutina = { ejercicios: [
            { ejercicioId: "ex_press_banca_barra", series: [{ tipo: "calentamiento" }, { tipo: "normal" }, { tipo: "normal" }, { tipo: "normal" }] },
            { ejercicioId: "no_existe", series: [{ tipo: "normal" }] },
          ] };
          const r = seriesDeRutina(rutina, ejercicioDe);
          const v = valoresDeEjercicio(ejercicioDe("ex_press_banca_barra"));
          return comparar(
            { niveles: [0, 0.5, 3, 3.4, 4, 6, 7, 9, 9.6, 10, 25].map(nivelSeries).join(","), cero: colorSeries(0), diez: colorSeries(12),
              pecho: r.pecho, triceps: r.triceps, hombros: r.hombros, otros: Object.keys(r).length, principal: v.pecho, secundario: v.triceps,
              mujer: generoMapa({ sexo: "mujer" }), hombre: generoMapa({ sexo: "hombre" }), sinSexo: generoMapa({}), sinPerfil: generoMapa(null) },
            // 3 series normales (la de calentamiento no cuenta): pecho 3, tríceps y hombros 1,5 cada uno
            { niveles: "0,1,1,1,2,2,3,3,4,4,4", cero: "#e6e2d6", diez: "#2f6b4f", pecho: 3, triceps: 1.5, hombros: 1.5, otros: 3, principal: 10, secundario: 5,
              mujer: "mujer", hombre: "hombre", sinSexo: "hombre", sinPerfil: "hombre" }
          );
        },
      },
    ],
  };
}

// ---------- FitDraft: el gimnasio dibujado (parte estética, 26-oct-2026) ----------
// Reparto de los 80 ejercicios en las 25 máquinas, la lista de una zona, las rutas, las zonas teñidas, la frase
// del monitor, la rutina de hoy y el paso entre ejercicios. Los órdenes esperados de las listas se calcularon a
// mano con las distancias entre los centros de las máquinas (prensa → sillas 91, rack 121, zona libre 140,
// glúteo 179, plataforma 190).
function grupoGimnasio() {
  const ejercicioDe = (id) => EJERCICIOS_SEMILLA.find((e) => e.id === id) || null;
  const lista = listaEjercicios(null);
  const sesionPaso = (hechas) => ({ ejercicios: hechas.map((h, i) => ({ inst: "i" + i, ejercicioId: "ex_prensa", series: h.map((x, k) => ({ id: "s" + i + k, hecha: !!x })) })) });
  return {
    grupo: "FitDraft: el gimnasio",
    casos: [
      {
        nombre: "Los 80 ejercicios de la biblioteca, cada uno en una sola de las 25 máquinas; los 15 músculos, cada uno en una sola zona",
        ejecutar: () => {
          const todos = ESTACIONES.flatMap((e) => e.ej);
          const ids = EJERCICIOS_SEMILLA.map((e) => e.id);
          const zonas = new Set(ZONAS.map((z) => z.id));
          const musculos = ZONAS.flatMap((z) => z.musculos);
          return comparar(
            { maquinas: ESTACIONES.length, enMaquinas: todos.length, distintos: new Set(todos).size, faltan: ids.filter((id) => !ESTACION_DE[id]).join(","), sobran: todos.filter((id) => !ids.includes(id)).join(","),
              zonasMal: ESTACIONES.filter((e) => !zonas.has(e.zona)).map((e) => e.id).join(","), musculos: musculos.length, musculosDistintos: new Set(musculos).size,
              sinZona: GRUPOS_MUSCULARES.filter((m) => !zonaDeMusculo(m)).join(","), gemelos: zonaDeMusculo("gemelos"), antebrazos: zonaDeMusculo("antebrazos") },
            { maquinas: 25, enMaquinas: 80, distintos: 80, faltan: "", sobran: "", zonasMal: "", musculos: 15, musculosDistintos: 15, sinZona: "", gemelos: "pierna", antebrazos: "brazos" }
          );
        },
      },
      {
        nombre: "Tocar la prensa: «Pierna» con Prensa de piernas primero, luego hack, extensión y el resto de cuádriceps, y después isquios, glúteos, gemelos y aductores",
        ejecutar: () => {
          const r = ejerciciosDeZona(lista, "pierna", "prensa");
          const conPropio = ejerciciosDeZona([...lista, { id: "exp_x", musculo: "cuadriceps" }, { id: "exp_y", musculo: "pecho" }], "pierna", "prensa");
          return comparar(
            { orden: r.join(","), propio: conPropio.indexOf("exp_x"), total: conPropio.length, sinPecho: conPropio.includes("exp_y") },
            { orden: "ex_prensa,ex_hack,ex_extension_cuadriceps,ex_sentadilla,ex_sentadilla_frontal,ex_sentadilla_goblet,ex_zancadas,ex_bulgara,ex_femoral_tumbado,ex_femoral_sentado,ex_peso_muerto,ex_peso_muerto_rumano,ex_hip_thrust,ex_hip_thrust_maquina,ex_patada_gluteo,ex_abductores,ex_gemelos_pie,ex_gemelos_sentado,ex_aductores",
              propio: 8, total: 20, sinPecho: false }
          );
        },
      },
      {
        nombre: "Tocar la zona (sin máquina): músculo a músculo en el orden de la biblioteca; tocar la torre empieza por las dominadas y no trae los fondos (son de pecho)",
        ejecutar: () => {
          const espalda = ejerciciosDeZona(lista, "espalda");
          const torre = ejerciciosDeZona(lista, "espalda", "torre");
          return comparar(
            { espalda: espalda.join(","), primeroTorre: torre[0], fondos: torre.includes("ex_fondos_paralelas"), totalTorre: torre.length, nada: ejerciciosDeZona(lista, "no-existe").length },
            { espalda: "ex_dominadas,ex_dominadas_lastradas,ex_dominadas_asistidas,ex_jalon_pecho,ex_jalon_estrecho,ex_remo_mancuerna,ex_pullover_polea,ex_remo_barra,ex_remo_sentado_polea,ex_remo_maquina,ex_remo_landmine,ex_encogimientos,ex_hiperextensiones",
              primeroTorre: "ex_dominadas", fondos: false, totalTorre: 13, nada: 0 }
          );
        },
      },
      {
        nombre: "Rutas: desde la entrada se llega a las 25 máquinas y a los 6 sitios por pasillos libres, empezando y acabando donde se pide",
        ejecutar: () => {
          const desde = [ENTRADA_DENTRO.x, ENTRADA_DENTRO.y];
          const mal = [];
          [...ESTACIONES, ...SITIOS].forEach((c) => {
            const p = puntoDe(c, desde);
            const ruta = aEstrella(desde[0], desde[1], p[0], p[1]);
            if (!libre(p[0], p[1]) || !ruta) { mal.push(c.id); return; }
            const fin = ruta[ruta.length - 1];
            if (ruta[0][0] !== desde[0] || ruta[0][1] !== desde[1] || fin[0] !== p[0] || fin[1] !== p[1]) mal.push(c.id + ":extremos");
            // Cada tramo, muestreado cada 4 unidades, pasa por sitio libre (con el margen del avatar menos 1).
            let choca = false;
            for (let k = 1; k < ruta.length && !choca; k++) {
              const [a, b] = [ruta[k - 1], ruta[k]];
              const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4);
              for (let q = 1; q < n && !choca; q++) if (!libre(a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n, 7)) choca = true;
            }
            if (choca) mal.push(c.id + ":choca");
          });
          return comparar({ mal: mal.join(","), dentroDeMaquina: libre(59, 216) }, { mal: "", dentroDeMaquina: false });
        },
      },
      {
        nombre: "La rutina como ruta: paradas en su orden, dos seguidos en la misma máquina son una parada; un propio va a la de su músculo; lo desconocido se salta",
        ejecutar: () => {
          const de = (id) => (id === "exp_curl" ? { id, musculo: "biceps" } : ejercicioDe(id));
          const p = paradasDeRutina(["ex_prensa", "ex_hack", "ex_jalon_pecho", "exp_curl", "ex_prensa", "no_existe"], de);
          return comparar(
            { paradas: p.map((x) => `${x.estacion}[${x.indices.join("+")}]`).join(" "), propio: estacionDeEjercicio({ id: "exp_z", musculo: "gemelos" }), nulo: estacionDeEjercicio(null) },
            { paradas: "prensa[0+1] jalon[2] banco-brazos[3] prensa[4]", propio: "prensa", nulo: null }
          );
        },
      },
      {
        nombre: "Entre ejercicios: al cerrar uno, el siguiente con series pendientes (o uno saltado de antes); nada si quedan series, si no existe o si todo está hecho",
        ejecutar: () => {
          const a = sesionPaso([[1, 1], [1, 0], [0]]);
          const b = sesionPaso([[0, 1], [1], [1, 1]]);
          const c = sesionPaso([[1], [1]]);
          const vacio = sesionPaso([[], [0]]);
          return comparar(
            { cerrarPrimero: JSON.stringify(pasoEntreEjercicios(a, "i0")), quedan: pasoEntreEjercicios(a, "i1"), saltado: JSON.stringify(pasoEntreEjercicios(b, "i2")), todo: pasoEntreEjercicios(c, "i1"),
              noExiste: pasoEntreEjercicios(a, "zz"), sinSeries: pasoEntreEjercicios(vacio, "i0") },
            { cerrarPrimero: '{"desde":0,"hacia":1}', quedan: null, saltado: '{"desde":2,"hacia":0}', todo: null, noExiste: null, sinSeries: null }
          );
        },
      },
      {
        nombre: "Zonas teñidas: entrenada esta semana, olvidada a los 14 días, sin tinte entre medias y si nunca; la cola cuenta",
        ejecutar: () => {
          const indice = { ejercicios: {
            ex_prensa: { ultima: { fecha: "2026-10-27" } },
            ex_jalon_pecho: { ultima: { fecha: "2026-10-10" } },
            ex_press_banca_barra: { ultima: { fecha: "2026-10-20" } },
            ex_plancha: { ultima: { fecha: "2026-10-14" } },
            no_existe: { ultima: { fecha: "2026-10-28" } },
          } };
          const cola = [{ inicio: "2026-10-26T18:00:00", ejercicios: [{ ejercicioId: "ex_curl_barra", series: [{ hecha: true }] }, { ejercicioId: "ex_cinta", series: [{ hecha: false }] }] }];
          const uv = ultimaVezPorZona(indice, ejercicioDe, cola);
          const e = estadoZonas({ ultimaVez: uv, hoy: "2026-10-28", inicioSemana: 1 });
          const dom = estadoZonas({ ultimaVez: uv, hoy: "2026-10-28", inicioSemana: 0 });
          return comparar(
            { pierna: e.pierna.estado, espalda: e.espalda.estado, diasEspalda: e.espalda.dias, pecho: e.pecho.estado, core: e.core.estado, brazos: e.brazos.estado, hombros: e.hombros.estado,
              diasHombros: e.hombros.dias, cardio: e.cardio.estado, ultima: uv.ultima, brazosDomingo: dom.brazos.estado },
            // La plancha, el 14: justo 14 días → olvidada. El «no_existe» del 28 cuenta como última sesión pero no tiñe nada.
            { pierna: "entrenada", espalda: "olvidada", diasEspalda: 18, pecho: "nada", core: "olvidada", brazos: "entrenada", hombros: "nada",
              diasHombros: null, cardio: "nada", ultima: "2026-10-28", brazosDomingo: "entrenada" }
          );
        },
      },
      {
        nombre: "El monitor: mucho tiempo sin venir a los 14 días; si no, el grupo más olvidado; si no, el saludo; una frase al día como mucho",
        ejecutar: () => {
          const estados = { pierna: { estado: "entrenada", dias: 1 }, espalda: { estado: "olvidada", dias: 18 }, core: { estado: "olvidada", dias: 30 }, pecho: { estado: "nada", dias: 8 } };
          const grupo = situacionMonitor({ estados, ultimaSesion: "2026-10-27", hoy: "2026-10-28" });
          const tiempo = situacionMonitor({ estados, ultimaSesion: "2026-10-14", hoy: "2026-10-28" });
          const trece = situacionMonitor({ estados: {}, ultimaSesion: "2026-10-15", hoy: "2026-10-28" });
          const nueva = situacionMonitor({ estados: {}, ultimaSesion: null, hoy: "2026-10-28" });
          const f1 = fraseMonitor({ estados, ultimaSesion: "2026-10-27", hoy: "2026-10-28", azar: () => 0.99 });
          const f2 = fraseMonitor({ estados: {}, ultimaSesion: null, hoy: "2026-10-28", guardada: f1, azar: () => 0 });
          const f3 = fraseMonitor({ estados: {}, ultimaSesion: null, hoy: "2026-10-29", guardada: f1, azar: () => 0 });
          return comparar(
            { grupo: grupo.situacion + ":" + grupo.grupo, tiempo: tiempo.situacion, trece: trece.situacion, nueva: nueva.situacion,
              f1: `${f1.situacion}:${f1.grupo}:${f1.indice}:${f1.nueva}`, f2: `${f2.situacion}:${f2.indice}:${f2.nueva}`, f3: `${f3.situacion}:${f3.indice}:${f3.nueva}:${f3.fecha}` },
            { grupo: "grupo:core", tiempo: "tiempo", trece: "normal", nueva: "normal",
              f1: "grupo:core:4:true", f2: "grupo:4:false", f3: "normal:0:true:2026-10-29" }
          );
        },
      },
      {
        nombre: "La rutina de hoy: primero las que no se han hecho nunca (en su orden); si no, la que hace más que no se hace; sin rutinas, ninguna",
        ejecutar: () => {
          const r = [{ id: "a", nombre: "Torso" }, { id: "b", nombre: "Pierna" }, { id: "c", nombre: "Brazos" }];
          const indice = { rutinas: { a: { fecha: "2026-10-20" }, b: { fecha: "2026-10-22" } } };
          return comparar(
            { nunca: rutinaDeHoy(r, indice).id, rotacion: rutinaDeHoy(r.slice(0, 2), indice).id, sinIndice: rutinaDeHoy(r, null).id, vacia: rutinaDeHoy([], indice) },
            { nunca: "c", rotacion: "a", sinIndice: "a", vacia: null }
          );
        },
      },
      {
        nombre: "El corcho: los días de esta semana con algún entreno, desde el primer día de la semana elegido",
        ejecutar: () => {
          const s = ["2026-10-26T18:00:00", "2026-10-28T09:00:00", "2026-10-25T18:00:00", "2026-11-02T18:00:00"].map((inicio) => ({ inicio }));
          const lunes = diasEntrenadosSemana(s, "2026-10-29", 1).map((x) => (x ? 1 : 0)).join("");
          const domingo = diasEntrenadosSemana(s, "2026-10-29", 0).map((x) => (x ? 1 : 0)).join("");
          return comparar({ lunes, domingo }, { lunes: "1010000", domingo: "1101000" });
        },
      },
    ],
  };
}

// ---------- Buzón de avisos (auditoría de noviembre de 2026, R8 y R17) ----------
// Qué decide la app, sin Firebase, sobre el documento que leen las funciones de notificaciones
// (logica/buzon-avisos.js). Que el tope de aparatos sea el mismo que el de firestore.rules lo comprueban las
// pruebas de las reglas (functions/pruebas-reglas/).
function grupoBuzonAvisos() {
  return {
    grupo: "Avisos: el buzón de las notificaciones",
    casos: [
      {
        nombre: "Al pulsar un aviso: el de pesaje abre el peso, y el de descongelar, el menú en el día del que habla",
        ejecutar: () => {
          // Hoy, viernes 25. Los menús duran 14 días desde su lunes: el del 21-dic llega al 3-ene; el del 23-nov acabó el 6-dic.
          const NADA = { hueco: null, inicio: null };
          const menu = (inicio) => ({ hueco: "h", inicio });
          const DE_AHORA = menu("2026-12-21");
          const ACABADO = menu("2026-11-23");
          const con = (aviso, dia, completo = DE_AHORA, simple = DE_AHORA) => {
            const r = destinoDeAviso({ aviso, dia }, { hoy: "2026-12-25", completo, simple });
            return r && `${r.destino}|${r.params === null ? "sin params" : r.params.dia || "hoy"}`;
          };
          const D = "aviso-descongelar";
          const MANANA = "2026-12-26";
          return comparar(
            {
              pesaje: con("recordatorio-pesaje", ""), pesajeConDia: con("recordatorio-pesaje", MANANA),
              manana: con(D, MANANA), trasMedianoche: con(D, "2026-12-25"), dosDiasDespues: con(D, "2026-12-24"),
              sinDia: con(D, ""), diaNulo: con(D, null), diaRaro: con(D, 20261226),
              soloSimple: con(D, MANANA, NADA), sinNinguno: con(D, MANANA, NADA, NADA), soloCompleto: con(D, MANANA, DE_AHORA, NADA),
              soloSimpleSinFecha: con(D, MANANA, NADA, menu(null)),
              completoAcabado: con(D, MANANA, ACABADO), completoAcabadoYSinSimple: con(D, MANANA, ACABADO, NADA),
              losDosAcabados: con(D, MANANA, ACABADO, ACABADO), acabadoYAvisoViejo: con(D, "2026-12-24", ACABADO),
              completoSinEmpezar: con(D, MANANA, menu("2026-12-28")), completoSinFecha: con(D, MANANA, menu(null)),
              desconocido: con("aviso-de-otra-version", MANANA),
            },
            {
              pesaje: "perfil-peso|sin params", pesajeConDia: "perfil-peso|sin params",
              manana: "menu|2026-12-26", trasMedianoche: "menu|2026-12-25", dosDiasDespues: "menu|hoy",
              sinDia: "menu|hoy", diaNulo: "menu|hoy", diaRaro: "menu|hoy",
              soloSimple: "menu-simple|2026-12-26", sinNinguno: "menu|2026-12-26", soloCompleto: "menu|2026-12-26",
              soloSimpleSinFecha: "menu-simple|2026-12-26",
              completoAcabado: "menu-simple|2026-12-26", completoAcabadoYSinSimple: "menu|2026-12-26",
              losDosAcabados: "menu|2026-12-26", acabadoYAvisoViejo: "menu-simple|hoy",
              completoSinEmpezar: "menu-simple|2026-12-26", completoSinFecha: "menu|2026-12-26",
              desconocido: null,
            }
          );
        },
      },
      {
        nombre: "El aviso que viene en la «#» de la dirección, y nada si no se ha abierto desde uno",
        ejecutar: () => {
          const v = (hash) => { const a = avisoDeLaDireccion(hash); return a && `${a.aviso}|${a.dia}`; };
          return comparar(
            {
              conDia: v("#aviso=aviso-descongelar&dia=2026-12-26"), sinDia: v("#aviso=recordatorio-pesaje&dia="), sinCampo: v("#aviso=recordatorio-pesaje"),
              vacia: v(""), otra: v("#dia=2026-12-26"), nada: v(undefined),
            },
            { conDia: "aviso-descongelar|2026-12-26", sinDia: "recordatorio-pesaje|", sinCampo: "recordatorio-pesaje|null", vacia: null, otra: null, nada: null }
          );
        },
      },
      {
        nombre: "Hace falta buzón si hay al menos un aviso activado",
        ejecutar: () => comparar(
          {
            pesaje: quiereAvisos({ pesaje: true, descongelar: false }),
            descongelar: quiereAvisos({ pesaje: undefined, descongelar: true }),
            ambos: quiereAvisos({ pesaje: true, descongelar: true }),
            ninguno: quiereAvisos({ pesaje: false, descongelar: false }),
            vacio: quiereAvisos({}),
          },
          { pesaje: true, descongelar: true, ambos: true, ninguno: false, vacio: false }
        ),
      },
      {
        nombre: "La firma: interruptores como sí/no y el día local (también justo antes y después de medianoche)",
        ejecutar: () => {
          // 5 de noviembre a las 23:59 y 1 de enero a las 00:05, en la hora del dispositivo (meses desde 0).
          const noche = firmaBuzon({ token: "t1", idioma: "es", pesaje: 1, descongelar: undefined }, new Date(2026, 10, 5, 23, 59));
          const madrugada = firmaBuzon({ token: "t1", idioma: "eu", pesaje: false, descongelar: true }, new Date(2026, 0, 1, 0, 5));
          return comparar(
            { token: noche.token, idioma: noche.idioma, pesaje: noche.pesaje, descongelar: noche.descongelar, dia: noche.dia, diaMadrugada: madrugada.dia, idiomaMadrugada: madrugada.idioma },
            { token: "t1", idioma: "es", pesaje: true, descongelar: false, dia: "2026-11-05", diaMadrugada: "2026-01-01", idiomaMadrugada: "eu" }
          );
        },
      },
      {
        nombre: "Se reescribe el buzón si cambia el día, el token, el idioma o un interruptor; no si es todo igual",
        ejecutar: () => {
          const hoy = new Date(2026, 10, 5, 10, 0);
          const base = { token: "t1", idioma: "es", pesaje: true, descongelar: false };
          const guardada = firmaBuzon(base, hoy);
          const nueva = (cambios, fecha = hoy) => firmaBuzon({ ...base, ...cambios }, fecha);
          return comparar(
            {
              igual: buzonAlDia(guardada, nueva({})),
              otroDia: buzonAlDia(guardada, nueva({}, new Date(2026, 10, 6, 8, 0))),
              otroToken: buzonAlDia(guardada, nueva({ token: "t2" })),
              otroIdioma: buzonAlDia(guardada, nueva({ idioma: "ca" })),
              otroInterruptor: buzonAlDia(guardada, nueva({ descongelar: true })),
              sinFirma: buzonAlDia(null, nueva({})),
              firmaRara: buzonAlDia("texto", nueva({})),
              firmaSinDia: buzonAlDia({ token: "t1", idioma: "es", pesaje: true, descongelar: false }, nueva({})),
            },
            { igual: true, otroDia: false, otroToken: false, otroIdioma: false, otroInterruptor: false, sinFirma: false, firmaRara: false, firmaSinDia: false }
          );
        },
      },
      {
        nombre: "Hacer sitio a un aparato: va al final, sin repetidos ni basura, y salen los más antiguos",
        ejecutar: () => {
          const diez = Array.from({ length: 10 }, (_, i) => "t" + i);
          const doce = Array.from({ length: 12 }, (_, i) => "t" + i);
          const lleno = tokensConSitio(diez, "n");
          const muyLleno = tokensConSitio(doce, "n");
          return comparar(
            {
              tope: MAX_DISPOSITIVOS,
              cabe: tokensConSitio(["a", "b"], "c").join(","),
              repetido: tokensConSitio(["a", "c", "b"], "c").join(","),
              basura: tokensConSitio(["a", 5, null, "", "b"], "c").join(","),
              sinLista: tokensConSitio(undefined, "c").join(","),
              listaRara: tokensConSitio("texto", "c").join(","),
              // 10 guardados + 1 nuevo: se queda t1…t9 y el nuevo (sale t0, el más antiguo).
              llenoLargo: lleno.length, llenoPrimero: lleno[0], llenoUltimo: lleno[9],
              // 12 (más de los que dejan las reglas, si alguna vez se baja el tope): t3…t11 y el nuevo.
              muyLlenoLargo: muyLleno.length, muyLlenoPrimero: muyLleno[0],
              soloUno: tokensConSitio(["a", "b"], "c", 1).join(","),
            },
            {
              tope: 10, cabe: "a,b,c", repetido: "a,b,c", basura: "a,b,c", sinLista: "c", listaRara: "c",
              llenoLargo: 10, llenoPrimero: "t1", llenoUltimo: "n", muyLlenoLargo: 10, muyLlenoPrimero: "t3", soloUno: "c",
            }
          );
        },
      },
      // ---------- Tanda A: los fallos F1-F4 de la revisión independiente y la limpieza del token de antes ----------
      {
        nombre: "Claves del aparato: la firma y la limpieza llevan el uid al final (Eliminar cuenta las borra); la de estrenar token es del navegador",
        ejecutar: () => {
          // El mismo filtro que limpiarDispositivoDeLaCuenta (auth-bootstrap.jsx) para la cuenta «abc».
          const seBorraConLaCuenta = (k) => k.startsWith("fooddraft:") && k.endsWith(":abc");
          return comparar(
            {
              firma: claveFirmaBuzon("abc"), limpieza: claveTokenDeAntesBorrado("abc"),
              firmaSeBorra: seBorraConLaCuenta(claveFirmaBuzon("abc")),
              limpiezaSeBorra: seBorraConLaCuenta(claveTokenDeAntesBorrado("abc")),
              estrenarEsDelAparato: CLAVE_ESTRENAR_TOKEN.startsWith("fooddraft:"),
              estrenarSeBorra: seBorraConLaCuenta(CLAVE_ESTRENAR_TOKEN),
            },
            {
              firma: "fooddraft:buzon-avisos:abc", limpieza: "fooddraft:push-token-v1-borrado:abc",
              firmaSeBorra: true, limpiezaSeBorra: true, estrenarEsDelAparato: true, estrenarSeBorra: false,
            }
          );
        },
      },
      {
        nombre: "F3: «En este aparato no te llegan» solo con algún aviso activado y sin el permiso; bloqueado, se explica; sin soporte, nada",
        ejecutar: () => {
          const estado = (soporta, permiso) => estadoDelPermiso({ soporta, permiso });
          return comparar(
            {
              sinSoporte: estado(false, "granted"), concedido: estado(true, "granted"), bloqueado: estado(true, "denied"),
              sinPedir: estado(true, "default"), desconocido: estado(true, undefined),
              ofreceBoton: avisoEsteAparato({ quiere: true, estado: "sin-pedir" }),
              explicaBloqueo: avisoEsteAparato({ quiere: true, estado: "bloqueado" }),
              yaLlegan: avisoEsteAparato({ quiere: true, estado: "concedido" }),
              sinSoporteNada: avisoEsteAparato({ quiere: true, estado: "sin-soporte" }),
              sinAvisosNada: avisoEsteAparato({ quiere: false, estado: "sin-pedir" }),
            },
            {
              sinSoporte: "sin-soporte", concedido: "concedido", bloqueado: "bloqueado", sinPedir: "sin-pedir", desconocido: "sin-pedir",
              ofreceBoton: "recibir", explicaBloqueo: "bloqueado", yaLlegan: null, sinSoporteNada: null, sinAvisosNada: null,
            }
          );
        },
      },
      {
        nombre: "F2 y limpieza: tras cerrar sesión, con permiso se estrena token (también si la cuenta nueva no quiere avisos); el token de antes se borra una vez",
        ejecutar: () => {
          const pasos = (entrada) => {
            const p = planSincronizacion(entrada);
            return [p.revocar && "revocar", p.pedirToken && "pedir", p.limpiarTokenDeAntes && "limpiar"].filter(Boolean).join("+") || "nada";
          };
          return comparar(
            {
              deSiempre: pasos({ quiere: true, puedeRecibir: true, estrenar: null, tokenDeAntesBorrado: "1" }),
              trasSalirConAvisos: pasos({ quiere: true, puedeRecibir: true, estrenar: "1", tokenDeAntesBorrado: "1" }),
              trasSalirSinAvisos: pasos({ quiere: false, puedeRecibir: true, estrenar: "1", tokenDeAntesBorrado: "1" }),
              // Sin permiso el navegador no enseña nada: la marca espera a que lo haya.
              trasSalirSinPermiso: pasos({ quiere: true, puedeRecibir: false, estrenar: "1", tokenDeAntesBorrado: "1" }),
              primeraVez: pasos({ quiere: true, puedeRecibir: true, estrenar: null, tokenDeAntesBorrado: null }),
              // La limpieza no depende de los avisos ni del permiso.
              primeraVezSinNada: pasos({ quiere: false, puedeRecibir: false, estrenar: null, tokenDeAntesBorrado: null }),
            },
            {
              deSiempre: "pedir", trasSalirConAvisos: "revocar+pedir", trasSalirSinAvisos: "revocar", trasSalirSinPermiso: "nada",
              primeraVez: "pedir+limpiar", primeraVezSinNada: "limpiar",
            }
          );
        },
      },
      {
        nombre: "F1: sin avisos, se borra el buzón si este aparato tiene firma (también la que deja quitar los dos avisos sin haber escrito nunca)",
        ejecutar: () => {
          const hoy = new Date(2026, 10, 6, 10, 0);
          const firma = firmaBuzon({ token: "t1", idioma: "es", pesaje: true, descongelar: true }, hoy);
          const sinToken = firmaBuzon({ token: null, idioma: "es", pesaje: true, descongelar: false }, hoy);
          const marca = firmaAlQuitarAvisos(null);
          const sinAvisos = (anterior) => decidirBuzon({ quiere: false, token: null, anterior, idioma: "es", pesaje: false, descongelar: false }, hoy).accion;
          const vuelve = decidirBuzon({ quiere: true, token: "t1", anterior: marca, idioma: "es", pesaje: true, descongelar: false }, hoy);
          // Quitar los dos con firma ya escrita hoy. Si el borrado llegó al servidor pero no se confirmó aquí, y ese mismo
          // día los avisos vuelven a estar activados con exactamente lo de antes, hay que escribir: con la firma de antes
          // tal cual, decidirBuzon decía «nada» (hoy ya escrito) y este aparato se quedaba fuera hasta el día siguiente.
          const trasQuitar = firmaAlQuitarAvisos(firma);
          const mismosAvisos = (token) =>
            decidirBuzon({ quiere: true, token, anterior: trasQuitar, idioma: "es", pesaje: true, descongelar: true }, hoy);
          return comparar(
            {
              sinFirma: sinAvisos(null), conFirma: sinAvisos(firma), conFirmaSinToken: sinAvisos(sinToken), conMarca: sinAvisos(marca),
              marcaBorrar: marca.borrar, marcaToken: marca.token, firmaRara: firmaAlQuitarAvisos("texto").borrar,
              // Si ya había firma, se conserva su token (para sacarlo al cerrar sesión), pero nunca queda al día.
              quitarToken: trasQuitar.token, quitarDia: trasQuitar.dia, quitarBorrar: trasQuitar.borrar,
              noCambiaLaOriginal: firma.dia, quitarSinAvisos: sinAvisos(trasQuitar),
              vuelveMismoToken: mismosAvisos("t1").accion, vuelveMismoTokenQuitar: mismosAvisos("t1").quitar,
              vuelveSinPermiso: mismosAvisos(null).accion, saleTrasQuitar: decidirAlSalir(trasQuitar).quitar,
              // Con la marca puesta y un aviso de nuevo encendido, se escribe (la marca no es una firma al día).
              vuelveAccion: vuelve.accion, vuelveQuitar: vuelve.quitar,
            },
            {
              sinFirma: "nada", conFirma: "borrar", conFirmaSinToken: "borrar", conMarca: "borrar",
              marcaBorrar: true, marcaToken: null, firmaRara: true,
              quitarToken: "t1", quitarDia: null, quitarBorrar: true, noCambiaLaOriginal: "2026-11-06", quitarSinAvisos: "borrar",
              vuelveMismoToken: "escribir", vuelveMismoTokenQuitar: null, vuelveSinPermiso: "actualizarSinToken", saleTrasQuitar: "t1",
              vuelveAccion: "escribir", vuelveQuitar: null,
            }
          );
        },
      },
      {
        nombre: "Con token: se escribe la primera vez, al cambiar de día y si el navegador lo renueva (el viejo sale); igual y el mismo día, nada",
        ejecutar: () => {
          const hoy = new Date(2026, 10, 6, 10, 0);
          const base = { idioma: "es", pesaje: true, descongelar: false };
          const anterior = firmaBuzon({ token: "t1", ...base }, hoy);
          const decidir = (token, previa, fecha = hoy) => decidirBuzon({ quiere: true, token, anterior: previa, ...base }, fecha);
          const primera = decidir("t1", null);
          const renovado = decidir("t2", anterior);
          const otroDia = decidir("t1", anterior, new Date(2026, 10, 7, 9, 0));
          const trasSinToken = decidir("t1", firmaBuzon({ token: null, ...base }, hoy));
          return comparar(
            {
              igual: decidir("t1", anterior).accion,
              primera: primera.accion, primeraQuitar: primera.quitar, primeraDia: primera.firma.dia,
              renovado: renovado.accion, renovadoQuitar: renovado.quitar, renovadoToken: renovado.firma.token,
              otroDia: otroDia.accion, otroDiaQuitar: otroDia.quitar,
              // De «sin permiso» a «con permiso» (botón «Recibirlos aquí»): se escribe y no hay token viejo que quitar.
              trasSinToken: trasSinToken.accion, trasSinTokenQuitar: trasSinToken.quitar,
            },
            {
              igual: "nada", primera: "escribir", primeraQuitar: null, primeraDia: "2026-11-06",
              renovado: "escribir", renovadoQuitar: "t1", renovadoToken: "t2", otroDia: "escribir", otroDiaQuitar: null,
              trasSinToken: "escribir", trasSinTokenQuitar: null,
            }
          );
        },
      },
      {
        nombre: "F4: sin permiso (o sin token) se actualizan idioma e interruptores sin tocar la lista, como mucho una vez al día si nada cambia",
        ejecutar: () => {
          const hoy = new Date(2026, 10, 6, 10, 0);
          const base = { idioma: "es", pesaje: true, descongelar: true };
          const decidir = (cambios, previa, fecha = hoy) => decidirBuzon({ quiere: true, token: null, anterior: previa, ...base, ...cambios }, fecha);
          const previa = firmaBuzon({ token: null, ...base }, hoy);
          const primera = decidir({}, null);
          // El aparato tenía token y ha perdido el permiso: se actualiza igual y su token no se toca (si ya no sirve,
          // las funciones lo quitan cuando FCM lo dé por muerto).
          const perdioPermiso = decidir({}, firmaBuzon({ token: "t1", ...base }, hoy));
          return comparar(
            {
              primera: primera.accion, primeraToken: primera.firma.token, primeraIdioma: primera.firma.idioma,
              igual: decidir({}, previa).accion,
              otroIdioma: decidir({ idioma: "gl" }, previa).accion,
              apagaUno: decidir({ descongelar: false }, previa).accion,
              otroDia: decidir({}, previa, new Date(2026, 10, 7, 9, 0)).accion,
              perdioPermiso: perdioPermiso.accion, perdioPermisoQuitar: perdioPermiso.quitar ?? null,
              tokenVacio: decidirBuzon({ quiere: true, token: "", anterior: null, ...base }, hoy).accion,
            },
            {
              primera: "actualizarSinToken", primeraToken: null, primeraIdioma: "es", igual: "nada",
              otroIdioma: "actualizarSinToken", apagaUno: "actualizarSinToken", otroDia: "actualizarSinToken",
              perdioPermiso: "actualizarSinToken", perdioPermisoQuitar: null, tokenVacio: "actualizarSinToken",
            }
          );
        },
      },
      {
        nombre: "F2: al cerrar sesión sale el token de la firma y la firma se queda sin token; sin token que sacar, no se toca nada",
        ejecutar: () => {
          const firma = firmaBuzon({ token: "t1", idioma: "ca", pesaje: false, descongelar: true }, new Date(2026, 10, 6, 10, 0));
          const salir = decidirAlSalir(firma);
          const sinToken = decidirAlSalir({ ...firma, token: null });
          return comparar(
            {
              quitar: salir.quitar, despuesToken: salir.firma.token, despuesIdioma: salir.firma.idioma, despuesDia: salir.firma.dia,
              noCambiaLaOriginal: firma.token,
              sinTokenQuitar: sinToken.quitar, sinTokenFirma: sinToken.firma,
              sinFirma: decidirAlSalir(null).quitar, marca: decidirAlSalir(firmaAlQuitarAvisos(null)).quitar, rara: decidirAlSalir("texto").quitar,
            },
            {
              quitar: "t1", despuesToken: null, despuesIdioma: "ca", despuesDia: "2026-11-06", noCambiaLaOriginal: "t1",
              sinTokenQuitar: null, sinTokenFirma: null, sinFirma: null, marca: null, rara: null,
            }
          );
        },
      },
      // ---------- Tanda B (M2): lo justo del seguimiento de peso, para que la función no abra `data-v1` ----------
      {
        nombre: "Datos de pesaje para el buzón: frecuencia, pausa y fecha de la última pesada (nunca una posterior a hoy); nada con el recordatorio apagado",
        ejecutar: () => {
          // Viernes 6 de noviembre de 2026 por la mañana, hora local del aparato.
          const hoy = new Date(2026, 10, 6, 10, 0);
          const datos = (pesaje, pesoTracking, fecha = hoy) => {
            const d = datosPesajeBuzon({ pesaje, pesoTracking }, fecha);
            return [d.pesoVecesSemana, d.pesoPausado, d.ultimaPesada].join("|");
          };
          // Una pesada de hoy y otra de mañana (guardada por un aparato con el reloj adelantado).
          const conFutura = { vecesSemana: 3, pausas: [], entradas: [{ fecha: "2026-11-06" }, { fecha: "2026-11-07" }] };
          // Dos por semana, una pausa cerrada y otra abierta, tres pesadas sin ordenar (la mayor es la del 4).
          const lleno = {
            vecesSemana: 2,
            pausas: [{ inicio: "2026-10-01", fin: "2026-10-05" }, { inicio: "2026-11-01", fin: null }],
            entradas: [{ fecha: "2026-11-02", peso: 70 }, { fecha: "2026-11-04", peso: 69.8 }, { fecha: "2026-11-03", peso: 70.1 }],
          };
          return comparar(
            {
              lleno: datos(true, lleno),
              // Solo estas tres claves: nunca el peso ni nada más del seguimiento.
              claves: Object.keys(datosPesajeBuzon({ pesaje: true, pesoTracking: lleno }, hoy)).sort().join(","),
              apagado: datos(false, lleno),
              sinSeguimiento: datos(true, undefined),
              recienEmpezado: datos(true, { vecesSemana: 3, pausas: [], entradas: [] }),
              pausaCerrada: datos(true, { vecesSemana: 3, pausas: [{ inicio: "2026-10-01", fin: "2026-10-05" }], entradas: [{ fecha: "2026-11-06" }] }),
              // Frecuencia desconocida → 3 (como esDiaSugeridoPeso); pausas que no son lista; fechas mal escritas, fuera.
              raro: datos(true, { vecesSemana: 7, pausas: "no", entradas: [null, { fecha: "6/11/2026" }, { fecha: 20261106 }, {}, { fecha: "2026-11-01" }] }),
              sinFechasBuenas: datos(true, { entradas: [{ fecha: "ayer" }] }),
              // La de mañana no tapa la de hoy (si no, la función avisaría a quien ya se ha pesado); solo futuras, ninguna;
              // y al día siguiente (pasada la medianoche) ya cuenta.
              futura: datos(true, conFutura),
              soloFutura: datos(true, { vecesSemana: 3, pausas: [], entradas: [{ fecha: "2026-11-09" }] }),
              alDiaSiguiente: datos(true, conFutura, new Date(2026, 10, 7, 0, 5)),
            },
            {
              lleno: "2|true|2026-11-04", claves: "pesoPausado,pesoVecesSemana,ultimaPesada", apagado: "|false|",
              sinSeguimiento: "|false|", recienEmpezado: "3|false|", pausaCerrada: "3|false|2026-11-06",
              raro: "3|false|2026-11-01", sinFechasBuenas: "3|false|",
              futura: "3|false|2026-11-06", soloFutura: "3|false|", alDiaSiguiente: "3|false|2026-11-07",
            }
          );
        },
      },
      {
        nombre: "La frecuencia del buzón da los mismos días de pesaje que el seguimiento (esDiaSugeridoPeso), también con valores raros",
        ejecutar: () => {
          // Semana del lunes 2 al domingo 8 de noviembre de 2026. La función decide «hoy toca» con la frecuencia del
          // buzón; antes, con la de `data-v1`. Tienen que coincidir siempre.
          const semana = Array.from({ length: 7 }, (_, i) => new Date(2026, 10, 2 + i, 9, 0));
          const frecuenciaBuzon = (v) => datosPesajeBuzon({ pesaje: true, pesoTracking: { vecesSemana: v } }).pesoVecesSemana;
          let distintos = 0;
          for (const v of [2, 3, undefined, null, 7, "2", "3", 2.5]) {
            for (const dia of semana) if (esDiaDePesaje(v, dia) !== esDiaDePesaje(frecuenciaBuzon(v), dia)) distintos++;
          }
          const diasQueTocan = (v) => semana.filter((d) => esDiaDePesaje(frecuenciaBuzon(v), d)).map((d) => d.getDate()).join(",");
          return comparar(
            { distintos, dos: diasQueTocan(2), tres: diasQueTocan(3) },
            // 2 por semana: lunes 2 y jueves 5; 3 por semana: lunes 2, miércoles 4 y viernes 6.
            { distintos: 0, dos: "2,5", tres: "2,4,6" }
          );
        },
      },
      {
        nombre: "La firma y los campos del buzón llevan los datos de pesaje con la forma de las reglas; vacíos con el recordatorio apagado",
        ejecutar: () => {
          const hoy = new Date(2026, 10, 6, 10, 0);
          const firma = (cambios) => firmaBuzon({ token: "t1", idioma: "es", pesaje: true, descongelar: false, ...cambios }, hoy);
          const peso = (f) => [f.pesoVecesSemana, f.pesoPausado, f.ultimaPesada].join("|");
          const buena = firma({ pesoVecesSemana: 2, pesoPausado: true, ultimaPesada: "2026-11-05" });
          const apagado = firma({ pesaje: false, pesoVecesSemana: 2, pesoPausado: true, ultimaPesada: "2026-11-05" });
          const campos = camposBuzon(buena);
          const camposApagado = camposBuzon(apagado);
          return comparar(
            {
              buena: peso(buena), dia: buena.dia,
              apagado: peso(apagado),
              // Lo que no tenga la forma de las reglas se queda vacío (si no, se rechazaría el buzón entero).
              raros: peso(firma({ pesoVecesSemana: 4, pesoPausado: "sí", ultimaPesada: "5/11/2026" })),
              textoTres: peso(firma({ pesoVecesSemana: "3" })),
              // Sin los datos (quien llama no los pasa): vacíos. Por eso app.jsx y Ajustes los pasan siempre.
              sinDatos: peso(firma({})),
              // Los campos: los seis, sin token ni día; también los de pesaje vacíos (un `merge` conservaría los de antes).
              claves: Object.keys(campos).sort().join(","),
              campos: [campos.idioma, campos.pesaje, campos.descongelar, campos.pesoVecesSemana, campos.pesoPausado, campos.ultimaPesada].join("|"),
              clavesApagado: Object.keys(camposApagado).length,
              camposApagado: [camposApagado.pesoVecesSemana, camposApagado.pesoPausado, camposApagado.ultimaPesada].join("|"),
            },
            {
              buena: "2|true|2026-11-05", dia: "2026-11-06", apagado: "|false|", raros: "|false|", textoTres: "|false|",
              sinDatos: "|false|", claves: "descongelar,idioma,pesaje,pesoPausado,pesoVecesSemana,ultimaPesada",
              campos: "es|true|false|2|true|2026-11-05", clavesApagado: 6, camposApagado: "|false|",
            }
          );
        },
      },
      {
        nombre: "Con el recordatorio activado, pesarse, pausar, cambiar la frecuencia o cerrar el ciclo reescriben el buzón; corregir el peso de hoy, no; apagado, nada",
        ejecutar: () => {
          const hoy = new Date(2026, 10, 6, 10, 0);
          // Seguimiento de partida: 3 por semana, sin pausas, última pesada el miércoles 4.
          const pt = { vecesSemana: 3, pausas: [], entradas: [{ fecha: "2026-11-04", peso: 70 }] };
          const pesado = { ...pt, entradas: [...pt.entradas, { fecha: "2026-11-06", peso: 69.9 }] };
          const decidir = ({ token = "t1", anterior, pesaje = true, descongelar = false, seguimiento }) =>
            decidirBuzon(
              { quiere: pesaje || descongelar, token, anterior, idioma: "es", pesaje, descongelar, ...datosPesajeBuzon({ pesaje, pesoTracking: seguimiento }, hoy) },
              hoy
            );
          const anterior = decidir({ anterior: null, seguimiento: pt }).firma;
          const sePesa = decidir({ anterior, seguimiento: pesado });
          const pausa = decidir({ anterior, seguimiento: { ...pt, pausas: [{ inicio: "2026-11-06", fin: null, motivo: "" }] } });
          const cierra = decidir({ anterior, seguimiento: { ...pt, entradas: [] } });
          // Solo descongelar: el seguimiento no se mira.
          const anteriorApagado = decidir({ anterior: null, pesaje: false, descongelar: true, seguimiento: pt }).firma;
          const enciende = decidir({ anterior: anteriorApagado, descongelar: true, seguimiento: pt });
          // Una firma de antes de la tanda B (sin los datos de pesaje): se reescribe una vez y después ya está al día.
          const vieja = { token: "t1", idioma: "es", pesaje: true, descongelar: false, dia: "2026-11-06" };
          const trasVieja = decidir({ anterior: vieja, seguimiento: pt });
          // F4: desde un aparato sin permiso, pesarse también llega al buzón (sin tocar la lista).
          const sinPermiso = decidir({ token: null, anterior: decidir({ token: null, anterior: null, seguimiento: pt }).firma, seguimiento: pesado });
          return comparar(
            {
              igual: decidir({ anterior, seguimiento: pt }).accion,
              sePesa: sePesa.accion, sePesaFecha: sePesa.firma.ultimaPesada, sePesaQuitar: sePesa.quitar,
              corrigeHoy: decidir({ anterior: sePesa.firma, seguimiento: { ...pesado, entradas: [pt.entradas[0], { fecha: "2026-11-06", peso: 69.6 }] } }).accion,
              pausa: pausa.accion, pausaPausado: pausa.firma.pesoPausado,
              frecuencia: decidir({ anterior, seguimiento: { ...pt, vecesSemana: 2 } }).accion,
              cierra: cierra.accion, cierraFecha: cierra.firma.ultimaPesada,
              apagadoSePesa: decidir({ anterior: anteriorApagado, pesaje: false, descongelar: true, seguimiento: pesado }).accion,
              apagadoDatos: [anteriorApagado.pesoVecesSemana, anteriorApagado.pesoPausado, anteriorApagado.ultimaPesada].join("|"),
              enciende: enciende.accion, enciendeDatos: [enciende.firma.pesoVecesSemana, enciende.firma.pesoPausado, enciende.firma.ultimaPesada].join("|"),
              vieja: trasVieja.accion, despuesDeVieja: decidir({ anterior: trasVieja.firma, seguimiento: pt }).accion,
              sinPermiso: sinPermiso.accion, sinPermisoFecha: sinPermiso.firma.ultimaPesada,
            },
            {
              igual: "nada", sePesa: "escribir", sePesaFecha: "2026-11-06", sePesaQuitar: null, corrigeHoy: "nada",
              pausa: "escribir", pausaPausado: true, frecuencia: "escribir", cierra: "escribir", cierraFecha: null,
              apagadoSePesa: "nada", apagadoDatos: "|false|", enciende: "escribir", enciendeDatos: "3|false|2026-11-04",
              vieja: "escribir", despuesDeVieja: "nada", sinPermiso: "actualizarSinToken", sinPermisoFecha: "2026-11-06",
            }
          );
        },
      },
    ],
  };
}

// ---------- Qué Firebase usa la app: el real, el de pruebas o los emuladores (punto 15b-3a, D6) ----------
// logica/entorno-firebase.js decide, con la dirección, si la app habla con las cuentas reales, con el proyecto de pruebas o
// con los emuladores de las pruebas con código (ci/pruebas-app/). Es la única barrera entre las cuentas reales y lo que se
// prueba: aquí se comprueba que **en producción el modo emulador no puede activarse** (ni escribiendo `?emulador=1`), que
// en local solo lo activa `?emulador=1` exacto, que los puertos y el proyecto coinciden con firebase.json y functions/, y
// que auth-bootstrap.jsx solo conecta los emuladores dentro de ese caso. Lo esperado sale de leer la regla: host fuera de
// la lista → «produccion»; host de la lista → «emulador» solo si `emulador` vale "1" (el primero, si se repite), si no
// «pruebas».
function grupoEntornoFirebase() {
  const entorno = (hostname, search) => entornoFirebase({ hostname, search });
  return {
    grupo: "Entorno de Firebase (producción, pruebas, emuladores)",
    casos: [
      {
        nombre: "Un host que no es local es producción, también con ?emulador=1 (GitHub Pages, un dominio que lo imita, otra IP)",
        ejecutar: () => comparar(
          {
            pages: entorno("pablodiazblanco.github.io", ""),
            pagesConEmulador: entorno("pablodiazblanco.github.io", "?emulador=1"),
            webApp: entorno("rueda-de-platos.web.app", "?emulador=1"),
            // Empieza por «localhost» pero no lo es: la lista se compara entera, no por el principio.
            imitaLocal: entorno("localhost.ejemplo.com", "?emulador=1"),
            otraIp: entorno("127.0.0.2", "?emulador=1"),
            redLocal: entorno("192.168.1.20", "?emulador=1"),
            vacio: entorno("", "?emulador=1"),
            sinNada: entornoFirebase(),
          },
          {
            pages: "produccion", pagesConEmulador: "produccion", webApp: "produccion", imitaLocal: "produccion",
            otraIp: "produccion", redLocal: "produccion", vacio: "produccion", sinNada: "produccion",
          }
        ),
      },
      {
        nombre: "En local: sin el parámetro, el proyecto de pruebas; con ?emulador=1 exacto, los emuladores (en los tres hosts)",
        ejecutar: () => comparar(
          {
            hosts: HOSTS_LOCALES.join(","),
            localhost: entorno("localhost", ""),
            ip: entorno("127.0.0.1", ""),
            ipv6: entorno("[::1]", ""),
            localhostEmulador: entorno("localhost", "?emulador=1"),
            ipEmulador: entorno("127.0.0.1", "?emulador=1"),
            ipv6Emulador: entorno("[::1]", "?emulador=1"),
            // Junto a otros parámetros, también cuenta.
            conOtros: entorno("localhost", "?idioma=en&emulador=1"),
            // Cualquier otro valor no: «0», vacío, «true», con mayúsculas en el nombre, o solo en el ancla (#).
            cero: entorno("localhost", "?emulador=0"),
            sinValor: entorno("localhost", "?emulador"),
            verdadero: entorno("localhost", "?emulador=true"),
            mayusculas: entorno("localhost", "?EMULADOR=1"),
            otroNombre: entorno("localhost", "?emuladores=1"),
            sinSearch: entorno("localhost", undefined),
          },
          {
            hosts: "localhost,127.0.0.1,[::1]",
            localhost: "pruebas", ip: "pruebas", ipv6: "pruebas",
            localhostEmulador: "emulador", ipEmulador: "emulador", ipv6Emulador: "emulador", conOtros: "emulador",
            cero: "pruebas", sinValor: "pruebas", verdadero: "pruebas", mayusculas: "pruebas", otroNombre: "pruebas",
            sinSearch: "pruebas",
          }
        ),
      },
      {
        // Si un puerto cambiara en firebase.json y no aquí (o al revés), la app buscaría los emuladores donde no están y
        // las pruebas fallarían sin decir por qué. El proyecto, el mismo que usan las pruebas de functions/, y con el
        // prefijo `demo-` que Firebase reserva para los emuladores (no existe en la nube).
        nombre: "Los puertos de los emuladores y el proyecto demo-… coinciden con firebase.json y functions/package.json",
        ejecutar: async () => {
          const firebase = await fetch("../firebase.json", { cache: "no-store" }).then((r) => r.json());
          const functions = await fetch("../functions/package.json", { cache: "no-store" }).then((r) => r.json());
          const scripts = Object.values(functions.scripts || {}).filter((s) => s.includes("--project "));
          const proyectos = [...new Set(scripts.map((s) => s.match(/--project (\S+)/)[1]))];
          return comparar(
            {
              auth: EMULADORES.auth.puerto, firestore: EMULADORES.firestore.puerto,
              authJson: firebase.emulators.auth && firebase.emulators.auth.port,
              firestoreJson: firebase.emulators.firestore && firebase.emulators.firestore.port,
              hosts: [EMULADORES.auth.host, EMULADORES.firestore.host, EMULADORES.funciones.host].join(","),
              proyecto: PROYECTO_EMULADOR, prefijoDemo: PROYECTO_EMULADOR.startsWith("demo-"),
              proyectosFunctions: proyectos.join(","),
            },
            {
              auth: 9099, firestore: 8080, authJson: 9099, firestoreJson: 8080,
              hosts: "127.0.0.1,127.0.0.1,127.0.0.1",
              proyecto: "demo-rueda-de-platos", prefijoDemo: true, proyectosFunctions: "demo-rueda-de-platos",
            }
          );
        },
      },
      {
        // La regla de arriba solo protege si auth-bootstrap.jsx la usa y conecta los emuladores únicamente cuando dice
        // «emulador». Se lee su código: el entorno sale de entornoFirebase(location), la configuración del emulador solo se
        // elige con EN_EMULADOR, y las tres llamadas connect…Emulator están todas dentro de `if (EN_EMULADOR) { … }`
        // (fuera de él, solo en los imports).
        nombre: "auth-bootstrap.jsx solo conecta los emuladores dentro de if (EN_EMULADOR), con el entorno de entornoFirebase(location)",
        ejecutar: async () => {
          const codigo = await fetch("../auth-bootstrap.jsx", { cache: "no-store" }).then((r) => r.text());
          const inicio = codigo.indexOf("if (EN_EMULADOR) {");
          const fin = inicio >= 0 ? codigo.indexOf("\n}", inicio) : -1;
          const dentro = inicio >= 0 && fin > inicio ? codigo.slice(inicio, fin) : "";
          const sinImports = codigo.replace(/^import[\s\S]*?from "[^"]+";$/gm, "");
          const llamadas = (texto) => (texto.match(/connect(Auth|Firestore|Functions)Emulator\(/g) || []).length;
          return comparar(
            {
              bloques: codigo.split("if (EN_EMULADOR) {").length - 1,
              dentro: llamadas(dentro),
              fuera: llamadas(sinImports) - llamadas(dentro),
              entorno: /const ENTORNO_FIREBASE = entornoFirebase\(location\);/.test(codigo),
              enEmulador: /const EN_EMULADOR = ENTORNO_FIREBASE === "emulador";/.test(codigo),
              config: /const firebaseConfig = EN_EMULADOR \? FIREBASE_EMULADOR : ES_ENTORNO_LOCAL \? FIREBASE_PRUEBAS : FIREBASE_PRODUCCION;/.test(codigo),
              usosConfigEmulador: (codigo.match(/FIREBASE_EMULADOR\b/g) || []).length,
            },
            { bloques: 1, dentro: 3, fuera: 0, entorno: true, enEmulador: true, config: true, usosConfigEmulador: 2 }
          );
        },
      },
    ],
  };
}

// ---------- Consentimientos y edad mínima (auditoría de noviembre de 2026, etapa 2: L1-L3, L18; D2) ----------
// Qué decide la app, sin Firebase, sobre las firmas de `users/{uid}/consentimientos/` (logica/consentimientos.js).
// Que las reglas acepten lo que la app escribe, con la misma edad mínima y la misma forma de versión, lo comprueban
// las pruebas de las reglas (functions/pruebas-reglas/). Los años se calculan con un «año de hoy» fijo (2026) para
// que los casos no envejezcan con el calendario; las cuentas, a mano: 2026 − 2007 = 19, 2026 − 2008 = 18, etc.
function grupoConsentimientos() {
  // Versiones fijas para los casos (las de la app cambiarán con los textos).
  const V = { terminos: "2026-11-10", salud: "2026-11-10" };
  const estados = (valores, anioActual = 2026) => valores.map((v) => evaluarAnioNacimiento(v, anioActual).estado).join(",");
  return {
    grupo: "Consentimientos y edad mínima",
    casos: [
      {
        nombre: "Constantes: 18 años (D2), hasta 120, el orden edad → términos → salud y versiones AAAA-MM-DD (lo que exigen las reglas)",
        ejecutar: () => comparar(
          {
            minima: EDAD_MINIMA, maxima: EDAD_MAXIMA, tipos: TIPOS.join(","),
            versionTerminos: /^\d{4}-\d{2}-\d{2}$/.test(VERSIONES.terminos),
            versionSalud: /^\d{4}-\d{2}-\d{2}$/.test(VERSIONES.salud),
          },
          { minima: 18, maxima: 120, tipos: "edad,terminos,salud", versionTerminos: true, versionSalud: true }
        ),
      },
      {
        // Política cambiada el 23-dic-2026. Firmó el 10 de noviembre (con la de antes): se avisa; el 22 a las 23:59 UTC, también.
        // El 23 a las 00:00 UTC ya leyó la nueva: no. Si este aparato ya lo enseñó, no; si lo que enseñó fue un cambio
        // anterior, sí. Sin firma, o con una sin fecha, no.
        nombre: "avisarDeLaPolitica: una vez por aparato y cambio, y solo a quien aceptó los términos antes de que cambiara",
        ejecutar: () => {
          const firmo = (iso) => ({ terminos: { version: "2026-11-10", fecha: { toDate: () => new Date(iso) } } });
          const avisa = (registro, vista = null) => avisarDeLaPolitica(registro, vista, "2026-12-23");
          return comparar(
            {
              antes: avisa(firmo("2026-11-10T10:00:00Z")), porPoco: avisa(firmo("2026-12-22T23:59:59Z")), desdeEseDia: avisa(firmo("2026-12-23T00:00:00Z")),
              vista: avisa(firmo("2026-11-10T10:00:00Z"), "2026-12-23"), otraVista: avisa(firmo("2026-11-10T10:00:00Z"), "2026-11-23"),
              sinFirma: avisa({}), sinRegistro: avisa(null), sinFecha: avisa({ terminos: { version: "2026-11-10" } }),
            },
            { antes: true, porPoco: true, desdeEseDia: false, vista: false, otraVista: true, sinFirma: false, sinRegistro: false, sinFecha: false }
          );
        },
      },
      {
        // El día y el año de la constante tienen que salir en «Última actualización» de los cinco idiomas (el mes va con letras).
        nombre: "La fecha del aviso es la que enseña la política de privacidad, en los cinco idiomas",
        ejecutar: () => {
          const [anio, , dia] = POLITICA_ACTUALIZADA.split("-");
          const mal = IDIOMAS_DISPONIBLES.filter(({ key }) => {
            const numeros = t(key, "privacidad.actualizado").match(/\d+/g) || [];
            return numeros.length !== 2 || !numeros.includes(anio) || !numeros.includes(String(Number(dia)));
          });
          return comparar({ forma: /^\d{4}-\d{2}-\d{2}$/.test(POLITICA_ACTUALIZADA), mal: mal.map((i) => i.key).join(",") }, { forma: true, mal: "" });
        },
      },
      {
        nombre: "Año de nacimiento en 2026: 19 o más años vale; 18 justos, preguntar; menos, no; fuera de 1906-2026, inválido",
        ejecutar: () => {
          const r = evaluarAnioNacimiento(" 1990 ", 2026);
          return comparar(
            {
              // 2026−2007 = 19 · 2026−2008 = 18 · 2026−2009 = 17 · 2026−2026 = 0 · 2027 es futuro.
              bordes: estados([2007, 2008, 2009, 2026, 2027]),
              // 2026−120 = 1906 todavía vale (120 años); 1905 ya no.
              maxima: estados([1906, 1905]),
              textoConEspacios: r.estado, anioComoNumero: r.anio,
              vacios: estados(["", "   ", null, undefined]),
              malos: estados(["19a0", "90", "1990.0", "01990", 1990.5, NaN, true, {}]),
              anioDeMenor: evaluarAnioNacimiento(2009, 2026).anio, anioDeInvalido: evaluarAnioNacimiento("19a0", 2026).anio,
              // El mismo año, un año después: 2027−2009 = 18 → preguntar; 2027−2008 = 19 → vale (se calcula con hoy).
              unAnioDespues: estados([2009, 2008], 2027),
            },
            {
              bordes: "valido,confirmar,menor,menor,invalido", maxima: "valido,invalido",
              textoConEspacios: "valido", anioComoNumero: 1990, vacios: "vacio,vacio,vacio,vacio",
              malos: "invalido,invalido,invalido,invalido,invalido,invalido,invalido,invalido",
              anioDeMenor: 2009, anioDeInvalido: null, unAnioDespues: "confirmar,valido",
            }
          );
        },
      },
      {
        nombre: "Puede seguir: con 19 o más siempre; con 18 justos solo si dice que ya los ha cumplido (un sí exacto)",
        ejecutar: () => comparar(
          {
            valido: edadSuficiente("valido", undefined), confirmarSi: edadSuficiente("confirmar", true),
            confirmarNo: edadSuficiente("confirmar", false), confirmarSinContestar: edadSuficiente("confirmar", undefined),
            confirmarTexto: edadSuficiente("confirmar", "sí"), menor: edadSuficiente("menor", true),
            invalido: edadSuficiente("invalido", true), vacio: edadSuficiente("vacio", true),
          },
          {
            valido: true, confirmarSi: true, confirmarNo: false, confirmarSinContestar: false, confirmarTexto: false,
            menor: false, invalido: false, vacio: false,
          }
        ),
      },
      {
        nombre: "Qué falta por firmar: cuenta nueva, todo; cuenta al día, nada; términos nuevos, solo los términos",
        ejecutar: () => {
          const firmado = { edad: { tipo: "edad", anioNacimiento: 1990 }, terminos: { tipo: "terminos" }, salud: { tipo: "salud" } };
          return comparar(
            {
              nueva: consentimientosPendientes({ edad: null, terminos: null, salud: null }).join(","),
              alDia: consentimientosPendientes(firmado).join(","),
              terminosNuevos: consentimientosPendientes({ ...firmado, terminos: null }).join(","),
              sinRegistro: consentimientosPendientes(null).join(","),
              registroVacio: consentimientosPendientes({}).join(","),
              // Lo que no es un documento no cuenta como firma.
              raros: consentimientosPendientes({ edad: true, terminos: "sí", salud: { tipo: "salud" } }).join(","),
            },
            {
              nueva: "edad,terminos,salud", alDia: "", terminosNuevos: "terminos",
              sinRegistro: "edad,terminos,salud", registroVacio: "edad,terminos,salud", raros: "edad,terminos",
            }
          );
        },
      },
      {
        nombre: "Nombre de cada firma: «edad» sin versión; términos y salud con la suya",
        ejecutar: () => {
          const ids = idsConsentimientos({ terminos: "2026-11-10", salud: "2027-01-15" });
          return comparar(
            {
              edad: ids.edad, terminos: ids.terminos, salud: ids.salud,
              porDefecto: idsConsentimientos().salud === "salud-" + VERSIONES.salud,
            },
            { edad: "edad", terminos: "terminos-2026-11-10", salud: "salud-2027-01-15", porDefecto: true }
          );
        },
      },
      {
        nombre: "Lo que se escribe: las firmas pendientes en un lote; nada si no llega a 18; con 18 justos, la prueba de que se preguntó",
        ejecutar: () => {
          const todo = ["edad", "terminos", "salud"];
          const firmar = (cambios) => documentosAFirmar({ pendientes: todo, anio: "1990", anioActual: 2026, versiones: V, ...cambios });
          const normal = firmar({});
          const justo = firmar({ anio: 2008, cumplidosEsteAnio: true });
          const soloTerminos = documentosAFirmar({ pendientes: ["terminos"], anio: "", anioActual: 2026, versiones: V });
          return comparar(
            {
              ids: Object.keys(normal).sort().join(","),
              edadTipo: normal.edad.tipo, edadAnio: normal.edad.anioNacimiento,
              edadCampos: Object.keys(normal.edad).sort().join(","),
              terminos: JSON.stringify(normal["terminos-2026-11-10"]),
              salud: JSON.stringify(normal["salud-2026-11-10"]),
              justoAnio: justo.edad.anioNacimiento, justoCumplidos: justo.edad.cumplidosEsteAnio,
              justoSinCumplir: firmar({ anio: 2008, cumplidosEsteAnio: false }),
              menor: firmar({ anio: 2009, cumplidosEsteAnio: true }),
              invalido: firmar({ anio: "abc" }),
              // Solo los términos (versión nueva): no hace falta el año.
              soloTerminos: Object.keys(soloTerminos).join(","),
              nada: Object.keys(documentosAFirmar({ pendientes: [], anioActual: 2026, versiones: V })).length,
            },
            {
              ids: "edad,salud-2026-11-10,terminos-2026-11-10", edadTipo: "edad", edadAnio: 1990,
              edadCampos: "anioNacimiento,tipo",
              terminos: '{"tipo":"terminos","version":"2026-11-10"}', salud: '{"tipo":"salud","version":"2026-11-10"}',
              justoAnio: 2008, justoCumplidos: true, justoSinCumplir: null, menor: null, invalido: null,
              soloTerminos: "terminos-2026-11-10", nada: 0,
            }
          );
        },
      },
      {
        nombre: "El año declarado para el perfil y los límites del campo de Perfil con el año de hoy (2026: 1906-2008)",
        ejecutar: () => {
          const r2026 = rangoAnioNacimiento(2026);
          const r2030 = rangoAnioNacimiento(2030);
          return comparar(
            {
              declarado: anioDeclarado({ edad: { tipo: "edad", anioNacimiento: 1990 } }),
              sinRegistro: anioDeclarado(null), sinEdad: anioDeclarado({ edad: null }),
              texto: anioDeclarado({ edad: { anioNacimiento: "1990" } }), decimal: anioDeclarado({ edad: { anioNacimiento: 1990.5 } }),
              // 2026 − 120 = 1906 y 2026 − 18 = 2008; en 2030, 1910 y 2012.
              min2026: r2026.min, max2026: r2026.max, min2030: r2030.min, max2030: r2030.max,
            },
            {
              declarado: 1990, sinRegistro: null, sinEdad: null, texto: null, decimal: null,
              min2026: 1906, max2026: 2008, min2030: 1910, max2030: 2012,
            }
          );
        },
      },
      {
        nombre: "Ajustes · Privacidad: lo firmado con su fecha (día/mes/año; en euskera, año/mes/día) y su versión",
        ejecutar: () => {
          // Un Timestamp de Firestore se parece a esto: un objeto con toDate(). 5 de enero de 2027, 9:30 (meses desde 0).
          const ts = { toDate: () => new Date(2027, 0, 5, 9, 30) };
          const r = resumenFirmas({
            edad: { tipo: "edad", anioNacimiento: 1990, fecha: ts },
            terminos: { tipo: "terminos", version: "2026-11-10", fecha: ts },
            salud: { tipo: "salud", version: "2026-11-10", fecha: "2027-01-05" },
          });
          const vacio = resumenFirmas(null);
          return comparar(
            {
              edadAnio: r.edad.anio, edadFecha: fechaDeFirma(r.edad.fecha, "es"),
              terminosVersion: r.terminos.version, terminosFechaEu: fechaDeFirma(r.terminos.fecha, "eu"),
              // Una fecha que no es un Timestamp no se inventa.
              saludVersion: r.salud.version, saludFecha: r.salud.fecha,
              sinRegistro: [vacio.edad, vacio.terminos, vacio.salud].join("|"),
              fechaMala: fechaDeFirma(new Date("no"), "es"), fechaNula: fechaDeFirma(null, "es"),
              // 31 de diciembre: día y mes con dos cifras.
              finDeAnio: fechaDeFirma(new Date(2026, 11, 31), "gl"),
            },
            {
              edadAnio: 1990, edadFecha: "05/01/2027", terminosVersion: "2026-11-10", terminosFechaEu: "2027/01/05",
              saludVersion: "2026-11-10", saludFecha: null, sinRegistro: "||", fechaMala: null, fechaNula: null,
              finDeAnio: "31/12/2026",
            }
          );
        },
      },
    ],
  };
}

// ---------- ZIP sin comprimir (etapa 4 de la auditoría, punto 12b) ----------
// Las cuentas, a mano. Un ZIP con «a.txt» («hola», 4 bytes) y «b.csv» (vacío): cabeceras locales 30 + 5 + 4 = 39 y
// 30 + 5 + 0 = 35 (la segunda empieza en el byte 39); directorio central 2 × (46 + 5) = 102, que empieza en 39 + 35 = 74;
// registro de cierre de 22 bytes en 74 + 102 = 176; total 198. Fecha 16-nov-2026 18:45:31: hora MS-DOS
// 18·2048 + 45·32 + 31/2 (15) = 36 864 + 1 440 + 15 = 38 319; fecha (2026 − 1980 = 46)·512 + 11·32 + 16 =
// 23 552 + 352 + 16 = 23 920. El CRC-32 se comprueba con su valor de referencia («123456789» → CBF43926, el de la
// especificación); que Python (`zipfile.testzip`) y el «Extraer todo» de Windows aceptan estos ZIP se comprobó a mano.
function grupoZip() {
  const fecha = new Date(2026, 10, 16, 18, 45, 31);
  const zip = crearZip([{ nombre: "a.txt", contenido: "hola" }, { nombre: "b.csv", contenido: "" }], fecha);
  const v = new DataView(zip.buffer);
  const lanza = (fn) => { try { fn(); return ""; } catch (e) { return e.message; } };
  return {
    grupo: "Descargar mis datos: el ZIP",
    casos: [
      {
        nombre: "CRC-32 de referencia: «123456789» → CBF43926; vacío → 0",
        ejecutar: () => comparar(
          { ref: crc32(new TextEncoder().encode("123456789")).toString(16), vacio: crc32(new Uint8Array(0)) },
          { ref: "cbf43926", vacio: 0 }
        ),
      },
      {
        nombre: "Estructura: tamaños y posiciones de cabeceras, directorio y cierre; sin comprimir y nombres en UTF-8",
        ejecutar: () => comparar(
          {
            total: zip.length, local1: v.getUint32(0, true), indicadores: v.getUint16(6, true), metodo: v.getUint16(8, true),
            hora: v.getUint16(10, true), dia: v.getUint16(12, true), tam1: v.getUint32(18, true), local2: v.getUint32(39, true),
            central: v.getUint32(74, true), cierre: v.getUint32(176, true), entradas: v.getUint16(186, true),
            tamCentral: v.getUint32(188, true), inicioCentral: v.getUint32(192, true),
          },
          {
            total: 198, local1: 0x04034b50, indicadores: 0x0800, metodo: 0, hora: 38319, dia: 23920, tam1: 4,
            local2: 0x04034b50, central: 0x02014b50, cierre: 0x06054b50, entradas: 2, tamCentral: 102, inicioCentral: 74,
          }
        ),
      },
      {
        nombre: "Leer lo escrito: mismos nombres y contenidos (también un nombre con ñ y un archivo binario)",
        ejecutar: () => {
          const leido = leerZip(zip);
          const otro = leerZip(crearZip([{ nombre: "sueño.txt", contenido: "z" }, { nombre: "x.bin", contenido: new Uint8Array([0, 255]) }]));
          return comparar(
            {
              nombres: leido.map((a) => a.nombre).join("|"), hola: new TextDecoder().decode(leido[0].contenido), vacio: leido[1].contenido.length,
              conEnie: otro[0].nombre, bytes: Array.from(otro[1].contenido).join(","),
            },
            { nombres: "a.txt|b.csv", hola: "hola", vacio: 0, conEnie: "sueño.txt", bytes: "0,255" }
          );
        },
      },
      {
        nombre: "Errores: un byte cambiado se detecta por el CRC; nombres repetidos o vacíos no se escriben; antes de 1980, 1-ene-1980",
        ejecutar: () => {
          const roto = zip.slice();
          roto[35] ^= 0xff; // el primer byte de «hola» (30 de cabecera + 5 del nombre)
          return comparar(
            {
              crc: lanza(() => leerZip(roto)).startsWith("CRC-32 incorrecto"),
              repetido: lanza(() => crearZip([{ nombre: "x", contenido: "1" }, { nombre: "x", contenido: "2" }])).startsWith("Archivo repetido"),
              sinNombre: lanza(() => crearZip([{ nombre: "", contenido: "1" }])) !== "",
              antiguo: JSON.stringify(fechaDos(new Date(1975, 0, 1))),
            },
            { crc: true, repetido: true, sinNombre: true, antiguo: '{"hora":0,"dia":33}' }
          );
        },
      },
    ],
  };
}

// ---------- «Descargar mis datos»: la exportación completa (etapa 4, punto 12b) ----------
// Una cuenta inventada con un poco de todo. Las horas de los entrenos se construyen en hora local (`L`), para que la
// hora local esperada no dependa de la zona del ordenador que pasa las pruebas; la UTC se compara con el mismo valor.
// Las tablas dan valores en bruto (números como números, `null` = vacío); `unirFilas` los junta con «;» solo para
// compararlos (`join` deja `null` como vacío). El CSV de verdad (comas, punto decimal, comillas) se prueba aparte.
// Valores esperados, a mano:
// - s1: de 18:00 a 19:10 con una pausa de 18:30 a 18:40 → 70 − 10 = 60 min = 3600 s. s3 (importado sin hora de fin)
//   → fin = inicio → 0 s.
// - s2 está en un mes (actualizado 1, sin nota) y en la cola (actualizado 5, «corregida»): gana la de la cola.
// - Orden por inicio: s3 (30-oct) → s1 (2-nov) → s2 (5-nov). Pendientes de subir: las de la cola, s2 y s3.
// - Números tal cual, con punto, en todos los idiomas: 82.5 · 84.1 · 81.95 · −0.5 · 45.5 · 70.25 · 22.5 · 7.25 · 3.5.
// - Comidas del 2-nov: Desayuno antes que Cena (orden del reparto de cinco). La Cena lleva un cambio → con_cambios 1;
//   el Desayuno y la Comida del 1-nov son registros antiguos sin detalle → macros y con_cambios vacíos, no 0.
// - Press de banca con mancuernas lleva pareja (×2) → 1; el propio «Mi remo», no → 0. La serie unilateral 10/11
//   guarda reps = 10 (el lado más débil). La nota «agarre, cerrado» y el alimento «Pan, integral» llevan coma → en el
//   CSV, entre comillas.
// - Pasos 0 el 2-nov es «no anduve» (0); el 1-nov no hay sueño → vacío.
const L = (mes, dia, h, m) => new Date(2026, mes, dia, h, m).toISOString();
function escenarioExportacion() {
  const serie = (id, tipo, kg, reps, extra = {}) => ({ id, tipo, kg, reps, seg: null, km: null, rir: null, hecha: true, ...extra });
  const s1 = {
    id: "s1", nombre: "Torso", rutinaId: "rt_1", inicio: L(10, 2, 18, 0), fin: L(10, 2, 19, 10),
    pausas: [{ inicio: L(10, 2, 18, 30), fin: L(10, 2, 18, 40) }], esfuerzo: 4, nota: "", gimnasio: "Basic-Fit",
    origen: "app", lote: null, actualizado: 1,
    ejercicios: [
      { inst: "e1", ejercicioId: "ex_press_banca_mancuernas", sustituyeA: null, nota: "", descansoSeg: 120, superserie: null,
        series: [serie("r1", "calentamiento", 10, 12), serie("r2", "normal", 22.5, 8, { rir: 2 })] },
      { inst: "e2", ejercicioId: "exp_ab", sustituyeA: "ex_remo_maquina", nota: "agarre, cerrado", descansoSeg: 90, superserie: "ss_1",
        series: [serie("r3", "normal", 50, 10, { lados: true, repsIzq: 10, repsDer: 11 })] },
    ],
  };
  const s2 = { id: "s2", nombre: "Pierna", rutinaId: null, inicio: L(10, 5, 9, 0), fin: L(10, 5, 9, 30), pausas: [], esfuerzo: null, nota: "", origen: "app", lote: null, actualizado: 1, ejercicios: [] };
  const s3 = { id: "s3", nombre: "Importado", rutinaId: null, inicio: L(9, 30, 10, 0), fin: L(9, 30, 10, 0), pausas: [], esfuerzo: null, nota: "", origen: "importado:hevy", lote: "lot_1", actualizado: 2, ejercicios: [] };
  return {
    ahora: new Date(2026, 10, 16, 18, 45).getTime(),
    zonaHoraria: "Europe/Madrid",
    idioma: "es",
    cuenta: {
      autenticacion: { email: "prueba@example.com", proveedor: "password", emailVerificado: true, creada: "Tue, 03 Mar 2026 17:55:00 GMT", ultimoAcceso: null },
      ficha: { premium: { active: true, pendiente: false, updatedAt: { toDate: () => new Date(Date.UTC(2026, 10, 1, 10, 0)) } }, usoFotos: { mes: "2026-11", contador: 2 } },
      buzon: null,
      consentimientos: { edad: { tipo: "edad", anioNacimiento: 1990, fecha: { toDate: () => new Date(Date.UTC(2026, 10, 10, 8, 30)) } } },
    },
    datos: {
      perfil: { sexo: "hombre", peso: 82 },
      pesoTracking: {
        historial: [
          { id: "p2", fecha: "2026-10-04", peso: 84.1, atipico: true, motivo: "Viaje" },
          { id: "p1", fecha: "2026-10-01", peso: 82.5, atipico: false, motivo: "" },
        ],
        entradas: [{ id: "p3", fecha: "2026-11-02", peso: 81.95, atipico: false, motivo: "" }],
        historialCiclos: [{ inicio: "2026-10-01", fin: "2026-10-22", pctSemana: -0.5, nivel: "optimo", ajusteKcalAplicado: 0, pesoActualizado: true, pausas: [] }],
      },
      comidasCompletadas: {
        "2026-11-02": {
          Cena: { hecha: true, slotId: "m9", macros: { kcal: 650, prot: 45.5, fat: 20, carb: 70.25 }, cambios: { protein: { foodId: "f_atun", gramos: 120 } } },
          Desayuno: { hecha: true },
        },
        "2026-11-01": { Comida: true },
      },
      foods: [{ id: "f_x", name: "Pan, integral", categoria: "panes", kcal: 250, prot: 9, fat: 3.5, carb: 45, fuente: "Etiqueta" }],
    },
    menus: { completo: { menu: [{ id: "m9" }], historial: [] }, simple: { menu: null, historial: [] } },
    despensa: { version: 1, items: [] },
    entreno: {
      catalogo: { propios: [{ id: "exp_ab", nombre: "Mi remo", tipo: "peso_reps", musculo: "dorsales", secundarios: [], equipo: "maquina", archivado: false }], personalizados: {} },
      meses: [{ version: 1, mes: "2026-11", sesiones: [s1, s2] }],
      cola: [{ ...s2, actualizado: 5, nota: "corregida" }, s3],
      enCurso: null,
    },
    cuerpo: { diario: { version: 1, dias: { "2026-11-02": { sueno: { horas: 7.25, calidad: null }, pasos: 0 }, "2026-11-01": { pasos: 10234 } } }, favoritos: { version: 1, lista: [] },
      periodo: {
        version: 1, permiso: { activo: true, version: "2026-12-25", firma: 1, desde: 1 },
        dias: { "2026-11-03": { regla: {} }, "2026-11-02": { regla: {}, relaciones: {} } },
      },
    },
    // Lo que quedaba en el aparato sin subir: el 2-nov está también en la cuenta y sale una vez; el 20-oct, solo aquí.
    copiaPeriodo: { regla: ["2026-11-02", "2026-10-20"], relaciones: [] },
  };
}
const unirFilas = (filas) => filas.map((f) => f.join(";")).join("\n");

function grupoExportacion() {
  const f = escenarioExportacion();
  const exp = construirExportacion(f);
  return {
    grupo: "Descargar mis datos: la exportación completa",
    casos: [
      {
        nombre: "datos.json: formato, cuenta (fechas de Authentication y marcas de Firestore como texto ISO) y sin tocar lo recibido",
        ejecutar: () => comparar(
          {
            formato: exp.formato, version: exp.versionFormato, exportadoEn: exp.exportadoEn === new Date(f.ahora).toISOString(),
            zona: exp.zonaHorariaDelAparato, kg: exp.unidades.peso,
            creada: exp.cuenta.autenticacion.creada, ultimo: exp.cuenta.autenticacion.ultimoAcceso, verificado: exp.cuenta.autenticacion.emailVerificado,
            premium: exp.cuenta.ficha.premium.updatedAt, firmaEdad: exp.cuenta.consentimientos.edad.fecha, buzon: exp.cuenta.avisosPush,
            menuSimple: exp.menus.simple.menu, periodo: Object.keys(exp.cuerpo.periodo.dias).length, copia: exp.soloEsteAparato.periodo.regla.length,
            originalIntacto: typeof f.cuenta.ficha.premium.updatedAt.toDate === "function" && f.entreno.meses[0].sesiones.length === 2 && f.entreno.meses[0].sesiones[1].nota === "",
          },
          {
            formato: FORMATO_EXPORTACION, version: VERSION_EXPORTACION, exportadoEn: true, zona: "Europe/Madrid", kg: "kg",
            creada: "2026-03-03T17:55:00.000Z", ultimo: null, verificado: true,
            premium: "2026-11-01T10:00:00.000Z", firmaEdad: "2026-11-10T08:30:00.000Z", buzon: null,
            menuSimple: null, periodo: 2, copia: 2, originalIntacto: true,
          }
        ),
      },
      {
        nombre: "Sesiones: meses + cola de este aparato, gana la de «actualizado» mayor (a igualdad, la de la cola), por inicio",
        ejecutar: () => {
          const empate = sesionesParaExportar([{ sesiones: [{ id: "a", actualizado: 3, nota: "mes" }] }], [{ id: "a", actualizado: 3, nota: "cola" }]);
          const vieja = sesionesParaExportar([{ sesiones: [{ id: "a", actualizado: 3, nota: "mes" }] }], [{ id: "a", actualizado: 2, nota: "cola" }]);
          return comparar(
            {
              orden: exp.entreno.sesiones.map((s) => s.id).join(","), nota: exp.entreno.sesiones[2].nota,
              pendientes: exp.entreno.pendientesDeSubir.join(","), empate: empate[0].nota, vieja: vieja[0].nota,
            },
            { orden: "s3,s1,s2", nota: "corregida", pendientes: "s2,s3", empate: "cola", vieja: "mes" }
          );
        },
      },
      {
        nombre: "Pesadas, ciclos de peso y comidas hechas: números como números, 1/0 y «sin dato» vacío (no 0)",
        ejecutar: () => {
          const p = filasPesadas(exp);
          return comparar(
            {
              pesadas: unirFilas(p), tipos: [typeof p[0][1], typeof p[0][2], p[0][3]].join(","),
              ciclos: unirFilas(filasCiclosPeso(exp)), comidas: unirFilas(filasComidasHechas(exp)),
            },
            {
              pesadas: "2026-10-01;82.5;0;;cerrado\n2026-10-04;84.1;1;Viaje;cerrado\n2026-11-02;81.95;0;;en_curso",
              tipos: "number,number,",
              ciclos: "2026-10-01;2026-10-22;-0.5;optimo;0;1",
              comidas: "2026-11-01;Comida;1;;;;;;;;;;;;;\n2026-11-02;Desayuno;1;;;;;;;;;;;;;\n2026-11-02;Cena;1;650;45.5;20;70.25;1;m9;;;;;;;",
            }
          );
        },
      },
      {
        nombre: "Entrenos y series: hora local y UTC, duración sin pausas, ×2, unilateral y sustituido",
        ejecutar: () => {
          const ent = filasEntrenos(exp);
          const series = filasSeries(exp, "es");
          return comparar(
            {
              s3: ent[0].join(";"), s1: ent[1].join(";"), series: unirFilas(series),
              tipos: [typeof ent[1][5], typeof series[1][2], typeof series[1][9]].join(","),
            },
            {
              s3: `s3;2026-10-30 10:00;2026-10-30 10:00;${L(9, 30, 10, 0)};${L(9, 30, 10, 0)};0;Importado;;;;importado:hevy;lot_1;;;`,
              s1: `s1;2026-11-02 18:00;2026-11-02 19:10;${L(10, 2, 18, 0)};${L(10, 2, 19, 10)};3600;Torso;rt_1;4;Basic-Fit;app;;;;`,
              series: [
                "s1;2026-11-02 18:00;1;ex_press_banca_mancuernas;Press de banca con mancuernas;peso_reps;1;1;calentamiento;10;12;;;;;;;;;",
                "s1;2026-11-02 18:00;1;ex_press_banca_mancuernas;Press de banca con mancuernas;peso_reps;1;2;normal;22.5;8;;;;;2;;;;",
                "s1;2026-11-02 18:00;2;exp_ab;Mi remo;peso_reps;0;1;normal;50;10;10;11;;;;ex_remo_maquina;ss_1;agarre, cerrado;",
              ].join("\n"),
              tipos: "number,number,number",
            }
          );
        },
      },
      {
        nombre: "Sueño y pasos, período (por fecha) y alimentos (lo que falta, vacío)",
        ejecutar: () => comparar(
          { sueno: unirFilas(filasSuenoPasos(exp)), periodo: unirFilas(filasPeriodo(exp)), alimentos: unirFilas(filasAlimentos(exp)) },
          {
            // La última columna, «posible recorte»: vacía sin noche, 0 en una de 7 h 15.
            sueno: "2026-11-01;;;10234;\n2026-11-02;7.25;;0;0",
            periodo: "2026-10-20;regla\n2026-11-02;regla\n2026-11-02;relaciones\n2026-11-03;regla",
            alimentos: "f_x;Pan, integral;panes;250;9;3.5;45;;;;;Etiqueta",
          }
        ),
      },
      {
        nombre: "CSV estándar (RFC 4180): comas, punto decimal, comillas solo si hace falta (dobladas), BOM y CRLF, igual en todos los idiomas",
        ejecutar: () => {
          const csvSeries = textoCSV(CABECERAS.series, filasSeries(exp, "es"));
          const csvAlimentos = textoCSV(CABECERAS.alimentos, filasAlimentos(exp));
          return comparar(
            {
              campos: [campoCSV(null), campoCSV(3.5), campoCSV("a,b"), campoCSV('di "hola"'), campoCSV("línea\nnueva"), campoCSV("a;b"), campoCSV(0)].join("|"),
              remo: csvSeries.split("\r\n")[3],
              alimento: csvAlimentos.split("\r\n")[1],
              enIngles: textoCSV(CABECERAS.alimentos, filasAlimentos(construirExportacion({ ...f, idioma: "en" }))) === csvAlimentos,
              bomYFin: csvSeries.startsWith("﻿sesion_id,inicio_local,") && csvSeries.endsWith("\r\n"),
            },
            {
              campos: '|3.5|"a,b"|"di ""hola"""|"línea\nnueva"|a;b|0',
              remo: 's1,2026-11-02 18:00,2,exp_ab,Mi remo,peso_reps,0,1,normal,50,10,10,11,,,,ex_remo_maquina,ss_1,"agarre, cerrado",',
              alimento: 'f_x,"Pan, integral",panes,250,9,3.5,45,,,,,Etiqueta',
              enIngles: true, bomYFin: true,
            }
          );
        },
      },
      {
        nombre: "Utilidades: valorNumero, horaLocal, isoDeTexto, marcasATexto y el nombre del archivo",
        ejecutar: () => {
          const m = marcasATexto({ a: [{ toDate: () => new Date(Date.UTC(2026, 0, 5, 9, 30)) }], b: "x", c: null, d: new Date("no"), e: { f: 3 } });
          return comparar(
            {
              n: JSON.stringify([valorNumero(22.5), valorNumero("7.25"), valorNumero(""), valorNumero(null), valorNumero(undefined), valorNumero(true), valorNumero("abc"), valorNumero(0), valorNumero(-0.5)]),
              hora: horaLocalExportacion(new Date(2026, 0, 5, 7, 3).getTime()), sinHora: horaLocalExportacion(null),
              iso: isoDeTexto("no es una fecha"), isoVacio: isoDeTexto(""),
              marcas: JSON.stringify(m),
              archivo: nombreArchivoExportacion(new Date(2026, 10, 16, 23, 59).getTime()),
            },
            {
              n: '[22.5,7.25,null,null,null,"true","abc",0,-0.5]', hora: "2026-01-05 07:03", sinHora: "", iso: null, isoVacio: null,
              marcas: '{"a":["2026-01-05T09:30:00.000Z"],"b":"x","c":null,"d":null,"e":{"f":3}}',
              archivo: "fooddraft-datos-2026-11-16.zip",
            }
          );
        },
      },
      {
        nombre: "Los archivos del ZIP: nombres y orden, el Excel con una hoja por tabla, LEEME en 5 idiomas y lectura de vuelta",
        ejecutar: () => {
          const archivos = archivosExportacion(exp, "es");
          const porNombre = Object.fromEntries(archivos.map((a) => [a.nombre, a.contenido]));
          const leido = leerZip(crearZip(archivos, new Date(f.ahora)));
          const json = new TextDecoder().decode(leido.find((a) => a.nombre === "datos.json").contenido);
          const libro = leerZip(porNombre["datos.xlsx"]);
          const hojaLibro = new TextDecoder().decode(libro.find((a) => a.nombre === "xl/workbook.xml").contenido);
          const leemes = ["es", "en", "ca", "gl", "eu"].map((i) => textoLeeme(exp, i));
          return comparar(
            {
              nombres: archivos.map((a) => a.nombre).join("|"),
              pesadas: porNombre["pesadas.csv"],
              partesLibro: libro.length,
              hojas: [...hojaLibro.matchAll(/<sheet name="([^"]+)"/g)].map((x) => x[1]).join(","),
              leemeEs: leemes[0].startsWith("﻿FoodDraft · tus datos, descargados el 2026-11-16 18:45") && leemes[0].includes("«Gestionar mi suscripción»") && leemes[0].includes("datos.xlsx"),
              leemeSinClaves: leemes.every((x) => !x.includes("exportacion.leeme")),
              releidos: leido.length, jsonIgual: json === porNombre["datos.json"], sesionesJson: JSON.parse(json).entreno.sesiones.length,
            },
            {
              nombres: "LEEME.txt|datos.json|datos.xlsx|pesadas.csv|ciclos-peso.csv|comidas-hechas.csv|entrenos.csv|series.csv|series-previstas.csv|sueno-pasos.csv|periodo.csv|decisiones.csv|alimentos.csv",
              pesadas: "﻿fecha,peso_kg,atipica,motivo,ciclo\r\n2026-10-01,82.5,0,,cerrado\r\n2026-10-04,84.1,1,Viaje,cerrado\r\n2026-11-02,81.95,0,,en_curso\r\n",
              partesLibro: 15, hojas: "pesadas,ciclos-peso,comidas-hechas,entrenos,series,series-previstas,sueno-pasos,periodo,decisiones,alimentos",
              leemeEs: true, leemeSinClaves: true, releidos: 13, jsonIgual: true, sesionesJson: 3,
            }
          );
        },
      },
      {
        nombre: "Una cuenta sin nada (recién creada): no falla y cada tabla sale solo con su cabecera",
        ejecutar: () => {
          const vacia = construirExportacion({ ahora: f.ahora, idioma: "es", cuenta: {}, datos: {}, menus: {}, entreno: {}, cuerpo: {} });
          const archivos = archivosExportacion(vacia, "es");
          const lineas = archivos.filter((a) => a.nombre.endsWith(".csv")).map((a) => a.contenido.split("\r\n").filter(Boolean).length);
          return comparar(
            { lineas: lineas.join(","), sesiones: vacia.entreno.sesiones.length, ficha: vacia.cuenta.ficha, periodo: vacia.soloEsteAparato.periodo, deLaCuenta: vacia.cuerpo.periodo, libro: leerZip(archivos[2].contenido).length },
            { lineas: "1,1,1,1,1,1,1,1,1,1", sesiones: 0, ficha: null, periodo: null, deLaCuenta: null, libro: 15 }
          );
        },
      },
      {
        // R4, subtarea S1b (diseño §5.2 y §5.11). Los campos técnicos del motor (`_sellos`, `_aplicadas`, `_t`, `_g`, `_e`)
        // no salen, en ninguna profundidad, y lo demás se queda igual. Los cambios sin guardar salen aparte, del más
        // antiguo al más reciente: «a» (2-nov, 08:00 UTC; una operación que esta copia no conoce → motivo «desconocida»)
        // antes que «b» (3-nov, 09:00 UTC; apartada porque el servidor la rechazaba → «rechazada»). Sin ninguno, una lista
        // vacía. La versión del formato es la 3 (la 2 fue la de estos cambios; la 3, la tabla de las decisiones). «c» (4-nov, 07:00 UTC) estaba retenida por el envío parado: sale con su motivo,
        // «parado», que le pone motor.sinGuardar() (revisión de S1b, ronda 2, N2).
        nombre: "Sin los campos técnicos del motor (R4) y con los cambios de este aparato sin guardar aparte, del más antiguo al más reciente",
        ejecutar: () => {
          const conMarcas = construirExportacion({
            ...f,
            cuerpo: {
              diario: { version: 1, dias: { "2026-11-02": { pasos: 10 } }, _sellos: { "dias.2026-11-02.pasos": [5, "a"] } },
              favoritos: { version: 1, lista: [{ id: "x", tipo: "pre" }], _sellos: { "lista.x": [6, "b"] } },
            },
            despensa: { version: 1, items: [], _aplicadas: ["op1"] },
            menus: { completo: { menu: [{ id: "m9", _t: [1, "a"], _g: [1, "a"], _e: "h1" }], historial: [{ id: "h1", _g: 1, slots: [{ id: "m9", _t: 1 }] }] }, simple: {} },
            cambiosSinGuardar: [
              { id: "b", op: "ponerPasos", args: { fecha: "2026-11-03", pasos: 500 }, creada: Date.UTC(2026, 10, 3, 9, 0), claves: ["k"], estado: "apartada", motivo: "rechazada", error: "permission-denied" },
              { id: "a", op: "operacionNueva", args: { x: 1 }, creada: Date.UTC(2026, 10, 2, 8, 0), claves: ["k"], estado: "pendiente" },
              { id: "c", op: "ponerSueno", args: { fecha: "2026-11-04" }, creada: Date.UTC(2026, 10, 4, 7, 0), claves: ["k"], estado: "pendiente", motivo: "parado" },
            ],
          });
          const texto = JSON.stringify(conMarcas);
          return comparar(
            {
              tecnicos: ["_sellos", "_aplicadas", '"_t"', '"_g"', '"_e"'].filter((k) => texto.includes(k)).join(","),
              diario: JSON.stringify(conMarcas.cuerpo.diario), favoritos: JSON.stringify(conMarcas.cuerpo.favoritos),
              despensa: JSON.stringify(conMarcas.despensa),
              menu: JSON.stringify(conMarcas.menus.completo.menu), historial: JSON.stringify(conMarcas.menus.completo.historial),
              sinGuardar: JSON.stringify(conMarcas.soloEsteAparato.cambiosSinGuardar),
              vacio: JSON.stringify(exp.soloEsteAparato.cambiosSinGuardar), version: VERSION_EXPORTACION,
            },
            {
              tecnicos: "",
              diario: '{"version":1,"dias":{"2026-11-02":{"pasos":10}}}', favoritos: '{"version":1,"lista":[{"id":"x","tipo":"pre"}]}',
              despensa: '{"version":1,"items":[]}',
              menu: '[{"id":"m9"}]', historial: '[{"id":"h1","slots":[{"id":"m9"}]}]',
              sinGuardar: JSON.stringify([
                { id: "a", operacion: "operacionNueva", datos: { x: 1 }, hechoEn: "2026-11-02T08:00:00.000Z", motivo: "desconocida" },
                { id: "b", operacion: "ponerPasos", datos: { fecha: "2026-11-03", pasos: 500 }, hechoEn: "2026-11-03T09:00:00.000Z", motivo: "rechazada" },
                { id: "c", operacion: "ponerSueno", datos: { fecha: "2026-11-04" }, hechoEn: "2026-11-04T07:00:00.000Z", motivo: "parado" },
              ]),
              vacio: "[]", version: 4,
            }
          );
        },
      },
      {
        nombre: "Firmas que se leen al exportar: la edad, las vigentes y las de versiones anteriores, sin repetir",
        ejecutar: () => {
          const V = { terminos: "2026-11-10", salud: "2026-11-10" };
          return comparar(
            {
              conAnterior: idsFirmasGuardadas(V, { terminos: ["2026-01-01"], salud: [] }).join(","),
              repetida: idsFirmasGuardadas(V, { terminos: ["2026-11-10"], salud: [] }).length,
              listas: Array.isArray(VERSIONES_ANTERIORES.terminos) && Array.isArray(VERSIONES_ANTERIORES.salud),
              porDefecto: idsFirmasGuardadas()[0],
              // La firma de salud de cuando el período se quedaba en el móvil: se guarda como prueba y sale en la descarga.
              saludDeAntes: idsFirmasGuardadas().includes("salud-2026-11-10"), terminosDeAntes: VERSIONES_ANTERIORES.terminos.length,
            },
            { conAnterior: "edad,terminos-2026-11-10,salud-2026-11-10,terminos-2026-01-01", repetida: 3, listas: true, porDefecto: "edad", saludDeAntes: true, terminosDeAntes: 0 }
          );
        },
      },
    ],
  };
}

// ---------- El Excel de «Descargar mis datos» (logica/xlsx.js) ----------
// Las cuentas, a mano:
// - Columnas: 0 → A, 25 → Z, 26 → AA, 27 → AB, 51 → AZ (52 = 26·2: «A» y luego «Z»), 52 → BA, 701 → ZZ (702 = 26·27),
//   702 → AAA.
// - Anchos de un libro con [["fecha", "peso_kg"], ["2026-10-01", 82.5]]: columna 1, el más largo es «2026-10-01»
//   (10) + 2 = 12; columna 2, «peso_kg» (7) + 2 = 9 (más que el mínimo de 8).
// - Partes: 5 fijas + una por hoja (con 2 hojas, 7); el último rId de las relaciones del libro es el de los estilos
//   (rId3 con 2 hojas).
// Que Excel (Windows en inglés) abre el libro con sus hojas, números como números y la cabecera en negrita se comprobó
// a mano con un libro generado por este módulo.
function grupoXlsx() {
  const lanza = (fn) => { try { fn(); return ""; } catch (e) { return e.message; } };
  const partes = partesXlsx([
    { nombre: "pesadas", filas: [["fecha", "peso_kg"], ["2026-10-01", 82.5]] },
    { nombre: "alimentos", filas: [["id"]] },
  ]);
  const de = (nombre) => partes.find((p) => p.nombre === nombre).contenido;
  return {
    grupo: "Descargar mis datos: el Excel (.xlsx)",
    casos: [
      {
        nombre: "Letras de columna: A, Z, AA, AB, AZ, BA, ZZ, AAA",
        ejecutar: () => comparar(
          { letras: [0, 25, 26, 27, 51, 52, 701, 702].map(columnaExcel).join(",") },
          { letras: "A,Z,AA,AB,AZ,BA,ZZ,AAA" }
        ),
      },
      {
        nombre: "Celdas: número, texto en línea, vacía (no se escribe), cabecera en negrita y texto escapado y limpio para XML",
        ejecutar: () => comparar(
          {
            numero: celdaXml(3.5, "B2"), texto: celdaXml("Viaje", "D3"), nula: celdaXml(null, "A1"), vacia: celdaXml("", "A1"),
            cabecera: celdaXml("fecha", "A1", 1),
            escapado: textoXml("a<b & \"c\" 'd' >e\u0001f"),
          },
          {
            numero: '<c r="B2"><v>3.5</v></c>',
            texto: '<c r="D3" t="inlineStr"><is><t xml:space="preserve">Viaje</t></is></c>',
            nula: "", vacia: "",
            cabecera: '<c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">fecha</t></is></c>',
            escapado: "a&lt;b &amp; &quot;c&quot; &apos;d&apos; &gt;ef",
          }
        ),
      },
      {
        nombre: "Partes del libro: orden, hojas en el libro, relaciones (estilos al final), tipos, anchos y XML bien formado",
        ejecutar: () => {
          const malFormados = partes.filter((p) => new DOMParser().parseFromString(p.contenido, "application/xml").getElementsByTagName("parsererror").length).map((p) => p.nombre);
          return comparar(
            {
              nombres: partes.map((p) => p.nombre).join("|"),
              hojas: de("xl/workbook.xml").includes('<sheet name="pesadas" sheetId="1" r:id="rId1"/><sheet name="alimentos" sheetId="2" r:id="rId2"/>'),
              estilos: de("xl/_rels/workbook.xml.rels").includes('Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"'),
              tipos: de("[Content_Types].xml").includes('PartName="/xl/worksheets/sheet2.xml"'),
              anchos: de("xl/worksheets/sheet1.xml").includes('<cols><col min="1" max="1" width="12" customWidth="1"/><col min="2" max="2" width="9" customWidth="1"/></cols>'),
              fila2: de("xl/worksheets/sheet1.xml").includes('<row r="2"><c r="A2" t="inlineStr"><is><t xml:space="preserve">2026-10-01</t></is></c><c r="B2"><v>82.5</v></c></row>'),
              fija: de("xl/worksheets/sheet1.xml").includes('<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'),
              malFormados: malFormados.join(","),
            },
            {
              nombres: "[Content_Types].xml|_rels/.rels|xl/workbook.xml|xl/_rels/workbook.xml.rels|xl/styles.xml|xl/worksheets/sheet1.xml|xl/worksheets/sheet2.xml",
              hojas: true, estilos: true, tipos: true, anchos: true, fila2: true, fija: true, malFormados: "",
            }
          );
        },
      },
      {
        nombre: "Nombres de hoja que Excel no acepta (más de 31 caracteres, «/», repetidos sin mirar mayúsculas, ninguno) y el ZIP de vuelta",
        ejecutar: () => comparar(
          {
            largo: lanza(() => partesXlsx([{ nombre: "a".repeat(32), filas: [] }])) !== "",
            barra: lanza(() => partesXlsx([{ nombre: "a/b", filas: [] }])) !== "",
            repetida: lanza(() => partesXlsx([{ nombre: "Pesadas", filas: [] }, { nombre: "pesadas", filas: [] }])) !== "",
            ninguna: lanza(() => partesXlsx([])) !== "",
            treintaYUno: lanza(() => partesXlsx([{ nombre: "a".repeat(31), filas: [] }])),
            releido: leerZip(crearXlsx([{ nombre: "x", filas: [["a"], [1]] }])).length,
          },
          { largo: true, barra: true, repetida: true, ninguna: true, treintaYUno: "", releido: 6 }
        ),
      },
    ],
  };
}

// ---------- La alarma de tamaño de data-v1 (R3-a, diciembre de 2026) ----------
// logica/tamano-datos.js. Las cuentas, a mano: el aviso está en 700 KB = 700 × 1024 = 716 800 bytes, y solo salta **por
// encima**. En UTF-8, una «a» ocupa 1 byte, una «ñ» 2, un «€» 3 y un «🍎» 4 (con `length` 2).
function grupoTamanoDatos() {
  const D = "rueda-de-platos:data-v1";
  const MENU = "rueda-de-platos:menu-v1";
  const CABE = "a".repeat(716800);
  const PASA = "a".repeat(716801);
  // Un almacén como el de Firestore, con sus cinco funciones. `rechaza`: las transacciones ejecutan `fn` y fallan al
  // confirmar, como con un documento que no cabe. `foto(clave, texto)` hace llegar una foto a quien escucha.
  function almacenCompleto(docs, { rechaza = false } = {}) {
    const oyentes = [];
    return {
      docs,
      async get(clave) { return clave in docs ? { key: clave, value: docs[clave], shared: false } : null; },
      async set(clave, valor) { docs[clave] = valor; return { key: clave, value: valor, shared: false }; },
      async delete(clave) { delete docs[clave]; return { key: clave, deleted: true, shared: false }; },
      async transaccion(claves, fn) {
        const { escribir, ...resultado } = fn(Object.fromEntries(claves.map((c) => [c, c in docs ? docs[c] : null]))) || {};
        if (rechaza) throw new Error("invalid-argument");
        Object.assign(docs, escribir || {});
        return resultado;
      },
      escuchar(clave, alFoto, alError) {
        const oyente = { clave, alFoto, alError };
        oyentes.push(oyente);
        return () => { oyentes.splice(oyentes.indexOf(oyente), 1); };
      },
      oyentes,
      foto(clave, texto) { oyentes.filter((o) => o.clave === clave).forEach((o) => o.alFoto({ existe: texto !== null, texto, delServidor: true })); },
    };
  }
  return {
    grupo: "Alarma de tamaño de data-v1 (R3-a)",
    casos: [
      {
        // - 716 800 «a» = 716 800 bytes: justo en el límite, no avisa. Una más, 716 801: avisa.
        // - 358 400 «ñ» × 2 = 716 800: no. 358 401 × 2 = 716 802: sí, con solo 358 401 de `length` (contando caracteres no
        //   avisaría hasta el doble).
        // - 238 933 «€» × 3 = 716 799: no. 238 934 × 3 = 716 802: sí (el texto más corto que puede pasar).
        // - 179 200 «🍎» × 4 = 716 800: no. 179 201 × 4 = 716 804: sí.
        nombre: "revisarTamano cuenta bytes, no caracteres, y avisa solo por encima de 700 KB",
        ejecutar: () => {
          const bytes = (texto) => { const r = revisarTamano(D, texto); return r && r.bytes; };
          const info = revisarTamano(D, PASA);
          return comparar(
            {
              aviso: AVISO_DESDE, tope: TOPE_DOCUMENTO, a: bytes(CABE), aMas: bytes(PASA),
              n: bytes("ñ".repeat(358400)), nMas: bytes("ñ".repeat(358401)),
              euro: bytes("€".repeat(238933)), euroMas: bytes("€".repeat(238934)),
              emoji: bytes("🍎".repeat(179200)), emojiMas: bytes("🍎".repeat(179201)),
              info: info && `${info.clave}|${info.bytes}|${info.tope}`,
            },
            {
              aviso: 716800, tope: 1048576, a: null, aMas: 716801, n: null, nMas: 716802, euro: null, euroMas: 716802, emoji: null, emojiMas: 716804,
              info: `${D}|716801|1048576`,
            },
            0
          );
        },
      },
      {
        // La clave está escrita aparte en el módulo (se carga en el arranque): si un día no fuera la de los datos principales,
        // la alarma no miraría nada y nadie lo notaría.
        nombre: "revisarTamano solo mira data-v1 (la misma clave que usa la app) y no falla con lo que no es texto",
        ejecutar: () => comparar(
          {
            misma: CLAVE_VIGILADA === CLAVE_DATOS, menu: revisarTamano(MENU, PASA), nulo: revisarTamano(D, null),
            sinValor: revisarTamano(D, undefined), objeto: revisarTamano(D, { length: 9999999 }), vacio: revisarTamano(D, ""),
          },
          { misma: true, menu: null, nulo: null, sinValor: null, objeto: null, vacio: null }
        ),
      },
      {
        // Cada camino, con un almacén nuevo: leer, guardar, escribir en una transacción y recibir una foto. Con 716 800 no
        // avisa ninguno; con 716 801, uno cada uno, y dice si es lo guardado (leer y escuchar) o lo que se iba a escribir.
        nombre: "vigilarTamano avisa por los cuatro caminos (leer, guardar, transacción y escucha), y no avisa si cabe",
        ejecutar: async () => {
          const probar = async (texto) => {
            const veces = [];
            const caminos = [
              (w) => w.get(D),
              (w) => w.set(D, texto),
              (w) => w.transaccion([D], () => ({ escribir: { [D]: texto } })),
              (w, f) => { w.escuchar(D, () => {}); f.foto(D, texto); },
            ];
            for (const camino of caminos) {
              const f = almacenCompleto({ [D]: camino === caminos[0] ? texto : "{}" });
              const avisos = [];
              await camino(vigilarTamano(f, (info) => avisos.push(info.leido ? "leido" : "escribir")), f);
              veces.push(avisos.join("+") || "nada");
            }
            return veces.join(",");
          };
          return comparar({ cabe: await probar(CABE), pasa: await probar(PASA) }, { cabe: "nada,nada,nada,nada", pasa: "leido,escribir,escribir,leido" });
        },
      },
      {
        // El peor caso: un cambio que salta de golpe por encima del tope (1 048 577 bytes). El servidor lo rechaza, así que
        // no vuelve por la escucha: hay que verlo al salir, sin decir que es lo guardado (M1 de la revisión). El error
        // llega igual a quien escribía y lo guardado no cambia.
        nombre: "vigilarTamano ve también lo que el servidor rechaza por no caber, y no se come el error",
        ejecutar: async () => {
          const f = almacenCompleto({ [D]: "{}" }, { rechaza: true });
          const avisos = [];
          const w = vigilarTamano(f, (info) => avisos.push(`${info.bytes}|${info.leido}`));
          const r = await resultadoDe(() => w.transaccion([D], () => ({ escribir: { [D]: "a".repeat(1048577) } })));
          return comparar({ r, avisos: avisos.join(","), guardado: f.docs[D] }, { r: "invalid-argument", avisos: "1048577|false", guardado: "{}" });
        },
      },
      {
        // Los dos avisos (R18): 700 KB pasados → «cabe todavía»; desde 1 048 576 − 1024 = 1 047 552 bytes → «lleno». Una menos
        // (1 047 551) aún es el primero. Cada uno, una vez. Si lo primero que se ve ya no cabe, solo el segundo, y ya nada más.
        nombre: "vigilarTamano da dos avisos, uno por nivel: grande y, 1 KB antes del tope de Firestore, lleno; si ya empieza lleno, solo ese",
        ejecutar: async () => {
          const ver = async (tamanos) => {
            const f = almacenCompleto({ [D]: "{}" });
            const avisos = [];
            const w = vigilarTamano(f, (info) => avisos.push(`${info.bytes}:${info.lleno ? "lleno" : "grande"}`));
            for (const n of tamanos) await w.set(D, "a".repeat(n));
            return avisos.join(",");
          };
          return comparar(
            { desde: LLENO_DESDE, creciendo: await ver([716800, 716801, 1047551, 1047552, 1048577]), deGolpe: await ver([1047552, 716801, 1047553]), solo: await ver([1047551, 1047551]) },
            { desde: 1047552, creciendo: "716801:grande,1047552:lleno", deGolpe: "1047552:lleno", solo: "1047551:grande" }
          );
        },
      },
      {
        // Una vez por sesión, venga por donde venga; otra sesión (otro almacén envuelto) vuelve a avisar.
        nombre: "vigilarTamano avisa una sola vez por sesión, aunque data-v1 siga pasando y creciendo",
        ejecutar: async () => {
          const f = almacenCompleto({ [D]: PASA });
          const avisos = [];
          const w = vigilarTamano(f, (info) => avisos.push(info.bytes));
          w.escuchar(D, () => {});
          await w.get(D);
          f.foto(D, PASA + "aa");
          await w.set(D, PASA + "a");
          await w.transaccion([D], () => ({ escribir: { [D]: PASA + "aaa" } }));
          let otra = 0;
          await vigilarTamano(f, () => { otra++; }).get(D);
          return comparar({ avisos: avisos.join(","), otra }, { avisos: "716801", otra: 1 });
        },
      },
      {
        // Lo que ve quien usa el almacén es lo de siempre, también si quien avisa falla: lo leído, lo escrito, el resultado de
        // la transacción (sin `escribir`), la que no escribe nada (o no devuelve nada), borrar, la foto entera, el aviso de
        // error de la escucha y dejar de escuchar.
        nombre: "vigilarTamano no cambia nada de lo que pasa por el almacén, ni aunque falle el aviso",
        ejecutar: async () => {
          const f = almacenCompleto({ [D]: PASA, [MENU]: "[]" });
          const w = vigilarTamano(f, () => { throw new Error("el aviso falla"); });
          const leido = await w.get(D);
          const noHay = await w.get("rueda-de-platos:despensa-v1");
          await w.set(D, PASA + "a");
          const trasSet = f.docs[D].length;
          const t = await w.transaccion([D, MENU], (leidos) => ({ escribir: { [MENU]: leidos[MENU] + " " }, visto: leidos[D].length }));
          const sinEscribir = await w.transaccion([MENU], () => ({ hecho: true }));
          const sinNada = await w.transaccion([MENU], () => undefined);
          const fotos = [];
          const alError = () => {};
          const dejar = w.escuchar(D, (foto) => fotos.push(foto), alError);
          const pasaElError = f.oyentes[0].alError === alError;
          f.foto(D, PASA);
          f.foto(D, null);
          dejar();
          await w.delete(MENU);
          return comparar(
            {
              leido: leido.value === PASA, noHay, trasSet, t: JSON.stringify(t), sinEscribir: JSON.stringify(sinEscribir), sinNada: JSON.stringify(sinNada),
              fotos: fotos.length, foto: fotos[0].texto === PASA && fotos[0].delServidor, borrada: fotos[1].existe, pasaElError,
              oyentes: f.oyentes.length, claves: Object.keys(f.docs).join(","),
            },
            {
              leido: true, noHay: null, trasSet: 716802, t: '{"visto":716802}', sinEscribir: '{"hecho":true}', sinNada: "{}",
              fotos: 2, foto: true, borrada: false, pasaElError: true, oyentes: 0, claves: D,
            }
          );
        },
      },
    ],
  };
}

// ---------- Versiones de lo guardado: copias viejas de la app (R12 y el primer paso de R13, noviembre de 2026) ----------
// logica/versiones.js. Lo que se prueba es la regla «una copia de la app nunca escribe encima de datos de una versión
// mayor que la que conoce», en sus dos capas (window.storage protegido y las migraciones), y que con los datos de hoy
// (todos de la versión 1, o sin versión) no cambia nada. Todas las versiones conocidas son la 1, así que los valores
// esperados salen de leer la regla: bloquea solo un número estrictamente mayor que 1 (2, 1,5...); sin versión, una
// lista, 0 o un texto como "2" no bloquean. Los casos de window.storage usan un almacén falso en memoria y son
// asíncronos, como el de verdad.
// `leidos` apunta cada lectura y `valores`, lo escrito en orden; con `sinRed = true`, las lecturas fallan como sin
// conexión; `retrasos` (ms) hace que las siguientes lecturas tarden, una por elemento.
function almacenFalso(docs) {
  const escritos = [];
  const valores = [];
  const borrados = [];
  const leidos = [];
  const almacen = {
    escritos,
    valores,
    borrados,
    leidos,
    sinRed: false,
    retrasos: [],
    async get(clave) {
      leidos.push(clave);
      const ms = almacen.retrasos.shift() || 0;
      if (ms) await new Promise((r) => setTimeout(r, ms));
      if (almacen.sinRed) throw new Error("sin conexión");
      return Object.prototype.hasOwnProperty.call(docs, clave) ? { key: clave, value: docs[clave], shared: false } : null;
    },
    async set(clave, valor) { escritos.push(clave); valores.push(valor); docs[clave] = valor; return { key: clave, value: valor, shared: false }; },
    async delete(clave) { borrados.push(clave); delete docs[clave]; return { key: clave, deleted: true, shared: false }; },
  };
  return almacen;
}
// Qué pasa al ejecutar `fn` (asíncrona o no): "ok", "versionMayor" o el mensaje de otro error.
async function resultadoDe(fn) {
  try {
    await fn();
    return "ok";
  } catch (e) {
    return e && e.versionMayor ? "versionMayor" : String((e && e.message) || e);
  }
}
const MES_NOV = "rueda-de-platos:entreno-2026-11-v1";

function grupoVersiones(carga) {
  return {
    grupo: "Versiones: copias viejas de la app (R12 y R13)",
    casos: [
      {
        nombre: "Leer la versión: solo cuenta un número; sin versión, una lista, 0 o un texto no son «mayor»",
        ejecutar: () => comparar(
          {
            dos: versionGuardada({ version: 2 }), sinCampo: versionGuardada({}), lista: versionGuardada([1, 2]), texto: versionGuardada({ version: "2" }),
            nulo: versionGuardada(null),
            mayor2: esVersionMayor({ version: 2 }, 1), igual: esVersionMayor({ version: 1 }, 1), mayorDecimal: esVersionMayor({ version: 1.5 }, 1),
            cero: esVersionMayor({ version: 0 }, 1), sinVersion: esVersionMayor({}, 1), deLista: esVersionMayor([], 1),
            deTexto: esVersionMayor({ version: "9" }, 1), sinConocida: esVersionMayor({ version: 2 }, undefined),
            revisarRoto: revisarLectura("rueda-de-platos:data-v1", "{roto"), revisarMayor: (revisarLectura(MES_NOV, '{"version":3}') || {}).guardada,
          },
          {
            dos: 2, sinCampo: null, lista: null, texto: null, nulo: null,
            mayor2: true, igual: false, mayorDecimal: true, cero: false, sinVersion: false, deLista: false, deTexto: false, sinConocida: false,
            revisarRoto: null, revisarMayor: 3,
          }
        ),
      },
      {
        // data-v1 es la 2 desde R4 · S5 (las comidas, por meses) y el diario del cuerpo, desde C4 (el sueño, de 0 a 24 h); las demás,
        // la 1. Los meses de comidas, por su forma, como los del
        // entreno.
        nombre: "Cada clave de la nube tiene su versión conocida (todas la 1 salvo data-v1 y el diario del cuerpo, la 2); los meses del entreno y de comidas, por su forma; una desconocida no se comprueba",
        ejecutar: () => {
          const claves = [
            "rueda-de-platos:data-v1", "rueda-de-platos:menu-v1", "rueda-de-platos:menu-simple-v1", "rueda-de-platos:history-v1",
            "rueda-de-platos:history-simple-v1", "rueda-de-platos:despensa-v1", "rueda-de-platos:entreno-catalogo-v1",
            "rueda-de-platos:entreno-indice-v1", "rueda-de-platos:entreno-borrador-v1", "rueda-de-platos:cuerpo-diario-v1",
            "rueda-de-platos:informes-favoritos-v1", "rueda-de-platos:periodo-v1", MES_NOV, claveMes("1999-01"), "rueda-de-platos:comidas-2026-11-v1",
          ];
          return comparar(
            {
              conocidas: claves.map(versionConocida).join(","),
              retirada: versionConocida("rueda-de-platos:push-token-v1"), mesMalFormado: versionConocida("rueda-de-platos:entreno-2026-1-v1"),
              otra: versionConocida("fooddraft:idioma"), sinClave: versionConocida(undefined),
            },
            { conocidas: "2,1,1,1,1,1,1,1,1,2,1,1,1,1,1", retirada: null, mesMalFormado: null, otra: null, sinClave: null }
          );
        },
      },
      {
        // data-v1 desde R4 · S5: una cuenta nueva nace con la de la tabla (la 2), pero migrateData no la sube: un documento sin
        // versión sigue en la 1 (la 2 la pone la mudanza de las comidas; diseño 17, §3.2).
        nombre: "Una sola tabla de versiones: cada migración y cada documento nuevo toman la suya de logica/versiones.js",
        ejecutar: () => comparar(
          {
            datos: initialData().version === VERSIONES_DATOS.datos && VERSIONES_DATOS.datos === 2 && migrateData({}).data.version === 1,
            despensa: DESPENSA_VERSION === VERSIONES_DATOS.despensa && despensaVacia().version === VERSIONES_DATOS.despensa,
            catalogo: migrarCatalogo(null).valor.version === VERSIONES_DATOS.entrenoCatalogo,
            indice: indiceVacio().version === VERSIONES_DATOS.entrenoIndice,
            borrador: VERSION_BORRADOR === VERSIONES_DATOS.entrenoBorrador && migrarBorrador(null).valor.version === VERSIONES_DATOS.entrenoBorrador,
            mes: migrarMes(null, "2026-11").valor.version === VERSIONES_DATOS.entrenoMes,
            diario: VERSION_DIARIO === VERSIONES_DATOS.cuerpoDiario && migrarDiario(null).diario.version === VERSIONES_DATOS.cuerpoDiario,
            favoritos: VERSION_FAVORITOS === VERSIONES_DATOS.informesFavoritos && migrarFavoritos(null).favoritos.version === VERSIONES_DATOS.informesFavoritos,
            periodo: VERSION_PERIODO === VERSIONES_DATOS.periodo && migrarPeriodo(null).version === VERSIONES_DATOS.periodo,
            periodoCuenta: VERSION_PERIODO_CUENTA === VERSIONES_DATOS.periodoCuenta && migrarPeriodoCuenta(null).version === VERSIONES_DATOS.periodoCuenta,
            cola: VERSION_COLA === VERSIONES_DATOS.colaSincro && VERSION_COLA === 1,
            congelada: Object.isFrozen(VERSIONES_DATOS),
          },
          { datos: true, despensa: true, catalogo: true, indice: true, borrador: true, mes: true, diario: true, favoritos: true, periodo: true, periodoCuenta: true, cola: true, congelada: true }
        ),
      },
      {
        // Lo que se lee de window.storage es exactamente lo de siempre, y se escribe como siempre: un JSON roto se deja
        // pasar (lo decide su hook: «ilegible»), igual que una clave desconocida aunque diga versión 9 o una versión "2"
        // en texto.
        nombre: "window.storage protegido, con los datos de hoy: lee y guarda igual que siempre y no avisa de nada",
        ejecutar: async () => {
          const docs = {
            "rueda-de-platos:data-v1": JSON.stringify({ foods: [] }),
            "rueda-de-platos:menu-v1": JSON.stringify([{ id: "a" }]),
            "rueda-de-platos:history-v1": JSON.stringify({ version: 1, lista: [] }),
            "rueda-de-platos:despensa-v1": JSON.stringify({ version: 1, items: [] }),
            [MES_NOV]: JSON.stringify({ version: 1, mes: "2026-11", sesiones: [] }),
            "rueda-de-platos:cuerpo-diario-v1": "{roto",
            "rueda-de-platos:push-token-v1": JSON.stringify({ version: 9 }),
            "rueda-de-platos:informes-favoritos-v1": JSON.stringify({ version: "2", lista: [] }),
          };
          const copia = { ...docs };
          const avisos = [];
          const falso = almacenFalso(docs);
          const w = protegerVersiones(falso, (info) => avisos.push(info));
          let iguales = true;
          for (const clave of Object.keys(copia)) {
            const res = await w.get(clave);
            if (!res || res.value !== copia[clave]) iguales = false;
          }
          const noExiste = await w.get("rueda-de-platos:entreno-catalogo-v1");
          const guardado = await resultadoDe(() => w.set("rueda-de-platos:data-v1", JSON.stringify({ version: 1, foods: [] })));
          const borrado = await resultadoDe(() => w.delete("rueda-de-platos:push-token-v1"));
          return comparar(
            { iguales, noExiste, guardado, borrado, escritos: falso.escritos.join(","), avisos: avisos.length, bloqueo: w.versionMayor() },
            { iguales: true, noExiste: null, guardado: "ok", borrado: "ok", escritos: "rueda-de-platos:data-v1", avisos: 0, bloqueo: null }
          );
        },
      },
      {
        // Lo programado antes del aviso (el guardado de la despensa) sí llega; desde el aviso, nada: ni esa clave ni
        // ninguna otra, ni borrar. Leer sigue funcionando. Se avisa una sola vez aunque se vuelva a leer el mes.
        nombre: "window.storage protegido: un mes del entreno de la versión 2 bloquea todo lo que se guarda o se borra y avisa una vez",
        ejecutar: async () => {
          const docs = {
            "rueda-de-platos:data-v1": JSON.stringify({ version: 1, foods: [] }),
            "rueda-de-platos:despensa-v1": JSON.stringify({ version: 1, items: [] }),
            [MES_NOV]: JSON.stringify({ version: 2, mes: "2026-11", sesiones: [], algoNuevo: true }),
          };
          const avisos = [];
          const falso = almacenFalso(docs);
          const w = protegerVersiones(falso, (info) => avisos.push(info));
          const antes = await resultadoDe(() => w.set("rueda-de-platos:despensa-v1", JSON.stringify({ version: 1, items: [] })));
          let infoError = null;
          const leerMes = await resultadoDe(async () => {
            try { await w.get(MES_NOV); } catch (e) { infoError = e.info; throw e; }
          });
          const leerDatos = await resultadoDe(() => w.get("rueda-de-platos:data-v1"));
          const guardarDatos = await resultadoDe(() => w.set("rueda-de-platos:data-v1", "{}"));
          const guardarMes = await resultadoDe(() => w.set(MES_NOV, JSON.stringify({ version: 1, mes: "2026-11", sesiones: [] })));
          const borrar = await resultadoDe(() => w.delete("rueda-de-platos:despensa-v1"));
          const otraVez = await resultadoDe(() => w.get(MES_NOV));
          const b = w.versionMayor();
          return comparar(
            {
              antes, leerMes, leerDatos, guardarDatos, guardarMes, borrar, otraVez,
              escritos: falso.escritos.join(","), borrados: falso.borrados.length, mesIntacto: JSON.parse(docs[MES_NOV]).algoNuevo,
              avisos: avisos.length, aviso: avisos[0] && `${avisos[0].clave}|${avisos[0].guardada}|${avisos[0].conocida}`,
              error: infoError && `${infoError.clave}|${infoError.guardada}|${infoError.conocida}`, bloqueo: b && `${b.clave}|${b.guardada}|${b.conocida}`,
            },
            {
              antes: "ok", leerMes: "versionMayor", leerDatos: "ok", guardarDatos: "versionMayor", guardarMes: "versionMayor", borrar: "versionMayor", otraVez: "versionMayor",
              escritos: "rueda-de-platos:despensa-v1", borrados: 0, mesIntacto: true,
              avisos: 1, aviso: `${MES_NOV}|2|1`, error: `${MES_NOV}|2|1`, bloqueo: `${MES_NOV}|2|1`,
            }
          );
        },
      },
      {
        // Los menús: la lista suelta de siempre y el sobre de la versión 1 se leen; el sobre de la versión 2, no. El
        // período bloquea desde fuera (bloquearPorVersion; el segundo aviso ya no cuenta). Una copia con `{ ...almacen }`
        // (la de «Eliminar cuenta») comparte el bloqueo, porque las funciones no usan `this`.
        nombre: "window.storage protegido: menús en sus dos formas, el sobre de la versión 2, el bloqueo desde fuera y la copia con {...}",
        ejecutar: async () => {
          const docs = {
            "rueda-de-platos:menu-v1": JSON.stringify({ version: 1, slots: [] }),
            "rueda-de-platos:menu-simple-v1": JSON.stringify([]),
            "rueda-de-platos:history-simple-v1": JSON.stringify({ version: 2, lista: [] }),
          };
          const avisosA = [];
          const a = protegerVersiones(almacenFalso(docs), (info) => avisosA.push(info));
          const sobre1 = await resultadoDe(() => a.get("rueda-de-platos:menu-v1"));
          const lista = await resultadoDe(() => a.get("rueda-de-platos:menu-simple-v1"));
          const sobre2 = await resultadoDe(() => a.get("rueda-de-platos:history-simple-v1"));
          const avisosB = [];
          const b = protegerVersiones(almacenFalso({}), (info) => avisosB.push(info));
          const copia = { ...b };
          const antesDeBloquear = await resultadoDe(() => copia.set("rueda-de-platos:data-v1", "{}"));
          b.bloquearPorVersion({ clave: "fooddraft:periodo-v1", guardada: 3, conocida: 1 });
          b.bloquearPorVersion({ clave: "otra", guardada: 4, conocida: 1 });
          const trasBloquear = await resultadoDe(() => copia.set("rueda-de-platos:data-v1", "{}"));
          return comparar(
            {
              sobre1, lista, sobre2, avisosA: avisosA.length, antesDeBloquear, trasBloquear,
              avisosB: avisosB.length, claveB: b.versionMayor().clave, guardadaB: copia.versionMayor().guardada,
            },
            { sobre1: "ok", lista: "ok", sobre2: "versionMayor", avisosA: 1, antesDeBloquear: "ok", trasBloquear: "versionMayor", avisosB: 1, claveB: "fooddraft:periodo-v1", guardadaB: 3 }
          );
        },
      },
      {
        // Revisión de R12, ronda 1, I1: el borrador del entreno se subía sin haberlo leído (su lectura había fallado sin
        // conexión), así que la protección nunca veía su versión. Ahora una clave comprobada no se escribe sin haberla
        // leído antes en la sesión. Cuentas a mano:
        // A) borrador de la versión 2 sin leer: el `set` lee primero (1 lectura), bloquea y no escribe; sigue la 2.
        // B) sin conexión: el `set` falla con el error de la red (no es de versión), nada escrito, sin aviso; vuelta la
        //    red, el siguiente `set` lee (2.ª lectura) y escribe; un tercer `set` ya no lee (siguen 2).
        // C) una clave leída al cargar (también un «no existe») no se vuelve a leer al escribirla; una no comprobada
        //    (push-token-v1) tampoco se lee.
        // D) dos `set` seguidos de una clave sin leer: una sola lectura, y las escrituras en el orden en que se pidieron.
        nombre: "window.storage protegido: ninguna clave se escribe sin haberla leído antes (el borrador del entreno sin conexión, I1)",
        ejecutar: async () => {
          const BORRADOR = "rueda-de-platos:entreno-borrador-v1";
          const avisosA = [];
          const docsA = { [BORRADOR]: JSON.stringify({ version: 2, sesion: { id: "otro-aparato" } }) };
          const fa = almacenFalso(docsA);
          const a = protegerVersiones(fa, (info) => avisosA.push(info));
          const subirA = await resultadoDe(() => a.set(BORRADOR, JSON.stringify({ version: 1, sesion: null })));
          const avisosB = [];
          const fb = almacenFalso({ [BORRADOR]: JSON.stringify({ version: 1, sesion: null }) });
          const b = protegerVersiones(fb, (info) => avisosB.push(info));
          fb.sinRed = true;
          const sinRed = await resultadoDe(() => b.set(BORRADOR, JSON.stringify({ version: 1, sesion: { id: "mio" } })));
          const escritosSinRed = fb.escritos.length;
          fb.sinRed = false;
          const conRed = await resultadoDe(() => b.set(BORRADOR, JSON.stringify({ version: 1, sesion: { id: "mio" } })));
          const otraVez = await resultadoDe(() => b.set(BORRADOR, JSON.stringify({ version: 1, sesion: null })));
          const fc = almacenFalso({});
          const c = protegerVersiones(fc);
          await c.get("rueda-de-platos:despensa-v1");
          await c.set("rueda-de-platos:despensa-v1", "{}");
          await c.set("rueda-de-platos:push-token-v1", "x");
          const docsD = {};
          const fd = almacenFalso(docsD);
          const d = protegerVersiones(fd);
          await Promise.all([d.set(BORRADOR, "primero"), d.set(BORRADOR, "segundo")]);
          return comparar(
            {
              subirA, leidasA: fa.leidos.length, escritosA: fa.escritos.length, sigueV2: JSON.parse(docsA[BORRADOR]).version, avisosA: avisosA.length,
              sinRed, escritosSinRed, avisosB: avisosB.length, conRed, otraVez, leidasB: fb.leidos.length, escritosB: fb.escritos.length,
              leidasC: fc.leidos.join(","), escritosC: fc.escritos.join(","),
              leidasD: fd.leidos.length, escritosD: fd.escritos.length, finalD: docsD[BORRADOR],
            },
            {
              subirA: "versionMayor", leidasA: 1, escritosA: 0, sigueV2: 2, avisosA: 1,
              sinRed: "sin conexión", escritosSinRed: 0, avisosB: 0, conRed: "ok", otraVez: "ok", leidasB: 2, escritosB: 2,
              leidasC: "rueda-de-platos:despensa-v1", escritosC: "rueda-de-platos:despensa-v1,rueda-de-platos:push-token-v1",
              leidasD: 1, escritosD: 2, finalD: "segundo",
            }
          );
        },
      },
      {
        // Revisión de R12, ronda 2. R2-1: una escritura espera su lectura previa (300 ms); mientras, la lectura del hook
        // (10 ms) da la clave por leída; una segunda escritura pedida después tiene que esperar igual a la previa, para
        // no adelantarse: se escriben «viejo» y luego «nuevo», y queda «nuevo». R2-2: «Eliminar cuenta» pausa el
        // almacén; una escritura que esperaba su lectura previa (200 ms) se para al volver de ella, y una nueva ni lee;
        // al reanudar (si la función falla) se escribe sin volver a leer (la previa sí se completó): 1 lectura, 1 escritura.
        nombre: "window.storage protegido: el orden se mantiene aunque otra lectura termine entre medias, y «Eliminar cuenta» para lo que esperaba su lectura",
        ejecutar: async () => {
          const BORRADOR = "rueda-de-platos:entreno-borrador-v1";
          const docsF = {};
          const f = almacenFalso(docsF);
          const w = protegerVersiones(f);
          f.retrasos = [300, 10];
          const e1 = w.set(BORRADOR, "viejo");
          await w.get(BORRADOR);
          const e2 = w.set(BORRADOR, "nuevo");
          await Promise.all([e1, e2]);
          const g = almacenFalso({});
          const p = protegerVersiones(g);
          g.retrasos = [200];
          const esperando = resultadoDe(() => p.set(BORRADOR, "tarde"));
          p.pausarEscrituras("Eliminando la cuenta");
          const enPausa = await resultadoDe(() => p.set("rueda-de-platos:data-v1", "{}"));
          const tarde = await esperando;
          p.reanudarEscrituras();
          const despues = await resultadoDe(() => p.set(BORRADOR, "luego"));
          return comparar(
            {
              orden: f.valores.join(","), final: docsF[BORRADOR], leidasF: f.leidos.length,
              enPausa, tarde, despues, escritosG: g.valores.join(","), leidasG: g.leidos.length,
            },
            {
              orden: "viejo,nuevo", final: "nuevo", leidasF: 2,
              enPausa: "Eliminando la cuenta", tarde: "Eliminando la cuenta", despues: "ok", escritosG: "luego", leidasG: 1,
            }
          );
        },
      },
      {
        // La segunda capa: ninguna migración rebaja una versión mayor a la suya (antes, `version !== 1` la «arreglaba» y
        // el hook la reescribía). Con la versión 1, sin versión o con un valor raro, siguen como siempre.
        // Cada error dice su clave (la de esa migración): así un nombre mal escrito en exigirVersionConocida se nota.
        // data-v1 conoce la 2 desde R4 · S5, y el diario del cuerpo desde C4: para ellos, la mayor es la 3.
        nombre: "Las migraciones se niegan a tocar un documento de una versión mayor (cada una con su clave), y con la suya, sin versión o con un valor raro siguen igual",
        ejecutar: () => {
          const v2 = { version: 2 };
          const claveDe = (fn) => {
            try { fn(); return "no lanza"; } catch (e) { return e && e.versionMayor && e.info ? e.info.clave : "otro error: " + (e && e.message); }
          };
          const lanzan = [
            claveDe(() => migrateData({ version: 3, foods: [] })),
            claveDe(() => migrarDespensa({ ...v2, items: [] }, "2026-11-17")),
            claveDe(() => migrarCatalogo({ ...v2 })),
            claveDe(() => migrarIndice({ ...v2, meses: {} })),
            claveDe(() => migrarMes({ ...v2, sesiones: [] }, "2026-11")),
            claveDe(() => migrarBorrador({ ...v2, sesion: null })),
            claveDe(() => migrarDiario({ version: 3, dias: {} })),
            claveDe(() => migrarFavoritos({ ...v2, lista: [] })),
            claveDe(() => migrarPeriodo({ ...v2, regla: [] })),
            claveDe(() => migrarPeriodoCuenta({ ...v2, dias: {} })),
          ];
          return comparar(
            {
              lanzan: lanzan.join(","),
              despensaSinVersion: migrarDespensa({ items: [] }, "2026-11-17").despensa.version,
              mesTexto: migrarMes({ version: "2", sesiones: [] }, "2026-11").valor.version,
              catalogoUno: migrarCatalogo({ version: 1 }).valor.version,
              periodoCero: migrarPeriodo({ version: 0, regla: [] }).version,
              datosTexto: migrateData({ version: "x" }).data.version,
              datosCero: migrateData({ version: 0 }).data.version,
              datosDos: migrateData({ version: 2 }).data.version,
              diarioDos: migrarDiario({ version: 2, dias: {} }).diario.version,
            },
            {
              lanzan: [
                "rueda-de-platos:data-v1", "rueda-de-platos:despensa-v1", "rueda-de-platos:entreno-catalogo-v1", "rueda-de-platos:entreno-indice-v1",
                "rueda-de-platos:entreno-2026-11-v1", "rueda-de-platos:entreno-borrador-v1", "rueda-de-platos:cuerpo-diario-v1",
                "rueda-de-platos:informes-favoritos-v1", "fooddraft:periodo-v1", "rueda-de-platos:periodo-v1",
              ].join(","),
              despensaSinVersion: 1, mesTexto: 1, catalogoUno: 1, periodoCero: 1, datosTexto: 1, datosCero: 1, datosDos: 2, diarioDos: 2,
            }
          );
        },
      },
      {
        // data-v1 era la única clave sin `version` (H11). Ahora la recibe una vez (changed) y después no cambia. Las copias
        // de antes la conservan porque migrateData copia el documento entero: lo prueba un campo cualquiera que no conoce.
        // Desde R4 · S5 una cuenta nueva nace en la 2 (initialData toma VERSIONES.datos); un documento sin versión sigue recibiendo
        // la 1 (la de lo guardado siempre).
        nombre: "data-v1 recibe version: 1 una sola vez; una cuenta nueva nace en la 2; migrateData conserva lo que no conoce",
        ejecutar: () => {
          const alDia = migrateData({ perfil: { nombre: "X" }, pesoTracking: { entradas: [] } }).data;
          const sinVersion = { ...alDia };
          delete sinVersion.version;
          const primera = migrateData(JSON.parse(JSON.stringify(sinVersion)));
          const segunda = migrateData(JSON.parse(JSON.stringify(primera.data)));
          return comparar(
            {
              primeraCambia: primera.changed, version: primera.data.version, segundaCambia: segunda.changed,
              nueva: initialData().version, conserva: migrateData({ campoNuevo: { a: 1 } }).data.campoNuevo.a,
            },
            { primeraCambia: true, version: 1, segundaCambia: false, nueva: 2, conserva: 1 }
          );
        },
      },
      {
        // La trampa de R4 · S5 (diseño 17, §3.2): con VERSIONES.datos en 2, migrateData no puede subir la versión a un data-v1 sin
        // mudar (le pondría la 2 con las comidas dentro y bloquearía las copias sin S5 antes de la mudanza). Sin versión, con "2"
        // en texto o con la 1: la 1, y se le crea `comidasCompletadas: {}`. Con la 2: la 2, sin crearle `comidasCompletadas` (si
        // no, volvería en cada foto); lo que traiga (lo no mudable) se queda, con los `true` pasados a `{ hecha: true }`. La 3
        // lanza (versión mayor).
        nombre: "migrateData con data-v1 en la versión 2 (R4, S5): no sube la versión y solo crea las comidas en la 1",
        ejecutar: () => {
          const v = (doc) => migrateData(doc).data;
          let tres = "no lanza";
          try {
            migrateData({ version: 3 });
          } catch (e) {
            tres = e.versionMayor ? "versionMayor" : "otro";
          }
          const dos = v({ version: 2, perfil: { nombre: "X" } });
          const dosConResto = v({ version: 2, comidasCompletadas: { "2026-13-45": { Comida: true } } });
          return comparar(
            {
              sin: `${v({}).version}|${JSON.stringify(v({}).comidasCompletadas)}`, texto: v({ version: "2" }).version, uno: v({ version: 1 }).version,
              dos: dos.version, dosSinComidas: dos.comidasCompletadas === undefined, dosResto: JSON.stringify(dosConResto.comidasCompletadas), tres,
            },
            { sin: "1|{}", texto: 1, uno: 1, dos: 2, dosSinComidas: true, dosResto: JSON.stringify({ "2026-13-45": { Comida: { hecha: true } } }), tres: "versionMayor" }
          );
        },
      },
      {
        // Día 10: el sueño con una `fuente` (como la de un reloj, H5) y un campo `peso` en el día; día 11: solo un campo
        // desconocido; día 12: lo de siempre. Nada cambia (changed: false) y todo se queda. Corregir a mano el sueño del
        // día 10 lo rehace sin `fuente` (lo apuntado a mano no viene de ningún aparato), pero el `peso` del día sigue.
        nombre: "Sueño y pasos conservan lo que no conocen (un día, un sueño, el documento); corregir a mano rehace el sueño",
        ejecutar: () => {
          const guardado = {
            version: 2, extra: "x",
            dias: {
              "2026-11-10": { sueno: { horas: 7, calidad: 6, fuente: "reloj" }, pasos: 5000, peso: 70 },
              "2026-11-11": { nota: "solo esto" },
              "2026-11-12": { sueno: { horas: 7, calidad: 8 } },
            },
          };
          const { diario, changed } = migrarDiario(JSON.parse(JSON.stringify(guardado)));
          const corregido = apuntarSueno(diario, "2026-11-10", 8, 8).dias["2026-11-10"];
          return comparar(
            {
              changed, extra: diario.extra, fuente: diario.dias["2026-11-10"].sueno.fuente, horas: diario.dias["2026-11-10"].sueno.horas,
              peso: diario.dias["2026-11-10"].peso, pasos: diario.dias["2026-11-10"].pasos, nota: diario.dias["2026-11-11"].nota,
              fechas: Object.keys(diario.dias).join(","), igual: JSON.stringify(diario) === JSON.stringify(guardado),
              corregidoFuente: corregido.sueno.fuente, corregidoHoras: corregido.sueno.horas, corregidoPeso: corregido.peso,
            },
            {
              changed: false, extra: "x", fuente: "reloj", horas: 7, peso: 70, pasos: 5000, nota: "solo esto",
              fechas: "2026-11-10,2026-11-11,2026-11-12", igual: true,
              corregidoFuente: undefined, corregidoHoras: 8, corregidoPeso: 70,
            }
          );
        },
      },
      {
        // Favoritos: se conservan el campo `orden` del documento y los campos de más de los favoritos bien formados; el
        // de tipo desconocido se quita (changed, porque la lista baja de 3 a 2). Período: se conserva `ciclos`, también
        // al marcar un día.
        nombre: "Favoritos y período conservan lo que no conocen; un favorito de un tipo desconocido sí se quita",
        ejecutar: () => {
          const { favoritos, changed } = migrarFavoritos({
            version: 1, orden: "manual",
            lista: [{ id: "a", tipo: "pre", color: "verde" }, { id: "b", tipo: "cons", spec: { pregunta: "libre" }, nota: "x" }, { id: "c", tipo: "nuevo" }],
          });
          const p = migrarPeriodo({ version: 1, regla: ["2026-11-01"], relaciones: [], ciclos: { media: 28 } });
          // Una lista guardada (nunca ha pasado) se toma por vacía, sin copiar sus posiciones como campos «0», «1»...
          const campos = (o) => Object.keys(o).join(",");
          return comparar(
            {
              orden: favoritos.orden, ids: favoritos.lista.map((f) => f.id).join(","), color: favoritos.lista[0].color, nota: favoritos.lista[1].nota,
              pregunta: favoritos.lista[1].spec.pregunta, changed,
              ciclos: p.ciclos.media, regla: p.regla.join(","), version: p.version,
              diarioLista: campos(migrarDiario([1, 2]).diario), favoritosLista: campos(migrarFavoritos([1]).favoritos), periodoLista: campos(migrarPeriodo([1])),
            },
            {
              orden: "manual", ids: "a,b", color: "verde", nota: "x", pregunta: "libre", changed: true,
              ciclos: 28, regla: "2026-11-01", version: 1,
              diarioLista: "version,dias", favoritosLista: "version,lista", periodoLista: "version,regla,relaciones",
            }
          );
        },
      },
      {
        // R13, primer paso: se leen la lista suelta de siempre y el sobre; cualquier otra forma, null (se ignora).
        nombre: "Menús e historial: se leen en lista suelta y en sobre { version, slots } / { version, lista }; otra forma, nada",
        ejecutar: () => comparar(
          {
            menuLista: leerMenuGuardado([{ id: "a" }]).length, menuSobre: leerMenuGuardado({ version: 1, slots: [{ id: "a" }, { id: "b" }] }).length,
            menuSinSlots: leerMenuGuardado({ version: 1 }), menuVacio: leerMenuGuardado({}), menuNulo: leerMenuGuardado(null), menuTexto: leerMenuGuardado("x"),
            histLista: leerHistorialGuardado([{ id: "h" }]).length, histSobre: leerHistorialGuardado({ version: 1, lista: [{ id: "h" }, { id: "i" }, { id: "j" }] }).length,
            histSlots: leerHistorialGuardado({ version: 1, slots: [] }), histNulo: leerHistorialGuardado(null),
          },
          { menuLista: 1, menuSobre: 2, menuSinSlots: null, menuVacio: null, menuNulo: null, menuTexto: null, histLista: 1, histSobre: 3, histSlots: null, histNulo: null }
        ),
      },
      {
        // Una clave nueva en la nube tiene que entrar en la tabla de logica/versiones.js (si no, no se protegería el día
        // que suba su versión). Se lee el código de la app (app.jsx, auth-bootstrap.jsx, los archivos de ui/archivos.json
        // y los módulos de logica/ del importmap de index.html) y se buscan todos los «rueda-de-platos:…-vN» escritos
        // enteros (también una clave nueva acabada en -v2). Los meses del entreno se forman con una plantilla y no
        // aparecen así. Solo se admite sin versión la retirada push-token-v1.
        nombre: "Todas las claves «rueda-de-platos:…-vN» que aparecen en el código tienen su versión en logica/versiones.js",
        ejecutar: async () => {
          const html = await fetch("../index.html", { cache: "no-store" }).then((r) => r.text());
          const mapa = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
          const logica = Object.values(mapa).filter((ruta) => ruta.startsWith("./logica/")).map((ruta) => ruta.slice(2));
          const ui = (carga && carga.archivosLista) || [];
          const archivos = ["app.jsx", "auth-bootstrap.jsx", ...ui, ...logica];
          const encontradas = new Set();
          for (const archivo of archivos) {
            const texto = await fetch("../" + archivo, { cache: "no-store" }).then((r) => r.text());
            (texto.match(/rueda-de-platos:[a-z0-9-]+-v\d+\b/g) || []).forEach((c) => encontradas.add(c));
          }
          const sinVersion = [...encontradas].filter((c) => versionConocida(c) === null && c !== "rueda-de-platos:push-token-v1").sort();
          return comparar(
            { leidos: archivos.length > 40 && logica.length > 30, hayClaves: encontradas.size >= 11, sinVersion: sinVersion.join(",") },
            { leidos: true, hayClaves: true, sinVersion: "" }
          );
        },
      },
    ],
  };
}
