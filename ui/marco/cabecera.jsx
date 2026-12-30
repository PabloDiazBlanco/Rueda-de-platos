// ---------- ui/marco/cabecera.jsx ----------
// El marco común de la app: Shell (variables de color, tipografía y estilos de impresión), la
// cabecera y el indicador de guardado.
import React, { useEffect, useRef } from "react";
import { Check, CloudOff } from "lucide-react";
import { t } from "i18n";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";
import { useSinImpulso } from "../comun/deslizar.js";
import { useHoy } from "../comun/hoy.js";
import { diaDeHoy } from "../menu/selector-dia.jsx";
import { DibujoCasita } from "../inicio/dibujos.jsx";
import { laPaginaEstaQuieta } from "../inicio/medida.js";

// `fondo`: lo que se ve detrás de todo, si no es el papel de siempre (los del inicio, ui/inicio/fondos.js). `enInicio`: el inicio mide justo lo que se ve,
// en columna (la cabecera, los iconos y el pie), y no se desplaza (ui/inicio/medida.js).
export function Shell({ fondo = "var(--paper)", enInicio, children }) {
  const caja = useRef(null);
  useSinImpulso(caja, enInicio ? laPaginaEstaQuieta : null);
  return (
    <div
      ref={caja}
      className={enInicio ? "marco marco-inicio" : "marco"}
      style={{
        "--paper": "#f1ede0",
        "--card": "#fffdf7",
        "--ink": "#2b2b26",
        "--ink-soft": "#6b6a5e",
        "--line": "#ddd6bf",
        "--green": "#2f6b4f",
        "--green-dark": "#1f4d38",
        "--green-soft": "#e6efe6",
        "--mustard": "#d9a441",
        "--mustard-dark": "#a9721f",
        "--mustard-soft": "#f7ecd6",
        "--rust": "#9c4a2b",
        "--rust-soft": "#f3e2d8",
        "--coffee": "#6b4423",
        "--coffee-soft": "#efe3d6",
        "--berry": "#8a3b5e",
        "--berry-soft": "#f3e0ea",
        "--olive": "#7a7a1f",
        "--olive-soft": "#f0eed6",
        "--citrus": "#c2662d",
        "--citrus-soft": "#f5e2d3",
        // Colores de los macros, en un solo sitio para todo lo que pinte proteína, grasa e hidratos (el
        // anillo y las barras del menú, las pastillas P/G/C del menú, del detalle de una comida y del
        // catálogo). Criterio de gráficas de la parte estética (26-oct-2026): cada color significa una
        // sola cosa en toda la app —verde, lo tuyo; mostaza, el objetivo o la referencia; óxido, fuera de
        // rango—, así que la grasa, que hasta entonces era mostaza, pasa a oliva y el mostaza queda libre
        // para «objetivo». `-texto` es el color de la letra de las pastillas y `-suave`, su fondo.
        "--macro-prot": "var(--green)",
        "--macro-prot-texto": "var(--green-dark)",
        "--macro-prot-suave": "var(--green-soft)",
        "--macro-grasa": "var(--olive)",
        "--macro-grasa-texto": "var(--olive)",
        "--macro-grasa-suave": "var(--olive-soft)",
        "--macro-carb": "var(--coffee)",
        "--macro-carb-texto": "var(--coffee)",
        "--macro-carb-suave": "var(--coffee-soft)",
        // El borde de lo que flota sobre un dibujo o sobre la pantalla: las barras de abajo y los botones del gimnasio.
        "--borde-flotante": "rgba(31,77,56,0.14)",
        background: fondo,
        fontFamily: FUENTE_TITULOS,
        color: "var(--ink)",
      }}
    >
      <style>{`
        * { box-sizing: border-box; }
        button { font-family: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
        input, select { font-family: ${FUENTE_TEXTO}; font-size: 16px; }
        /* Lo que se trae a la vista (scrollIntoView, un campo al enfocarlo) no queda detrás de la cabecera fija, que en un móvil con muesca es más alta.
           118 px es lo más que mide sin ella: a 320 px, con el «?» al lado, un título en dos líneas y «Se guardará al volver la conexión» en otras dos. */
        html { scroll-padding-top: calc(118px + env(safe-area-inset-top)); }
        ::selection { background: var(--mustard); color: white; }
        .marco { min-height: 100vh; }
        /* Lo que se ve de verdad, con la barra de direcciones o sin ella. Donde no se conoce esa medida se queda la de arriba. */
        .marco-inicio { display: flex; flex-direction: column; min-height: 100dvh; }
        /* Y la página, lo que mida él: los 100vh que piden estos tres en index.html son más de lo que se ve, y dejarían deslizarla (ui/inicio/medida.js). */
        html.en-el-inicio, html.en-el-inicio body, html.en-el-inicio #root { min-height: 0; }
        /* Solo donde se sabe lo que se ve de verdad: si no, el pie podría quedar escondido, y habrá que poder llegar a él. */
        @supports (height: 100dvh) {
          html.inicio-quieto { overflow: hidden; }
          /* Un dedo a lo alto no desplaza nada: abre el buscador de apps (ui/comun/deslizar.js). La pista de las ventanas se desplaza de lado por su cuenta, y
             lo que se desplaza no hereda esto de lo de fuera. */
          html.inicio-quieto:not(.ampliada) :is(.marco-inicio, .pista-inicio) { touch-action: pan-x pinch-zoom; }
        }
        /* Con esta regla, y con la de arriba, hace falta useSinImpulso: sin él, Chrome se come el toque de después de deslizar deprisa. */
        html:not(.ampliada) .franja-buscador { touch-action: pan-x pinch-zoom; }
        /* Lo que cada pantalla deja a los lados. */
        main { --margen: 22px; }
        @media (max-width: 480px) { main { --margen: 14px; } }
      `}</style>
      {children}
    </div>
  );
}

const botonRedondo = {
  flexShrink: 0, display: "grid", placeItems: "center", width: 44, height: 44, padding: 0, border: "none", borderRadius: "50%",
  background: "rgba(255,255,255,0.14)", color: "#fff", fontFamily: FUENTE_TEXTO, fontSize: 19, fontWeight: 700,
};

const botonListo = {
  flexShrink: 0, height: 44, padding: "0 17px", border: "none", borderRadius: 22, background: "var(--mustard)", color: "var(--ink)", fontFamily: FUENTE_TEXTO, fontSize: 14.5, fontWeight: 700,
};
const EN_UNA_LINEA = { whiteSpace: "nowrap", overflow: "hidden" };

// La cabecera de todas las pantallas: la casita para volver al inicio, el título de la pantalla y debajo cómo va el guardado. Se queda fija arriba:
// en una lista larga la casita quedaría lejos. En el inicio no hay casita y, delante del guardado, está el día.
// - `titulo`: la clave del título (`tituloDe`, ui/marco/navegacion.js). Es el único <h1>: ninguna pantalla repite el suyo por dentro.
// - `visita`: cambia con cada pantalla (`useNavegacion`). Entonces el foco va al título, para que un lector de pantalla diga dónde se está.
// - `onInicio`: la casita. Sin ella, es el inicio.
// - `explicacion`: si la pantalla tiene una (`useExplicacion`, ui/comun/explicaciones-vistas.js), el «?» que la trae de vuelta. La cabecera no se lo
//   pregunta a la pantalla: lo dice `DESTINOS_NAV`.
// - `estadoMotor`: lo que dice el motor de sincronización de los cambios que van por él (useEstadoMotor, ui/estado/datos.js).
// - `caja`: su `useRef`, para que el inicio la mida.
// - `onListo`: se están ordenando los iconos del inicio, y con esto se termina. La cabecera mide lo mismo que sin ordenar (ui/inicio/ordenar.jsx): la línea
//   de debajo del título no pasa de una.
export function Header({ caja, titulo, visita, onInicio, onListo, explicacion, estadoMotor, idioma }) {
  const elTitulo = useRef(null);
  const visitaAntes = useRef(visita);
  useEffect(() => {
    if (visitaAntes.current === visita) return;
    visitaAntes.current = visita;
    elTitulo.current.focus({ preventScroll: true });
  }, [visita]);
  // Al terminar, el botón que tenía el foco («Listo», «+ Añadir») ya no está.
  const ordenando = !!onListo;
  useEffect(() => { if (!ordenando && document.activeElement === document.body) elTitulo.current.focus({ preventScroll: true }); }, [ordenando]);
  const guardado = estadoGuardado(estadoMotor);
  const delante = !onInicio && !(ordenando && ES_IMPORTANTE[guardado]); // ordenando solo cabe una de las dos cosas
  return (
    <header
      ref={caja}
      style={{
        position: "sticky", top: 0, zIndex: 20, display: "flex", alignItems: "center", gap: 11, boxSizing: "border-box", minHeight: 76,
        padding: "calc(12px + env(safe-area-inset-top)) 18px 14px", borderRadius: "0 0 26px 26px", background: "var(--green-dark)", color: "#fff",
      }}
    >
      {onInicio && <button type="button" onClick={onInicio} aria-label={t(idioma, "cabecera.irAlInicio")} style={botonRedondo}><DibujoCasita /></button>}
      <div style={{ flex: 1, minWidth: 0 }}>
        <h1 ref={elTitulo} tabIndex={-1} style={{ margin: 0, outline: "none", fontSize: onInicio ? 23 : 25, fontWeight: 400, lineHeight: 1.15 }}>{t(idioma, titulo)}</h1>
        {/* El hueco de esta línea está siempre: si no, el título saltaría al aparecer «Guardado». */}
        <div style={{ display: "flex", alignItems: "center", gap: 5, minHeight: 17, marginTop: 3, fontFamily: FUENTE_TEXTO, fontSize: 12.5, lineHeight: 1.3, color: "var(--green-soft)", ...(ordenando && EN_UNA_LINEA) }}>
          {delante && (ordenando ? <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{t(idioma, "inicio.ordenar.titulo")}</span> : <DiaDeHoy idioma={idioma} />)}
          <SaveIndicator state={guardado} trasElDia={delante} idioma={idioma} />
        </div>
      </div>
      {ordenando && <button type="button" onClick={onListo} style={botonListo}>{t(idioma, "inicio.ordenar.listo")}</button>}
      {explicacion && <button ref={explicacion.boton} type="button" onClick={explicacion.ver} aria-label={t(idioma, "explicacion.ver")} style={botonRedondo}>?</button>}
    </header>
  );
}

function DiaDeHoy({ idioma }) {
  const hoy = useHoy(); // se pinta de nuevo a medianoche
  return <span>{t(idioma, "dia." + diaDeHoy())} {Number(hoy.slice(8))}</span>;
}

// El indicador de guardado: lo que dice el motor de sincronización (R4). Lleva Cuerpo (desde S1b), los datos principales
// (S2b), el entreno (S3b), los menús (S4a) y la despensa (S4b): desde S4b, todo lo que se guarda en la cuenta. Por orden de lo
// que más importa:
// 1. «Sin guardar» («error»): el motor tiene cambios que no van a salir solos (apartados, de una versión más nueva de la
//    app, solo en la memoria de la pestaña, o el envío parado). Antes el indicador simplemente desaparecía y el fallo no
//    lo veía nadie.
// 2. «Se guardará al volver la conexión» («sinConexion», D-R4-3): el motor tiene cambios esperando y no hay conexión.
//    Están a salvo en el aparato aunque se cierre la app. (Hasta S2b, los datos principales decían «Guardando…» sin
//    conexión: Firestore guardaba su escritura solo en la memoria.)
// 3. «Guardando…» y 4. «Guardado».
export function estadoGuardado(estadoMotor) {
  const motor = estadoMotor || {};
  if (motor.resumen === "sinGuardar") return "error";
  if (motor.resumen === "sinConexion") return "sinConexion";
  if (motor.resumen === "guardando") return "saving";
  if (motor.guardado) return "saved";
  return "idle";
}

const ES_IMPORTANTE = { error: true, sinConexion: true };
function SaveIndicator({ state, trasElDia, idioma }) {
  const textos = { saving: "header.guardando", saved: "header.guardado", error: "header.sinGuardar", sinConexion: "header.sinConexion" };
  if (!textos[state]) return null;
  const fuerte = ES_IMPORTANTE[state];
  return (
    <>
      {trasElDia && <span aria-hidden="true">·</span>}
      <span role="status" style={{ display: "flex", alignItems: "center", gap: 5, fontWeight: fuerte ? 700 : undefined, color: fuerte ? "#fff" : undefined }}>
        {state === "saved" && <Check size={12} aria-hidden="true" />}
        {state === "sinConexion" && <CloudOff size={12} style={{ flexShrink: 0 }} aria-hidden="true" />}
        {t(idioma, textos[state])}
      </span>
    </>
  );
}
