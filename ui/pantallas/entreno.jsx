// ---------- ui/pantallas/entreno.jsx ----------
// Las pantallas de FitDraft (ui/entreno/). La sesión en curso no está aquí: es una capa a pantalla completa que pinta app.jsx encima de cualquier
// pantalla. Cómo funciona la tabla, en ui/pantallas.jsx.
import React from "react";
import { EntrenarView } from "../entreno/inicio.jsx";
import { EjerciciosView } from "../entreno/ejercicios.jsx";
import { RutinasView } from "../entreno/rutinas.jsx";
import { EditorRutinaView } from "../entreno/editor-rutina.jsx";
import { HistorialView, DetalleSesionView } from "../entreno/historial.jsx";
import { FichaEjercicioView } from "../entreno/ficha.jsx";
import { ProgresoView } from "../entreno/progreso.jsx";
import { AvisoActividad } from "../entreno/aviso-actividad.jsx";
import { AvisoGrupos } from "../entreno/aviso-grupos.jsx";

export const PANTALLAS_ENTRENO = {
  // Arriba, los avisos: el de actividad (lo registrado frente a lo declarado) y el de grupos musculares
  // que llevan 3 semanas sin entrenarse (G8).
  entreno: ({ data, idioma, entreno, entrar }) => (
    <EntrenarView
      entreno={entreno}
      idioma={idioma}
      entrar={entrar}
      aviso={<><AvisoActividad entreno={entreno} data={data} idioma={idioma} entrar={entrar} /><AvisoGrupos entreno={entreno} idioma={idioma} /></>}
    />
  ),
  "entreno-rutinas": ({ idioma, entreno, entrar }) => <RutinasView entreno={entreno} idioma={idioma} entrar={entrar} />,
  // Editor de una rutina: `params.id` (null = nueva).
  "entreno-rutina": ({ idioma, entreno, volverA, params }) => (
    <EditorRutinaView entreno={entreno} idioma={idioma} volverA={volverA} params={params} />
  ),
  "entreno-ejercicios": ({ idioma, entreno, entrar }) => (
    <EjerciciosView entreno={entreno} idioma={idioma} onAbrir={(id) => entrar("entreno-ejercicio", { id })} />
  ),
  // Ficha de un ejercicio: `params.id`.
  "entreno-ejercicio": ({ idioma, entreno, entrar, volverA, params }) => (
    <FichaEjercicioView entreno={entreno} idioma={idioma} entrar={entrar} volverA={volverA} params={params} />
  ),
  "entreno-historial": ({ idioma, entreno, entrar }) => <HistorialView entreno={entreno} idioma={idioma} entrar={entrar} />,
  // Detalle de una sesión terminada: `params` = { id, inicio } (el inicio dice en qué mes buscarla).
  "entreno-sesion": ({ idioma, entreno, entrar, volverA, params }) => (
    <DetalleSesionView entreno={entreno} idioma={idioma} entrar={entrar} volverA={volverA} params={params} />
  ),
  "entreno-progreso": ({ idioma, entreno }) => <ProgresoView entreno={entreno} idioma={idioma} />,
};
