// ---------- ui/ajustes/pantalla-inicio.jsx ----------
// Ajustes › Pantalla de inicio: el fondo, y volver a como estaba al principio.
import React, { useState } from "react";
import { t } from "i18n";
import { Confirmar } from "../comun/confirmar.jsx";
import { BASE } from "../marco/navegacion.js";
import { Apartado, FilaAccion, FilaEntra, Grupo } from "./filas.jsx";

// Al volver a como estaba se va al inicio, que es donde se ve.
export function PantallaInicioView({ apariencia, entrar, empezar, params, idioma }) {
  const [preguntando, setPreguntando] = useState(false);
  function volver() {
    setPreguntando(false);
    apariencia.volverAlPrincipio();
    empezar(BASE);
  }
  return (
    <Apartado params={params}>
      <Grupo titulo={t(idioma, "ajustes.inicio.aspecto")}>
        <FilaEntra titulo={t(idioma, "ajustes.fondo")} valor={t(idioma, "ajustes.fondo." + apariencia.fondo.cual)} onClick={() => entrar("ajustes-fondo")} />
      </Grupo>
      <Grupo pie={t(idioma, "ajustes.inicio.volverPie")}>
        <FilaAccion ajuste="volver-al-principio" titulo={t(idioma, "ajustes.inicio.volver")} onClick={() => setPreguntando(true)} />
      </Grupo>
      {preguntando && (
        <Confirmar titulo={t(idioma, "ajustes.inicio.volver")} si={t(idioma, "ajustes.inicio.volverSi")} onSi={volver} onNo={() => setPreguntando(false)} idioma={idioma}>
          {t(idioma, "ajustes.inicio.volverTexto")}
        </Confirmar>
      )}
    </Apartado>
  );
}
