// ---------- ui/comun/confirmar.jsx ----------
// La pregunta de antes de hacer algo que se nota: qué va a pasar, «Cancelar» y el botón que lo hace. «Atrás», Escape, la × y tocar fuera, cancelan.
import React from "react";
import { t } from "i18n";
import { FUENTE_TEXTO } from "../estilos.js";
import { ModalBtn, ModalShell } from "./modal.jsx";

// `si`: lo que dice el botón que lo hace. `variante`: la de `ModalBtn`; «danger» si se pierde algo.
export function Confirmar({ titulo, si, variante = "solid", onSi, onNo, idioma, children }) {
  return (
    <ModalShell onClose={onNo} title={titulo}>
      <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, color: "var(--ink)", margin: 0 }}>{children}</p>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
        <ModalBtn onClick={onNo} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
        <ModalBtn onClick={onSi} variant={variante}>{si}</ModalBtn>
      </div>
    </ModalShell>
  );
}
