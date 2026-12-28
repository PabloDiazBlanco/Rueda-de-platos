// ---------- ui/ajustes/fitdraft.jsx ----------
// Ajustes › FitDraft: los gustos de entreno (ui/entreno/ajustes.jsx) y el avatar del gimnasio dibujado. Aquí lleva también «Ajustes de entreno», en
// la pantalla Entrenar.
import React from "react";
import { t } from "i18n";
import { ElegirAvatar, avatarDePerfil } from "../comun/avatar.jsx";
import { AjustesDeEntreno } from "../entreno/ajustes.jsx";
import { Apartado, Fila, Grupo } from "./filas.jsx";

export function FitdraftView({ perfil, onSave, entreno, params, idioma }) {
  return (
    <Apartado params={params}>
      <AjustesDeEntreno entreno={entreno} idioma={idioma} />
      {/* Sin perfil (se ha saltado el alta) no sale: elegirlo guardaría un perfil con el avatar y nada más. */}
      {perfil && (
        <Grupo titulo={t(idioma, "fitdraft.avatar.titulo")} pie={t(idioma, "fitdraft.avatar.ayuda")}>
          <Fila ajuste="avatar" style={{ padding: 12 }}>
            <ElegirAvatar valor={avatarDePerfil(perfil)} onCambio={(avatar) => onSave({ ...perfil, avatar }, perfil)} idioma={idioma} />
          </Fila>
        </Grupo>
      )}
    </Apartado>
  );
}
