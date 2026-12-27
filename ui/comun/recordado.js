// ---------- ui/comun/recordado.js ----------
// Para que una pantalla vuelva a como estaba. Al entrar en otra se desmonta y su estado se pierde, así que lo que haya que recordar (una
// búsqueda, un filtro, el mes) se apunta en su paso de la pila (`recuerdo`, logica/pila-navegacion.js) y se lee al montarla de nuevo. Dura lo
// que el paso: al abrirla otra vez desde la barra empieza limpia, y al recargar, también.
//
// Se usa como `useState`, con una clave: `const [mes, setMes] = useRecordado("mes", actual)`. El paso llega por contexto (lo pone app.jsx) y no
// de mano en mano: quien pinta la pantalla no tiene por qué saber lo que recuerda cada una. Fuera de la app no recuerda nada.
import { createContext, useContext, useEffect, useState } from "react";

const PasoActual = createContext({ recuerdo: null, anotar: () => {} });
export const ConRecuerdo = PasoActual.Provider;

export function useRecordado(clave, inicial) {
  const { recuerdo, anotar } = useContext(PasoActual);
  const [valor, setValor] = useState(recuerdo && clave in recuerdo ? recuerdo[clave] : inicial);
  useEffect(() => { anotar({ [clave]: valor }); }, [anotar, clave, valor]);
  return [valor, setValor];
}
