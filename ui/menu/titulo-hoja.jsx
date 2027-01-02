// ---------- ui/menu/titulo-hoja.jsx ----------
// El título de las hojas del menú, a la izquierda y en grande, como en los bocetos. Se pasa como `cabecera` de `HojaInferior` (ui/comun/hoja.jsx), que así lleva
// el aspecto nuevo; `CabeceraHoja`, la común, es para las que tienen un dibujo al lado o van centradas.
import React from "react";
import { FUENTE_TITULOS } from "../estilos.js";

export const TituloDeHoja = ({ children }) => (
  <h2 style={{ margin: "0 0 12px", fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 24, lineHeight: 1.2, color: "var(--green-dark)" }}>{children}</h2>
);
