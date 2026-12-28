// ---------- Grupos del catálogo (bloques): cuándo un grupo usa su patrón semanal ----------
// Módulo de lógica pura (sin JSX, sin React, sin imports). Diseño: local/auditoria-2026-11/14-grupos-del-catalogo.md
// (no está en el repositorio); lo que hace cada pantalla y cómo se guarda: documentacion/menu.md, «Grupos del catálogo».
//
// Un grupo (`blocks[]` de data-v1) reúne platos que se reparten juntos: los de proteína («Carne picada», con varias
// carnes) y el de los platos cerrados (uno por cuenta). Sus platos son ingredientes con `blockId`. Un grupo de proteína
// sale de una de dos formas:
// - «X veces cada 2 semanas» (`cicloFrecuencia`): cada vez se sortea uno de sus platos por su `peso`;
// - «Distinto cada semana» (`weeklyPattern`): cuántas veces sale cada plato «una semana» y «la otra», y la app sortea cuál
//   de las dos va primero.
//
// **Por qué los números van en cada plato** (`vecesSemanas: [una semana, la otra]`) y no solo en el patrón del grupo. El
// patrón guarda los números **por posición** de los platos (`weeklyPattern[s].counts[i]` es el plato i-ésimo del grupo en
// el orden de `ingredients`), y el generador solo lo usaba si había tantos números como platos: si no, caía en silencio a
// `cicloFrecuencia`. Al añadir o quitar un plato, los números de los demás se desplazaban o dejaban de cuadrar; y con dos
// aparatos (desde R4 cada uno manda lo que cambia, logica/datos-operaciones.js), cada uno guardaría el patrón entero con
// su lista de platos, y si los dos añadían uno a la vez, el patrón de uno se quedaba corto. Con el número en el plato, cada
// aparato toca solo el suyo, y el patrón del grupo es un dato **derivado**: se rehace con los de sus platos
// (`patronesAlDia`) en cada operación y en la migración, en la misma transacción. Lo seguimos guardando, con la misma
// forma, porque es lo que leen las copias de la app de antes de este cambio.
//
// **La regla de cuándo un grupo usa su patrón** (`usaPatron`) es una sola y la usan la migración, las operaciones, el
// generador y la tarjeta del grupo, para que nunca digan cosas distintas: el grupo tiene un patrón de dos semanas, tiene al
// menos un plato activo y **todos** sus platos activos tienen sus dos números. Si a alguno le faltan (datos de antes de
// este cambio, o un plato añadido por una copia de antes), el grupo no usa su patrón: el generador cae a `cicloFrecuencia`
// (lo mismo que hacía hoy con un patrón que no cuadraba) y la tarjeta lo dice, hasta que se completen en el editor del
// grupo. Nunca se inventan números (ronda 1 de la revisión del diseño, I1: un grupo de antes que salía 4 veces no puede
// pasar en silencio a no salir nunca), y nunca se lee un patrón que no se ha podido rehacer (ronda 2, I2: al borrar un
// plato, las longitudes podían volver a coincidir con los números desplazados).

// El id del grupo de platos cerrados que crea la app (con el primer plato cerrado de la cuenta). Es fijo para que dos
// aparatos que lo crean a la vez, sin conexión, creen el mismo, y no dos grupos con los platos repartidos y uno invisible
// para el generador (que solo lee el primero). Un grupo de cerrados de antes (el de Pablo, con su id de entonces) se
// sigue usando: ver `grupoDeCerrados`.
export const ID_GRUPO_CERRADOS = "b_cerrados";

// Las veces de «X veces cada 2 semanas» (las mismas que la ventana de la frecuencia de siempre) y el tope de cada semana
// de un grupo con patrón: 14, la comida y la cena de los 7 días (todos los repartos de comidas, PRESETS_COMIDAS de
// logica/objetivos.js, tienen las dos). Más no cabe: el generador lo recortaría en silencio y dejaría sin sitio a las
// demás proteínas.
export const VECES_MIN = 1;
export const VECES_MAX = 28;
export const TOPE_SEMANA = 14;

const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const lista = (x) => (Array.isArray(x) ? x : []);

// Un número de veces de una semana: un entero de 0 en adelante.
export const esNumeroDeVeces = (n) => Number.isInteger(n) && n >= 0;
// Los dos números de un plato: dos enteros ≥ 0. Cualquier otra cosa cuenta como «sin números».
export const numerosValidos = (v) => Array.isArray(v) && v.length === 2 && v.every(esNumeroDeVeces);

// ¿El grupo está en «Distinto cada semana»? Lo está si tiene un patrón de dos semanas con sus `counts` (lo que exige el
// generador). Otra forma, que la app no escribe, cuenta en todas partes como «sin patrón» (la tarjeta lo enseña como
// «X veces», y pasar a «Distinto cada semana» lo sustituye por uno vacío).
export function tienePatron(bloque) {
  const p = esObjeto(bloque) ? bloque.weeklyPattern : null;
  return Array.isArray(p) && p.length === 2 && p.every((s) => esObjeto(s) && Array.isArray(s.counts));
}

// Los platos de un grupo que entran en el sorteo, en el orden de `ingredients`: exactamente los que toma el generador
// (los que no tienen `active: false`; ninguna pantalla lo pone hoy, pero lo guardado hace mucho podría).
export function platosDelGrupo(ingredientes, idGrupo) {
  return lista(ingredientes).filter((i) => esObjeto(i) && i.blockId === idGrupo && i.active !== false);
}

// La regla (cabecera): ¿usa el grupo su patrón semanal?
export function usaPatron(bloque, ingredientes) {
  if (!tienePatron(bloque)) return false;
  const platos = platosDelGrupo(ingredientes, bloque.id);
  return platos.length > 0 && platos.every((p) => numerosValidos(p.vecesSemanas));
}

// Los números de cada semana de un grupo que usa su patrón, sacados de sus platos (no de los `counts` guardados: hoy dan
// lo mismo, porque el generador recibe los datos ya migrados, pero así no depende de ello): `[[semana A por plato],
// [semana B por plato]]`, en el orden de `platosDelGrupo`. `null` si el grupo no usa su patrón.
export function numerosDelPatron(bloque, ingredientes) {
  if (!usaPatron(bloque, ingredientes)) return null;
  const platos = platosDelGrupo(ingredientes, bloque.id);
  return [platos.map((p) => p.vecesSemanas[0]), platos.map((p) => p.vecesSemanas[1])];
}

const mismosNumeros = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// Rehace el `weeklyPattern` de cada grupo que usa su patrón con los números de sus platos, conservando lo demás de cada
// semana y del grupo (lo que una versión más nueva le haya añadido). A los demás grupos no los toca: uno sin platos, o
// con alguno sin números, se queda como está. No cambia lo que recibe y devuelve el mismo documento si no hay nada que
// rehacer (es lo que dejan las operaciones de datos-operaciones.js en `aplicada`, y migrateData). No lleva sello: no es una
// decisión de nadie, sino una consecuencia de las que sí lo son (los números de cada plato), como desvincular un
// alimento borrado.
export function patronesAlDia(doc) {
  if (!esObjeto(doc) || !Array.isArray(doc.blocks)) return doc;
  let cambia = false;
  const bloques = doc.blocks.map((b) => {
    const numeros = numerosDelPatron(b, doc.ingredients);
    if (!numeros) return b;
    const [a, z] = b.weeklyPattern;
    if (mismosNumeros(a.counts, numeros[0]) && mismosNumeros(z.counts, numeros[1])) return b;
    cambia = true;
    return { ...b, weeklyPattern: [{ ...a, counts: numeros[0] }, { ...z, counts: numeros[1] }] };
  });
  return cambia ? { ...doc, blocks: bloques } : doc;
}

// El grupo de platos cerrados de la cuenta: el primero con esa carpeta, el mismo que lee el generador.
export function grupoDeCerrados(bloques) {
  return lista(bloques).find((b) => esObjeto(b) && b.category === "cerrado") || null;
}

// ---------- Para las pantallas ----------

// Qué línea de explicación lleva la tarjeta de un grupo (la traduce la interfaz, `catalogo.grupo.linea.*`).
// Desde este cambio ningún grupo enseña su `distribucion` (decisión de Pablo, D4: las de sus grupos se quedaban mal en
// cuanto cambiaba algo del grupo): todos llevan una de estas, que siempre dicen lo que hace el menú:
// - "cerrado": el de platos cerrados. El menú sortea por el porcentaje y evita el de la última vez y los que ya han salido, mientras quede
//   otro (menu-generador.js, paso 1). Vale con cualquier número de veces;
// - "semanal": «Distinto cada semana», también sin platos todavía;
// - "faltanNumeros": tiene patrón, pero a algún plato le faltan sus números: el menú cae a las veces;
// - "unaVez": 1 vez cada 2 semanas (sale uno, por peso, sin repetir el de la vez anterior: lastPicksFromHistory);
// - "veces": 2 veces o más (cada vez se sortea uno por su peso).
export function lineaDelGrupo(bloque, ingredientes) {
  if (esObjeto(bloque) && bloque.category === "cerrado") return "cerrado";
  if (tienePatron(bloque)) {
    const hayPlatos = platosDelGrupo(ingredientes, bloque.id).length > 0;
    return hayPlatos && !usaPatron(bloque, ingredientes) ? "faltanNumeros" : "semanal";
  }
  return esObjeto(bloque) && bloque.cicloFrecuencia === 1 ? "unaVez" : "veces";
}

// Lo que enseña cada plato en la tarjeta de un grupo de proteína (D3): `{ semanas: [a, b] }` (o `{ semanas: null }`, «—»,
// si le faltan) en un grupo con patrón, o `{ peso }`. Un plato sin peso (los que creaba «Añadir al grupo» hasta este
// cambio) enseña 0, que es lo que cuenta el sorteo (`weightedPick`, logica/seleccion.js: `Number(peso) || 0`). Nunca un %:
// con 1 vez cada 2 semanas y dos platos, alternan pese lo que pese cada uno.
export function numeroDelPlato(bloque, plato) {
  if (tienePatron(bloque)) return { semanas: esObjeto(plato) && numerosValidos(plato.vecesSemanas) ? plato.vecesSemanas : null };
  const peso = esObjeto(plato) ? Number(plato.peso) || 0 : 0;
  return { peso };
}

// Lo que el editor del grupo enseña y compara al guardar (`opGrupo`, logica/datos-operaciones.js): el nombre, las veces, si
// está en «Distinto cada semana» y el peso y los números de cada plato (todos los del grupo, como la tarjeta). Es también
// «lo que se ve» con que se compara lo cambiado.
export function estadoEditorGrupo(bloque, ingredientes) {
  const platos = {};
  lista(ingredientes).forEach((p) => {
    if (esObjeto(p) && esObjeto(bloque) && p.blockId === bloque.id) platos[p.id] = { peso: p.peso, vecesSemanas: p.vecesSemanas };
  });
  return {
    name: esObjeto(bloque) ? bloque.name : undefined,
    cicloFrecuencia: esObjeto(bloque) ? bloque.cicloFrecuencia : undefined,
    semanal: tienePatron(bloque),
    platos,
  };
}

// Lo que sale cada semana entre todos los platos de una tabla de números (`[[a, b], ...]`; uno sin números no suma): para
// el tope de 14 del editor del grupo y del de un plato.
export function totalesDeLaSemana(numeros) {
  return lista(numeros).reduce((t, v) => (numerosValidos(v) ? [t[0] + v[0], t[1] + v[1]] : t), [0, 0]);
}
