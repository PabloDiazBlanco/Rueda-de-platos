// ---------- Migraciones de datos guardados ----------
// Módulo de lógica pura (sin JSX, sin React). migrateData se ejecuta sobre cualquier dato cargado
// desde Firestore/localStorage antes de usarlo (ver CLAUDE.md, "Migraciones de datos guardados").
// Es de lo más delicado de la app — protege los datos ya guardados de todas las cuentas — y hasta
// octubre de 2026 vivía dentro de app.jsx sin ningún caso de prueba; ahora tiene los suyos en
// Validacion.
import { FOODS_SEED } from "datos-iniciales";
import { REPARTO_COMIDAS } from "objetivos";
import { defaultPesoTracking } from "peso";
import { DEFAULT_IDIOMA } from "i18n";
import { VERSIONES, exigirVersionConocida } from "versiones";
import { normalizarSello } from "sincro-sellos";
import { tienePatron, platosDelGrupo, numerosValidos, esNumeroDeVeces, patronesAlDia } from "grupos";

// Los campos que la semilla completa en un alimento suyo que no los tenga (abajo). Los usa también el motor de
// sincronización (logica/datos-operaciones.js) para no podar los sellos que protegen uno quitado a propósito.
export const CAMPOS_SEMILLA_COMPLETABLES = ["sal", "azucares", "fibra", "grasaSaturada", "categoria", "emoji"];

// Los campos que esta migración completa en un perfil que no los tenga (los bloques del reparto, el idioma, los avisos,
// el preentreno y el dibujo del gimnasio, abajo). Los usa el motor de sincronización (logica/datos-operaciones.js,
// `opPerfil`) para no mandar nunca «quitar» uno de ellos: la migración lo volvería a poner con su valor por defecto en la
// foto siguiente, así que quitarlo no tiene ningún efecto y solo crearía una operación (sugerencia S2 de la revisión de
// S2a). validacion/ comprueba que esta lista es exactamente lo que se completa en un perfil vacío.
export const CAMPOS_PERFIL_COMPLETABLES = [
  "repartoComidas", "presetComidas", "idioma", "notificacionesPush", "avisoDescongelar", "horaEntreno", "entrenoComida",
  "diasEntreno", "avatar",
];

// ¿Va ya este documento por el motor de sincronización entre aparatos (R4, S2)? Lo dice su campo técnico `_sellos`, que
// solo escribe el motor (aunque la poda lo deje vacío, se queda).
function vaPorElMotor(rawData) {
  const sellos = rawData && rawData._sellos;
  return !!sellos && typeof sellos === "object" && !Array.isArray(sellos);
}

// ¿Ha decidido la persona sobre este dato con una operación del motor? Lo dice su sello en `_sellos`
// (logica/sincro-sellos.js). Hace falta porque esta migración **completa lo que falta**: un alimento de la semilla que
// no está, un campo de la semilla que no tiene. Hasta R4 eso solo pasaba al abrir la app, y lo que la persona había
// quitado a propósito volvía al recargar (borrar un alimento de la semilla, dejar en blanco su sal...), un fallo que casi
// nadie veía. Con el motor, esta migración se aplica a cada foto que llega del servidor y dentro de cada transacción
// (diseño de R4, §5.6): lo quitado volvería a los pocos segundos y parecería que no se ha guardado. Así que lo quitado
// con una operación (que deja su sello, también al quitar: documentacion/sincronizacion.md) no se vuelve a poner. Sin
// `_sellos` (todo lo guardado antes del motor, y el camino de siempre de useDatos) no cambia nada.
function decidido(rawData, ruta) {
  return vaPorElMotor(rawData) && normalizarSello(rawData._sellos[ruta])[0] > 0;
}

// Parchea datos ya guardados que se crearon con una versión anterior del código,
// para que se beneficien de mejoras estructurales sin perder tus ediciones ni tener que rehacer nada a mano.
// No cambia lo que recibe: devuelve una copia (R4, S2: el motor de sincronización la aplica a lo que lee del servidor,
// que comparten la pantalla y las transacciones, y lo congela para que nada lo toque por error). Es determinista: lo
// mismo da siempre lo mismo (no inventa ids ni mira la hora), para que la pantalla y la transacción partan de lo mismo.
export function migrateData(rawData) {
  // Datos de una versión más nueva de la app (R12, logica/versiones.js): no se tocan. No debería llegar ninguno
  // (window.storage los para al leer), pero si llegara, rebajarlo a la versión de esta copia y guardarlo sería
  // perder lo que la versión nueva haya añadido. useDatos lo trata como un documento que no se puede usar: no
  // escribe nada encima.
  exigirVersionConocida(rawData, VERSIONES.datos, "rueda-de-platos:data-v1");
  let changed = false;
  const data = {
    ...rawData,
    blocks: (rawData.blocks || []).map((b) => ({ ...b })),
    ingredients: (rawData.ingredients || []).map((i) => ({ ...i })),
  };
  // Lo que los bloques de abajo completan campo a campo se copia antes, para no tocar lo recibido.
  if (rawData.perfil && typeof rawData.perfil === "object") data.perfil = { ...rawData.perfil };
  if (rawData.pesoTracking && typeof rawData.pesoTracking === "object") data.pesoTracking = { ...rawData.pesoTracking };
  // Un alimento de la semilla quitado con el motor (su sello `foods.<id>`, sin el alimento) no vuelve (ver decidido()).
  const quitadoDeLaSemilla = (id) => decidido(rawData, `foods.${id}`);

  // El patrón del «Pollo picado» de la semilla de antes del 14-sep (la buscaba por nombre y se lo ponía si le faltaba).
  // Es de una sola vez, como AUTO_LINK (abajo): toda cuenta que lo tenía lo ha guardado ya. No se aplica a un documento que
  // va por el motor (R4, S2; ver vaPorElMotor()): allí se aplicaría a cada foto, y desde que los grupos se editan (diseño
  // 14, grupos del catálogo) pasar ese grupo a «X veces cada 2 semanas» (quitarle el patrón) no duraría ni un segundo.
  const polloBlock = data.blocks.find((b) => b.name === "Pollo picado / hamburguesa de pollo");
  if (polloBlock && !polloBlock.weeklyPattern && !vaPorElMotor(rawData)) {
    polloBlock.weeklyPattern = [{ counts: [2, 0] }, { counts: [1, 1] }];
    polloBlock.distribucion = "Cada ciclo, una semana (al azar) lleva 2x carne picada de pollo, y la otra semana lleva 1x carne picada + 1x hamburguesa de pollo.";
    changed = true;
  }

  // Los números de cada plato de un grupo «Distinto cada semana» (grupos del catálogo, noviembre de 2026; la regla y el
  // porqué, en logica/grupos.js). Hasta entonces solo estaban en el patrón del grupo, por posición; desde ahora van en cada
  // plato (`vecesSemanas`) y el patrón se rehace con ellos. Aquí se ponen a los platos que no los tienen, **solo si el
  // patrón cuadra** con los platos del grupo: tantos números en cada semana como platos activos, todos enteros ≥ 0, y los
  // platos que ya tienen los suyos coinciden con su posición. Es el caso de los grupos de antes (el «Pollo picado» de
  // Pablo: carne picada 2 y 1, hamburguesa 0 y 1) y el de un plato editado con una copia de la app de antes, cuyo editor
  // borra los campos que no conoce. Si no cuadra (un plato quitado o añadido antes de este cambio, o con una copia de
  // antes), no se inventa nada: esos platos se quedan sin números y el grupo sigue como hoy, cayendo a sus veces, hasta
  // que se completen en el editor del grupo. Después se rehace el patrón (abajo, patronesAlDia).
  // Aquí no se mira `decidido()`: el sello de `ingredients.<id>.vecesSemanas` lo dejan las operaciones que **ponen** los
  // números (editarGrupo, editarIngrediente), y ninguna los quita (para que un grupo deje de usar su patrón se cambia su
  // modo). Mirarlo impediría justo lo que esto arregla: que una copia de antes que borre los números de un plato que ya se
  // habían cambiado con el motor los pierda para siempre (ronda 1 de la revisión del código, M1).
  data.blocks.forEach((b) => {
    if (!tienePatron(b)) return;
    const platos = platosDelGrupo(data.ingredients, b.id);
    const [semanaA, semanaB] = b.weeklyPattern.map((s) => s.counts);
    const cuadra = semanaA.length === platos.length && semanaB.length === platos.length &&
      platos.every((p, i) => esNumeroDeVeces(semanaA[i]) && esNumeroDeVeces(semanaB[i]) &&
        (!numerosValidos(p.vecesSemanas) || (p.vecesSemanas[0] === semanaA[i] && p.vecesSemanas[1] === semanaB[i])));
    if (!cuadra) return;
    platos.forEach((p, i) => {
      if (numerosValidos(p.vecesSemanas)) return;
      p.vecesSemanas = [semanaA[i], semanaB[i]];
      changed = true;
    });
  });

  // Base de datos de alimentos: se añade si no existía, y se completan los alimentos nuevos
  // del catálogo sin pisar los que el usuario haya editado o creado por su cuenta.
  if (!Array.isArray(data.foods)) {
    data.foods = FOODS_SEED.filter((f) => !quitadoDeLaSemilla(f.id)).map((f) => ({ ...f }));
    changed = true;
  } else {
    const existingIds = new Set(data.foods.map((f) => f.id));
    const missing = FOODS_SEED.filter((f) => !existingIds.has(f.id) && !quitadoDeLaSemilla(f.id));
    if (missing.length) {
      data.foods = [...data.foods, ...missing.map((f) => ({ ...f }))];
      changed = true;
    }

    // Alimentos que ya existían antes de añadir sal/azúcares/fibra/grasa saturada (y, en esta
    // tanda, categoria) al catálogo: se completan solo esos campos nuevos si faltan, sin tocar
    // kcal/proteína/grasa/carbohidratos por si el usuario ya los había editado a mano.
    // El emoji propio (F3, 25-oct-2026) entra igual: solo si el alimento no tiene el campo. Un emoji
    // que el usuario haya cambiado, o borrado a propósito (se guarda "" para usar el de la carpeta), no
    // se toca. Un campo que la persona ha dejado en blanco con el motor (su sello `foods.<id>.<campo>`) tampoco.
    const seedById = {};
    FOODS_SEED.forEach((f) => { seedById[f.id] = f; });
    data.foods = data.foods.map((food) => {
      const seed = seedById[food.id];
      if (!seed) return food;
      let copia = null;
      CAMPOS_SEMILLA_COMPLETABLES.forEach((field) => {
        if (food[field] === undefined && seed[field] !== undefined && !decidido(rawData, `foods.${food.id}.${field}`)) {
          if (!copia) copia = { ...food };
          copia[field] = seed[field];
          changed = true;
        }
      });
      return copia || food;
    });
  }

  // Vínculo automático por nombre para ingredientes creados antes de existir la base de datos.
  const AUTO_LINK = {
    "Salmón": ["f_salmon", 150], "Merluza": ["f_merluza", 150], "Atún": ["f_atun", 100],
    "Sardinas": ["f_sardinas", 90], "Pollo (carne)": ["f_pechuga_pollo", 150],
    "Carne picada de cerdo/vacuno": ["f_picada_mixta", 150], "Hamburguesa de ternera/cerdo": ["f_hamb_mixta", 150],
    "Carne picada de pollo": ["f_picada_pollo", 150], "Hamburguesa de pollo": ["f_hamb_pollo", 150],
    "Pasta": ["f_pasta", 80], "Arroz": ["f_arroz_basmati", 80], "Gnocchi": ["f_gnocchi", 200], "Patatas": ["f_patata", 250],
    "Ensalada completa": ["f_ensalada", 150], "Ensalada de tomate": ["f_tomate", 150],
    "Pimiento y cebolla sofritos": ["f_pimiento", 150], "Purés variados": ["f_pure_verduras", 200],
    "Garbanzos": ["f_garbanzos_cocidos", 120],
  };
  // Es una migración de una sola vez, para lo que se creó antes de existir la base de datos: cualquier cuenta abierta
  // desde entonces ya está enlazada (al abrir se enlazaba y se guardaba). Por eso no se aplica a un documento que ya va
  // por el motor (R4, S2; ver vaPorElMotor()): allí se aplicaría a cada foto, y volvería a enlazar con el de la semilla,
  // pisándole los gramos, un ingrediente con ese nombre al que la persona acaba de quitarle el alimento (borrando uno
  // propio, o en el editor). La primera escritura del motor ya guarda lo que enlazó esta migración.
  data.ingredients.forEach((ing) => {
    if (!vaPorElMotor(rawData) && !ing.foodId && AUTO_LINK[ing.name]) {
      const [foodId, gramos] = AUTO_LINK[ing.name];
      ing.foodId = foodId;
      ing.gramos = gramos;
      changed = true;
    }
  });

  if (!Array.isArray(data.rules)) {
    data.rules = [];
    changed = true;
  }

  // Seguimiento de peso: perfiles guardados antes de esta función no tienen este campo.
  if (!data.pesoTracking) {
    data.pesoTracking = defaultPesoTracking();
    changed = true;
  } else {
    if (!Array.isArray(data.pesoTracking.historial)) {
      // Perfiles que ya tenían seguimiento de peso antes de que el historial fuera permanente.
      data.pesoTracking.historial = [];
      changed = true;
    }
    if (!Array.isArray(data.pesoTracking.pausas)) {
      // Perfiles guardados antes de que existiera el modo pausa del ciclo.
      data.pesoTracking.pausas = [];
      changed = true;
    }
  }

  // Lista de la compra: guarda qué se ha ido marcando, ligado al último menú generado.
  if (!data.listaCompra) {
    data.listaCompra = { marcados: {}, generadoEn: null };
    changed = true;
  }

  // Lista de la compra de Menú simple (Tanda 3 del rediseño): independiente de la de arriba, porque
  // Menú simple genera sus propios ciclos, separados de los de Menú completo — marcar algo comprado
  // en uno no debería afectar al otro.
  if (!data.listaCompraSimple) {
    data.listaCompraSimple = { marcados: {}, generadoEn: null };
    changed = true;
  }

  // Comidas completadas (resumen mensual): registro por fecha real, aparte del menú en sí.
  // Desde R4 · S5 (la versión 2 de data-v1) las comidas viven en un documento por mes (logica/comidas-meses.js) y data-v1 solo
  // guarda, si acaso, lo que no se puede mudar. Por eso el campo vacío **solo se crea en la versión 1**: en la 2 volvería a
  // aparecer en cada foto (el motor aplica esta migración a cada una) y la mudanza no dejaría nunca un data-v1 limpio. La
  // conversión de los `true` sí se hace en las dos (es el legado, y lo que no se pudo mudar).
  const enVersion2 = typeof rawData.version === "number" && rawData.version >= 2;
  if (!data.comidasCompletadas) {
    if (!enVersion2) {
      data.comidasCompletadas = {};
      changed = true;
    }
  } else {
    // B1+B3 (25-oct-2026): cada comida hecha pasa de ser `true` a un registro `{ hecha: true, ... }`, que
    // al marcarla desde ahora lleva además qué comida del menú era, sus macros y lo que se cambió (ver
    // logica/comida-real.js). Las de antes se quedan como `{ hecha: true }`, sin detalle: siguen contando
    // como hechas en todas partes (resumen mensual, informes), que solo miran si hay algo. Se copia cada
    // día que se toca, sin mutar lo cargado.
    let tocado = false;
    const completadas = {};
    Object.entries(data.comidasCompletadas).forEach(([fecha, delDia]) => {
      if (!delDia || typeof delDia !== "object") { completadas[fecha] = delDia; return; }
      if (!Object.values(delDia).some((v) => v === true)) { completadas[fecha] = delDia; return; }
      const nuevo = {};
      Object.entries(delDia).forEach(([tipo, v]) => { nuevo[tipo] = v === true ? { hecha: true } : v; });
      completadas[fecha] = nuevo;
      tocado = true;
    });
    if (tocado) {
      data.comidasCompletadas = completadas;
      changed = true;
    }
  }

  // Reparto de comidas (Fase 4, reparto de comidas configurable): antes era la constante global
  // REPARTO_COMIDAS; ahora vive en el perfil, para poder tener otros presets (3, 2 o 5 comidas)
  // además del clásico de 4. Perfiles ya existentes migran al reparto de siempre, sin cambiar
  // nada de lo que ya tenían calculado.
  if (data.perfil && data.perfil.repartoComidas === undefined) {
    data.perfil.repartoComidas = { ...REPARTO_COMIDAS };
    data.perfil.presetComidas = "clasico-4";
    changed = true;
  }

  // Idioma de la interfaz (Fase 5, internacionalización): perfiles ya existentes se quedan en
  // español siempre — nunca les cambiamos el idioma solos por detectar el navegador, sería un
  // cambio de comportamiento sorpresa. Los perfiles nuevos ya llegan con su idioma puesto desde
  // el onboarding (ver ProfileOnboarding más abajo), así que este bloque no les toca nada.
  if (data.perfil && data.perfil.idioma === undefined) {
    data.perfil.idioma = DEFAULT_IDIOMA;
    changed = true;
  }

  // Notificaciones push (Fase 6): perfiles ya existentes empiezan desactivados — activarlas pide
  // permiso al navegador, así que nunca puede hacerse sola sin que el usuario lo pulse él mismo.
  if (data.perfil && data.perfil.notificacionesPush === undefined) {
    data.perfil.notificacionesPush = false;
    changed = true;
  }

  // Aviso para descongelar (C8, 25-oct-2026): desactivado en los perfiles de antes (como las notificaciones:
  // activarlo puede pedir permiso al navegador, así que nunca se enciende solo).
  if (data.perfil && data.perfil.avisoDescongelar === undefined) {
    data.perfil.avisoDescongelar = false;
    changed = true;
  }

  // Preentreno (D3, 25-oct-2026): cuándo se entrena. Los perfiles de antes no lo han contestado: sin
  // respuesta (null y ningún día), que es lo mismo que no saberlo; nunca se inventa una hora.
  if (data.perfil) {
    if (data.perfil.horaEntreno === undefined) { data.perfil.horaEntreno = null; changed = true; }
    if (data.perfil.entrenoComida === undefined) { data.perfil.entrenoComida = null; changed = true; }
    if (!Array.isArray(data.perfil.diasEntreno)) { data.perfil.diasEntreno = []; changed = true; }
  }

  // Avatar del gimnasio de FitDraft (parte estética, 26-oct-2026): "mujer" o "hombre" (solo cambia el pelo,
  // coleta o corto). Se elige en el asistente de alta y se cambia en Ajustes; en los perfiles de antes sale
  // el que corresponde a su sexo (sin sexo, el de hombre, como el mapa corporal). Uno ya elegido no se toca,
  // aunque no coincida con el sexo: es una elección del usuario.
  if (data.perfil && data.perfil.avatar !== "mujer" && data.perfil.avatar !== "hombre") {
    data.perfil.avatar = data.perfil.sexo === "mujer" ? "mujer" : "hombre";
    changed = true;
  }

  // Versión de los datos principales (R12, noviembre de 2026). Hasta entonces data-v1 era la única clave sin
  // `version` (H11 del diccionario de datos): sin ella es la 1, lo de siempre. Desde ahora se escribe, para que el
  // día que la forma cambie de verdad se pueda subir y las copias viejas lo noten (logica/versiones.js). Es inocua
  // para las copias de antes: migrateData copia el documento entero (`...rawData`), así que conservan el campo
  // aunque no lo conozcan. Un valor que no sea un número (no lo escribe la app) queda en la 1; uno mayor no llega
  // hasta aquí (arriba).
  // **Desde R4 · S5 (`VERSIONES.datos` = 2) esto no sube la versión** (diseño 17, §3.2, la trampa): poner aquí
  // `VERSIONES.datos` le pondría la 2 a un data-v1 sin mudar en cada foto, la primera operación que escribiera data-v1 lo
  // guardaría así con las comidas dentro, y las copias sin S5 se bloquearían antes de la mudanza. La 2 la pone solo la mudanza
  // de las comidas (`pasarComidasAMeses`, logica/comidas-meses.js) e `initialData`, en una cuenta nueva. Aquí: sin versión o con
  // una que no es un número, la 1; la 1 y la 2 se quedan como están. El motor escribe el documento migrado entero, así que esta
  // es la única protección (no hay otra en el motor).
  if (!(typeof rawData.version === "number" && (rawData.version === 1 || rawData.version === 2))) {
    data.version = 1;
    changed = true;
  }

  // El patrón de cada grupo «Distinto cada semana», rehecho con los números de sus platos (los de arriba incluidos): así lo
  // que leen el generador y las copias de antes (que siguen leyendo el patrón por posición) siempre cuadra con los platos,
  // aunque una copia de antes haya quitado uno. Solo en los grupos que usan su patrón (logica/grupos.js).
  const conPatrones = patronesAlDia(data);
  if (conPatrones !== data) {
    data.blocks = conPatrones.blocks;
    changed = true;
  }

  return { data, changed };
}
