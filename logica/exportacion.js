// ---------- «Descargar mis datos»: la exportación completa ----------
// Módulo de lógica pura (sin JSX, sin React, sin Firebase): con todo lo que la app tiene de una cuenta, arma el
// contenido del archivo que se descarga desde Ajustes → Privacidad (auditoría de noviembre de 2026, etapa 4, punto
// 12b; derechos de acceso y portabilidad, RGPD arts. 15 y 20). Leer los datos lo hace la interfaz
// (ui/ajustes/exportar.js) y empaquetarlos, logica/zip.js (y el Excel, logica/xlsx.js); aquí solo se decide qué va y con qué forma, para poder
// probarlo en validacion/ con datos inventados.
//
// Qué va en el archivo (un ZIP, sin comprimir):
// - `datos.json`: **todo**, con los mismos nombres de campo que guarda la app. Cada sección corresponde a una de
//   documentacion/diccionario-datos.md, que explica cada campo. Es el formato para otro programa (y, algún día, el
//   puente hacia una base de estudios: 04 §4.2 de la auditoría).
// - Las tablas de medidas (pesadas, ciclos de peso, comidas hechas, entrenos, series, series previstas, sueño y pasos, período), la de las
//   decisiones (la etapa, los objetivos, la actividad... con su fecha) y la de alimentos, una fila por medida («tabla larga»), en dos formatos con los mismos datos: `datos.xlsx` (una hoja
//   por tabla; se abre bien en cualquier Excel, logica/xlsx.js) y un CSV por tabla (el formato de los programas).
// - `LEEME.txt`: qué es cada archivo, las unidades y los avisos, en el idioma de la app.
//
// Decisiones:
// - **«Sin dato» no es 0**: un valor que no existe sale como casilla vacía en las tablas, nunca como 0, y en el JSON
//   el campo simplemente no está (o es `null`, como en la app).
// - Cabeceras, nombres de archivo y de hoja fijos, en español y sin tildes: son identificadores, igual que los
//   `mealType` o los tipos de serie, que salen tal cual se guardan. En las columnas de sí o no, 1 y 0 (se pueden
//   sumar). El formato de los CSV, más abajo («CSV»).
// - Las horas de los entrenos salen en hora local («AAAA-MM-DD HH:MM») y también tal cual se guardan (UTC, ISO 8601). La local es
//   la del sitio donde se empezó el entreno (o donde se escribió su fecha a mano), con la zona que lleva (columna `zona`): el entreno de las 19:00 de un viaje
//   sale a las 19:00 aunque se descargue de vuelta en casa. Los de antes de guardarla (sin `zona`) salen, como siempre, en la del
//   aparato que exporta, que el JSON apunta (`zonaHorariaDelAparato`, con el nombre avisando de que es la de ahora, no la de cada dato).
// - Las marcas de tiempo de Firestore (firmas, premium, buzón) salen como texto ISO 8601.
// - El índice del entreno no va: es una caché que se rehace a partir de las sesiones, que sí van todas.
// - **Los campos técnicos del motor de sincronización no van** (R4, diseño §5.2): `_sellos` (la hora del último cambio
//   de cada dato, para decidir qué cambio gana entre dos aparatos), `_aplicadas`, `_t`, `_g`, `_e` y `_i`. Son de la app, no
//   de la persona, y no dicen nada de ella. Se quitan en cualquier profundidad de lo que guarda la app (`CAMPOS_TECNICOS`).
// - **Los cambios de este aparato que no se han podido guardar** en la cuenta (los que el motor ha apartado, o los que
//   esta copia de la app no sabe enviar) van aparte, en `soloEsteAparato.cambiosSinGuardar`, tal como se hicieron (§5.11):
//   no están en el resto del archivo (que es lo que hay en la cuenta) y no se presentan como guardados. Antes de exportar,
//   ui/ajustes/exportar.js envía lo que se pueda y espera a que salga.

import { t } from "i18n";
import { despensaVacia } from "despensa";
import { PRESETS_COMIDAS } from "objetivos";
import { ejercicioPorId } from "entreno-ejercicios";
import { nombreEjercicio } from "entreno-nombres";
import { duracionEfectiva, fechaLocal } from "entreno-calculo";
import { esfuerzoDe } from "entreno-sesion";
import { emparejarPlan, seriesDelPlan, sustituidoPor, tienePlan } from "entreno-plan";
import { entradasDecisiones } from "decisiones";
import { estaHecha, respuestaDe, tieneCambios } from "comida-real";
import { puedeSerRecorte } from "cuerpo-diario";
import { listasDelPeriodo } from "periodo";
import { crearXlsx } from "xlsx";

export const FORMATO_EXPORTACION = "fooddraft-exportacion";
// Sube cuando cambie la forma de `datos.json` o de un CSV (columnas, nombres de archivo): quien lea el archivo con
// un programa sabe así qué forma esperar.
// - 1: la primera (noviembre de 2026, etapa 4, punto 12b).
// - 2: `soloEsteAparato.cambiosSinGuardar` (R4, S1b) y sin los campos técnicos del motor de sincronización.
// - 3: la tabla `decisiones` (el historial del perfil, logica/decisiones.js) y, en `comidas-hechas`, la respuesta de «No la
//   hice», la semana y el día del menú y lo previsto; la tabla `series-previstas`, y en `entrenos` y `series`, la zona y si había plan.
// - 4: el período de la cuenta, en `cuerpo.periodo`. `soloEsteAparato.periodo` se queda para lo que haya en el aparato sin subir
//   (`null` si no hay), y `periodo.csv` junta los dos sin cambiar de forma.
// - 5: en `comidas-hechas`, lo comido de más (`extras`), y en `entrenos`, el esfuerzo del 1 al 10 (`esfuerzo_sobre_10`).
export const VERSION_EXPORTACION = 5;

// Los campos técnicos del motor de sincronización (diseño de R4, §5.2), que la exportación no saca.
export const CAMPOS_TECNICOS = ["_sellos", "_aplicadas", "_t", "_g", "_e", "_i"];

export const UNIDADES = {
  peso: "kg", altura: "cm", distancia: "km", duracion: "s", sueno: "h", energia: "kcal", nutrientes: "g",
  alimentos: "por 100 g",
};

// Orden en que salen las comidas de un día: el del reparto con las cinco (Desayuno … Cena). Un tipo que no esté ahí
// (no debería haberlo) va detrás, por orden alfabético.
const ORDEN_COMIDAS = ((PRESETS_COMIDAS || []).find((p) => p.id === "cinco-5") || { meals: [] }).meals;

// ---------- Utilidades ----------
const ms = (x) => (x === null || x === undefined ? null : typeof x === "number" ? x : new Date(x).getTime());
const dos = (n) => String(n).padStart(2, "0");

// El formato de cada zona, hecho una sola vez: crearlo cuesta cien veces más que usarlo, y la descarga lo pide en cada fila (con años
// de entrenos, miles).
const FORMATOS_DE_ZONA = new Map();
function formatoDeZona(zona) {
  if (!FORMATOS_DE_ZONA.has(zona)) {
    FORMATOS_DE_ZONA.set(zona, new Intl.DateTimeFormat("en-US", {
      timeZone: zona, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }));
  }
  return FORMATOS_DE_ZONA.get(zona);
}

// Un instante visto en una zona horaria, «AAAA-MM-DD HH:MM», o null si el navegador no conoce esa zona (o no es una zona).
function horaEnZona(t0, zona) {
  try {
    const partes = {};
    formatoDeZona(zona).formatToParts(new Date(t0)).forEach((p) => { partes[p.type] = p.value; });
    return `${partes.year}-${partes.month}-${partes.day} ${partes.hour}:${partes.minute}`;
  } catch (e) {
    return null;
  }
}

// Fecha y hora local «AAAA-MM-DD HH:MM» de un instante (texto ISO o milisegundos); "" si no hay. Con `zona`, la de allí; sin ella (o
// con una que el navegador no entiende), la de este aparato.
export function horaLocal(instante, zona = null) {
  const t0 = ms(instante);
  if (t0 === null || Number.isNaN(t0)) return "";
  const alli = zona ? horaEnZona(t0, zona) : null;
  if (alli) return alli;
  const d = new Date(t0);
  return `${fechaLocal(t0)} ${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

// Texto de fecha cualquiera (el `creationTime` de Authentication: «Tue, 03 Mar 2026 17:55:00 GMT») → ISO 8601, o
// null si no se entiende. Nunca se inventa una fecha.
export function isoDeTexto(texto) {
  if (!texto) return null;
  const d = new Date(texto);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

// Cambia, en cualquier profundidad, las marcas de tiempo de Firestore (objetos con `toDate()`) y las fechas por su
// texto ISO 8601. Lo demás se copia tal cual. Una marca que no da una fecha válida sale como null.
export function marcasATexto(valor) {
  if (valor === null || valor === undefined) return valor;
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor.toISOString();
  if (typeof valor === "object" && typeof valor.toDate === "function") {
    try {
      return marcasATexto(valor.toDate());
    } catch (e) {
      return null;
    }
  }
  if (Array.isArray(valor)) return valor.map(marcasATexto);
  if (typeof valor === "object") {
    const copia = {};
    Object.keys(valor).forEach((k) => { copia[k] = marcasATexto(valor[k]); });
    return copia;
  }
  return valor;
}

// Un menú y su historial para `datos.json`, como los daban los hooks antes de R4 · S4a (desde entonces se leen del servidor,
// ui/ajustes/exportar.js): el menú, null si no hay o está vacío (lo que da la migración del motor con un menú dañado:
// `siIlegible`); el historial, una lista (vacía si no hay). Así `datos.json` no cambia ni de forma ni de valores.
export function menuParaExportar(menu, historial) {
  return { menu: Array.isArray(menu) && menu.length ? menu : null, historial: Array.isArray(historial) ? historial : [] };
}

// La despensa para `datos.json`, como la daba el hook antes de R4 · S4b (una cuenta que nunca ha apuntado nada salía con una
// vacía, `despensaVacia`, no con null): así `datos.json` no cambia (revisión del diseño de S4, S5).
export function despensaParaExportar(guardada) {
  return guardada && typeof guardada === "object" && !Array.isArray(guardada) ? guardada : despensaVacia();
}

// Una copia de `valor` sin los campos técnicos del motor (`CAMPOS_TECNICOS`), en cualquier profundidad. Lo demás se
// copia tal cual; no toca lo que recibe (lo que se ve en pantalla viene congelado del motor).
export function sinCamposTecnicos(valor) {
  if (Array.isArray(valor)) return valor.map(sinCamposTecnicos);
  if (!valor || typeof valor !== "object") return valor;
  const copia = {};
  Object.keys(valor).forEach((k) => {
    if (!CAMPOS_TECNICOS.includes(k)) copia[k] = sinCamposTecnicos(valor[k]);
  });
  return copia;
}

// Los cambios de este aparato que no se han podido guardar en la cuenta (las entradas de la cola del motor que da
// `motor.sinGuardar()`), en la forma de la exportación: qué operación era, con qué datos, cuándo se hizo (la hora del
// reloj del motor, que es la del aparato salvo que este haya visto antes un cambio con una hora más adelantada) y por
// qué no ha salido (`motivo`: los de las apartadas de sincro-operaciones.js; «desconocida» si es de una versión más nueva
// de la app que esta copia no sabe enviar; «parado» si el envío está parado por un ritmo anormal; «copiaVieja» si es una
// copia del entreno de antes de R4 · S3b que no se ha podido pasar a la cola del motor, como una sesión con fecha imposible:
// esas no tienen `id` ni `hechoEn`). Una entrada pendiente sin motivo es de una versión más nueva. Del más antiguo al más
// reciente.
export function cambiosSinGuardarParaExportar(entradas) {
  return (entradas || [])
    .filter((e) => e && typeof e.op === "string")
    .map((e) => ({
      id: typeof e.id === "string" ? e.id : null,
      operacion: e.op,
      datos: e.args === undefined ? null : e.args,
      hechoEn: typeof e.creada === "number" && Number.isFinite(e.creada) ? new Date(e.creada).toISOString() : null,
      motivo: e.motivo || (e.estado === "apartada" ? null : "desconocida"),
    }))
    .sort((a, b) => String(a.hechoEn || "").localeCompare(String(b.hechoEn || "")));
}

// ---------- Las sesiones del entreno ----------
// Todas las sesiones terminadas: las de los meses leídos más las de la cola de este aparato (terminadas pero aún sin
// confirmar en la nube). Con el mismo id gana la de `actualizado` mayor y, a igualdad, la que llega después (la de
// la cola): la misma regla que `anadirSesionAMes` (logica/entreno-almacen.js), sin reordenar a cada paso. Del más
// antiguo al más reciente.
export function sesionesParaExportar(meses, cola) {
  const porId = new Map();
  const anadir = (s) => {
    if (!s || !s.id) return;
    const previa = porId.get(s.id);
    if (previa && Number(previa.actualizado || 0) > Number(s.actualizado || 0)) return;
    porId.set(s.id, s);
  };
  (meses || []).forEach((m) => ((m && m.sesiones) || []).forEach(anadir));
  (cola || []).forEach(anadir);
  return [...porId.values()].sort((a, b) => (ms(a.inicio) || 0) - (ms(b.inicio) || 0));
}

// ---------- datos.json ----------
// `f` (lo reúne ui/ajustes/exportar.js):
//   ahora (ms), zonaHoraria (texto o null), idioma,
//   cuenta: { autenticacion: { email, proveedor, emailVerificado, creada, ultimoAcceso }, ficha, buzon,
//             consentimientos: { <id del documento>: contenido } }  (lo leído de Firebase, con sus marcas de tiempo)
//   datos (data-v1; desde R4 · S5b, con las comidas de sus meses juntas en `comidasCompletadas`, donde siempre: lo hace
//   ui/ajustes/exportar.js, y aquí no cambia nada), menus: { completo: { menu, historial }, simple: { menu, historial } }, despensa,
//   entreno: { catalogo, meses (documentos de mes), cola, enCurso }, cuerpo: { diario, favoritos, periodo },
//   copiaPeriodo ({ regla, relaciones }: lo que quede en el aparato de antes de subir a la cuenta, o null),
//   cambiosSinGuardar (las entradas de `motor.sinGuardar()`)
// No modifica nada de lo que recibe. Lo que guarda la app sale sin los campos técnicos del motor (`sinCamposTecnicos`).
export function construirExportacion(f) {
  const cuenta = f.cuenta || {};
  const auth = cuenta.autenticacion || {};
  const entreno = f.entreno || {};
  const cola = entreno.cola || [];
  const menus = f.menus || {};
  const limpio = (x) => sinCamposTecnicos(x || null);
  const menu = (m) => ({ menu: limpio(m && m.menu), historial: limpio(m && m.historial) || [] });
  return {
    formato: FORMATO_EXPORTACION,
    versionFormato: VERSION_EXPORTACION,
    exportadoEn: new Date(f.ahora).toISOString(),
    zonaHorariaDelAparato: f.zonaHoraria || null,
    idioma: f.idioma || null,
    unidades: UNIDADES,
    cuenta: {
      autenticacion: {
        email: auth.email || null,
        proveedor: auth.proveedor || null,
        emailVerificado: auth.emailVerificado === true,
        creada: isoDeTexto(auth.creada),
        ultimoAcceso: isoDeTexto(auth.ultimoAcceso),
      },
      ficha: marcasATexto(cuenta.ficha || null),
      consentimientos: marcasATexto(cuenta.consentimientos || {}),
      avisosPush: marcasATexto(cuenta.buzon || null),
    },
    datos: limpio(f.datos),
    menus: { completo: menu(menus.completo), simple: menu(menus.simple) },
    despensa: limpio(f.despensa),
    entreno: {
      catalogo: limpio(entreno.catalogo),
      sesiones: limpio(sesionesParaExportar(entreno.meses, cola)),
      // Ids de las sesiones que este aparato aún no ha confirmado en la nube (van ya dentro de `sesiones`).
      pendientesDeSubir: cola.map((s) => s && s.id).filter(Boolean),
      enCurso: limpio(entreno.enCurso),
    },
    cuerpo: {
      diario: limpio(f.cuerpo && f.cuerpo.diario),
      favoritos: limpio(f.cuerpo && f.cuerpo.favoritos),
      periodo: limpio(f.cuerpo && f.cuerpo.periodo),
    },
    soloEsteAparato: { periodo: f.copiaPeriodo || null, cambiosSinGuardar: cambiosSinGuardarParaExportar(f.cambiosSinGuardar) },
  };
}

// ---------- Las tablas ----------
// Cada tabla da filas de valores «en bruto»: números como números, sí/no como 1 y 0, textos como texto y `null` para
// la casilla vacía (sin dato, nunca 0). De ahí salen los dos formatos: el CSV (`textoCSV`) y la hoja de Excel
// (logica/xlsx.js), así que los dos dicen siempre lo mismo.

// Un número, o null si no hay. Un valor que no es número (no debería haberlo) sale como texto, para no perderlo.
export function valorNumero(valor) {
  if (valor === null || valor === undefined || valor === "") return null;
  if (typeof valor === "boolean") return String(valor);
  const n = typeof valor === "number" ? valor : Number(valor);
  return Number.isFinite(n) ? n : String(valor);
}
const valorTexto = (valor) => (valor === null || valor === undefined || valor === "" ? null : String(valor));
const siNo = (v) => (v === true ? 1 : v === false ? 0 : null);

export const CABECERAS = {
  pesadas: ["fecha", "peso_kg", "atipica", "motivo", "ciclo"],
  ciclosPeso: ["inicio", "fin", "tendencia_pct_semana", "nivel", "ajuste_kcal_aplicado", "peso_actualizado"],
  comidasHechas: [
    "fecha", "comida", "hecha", "kcal", "prot_g", "grasa_g", "carb_g", "con_cambios", "id_menu",
    "respuesta", "semana_menu", "dia_menu", "kcal_prevista", "prot_prevista_g", "grasa_prevista_g", "carb_prevista_g",
    "extras",
  ],
  entrenos: [
    "sesion_id", "inicio_local", "fin_local", "inicio_utc", "fin_utc", "duracion_seg", "nombre", "rutina_id", "esfuerzo",
    "gimnasio", "origen", "lote", "nota", "zona", "con_plan", "esfuerzo_sobre_10",
  ],
  series: [
    "sesion_id", "inicio_local", "orden_ejercicio", "ejercicio_id", "ejercicio", "tipo_ejercicio", "pareja", "serie",
    "tipo_serie", "kg", "reps", "reps_izq", "reps_der", "segundos", "km", "rir", "sustituye_a", "superserie",
    "nota_ejercicio", "prevista",
  ],
  seriesPrevistas: [
    "sesion_id", "inicio_local", "rutina", "orden_ejercicio", "ejercicio_id", "ejercicio", "tipo_ejercicio", "superserie", "descanso_seg",
    "nota_rutina", "serie", "tipo_serie", "kg", "reps", "segundos", "km",
    "precargado", "kg_escrito", "reps_escrito", "reps_izq_escrito", "reps_der_escrito", "segundos_escrito", "km_escrito",
    "hecha", "unida_por", "ejercicio_id_hecho", "orden_ejercicio_hecho", "serie_hecha", "tipo_serie_hecha",
    "kg_hecho", "reps_hecho", "segundos_hecho", "km_hecho",
  ],
  suenoPasos: ["fecha", "sueno_horas", "sueno_calidad", "pasos", "sueno_posible_recorte"],
  periodo: ["fecha", "dato"],
  decisiones: ["dato", "desde", "valor"],
  alimentos: [
    "id", "nombre", "categoria", "kcal_100g", "prot_100g", "grasa_100g", "carb_100g", "grasa_saturada_100g",
    "azucares_100g", "fibra_100g", "sal_100g", "fuente",
  ],
};

// Pesadas: las de los ciclos cerrados (`historial`) y las del ciclo en curso (`entradas`), por fecha.
export function filasPesadas(exp) {
  const pt = (exp.datos && exp.datos.pesoTracking) || {};
  const filas = [
    ...(pt.historial || []).map((e) => ({ e, ciclo: "cerrado" })),
    ...(pt.entradas || []).map((e) => ({ e, ciclo: "en_curso" })),
  ].filter((x) => x.e && x.e.fecha);
  filas.sort((a, b) => (a.e.fecha < b.e.fecha ? -1 : a.e.fecha > b.e.fecha ? 1 : 0));
  return filas.map(({ e, ciclo }) => [String(e.fecha), valorNumero(e.peso), siNo(!!e.atipico), valorTexto(e.motivo), ciclo]);
}

// Ciclos de peso cerrados (los 12 últimos que guarda la app), del más antiguo al más reciente.
export function filasCiclosPeso(exp) {
  const ciclos = ((exp.datos && exp.datos.pesoTracking && exp.datos.pesoTracking.historialCiclos) || []).filter(Boolean);
  const orden = [...ciclos].sort((a, b) => String(a.inicio || "").localeCompare(String(b.inicio || "")));
  return orden.map((c) => [
    valorTexto(c.inicio), valorTexto(c.fin), valorNumero(c.pctSemana), valorTexto(c.nivel), valorNumero(c.ajusteKcalAplicado),
    siNo(c.pesoActualizado),
  ]);
}

const posicionComida = (tipo) => {
  const i = ORDEN_COMIDAS.indexOf(tipo);
  return i === -1 ? ORDEN_COMIDAS.length : i;
};

// Comidas hechas: una fila por comida marcada. Un registro antiguo (`true` o `{ hecha: true }` sin más) sale como
// hecho, con las macros y «con cambios» vacías: no se sabe, y no se inventa. Las de «No la hice» salen con `hecha` 0 y su
// `respuesta`: «no_comi» (macros a 0, que sí se saben) u «otra_cosa» (macros vacías). `con_cambios` es solo de las hechas,
// y también es 1 si solo se comió algo de más. `extras`: eso de más, en una casilla, «Plátano 120 g + Pan 30 g» (del alimento que ya no
// está en el catálogo, su id: el nombre no se sabe). Sus kcal ya están en las de la comida: no hay que sumarlas otra vez. Las
// columnas nuevas van al final, para no mover las de antes a quien ya las lea por su posición.
export function filasComidasHechas(exp) {
  const nombres = new Map(((exp.datos && exp.datos.foods) || []).map((f) => [f.id, f.name]));
  const deMas = (r) => (Array.isArray(r.extras) ? r.extras : []).filter(Boolean).map((e) => `${nombres.get(e.foodId) || e.foodId} ${e.gramos} g`).join(" + ");
  const cc = (exp.datos && exp.datos.comidasCompletadas) || {};
  const filas = [];
  Object.keys(cc).sort().forEach((fecha) => {
    const delDia = cc[fecha];
    if (!delDia || typeof delDia !== "object") return;
    Object.keys(delDia)
      .sort((a, b) => posicionComida(a) - posicionComida(b) || a.localeCompare(b))
      .forEach((tipo) => {
        const r = delDia[tipo];
        if (!r) return;
        const registro = r === true ? { hecha: true } : r;
        const m = registro.macros || null;
        const p = registro.planificado || null;
        const conCambios = m && estaHecha(registro) ? tieneCambios(registro) : undefined;
        filas.push([
          fecha, tipo, siNo(estaHecha(registro)),
          valorNumero(m && m.kcal), valorNumero(m && m.prot), valorNumero(m && m.fat), valorNumero(m && m.carb),
          siNo(conCambios), valorTexto(registro.slotId),
          respuestaDe(registro), valorNumero(registro.semana), valorTexto(registro.dia),
          valorNumero(p && p.kcal), valorNumero(p && p.prot), valorNumero(p && p.fat), valorNumero(p && p.carb),
          valorTexto(deMas(registro)),
        ]);
      });
  });
  return filas;
}

// `zona` vacía: no se sabe, y las horas locales son las de este aparato. `con_plan`: 1 si salió de una rutina (lo que tocaba está en
// `series-previstas`), 0 si fue libre y vacío si no se sabe. `esfuerzo` es lo contestado del 1 al 5, solo en los entrenos de antes;
// `esfuerzo_sobre_10`, el de todos en una sola escala (los de antes, al doble). Las columnas nuevas, al final, como en `comidas-hechas`.
export function filasEntrenos(exp) {
  return ((exp.entreno && exp.entreno.sesiones) || []).map((s) => [
    valorTexto(s.id), horaLocal(s.inicio, s.zona) || null, horaLocal(s.fin, s.zona) || null, valorTexto(s.inicio), valorTexto(s.fin),
    s.inicio && s.fin ? duracionEfectiva(s) : null,
    valorTexto(s.nombre), valorTexto(s.rutinaId), valorNumero(s.esfuerzo), valorTexto(s.gimnasio), valorTexto(s.origen),
    valorTexto(s.lote), valorTexto(s.nota), valorTexto(s.zona), siNo(tienePlan(s)), valorNumero(esfuerzoDe(s)),
  ]);
}

// Series: una fila por serie hecha. `ejercicio` es el nombre en el idioma de la app (los propios, tal cual los
// escribió la persona); `tipo_ejercicio` y `pareja` dicen cómo leer `kg` (de una mancuerna con pareja = 1; la ayuda
// en `asistido_reps`; el lastre en `lastre_reps`). `prevista`: 1 si estaba en el plan, 0 si se añadió en marcha (o el entreno era libre)
// y vacío si no se sabe.
const seriesHechas = (ej) => (ej.series || []).filter((sr) => sr && sr.hecha !== false);
export function filasSeries(exp, idioma) {
  const catalogo = (exp.entreno && exp.entreno.catalogo) || null;
  const filas = [];
  ((exp.entreno && exp.entreno.sesiones) || []).forEach((s) => {
    const conPlan = tienePlan(s);
    const delPlan = seriesDelPlan(s);
    (s.ejercicios || []).forEach((ej, i) => {
      const e = ejercicioPorId(catalogo, ej.ejercicioId);
      const nombre = nombreEjercicio(e || ej.ejercicioId, idioma);
      let n = 0;
      seriesHechas(ej).forEach((sr) => {
        n += 1;
        const lados = sr.lados === true;
        filas.push([
          valorTexto(s.id), horaLocal(s.inicio, s.zona) || null, i + 1, valorTexto(ej.ejercicioId), valorTexto(nombre),
          e ? valorTexto(e.tipo) : null, siNo(e ? !!e.pareja : undefined), n, valorTexto(sr.tipo),
          valorNumero(sr.kg), valorNumero(sr.reps),
          valorNumero(lados ? sr.repsIzq : null), valorNumero(lados ? sr.repsDer : null),
          valorNumero(sr.seg), valorNumero(sr.km), valorNumero(sr.rir),
          valorTexto(sustituidoPor(ej)), valorTexto(ej.superserie), valorTexto(ej.nota),
          siNo(conPlan ? delPlan.has(sr.id) : conPlan),
        ]);
      });
    });
  });
  return filas;
}

// Lo previsto: una fila por serie del plan de cada entreno que lo tiene (logica/entreno-plan.js), con lo que se hizo de ella.
// - `rutina` y `nota_rutina`: su nombre y la nota de ese ejercicio, como eran ese día.
// - `kg`, `reps`, `segundos` y `km`: lo que decía la rutina.
// - `…_escrito`: lo que la app dejó puesto en la casilla al empezar. `precargado` 0, o las casillas vacías: nada.
// - `hecha`: 1 o 0. Las que se hicieron llevan `ejercicio_id_hecho` (otro, si se sustituyó), `orden_ejercicio_hecho` y `serie_hecha`,
//   que son su fila en `series`, y sus números para no tener que cruzarlas.
// - `unida_por`: «id» si consta que es esa serie; «orden» si el ejercicio se quitó y se volvió a añadir, y se han unido por su sitio.
const numerosDe = (sr) => ["kg", "reps", "seg", "km"].map((c) => valorNumero(sr && sr[c]));
function escritoEn(plan, prevista) {
  const escrito = plan.precargado ? prevista.propuesto || prevista : {};
  const [kg, reps, seg, km] = numerosDe(escrito);
  return [siNo(!!plan.precargado), kg, reps, valorNumero(escrito.repsIzq), valorNumero(escrito.repsDer), seg, km];
}
function hechoDe(sesion, par, hecha) {
  if (!hecha) return [0, null, null, null, null, null, ...numerosDe(null)];
  return [
    1, par.por, valorTexto(par.hecho.ejercicioId), sesion.ejercicios.indexOf(par.hecho) + 1, seriesHechas(par.hecho).indexOf(hecha) + 1,
    valorTexto(hecha.tipo), ...numerosDe(hecha),
  ];
}
export function filasSeriesPrevistas(exp, idioma) {
  const catalogo = (exp.entreno && exp.entreno.catalogo) || null;
  return ((exp.entreno && exp.entreno.sesiones) || []).flatMap((s) => (emparejarPlan(s) || []).flatMap((par, i) => {
    const { previsto } = par;
    const e = ejercicioPorId(catalogo, previsto.ejercicioId);
    return par.series.map(({ prevista, hecha }, k) => [
      valorTexto(s.id), horaLocal(s.inicio, s.zona) || null, valorTexto(s.plan.nombre), i + 1, valorTexto(previsto.ejercicioId),
      valorTexto(nombreEjercicio(e || previsto.ejercicioId, idioma)), e ? valorTexto(e.tipo) : null,
      valorTexto(previsto.superserie), valorNumero(previsto.descansoSeg), valorTexto(previsto.nota), k + 1, valorTexto(prevista.tipo), ...numerosDe(prevista),
      ...escritoEn(s.plan, prevista), ...hechoDe(s, par, hecha),
    ]);
  }));
}

// `sueno_posible_recorte`: 1 en una noche de 3 u 11 h de cuando la app no dejaba apuntar menos ni más (pudieron ser 2 o 13);
// 0 si las horas son las de verdad; vacío sin noche.
export function filasSuenoPasos(exp) {
  const dias = (exp.cuerpo && exp.cuerpo.diario && exp.cuerpo.diario.dias) || {};
  return Object.keys(dias).sort().map((fecha) => {
    const d = dias[fecha] || {};
    const s = d.sueno || null;
    return [fecha, valorNumero(s && s.horas), valorNumero(s && s.calidad), valorNumero(d.pasos), s ? siNo(puedeSerRecorte(s)) : null];
  });
}

// Lo de la cuenta y lo que quede solo en el aparato, juntos: un día que esté en los dos sale una vez.
export function filasPeriodo(exp) {
  const cuenta = listasDelPeriodo(exp.cuerpo && exp.cuerpo.periodo);
  const copia = (exp.soloEsteAparato && exp.soloEsteAparato.periodo) || {};
  const filas = ["regla", "relaciones"].flatMap((dato) => (
    [...new Set([...cuenta[dato], ...(copia[dato] || [])])].map((fecha) => [String(fecha), dato])
  ));
  return filas.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
}

// Las decisiones: una fila por dato y día en que cambió. `desde` vacío quiere decir «no se sabe desde cuándo», y `valor` vacío,
// que no tenía ninguno. Los objetivos salen en cuatro filas (`objetivos_kcal`...), para poder leerlos como números; lo demás que
// no es un valor suelto (el reparto, los entrenamientos), como JSON, que cualquier programa lee.
const valorSuelto = (v) => {
  if (v === null || v === undefined) return null;
  return typeof v === "object" ? JSON.stringify(v) : v;
};
export function filasDecisiones(exp) {
  return entradasDecisiones(exp.datos && exp.datos.decisiones).flatMap(({ dato, desde, valor }) => (
    dato === "objetivos" && valor
      ? [["kcal", "kcal"], ["prot_g", "prot"], ["grasa_g", "fat"], ["carb_g", "carb"]].map(([nombre, k]) => [`objetivos_${nombre}`, desde, valorNumero(valor[k])])
      : [[dato, desde, valorSuelto(valor)]]
  ));
}

export function filasAlimentos(exp) {
  return ((exp.datos && exp.datos.foods) || []).filter(Boolean).map((f) => [
    valorTexto(f.id), valorTexto(f.name), valorTexto(f.categoria),
    valorNumero(f.kcal), valorNumero(f.prot), valorNumero(f.fat), valorNumero(f.carb),
    valorNumero(f.grasaSaturada), valorNumero(f.azucares), valorNumero(f.fibra), valorNumero(f.sal),
    valorTexto(f.fuente),
  ]);
}

// Las tablas, en el orden en que van en el ZIP y en las hojas del Excel. `clave` es a la vez el nombre del CSV (sin
// «.csv») y el de la hoja.
export const TABLAS = [
  { clave: "pesadas", cabecera: CABECERAS.pesadas, filas: filasPesadas },
  { clave: "ciclos-peso", cabecera: CABECERAS.ciclosPeso, filas: filasCiclosPeso },
  { clave: "comidas-hechas", cabecera: CABECERAS.comidasHechas, filas: filasComidasHechas },
  { clave: "entrenos", cabecera: CABECERAS.entrenos, filas: filasEntrenos },
  { clave: "series", cabecera: CABECERAS.series, filas: filasSeries },
  { clave: "series-previstas", cabecera: CABECERAS.seriesPrevistas, filas: filasSeriesPrevistas },
  { clave: "sueno-pasos", cabecera: CABECERAS.suenoPasos, filas: filasSuenoPasos },
  { clave: "periodo", cabecera: CABECERAS.periodo, filas: filasPeriodo },
  { clave: "decisiones", cabecera: CABECERAS.decisiones, filas: filasDecisiones },
  { clave: "alimentos", cabecera: CABECERAS.alimentos, filas: filasAlimentos },
];

// ---------- CSV ----------
// El formato internacional (RFC 4180), igual en todos los idiomas de la app: separador «,», punto decimal, comillas
// solo cuando el texto lleva comas, comillas o saltos de línea (las comillas, dobladas), fin de línea CRLF y BOM al
// principio (UTF-8: sin él, Excel lee mal las tildes). Así lo lee bien cualquier programa, y las exportaciones de
// personas con la app en idiomas distintos se pueden juntar. Antes (primera versión) iban «a la española» (punto y
// coma y coma decimal, salvo en inglés): con Windows en inglés, Excel las partía por las comas. Para abrir las tablas
// en Excel con doble clic está `datos.xlsx`, que no depende del idioma del ordenador.
const SEP = ",";
const BOM = "﻿";
const FIN = "\r\n";

export function campoCSV(valor) {
  if (valor === null || valor === undefined) return "";
  const s = String(valor);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function textoCSV(cabecera, filas) {
  return BOM + [cabecera, ...filas].map((f) => f.map(campoCSV).join(SEP)).join(FIN) + FIN;
}

// ---------- LEEME.txt ----------
export function textoLeeme(exp, idioma) {
  const claves = ["json", "excel", "csv", "unidades", "fechas", "mancuernas", "salud", "periodo", "sinGuardar"];
  const partes = [
    t(idioma, "exportacion.leeme.titulo", { fecha: horaLocal(exp.exportadoEn) }),
    ...claves.map((k) => t(idioma, "exportacion.leeme." + k)),
    t(idioma, "exportacion.leeme.pagos", { donde: t(idioma, "premiumView.gestionarSuscripcion") }),
  ];
  return BOM + partes.join(FIN + FIN) + FIN;
}

// ---------- Todos los archivos ----------
// En este orden van dentro del ZIP. Los nombres no llevan tildes ni espacios. El Excel lleva una hoja por tabla, con
// los mismos datos que los CSV.
export function archivosExportacion(exp, idioma) {
  const tablas = TABLAS.map((tb) => ({ ...tb, datos: tb.filas(exp, idioma) }));
  return [
    { nombre: "LEEME.txt", contenido: textoLeeme(exp, idioma) },
    { nombre: "datos.json", contenido: JSON.stringify(exp, null, 2) },
    { nombre: "datos.xlsx", contenido: crearXlsx(tablas.map((tb) => ({ nombre: tb.clave, filas: [tb.cabecera, ...tb.datos] })), new Date(exp.exportadoEn)) },
    ...tablas.map((tb) => ({ nombre: `${tb.clave}.csv`, contenido: textoCSV(tb.cabecera, tb.datos) })),
  ];
}

// «fooddraft-datos-AAAA-MM-DD.zip», con el día local de la descarga.
export function nombreArchivoExportacion(ahora) {
  return `fooddraft-datos-${fechaLocal(ahora)}.zip`;
}
