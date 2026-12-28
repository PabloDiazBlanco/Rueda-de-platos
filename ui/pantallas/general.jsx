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
import { AjustesView } from "../ajustes/ajustes.jsx";
import { CompartirView, FeedbackView } from "../ajustes/compartir.jsx";
import { CuentaView } from "../ajustes/cuenta.jsx";
import { FitdraftView } from "../ajustes/fitdraft.jsx";
import { FondoView } from "../ajustes/fondo.jsx";
import { IdiomaView } from "../ajustes/idioma.jsx";
import { LicenciasView } from "../ajustes/licencias.jsx";
import { NotificacionesView } from "../ajustes/notificaciones.jsx";
import { PantallaInicioView } from "../ajustes/pantalla-inicio.jsx";
import { PrivacidadView } from "../ajustes/privacidad.jsx";
import { AvisoActividad } from "../entreno/aviso-actividad.jsx";

export const PANTALLAS_GENERALES = {
  // El punto rojo de «¿Qué tengo?» sale del mismo cálculo que el aviso que hay dentro: si está uno, está el otro. Cerrar el de dentro no lo apaga,
  // porque lo que se acaba se sigue acabando.
  inicio: ({ marco, data, idioma, premium, empezar, menuCompleto, menuSimple, despensa, apariencia }) => (
    <InicioView
      marco={marco} empezar={empezar} apariencia={apariencia} perfil={data.perfil} premium={premium} avisos={{ despensa: despensa.alertas.length > 0 }}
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

  // Con `params: { ajuste }` (el buscador), un apartado se abre con ese ajuste a la vista (ui/ajustes/filas.jsx).
  ajustes: ({ data, idioma, cuerpo, entrar }) => <AjustesView perfil={data.perfil} periodo={cuerpo.periodo} entrar={entrar} idioma={idioma} />,

  "ajustes-inicio": ({ idioma, apariencia, entrar, empezar, params }) => (
    <PantallaInicioView apariencia={apariencia} entrar={entrar} empezar={empezar} params={params} idioma={idioma} />
  ),

  "ajustes-fondo": ({ idioma, apariencia, params }) => <FondoView apariencia={apariencia} params={params} idioma={idioma} />,

  "ajustes-idioma": ({ data, idioma, perfil, params }) => <IdiomaView perfil={data.perfil} onSave={perfil.savePerfil} params={params} idioma={idioma} />,

  "ajustes-notificaciones": ({ data, idioma, perfil, premium, params }) => (
    <NotificacionesView perfil={data.perfil} data={data} premium={premium} onSave={perfil.savePerfil} params={params} idioma={idioma} />
  ),

  "ajustes-fitdraft": ({ data, idioma, perfil, entreno, params }) => (
    <FitdraftView perfil={data.perfil} onSave={perfil.savePerfil} entreno={entreno} params={params} idioma={idioma} />
  ),

  "ajustes-privacidad": ({ idioma, cuerpo, entrar, params }) => <PrivacidadView periodo={cuerpo.periodo} entrar={entrar} params={params} idioma={idioma} />,

  "ajustes-licencias": ({ idioma, params }) => <LicenciasView params={params} idioma={idioma} />,

  "ajustes-cuenta": ({ idioma, perfil, params }) => <CuentaView onRepetirCuestionario={perfil.repetirCuestionarioCatalogo} params={params} idioma={idioma} />,

  // Ayuda. Desde la ficha de un ejercicio llega con `params: { categoria: "ejercicio",
  // ejercicioId }`, y la pantalla ofrece arriba el correo ya rellenado con ese ejercicio.
  feedback: ({ idioma, params, entreno, entrar }) => {
    const id = params && params.categoria === "ejercicio" ? params.ejercicioId : null;
    const e = id ? entreno.ejercicioDe(id) : null;
    return <FeedbackView idioma={idioma} ejercicio={id ? { id, nombre: nombreEjercicio(e || id, idioma) } : null} onCompartir={() => entrar("compartir")} />;
  },

  compartir: ({ idioma }) => <CompartirView idioma={idioma} />,
};
