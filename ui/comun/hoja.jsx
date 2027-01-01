// ---------- ui/comun/hoja.jsx ----------
// La hoja que sube desde abajo: unas pocas opciones (el menú ⋮ de un ejercicio) o algo que se rellena sin salir de la pantalla (una comida, cada
// cuánto te pesas). Se alcanza con el pulgar, a diferencia de un menú desplegable arriba. Nació en el entreno, que la sigue exportando
// (ui/entreno/comun.jsx). Cómo se usa, en documentacion/navegacion.md («Las piezas comunes»).
import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { t } from "i18n";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";
import { useBloqueoScroll } from "./bloqueo-scroll.js";
import { darLaVuelta } from "./tabulador.js";
import { useVentana } from "./ventana.js";

// El foco entra en la hoja al abrirse, si no lo ha cogido ya algo de dentro (un campo con `autoFocus`), y al cerrarse vuelve a donde estaba. No
// vuelve a un campo de escribir, que en un móvil sacaría el teclado, ni si al cerrarse se ha ido a otro sitio (otra hoja).
//
// De una hoja se puede pasar a otra (del menú ⋮ de un ejercicio, a su descanso): lo que tenía el foco al abrirse la segunda era un botón de la
// primera, que ya no está. Entonces vuelve a donde habría vuelto la primera. El trozo quitado de la página sigue entero, así que se sabe de cuál era.
const VUELTAS = new WeakMap(); // de cada hoja, lo que tenía el foco al abrirse
function dondeVolver(antes) {
  let sitio = antes;
  while (sitio && !sitio.isConnected) sitio = VUELTAS.get(sitio.closest('[role="dialog"]'));
  return sitio;
}

function useFocoDentro() {
  const caja = useRef(null);
  const [antes] = useState(() => document.activeElement); // al pintar: en un efecto, lo de dentro ya lo habría cogido
  useEffect(() => {
    VUELTAS.set(caja.current, antes);
    if (!caja.current.contains(document.activeElement)) caja.current.focus({ preventScroll: true });
    return () => {
      const perdido = !document.activeElement || document.activeElement === document.body;
      const sitio = perdido && dondeVolver(antes);
      if (sitio && !sitio.matches("input, textarea, select")) sitio.focus({ preventScroll: true });
    };
  }, [antes]);
  return caja;
}

const TIRADOR = { width: 40, height: 4, borderRadius: 2, background: "var(--line)" };

// Lo de arriba de una hoja con título y ×, como las del entreno.
function ConTitulo({ titulo, onCerrar, idioma }) {
  return (
    <>
      <div style={{ ...TIRADOR, margin: "4px auto 10px" }} />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <div style={{ fontFamily: FUENTE_TITULOS, fontSize: 17, color: "var(--green-dark)" }}>{titulo}</div>
        {/* 44 px para tocarla, en el sitio de los 40 de siempre. */}
        <button onClick={onCerrar} aria-label={t(idioma, "common.cerrar")} style={{ width: 44, height: 44, margin: -2, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, background: "none", border: "none", cursor: "pointer", color: "var(--ink-soft)" }}>
          <X size={18} />
        </button>
      </div>
    </>
  );
}

// Lo de arriba de una hoja con su propia cabecera: no hay ×, así que el tirador es el botón de cerrar. Lo necesita quien no ve la hoja o no puede
// tocar fuera de ella.
function ConCabecera({ cabecera, onCerrar, idioma }) {
  return (
    <>
      <button type="button" onClick={onCerrar} aria-label={t(idioma, "common.cerrar")} style={{ display: "grid", placeItems: "center", width: 88, height: 44, margin: "-10px auto -4px", padding: 0, border: "none", borderRadius: 12, background: "none" }}>
        <span style={TIRADOR} />
      </button>
      {cabecera}
    </>
  );
}

// - `titulo`: el de la hoja, que también lee un lector de pantalla. Con `cabecera` (casi siempre, `CabeceraHoja`) no se pinta: va ella en su lugar.
// - `onCerrar`: la ×, tocar fuera, «atrás» y Escape.
// - `hayCambios`: cerrarla perdería algo sin guardar. «Atrás» y Escape preguntan antes, y cambiar de pantalla también (ui/comun/ventana.js). La ×
//   y tocar fuera cierran sin preguntar, como en los modales. Casi ninguna pierde nada; una que se rellena lo dice ella.
// - `pie`: lo que se queda quieto abajo mientras lo demás se desplaza («Guardar»).
export function HojaInferior({ titulo, cabecera, pie, onCerrar, children, idioma, hayCambios = false }) {
  const ventana = useVentana(onCerrar, { soloVer: !hayCambios, hayCambios });
  useBloqueoScroll();
  const caja = useFocoDentro();
  const lados = cabecera ? 20 : 14;
  const abajo = `calc(${lados}px + env(safe-area-inset-bottom))`;
  return (
    <div
      onClick={onCerrar}
      {...ventana}
      style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(31,77,56,0.35)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}
    >
      <div
        ref={caja}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => darLaVuelta(e, caja.current)}
        style={{
          width: "100%", maxWidth: 520, background: "var(--card)", borderRadius: cabecera ? "26px 26px 0 0" : "16px 16px 0 0",
          boxShadow: "0 -8px 30px rgba(0,0,0,0.18)", maxHeight: "85vh", display: "flex", flexDirection: "column", overflow: "hidden", outline: "none",
        }}
      >
        <div style={{ flex: "0 1 auto", minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", padding: `8px ${lados}px ${pie ? "14px" : abajo}` }}>
          {cabecera ? <ConCabecera cabecera={cabecera} onCerrar={onCerrar} idioma={idioma} /> : <ConTitulo titulo={titulo} onCerrar={onCerrar} idioma={idioma} />}
          {children}
        </div>
        {pie && <div style={{ flexShrink: 0, padding: `10px ${lados}px ${abajo}`, borderTop: "1px solid var(--line)" }}>{pie}</div>}
      </div>
    </div>
  );
}

// La cabecera grande de una hoja: el dibujo a la izquierda y, al lado, el nombre y lo que se le ponga dentro (las kcal, las pastillas). Sin dibujo,
// centrada. Con la letra muy grande, el texto baja debajo del dibujo.
export function CabeceraHoja({ dibujo, titulo, children }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: dibujo ? undefined : "center", gap: "10px 18px", marginBottom: 16, textAlign: dibujo ? undefined : "center" }}>
      {dibujo && <div style={{ flexShrink: 0 }}>{dibujo}</div>}
      <div style={{ flex: dibujo ? "1 1 9em" : "1 1 100%", minWidth: 0, fontFamily: FUENTE_TEXTO, fontSize: 14, lineHeight: 1.4, color: "var(--ink-soft)" }}>
        <h2 style={{ margin: "0 0 4px", fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 24, lineHeight: 1.2, color: "var(--green-dark)", overflowWrap: "anywhere" }}>{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

// Una opción de una hoja inferior: fila grande y fácil de tocar.
export function OpcionHoja({ icono: Icono, children, onClick, peligro, activa, detalle }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 48, padding: "10px 8px",
        background: activa ? "var(--green-soft)" : "none", border: "none", borderRadius: 8, cursor: "pointer", textAlign: "left",
        fontFamily: FUENTE_TEXTO, fontSize: 14.5, fontWeight: activa ? 700 : 500, color: peligro ? "var(--rust)" : "var(--ink)",
      }}
    >
      {Icono && <Icono size={18} style={{ flexShrink: 0 }} />}
      <span style={{ flex: 1 }}>
        {children}
        {detalle && <span style={{ display: "block", fontSize: 12, fontWeight: 400, color: "var(--ink-soft)", marginTop: 2, lineHeight: 1.4 }}>{detalle}</span>}
      </span>
    </button>
  );
}
