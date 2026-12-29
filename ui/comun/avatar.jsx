// ---------- ui/comun/avatar.jsx ----------
// Elegir entre los dos muñecos de antes, en el alta y en Ajustes › FitDraft. **Se va cuando llegue la pantalla para elegir el muñeco nuevo entero**: hasta
// entonces es la única forma de cambiarlo, y guarda lo mismo que siempre (`perfil.avatar`).
import React from "react";
import { t } from "i18n";
import { desdeElAntiguo } from "avatar";
import { Muneco } from "../avatar/muneco.jsx";
import { FUENTE_TEXTO } from "../estilos.js";

// Los dos, uno al lado del otro, con su nombre debajo.
export function ElegirAvatar({ valor, onCambio, idioma }) {
  return (
    <div role="radiogroup" aria-label={t(idioma, "fitdraft.avatar.titulo")} style={{ display: "flex", gap: 10 }}>
      {["mujer", "hombre"].map((g) => {
        const activo = valor === g;
        return (
          <button
            key={g}
            role="radio"
            aria-checked={activo}
            onClick={() => onCambio(g)}
            style={{
              flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "10px 6px 8px",
              borderRadius: 12, cursor: "pointer", border: `2px solid ${activo ? "var(--green)" : "var(--line)"}`,
              background: activo ? "var(--green-soft)" : "var(--card)",
            }}
          >
            <svg viewBox="-16 -44 32 48" width="58" height="87" aria-hidden="true">
              <Muneco aspecto={desdeElAntiguo(g)} />
            </svg>
            <span style={{ fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: activo ? 700 : 500, color: activo ? "var(--green-dark)" : "var(--ink)" }}>
              {t(idioma, "fitdraft.avatar." + g)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
