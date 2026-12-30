// ---------- ui/inicio/boton-buscar.jsx ----------
// El buscador de apps, para quien no puede deslizar: un botón que no se ve, justo después de la cabecera del inicio. Un lector de pantalla lo dice, y al llegar a
// él con el tabulador aparece. A la vista de los demás no hay ninguno, porque así lo decidió Pablo.
//
// No ocupa sitio en ningún caso, ni al aparecer: el inicio mide lo que lo rodea para saber cuántos iconos caben (ui/inicio/medida.js).
import React from "react";
import { Search } from "lucide-react";
import { t } from "i18n";
import { FUENTE_TEXTO } from "../estilos.js";

export function BotonBuscar({ onClick, idioma }) {
  return (
    <div style={{ position: "relative", zIndex: 19 }}>
      <style>{`
        .boton-buscar { position: absolute; top: 10px; left: 14px; display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 16px; }
        .boton-buscar:not(:focus) { width: 1px; height: 1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
      `}</style>
      <button
        type="button" className="boton-buscar" onClick={onClick}
        style={{ border: "1px solid var(--line)", borderRadius: 14, background: "var(--card)", color: "var(--green-dark)", fontFamily: FUENTE_TEXTO, fontSize: 14, fontWeight: 700 }}
      >
        <Search size={18} aria-hidden="true" /> {t(idioma, "buscador.nombre")}
      </button>
    </div>
  );
}
