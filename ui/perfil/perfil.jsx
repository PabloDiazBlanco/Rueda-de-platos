// ---------- ui/perfil/perfil.jsx ----------
// Pantallas de Perfil (datos personales) y Actividad diaria.
import React, { useState, useRef } from "react";
import { NIVELES_ACTIVIDAD_LEGACY } from "objetivos";
import { uid } from "comun";
import { t } from "i18n";
import { anioDeclarado } from "consentimientos";
import { SectionIntro } from "../comun/tarjetas.jsx";
import { DatosPersonalesFields, ActividadDiariaFields, anioNacimientoValido } from "./campos.jsx";
import { MomentoEntrenoFields } from "./preentreno.jsx";
import { TusEtapas } from "./etapas.jsx";
import { FUENTE_TEXTO } from "../estilos.js";
import { useSinGuardar } from "../comun/a-medias.js";

// Pestaña "Perfil": desde la Tanda 2 del rediseño de navegación, solo datos personales — actividad
// diaria (ActividadDiariaView) y reparto de comidas (RepartoComidasView) son destinos propios en
// el menú lateral. idioma llega como prop (lo decide Ajustes, ver SettingsView). Debajo, «Tus etapas» (etapas.jsx), con el
// historial de `decisiones`.
export function PerfilView({ perfil, decisiones, onSave, idioma }) {
  const [nombre, setNombre] = useState(perfil?.nombre ?? "");
  const [sexo, setSexo] = useState(perfil?.sexo ?? "mujer");
  // Quien se saltó el asistente de alta no tiene año en el perfil: se parte del que declaró en «Antes de empezar».
  const [anioNacimiento, setAnioNacimiento] = useState(perfil?.anioNacimiento ?? anioDeclarado(window.consentimientos) ?? "");
  const [altura, setAltura] = useState(perfil?.altura ?? "");
  const [peso, setPeso] = useState(perfil?.peso ?? "");
  const [saved, setSaved] = useState(false);
  // La copia del perfil de la que parte el formulario (la de cuando se abrió, o la última guardada desde aquí): al guardar
  // solo se manda lo cambiado desde ella (R4, S2b; ui/estado/perfil.js). Los campos no se ponen al día con lo que llega
  // de otro aparato mientras la pantalla está abierta, pero tampoco lo pisan: si aquí no se ha tocado el peso, el que ha
  // puesto el otro aparato (al cerrar un ciclo, por ejemplo) se queda.
  const antes = useRef(perfil);
  const yaGuardado = useSinGuardar([nombre, sexo, anioNacimiento, altura, peso]);

  // El año tiene que ser de alguien con la edad mínima (etapa 2 de la auditoría, L18): antes valía cualquiera.
  const valid = anioNacimientoValido(anioNacimiento) && altura && peso;

  function handleSave() {
    if (!valid) return;
    // Se parte de "...perfil" y no de un objeto construido desde cero: los campos que editan Ajustes, Actividad diaria
    // o Reparto de comidas van tal cual, y savePerfil no manda lo que no ha cambiado.
    const nuevo = {
      ...perfil,
      nombre: nombre.trim(),
      sexo,
      anioNacimiento: Number(anioNacimiento),
      altura: Number(altura),
      peso: Number(peso),
    };
    const r = onSave(nuevo, antes.current);
    if (r === "aplicada" || r === "hecha") {
      antes.current = nuevo;
      yaGuardado();
    }
    setSaved(true);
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

      <div style={{ maxWidth: 480 }}>
        <button
          onClick={handleSave}
          disabled={!valid}
          style={{
            width: "100%", marginTop: 18, fontFamily: FUENTE_TEXTO, fontSize: 14, fontWeight: 700,
            color: "#fff", background: valid ? "var(--green)" : "var(--line)", border: "none",
            borderRadius: 9, padding: "12px", cursor: valid ? "pointer" : "default",
          }}
        >
          {t(idioma, "perfilView.guardarCambios")}
        </button>

        {saved && (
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

      <TusEtapas decisiones={decisiones} idioma={idioma} />
    </>
  );
}

// Actividad diaria: destino propio en el menú lateral desde la Tanda 2 — antes vivía dentro de
// Perfil. Mismo patrón de guardado que el resto de pantallas nacidas de partir Perfil (ver el
// comentario de handleSave en PerfilView, arriba): siempre "...perfil" como base.
// `aviso` (opcional): el aviso de actividad del módulo de entreno (ui/entreno/aviso-actividad.jsx), que
// llega ya montado desde ui/pantallas.jsx para que este archivo no dependa del entreno.
// `pasos` (26-oct-2026): la tarjeta de los pasos (ui/cuerpo/pasos.jsx), que se guarda sola, sin
// depender del botón de guardar de esta pantalla; va al final.
export function ActividadDiariaView({ perfil, onSave, idioma, aviso, pasos }) {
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
  const [saved, setSaved] = useState(false);
  // Como en PerfilView: al guardar solo se manda lo cambiado desde la copia de la que parte el formulario.
  const antes = useRef(perfil);
  const yaGuardado = useSinGuardar([palBase, entrenamientos, objetivo, momentoEntreno]);

  function handleSave() {
    const nuevo = {
      ...perfil,
      ...momentoEntreno,
      palBase,
      entrenamientos: entrenamientos
        .filter((e) => e.horas && e.frecuenciaSemanal)
        .map((e) => ({ tipo: e.tipo, horas: Number(e.horas), frecuenciaSemanal: Number(e.frecuenciaSemanal) })),
      objetivo,
    };
    const r = onSave(nuevo, antes.current);
    if (r === "aplicada" || r === "hecha") {
      antes.current = nuevo;
      yaGuardado();
    }
    setSaved(true);
  }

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
          onCambio={(parcial) => { setMomentoEntreno((v) => ({ ...v, ...parcial })); setSaved(false); }}
          comidas={Object.keys(perfil?.repartoComidas || {})}
          idioma={idioma}
        />
      </div>

      <div style={{ maxWidth: 480 }}>
        <button
          onClick={handleSave}
          style={{
            width: "100%", marginTop: 18, fontFamily: FUENTE_TEXTO, fontSize: 14, fontWeight: 700,
            color: "#fff", background: "var(--green)", border: "none",
            borderRadius: 9, padding: "12px", cursor: "pointer",
          }}
        >
          {t(idioma, "perfilView.guardarCambios")}
        </button>

        {saved && (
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
      {pasos}
    </>
  );
}
