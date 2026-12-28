// ---------- ui/perfil/actividad.jsx ----------
// Perfil › Objetivo y actividad: el tipo de día a día, los entrenamientos habituales, la etapa (volumen, definición, mantenimiento) y cuándo se
// entrena. Es lo que se **declara**, y de ahí salen los objetivos; los pasos de cada día son otra cosa y tienen su pantalla (ui/cuerpo/pasos.jsx).
import React, { useState } from "react";
import { NIVELES_ACTIVIDAD_LEGACY } from "objetivos";
import { uid } from "comun";
import { t } from "i18n";
import { SectionIntro } from "../comun/tarjetas.jsx";
import { ActividadDiariaFields } from "./campos.jsx";
import { MomentoEntrenoFields } from "./preentreno.jsx";
import { useGuardarPerfil, BotonGuardar } from "./guardar.jsx";

// `aviso` (opcional): el aviso de actividad del módulo de entreno (ui/entreno/aviso-actividad.jsx), que
// llega ya montado desde ui/pantallas/ para que este archivo no dependa del entreno.
export function ActividadDiariaView({ perfil, onSave, idioma, aviso }) {
  const [palBase, setPalBase] = useState(
    perfil?.palBase ?? (perfil?.actividad ? NIVELES_ACTIVIDAD_LEGACY[perfil.actividad]?.palBaseKey : null) ?? "escritorio"
  );
  const [entrenamientos, setEntrenamientos] = useState(
    (perfil?.entrenamientos || []).map((e) => ({ id: uid(), ...e }))
  );
  const [objetivo, setObjetivo] = useState(perfil?.objetivo ?? "mantenimiento");
  // D3: cuándo se entrena (para la recomendación de preentreno).
  const [momentoEntreno, setMomentoEntreno] = useState({
    diasEntreno: perfil?.diasEntreno || [], horaEntreno: perfil?.horaEntreno ?? null, entrenoComida: perfil?.entrenoComida ?? null,
  });
  const { guardar, guardado, setGuardado } = useGuardarPerfil(perfil, onSave, [palBase, entrenamientos, objetivo, momentoEntreno]);

  const alGuardar = () => guardar({
    ...momentoEntreno,
    palBase,
    entrenamientos: entrenamientos
      .filter((e) => e.horas && e.frecuenciaSemanal)
      .map((e) => ({ tipo: e.tipo, horas: Number(e.horas), frecuenciaSemanal: Number(e.frecuenciaSemanal) })),
    objetivo,
  });

  return (
    <>
      {aviso && <div style={{ maxWidth: 480 }}>{aviso}</div>}
      <SectionIntro text={t(idioma, "actividadDiaria.intro")} />
      <div style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, padding: "18px 18px 20px", maxWidth: 480 }}>
        <ActividadDiariaFields
          palBase={palBase} setPalBase={setPalBase}
          entrenamientos={entrenamientos} setEntrenamientos={setEntrenamientos}
          objetivo={objetivo} setObjetivo={setObjetivo}
          sexo={perfil?.sexo} anioNacimiento={perfil?.anioNacimiento} altura={perfil?.altura} peso={perfil?.peso}
          idioma={idioma}
        />
        <MomentoEntrenoFields
          valor={{ ...momentoEntreno, repartoComidas: perfil?.repartoComidas }}
          onCambio={(parcial) => { setMomentoEntreno((v) => ({ ...v, ...parcial })); setGuardado(false); }}
          comidas={Object.keys(perfil?.repartoComidas || {})}
          idioma={idioma}
        />
      </div>
      <BotonGuardar onClick={alGuardar} guardado={guardado} idioma={idioma} />
    </>
  );
}
