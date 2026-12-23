// ---------- ui/comun/aviso-politica.jsx ----------
// «Hemos actualizado la política de privacidad»: una línea discreta con su enlace, una sola vez en cada aparato, cuando la
// política cambia de forma relevante (lo promete ella misma, `privacidad.cambiosTexto`). No pide nada: no es una firma nueva
// (esas son las de «Antes de empezar»). Cuándo toca, en `avisarDeLaPolitica` (logica/consentimientos.js).
//
// Va arriba del contenido y no flotando: no tapa nada y no hay prisa por cerrarla. En cuanto se enseña se apunta en el
// aparato, así que no vuelve a salir al recargar; en esta visita sigue ahí hasta que se cierra. Si el navegador no deja
// guardar, saldría en cada visita: mejor eso que no avisar.
import React, { useState, useEffect } from "react";
import { X } from "lucide-react";
import { t } from "i18n";
import { avisarDeLaPolitica, POLITICA_ACTUALIZADA } from "consentimientos";
import { FUENTE_TEXTO } from "../estilos.js";

const CLAVE = "fooddraft:politica-vista";

function vistaEnEsteAparato() {
  try {
    return localStorage.getItem(CLAVE);
  } catch (e) {
    return null;
  }
}

export function AvisoPolitica({ idioma }) {
  const [visible, setVisible] = useState(() => avisarDeLaPolitica(window.consentimientos, vistaEnEsteAparato()));
  useEffect(() => {
    if (!visible) return;
    try {
      localStorage.setItem(CLAVE, POLITICA_ACTUALIZADA);
    } catch (e) {
      // sin localStorage, volverá a salir
    }
  }, [visible]);
  if (!visible) return null;
  return (
    <div
      role="status"
      style={{
        display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, maxWidth: 480, margin: "0 0 14px",
        padding: "4px 4px 4px 12px", border: "1px solid var(--line)", borderRadius: 10, background: "var(--card)",
        fontFamily: FUENTE_TEXTO, fontSize: 13, lineHeight: 1.4,
      }}
    >
      <a href="privacidad.html" target="_blank" rel="noopener" style={{ color: "var(--green-dark)" }}>{t(idioma, "avisoPolitica.texto")}</a>
      <button
        type="button"
        onClick={() => setVisible(false)}
        aria-label={t(idioma, "common.cerrar")}
        style={{ display: "flex", padding: 8, border: "none", background: "none", color: "var(--ink-soft)", cursor: "pointer" }}
      >
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}
