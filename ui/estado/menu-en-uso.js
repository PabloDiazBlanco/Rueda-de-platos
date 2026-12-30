// ---------- ui/estado/menu-en-uso.js ----------
// Cuál de los dos menús se ha usado el último en este aparato: el que se abrió, el que se generó o del que se miró la lista de la compra. Con eso,
// Compra abre la suya (logica/menu-en-uso.js decide qué hacer si ese menú ya no existe). Es una comodidad del dispositivo, como la vista elegida
// de la despensa, no un dato de la cuenta: va en localStorage y, si falla, no pasa nada.
import { useEffect } from "react";
import { destinoMenuDeHoy } from "menu-en-uso";

const CLAVE = "fooddraft:menu-en-uso";

export function leerMenuEnUso() {
  try {
    return localStorage.getItem(CLAVE);
  } catch (e) {
    return null;
  }
}

// `nombre`: «completo» o «simple», como en las operaciones de los menús. null (no hay ninguno que enseñar) no apunta nada.
export function apuntarMenuEnUso(nombre) {
  if (!nombre) return;
  try {
    localStorage.setItem(CLAVE, nombre);
  } catch (e) {
    // sin localStorage, Compra abre la del último menú generado
  }
}

// La pantalla que enseña un menú, o su lista, lo apunta al abrirse.
export function useApuntarMenuEnUso(nombre) {
  useEffect(() => { apuntarMenuEnUso(nombre); }, [nombre]);
}

// A dónde lleva un icono (ui/marco/navegacion.js). Siempre al mismo sitio, menos «Menú de hoy», que lleva al menú en uso. `completo` y `simple`: lo que da
// useMenu.
export const destinoDelIcono = ({ destino, menuDeHoy }, completo, simple) => (menuDeHoy ? destinoMenuDeHoy({ apuntado: leerMenuEnUso(), completo, simple }) : destino);
