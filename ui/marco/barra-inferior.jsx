// ---------- ui/marco/barra-inferior.jsx ----------
// La barra de abajo: la general, en el inicio, y las de Nutrición, FitDraft, Cuerpo e Informes (`BARRAS`, ui/marco/navegacion.js). Es la misma pieza
// con dos aspectos, los del boceto: la del inicio, una banda verde pegada abajo, a juego con la cabecera; las de las áreas, una píldora de papel que
// flota. Fuera de ellas (Perfil, Ajustes, Premium, Período...) no hay barra: para salir están la flecha y la casita.
//
// - **Los nombres están siempre a la vista y enteros**, debajo de su dibujo. Con cinco pestañas, a 320 px y en los cinco idiomas, solo caben si
//   cada una ocupa lo que mide su nombre, en vez de un quinto cada una («¿Qué tengo?» necesita el doble que «Menús»), y con la letra algo menor en
//   los móviles más estrechos. Lo comprueba ci/pruebas-app/inicio.spec.mjs, midiéndolos. En la del inicio, que se puede ordenar, ocupan todas lo mismo
//   (`ASPECTOS.banda`), y los nombres se parten en líneas.
// - Se esconde mientras se escribe en un campo de texto: en el móvil, el teclado la subiría justo encima de lo que se está tecleando.
// - Capa (z-index) 30: por encima de la cabecera (20) y por debajo de la pastilla de entreno (31), las capas a pantalla completa (45) y los
//   modales (50), que así la tapan.
// - La de las áreas flota sobre la pantalla, que le deja un hueco fijo. La del inicio, no: ocupa su sitio al pie (`PIE_DEL_INICIO`), que se mide, porque
//   con la letra grande crece y taparía la última fila de iconos.
import React, { useState, useEffect } from "react";
import { t } from "i18n";
import { MAXIMO_EN_LA_BARRA } from "inicio-disposicion";
import { FUENTE_TEXTO } from "../estilos.js";
import { Dibujo } from "../inicio/dibujos.jsx";
import { Candado, PuntoRojo, nombreHablado } from "../inicio/icono.jsx";
import { Celda, Hueco } from "../inicio/ordenar.jsx";
import { SOMBRA } from "../inicio/tema.js";
import { iconosDe, marcasDe, pestanaDe } from "./navegacion.js";

// Lo que ocupa la barra de un área con su margen: lo que <main> deja libre abajo para que lo último de cada pantalla no quede escondido detrás
// (app.jsx), y dónde se apoya la pastilla del entreno en curso (ui/entreno/pastilla.jsx).
export const ALTO_BARRA = 92;
// En el inicio, la barra y encima la pastilla, en una caja al final de la página. Si no cabe ni una fila de iconos y la página se desplaza, sigue a la vista.
export const PIE_DEL_INICIO = { position: "sticky", bottom: 0, zIndex: 30, display: "flex", flexDirection: "column-reverse" };

// ¿Es un campo en el que se escribe con el teclado? Casillas, radios, botones y deslizadores no lo son:
// enfocarlos no saca el teclado del móvil, así que no hace falta esconder la barra.
function esCampoDeTexto(el) {
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === "textarea" || tag === "select") return true;
  if (tag !== "input") return !!el.isContentEditable;
  const tipo = (el.getAttribute("type") || "text").toLowerCase();
  return !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image", "hidden"].includes(tipo);
}

// Se esconde mientras haya un campo de texto con el foco. Se mira document.activeElement un instante
// después de cada cambio de foco, para no hacerla parpadear al saltar de un campo a otro. (Lo usa también
// la pastilla del entreno en curso, ui/entreno/pastilla.jsx.)
export function useEscribiendo() {
  const [escribiendo, setEscribiendo] = useState(false);
  useEffect(() => {
    let temporizador = null;
    function revisar() {
      clearTimeout(temporizador);
      temporizador = setTimeout(() => setEscribiendo(esCampoDeTexto(document.activeElement)), 0);
    }
    document.addEventListener("focusin", revisar);
    document.addEventListener("focusout", revisar);
    return () => {
      clearTimeout(temporizador);
      document.removeEventListener("focusin", revisar);
      document.removeEventListener("focusout", revisar);
    };
  }, []);
  return escribiendo;
}

const LETRA = { fontFamily: FUENTE_TEXTO, fontWeight: 700 };
const SIN_AVISOS = {};
const SIN_ORDENAR = { activo: false, deIcono: () => null };
const sitioEntre = (cuantos) => `calc((100vw - 16px) / ${cuantos})`; // lo que mide cada uno en la barra del inicio
const ASPECTOS = {
  banda: {
    barra: { padding: "9px 8px calc(10px + env(safe-area-inset-bottom))", borderRadius: "26px 26px 0 0", background: "var(--green-dark)" },
    // Todas lo mismo: si cada una midiera lo que su nombre, al cambiar dos de sitio quedaría debajo del dedo otra vez la de antes, y el icono que se lleva
    // bailaría entre las dos.
    sitio: { flex: "1 1 0" },
    pestana: () => ({ gap: 3, color: "var(--green-soft)", fontSize: 11.5 }),
    // Aquí se puede poner un acceso directo, que tiene el nombre largo («Apuntar mi peso»): se parte en dos líneas. Su sitio es siempre el de cinco, aunque
    // haya menos: así, que haya uno más o uno menos no le cambia las líneas a los demás. Con la letra grande, una palabra más larga que ese sitio lo ensancha
    // (`min-content`), pero solo hasta el que tendrá al ordenar, con el hueco puesto: si midiera más sin ordenar, se partiría justo al empezar, la barra
    // crecería y los iconos podrían cambiar de página. La que ni así quepa se parte, para no pisar al de al lado. Cada línea, 13 px justos: con decimales, la
    // barra deja al inicio un sitio con decimales, y un icono que se trae a la vista con el teclado se queda una pizca debajo de ella.
    nombre: (cuantos) => ({
      width: "min-content", minWidth: sitioEntre(MAXIMO_EN_LA_BARRA), maxWidth: sitioEntre(Math.min(cuantos + 1, MAXIMO_EN_LA_BARRA)), lineHeight: 13 / 11.5, overflowWrap: "break-word",
    }),
    dibujo: { width: 46, height: 46, borderRadius: "50%", background: "rgba(255,255,255,0.12)" },
    trazo: { size: 29 },
  },
  pildora: {
    barra: {
      position: "fixed", zIndex: 30, left: 12, right: 12, bottom: "calc(12px + env(safe-area-inset-bottom))", maxWidth: 420, margin: "0 auto", padding: 4, borderRadius: 26,
      background: "var(--card)", border: "1px solid var(--borde-flotante)", boxShadow: SOMBRA.barra,
    },
    sitio: { flex: "1 1 auto" },
    pestana: (activa) => ({
      gap: 2, padding: "6px 0", borderRadius: 21, fontSize: "clamp(10px, 3.15vw, 12px)",
      background: activa ? "var(--green-soft)" : "transparent", color: activa ? "var(--green-dark)" : "var(--ink-soft)",
    }),
    nombre: () => ({ whiteSpace: "nowrap" }),
    dibujo: {},
    trazo: { size: 25, grosor: 2.8, soloLinea: true },
  },
};

// Lo que se puede tocar la × de un acceso directo por fuera de su dibujo (`Celda`, ui/inicio/ordenar.jsx): por arriba, hasta un poco más que la barra.
const FUERA = { izquierda: 14, arriba: 14 };

// Una pestaña, o un icono de la barra del inicio. `cuantos` hay en ella.
function Pestana({ icono, marcas, aspecto, cuantos, activa, orden, idioma, ...resto }) {
  return (
    <button
      type="button"
      data-icono={icono.clave}
      aria-label={nombreHablado(icono.etiqueta, marcas, idioma)}
      aria-current={activa ? "page" : undefined}
      {...resto}
      {...orden}
      style={{ flex: "1 1 auto", minWidth: 0, border: "none", background: "none", padding: 0, display: "flex", flexDirection: "column", alignItems: "center", ...LETRA, ...aspecto.pestana(activa) }}
    >
      <span data-cuadro="" style={{ position: "relative", display: "grid", placeItems: "center", ...aspecto.dibujo }}>
        <Dibujo nombre={icono.dibujo} {...aspecto.trazo} />
        {marcas.aviso && <PuntoRojo fondo="var(--green-dark)" fuera={1} />}
        {marcas.candado && <Candado size={16} fuera={7} debajo={1} />}
      </span>
      <span style={aspecto.nombre(cuantos)}>{t(idioma, icono.etiqueta)}</span>
    </button>
  );
}

// `barra`: la de `barraDe`; sin ella no se pinta. `irAlIcono(icono)`: abre lo suyo (app.jsx). `avisos`: los puntos rojos encendidos. Solo salen en la del
// inicio, donde se puede poner un acceso directo a «¿Qué tengo?»: dentro de Nutrición lo dice la propia pantalla. `ordenar`: lo de `useOrdenar`
// (ui/estado/ordenar.js); también solo en la del inicio, que es la que se puede ordenar.
export function BarraInferior({ barra, destino, irAlIcono, avisos, ordenar, premium, perfil, idioma }) {
  const escribiendo = useEscribiendo();
  if (!barra) return null;
  const general = barra.clave === "general";
  const aspecto = ASPECTOS[general ? "banda" : "pildora"];
  const activa = pestanaDe(destino);
  const iconos = iconosDe(barra.pestanas, perfil);
  const enOrden = general ? ordenar : SIN_ORDENAR;
  const escondida = { transform: "translateY(calc(100% + 24px + env(safe-area-inset-bottom)))", pointerEvents: "none" };

  return (
    <>
      <style>{`
        @media (prefers-reduced-motion: no-preference) { .barra-inferior { transition: transform 150ms ease-out; } }
      `}</style>
      <nav
        className="barra-inferior"
        data-zona={general ? "barra" : undefined}
        aria-label={t(idioma, barra.etiqueta)}
        aria-hidden={escribiendo ? true : undefined}
        style={{ boxSizing: "border-box", display: "flex", ...aspecto.barra, ...(escribiendo && escondida) }}
      >
        {iconos.map((icono, i) => (
          <Celda key={icono.clave} icono={icono} lado={46} fuera={FUERA} ordenar={enOrden} idioma={idioma} style={{ ...aspecto.sitio, display: "flex" }}>
            <Pestana
              icono={icono} marcas={marcasDe(icono, { avisos: general ? avisos : SIN_AVISOS, premium })} aspecto={aspecto} cuantos={iconos.length} activa={icono.clave === activa}
              orden={enOrden.deIcono(icono, i + 1, iconos.length)} tabIndex={escribiendo ? -1 : 0} onClick={() => irAlIcono(icono)} idioma={idioma}
            />
          </Celda>
        ))}
        {enOrden.hayHueco && <Hueco dibujo={aspecto.dibujo} onClick={ordenar.tocarHueco} idioma={idioma} />}
      </nav>
    </>
  );
}
