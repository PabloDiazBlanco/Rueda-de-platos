// ---------- ui/ajustes/descargar.jsx ----------
// «Descargar una copia de mis datos» (etapa 4 de la auditoría, punto 12b): un ZIP con todo lo de la cuenta (ui/ajustes/exportar.js). Está en
// Ajustes › Privacidad y en ningún otro sitio de la app, pero allí sale también dentro de las dos ventanas que borran algo, que ofrecen guardar
// antes una copia: es la misma descarga, con dos caras.
import React, { useState } from "react";
import { Download } from "lucide-react";
import { t } from "i18n";
import { ModalBtn } from "../comun/modal.jsx";
import { descargarTodosMisDatos } from "./exportar.js";
import { FilaAccion, Nota } from "./filas.jsx";

// Preparando (no se puede pulsar otra vez), descargado o el error. Desde R4 · S4b todo se lee del servidor (ver descargarTodosMisDatos): no recibe
// los hooks.
function useDescarga(idioma) {
  const [estado, setEstado] = useState(null); // null | "preparando" | { ok: nombre } | { error: "lectura" | "otro" }
  const preparando = estado === "preparando";

  async function descargar() {
    if (preparando) return;
    setEstado("preparando");
    try {
      const { nombre } = await descargarTodosMisDatos(idioma);
      setEstado({ ok: nombre });
    } catch (e) {
      if (!(e && e.lectura)) console.warn("Descargar mis datos:", (e && e.message) || e);
      setEstado({ error: e && e.lectura ? "lectura" : "otro" });
    }
  }
  const nota = estado && (
    <Nota estado error={!!estado.error}>
      {preparando && t(idioma, "ajustes.privacidad.preparando")}
      {estado.ok && t(idioma, "ajustes.privacidad.descargado", { archivo: estado.ok })}
      {estado.error === "lectura" && t(idioma, "ajustes.privacidad.errorLectura")}
      {estado.error === "otro" && t(idioma, "ajustes.privacidad.errorDescarga")}
    </Nota>
  );
  return { descargar, preparando, nota };
}

export function FilaDescargar({ idioma }) {
  const { descargar, preparando, nota } = useDescarga(idioma);
  return <FilaAccion ajuste="descargar" titulo={t(idioma, "perfilRoot.descargarDatos")} ocupada={preparando} onClick={descargar}>{nota}</FilaAccion>;
}

// En una ventana, encima de sus botones: por qué conviene y el botón.
export function DescargarAntes({ idioma }) {
  const { descargar, preparando, nota } = useDescarga(idioma);
  return (
    <>
      <Nota>{t(idioma, "ajustes.privacidad.retirarCopia")}</Nota>
      <div style={{ display: "flex", margin: "8px 0" }}>
        <ModalBtn onClick={descargar} variant="ghost" disabled={preparando}>
          <span style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--green-dark)" }}><Download size={14} aria-hidden="true" /> {t(idioma, "perfilRoot.descargarDatos")}</span>
        </ModalBtn>
      </div>
      {nota}
    </>
  );
}
