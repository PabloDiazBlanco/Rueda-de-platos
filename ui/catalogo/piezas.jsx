// ---------- ui/catalogo/piezas.jsx ----------
// Lo que comparten las pantallas de la pestaña Platos: la línea de arriba con su botón, la tarjeta, la fila de un plato, las opciones en fila, y la línea
// que dice que se ha guardado y deja deshacer.
import React, { useEffect, useRef } from "react";
import { AlertCircle, Check, Plus } from "lucide-react";
import { composedMacros, filasSinAlimento } from "macros";
import { t } from "i18n";
import { BotonTexto } from "../comun/botones.jsx";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";

// En el ordenador, centrado y con el ancho de un móvil grande.
export const Pagina = ({ children }) => <div style={{ maxWidth: 520, margin: "0 auto", fontFamily: FUENTE_TEXTO, color: "var(--ink)" }}>{children}</div>;

// Qué es la pantalla, en una línea, y el botón de añadir. El título lo pone la cabecera de la app.
export function Arriba({ texto, boton, onAnadir }) {
  return (
    <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "6px 12px", marginBottom: 12 }}>
      <p style={{ flex: "1 1 9em", margin: 0, fontSize: 13.5, lineHeight: 1.4, color: "var(--ink-soft)" }}>{texto}</p>
      <button
        type="button" onClick={onAnadir}
        style={{ display: "inline-flex", alignItems: "center", gap: 5, minHeight: 44, padding: "0 16px", border: "none", borderRadius: 22, background: "var(--green)", color: "#fff", fontFamily: FUENTE_TEXTO, fontSize: 14, fontWeight: 700 }}
      >
        <Plus size={15} strokeWidth={3} aria-hidden="true" /> {boton}
      </button>
    </div>
  );
}

export const Tarjeta = ({ children, style }) => (
  <div style={{ background: "var(--card)", borderRadius: 20, padding: "6px 16px", marginBottom: 12, boxShadow: "0 1px 6px rgba(31,77,56,0.08)", ...style }}>{children}</div>
);
export const TituloDeTarjeta = { margin: 0, fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 21, color: "var(--green-dark)" };

const enRojo = { display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 700, color: "var(--rust)" };
// Lo que hay que arreglar de un plato, o null: que no lleva ningún alimento del catálogo, o que le falta uno (se borró), y entonces sus calorías son
// solo las del resto.
export function avisoDelPlato(data, plato, idioma) {
  if (filasSinAlimento(data, plato)) return t(idioma, "plato.faltaAlimento");
  return composedMacros(data, plato, 1) ? null : t(idioma, "platos.ficha.sinAlimento");
}

// Una fila: el dibujo, el nombre y lo de debajo, que se tocan juntos, y a la derecha lo que se le ponga (`children`, un − y +). `dentro`: si lo de la
// derecha es solo para verlo, va dentro del botón, que así es la fila entera. `abierto`: la fila despliega algo.
export function FilaPlato({ dibujo, nombre, detalle, aviso, abierto, punta, dentro, onClick, children, primera }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0 8px", borderTop: primera ? "none" : "1px solid var(--line)" }}>
      <button
        type="button" onClick={onClick} aria-expanded={abierto}
        style={{ display: "flex", alignItems: "center", gap: 11, flex: "1 1 8.4em", minWidth: 0, minHeight: 58, padding: "8px 0", border: "none", background: "none", font: "inherit", color: "inherit", textAlign: "left" }}
      >
        {dibujo}
        <span style={{ flex: "1 1 0", minWidth: 0, overflowWrap: "anywhere" }}>
          <span style={{ fontSize: 15, lineHeight: 1.3 }}>{nombre}{punta}</span>
          {detalle && <span style={{ display: "block", marginTop: 1, fontSize: 12.5, lineHeight: 1.35, color: "var(--ink-soft)" }}>{detalle}</span>}
          {aviso && <span style={{ ...enRojo, marginTop: 2, fontSize: 12 }}><AlertCircle size={12} aria-hidden="true" /> {aviso}</span>}
        </span>
        {dentro && children}
      </button>
      {!dentro && children && <span style={{ marginLeft: "auto" }}>{children}</span>}
    </div>
  );
}

// Unas pocas opciones en fila, con la elegida resaltada. `opciones`: `[valor, texto]`. `colorDe(valor)`: `{ fondo, letra }` de la elegida, si no es la blanca.
export function Opciones({ opciones, valor, onCambio, etiqueta, colorDe }) {
  const claro = { fondo: "var(--card)", letra: "var(--green-dark)" };
  return (
    <div role="group" aria-label={etiqueta} style={{ display: "flex", gap: 2, padding: 3, borderRadius: 12, background: "var(--paper)" }}>
      {opciones.map(([v, texto]) => {
        const elegida = v === valor;
        const color = colorDe ? colorDe(v) : claro;
        return (
          <button
            key={v} type="button" aria-pressed={elegida} onClick={() => { if (!elegida) onCambio(v); }}
            style={{
              flex: "1 1 auto", minWidth: 0, minHeight: 44, padding: "4px 5px", border: "none", borderRadius: 10, fontFamily: FUENTE_TEXTO, fontSize: 12.5, fontWeight: 700, lineHeight: 1.25,
              background: elegida ? color.fondo : "none", color: elegida ? color.letra : "var(--ink-soft)", boxShadow: elegida ? "0 1px 3px rgba(0,0,0,0.12)" : "none",
            }}
          >
            {texto}
          </button>
        );
      })}
    </div>
  );
}

// Lo que hay debajo de algo que se guarda solo: una ayuda o, en cuanto se ha cambiado algo, que está guardado y «Deshacer». El sitio no cambia de alto,
// para que nada se mueva debajo del dedo.
export function Guardado({ ayuda, guardado, idioma }) {
  const { deshacer, cambios } = guardado;
  const caja = useRef(null);
  // Al deshacer lo último, el botón se va: el foco se queda en la línea y no se pierde.
  useEffect(() => { if (!deshacer && cambios && document.activeElement === document.body) caja.current.focus({ preventScroll: true }); }, [deshacer, cambios]);
  return (
    <div ref={caja} tabIndex={-1} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, minHeight: 44, margin: "2px 0 6px", outline: "none", fontSize: 13, color: "var(--ink-soft)", textAlign: "center" }}>
      <span role="status" style={deshacer ? { display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 700, color: "var(--green)" } : undefined}>
        {deshacer ? <><Check size={14} strokeWidth={3} aria-hidden="true" /> {t(idioma, "platos.guardado")}</> : ayuda}
      </span>
      {deshacer && <BotonTexto holgado onClick={deshacer} style={{ padding: "0 8px", textDecoration: "underline" }}>{t(idioma, "platos.deshacer")}</BotonTexto>}
    </div>
  );
}

// «1 vez», «4 veces».
export const enVeces = (n, idioma) => t(idioma, n === 1 ? "platos.veces.una" : "platos.veces.varias", { n });
export const enPlatos = (n, idioma) => (n === 0 ? t(idioma, "platos.grupo.vacio") : t(idioma, n === 1 ? "platos.grupo.uno" : "platos.grupo.varios", { n }));
