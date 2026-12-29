// ---------- ui/inicio/anadir-acceso.jsx ----------
// La hoja de «+ Añadir»: los accesos directos que aún no están puestos. Al tocar uno se pone en la página que se está viendo.
import React, { useEffect, useRef } from "react";
import { Plus } from "lucide-react";
import { t } from "i18n";
import { FUENTE_TEXTO } from "../estilos.js";
import { HojaInferior } from "../entreno/comun.jsx";
import { nombreHablado, CuadroDeColor } from "./icono.jsx";

const fila = {
  display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 52, padding: "7px 6px", border: "none", borderBottom: "1px solid var(--line)", background: "none",
  textAlign: "left", fontFamily: FUENTE_TEXTO, fontSize: 14.5, fontWeight: 600, color: "var(--ink)",
};

// `accesos`: los de `iconosDe` (ui/marco/navegacion.js).
export function AnadirAcceso({ accesos, onElegir, onCerrar, idioma }) {
  const lista = useRef(null);
  // Quien va con el teclado sigue desde aquí, y no desde el botón que ha quedado debajo.
  useEffect(() => { lista.current.focus({ preventScroll: true }); }, []);
  return (
    <HojaInferior titulo={t(idioma, "ajustes.inicio.acceso")} onCerrar={onCerrar} idioma={idioma}>
      <div ref={lista} tabIndex={-1} style={{ outline: "none" }}>
        {accesos.map((icono) => (
          <button key={icono.clave} type="button" onClick={() => onElegir(icono.clave)} style={fila}>
            <CuadroDeColor dibujo={icono.dibujo} lado={38} radio={11} size={27} />
            <span style={{ flex: 1 }}>{nombreHablado(icono.etiqueta, {}, idioma)}</span>
            <Plus size={20} color="var(--green-dark)" aria-hidden="true" />
          </button>
        ))}
        {!accesos.length && <p style={{ margin: "18px 6px", fontFamily: FUENTE_TEXTO, fontSize: 14, color: "var(--ink-soft)" }}>{t(idioma, "inicio.ordenar.todos")}</p>}
      </div>
    </HojaInferior>
  );
}
