// ---------- ui/comun/salir-sin-guardar.jsx ----------
// «¿Salir sin guardar?»: lo que se pregunta antes de perder algo a medias, sea una ventana que se cierra con «atrás» o una pantalla de la que se
// sale (ui/estado/navegacion.js). El botón principal es quedarse; «atrás», Escape, la × y tocar fuera, también.
import React from "react";
import { t } from "i18n";
import { ModalShell, ModalBtn } from "./modal.jsx";
import { FUENTE_TEXTO } from "../estilos.js";

export function SalirSinGuardar({ onSeguir, onSalir, idioma }) {
  return (
    <ModalShell soloVer cuantas={0} onClose={onSeguir} title={t(idioma, "salir.titulo")}>
      <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, lineHeight: 1.5, color: "var(--ink)", margin: "0 0 18px" }}>{t(idioma, "salir.texto")}</p>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <ModalBtn onClick={onSalir} variant="ghost">{t(idioma, "salir.salir")}</ModalBtn>
        <ModalBtn onClick={onSeguir} variant="solid">{t(idioma, "salir.seguir")}</ModalBtn>
      </div>
    </ModalShell>
  );
}
