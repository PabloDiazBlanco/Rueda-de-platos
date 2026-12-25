// Las propiedades de las migraciones (diseño de los cambios de forma, local/auditoria-2026-11/19-cambios-de-forma.md, §5.3). Los
// importa validacion/tests.js. No forma parte de la app.
//
// Los demás casos de validacion/ dan un documento escrito a mano y dicen qué tiene que salir. Protegen de lo que se nos ha
// ocurrido; estos, de lo que no. Un generador inventa cientos de documentos viejos y raros de cada clave (sin campos, con
// campos que nadie conoce, con trozos dañados) y se comprueba lo que CLAUDE.md promete de **cualquier** migración:
//
// 1. migrar dos veces da lo mismo que una, y lo mismo da siempre lo mismo (el motor migra cada foto y cada transacción);
// 2. lo que no se conoce se conserva (lo ha puesto una versión más nueva de la app);
// 3. lo que ya tenía un valor válido no se pisa (la `version` sí puede subir, y solo a la que conoce esta copia);
// 4. una versión mayor no se toca: se lanza el error de logica/versiones.js;
// 5. la migración no cambia lo que recibe (lo comparten la pantalla y las transacciones).
//
// No sustituyen a los casos calculados a mano: una propiedad no sabe cuál es el número correcto, solo que se cumple una regla.
//
// **Con semilla fija**, sin azar de verdad: los documentos son siempre los mismos, así que un fallo se repite. El mensaje dice
// la clave y la semilla; para ver ese documento, desde la consola de validacion/index.html:
//   (await import("./migraciones-propiedades-pruebas.js")).documentoDeSemilla("rueda-de-platos:data-v1", 17)
//
// Cómo se hace cada documento, en dos capas:
// - `limpio`: lo que la migración tiene que respetar. Un trozo al azar de los campos de la clave, todos con valores válidos, más
//   campos inventados (`nuevo_N`) a cualquier altura. Los campos que faltan son los «datos viejos»;
// - `doc`: el limpio y, encima, trozos dañados donde el limpio no tiene nada (una lista que no es lista, una pesada a null).
// Después de migrar `doc`, todo lo de `limpio` tiene que seguir en su sitio, con su valor.
import { congelar } from "sincro-sellos";
import { registroDeLaApp } from "sincro-registro";
import { migrarPeriodo } from "periodo";
import { VERSIONES, versionConocida } from "versiones";
import { comparar } from "./sincro-pruebas.js";

const SEMILLAS_POR_CLAVE = 150;
const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const copia = (x) => JSON.parse(JSON.stringify(x));

// ---------- El azar con semilla ----------
// mulberry32: un generador de una línea, de sobra para repartir casos. `rnd()` da un número de [0, 1).
function crearAzar(semilla) {
  let a = semilla >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  let marcas = 0;
  const entero = (min, max) => min + Math.floor(rnd() * (max - min + 1));
  const uno = (opciones) => opciones[entero(0, opciones.length - 1)];
  const z = {
    si: (p = 0.5) => rnd() < p,
    entero,
    uno,
    // Un trozo al azar de unos campos: `{ campo: () => valor }`. Cada uno sale con probabilidad `p`.
    trozo(campos, p = 0.7) {
      const o = {};
      for (const [c, hacer] of Object.entries(campos)) if (rnd() < p) o[c] = hacer();
      return o;
    },
    lista: (min, max, hacer) => Array.from({ length: entero(min, max) }, (_, i) => hacer(i)),
    // Campos que esta versión de la app no conoce, con valores de cualquier forma. El nombre es único en el documento.
    conNuevos(o) {
      if (rnd() < 0.4) o[`nuevo_${marcas++}`] = uno([true, 0, "x", null, [1, { a: 2 }], { b: { c: "é" } }]);
      return o;
    },
    fecha: () => `202${entero(4, 6)}-${String(entero(1, 12)).padStart(2, "0")}-${String(entero(1, 28)).padStart(2, "0")}`,
    // Algo que no pega en ningún sitio, para los trozos dañados.
    roto: () => uno([null, 7, "roto", false]),
  };
  return z;
}

// ---------- Un generador por clave ----------
// Cada uno devuelve el documento `limpio` y `danos`: `[ruta, valor]` que se ponen encima, solo donde el limpio no tiene nada (o,
// si la ruta acaba en «+», al final de esa lista).
const versionAlAzar = (z, conocida) => (z.si(0.8) ? { version: z.entero(1, conocida) } : {});

const pesada = (z, id) => z.conNuevos({ id, fecha: z.fecha(), ...z.trozo({ peso: () => 60 + z.entero(0, 60) / 2, atipico: () => z.si(), motivo: () => "viaje" }) });

function perfilAlAzar(z) {
  // El reparto y su plantilla van siempre juntos: la app los guarda a la vez (asistente-perfil.jsx y reparto-comidas.jsx), y la
  // plantilla es solo el nombre del reparto. Con una plantilla suelta, que la migración ponga las dos es lo correcto: dejar
  // «dos comidas» sobre el reparto de cuatro sería peor que pisarla.
  const reparto = z.si(0.7) ? { repartoComidas: { Comida: 0.5, Cena: 0.5 }, presetComidas: "dos" } : {};
  return z.conNuevos({ ...reparto, ...z.trozo({
    nombre: () => "Ana", sexo: () => z.uno(["mujer", "hombre"]), anioNacimiento: () => z.entero(1950, 2004), altura: () => z.entero(150, 200),
    peso: () => z.entero(50, 110), palBase: () => "escritorio", objetivo: () => z.uno(["volumen", "definicion", "mantenimiento"]),
    calibracionKcal: () => 100 * z.entero(-3, 3), entrenamientos: () => [{ tipo: "pesas", horas: 1, frecuenciaSemanal: z.entero(1, 6) }],
    idioma: () => z.uno(["es", "en", "ca", "gl", "eu"]),
    notificacionesPush: () => z.si(), avisoDescongelar: () => z.si(), horaEntreno: () => z.uno([null, "tarde"]), entrenoComida: () => z.uno([null, "Comida"]),
    diasEntreno: () => z.uno([[], [0, 2, 4]]), avatar: () => z.uno(["mujer", "hombre"]),
  }) });
}

// Un día con una comida hecha y otra que no se hizo («No la hice»): las dos marcas conviven, y ninguna migración puede tomar una
// `hecha: false` por una comida sin marcar ni completarle lo que no se sabe.
const diaDeComidas = (z) => ({
  Comida: z.conNuevos({ hecha: true, slotId: "s1", ...z.trozo({ semana: () => 1, dia: () => "Lunes", macros: () => ({ kcal: 600 }), planificado: () => z.uno([null, { kcal: 700 }]), raciones: () => z.uno([null, { carbo: { antes: 1.4, ahora: 0 } }]), cambios: () => ({ carbo: { omitido: true, antes: z.uno([null, { foodId: "f_pasta", gramos: 80 }]) } }) }) }),
  Cena: z.conNuevos({ hecha: false, slotId: z.uno([null, "s2"]), planificado: null, ...(z.si() ? { otra: true } : { macros: { kcal: 0, prot: 0, fat: 0, carb: 0 } }) }),
});

function datosAlAzar(z) {
  // Un grupo «Distinto cada semana» con sus dos platos y los números al día (si no cuadraran, rehacer el patrón es justo lo
  // que tiene que hacer la migración, y no sería pisar nada).
  const conPatron = z.si(0.3);
  const [a, b] = [z.entero(0, 2), z.entero(0, 2)];
  const platos = conPatron
    ? [0, 1].map((i) => z.conNuevos({ id: `gp${i}`, name: `Plato ${i}`, category: "proteina", blockId: "grupo1", active: true, vecesSemanas: i ? [b, a] : [a, b] }))
    : [];
  const limpio = {
    ...versionAlAzar(z, VERSIONES.datos),
    ...z.trozo({
      foods: () => z.lista(0, 4, (i) => z.conNuevos({ id: z.si() ? `f_propio${i}` : `f_otro${i}`, name: `Alimento ${i}`, kcal: z.entero(0, 900), ...z.trozo({ sal: () => 0, emoji: () => "", categoria: () => "otros" }) })),
      rules: () => z.lista(0, 3, (i) => z.conNuevos({ id: `r${i}`, tipo: "combo", a: "Arroz", b: "Merluza" })),
      pesoTracking: () => z.conNuevos({
        vecesSemana: 3, duracionSemanas: 3, cicloInicio: z.uno([null, "2026-11-02"]), entradas: z.lista(0, 4, (i) => pesada(z, `p${i}`)),
        ...z.trozo({ historial: () => z.lista(0, 3, (i) => pesada(z, `h${i}`)), pausas: () => [z.conNuevos({ inicio: "2026-11-03", fin: null, motivo: "" })], historialCiclos: () => [z.conNuevos({ inicio: "2026-10-01", fin: "2026-10-22" })] }),
      }),
      listaCompra: () => z.conNuevos({ marcados: { arroz: true }, generadoEn: "2026-11-01T10:00:00.000Z" }),
      listaCompraSimple: () => ({ marcados: {}, generadoEn: null }),
      comidasCompletadas: () => ({ "2026-11-05": diaDeComidas(z) }),
      perfil: () => perfilAlAzar(z),
      objetivos: () => z.conNuevos({ kcal: 2000, prot: 120 }),
      perfilOnboardingDone: () => z.si(),
      decisiones: () => z.conNuevos({ objetivo: { inicio: "volumen", "2026-12-01": "definicion" } }),
      _sellos: () => ({ "perfil.peso": [1000, "x"], "foods.f_arroz_basmati": [1000, "y"] }),
    }, 0.6),
    blocks: conPatron
      ? [z.conNuevos({ id: "grupo1", name: "Grupo", category: "proteina", active: true, weeklyPattern: [{ counts: [a, b] }, { counts: [b, a] }] })]
      : [],
    ingredients: [...platos, ...z.lista(0, 3, (i) => z.conNuevos({ id: `i${i}`, name: `Ingrediente ${i}`, category: "carbo", ...z.trozo({ foodId: () => "f_pasta", gramos: () => z.entero(10, 200) }) }))],
  };
  const danos = [
    ["foods", z.roto()], ["rules", z.roto()], ["pesoTracking.historial", z.roto()], ["pesoTracking.pausas", z.roto()],
    ["perfil.diasEntreno", z.roto()], ["perfil.avatar", z.roto()], ["pesoTracking.entradas+", { fecha: "2026-11-09", peso: 70 }], ["ingredients+", { name: "Pasta", category: "carbo" }],
    ["rules+", { tipo: "combo" }], ["comidasCompletadas.2026-11-06", { Comida: true }], ["version", z.uno([null, "2", {}])],
  ];
  return { limpio, danos };
}

const hueco = (z, id) => z.conNuevos({ id, week: z.entero(1, 2), day: "Lunes", mealType: "Cena", ...z.trozo({ protein: () => "Pollo", raciones: () => ({ carbo: 0.8 }), _t: () => ({ carbo: [5, "a"] }) }) });
const sesion = (z, i) => z.conNuevos({
  id: `ses_${i}`, inicio: `2026-11-0${i + 1}T10:00:00.000Z`,
  ...z.trozo({ fin: () => "2026-11-09T11:00:00.000Z", nombre: () => "Pierna", ejercicios: () => [z.conNuevos({ inst: `ei_${i}`, ejercicioId: "ex_sentadilla", series: [z.conNuevos({ id: `s${i}`, tipo: "normal", kg: 80, reps: 8, hecha: true })] })] }),
  ...z.trozo({
    zona: () => "America/Bogota",
    plan: () => (z.si() ? null : z.conNuevos({ nombre: "Pierna", precargado: z.si(), ejercicios: [z.conNuevos({ inst: `ei_${i}`, ejercicioId: "ex_sentadilla", nota: "bajar más", series: [z.conNuevos({ id: `s${i}`, tipo: "normal", kg: 80, propuesto: z.conNuevos({ kg: 85 }) })] })] })),
  }),
});

const GENERADORES = {
  "rueda-de-platos:data-v1": datosAlAzar,
  // Los menús son listas sueltas (el sobre con versión no lo escribe nadie todavía): lo desconocido va en cada hueco.
  "rueda-de-platos:menu-v1": (z) => ({ limpio: z.lista(0, 6, (i) => hueco(z, `h${i}`)), danos: [["+", z.roto()], ["+", { week: 1, day: "Martes", mealType: "Comida" }]] }),
  "rueda-de-platos:history-v1": (z) => ({
    limpio: z.lista(0, 4, (i) => z.conNuevos({ id: `m${i}`, generatedAt: "2026-11-01T10:00:00.000Z", ...z.trozo({ inicio: () => "2026-11-02", _i: () => [5, "a"] }), slots: z.lista(1, 3, (j) => hueco(z, `h${i}_${j}`)) })),
    danos: [["+", z.roto()], ["+", { id: "sinHuecos" }], ["+", { id: "vacia", slots: [] }]],
  }),
  "rueda-de-platos:despensa-v1": (z) => ({
    limpio: z.conNuevos({
      ...versionAlAzar(z, VERSIONES.despensa),
      ...z.trozo({
        items: () => z.lista(0, 5, (i) => z.conNuevos({ id: `i${i}`, foodId: `f_${i}`, zona: z.uno(["nevera", "congelador", "despensa"]), ...(z.si() ? { gramos: z.entero(0, 900) } : { tengo: z.si() }), ...z.trozo({ actualizado: () => "2026-11-01" }) })),
        limpieza: () => z.lista(0, 3, (i) => z.conNuevos({ id: `l${i}`, nombre: "Lejía", comprado: z.si() })),
        menuConfirmadoId: () => "h0", consumos: () => ({ "2026-11-05": { Cena: z.conNuevos({ slotId: "s1", items: [] }) } }), compras: () => ({ f_1: { gramos: 100 } }), _sellos: () => ({ "items.i0": [5, "a"] }),
      }),
    }),
    danos: [["items", z.roto()], ["limpieza", z.roto()], ["consumos", z.roto()], ["compras", z.roto()], ["items+", { foodId: "f_x" }], ["items+", null], ["limpieza+", { nombre: " " }], ["version", null]],
  }),
  "rueda-de-platos:entreno-catalogo-v1": (z) => ({
    limpio: z.conNuevos({
      ...versionAlAzar(z, VERSIONES.entrenoCatalogo),
      ...z.trozo({
        propios: () => z.lista(0, 2, (i) => z.conNuevos({ id: `ej_${i}`, nombre: "Mío", tipo: "peso_reps", ...z.trozo({ descansoSeg: () => 75 }) })),
        personalizados: () => ({ ex_sentadilla: z.conNuevos({ descansoSeg: 150 }) }),
        rutinas: () => z.lista(0, 2, (i) => z.conNuevos({ id: `rut_${i}`, nombre: "A", ejercicios: [z.conNuevos({ ejercicioId: "ex_sentadilla", ...z.trozo({ descansoSeg: () => z.uno([0, 60, 180]) }) })] })),
        ajustes: () => z.conNuevos(z.trozo({ precargar: () => z.si(), descansoSeg: () => 90 })), aviso: () => z.conNuevos(z.trozo({ pausa: () => null, grupos: () => ({ pecho: "2026-11-01" }) })),
        importaciones: () => [z.conNuevos({ lote: "imp1", app: "hevy" })],
      }),
    }),
    danos: [["propios", z.roto()], ["rutinas", z.roto()], ["importaciones", z.roto()], ["personalizados", z.roto()], ["rutinas+", null], ["version", null]],
  }),
  "rueda-de-platos:entreno-indice-v1": (z) => ({
    limpio: z.conNuevos({
      ...versionAlAzar(z, VERSIONES.entrenoIndice),
      ...z.trozo({ calculo: () => z.entero(1, 3), meses: () => ({ "2026-11": 4 }), ejercicios: () => ({ ex_sentadilla: z.conNuevos({ sesiones: 3 }) }), rutinas: () => ({ rut_1: z.conNuevos({ ejercicios: [] }) }) }),
    }),
    danos: [["meses", z.roto()], ["ejercicios", z.roto()], ["version", null]],
  }),
  "rueda-de-platos:entreno-borrador-v1": (z) => ({
    limpio: z.conNuevos({ ...versionAlAzar(z, VERSIONES.entrenoBorrador), ...z.trozo({ sesion: () => z.uno([null, sesion(z, 1)]), actualizado: () => 5, cerradas: () => [z.conNuevos({ id: "ses_0", ms: 3 })] }) }),
    danos: [["version", null]],
  }),
  "rueda-de-platos:entreno-2026-11-v1": (z) => ({
    limpio: z.conNuevos({ ...versionAlAzar(z, VERSIONES.entrenoMes), ...z.trozo({ mes: () => "2026-11", sesiones: () => z.lista(0, 4, (i) => sesion(z, i)) }) }),
    danos: [["sesiones", z.roto()], ["mes", z.roto()], ["version", null]],
  }),
  "rueda-de-platos:comidas-2026-11-v1": (z) => ({
    limpio: z.conNuevos({
      ...versionAlAzar(z, VERSIONES.comidasMes),
      ...z.trozo({
        mes: () => "2026-11", _sellos: () => ({ "comidas.2026-11-05.Cena": [5, "a"] }),
        comidasCompletadas: () => ({ "2026-11-05": diaDeComidas(z) }),
      }),
    }),
    danos: [["comidasCompletadas", z.roto()], ["comidasCompletadas.2026-11-06", { Comida: true, Cena: { hecha: false } }], ["mes", null], ["version", null]],
  }),
  // Las horas, de 0 a 24 en cuartos; un 3 o un 11, con su marca o sin ella (los de la versión 1): la migración no la pone nunca.
  "rueda-de-platos:cuerpo-diario-v1": (z) => ({
    limpio: z.conNuevos({
      ...versionAlAzar(z, VERSIONES.cuerpoDiario),
      ...z.trozo({
        dias: () => Object.fromEntries(z.lista(0, 5, (i) => [`2026-11-0${i + 1}`, z.conNuevos({ pasos: z.entero(0, 100000), ...z.trozo({ sueno: () => z.conNuevos({ ...z.uno([{ horas: z.entero(0, 96) / 4 }, { horas: z.uno([3, 11]) }, { horas: z.uno([3, 11]), sinRecorte: true }]), calidad: z.uno([null, 2, 4, 6, 8, 10]) }) }) })])),
      }),
    }),
    danos: [["dias", z.roto()], ["dias.2026-11-20", z.roto()], ["dias.mal-escrita", { pasos: 5 }], ["dias.2026-11-21", { pasos: -3, sueno: { horas: "ocho" } }], ["dias.2026-11-22", { sueno: { horas: 7.13, calidad: 40 } }], ["dias.2026-11-23", { pasos: 4000, sueno: { horas: z.uno([-2, 30]) } }], ["version", null]],
  }),
  "rueda-de-platos:informes-favoritos-v1": (z) => ({
    limpio: z.conNuevos({
      ...versionAlAzar(z, VERSIONES.informesFavoritos),
      ...z.trozo({ lista: () => z.lista(0, 4, (i) => z.conNuevos(z.si() ? { id: `f${i}`, tipo: "pre" } : { id: `f${i}`, tipo: "cons", spec: z.conNuevos({ pregunta: "evolucion" }) })) }),
    }),
    danos: [["lista", z.roto()], ["lista+", null], ["lista+", { id: "x", tipo: "raro" }], ["lista+", { id: "y", tipo: "cons" }], ["version", null]],
  }),
  "rueda-de-platos:periodo-v1": (z) => ({
    limpio: z.conNuevos({
      ...versionAlAzar(z, VERSIONES.periodoCuenta),
      ...z.trozo({
        permiso: () => z.conNuevos(z.trozo({ activo: () => z.si(), version: () => "2027-01-05", firma: () => z.entero(0, 9), desde: () => z.entero(0, 9) })),
        dias: () => Object.fromEntries(z.lista(0, 5, (i) => [`2026-11-0${i + 1}`, z.conNuevos({ regla: z.conNuevos({}), ...z.trozo({ relaciones: () => z.conNuevos({}) }) })])),
        _sellos: () => ({ "dias.2026-11-01.regla": [5, "a"] }),
      }),
    }),
    danos: [["dias", z.roto()], ["dias.2026-11-20", z.roto()], ["dias.mal-escrita", { regla: {} }], ["dias.2026-11-21", { regla: true, relaciones: null }], ["dias.2026-11-22", {}], ["permiso", z.roto()], ["permiso.activo", "sí"], ["permiso.firma", -2], ["permiso.desde", "1"], ["permiso.version", 3], ["version", null]],
  }),
  // Lo que quede del período en el aparato no va por el motor, pero su migración promete lo mismo.
  "fooddraft:periodo-v1": (z) => ({
    limpio: z.conNuevos({ ...versionAlAzar(z, VERSIONES.periodo), ...z.trozo({ regla: () => ["2026-11-01", "2026-11-02"], relaciones: () => ["2026-11-09"] }) }),
    danos: [["regla", z.roto()], ["relaciones", z.roto()], ["regla+", "ayer"], ["version", null]],
  }),
};
// Los de Menú simple son los mismos documentos con otra clave.
GENERADORES["rueda-de-platos:menu-simple-v1"] = GENERADORES["rueda-de-platos:menu-v1"];
GENERADORES["rueda-de-platos:history-simple-v1"] = GENERADORES["rueda-de-platos:history-v1"];

// Pone un daño en `doc`, solo si ahí no hay nada (lo que ya está es del limpio y se tiene que conservar).
function danar(doc, [ruta, valor]) {
  const alFinal = ruta.endsWith("+");
  const partes = ruta.replace(/\+$/, "").split(".").filter(Boolean);
  let sitio = doc;
  for (const p of alFinal ? partes : partes.slice(0, -1)) {
    if (!esObjeto(sitio) || sitio[p] === undefined) return;
    sitio = sitio[p];
  }
  if (alFinal) {
    if (Array.isArray(sitio)) sitio.push(copia(valor));
  } else if (esObjeto(sitio) && sitio[partes.at(-1)] === undefined) sitio[partes.at(-1)] = copia(valor);
}

export function documentoDeSemilla(clave, semilla) {
  // La clave entra en la semilla: dos claves con la misma semilla no reciben la misma tirada.
  const z = crearAzar(semilla * 7919 + [...clave].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7));
  const { limpio, danos } = GENERADORES[clave](z);
  const doc = copia(limpio);
  for (const d of danos) if (z.si(0.35)) danar(doc, d);
  return { limpio: copia(limpio), doc };
}

// ---------- Las comprobaciones ----------

// Un texto que no depende del orden de los campos (dos documentos iguales con los campos en otro orden son iguales).
const canonico = (x) => JSON.stringify(x, (_, v) => (esObjeto(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

// Las rutas de `limpio` que no están en `migrado` con el mismo valor. Lo que hay en una lista se busca por su `id` si lo tiene
// (la migración puede añadir o quitar otros) y, si no, por su posición; una lista de valores sueltos tiene que ser igual.
function perdidas(limpio, migrado, ruta = "") {
  if (Array.isArray(limpio)) {
    if (!Array.isArray(migrado)) return [ruta || "(todo)"];
    return limpio.flatMap((x, i) => {
      const otro = esObjeto(x) && x.id !== undefined ? migrado.find((y) => esObjeto(y) && y.id === x.id) : migrado[i];
      return perdidas(x, otro, `${ruta}[${esObjeto(x) && x.id !== undefined ? x.id : i}]`);
    });
  }
  if (esObjeto(limpio)) {
    if (!esObjeto(migrado)) return [ruta || "(todo)"];
    return Object.entries(limpio).flatMap(([c, v]) => (Object.prototype.hasOwnProperty.call(migrado, c) ? perdidas(v, migrado[c], ruta ? `${ruta}.${c}` : c) : [ruta ? `${ruta}.${c}` : c]));
  }
  return Object.is(limpio, migrado) ? [] : [ruta];
}

const esDeLoNuevo = (ruta) => /(^|\.)nuevo_\d+/.test(ruta);
// El documento con una versión mayor que la que se conoce. Los menús (listas) la llevarían en su sobre.
const conVersionMayor = (doc, clave) => {
  const version = (versionConocida(clave) ?? VERSIONES.periodo) + 1;
  return Array.isArray(doc) ? { version, slots: doc, lista: doc } : { ...doc, version };
};

// Cada propiedad: qué falla con este documento y esta migración, en un texto, o null.
const PROPIEDADES = {
  repetir({ doc, migrar }) {
    const una = migrar(copia(doc));
    if (canonico(migrar(copia(una))) !== canonico(una)) return "migrar dos veces no da lo mismo que una";
    return canonico(migrar(copia(doc))) === canonico(una) ? null : "migrar lo mismo no da siempre lo mismo";
  },
  desconocido({ limpio, doc, migrar }) {
    const p = perdidas(limpio, migrar(copia(doc))).filter(esDeLoNuevo);
    return p.length ? `se pierde ${p.join(", ")}` : null;
  },
  valido({ limpio, doc, clave, migrar }) {
    const m = migrar(copia(doc));
    const subida = (r) => r === "version" && m.version === (versionConocida(clave) ?? VERSIONES.periodo);
    const p = perdidas(limpio, m).filter((r) => !esDeLoNuevo(r) && !subida(r));
    return p.length ? `se pisa ${p.join(", ")}` : null;
  },
  versionMayor({ doc, clave, migrar }) {
    try {
      migrar(conVersionMayor(copia(doc), clave));
    } catch (e) {
      return e && e.versionMayor === true ? null : `lanza otro error: ${e && e.message}`;
    }
    return "la migra en vez de lanzar";
  },
  noCambia({ doc, migrar }) {
    const entrada = congelar(copia(doc));
    const antes = canonico(entrada);
    try {
      migrar(entrada);
    } catch (e) {
      return `cambia lo que recibe, o falla con el documento congelado: ${e.message}`;
    }
    return canonico(entrada) === antes ? null : "cambia lo que recibe";
  },
};

// Pasa una propiedad por todas las semillas de una clave. Devuelve el primer fallo («semilla 17: …»), o "" si no hay ninguno.
export function probarPropiedad(propiedad, clave, migrar, semillas = SEMILLAS_POR_CLAVE) {
  for (let semilla = 1; semilla <= semillas; semilla++) {
    const { limpio, doc } = documentoDeSemilla(clave, semilla);
    let fallo;
    try {
      fallo = PROPIEDADES[propiedad]({ limpio, doc, clave, migrar });
    } catch (e) {
      fallo = `la migración falla: ${e.message}`;
    }
    if (fallo) return `semilla ${semilla}: ${fallo}`;
  }
  return "";
}

export function gruposPropiedadesMigraciones() {
  const registro = registroDeLaApp();
  const migracionDe = (clave) => (clave === "fooddraft:periodo-v1" ? migrarPeriodo : (doc) => registro.clave(clave).migrar(doc, clave));
  const claves = Object.keys(GENERADORES);
  const enTodas = (propiedad) => {
    const obtenido = Object.fromEntries(claves.map((c) => [c, probarPropiedad(propiedad, c, migracionDe(c))]));
    return comparar(obtenido, Object.fromEntries(claves.map((c) => [c, ""])));
  };
  return [{
    grupo: "Propiedades de las migraciones (cientos de documentos viejos y raros)",
    casos: [
      { nombre: "Migrar dos veces da lo mismo que una, y lo mismo da siempre lo mismo", ejecutar: () => enTodas("repetir") },
      { nombre: "Lo que esta versión no conoce se conserva, a cualquier altura del documento", ejecutar: () => enTodas("desconocido") },
      { nombre: "Lo que ya tenía un valor válido no se pisa, aunque falten o estén dañados otros campos", ejecutar: () => enTodas("valido") },
      { nombre: "Una versión mayor no se toca: la migración lanza el error de versiones", ejecutar: () => enTodas("versionMayor") },
      { nombre: "La migración no cambia lo que recibe", ejecutar: () => enTodas("noCambia") },
      {
        // Una clave nueva del motor sin su generador se quedaría sin estas propiedades sin que nadie lo notara.
        nombre: "Todas las claves del motor tienen su generador, también las que van por meses",
        ejecutar: () => {
          const sinGenerador = registro.clavesFijas().filter((c) => !GENERADORES[c]);
          const deMeses = claves.filter((c) => registro.esDePatron(c));
          return comparar({ sinGenerador: sinGenerador.join(","), deMeses: deMeses.length }, { sinGenerador: "", deMeses: 2 });
        },
      },
      {
        // Que las propiedades se den cuenta: cinco migraciones estropeadas a propósito sobre los pasos y el sueño, una por regla.
        nombre: "Las propiedades avisan de una migración estropeada (una por cada regla)",
        ejecutar: () => {
          const clave = "rueda-de-platos:cuerpo-diario-v1";
          const buena = migracionDe(clave);
          const salta = (propiedad, mala) => /^semilla \d+: /.test(probarPropiedad(propiedad, clave, mala));
          return comparar(
            {
              repetir: salta("repetir", (d) => ({ ...buena(d), veces: (d.veces || 0) + 1 })),
              desconocido: salta("desconocido", (d) => ({ version: 2, dias: buena(d).dias })),
              valido: salta("valido", (d) => ({ ...buena(d), dias: Object.fromEntries(Object.entries(buena(d).dias).map(([f, x]) => [f, { ...x, pasos: 0 }])) })),
              // La de la versión 1, que recortaba el sueño a 3-11, y una que rebaja la versión.
              recorta: salta("valido", (d) => ({ ...buena(d), dias: Object.fromEntries(Object.entries(buena(d).dias).map(([f, x]) => [f, x.sueno ? { ...x, sueno: { ...x.sueno, horas: Math.min(11, Math.max(3, x.sueno.horas)) } } : x])) })),
              rebaja: salta("valido", (d) => ({ ...buena(d), version: 1 })),
              versionMayor: salta("versionMayor", (d) => buena({ ...d, version: 1 })),
              noCambia: salta("noCambia", (d) => { d.version = 1; return buena(d); }),
            },
            { repetir: true, desconocido: true, valido: true, recorta: true, rebaja: true, versionMayor: true, noCambia: true }
          );
        },
      },
    ],
  }];
}
