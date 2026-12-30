// ---------- ui/comun/recordado.js ----------
// Para que una pantalla vuelva a como estaba. Al entrar en otra se desmonta y su estado se pierde, así que lo que haya que recordar (una
// búsqueda, un filtro, el mes) se apunta en su paso de la pila (`recuerdo`, logica/pila-navegacion.js) y se lee al montarla de nuevo. Dura lo
// que el paso: al abrirla otra vez desde la barra empieza limpia, y al recargar, también. Vale igual para una pieza que se quita y se vuelve a
// poner sin salir de la pantalla (la lista de cada menú, en Compra): por eso se lee lo último apuntado (`leer`) y no lo que había al entrar.
//
// Se usa como `useState`, con una clave: `const [mes, setMes] = useRecordado("mes", actual)`. El paso llega por contexto (lo pone app.jsx) y no
// de mano en mano: quien pinta la pantalla no tiene por qué saber lo que recuerda cada una. Fuera de la app no recuerda nada.
import { createContext, useContext, useEffect, useState } from "react";

const PasoActual = createContext({ leer: () => null, anotar: () => {} });
export const ConRecuerdo = PasoActual.Provider;

export function useRecordado(clave, inicial) {
  const { leer, anotar } = useContext(PasoActual);
  const [valor, setValor] = useState(() => {
    const recuerdo = leer();
    if (recuerdo && clave in recuerdo) return recuerdo[clave];
    return typeof inicial === "function" ? inicial() : inicial;
  });
  useEffect(() => { anotar({ [clave]: valor }); }, [anotar, clave, valor]);
  return [valor, setValor];
}
