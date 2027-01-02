// ---------- ui/marco/navegacion.js ----------
// La descripción de la navegación, en un solo sitio: ninguna pantalla sabe a dónde se vuelve desde ella ni en qué barra está. Solo datos y
// consultas, sin JSX y sin importar nada: este módulo se lee al cargarse, y la regla del cargador es no usar al cargar un módulo nada de otro
// archivo de ui/ que forme ciclo (CLAUDE.md, «Al escribir en `ui/`»). Los textos son claves de logica/i18n.js. Las tablas:
// - `DESTINOS_NAV`: de cada pantalla (las claves de PANTALLAS, ui/pantallas.jsx), su título y dónde cae.
// - `ICONOS`: todo lo que se puede tocar para ir a un sitio, con su dibujo: los iconos del inicio y de sus carpetas y las pestañas de las barras.
// - `BARRAS`: qué iconos son las pestañas de cada barra de abajo (ui/marco/barra-inferior.jsx).
// - `DE_SERIE`: qué hay en el inicio, dentro de cada carpeta y en la barra general, mientras la persona no lo cambie (ui/estado/apariencia.js).
//
// validacion/ (grupo «Navegación») comprueba que casan entre ellas y con PANTALLAS, para que no se quede atrás ninguna pantalla nueva.

// Donde abre la app, y lo que queda debajo de todo lo demás. Con la flecha no se vuelve a ella, porque está la casita de la cabecera; un «atrás»
// más sale de la app.
export const BASE = "inicio";

// De cada pantalla:
// - `titulo`: el de la cabecera, y el de la flecha de la que se abra encima («← Rutinas»).
// - `padre`: de quién cuelga. Al abrirla desde un acceso directo o un aviso, su padre queda debajo: así la flecha sale siempre, sin que nadie
//   tenga que acordarse de ponerla.
// - `pestana`: las que no cuelgan de ninguna (las **raíces**) dicen qué pestaña resaltan. Las que cuelgan, la de su raíz. Sin ella, no hay barra.
// - `conDatos`: necesita saber cuál (qué rutina, qué ejercicio) y no se puede abrir sola: el buscador de apps no la ofrece (ui/inicio/indice.js).
// - `barra`: la del inicio, que no resalta ninguna pestaña: ninguna lleva a él.
// - `explicacion`: lo que dice su nota, la que se quita con la × y vuelve con el «?» de la cabecera (ui/comun/explicacion.jsx). Las que explican lo
//   mismo comparten la clave: quitada en una, quitada en todas. Un aviso de salud o de privacidad no va aquí, sino fijo en su pantalla.
export const DESTINOS_NAV = {
  inicio: { titulo: "area.fooddraft", barra: "general" },

  // Los dos menús son la misma pestaña: se pasa de uno a otro con «Completo / Simple», arriba, sin una pantalla de por medio.
  menu: { titulo: "pantalla.menuCompleto", pestana: "menus", explicacion: "explicacion.menuCompleto" },
  "menu-simple": { titulo: "pantalla.menuSimple", pestana: "menus", explicacion: "explicacion.menuSimple" },
  compra: { titulo: "barra.compra", pestana: "compra" },
  "compra-limpieza": { titulo: "listaCompra.limpieza", padre: "compra", explicacion: "explicacion.limpieza" },
  despensa: { titulo: "barra.queTengo", pestana: "que-tengo", explicacion: "explicacion.queTengo" },
  "config-root": { titulo: "barra.platos", pestana: "platos" },
  "macros-root": { titulo: "nav.macros", padre: "config-root" },
  proteina: { titulo: "categoria.proteina", padre: "macros-root", explicacion: "explicacion.proteinas" },
  carbo: { titulo: "categoria.carbo", padre: "macros-root", explicacion: "explicacion.porcentajes" },
  verdura: { titulo: "categoria.verdura", padre: "macros-root", explicacion: "explicacion.porcentajes" },
  grasa: { titulo: "categoria.grasa", padre: "macros-root", explicacion: "explicacion.grasas" },
  "especiales-root": { titulo: "nav.comidasEspeciales", padre: "config-root" },
  desayuno: { titulo: "mealType.Desayuno", padre: "especiales-root", explicacion: "explicacion.porcentajes" },
  media_manana: { titulo: "mealType.Media mañana", padre: "especiales-root", explicacion: "explicacion.porcentajes" },
  merienda: { titulo: "mealType.Merienda", padre: "especiales-root", explicacion: "explicacion.porcentajes" },
  cerrado: { titulo: "categoria.cerrado", padre: "especiales-root", explicacion: "explicacion.cerrados" },
  especial: { titulo: "categoria.especial", padre: "especiales-root", explicacion: "explicacion.especiales" },
  // Estas dos son raíces, porque tienen su propio icono, pero no pestaña: resaltan la de Platos, donde están sus tarjetas.
  combos: { titulo: "nav.combinaciones", pestana: "platos", explicacion: "explicacion.combinaciones" },
  cocinar: { titulo: "nav.queCocino", pestana: "platos", explicacion: "explicacion.queCocino" },
  alimentos: { titulo: "barra.catalogo", pestana: "catalogo", explicacion: "explicacion.catalogo" },

  entreno: { titulo: "barra.entrenar", pestana: "entrenar" },
  "entreno-rutinas": { titulo: "barra.rutinas", pestana: "rutinas" },
  "entreno-rutina": { titulo: "pantalla.rutina", padre: "entreno-rutinas", conDatos: true },
  "entreno-ejercicios": { titulo: "barra.ejercicios", pestana: "ejercicios", explicacion: "explicacion.ejercicios" },
  "entreno-ejercicio": { titulo: "pantalla.ejercicio", padre: "entreno-ejercicios", conDatos: true },
  "entreno-historial": { titulo: "barra.historial", pestana: "historial" },
  "entreno-sesion": { titulo: "pantalla.entreno", padre: "entreno-historial", conDatos: true },
  "entreno-progreso": { titulo: "barra.progreso", pestana: "progreso" },

  "perfil-peso": { titulo: "barra.peso", pestana: "peso", explicacion: "explicacion.peso" },
  "cuerpo-sueno": { titulo: "barra.sueno", pestana: "sueno" },
  "cuerpo-pasos": { titulo: "barra.pasos", pestana: "pasos" },

  informes: { titulo: "barra.informes", pestana: "informes" },
  "informes-nutricion": { titulo: "cuerpo.resumen.nutricion", padre: "informes", explicacion: "explicacion.informeNutricion" },
  "informes-entreno": { titulo: "cuerpo.resumen.entreno", padre: "informes" },
  "cuerpo-informes": { titulo: "barra.cruzados", pestana: "cruzados", explicacion: "explicacion.cruzados" },
  "cuerpo-constructor": { titulo: "barra.constructor", pestana: "constructor", explicacion: "explicacion.constructor" },

  // Las que no son de ningún área: raíces sin pestaña, y lo que cuelga de ellas.
  "cuerpo-periodo": { titulo: "barra.periodo" },
  perfil: { titulo: "tab.perfil" },
  avatar: { titulo: "avatar.titulo" },
  "perfil-datos": { titulo: "pantalla.tusDatos", padre: "perfil", explicacion: "explicacion.tusObjetivos" },
  "actividad-diaria": { titulo: "pantalla.objetivoActividad", padre: "perfil", explicacion: "explicacion.tusObjetivos" },
  "perfil-objetivos": { titulo: "pantalla.tusObjetivos", padre: "perfil" },
  "reparto-comidas": { titulo: "perfilView.repartoComidas.titulo", padre: "perfil", explicacion: "explicacion.reparto" },
  "perfil-etapas": { titulo: "etapas.titulo", padre: "perfil", explicacion: "explicacion.etapas" },
  "perfil-premium": { titulo: "perfilRoot.premium" },
  ajustes: { titulo: "pantalla.ajustes" },
  "ajustes-inicio": { titulo: "ajustes.inicio", padre: "ajustes" },
  "ajustes-fondo": { titulo: "ajustes.fondo", padre: "ajustes-inicio" },
  "ajustes-idioma": { titulo: "ajustes.idioma", padre: "ajustes" },
  "ajustes-notificaciones": { titulo: "ajustes.notificaciones", padre: "ajustes" },
  "ajustes-fitdraft": { titulo: "fitdraft.area", padre: "ajustes" },
  "ajustes-privacidad": { titulo: "ajustes.privacidad.titulo", padre: "ajustes" },
  "ajustes-licencias": { titulo: "cuerpo.licencias.titulo", padre: "ajustes" },
  "ajustes-cuenta": { titulo: "ajustes.cuenta", padre: "ajustes" },
  feedback: { titulo: "pantalla.ayuda", explicacion: "explicacion.ayuda" },
  compartir: { titulo: "pantalla.compartir", padre: "feedback", explicacion: "explicacion.compartir" },
};

// Cada icono:
// - la **clave**: suya y no la de su destino. Con ella se guardará en la cuenta el orden que elija cada persona, así que una clave no se cambia
//   nunca (un icono que cambie de nombre o de sitio al que lleva conserva la suya). Las de los accesos directos empiezan por «a-».
// - `destino`: a dónde lleva. `etiqueta`: su nombre, si no es el título de esa pantalla. `dibujo`: ui/inicio/dibujos.jsx.
// - `premium`: lleva candado para quien no lo tiene (`conCandado`). `soloMujer`: ver `visibleCon`.
// - `aviso`: qué enciende su punto rojo (hoy solo «despensa»: algo se acaba).
// - `carpeta`: no lleva a ningún sitio, sino que se abre con lo que diga `DE_SERIE`.
// - `acceso`: es un acceso directo. `menuDeHoy`: su destino depende de qué menú se esté usando (`destinoMenuDeHoy`, logica/menu-en-uso.js); el
//   escrito es para cuando no hay ninguno.
export const ICONOS = {
  nutricion: { carpeta: true, etiqueta: "area.nutricion" },
  fitdraft: { carpeta: true, etiqueta: "fitdraft.area" },
  cuerpo: { carpeta: true, etiqueta: "area.cuerpo" },

  menus: { destino: "menu", menuDeHoy: true, dibujo: "menu", etiqueta: "barra.menus" },
  "que-tengo": { destino: "despensa", dibujo: "nevera", aviso: "despensa" },
  compra: { destino: "compra", dibujo: "compra" },
  "que-cocino": { destino: "cocinar", dibujo: "cocino", premium: true },
  platos: { destino: "config-root", dibujo: "platos" },
  combinaciones: { destino: "combos", dibujo: "combos", etiqueta: "inicio.combinaciones" },
  catalogo: { destino: "alimentos", dibujo: "alimentos" },

  // El entreno en curso no tiene icono: es una capa a pantalla completa (ui/entreno/sesion.jsx) a la que se vuelve con la pastilla.
  entrenar: { destino: "entreno", dibujo: "pesas" },
  rutinas: { destino: "entreno-rutinas", dibujo: "rutinas" },
  ejercicios: { destino: "entreno-ejercicios", dibujo: "ejercicios" },
  historial: { destino: "entreno-historial", dibujo: "historial" },
  progreso: { destino: "entreno-progreso", dibujo: "progreso" },

  peso: { destino: "perfil-peso", dibujo: "peso", premium: true },
  sueno: { destino: "cuerpo-sueno", dibujo: "sueno" },
  pasos: { destino: "cuerpo-pasos", dibujo: "pasos" },
  periodo: { destino: "cuerpo-periodo", dibujo: "periodo", soloMujer: true },

  informes: { destino: "informes", dibujo: "informes" },
  cruzados: { destino: "cuerpo-informes", dibujo: "resumen", premium: true },
  constructor: { destino: "cuerpo-constructor", dibujo: "piezas", premium: true },

  premium: { destino: "perfil-premium", dibujo: "premium" },
  perfil: { destino: "perfil", dibujo: "perfil" },
  avatar: { destino: "avatar", dibujo: "avatar", etiqueta: "barra.avatar" },
  ajustes: { destino: "ajustes", dibujo: "ajustes", etiqueta: "barra.ajustes" },
  ayuda: { destino: "feedback", dibujo: "ayuda", etiqueta: "barra.ayuda" },

  "a-menu-hoy": { destino: "menu", menuDeHoy: true, dibujo: "menu", etiqueta: "inicio.menuDeHoy", acceso: true },
  "a-empezar-entreno": { destino: "entreno-rutinas", dibujo: "pesas", etiqueta: "inicio.empezarEntreno", acceso: true },
  // Los demás no vienen puestos: se añaden al ordenar los iconos (ui/inicio/anadir-acceso.jsx), que los ofrece en este orden.
  "a-peso": { destino: "perfil-peso", dibujo: "peso", etiqueta: "inicio.apuntarPeso", premium: true, acceso: true },
  "a-sueno": { destino: "cuerpo-sueno", dibujo: "sueno", etiqueta: "inicio.comoHeDormido", acceso: true },
  "a-compra": { destino: "compra", dibujo: "compra", etiqueta: "inicio.listaCompra", acceso: true },
  "a-que-tengo": { destino: "despensa", dibujo: "nevera", aviso: "despensa", acceso: true },
  "a-rutinas": { destino: "entreno-rutinas", dibujo: "rutinas", etiqueta: "inicio.misRutinas", acceso: true },
  "a-progreso": { destino: "entreno-progreso", dibujo: "progreso", acceso: true },
  "a-historial": { destino: "entreno-historial", dibujo: "historial", acceso: true },
  "a-ejercicios": { destino: "entreno-ejercicios", dibujo: "ejercicios", acceso: true },
  "a-pasos": { destino: "cuerpo-pasos", dibujo: "pasos", etiqueta: "inicio.pasosDeHoy", acceso: true },
};

// Lo que hay al estrenar la app, en orden. Lo que no se ve (Período) no deja hueco.
export const DE_SERIE = {
  inicio: ["nutricion", "fitdraft", "cuerpo", "informes", "periodo", "premium", "a-menu-hoy", "a-empezar-entreno"],
  carpetas: {
    nutricion: ["menus", "que-tengo", "compra", "que-cocino", "platos", "combinaciones", "catalogo"],
    fitdraft: ["entrenar", "rutinas", "ejercicios", "historial", "progreso"],
    cuerpo: ["peso", "sueno", "pasos"],
  },
  barra: ["perfil", "avatar", "ajustes", "ayuda"],
};

// Las pestañas de cada barra, en orden (máximo cinco). La general es la del inicio; las demás, las de cada área.
export const BARRAS = [
  { clave: "general", etiqueta: "barra.general", pestanas: DE_SERIE.barra },
  { clave: "nutricion", etiqueta: "area.nutricion", pestanas: ["menus", "compra", "que-tengo", "platos", "catalogo"] },
  { clave: "fitdraft", etiqueta: "fitdraft.area", pestanas: ["entrenar", "rutinas", "ejercicios", "historial", "progreso"] },
  { clave: "cuerpo", etiqueta: "area.cuerpo", pestanas: ["peso", "sueno", "pasos"] },
  { clave: "informes", etiqueta: "barra.informes", pestanas: ["informes", "cruzados", "constructor"] },
];

// ---------- Consultas ----------

// De quién cuelga una pantalla, de la raíz a su padre: ["config-root", "macros-root"] para Proteínas; [] para una raíz.
export function antepasadosDe(destino) {
  const { padre } = DESTINOS_NAV[destino];
  return padre ? [...antepasadosDe(padre), padre] : [];
}

export const tituloDe = (destino) => DESTINOS_NAV[destino].titulo;

// La clave de la explicación de una pantalla, o null. En una premium, solo para quien lo tiene: a los demás les sale en su lugar qué es, y la nota
// explicaría algo que no están viendo.
export function explicacionDe(destino, premium) {
  const esPremium = Object.values(ICONOS).some((icono) => icono.destino === destino && icono.premium);
  return esPremium && !premium.active ? null : DESTINOS_NAV[destino].explicacion || null;
}

// La pestaña que se resalta: la suya si es una raíz o, si cuelga de otra, la de su raíz. null en las que no son de ningún área.
export const pestanaDe = (destino) => DESTINOS_NAV[antepasadosDe(destino)[0] || destino].pestana || null;

// La barra en la que está una pantalla, o null si no lleva ninguna.
export function barraDe(destino) {
  const pestana = pestanaDe(destino);
  return BARRAS.find((b) => (pestana ? b.pestanas.includes(pestana) : b.clave === DESTINOS_NAV[destino].barra)) || null;
}

// ¿Se enseña este icono con este perfil? «Período» (I1), solo si el perfil tiene sexo femenino.
export const visibleCon = (icono, perfil) => !icono.soloMujer || !!(perfil && perfil.sexo === "mujer");

// Lo que hay para poner en el inicio, para `disposicion` (logica/inicio-disposicion.js).
export const catalogoDelInicio = (perfil) => ({ iconos: ICONOS, inicio: DE_SERIE.inicio, barra: DE_SERIE.barra, seVe: (clave) => visibleCon(ICONOS[clave], perfil) });

// Los iconos de una lista de claves que se ven con este perfil, cada uno con su clave y su etiqueta.
export const iconosDe = (claves, perfil) =>
  claves
    .map((clave) => ({ clave, ...ICONOS[clave], etiqueta: ICONOS[clave].etiqueta || tituloDe(ICONOS[clave].destino) }))
    .filter((icono) => visibleCon(icono, perfil));

// ¿Lleva candado? Solo cuando ya se sabe que no hay premium (`sabido`, usePremium): hasta que contesta el servidor no se pinta, o a quien paga le
// parpadearía. El candado avisa y no impide: la pantalla se abre y explica lo que hay.
export const conCandado = (icono, premium) => !!icono.premium && !!premium.sabido && !premium.active;

// Lo que lleva encima un icono, y lo que se dice de él en voz alta (`nombreHablado`, ui/inicio/icono.jsx). `avisos`: qué puntos rojos hay encendidos
// (`{ despensa }`).
export const marcasDe = (icono, { avisos, premium }) => ({ acceso: !!icono.acceso, aviso: !!avisos[icono.aviso], candado: conCandado(icono, premium) });
