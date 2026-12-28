// ---------- ui/perfil/datos.jsx ----------
// Perfil › Tus datos: nombre, sexo, año de nacimiento, altura y peso. El día a día y los entrenos (actividad.jsx) y el reparto de comidas
// (reparto-comidas.jsx) tienen su pantalla. El idioma llega como prop: lo decide Ajustes.
import React, { useState } from "react";
import { t } from "i18n";
import { anioDeclarado } from "consentimientos";
import { SectionIntro } from "../comun/tarjetas.jsx";
import { DatosPersonalesFields, anioNacimientoValido } from "./campos.jsx";
import { useGuardarPerfil, BotonGuardar } from "./guardar.jsx";

export function DatosView({ perfil, onSave, idioma }) {
  const [nombre, setNombre] = useState(perfil?.nombre ?? "");
  const [sexo, setSexo] = useState(perfil?.sexo ?? "mujer");
  // Quien se saltó el asistente de alta no tiene año en el perfil: se parte del que declaró en «Antes de empezar».
  const [anioNacimiento, setAnioNacimiento] = useState(perfil?.anioNacimiento ?? anioDeclarado(window.consentimientos) ?? "");
  const [altura, setAltura] = useState(perfil?.altura ?? "");
  const [peso, setPeso] = useState(perfil?.peso ?? "");
  const { guardar, guardado } = useGuardarPerfil(perfil, onSave, [nombre, sexo, anioNacimiento, altura, peso]);

  // El año tiene que ser de alguien con la edad mínima (etapa 2 de la auditoría, L18): antes valía cualquiera.
  const valido = anioNacimientoValido(anioNacimiento) && altura && peso;

  function alGuardar() {
    if (!valido) return;
    guardar({ nombre: nombre.trim(), sexo, anioNacimiento: Number(anioNacimiento), altura: Number(altura), peso: Number(peso) });
  }

  return (
    <>
      <SectionIntro text={t(idioma, "perfilView.intro")} />
      <div style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, padding: "18px 18px 20px", maxWidth: 480 }}>
        <DatosPersonalesFields
          nombre={nombre} setNombre={setNombre}
          sexo={sexo} setSexo={setSexo}
          anioNacimiento={anioNacimiento} setAnioNacimiento={setAnioNacimiento}
          altura={altura} setAltura={setAltura}
          peso={peso} setPeso={setPeso}
          idioma={idioma}
        />
      </div>
      <BotonGuardar onClick={alGuardar} valido={valido} guardado={guardado} idioma={idioma} />
    </>
  );
}
