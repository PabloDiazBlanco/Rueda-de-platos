// ---------- ui/estado/mas-usado.js ----------
// Dónde se guardan las cuentas de «Lo más usado» (logica/mas-usado.js): en este aparato, y en ningún otro sitio. No van a la nube, a la IA, a los avisos, a la
// copia de los datos ni al registro de errores.
//
// La clave lleva la cuenta: dos en un mismo aparato no se mezclan, y al eliminar la cuenta se borra con todo lo que acaba en ella (`limpiarDispositivoDeLaCuenta`,
// auth-bootstrap.jsx). Es una comodidad: si el navegador no deja guardar, no hay fila y lo demás funciona igual.
import { apuntarUso, masUsados, seCuenta } from "mas-usado";
import { fechaISO } from "peso";

const clave = () => `fooddraft:mas-usado:${window.cuentaId || "sin-cuenta"}`;

function leer() {
  try {
    return JSON.parse(localStorage.getItem(clave()));
  } catch (e) {
    return null; // sin localStorage, o lo guardado no se entiende
  }
}

// `icono`: el que se acaba de abrir (`ICONOS`, ui/marco/navegacion.js).
export function apuntarIcono(icono) {
  if (!seCuenta(icono)) return;
  try {
    localStorage.setItem(clave(), JSON.stringify(apuntarUso(leer(), icono.clave, fechaISO(new Date()))));
  } catch (e) {
    // sin localStorage no hay fila
  }
}

// Los más abiertos de `iconos`.
export const iconosMasUsados = (iconos) => masUsados(leer(), { hoy: fechaISO(new Date()), iconos });
