// ---------- ui/comun/buscador.jsx ----------
// El campo para buscar en una lista que cambia mientras se escribe. No sabe qué se busca: quien lo usa filtra, pinta lo encontrado debajo y le dice
// en una frase cuánto hay, para quien no ve la lista.
import React from "react";
import { Search } from "lucide-react";
import { t } from "i18n";
import { FUENTE_TEXTO, SOLO_LECTOR } from "../estilos.js";

// Cuánto se ha encontrado, dicho en una frase. `textos`: las claves de «nada», «uno» y «varios», que lleva `{n}`.
export function cuantosHay(n, { nada, uno, varios }, idioma) {
  if (!n) return t(idioma, nada);
  return n === 1 ? t(idioma, uno) : t(idioma, varios, { n });
}

// `nombre`: qué se busca («Buscar un ajuste»). `resumen`: «3 ajustes encontrados», o "" si no se ha escrito nada. Va en un aviso que está siempre
// en la página, aunque vacío: un lector de pantalla solo dice lo que cambia dentro de uno que ya estaba. `campo`: su `useRef`, para ponerle el foco.
// `margen`: lo que deja debajo. Lo demás, para el propio campo.
export function Buscador({ texto, onCambio, nombre, resumen, campo, margen = 16, ...resto }) {
  return (
    <div style={{ position: "relative", marginBottom: margen }}>
      <Search size={18} color="var(--ink-soft)" aria-hidden="true" style={{ position: "absolute", left: 14, top: 14 }} />
      <input
        ref={campo} type="search" value={texto} onChange={(e) => onCambio(e.target.value)} placeholder={nombre} aria-label={nombre} {...resto}
        style={{ width: "100%", height: 46, padding: "0 12px 0 42px", borderRadius: 14, border: "1px solid var(--line)", background: "var(--card)", color: "var(--ink)", fontFamily: FUENTE_TEXTO, fontSize: 16 }}
      />
      <span role="status" style={SOLO_LECTOR}>{resumen}</span>
    </div>
  );
}
