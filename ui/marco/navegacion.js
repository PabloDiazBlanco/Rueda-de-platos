// ---------- ui/marco/navegacion.js ----------
// La descripción de la navegación, en un solo sitio: ninguna pantalla sabe a dónde se vuelve desde ella ni en qué barra está. Solo datos y
// consultas, sin JSX y sin importar nada de ui/ (este módulo se lee al cargarse, y la regla del cargador es no usar al cargar un módulo nada de
// otro archivo de ui/ que forme ciclo; ver CLAUDE.md, «Al escribir en `ui/`»). Las etiquetas son claves de logica/i18n.js. Las tablas:
// - `DESTINOS_NAV`: de cada pantalla (las claves de PANTALLAS, ui/pantallas.jsx), su título y dónde cae.
// - `BARRAS`: las pestañas de cada barra inferior (ui/marco/barra-inferior.jsx).
// - `AREAS` y `COMUNES`: lo que lista el menú lateral (ui/marco/menu-lateral.jsx), y el título de la cabecera en cada área.
//
// validacion/ (grupo «Navegación») comprueba que casan entre ellas y con PANTALLAS, para que no se quede atrás ninguna pantalla nueva.
import {
  Utensils, Dumbbell, PersonStanding, CalendarDays, ListChecks, Refrigerator, ChefHat, Apple, Package,
  Shuffle, Camera, PieChart, Scale, Activity, Ruler, Share2, Mail, FileText, Sparkles, Settings, User,
  ClipboardList, BookOpen, History, TrendingUp, Droplet, Moon,
} from "lucide-react";

// Donde abre la app, y lo que queda debajo de todo lo demás: con la flecha no se vuelve a ella, y un «atrás» más sale de la app.
export const BASE = "menu";

// De cada pantalla:
// - `titulo`: el de la flecha de la que se abra encima («← Rutinas»).
// - `padre`: de quién cuelga. Al abrirla desde el menú lateral o un aviso, su padre queda debajo: así la flecha sale siempre, sin que nadie
//   tenga que acordarse de ponerla.
// - `pestana`: las que no cuelgan de ninguna (las **raíces**) dicen qué pestaña resaltan. Las que cuelgan, la de su raíz. Sin ella, no hay barra.
export const DESTINOS_NAV = {
  "menus-root": { titulo: "barra.menus", pestana: "menus" },
  menu: { titulo: "drawer.menuCompleto", padre: "menus-root" },
  "menu-simple": { titulo: "drawer.menuSimple", padre: "menus-root" },
  despensa: { titulo: "barra.queTengo", pestana: "despensa" },
  "config-root": { titulo: "barra.misComidas", pestana: "comidas" },
  "macros-root": { titulo: "nav.macros", padre: "config-root" },
  proteina: { titulo: "categoria.proteina", padre: "macros-root" },
  carbo: { titulo: "categoria.carbo", padre: "macros-root" },
  verdura: { titulo: "categoria.verdura", padre: "macros-root" },
  grasa: { titulo: "categoria.grasa", padre: "macros-root" },
  "especiales-root": { titulo: "nav.comidasEspeciales", padre: "config-root" },
  desayuno: { titulo: "mealType.Desayuno", padre: "especiales-root" },
  media_manana: { titulo: "mealType.Media mañana", padre: "especiales-root" },
  merienda: { titulo: "mealType.Merienda", padre: "especiales-root" },
  cerrado: { titulo: "categoria.cerrado", padre: "especiales-root" },
  especial: { titulo: "categoria.especial", padre: "especiales-root" },
  combos: { titulo: "nav.combinaciones", padre: "config-root" },
  cocinar: { titulo: "nav.queCocino", padre: "config-root" },
  "reparto-comidas": { titulo: "perfilView.repartoComidas.titulo", padre: "config-root" },
  alimentos: { titulo: "nav.alimentos", pestana: "alimentos" },

  entreno: { titulo: "barra.entrenar", pestana: "entrenar" },
  "entreno-rutinas": { titulo: "barra.rutinas", pestana: "rutinas" },
  "entreno-rutina": { titulo: "pantalla.rutina", padre: "entreno-rutinas" },
  "entreno-ejercicios": { titulo: "barra.ejercicios", pestana: "ejercicios" },
  "entreno-ejercicio": { titulo: "pantalla.ejercicio", padre: "entreno-ejercicios" },
  "entreno-historial": { titulo: "barra.historial", pestana: "historial" },
  "entreno-sesion": { titulo: "pantalla.entreno", padre: "entreno-historial" },
  "entreno-progreso": { titulo: "barra.progreso", pestana: "progreso" },

  "perfil-peso": { titulo: "barra.peso", pestana: "peso" },
  // Medidas no tiene pestaña (hoy es «próximamente»), pero resalta la de Peso, que es donde estaba antes.
  "perfil-medidas": { titulo: "perfilRoot.medidasCorporales", pestana: "peso" },
  "actividad-diaria": { titulo: "barra.actividad", pestana: "actividad" },
  "cuerpo-sueno": { titulo: "barra.sueno", pestana: "sueno" },
  "perfil-resumen": { titulo: "barra.resumen", pestana: "resumen" },
  "cuerpo-informes": { titulo: "barra.informes", pestana: "informes" },
  "cuerpo-constructor": { titulo: "pantalla.constructor", padre: "cuerpo-informes" },
  "cuerpo-periodo": { titulo: "barra.periodo", pestana: "periodo" },

  // La zona común: raíces sin pestaña.
  compartir: { titulo: "drawer.compartir" },
  feedback: { titulo: "drawer.feedback" },
  "perfil-documentos": { titulo: "perfilRoot.documentos" },
  "perfil-premium": { titulo: "perfilRoot.premium" },
  ajustes: { titulo: "drawer.ajustes" },
  "perfil-datos": { titulo: "tab.perfil" },
};

// Las pestañas de cada barra, en orden (máximo cinco). `soloMujer` y `ocultaConPeriodo`: ver `visibleCon`.
export const BARRAS = [
  {
    clave: "fooddraft", etiqueta: "area.fooddraft",
    pestanas: [
      { clave: "menus", destino: "menus-root", etiqueta: "barra.menus", icono: CalendarDays },
      { clave: "despensa", destino: "despensa", etiqueta: "barra.queTengo", icono: Refrigerator },
      { clave: "comidas", destino: "config-root", etiqueta: "barra.misComidas", icono: ChefHat },
      { clave: "alimentos", destino: "alimentos", etiqueta: "barra.alimentos", icono: Apple },
    ],
  },
  {
    // El entreno en curso no es ninguna pestaña: es una capa a pantalla completa (ui/entreno/sesion.jsx) que se abre desde cualquier sitio con
    // la pastilla.
    clave: "entreno", etiqueta: "fitdraft.area",
    pestanas: [
      { clave: "entrenar", destino: "entreno", etiqueta: "barra.entrenar", icono: Dumbbell },
      { clave: "rutinas", destino: "entreno-rutinas", etiqueta: "barra.rutinas", icono: ClipboardList },
      { clave: "ejercicios", destino: "entreno-ejercicios", etiqueta: "barra.ejercicios", icono: BookOpen },
      { clave: "historial", destino: "entreno-historial", etiqueta: "barra.historial", icono: History },
      { clave: "progreso", destino: "entreno-progreso", etiqueta: "barra.progreso", icono: TrendingUp },
    ],
  },
  {
    clave: "cuerpo", etiqueta: "area.cuerpo",
    pestanas: [
      { clave: "peso", destino: "perfil-peso", etiqueta: "barra.peso", icono: Scale },
      { clave: "actividad", destino: "actividad-diaria", etiqueta: "barra.actividad", icono: Activity },
      { clave: "sueno", destino: "cuerpo-sueno", etiqueta: "barra.sueno", icono: Moon },
      // Con Período serían seis pestañas, y en un móvil de 375 px el nombre de la activa ya no se lee entero («Resú…»): entonces Resúmenes sale
      // de la barra (decisión de Pablo, 27-oct-2026) y queda en el menú lateral.
      { clave: "resumen", destino: "perfil-resumen", etiqueta: "barra.resumen", icono: PieChart, ocultaConPeriodo: true },
      { clave: "informes", destino: "cuerpo-informes", etiqueta: "barra.informes", icono: Sparkles },
      { clave: "periodo", destino: "cuerpo-periodo", etiqueta: "barra.periodo", icono: Droplet, soloMujer: true },
    ],
  },
];

// Las áreas del menú lateral, con todas sus funciones en `menu`. La `clave` es la de su barra. `titulo` es el grande de la cabecera y `rotulo`,
// el pequeño: «FoodDraft» salvo en el área de entreno, que desde el 26-oct-2026 se llama FitDraft.
export const AREAS = [
  {
    clave: "fooddraft", etiqueta: "area.fooddraft", titulo: "header.tuRecetario", icono: Utensils,
    menu: [
      { destino: "menu", etiqueta: "drawer.menuCompleto", icono: CalendarDays },
      { destino: "menu-simple", etiqueta: "drawer.menuSimple", icono: ListChecks },
      { destino: "despensa", etiqueta: "drawer.queTengo", icono: Refrigerator },
      { destino: "config-root", etiqueta: "drawer.configuracionComidas", icono: ChefHat },
      { destino: "macros-root", etiqueta: "nav.macros", icono: Utensils },
      { destino: "especiales-root", etiqueta: "nav.comidasEspeciales", icono: Package },
      { destino: "combos", etiqueta: "nav.combinaciones", icono: Shuffle },
      { destino: "alimentos", etiqueta: "nav.alimentos", icono: Apple },
      { destino: "cocinar", etiqueta: "nav.queCocino", icono: Camera },
      { destino: "reparto-comidas", etiqueta: "perfilView.repartoComidas.titulo", icono: PieChart },
    ],
  },
  {
    // La clave interna sigue siendo "entreno": la usan la última pantalla recordada y las pruebas. Sus ajustes son una sección de Ajustes.
    clave: "entreno", etiqueta: "fitdraft.area", titulo: "header.tuEntreno", rotulo: "FitDraft", icono: Dumbbell,
    menu: [
      { destino: "entreno", etiqueta: "barra.entrenar", icono: Dumbbell },
      { destino: "entreno-rutinas", etiqueta: "barra.rutinas", icono: ClipboardList },
      { destino: "entreno-ejercicios", etiqueta: "barra.ejercicios", icono: BookOpen },
      { destino: "entreno-historial", etiqueta: "barra.historial", icono: History },
      { destino: "entreno-progreso", etiqueta: "barra.progreso", icono: TrendingUp },
    ],
  },
  {
    // El peso, las medidas y la actividad diaria los usan por igual la nutrición (objetivos de calorías) y el entreno, así que tienen área propia.
    clave: "cuerpo", etiqueta: "area.cuerpo", titulo: "header.tuCuerpo", icono: PersonStanding,
    menu: [
      { destino: "perfil-peso", etiqueta: "drawer.registroPeso", icono: Scale },
      { destino: "perfil-medidas", etiqueta: "perfilRoot.medidasCorporales", icono: Ruler },
      { destino: "actividad-diaria", etiqueta: "drawer.actividadDiaria", icono: Activity },
      { destino: "cuerpo-sueno", etiqueta: "cuerpo.sueno.menu", icono: Moon },
      { destino: "perfil-resumen", etiqueta: "perfilRoot.resumenMensual", icono: PieChart },
      { destino: "cuerpo-informes", etiqueta: "barra.informes", icono: Sparkles },
      { destino: "cuerpo-periodo", etiqueta: "barra.periodo", icono: Droplet, soloMujer: true },
    ],
  },
];

// Zona común: abajo en el menú lateral, sin barra inferior. Premium cambia de etiqueta según si ya
// se tiene (`etiquetaPremium`) o no.
export const COMUNES = [
  { destino: "compartir", etiqueta: "drawer.compartir", icono: Share2 },
  { destino: "feedback", etiqueta: "drawer.feedback", icono: Mail },
  { destino: "perfil-documentos", etiqueta: "perfilRoot.documentos", icono: FileText },
  { destino: "perfil-premium", etiqueta: "perfilRoot.hazteremium", etiquetaPremium: "perfilRoot.premium", icono: Sparkles, color: "var(--mustard-dark)" },
  { destino: "ajustes", etiqueta: "drawer.ajustes", icono: Settings },
  { destino: "perfil-datos", etiqueta: "tab.perfil", icono: User },
];

// Título de la cabecera en la zona común (las áreas llevan el suyo en `titulo`).
export const TITULO_COMUN = "header.tuCuenta";

// ---------- Consultas ----------

// De quién cuelga una pantalla, de la raíz a su padre: ["config-root", "macros-root"] para Proteínas; [] para una raíz.
export function antepasadosDe(destino) {
  const { padre } = DESTINOS_NAV[destino];
  return padre ? [...antepasadosDe(padre), padre] : [];
}

export const tituloDe = (destino) => DESTINOS_NAV[destino].titulo;

// La pestaña que se resalta: la suya si es una raíz o, si cuelga de otra, la de su raíz. null en la zona común.
export const pestanaDe = (destino) => DESTINOS_NAV[antepasadosDe(destino)[0] || destino].pestana || null;

// La clave de la barra (y del área) en la que está una pantalla. null en la zona común, que no tiene.
export function barraDe(destino) {
  const pestana = pestanaDe(destino);
  const barra = BARRAS.find((b) => b.pestanas.some((p) => p.clave === pestana));
  return barra ? barra.clave : null;
}

export const barraPorClave = (clave) => BARRAS.find((b) => b.clave === clave);
export const areaPorClave = (clave) => AREAS.find((a) => a.clave === clave);

// ¿Se enseña esta pestaña o entrada del menú con este perfil? «Período» (I1) sale si el perfil tiene sexo
// femenino, y entonces la pestaña Resúmenes se quita para que quepan (`ocultaConPeriodo`). La barra inferior y
// el menú lateral filtran con esto.
export function visibleCon(item, perfil) {
  const mujer = !!(perfil && perfil.sexo === "mujer");
  return (!item.soloMujer || mujer) && (!item.ocultaConPeriodo || !mujer);
}
