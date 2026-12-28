// ---------- ui/comun/explicaciones-vistas.js ----------
// Qué explicaciones se han quitado con su × en este aparato, y si la de la pantalla en la que se está se ve o no. La nota la pinta explicacion.jsx, y
// el «?» que la trae de vuelta, la cabecera. Qué pantallas tienen una lo dice ui/marco/navegacion.js (`explicacionDe`).
//
// Es una comodidad del aparato y no un dato de la cuenta: en un móvil nuevo salen otra vez, que no molesta, y quitar una no gasta ninguna escritura.
// Se guarda la clave de su texto: si un día una explicación pasa a decir otra cosa, con una clave nueva vuelve a salir a quien había quitado la vieja.
import { useRef, useState } from "react";

const CLAVE = "fooddraft:explicaciones-vistas";

// null si no se puede leer: no es lo mismo que no haber quitado ninguna.
function leer() {
  try {
    const guardadas = JSON.parse(localStorage.getItem(CLAVE) || "[]");
    return Array.isArray(guardadas) ? guardadas : [];
  } catch (e) {
    return null;
  }
}

function guardar(quitadas) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(quitadas));
  } catch (e) {
    // sin localStorage, quitarla vale hasta que se cierre la app
  }
}

// `clave`: la de la explicación de esta pantalla, o null si no tiene. `visita`: cambia al cambiar de pantalla (`useNavegacion`).
// Lo guardado se lee cada vez, y no solo al abrir: la misma nota puede estar en dos sitios a la vez (la de Limpieza y casa sale también bajo el
// fregadero) y quitada en uno, quitada en el otro. `enMemoria` cubre el navegador que no deja guardar.
// Devuelve null si no hay explicación o, si la hay:
// - `abierta`: se ve. `traidas`: cuántas veces se ha pedido con el «?» en esta visita. Traerla no deshace el haberla quitado: quien la quitó y vuelve
//   a leerla un día no quiere encontrársela otra vez en cada visita.
// - `ver()`, lo del «?», y `quitar()`, lo de la ×. `boton`: la referencia del «?», que es a donde va el foco al quitarla. Sin eso se perdería con ella,
//   y además así un lector de pantalla dice cómo traerla de vuelta. Donde no hay «?», se pone en lo que queda al quitarla (ui/despensa/fregadero.jsx).
export function useExplicacion(clave, visita) {
  const [enMemoria, setEnMemoria] = useState([]);
  const [pedida, setPedida] = useState({ visita: null, veces: 0 });
  const boton = useRef(null);
  if (!clave) return null;

  const quitadas = [...(leer() || []), ...enMemoria];
  const traidas = pedida.visita === visita ? pedida.veces : 0;
  return {
    clave, boton, traidas,
    abierta: traidas > 0 || !quitadas.includes(clave),
    ver: () => setPedida({ visita, veces: traidas + 1 }),
    quitar: () => {
      // Se vuelve a leer: en otra pestaña se puede haber quitado otra desde que se pintó.
      const todas = [...new Set([...(leer() || []), ...enMemoria, clave])];
      guardar(todas);
      setEnMemoria(todas);
      setPedida({ visita: null, veces: 0 });
      boton.current.focus();
    },
  };
}
