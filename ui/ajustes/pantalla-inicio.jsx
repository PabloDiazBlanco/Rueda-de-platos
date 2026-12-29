// ---------- ui/ajustes/pantalla-inicio.jsx ----------
// Ajustes › Pantalla de inicio: el fondo, ordenar los iconos, y volver a como estaba al principio. Los iconos se ordenan en el propio inicio
// (ui/estado/ordenar.js), y aquí se dice cómo empezar: allí no hay nada que lo cuente.
import React, { useState } from "react";
import { t } from "i18n";
import { Confirmar } from "../comun/confirmar.jsx";
import { BASE } from "../marco/navegacion.js";
import { Apartado, FilaAccion, FilaEntra, Grupo } from "./filas.jsx";

// `irAOrdenar(que)`: va al inicio y empieza a ordenar (`entrar`, ui/estado/ordenar.js). Al volver a como estaba también se va al inicio, que es donde se ve.
export function PantallaInicioView({ apariencia, entrar, empezar, irAOrdenar, params, idioma }) {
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
      <Grupo titulo={t(idioma, "ajustes.inicio.iconos")} pie={t(idioma, "ajustes.inicio.iconosPie")}>
        <FilaEntra ajuste="ordenar-iconos" titulo={t(idioma, "ajustes.inicio.ordenar")} onClick={() => irAOrdenar()} />
        <FilaEntra ajuste="ventana" titulo={t(idioma, "ajustes.inicio.ventana")} onClick={() => irAOrdenar("ventana")} />
        <FilaEntra ajuste="acceso" titulo={t(idioma, "ajustes.inicio.acceso")} onClick={() => irAOrdenar("acceso")} />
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
