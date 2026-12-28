// ---------- ui/comun/buscador.jsx ----------
// El campo para buscar en una lista que cambia mientras se escribe. No sabe qué se busca: quien lo usa filtra, pinta lo encontrado debajo y le dice
// en una frase cuánto hay, para quien no ve la lista.
import React from "react";
import { Search } from "lucide-react";
import { FUENTE_TEXTO, SOLO_LECTOR } from "../estilos.js";

// `nombre`: qué se busca («Buscar un ajuste»). `resumen`: «3 ajustes encontrados», o "" si no se ha escrito nada. Va en un aviso que está siempre
// en la página, aunque vacío: un lector de pantalla solo dice lo que cambia dentro de uno que ya estaba.
export function Buscador({ texto, onCambio, nombre, resumen }) {
  return (
    <div style={{ position: "relative", marginBottom: 16 }}>
      <Search size={18} color="var(--ink-soft)" aria-hidden="true" style={{ position: "absolute", left: 14, top: 14 }} />
      <input
        type="search" value={texto} onChange={(e) => onCambio(e.target.value)} placeholder={nombre} aria-label={nombre}
        style={{ width: "100%", height: 46, padding: "0 12px 0 42px", borderRadius: 14, border: "1px solid var(--line)", background: "var(--card)", color: "var(--ink)", fontFamily: FUENTE_TEXTO, fontSize: 16 }}
      />
      <span role="status" style={SOLO_LECTOR}>{resumen}</span>
    </div>
  );
}
