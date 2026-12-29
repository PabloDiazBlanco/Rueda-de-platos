// ---------- ui/estado/apariencia.js ----------
// Hook de cómo ha puesto cada persona su pantalla de inicio: qué iconos hay y en qué orden, y el fondo. Se guarda en la cuenta, en `apariencia` de los
// datos principales, por el motor de sincronización (logica/apariencia-operaciones.js). Mirar no escribe nada, y lo que no cambia nada, tampoco. Los iconos se
// ordenan con ui/estado/ordenar.js, que es quien dice qué hay que pintar y qué se ha movido; aquí se guarda.
import { aparienciaDe, opApariencia, opInicioDeSerie, opOrdenar } from "apariencia-operaciones";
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

  // Se hace sobre lo que hay ahora mismo, que puede haber cambiado desde que se pintó, y devuelve lo que ha pasado (`opOrdenar`).
  function cambiarOrden(movimiento) {
    const actual = datos.actual();
    const { operacion, ...hecho } = opOrdenar(actual, catalogoDelInicio(actual && actual.perfil), movimiento);
    hacer(operacion);
    return hecho;
  }

  return {
    orden, cambiarOrden,
    fondo: fondoPuesto(fondo),
    cambiarFondo,
    volverAlPrincipio: () => hacer(opInicioDeSerie(datos.actual())),
  };
}
