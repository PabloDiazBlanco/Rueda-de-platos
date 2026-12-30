// ---------- ui/estado/restos.js ----------
// Lo que la app guardaba en el aparato (localStorage) y ya no usa: se borra al abrirla. Nada de la cuenta pasa por aquí.
const RESTOS = [
  "fooddraft:resumen-lado", // cuál de los dos lados del resumen del mes estaba abierto (nutrición o entreno), que ahora son dos informes
  "fooddraft:ultima-pantalla", // la última pantalla de cada área, de cuando había que volver a ella. Podía decir «Período»
];

export function borrarRestos() {
  try {
    RESTOS.forEach((clave) => localStorage.removeItem(clave));
  } catch (e) {
    // Sin localStorage no hay nada que borrar.
  }
}
