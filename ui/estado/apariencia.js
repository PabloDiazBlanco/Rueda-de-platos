// ---------- ui/estado/apariencia.js ----------
// Hook de cómo ha puesto cada persona su pantalla de inicio: qué iconos hay y en qué orden, y el fondo. Se guarda en la cuenta, en `apariencia` de los
// datos principales, por el motor de sincronización (logica/apariencia-operaciones.js). Mirar no escribe nada, y lo que no cambia nada, tampoco.
import { aparienciaDe, opApariencia, opInicioDeSerie } from "apariencia-operaciones";
import { disposicion } from "inicio-disposicion";
import { fondoCon, fondoPuesto } from "../inicio/fondos.js";
import { catalogoDelInicio } from "../marco/navegacion.js";

// `datos`: lo que da useDatos.
export function useApariencia(datos) {
  const { orden, fondo } = aparienciaDe(datos.data);
  const hacer = (o) => (o ? datos.hacer(o.nombre, o.args) : "hecha");

  // `{ cual }` o `{ dibujos }`: lo que se ha tocado.
  function cambiarFondo(cambio) {
    const actual = datos.actual();
    const nuevo = fondoCon(aparienciaDe(actual).fondo, cambio);
    return hacer(nuevo && opApariencia(actual, { fondo: nuevo }));
  }

  return {
    inicio: disposicion(orden, catalogoDelInicio(datos.data && datos.data.perfil)), // { ventanas: [{ ventana, claves }], barra }
    fondo: fondoPuesto(fondo),
    cambiarFondo,
    volverAlPrincipio: () => hacer(opInicioDeSerie(datos.actual())),
  };
}
