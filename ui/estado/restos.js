// ---------- ui/estado/restos.js ----------
// Lo que la app guardaba en el aparato (localStorage) y ya no usa: se borra al abrirla. Nada de la cuenta pasa por aquí.
const RESTOS = [
  "fooddraft:resumen-lado", // el lado de Resúmenes (nutrición o entreno), que ahora son dos informes
];

export function borrarRestos() {
  try {
    RESTOS.forEach((clave) => localStorage.removeItem(clave));
  } catch (e) {
    // Sin localStorage no hay nada que borrar.
  }
}
