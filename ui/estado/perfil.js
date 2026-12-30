// ---------- ui/estado/perfil.js ----------
// Hook del perfil y del alta: guardar el perfil (recalculando los objetivos), los pasos del alta
// (asistente de perfil y cuestionario de catálogo) y repetir el cuestionario desde Ajustes.
//
// Desde R4 (subtarea S2b) cada uno es una operación del motor de sincronización (logica/datos-operaciones.js; `datos`,
// lo que da useDatos: `hacer` y `actual`), en vez de un `setData` que reescribía los datos enteros. Las reglas de cada
// una (qué pasa si otro aparato cambió lo mismo, el alta en dos aparatos a la vez) están en su comentario allí. Cada
// función devuelve el resultado del motor («aplicada», «hecha», «descartada», «bloqueado» o «error»).
import { fechaISO } from "peso";
import { opPerfil, opRepetirCuestionario } from "datos-operaciones";

// El año, para la edad de los objetivos, y el día, para el historial de decisiones (logica/decisiones.js): los dos de quien lo hace.
const deHoy = () => {
  const hoy = new Date();
  return { anio: hoy.getFullYear(), fecha: fechaISO(hoy) };
};

// `alCrear`: qué hacer cuando la cuenta estrena perfil, que es guardar su muñeco (app.jsx; logica/apariencia-operaciones.js, `estrenarAspecto`). Se
// estrena al acabar el asistente del alta o, si se saltó, la primera vez que se guarda algo en Perfil. Va en otra operación, detrás de la del perfil, y no
// dentro de `guardarPerfilInicial`: esa ya está publicada, y una copia vieja de la app la aplicaría a su manera. Sin conexión, «aplicada» es solo aquí: si
// otro aparato ya puso un perfil, esta se descarta al llegar. Por eso es la del muñeco la que mira, al llegar también, si ya hay otro.
export function usePerfil(datos, { alCrear }) {
  const hacer = (o) => (o ? datos.hacer(o.nombre, o.args) : "hecha");
  const siSeEstrena = (resultado) => {
    if (resultado === "aplicada") alCrear();
    return resultado;
  };
  // Lo que termina el alta apunta además la zona horaria en ese momento: si esperara a la próxima vez que se abra la app, quien se
  // da de alta el lunes y vuelve el jueves no tendría zona de esos días, y ya no se podría saber.
  const terminarAlta = (nombre, args) => {
    const resultado = datos.hacer(nombre, args);
    datos.apuntarDecisiones();
    return resultado;
  };

  // Guarda el perfil (Tus datos, Objetivo y actividad, Reparto de comidas, Ajustes) y recalcula los objetivos con él. Manda
  // **solo los campos que la pantalla ha cambiado** desde `antes`, la copia del perfil de la que partió (la de cuando se
  // abrió el formulario, o la que extiende con `...perfil`): un formulario abierto desde hace rato no devuelve los valores
  // viejos de lo que no ha tocado (diseño de R4, §5.3). Sin `antes`, lo que se ve ahora. Si la etapa
  // (mantenimiento/volumen/definición) cambia, la calibración del peso vuelve a 0: estaba pensada para la intensidad de
  // la etapa anterior. Si no ha cambiado nada, no hace nada.
  // Ya no marca `perfilOnboardingDone`: solo se llega aquí con el alta terminada (antes, app.jsx enseña el alta), y con
  // dos aparatos terminaría el «Repetir el cuestionario» que el otro tuviera a medias (logica/datos-operaciones.js,
  // editarPerfil).
  function savePerfil(perfil, antes) {
    const actual = datos.actual(), hecho = hacer(opPerfil(actual, perfil, antes, deHoy()));
    return actual && actual.perfil ? hecho : siSeEstrena(hecho);
  }
  // «Saltar» en el asistente de perfil del alta: termina el alta sin perfil.
  function skipPerfil() {
    return terminarAlta("saltarPerfil", {});
  }

  // El final del asistente de perfil (ProfileOnboarding): guarda el perfil entero y sus objetivos, sin marcar
  // perfilOnboardingDone, para pasar al cuestionario de catálogo justo después sin que el gate del componente principal
  // salte ya a la app completa. Si otro aparato de la cuenta ya ha puesto un perfil, lo de aquí no se guarda y sale el
  // aviso de un cambio descartado (D-R4-2).
  function guardarPerfilInicial(perfil) {
    return siSeEstrena(datos.hacer("guardarPerfilInicial", { perfil, ...deHoy() }));
  }

  // Cierra el alta del todo: los ingredientes que haya elegido el cuestionario de catálogo pasan a ser la lista (o
  // ninguno, si llega vacía porque no se seleccionó ningún alimento), y ya sí se marca perfilOnboardingDone.
  function completarOnboardingConCatalogo(ingredients) {
    return terminarAlta("terminarAltaConCatalogo", { ingredientes: ingredients || [] });
  }

  // "Saltar todo" desde el cuestionario de catálogo: el catálogo se queda tal cual estaba (ingredients/blocks vacíos,
  // de los datos de partida): se podrá configurar más adelante desde Configuración de comidas, sin prisa.
  function saltarCatalogoOnboarding() {
    return terminarAlta("saltarCatalogoAlta", {});
  }

  // Repetir el cuestionario de catálogo desde Ajustes (por si alguien se arrepiente o lo saltó sin querer). Solo toca
  // perfilOnboardingDone, nunca perfil: como data.perfil ya existe, el gate del componente principal lleva directo a
  // CatalogoOnboarding, sin pasar otra vez por ProfileOnboarding, y al completarlo o saltarlo se usan
  // completarOnboardingConCatalogo/saltarCatalogoOnboarding de siempre.
  function repetirCuestionarioCatalogo() {
    return hacer(opRepetirCuestionario(datos.actual()));
  }

  return {
    savePerfil, skipPerfil, guardarPerfilInicial, completarOnboardingConCatalogo, saltarCatalogoOnboarding,
    repetirCuestionarioCatalogo,
  };
}
