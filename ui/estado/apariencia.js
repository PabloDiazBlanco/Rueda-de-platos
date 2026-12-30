// ---------- ui/estado/apariencia.js ----------
// Hook de cómo ha puesto cada persona su app: qué iconos hay en el inicio y en qué orden, el fondo, y su muñeco. Se guarda en la cuenta, en `apariencia` de los
// datos principales, por el motor de sincronización (logica/apariencia-operaciones.js). Mirar no escribe nada, y lo que no cambia nada, tampoco. Los iconos se
// ordenan con ui/estado/ordenar.js, que es quien dice qué hay que pintar y qué se ha movido; aquí se guarda.
import { useMemo } from "react";
import { aparienciaDe, opApariencia, opAspecto, opAspectoDeSerie, opInicioDeSerie, opOrdenar } from "apariencia-operaciones";
import { aspectoPuesto } from "avatar";
import { fondoCon, fondoPuesto } from "../inicio/fondos.js";
import { catalogoDelInicio } from "../marco/navegacion.js";

// `datos`: lo que da useDatos.
export function useApariencia(datos) {
  const { orden, fondo, aspecto: guardado } = aparienciaDe(datos.data);
  // El muñeco: el que ha elegido o, si no ha elegido ninguno, el que ya tenía, que se deduce sin escribir nada (logica/avatar.js). Tiene que ser siempre el
  // mismo objeto mientras diga lo mismo: el gimnasio, que es un dibujo grande, se vuelve a pintar cuando cambia. Por eso se compara escrito, y no el objeto:
  // cada copia de los datos que llega de la nube, aunque el cambio sea de otra cosa, trae uno nuevo.
  const antiguo = datos.data?.perfil?.avatar, escrito = JSON.stringify(guardado);
  const aspecto = useMemo(() => aspectoPuesto(escrito && JSON.parse(escrito), antiguo), [escrito, antiguo]);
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
    aspecto,
    cambiarAspecto: (cambios) => hacer(opAspecto(datos.actual(), cambios)),
    guardarAspectoDeSerie: () => hacer(opAspectoDeSerie(datos.actual())),
    volverAlPrincipio: () => hacer(opInicioDeSerie(datos.actual())),
  };
}
