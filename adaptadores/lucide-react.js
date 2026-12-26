// ---------- Los iconos (lucide-react) ----------
// Entrega la librería entera, `piezas`, y **no lleva la lista de los iconos que usa la app**: `cargador-ui.js` saca de ahí
// cada uno por su nombre. Con una lista, usar un icono nuevo obligaría a tocar este archivo, y un aparato con la copia de
// antes pintaría un icono que no existe: React falla y la pantalla se queda en blanco. Que cada icono que importa la app
// existe lo comprueba ci/comprobaciones-fijas.mjs en cada push.
//
// Por eso `lucide-react` solo se puede importar desde lo que pasa por el cargador (app.jsx y ui/): un `import { X } from
// "lucide-react"` en otro sitio no encontraría la `X`. También lo comprueba.
//
// El orden importa: el archivo de lucide lee React de `globalThis.react` (en minúscula), que lo pone react.js.
import "./react.js";
import "../librerias/lucide-react-0.383.0/lucide-react.min.js";

export const piezas = globalThis.LucideReact;
