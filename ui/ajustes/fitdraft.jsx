// ---------- ui/ajustes/fitdraft.jsx ----------
// Ajustes › FitDraft: los gustos de entreno (ui/entreno/ajustes.jsx). Aquí lleva también «Ajustes de entreno», en la pantalla Entrenar.
import React from "react";
import { AjustesDeEntreno } from "../entreno/ajustes.jsx";
import { Apartado } from "./filas.jsx";

export const FitdraftView = ({ entreno, params, idioma }) => (
  <Apartado params={params}>
    <AjustesDeEntreno entreno={entreno} idioma={idioma} />
  </Apartado>
);
