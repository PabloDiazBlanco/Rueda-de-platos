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
  Shuffle, Camera, PieChart, Scale, Footprints, ShoppingCart, Mail, Sparkles, Settings, User,
  ClipboardList, BookOpen, History, TrendingUp, Droplet, Moon, Wrench,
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
  compra: { titulo: "barra.compra", pestana: "compra" },
  "compra-limpieza": { titulo: "listaCompra.limpieza", padre: "compra" },
  despensa: { titulo: "barra.queTengo", pestana: "despensa" },
  "config-root": { titulo: "barra.platos", pestana: "platos" },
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
  // Estas dos son raíces, porque también se abren sueltas, pero no tienen pestaña: resaltan la de Platos, donde están sus tarjetas.
  combos: { titulo: "nav.combinaciones", pestana: "platos" },
  cocinar: { titulo: "nav.queCocino", pestana: "platos" },
  alimentos: { titulo: "barra.catalogo", pestana: "catalogo" },

  entreno: { titulo: "barra.entrenar", pestana: "entrenar" },
  "entreno-rutinas": { titulo: "barra.rutinas", pestana: "rutinas" },
  "entreno-rutina": { titulo: "pantalla.rutina", padre: "entreno-rutinas" },
  "entreno-ejercicios": { titulo: "barra.ejercicios", pestana: "ejercicios" },
  "entreno-ejercicio": { titulo: "pantalla.ejercicio", padre: "entreno-ejercicios" },
  "entreno-historial": { titulo: "barra.historial", pestana: "historial" },
  "entreno-sesion": { titulo: "pantalla.entreno", padre: "entreno-historial" },
  "entreno-progreso": { titulo: "barra.progreso", pestana: "progreso" },

  "perfil-peso": { titulo: "barra.peso", pestana: "peso" },
  "cuerpo-sueno": { titulo: "barra.sueno", pestana: "sueno" },
  "cuerpo-pasos": { titulo: "barra.pasos", pestana: "pasos" },
  "cuerpo-periodo": { titulo: "barra.periodo", pestana: "periodo" },

  informes: { titulo: "barra.informes", pestana: "informes" },
  "informes-nutricion": { titulo: "cuerpo.resumen.nutricion", padre: "informes" },
  "informes-entreno": { titulo: "cuerpo.resumen.entreno", padre: "informes" },
  "cuerpo-informes": { titulo: "barra.cruzados", pestana: "cruzados" },
  "cuerpo-constructor": { titulo: "barra.constructor", pestana: "constructor" },

  // La zona común: raíces sin pestaña, y lo que cuelga de ellas.
  perfil: { titulo: "tab.perfil" },
  "perfil-datos": { titulo: "pantalla.tusDatos", padre: "perfil" },
  "actividad-diaria": { titulo: "pantalla.objetivoActividad", padre: "perfil" },
  "perfil-objetivos": { titulo: "pantalla.tusObjetivos", padre: "perfil" },
  "reparto-comidas": { titulo: "perfilView.repartoComidas.titulo", padre: "perfil" },
  "perfil-etapas": { titulo: "etapas.titulo", padre: "perfil" },
  "perfil-premium": { titulo: "perfilRoot.premium" },
  ajustes: { titulo: "drawer.ajustes" },
  feedback: { titulo: "pantalla.ayuda" },
  compartir: { titulo: "pantalla.compartir", padre: "feedback" },
};

// Las pestañas de cada barra, en orden (máximo cinco). `soloMujer`: ver `visibleCon`.
export const BARRAS = [
  {
    clave: "fooddraft", etiqueta: "area.fooddraft",
    pestanas: [
      { clave: "menus", destino: "menus-root", etiqueta: "barra.menus", icono: CalendarDays },
      { clave: "compra", destino: "compra", etiqueta: "barra.compra", icono: ShoppingCart },
      { clave: "despensa", destino: "despensa", etiqueta: "barra.queTengo", icono: Refrigerator },
      { clave: "platos", destino: "config-root", etiqueta: "barra.platos", icono: ChefHat },
      { clave: "catalogo", destino: "alimentos", etiqueta: "barra.catalogo", icono: Apple },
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
      { clave: "sueno", destino: "cuerpo-sueno", etiqueta: "barra.sueno", icono: Moon },
      { clave: "pasos", destino: "cuerpo-pasos", etiqueta: "barra.pasos", icono: Footprints },
      { clave: "periodo", destino: "cuerpo-periodo", etiqueta: "barra.periodo", icono: Droplet, soloMujer: true },
    ],
  },
  {
    clave: "informes", etiqueta: "barra.informes",
    pestanas: [
      { clave: "informes", destino: "informes", etiqueta: "barra.informes", icono: PieChart },
      { clave: "cruzados", destino: "cuerpo-informes", etiqueta: "barra.cruzados", icono: Sparkles },
      { clave: "constructor", destino: "cuerpo-constructor", etiqueta: "barra.constructor", icono: Wrench },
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
      { destino: "compra", etiqueta: "barra.compra", icono: ShoppingCart },
      { destino: "despensa", etiqueta: "drawer.queTengo", icono: Refrigerator },
      { destino: "config-root", etiqueta: "barra.platos", icono: ChefHat },
      { destino: "macros-root", etiqueta: "nav.macros", icono: Utensils },
      { destino: "especiales-root", etiqueta: "nav.comidasEspeciales", icono: Package },
      { destino: "combos", etiqueta: "nav.combinaciones", icono: Shuffle },
      { destino: "alimentos", etiqueta: "barra.catalogo", icono: Apple },
      { destino: "cocinar", etiqueta: "nav.queCocino", icono: Camera },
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
    clave: "cuerpo", etiqueta: "area.cuerpo", titulo: "header.tuCuerpo", icono: PersonStanding,
    menu: [
      { destino: "perfil-peso", etiqueta: "drawer.registroPeso", icono: Scale },
      { destino: "cuerpo-sueno", etiqueta: "cuerpo.sueno.menu", icono: Moon },
      { destino: "cuerpo-pasos", etiqueta: "barra.pasos", icono: Footprints },
      { destino: "cuerpo-periodo", etiqueta: "barra.periodo", icono: Droplet, soloMujer: true },
    ],
  },
  {
    // Su propia pantalla no está en `menu`: es a la que lleva el nombre del área, que se llama igual.
    clave: "informes", etiqueta: "barra.informes", titulo: "barra.informes", icono: PieChart,
    menu: [
      { destino: "informes-nutricion", etiqueta: "cuerpo.resumen.nutricion", icono: Utensils },
      { destino: "informes-entreno", etiqueta: "cuerpo.resumen.entreno", icono: Dumbbell },
      { destino: "cuerpo-informes", etiqueta: "barra.cruzados", icono: Sparkles },
      { destino: "cuerpo-constructor", etiqueta: "barra.constructor", icono: Wrench },
    ],
  },
];

// Zona común: abajo en el menú lateral, sin barra inferior. Premium cambia de etiqueta según si ya
// se tiene (`etiquetaPremium`) o no.
export const COMUNES = [
  { destino: "feedback", etiqueta: "pantalla.ayuda", icono: Mail },
  { destino: "perfil-premium", etiqueta: "perfilRoot.hazteremium", etiquetaPremium: "perfilRoot.premium", icono: Sparkles, color: "var(--mustard-dark)" },
  { destino: "ajustes", etiqueta: "drawer.ajustes", icono: Settings },
  { destino: "perfil", etiqueta: "tab.perfil", icono: User },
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

// ¿Se enseña esta pestaña o entrada del menú con este perfil? «Período» (I1), solo si el perfil tiene sexo femenino. La barra inferior y el menú
// lateral filtran con esto.
export const visibleCon = (item, perfil) => !item.soloMujer || !!(perfil && perfil.sexo === "mujer");
