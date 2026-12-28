// ---------- ui/pantallas.jsx ----------
// Tabla de pantallas: qué se pinta para cada destino. Las de cada área están en su archivo de ui/pantallas/ y este las junta; el componente
// principal (app.jsx) solo elige cuál pintar. `ctx` lleva todo lo que necesitan: los datos, el idioma, premium, los
// hooks de ui/estado/ y la navegación (`entrar`, `empezar` y `volverA`, ui/estado/navegacion.js, y los `params` del destino).
//
// Ninguna pinta su propia flecha de volver ni su título: los pone app.jsx, igual en todas. Y todas se montan de nuevo en cada
// visita, así que no hace falta ninguna `key` para que no se arrastre lo de la anterior.
import { PANTALLAS_NUTRICION } from "./pantallas/nutricion.jsx";
import { PANTALLAS_ENTRENO } from "./pantallas/entreno.jsx";
import { PANTALLAS_CUERPO } from "./pantallas/cuerpo.jsx";
import { PANTALLAS_INFORMES } from "./pantallas/informes.jsx";
import { PANTALLAS_GENERALES } from "./pantallas/general.jsx";

const PANTALLAS = { ...PANTALLAS_NUTRICION, ...PANTALLAS_ENTRENO, ...PANTALLAS_CUERPO, ...PANTALLAS_INFORMES, ...PANTALLAS_GENERALES };

// Todos los destinos que existen. Lo usa validacion/ para comprobar que ninguno se queda fuera de la navegación (ui/marco/navegacion.js).
export const DESTINOS = Object.keys(PANTALLAS);

export const Pantalla = ({ destino, ctx }) => PANTALLAS[destino](ctx);
