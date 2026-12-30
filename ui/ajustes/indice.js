// ---------- ui/ajustes/indice.js ----------
// Lo que encuentra el buscador de Ajustes: cada ajuste, en qué apartado está y cómo se llama, y el avatar. Las otras palabras con las que se le busca están en
// los textos, `ajustes.buscar.<clave>`. Sin JSX, para que validacion/ (grupo «Ajustes») compruebe que cada uno sale de verdad en su apartado, con
// ese nombre, y que ninguna fila se queda fuera.
import { t, IDIOMAS_DISPONIBLES } from "i18n";
import { antepasadosDe, tituloDe } from "../marco/navegacion.js";

// Por su clave, que es la que lleva su fila (`ajuste`, ui/ajustes/filas.jsx), y en el orden de las pantallas:
// - `en`: su apartado (`DESTINOS_NAV`). `textoKey`: su nombre.
// - `solo`: no está siempre: sale con lo que diga `hay` (`indiceEn`).
export const AJUSTES = {
  idioma: { en: "ajustes-idioma", textoKey: "ajustes.idioma" },

  "ordenar-iconos": { en: "ajustes-inicio", textoKey: "ajustes.inicio.ordenar" },
  ventana: { en: "ajustes-inicio", textoKey: "ajustes.inicio.ventana" },
  acceso: { en: "ajustes-inicio", textoKey: "ajustes.inicio.acceso" },
  "volver-al-principio": { en: "ajustes-inicio", textoKey: "ajustes.inicio.volver" },
  fondo: { en: "ajustes-fondo", textoKey: "ajustes.fondo" },
  dibujos: { en: "ajustes-fondo", textoKey: "ajustes.fondo.dibujos" },

  pesaje: { en: "ajustes-notificaciones", textoKey: "perfil.notificaciones.label" },
  descongelar: { en: "ajustes-notificaciones", textoKey: "ajustes.descongelar.label" },
  "recibir-aqui": { en: "ajustes-notificaciones", textoKey: "ajustes.esteAparato.recibirAqui", solo: "avisosSinLlegar" },

  peso: { en: "ajustes-fitdraft", textoKey: "entreno.ajustes.peso" },
  distancia: { en: "ajustes-fitdraft", textoKey: "entreno.ajustes.distancia" },
  semana: { en: "ajustes-fitdraft", textoKey: "entreno.ajustes.inicioSemana" },
  rellenar: { en: "ajustes-fitdraft", textoKey: "entreno.ajustes.precargar" },
  esfuerzo: { en: "ajustes-fitdraft", textoKey: "entreno.ajustes.esfuerzo" },
  "entre-series": { en: "ajustes-fitdraft", textoKey: "entreno.ajustes.descansoNormal" },
  "tras-calentar": { en: "ajustes-fitdraft", textoKey: "entreno.ajustes.descansoCalentamiento" },
  sonido: { en: "ajustes-fitdraft", textoKey: "entreno.ajustes.sonido" },
  vibracion: { en: "ajustes-fitdraft", textoKey: "entreno.ajustes.vibracion" },
  paseo: { en: "ajustes-fitdraft", textoKey: "fitdraft.ajustes.paseo" },
  gimnasio: { en: "ajustes-fitdraft", textoKey: "entreno.gimnasio.habitual" },
  importar: { en: "ajustes-fitdraft", textoKey: "entreno.importar.boton" },
  recalcular: { en: "ajustes-fitdraft", textoKey: "entreno.ajustes.reconstruir" },

  politica: { en: "ajustes-privacidad", textoKey: "login.privacidad" },
  terminos: { en: "ajustes-privacidad", textoKey: "login.terminos" },
  salud: { en: "ajustes-privacidad", textoKey: "ajustes.privacidad.retirar" },
  periodo: { en: "ajustes-privacidad", textoKey: "barra.periodo", solo: "periodo" },
  descargar: { en: "ajustes-privacidad", textoKey: "perfilRoot.descargarDatos" },

  librerias: { en: "ajustes-licencias", textoKey: "cuerpo.licencias.librerias" },
  mapa: { en: "ajustes-licencias", textoKey: "cuerpo.licencias.mapaTitulo" },

  cuestionario: { en: "ajustes-cuenta", textoKey: "ajustes.repetirCuestionario.titulo" },
  "cerrar-sesion": { en: "ajustes-cuenta", textoKey: "cerrarSesion.boton" },
  "eliminar-cuenta": { en: "ajustes-cuenta", textoKey: "perfilView.eliminarCuenta.boton" },
};

// Cómo se llama cada apartado en su fila de la portada. Casi siempre, como la pantalla.
const FILAS = { "ajustes-privacidad": "ajustes.filaPrivacidad", "ajustes-licencias": "ajustes.filaLicencias" };
export const filaDe = (idioma, destino) => t(idioma, FILAS[destino] || tituloDe(destino));

// Por dónde se llega a un apartado desde la portada, con él al final: Pantalla de inicio y Fondo. La portada no va: está en todos, y buscar «ajustes»
// los encontraría todos.
const camino = (destino) => [...antepasadosDe(destino).slice(1), destino];

// Todo lo demás con lo que se encuentra un ajuste: lo que dicen las filas por las que se llega a su apartado, sus otras palabras y, el idioma, también
// por el nombre de cada uno en su propia lengua: quien tiene la app en uno que no entiende escribe «English» o «Euskara».
const otrasDe = (idioma, clave, destino) =>
  [...camino(destino).map((d) => filaDe(idioma, d)), t(idioma, "ajustes.buscar." + clave), ...(clave === "idioma" ? IDIOMAS_DISPONIBLES.map((i) => i.label) : [])].join(" ");

// El índice para `buscarPorPalabras` (logica/buscar-por-palabras.js), en un idioma. `hay`: `{ avisosSinLlegar, periodo }`.
export const indiceEn = (idioma, hay) =>
  Object.entries(AJUSTES)
    .filter(([, { solo }]) => !solo || hay[solo])
    .map(([clave, { en, textoKey }]) => ({
      clave, destino: en, etiqueta: t(idioma, textoKey), apartado: camino(en).map((d) => t(idioma, tituloDe(d))).join(" › "), otras: otrasDe(idioma, clave, en),
    }));

// Lo que encuentra el de Ajustes: además, el avatar. No es un ajuste, pero hasta la app de diciembre de 2026 se cambiaba aquí, y aquí volverá quien lo busque.
// Va delante, porque «muñeco» encuentra también el paseo por el gimnasio. El buscador de apps no lo necesita: ya tiene su icono.
export const loQueSeBusca = (idioma, hay) => [
  { clave: "avatar", destino: "avatar", etiqueta: t(idioma, "avatar.titulo"), apartado: t(idioma, "ajustes.tuPerfil"), otras: t(idioma, "buscar.avatar") },
  ...indiceEn(idioma, hay),
];
