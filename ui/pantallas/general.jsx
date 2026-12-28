// ---------- ui/pantallas/general.jsx ----------
// Las pantallas que no son de ningún área: el inicio, Perfil, Premium, Ajustes y Ayuda. Cómo funciona la tabla, en ui/pantallas.jsx.
import React from "react";
import { nombreEjercicio } from "entreno-nombres";
import { InicioView } from "../inicio/inicio.jsx";
import { PerfilRaizView } from "../perfil/perfil-raiz.jsx";
import { DatosView } from "../perfil/datos.jsx";
import { ActividadDiariaView } from "../perfil/actividad.jsx";
import { ObjetivosView } from "../perfil/objetivos.jsx";
import { RepartoComidasView } from "../perfil/reparto-comidas.jsx";
import { EtapasView } from "../perfil/etapas.jsx";
import { PremiumView } from "../premium/premium.jsx";
import { SettingsView } from "../ajustes/ajustes.jsx";
import { CompartirView, FeedbackView } from "../ajustes/compartir.jsx";
import { AvisoActividad } from "../entreno/aviso-actividad.jsx";

export const PANTALLAS_GENERALES = {
  // El punto rojo de «¿Qué tengo?» sale del mismo cálculo que el aviso que hay dentro: si está uno, está el otro. Cerrar el de dentro no lo apaga,
  // porque lo que se acaba se sigue acabando.
  inicio: ({ data, idioma, premium, empezar, menuCompleto, menuSimple, despensa }) => (
    <InicioView
      empezar={empezar} perfil={data.perfil} premium={premium} avisos={{ despensa: despensa.alertas.length > 0 }}
      menuCompleto={menuCompleto} menuSimple={menuSimple} idioma={idioma}
    />
  ),

  perfil: ({ idioma, entrar }) => <PerfilRaizView entrar={entrar} idioma={idioma} />,

  "perfil-datos": ({ data, idioma, perfil }) => <DatosView perfil={data.perfil} onSave={perfil.savePerfil} idioma={idioma} />,

  // Arriba, el aviso de actividad (si lo hay): lo registrado frente a lo declarado aquí.
  "actividad-diaria": ({ data, idioma, perfil, entreno, entrar }) => (
    <ActividadDiariaView
      perfil={data.perfil}
      onSave={perfil.savePerfil}
      idioma={idioma}
      aviso={<AvisoActividad entreno={entreno} data={data} idioma={idioma} entrar={entrar} enActividad />}
    />
  ),

  "perfil-objetivos": ({ data, idioma }) => <ObjetivosView perfil={data.perfil} idioma={idioma} />,

  "reparto-comidas": ({ data, idioma, perfil }) => (
    <RepartoComidasView perfil={data.perfil} onSave={perfil.savePerfil} idioma={idioma} />
  ),

  "perfil-etapas": ({ data, idioma }) => <EtapasView decisiones={data.decisiones} idioma={idioma} />,

  "perfil-premium": ({ idioma, premium }) => <PremiumView premium={premium} idioma={idioma} />,

  // Con `params: { seccion: "entreno" }` se abre ya en los ajustes de entreno (que viven aquí desde el
  // 25-oct-2026; antes eran el destino `entreno-ajustes`, que ya no existe).
  ajustes: ({ data, idioma, perfil, entreno, cuerpo, params }) => (
    <SettingsView
      perfil={data.perfil} data={data} onSave={perfil.savePerfil} onRepetirCuestionario={perfil.repetirCuestionarioCatalogo}
      entreno={entreno} periodo={cuerpo.periodo} params={params} idioma={idioma}
    />
  ),

  // Ayuda. Desde la ficha de un ejercicio llega con `params: { categoria: "ejercicio",
  // ejercicioId }`, y la pantalla ofrece arriba el correo ya rellenado con ese ejercicio.
  feedback: ({ idioma, params, entreno, entrar }) => {
    const id = params && params.categoria === "ejercicio" ? params.ejercicioId : null;
    const e = id ? entreno.ejercicioDe(id) : null;
    return <FeedbackView idioma={idioma} ejercicio={id ? { id, nombre: nombreEjercicio(e || id, idioma) } : null} onCompartir={() => entrar("compartir")} />;
  },

  compartir: ({ idioma }) => <CompartirView idioma={idioma} />,
};
