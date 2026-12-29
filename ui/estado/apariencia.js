// ---------- ui/estado/apariencia.js ----------
// Hook de cómo ha puesto cada persona su pantalla de inicio: qué iconos hay y en qué orden, y el fondo. Se guarda en la cuenta, en `apariencia` de los
// datos principales, por el motor de sincronización (logica/apariencia-operaciones.js). Mirar no escribe nada, y lo que no cambia nada, tampoco. Los iconos se
// ordenan con ui/estado/ordenar.js, que es quien sabe qué se ha tocado; aquí se guarda.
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

  // `movimiento(orden, catalogo)`: uno de los de logica/inicio-disposicion.js, con lo suyo ya puesto. Se hace sobre lo que hay ahora mismo, que puede haber
  // cambiado desde que se pintó, y devuelve lo que diga él: `{ orden }`, `{ motivo }` o `{}`, que no guarda nada.
  function cambiarOrden(movimiento) {
    const actual = datos.actual();
    const hecho = movimiento(aparienciaDe(actual).orden, catalogoDelInicio(actual && actual.perfil));
    if (hecho.orden) hacer(opApariencia(actual, { orden: hecho.orden }));
    return hecho;
  }

  return {
    orden, cambiarOrden,
    inicio: disposicion(orden, catalogoDelInicio(datos.data && datos.data.perfil)), // { ventanas: [{ ventana, claves }], barra }
    fondo: fondoPuesto(fondo),
    cambiarFondo,
    volverAlPrincipio: () => hacer(opInicioDeSerie(datos.actual())),
  };
}
