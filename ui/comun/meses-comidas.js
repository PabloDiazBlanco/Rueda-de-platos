// ---------- ui/comun/meses-comidas.js ----------
// Meses de comidas que enseña una pantalla (R4, S5b; diseño en local/auditoria-2026-11/17-r4-s5-comidas-por-meses.md, §7.2).
// Desde que las comidas hechas van por meses (logica/comidas-meses.js), `data.comidasCompletadas` (useDatos) solo lleva los
// meses que se tienen: el actual y el anterior, que useDatos sostiene siempre, y los que pida una pantalla. Una pantalla que
// enseña otros (el Menú completo, desde que se generó el menú; el Resumen mensual, el mes elegido) los usa con esto mientras
// está montada, y se sueltan al desmontarla o al cambiar la lista: así se escuchan (lo de otro aparato aparece solo) solo
// mientras hacen falta. Es lo mismo que `useMesesDelEntreno` (ui/entreno/comun.jsx) para los meses del entreno. Con `datos`
// nulo (o sin cargar) no hace nada.
import { useEffect } from "react";

export function useMesesDeComidas(datos, lista) {
  const clave = datos && typeof datos.usarMesDeComidas === "function" ? [...new Set(lista || [])].filter(Boolean).sort().join(",") : "";
  useEffect(() => {
    const usos = clave ? clave.split(",").map((m) => datos.usarMesDeComidas(m)) : [];
    return () => usos.forEach((u) => u.soltar());
  // eslint-disable-next-line react-hooks/exhaustive-deps -- la clave resume datos y la lista: solo se vuelve a pedir si cambian los meses
  }, [clave]);
}
