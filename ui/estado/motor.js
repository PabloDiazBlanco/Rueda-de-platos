// ---------- ui/estado/motor.js ----------
// Lo que comparten los hooks que van por el motor de sincronización entre aparatos (R4, `window.motor`;
// documentacion/sincronizacion.md): `useCuerpo` (ui/estado/cuerpo.js, sueño, pasos y favoritos, desde S1b), `useDatos`
// (ui/estado/datos.js, los datos principales, desde S2b), `useEntreno` (ui/estado/entreno.js, desde S3b), `useMenu`
// (ui/estado/menu.js, desde S4a) y `useDespensa` (ui/estado/despensa.js, desde S4b). No es un hook: así todos lo usan sin
// importarse entre sí.
import { registrarError } from "../comun/registrar.js";

// El motor de la sesión, arrancándolo otra vez si al entrar no se pudo (auth-bootstrap.jsx, `window.arrancarMotor`). Sin
// motor no se lee ni se guarda nada de sus claves (nunca por el camino de antes): la carga falla como sin conexión y
// app.jsx enseña «Reintentar», que vuelve a intentarlo.
export async function motorDeLaSesion() {
  const motor = window.motor || (typeof window.arrancarMotor === "function" ? await window.arrancarMotor() : null);
  if (!motor) {
    const e = new Error("El motor de sincronización no está disponible");
    e.code = "unavailable";
    throw e;
  }
  return motor;
}

// Hace una operación con el motor y devuelve solo su resultado: «aplicada» (se ve ya y saldrá sola), «hecha» (no
// cambiaba nada), «descartada» (lo editado ya no existe: el motor avisa a la app, D-R4-2), «bloqueado» (versión más nueva
// o cuenta eliminada) o «error» (un fallo del código: la consola lo dice). Si el motor se ha cerrado (se está cerrando la
// sesión) o la operación no se puede ni preparar, no se guarda nada y da «error», sin lanzar: una pantalla no tiene que
// romperse por eso.
export function hacerConMotor(motor, nombre, args) {
  if (!motor) return "bloqueado";
  try {
    return motor.hacer(nombre, args).resultado;
  } catch (e) {
    console.warn(`No se ha podido hacer ${nombre}:`, (e && e.message) || e);
    // Con el motor cerrado (se está cerrando la sesión) es lo normal: no se cuenta.
    if (!motor.estado().cerrado) registrarError("motor.operacion", e, { operacion: nombre });
    return "error";
  }
}
