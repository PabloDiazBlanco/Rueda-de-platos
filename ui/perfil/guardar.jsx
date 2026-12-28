// ---------- ui/perfil/guardar.jsx ----------
// Lo que comparten las tres pantallas de Perfil que se guardan con un botón (Tus datos, Objetivo y actividad, Reparto de comidas): mandar solo lo
// que se ha cambiado, saber si queda algo sin guardar y el botón «Guardar cambios» con su «Perfil actualizado».
import React, { useState, useRef } from "react";
import { t } from "i18n";
import { useSinGuardar } from "../comun/a-medias.js";
import { FUENTE_TEXTO } from "../estilos.js";

// `campos`: lo que se edita en la pantalla. Devuelve `guardar(cambios)`, con los campos del perfil que lleva esta pantalla.
export function useGuardarPerfil(perfil, onSave, campos) {
  const [guardado, setGuardado] = useState(false);
  // La copia del perfil de la que parte el formulario (la de cuando se abrió, o la última guardada desde aquí): al guardar
  // solo se manda lo cambiado desde ella (R4, S2b; ui/estado/perfil.js). Los campos no se ponen al día con lo que llega
  // de otro aparato mientras la pantalla está abierta, pero tampoco lo pisan: si aquí no se ha tocado el peso, el que ha
  // puesto el otro aparato (al cerrar un ciclo, por ejemplo) se queda.
  const antes = useRef(perfil);
  const yaGuardado = useSinGuardar(campos);

  function guardar(cambios) {
    // Se parte de "...perfil" y no de un objeto construido desde cero: los campos que editan Ajustes y las otras
    // pantallas de Perfil van tal cual, y savePerfil no manda lo que no ha cambiado.
    const nuevo = { ...perfil, ...cambios };
    const r = onSave(nuevo, antes.current);
    if (r === "aplicada" || r === "hecha") {
      antes.current = nuevo;
      yaGuardado();
    }
    setGuardado(true);
  }
  return { guardar, guardado, setGuardado };
}

export function BotonGuardar({ onClick, valido = true, guardado, idioma }) {
  return (
    <div style={{ maxWidth: 480 }}>
      <button
        onClick={onClick}
        disabled={!valido}
        style={{
          width: "100%", marginTop: 18, fontFamily: FUENTE_TEXTO, fontSize: 14, fontWeight: 700,
          color: "#fff", background: valido ? "var(--green)" : "var(--line)", border: "none",
          borderRadius: 9, padding: "12px", cursor: valido ? "pointer" : "default",
        }}
      >
        {t(idioma, "perfilView.guardarCambios")}
      </button>

      {guardado && (
        <div
          style={{
            fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--green-dark)",
            background: "var(--green-soft)", borderRadius: 8, padding: "9px 12px", marginTop: 10,
          }}
        >
          {t(idioma, "perfilView.guardadoOk")}
        </div>
      )}
    </div>
  );
}
