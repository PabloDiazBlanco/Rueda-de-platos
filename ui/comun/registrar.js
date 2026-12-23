// ---------- ui/comun/registrar.js ----------
// Cuenta un fallo a quien mantiene la app (logica/registro-errores.js, que dice qué se manda y qué no: un código de su lista
// y poco más, nunca el mensaje ni un dato). `window.registrarError` lo pone auth-bootstrap.jsx; en validacion/ no existe, y
// entonces no hace nada. No devuelve nada ni lanza: va al lado del `console.warn` de cada sitio, sin quitarlo.
//
// `codigo`: uno de `CODIGOS` (ESLint marca el que no esté). `operacion`, en los `motor.*`: el nombre de la operación, nunca
// lo que lleva.
export function registrarError(codigo, error, { operacion } = {}) {
  if (typeof window.registrarError === "function") window.registrarError(codigo, error, { operacion });
}
