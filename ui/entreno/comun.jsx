// ---------- ui/entreno/comun.jsx ----------
// Piezas y formatos que comparten las pantallas del módulo de entreno: números con la coma o el punto
// del idioma, duraciones, fechas cortas, el nombre de un ejercicio, y unos pocos componentes de
// presentación (tarjeta, botones, título de sección) con la estética de FoodDraft: papel y tarjetas con
// borde, sin sombras, una sola acción principal en verde sólido por pantalla (diseño, §7.1).
import React, { useEffect } from "react";
import { X, ArrowLeft } from "lucide-react";
import { t } from "i18n";
import { nombreEjercicio } from "entreno-nombres";
import { pesoAPantalla, distanciaAPantalla } from "entreno-calculo";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";
import { useBloqueoScroll } from "../comun/bloqueo-scroll.js";
import { useVentana } from "../comun/ventana.js";
import { LOCALES, soportado, localeDe, formatoNumero } from "../comun/numeros.js";

// ---------- Meses que enseña una pantalla ----------
// Desde R4 (S3b) el entreno va por el motor de sincronización: un mes se escucha (lo que se termina o se corrige en otro
// aparato aparece solo) mientras alguna pantalla lo usa (`entreno.usarMes`, ui/estado/entreno.js), y se suelta al salir.
// Esto lo hace por una pantalla que enseña unos meses concretos (Inicio, la vista del gimnasio, el resumen mensual de
// Peso): los usa mientras está montada y los suelta al desmontarse o al cambiar la lista. Con `entreno` nulo no hace nada.
export function useMesesDelEntreno(entreno, lista) {
  const clave = entreno ? [...new Set(lista || [])].sort().join(",") : "";
  useEffect(() => {
    const usos = clave ? clave.split(",").map((m) => entreno.usarMes(m)) : [];
    return () => usos.forEach((u) => u.soltar());
  // eslint-disable-next-line react-hooks/exhaustive-deps -- la clave resume la lista: solo se vuelve a pedir si cambian los meses
  }, [clave]);
}

// ---------- Capa a pantalla completa ----------
// Para lo que no cabe en un modal pequeño (elegir entre 80 ejercicios, crear uno, la sesión en curso):
// fija sobre todo, con su barra arriba (volver o cerrar y el título), el contenido desplazable y un pie
// opcional (el botón principal), y la pantalla de debajo inmóvil. `capa`: z-index (45 la sesión, como
// los paneles de la nevera; 50 lo que se abre encima de ella, como los modales). `soloVer` y `hayCambios`, como en
// `ModalShell` (ui/comun/ventana.js). `verde`: con la cabecera de las pantallas (ui/marco/cabecera.jsx), para la que es un paso entero y no algo que se
// abre un momento («Terminar»).
const BARRA_CAPA = { gap: 8, padding: "10px", borderBottom: "1px solid var(--line)", background: "var(--paper)", minHeight: 56 };
const BARRA_VERDE = { gap: 11, padding: "calc(12px + env(safe-area-inset-top)) 10px 14px 18px", borderRadius: "0 0 26px 26px", background: "var(--green-dark)", color: "#fff", minHeight: 76 };
const UNA_LINEA = { textOverflow: "ellipsis", whiteSpace: "nowrap" };
const DOS_LINEAS = { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, lineHeight: 1.2, overflowWrap: "anywhere" }; // en una, un nombre largo se comería el «, hecho»
export function CapaCompleta({ titulo, onCerrar, icono = "cerrar", pie, capa = 50, accionesTitulo, children, idioma, soloVer, hayCambios, verde }) {
  const ventana = useVentana(onCerrar, { soloVer, hayCambios });
  useBloqueoScroll();
  const Icono = icono === "volver" ? ArrowLeft : X;
  return (
    <div
      {...ventana}
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      style={{ position: "fixed", inset: 0, zIndex: capa, background: "var(--paper)", display: "flex", flexDirection: "column" }}
    >
      <div style={{ display: "flex", alignItems: "center", flexShrink: 0, boxSizing: "border-box", ...(verde ? BARRA_VERDE : BARRA_CAPA) }}>
        <button
          onClick={onCerrar}
          aria-label={t(idioma, icono === "volver" ? "entreno.comun.volver" : "common.cerrar")}
          style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", background: verde ? "rgba(255,255,255,0.14)" : "none", border: "none", borderRadius: "50%", cursor: "pointer", color: verde ? "#fff" : "var(--ink)", flexShrink: 0 }}
        >
          <Icono size={20} />
        </button>
        <h2 style={{ flex: 1, minWidth: 0, margin: 0, fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: verde ? 23 : 19, color: verde ? "#fff" : "var(--green-dark)", overflow: "hidden", ...(verde ? DOS_LINEAS : UNA_LINEA) }}>
          {titulo}
        </h2>
        {accionesTitulo}
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", WebkitOverflowScrolling: "touch" }}>
        <div style={{ maxWidth: 560, margin: "0 auto", padding: "14px 14px 24px" }}>{children}</div>
      </div>
      {pie && (
        <div style={{ borderTop: "1px solid var(--line)", background: "var(--card)", padding: "10px 14px calc(10px + env(safe-area-inset-bottom))" }}>
          <div style={{ maxWidth: 560, margin: "0 auto" }}>{pie}</div>
        </div>
      )}
    </div>
  );
}

// Nombres de meses y días (lunes primero) para cuando el navegador no los tiene (`soportado`, ui/comun/numeros.js).
const MESES = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  ca: ["gener", "febrer", "març", "abril", "maig", "juny", "juliol", "agost", "setembre", "octubre", "novembre", "desembre"],
  gl: ["xaneiro", "febreiro", "marzo", "abril", "maio", "xuño", "xullo", "agosto", "setembro", "outubro", "novembro", "decembro"],
  eu: ["urtarrila", "otsaila", "martxoa", "apirila", "maiatza", "ekaina", "uztaila", "abuztua", "iraila", "urria", "azaroa", "abendua"],
};
const MESES_CORTOS = {
  es: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  ca: ["gen.", "febr.", "març", "abr.", "maig", "juny", "jul.", "ag.", "set.", "oct.", "nov.", "des."],
  gl: ["xan.", "feb.", "mar.", "abr.", "mai.", "xuñ.", "xul.", "ago.", "set.", "out.", "nov.", "dec."],
  eu: ["urt.", "ots.", "mar.", "api.", "mai.", "eka.", "uzt.", "abu.", "ira.", "urr.", "aza.", "abe."],
};
// Iniciales de los días de la semana, empezando en lunes (para el calendario del historial).
export const DIAS_CORTOS = {
  es: ["L", "M", "X", "J", "V", "S", "D"],
  en: ["M", "T", "W", "T", "F", "S", "S"],
  ca: ["Dl", "Dt", "Dc", "Dj", "Dv", "Ds", "Dg"],
  gl: ["L", "M", "M", "X", "V", "S", "D"],
  eu: ["Al", "Ar", "Az", "Og", "Or", "Lr", "Ig"],
};
const dos = (n) => String(n).padStart(2, "0");

export function prefiereMenosMovimiento() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {
    return false;
  }
}

// Los números y los formatos del idioma viven en ui/comun/numeros.js; se reexportan para las pantallas del entreno.
export { localeDe, formatoNumero };

// ---------- Unidades ----------
// Las conversiones viven en logica/entreno-calculo.js (con sus pruebas); aquí se reexportan para las
// pantallas.
export { KG_POR_LB, KM_POR_MI, pesoAPantalla, pesoDePantalla, distanciaAPantalla, distanciaDePantalla } from "entreno-calculo";
// Peso con su unidad, para textos («61,3 kg», «135 lb»).
export function textoPeso(kg, ajustes, idioma) {
  const unidad = (ajustes && ajustes.unidadPeso) || "kg";
  return `${formatoNumero(pesoAPantalla(kg, unidad), idioma)} ${unidad}`;
}
// Los kilos movidos en un entreno, sin decimales: son miles, y los de «6.688,5 kg» no dicen nada.
export function textoVolumen(kg, ajustes, idioma) {
  const unidad = (ajustes && ajustes.unidadPeso) || "kg";
  return `${formatoNumero(pesoAPantalla(kg, unidad), idioma, 0)} ${unidad}`;
}
export function textoDistancia(km, ajustes, idioma) {
  const unidad = (ajustes && ajustes.unidadDistancia) || "km";
  return `${formatoNumero(distanciaAPantalla(km, unidad), idioma, 2)} ${unidad}`;
}

// ---------- Tiempo ----------
// Reloj «mm:ss» (o «h:mm:ss» pasada la hora): cronómetro y descanso.
export function reloj(segundos) {
  const s = Math.max(0, Math.round(segundos || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${String(m).padStart(2, "0")}:${ss}`;
}

// Duración legible: «52 min», «1 h 05 min».
export function duracionTexto(segundos, idioma) {
  const min = Math.round((segundos || 0) / 60);
  if (min < 60) return t(idioma, "entreno.comun.minutos", { n: min });
  return t(idioma, "entreno.comun.horasMinutos", { h: Math.floor(min / 60), m: String(min % 60).padStart(2, "0") });
}

// Fecha corta de una sesión: «hoy», «ayer» o «21 oct».
export function fechaCorta(inicio, idioma) {
  const d = new Date(inicio);
  const hoy = new Date();
  const mismoDia = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (mismoDia(d, hoy)) return t(idioma, "entreno.comun.hoy");
  const ayer = new Date(hoy);
  ayer.setDate(hoy.getDate() - 1);
  if (mismoDia(d, ayer)) return t(idioma, "entreno.comun.ayer");
  return diaYMes(d, idioma, true);
}

// «24 oct» / «24 de octubre» (en euskera, «urr. 24» / «urriaren 24a»), con Intl si el navegador tiene el
// idioma y con las tablas de arriba si no.
export function diaYMes(d, idioma, corto) {
  const l = LOCALES[idioma] || "es-ES";
  if (soportado(l)) return new Intl.DateTimeFormat(l, { day: "numeric", month: corto ? "short" : "long" }).format(d);
  const tabla = (corto ? MESES_CORTOS : MESES)[idioma] || MESES.es;
  const mes = tabla[d.getMonth()];
  if (idioma === "eu") return corto ? `${mes} ${d.getDate()}` : `${mes}ren ${d.getDate()}a`;
  if (idioma === "en") return `${d.getDate()} ${mes}`;
  if (corto) return `${d.getDate()} ${mes}`;
  // En catalán, «d’» delante de vocal (24 d’octubre, 3 d’abril).
  return idioma === "ca" && /^[aeiou]/.test(mes) ? `${d.getDate()} d’${mes}` : `${d.getDate()} de ${mes}`;
}

export function fechaLarga(inicio, idioma) {
  const d = new Date(inicio);
  const l = LOCALES[idioma] || "es-ES";
  if (soportado(l)) return new Intl.DateTimeFormat(l, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(d);
  return `${diaYMes(d, idioma, false)}, ${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

// Un día sin hora: «sábado, 24 de octubre» (o «urriaren 24a» sin datos del idioma).
export function fechaDia(fecha, idioma) {
  const d = new Date(fecha);
  const l = LOCALES[idioma] || "es-ES";
  if (soportado(l)) return new Intl.DateTimeFormat(l, { weekday: "long", day: "numeric", month: "long" }).format(d);
  return diaYMes(d, idioma, false);
}

export function nombreMes(mesISO, idioma) {
  const [a, m] = mesISO.split("-").map(Number);
  const l = LOCALES[idioma] || "es-ES";
  let texto;
  if (soportado(l)) texto = new Intl.DateTimeFormat(l, { month: "long", year: "numeric" }).format(new Date(a, m - 1, 15));
  else if (idioma === "eu") texto = `${a}ko ${MESES.eu[m - 1]}`;
  else texto = `${(MESES[idioma] || MESES.es)[m - 1]} ${a}`;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// Nombre que ve el usuario de un ejercicio (por id u objeto), con los propios por su nombre.
export function nombreDe(entreno, id, idioma) {
  const e = entreno.ejercicioDe(id);
  return nombreEjercicio(e || id, idioma);
}

// ---------- Presentación ----------
// Los botones y la hoja que sube son de toda la app (ui/comun/); se reexportan para las pantallas del entreno.
export { BotonPrincipal, BotonSecundario, BotonTexto } from "../comun/botones.jsx";
export { HojaInferior, OpcionHoja } from "../comun/hoja.jsx";

export function Tarjeta({ children, style, onClick, ...resto }) {
  const Etiqueta = onClick ? "button" : "div";
  return (
    <Etiqueta
      onClick={onClick}
      {...resto}
      style={{
        display: "block", width: "100%", textAlign: "left", boxSizing: "border-box",
        background: "var(--card)", border: "1px solid var(--line)", borderRadius: 10, padding: "12px 14px",
        fontFamily: FUENTE_TEXTO, color: "var(--ink)", cursor: onClick ? "pointer" : "default", ...style,
      }}
    >
      {children}
    </Etiqueta>
  );
}

export function TituloSeccion({ children, accion }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", margin: "22px 0 10px" }}>
      <h2 style={{ margin: 0, fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 19, color: "var(--green-dark)" }}>{children}</h2>
      {accion}
    </div>
  );
}

export function TextoSuave({ children, style }) {
  return <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 13, color: "var(--ink-soft)", lineHeight: 1.5, ...style }}>{children}</div>;
}

// Chip de filtro o de opción (músculo, equipo, unidad...).
export function Chip({ activo, children, onClick, ...resto }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={!!activo}
      {...resto}
      style={{
        flexShrink: 0, minHeight: 34, padding: "6px 12px", borderRadius: 999, cursor: "pointer",
        border: `1px solid ${activo ? "var(--green)" : "var(--line)"}`,
        background: activo ? "var(--green-soft)" : "var(--card)", color: activo ? "var(--green-dark)" : "var(--ink)",
        fontFamily: FUENTE_TEXTO, fontSize: 12.5, fontWeight: activo ? 700 : 500, whiteSpace: "nowrap",
      }}
    >
      {children}
    </button>
  );
}
