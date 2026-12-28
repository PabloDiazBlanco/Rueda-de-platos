// ---------- ui/marco/barra-inferior.jsx ----------
// La barra de abajo: la general, en el inicio, y las de Nutrición, FitDraft, Cuerpo e Informes (`BARRAS`, ui/marco/navegacion.js). Es la misma pieza
// con dos aspectos, los del boceto: la del inicio, una banda verde pegada abajo, a juego con la cabecera; las de las áreas, una píldora de papel que
// flota. Fuera de ellas (Perfil, Ajustes, Premium, Período...) no hay barra: para salir están la flecha y la casita.
//
// - **Los nombres están siempre a la vista y enteros**, debajo de su dibujo. Con cinco pestañas, a 320 px y en los cinco idiomas, solo caben si
//   cada una ocupa lo que mide su nombre, en vez de un quinto cada una («¿Qué tengo?» necesita el doble que «Menús»), y con la letra algo menor en
//   los móviles más estrechos. Lo comprueba ci/pruebas-app/inicio.spec.mjs, midiéndolos.
// - Se esconde mientras se escribe en un campo de texto: en el móvil, el teclado la subiría justo encima de lo que se está tecleando.
// - Capa (z-index) 30: por encima de la cabecera (20) y por debajo de la pastilla de entreno (31), las capas a pantalla completa (45) y los
//   modales (50), que así la tapan.
// - La de las áreas flota sobre la pantalla, que le deja un hueco fijo. La del inicio, no: ocupa su sitio al pie (`PIE_DEL_INICIO`), que se mide, porque
//   con la letra grande crece y taparía la última fila de iconos.
import React, { useState, useEffect } from "react";
import { t } from "i18n";
import { FUENTE_TEXTO } from "../estilos.js";
import { Dibujo } from "../inicio/dibujos.jsx";
import { Candado, nombreHablado } from "../inicio/icono.jsx";
import { SOMBRA } from "../inicio/tema.js";
import { conCandado, iconosDe, pestanaDe } from "./navegacion.js";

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

const LETRA = { fontFamily: FUENTE_TEXTO, fontWeight: 700, whiteSpace: "nowrap" };
const ASPECTOS = {
  banda: {
    barra: { padding: "9px 8px calc(10px + env(safe-area-inset-bottom))", borderRadius: "26px 26px 0 0", background: "var(--green-dark)" },
    pestana: () => ({ gap: 3, color: "var(--green-soft)", fontSize: 11.5 }),
    dibujo: { width: 46, height: 46, borderRadius: "50%", background: "rgba(255,255,255,0.12)" },
    trazo: { size: 29 },
  },
  pildora: {
    barra: {
      position: "fixed", zIndex: 30, left: 12, right: 12, bottom: "calc(12px + env(safe-area-inset-bottom))", maxWidth: 420, margin: "0 auto", padding: 4, borderRadius: 26,
      background: "var(--card)", border: "1px solid var(--borde-flotante)", boxShadow: SOMBRA.barra,
    },
    pestana: (activa) => ({
      gap: 2, padding: "6px 0", borderRadius: 21, fontSize: "clamp(10px, 3.15vw, 12px)",
      background: activa ? "var(--green-soft)" : "transparent", color: activa ? "var(--green-dark)" : "var(--ink-soft)",
    }),
    dibujo: {},
    trazo: { size: 25, grosor: 2.8, soloLinea: true },
  },
};

// `barra`: la de `barraDe`; sin ella no se pinta.
export function BarraInferior({ barra, destino, empezar, premium, perfil, idioma }) {
  const escribiendo = useEscribiendo();
  if (!barra) return null;
  const aspecto = ASPECTOS[barra.clave === "general" ? "banda" : "pildora"];
  const activa = pestanaDe(destino);
  const escondida = { transform: "translateY(calc(100% + 24px + env(safe-area-inset-bottom)))", pointerEvents: "none" };

  return (
    <>
      <style>{`
        @media (prefers-reduced-motion: no-preference) { .barra-inferior { transition: transform 150ms ease-out; } }
      `}</style>
      <nav
        className="barra-inferior"
        aria-label={t(idioma, barra.etiqueta)}
        aria-hidden={escribiendo ? true : undefined}
        style={{ boxSizing: "border-box", display: "flex", ...aspecto.barra, ...(escribiendo && escondida) }}
      >
        {iconosDe(barra.pestanas, perfil).map((icono) => {
          const candado = conCandado(icono, premium);
          return (
            <button
              key={icono.clave}
              type="button"
              onClick={() => empezar(icono.destino)}
              aria-label={nombreHablado(icono.etiqueta, { candado }, idioma)}
              aria-current={icono.clave === activa ? "page" : undefined}
              tabIndex={escribiendo ? -1 : 0}
              style={{ flex: "1 1 auto", border: "none", background: "none", padding: 0, display: "flex", flexDirection: "column", alignItems: "center", ...LETRA, ...aspecto.pestana(icono.clave === activa) }}
            >
              <span style={{ position: "relative", display: "grid", placeItems: "center", ...aspecto.dibujo }}>
                <Dibujo nombre={icono.dibujo} {...aspecto.trazo} />
                {candado && <Candado size={16} fuera={7} debajo={1} />}
              </span>
              <span>{t(idioma, icono.etiqueta)}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
