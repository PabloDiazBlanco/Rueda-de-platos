// ---------- ui/comun/ventana.js ----------
// Lo que tienen en común las cajas en las que se rellena algo (`ModalShell`, `CapaCompleta`): cuentan como algo a medias (ui/comun/a-medias.js)
// y se cierran con «atrás» y con Escape (ui/comun/atras.js), preguntando antes si se perdería algo.
import { useState } from "react";
import { useAMedias } from "./a-medias.js";
import { useAtras } from "./atras.js";

// - `soloVer`: la ventana solo enseña algo, o guarda cada cosa al tocarla: cerrarla no pierde nada.
// - `hayCambios`: si hay algo sin guardar. Lo dice quien la usa, con lo de cuando se abrió (`useHaCambiado`), y no el teclado: muchas se rellenan
//   con botones, que no disparan ningún `input`. Una que no diga nada tiene de red el teclado. `false` apaga también la red (eliminar la cuenta
//   tiene campos, pero nada que perder).
// Devuelve lo que hay que ponerle a la caja.
export function useVentana(cerrar, { soloVer = false, hayCambios, cuantas }) {
  const [tecleado, setTecleado] = useState(false);
  useAMedias(!soloVer);
  useAtras(cerrar, { hayCambios: !soloVer && (hayCambios ?? tecleado), cuantas });
  return { onInput: () => setTecleado(true) };
}
