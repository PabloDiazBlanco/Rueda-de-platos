// ---------- ui/estado/historia.js ----------
// El «atrás» del navegador: el gesto del móvil, el botón ◁ de Android y la flecha del navegador. Mantiene en la historia tantas entradas como
// cosas se pueden deshacer y avisa cuando la persona vuelve atrás. Qué hacer en cada momento lo deciden las cuentas de logica/historia-pasos.js
// (y ahí está el porqué de todo); aquí solo se llama al navegador y se le escucha.
import { useEffect, useRef } from "react";
import { cuentasAlAbrir, queHacer, esToque, alTocar, alPedirIr, alCrear, alLlegar, alVencer } from "historia-pasos";

// Lo que se espera la respuesta de un `history.go`.
const ESPERA_MS = 500;

const pasoDeLaEntrada = () => {
  const estado = window.history.state;
  return estado && estado.fooddraft ? estado.fooddraft.paso : null;
};
const conPaso = (paso) => ({ ...window.history.state, fooddraft: { paso } });
// Sin dirección: la entrada conserva la suya, que en la app no cambia nunca.
const escribirPaso = (paso) => window.history.replaceState(conPaso(paso), "");
// La de un cambio de «#» se queda sin ella: la entrada sigue ahí delante y se aprovecha, y al volver a pisarla el aviso se atendería otra vez.
// Quien la necesita (ui/estado/avisos.js) la lee del propio cambio.
const numerarSinAlmohadilla = (paso) => window.history.replaceState(conPaso(paso), "", window.location.pathname + window.location.search);

// Se pone a escuchar. Devuelve `querer(n)`, cuántas entradas hacen falta, y `cerrar()`.
export function abrirHistoria(alAtras) {
  let cuentas = cuentasAlAbrir(pasoDeLaEntrada());
  let espera = null;
  let vuelta = null;

  function cuadrar() {
    const siguiente = queHacer(cuentas);
    if (siguiente.hacer === "ir") {
      const saltos = siguiente.a - cuentas.esta;
      cuentas = alPedirIr(cuentas, siguiente.a);
      espera = setTimeout(vencer, ESPERA_MS);
      window.history.go(saltos);
    } else if (siguiente.hacer === "crear") {
      cuentas = alCrear(cuentas);
      window.history.pushState(conPaso(cuentas.esta), "");
      cuadrar();
    }
  }
  function vencer() {
    const paso = pasoDeLaEntrada();
    const resultado = alVencer(cuentas, paso === null ? cuentas.esta : paso);
    cuentas = resultado.cuentas;
    if (resultado.escribir) escribirPaso(cuentas.esta);
    cuadrar();
  }
  function llegar() {
    clearTimeout(espera);
    const resultado = alLlegar(cuentas, pasoDeLaEntrada());
    cuentas = resultado.cuentas;
    if (resultado.numerar) numerarSinAlmohadilla(cuentas.esta);
    if (resultado.atras) alAtras();
    // Un instante después: lo que se acaba de cerrar cambia `quiere` al repintarse. Antes, se avanzaría para retroceder enseguida.
    clearTimeout(vuelta);
    vuelta = setTimeout(cuadrar, 0);
  }
  function tocar(evento) {
    if (!evento.isTrusted || !esToque(evento)) return;
    cuentas = alTocar(cuentas);
    cuadrar();
  }

  // La entrada en la que se abre también lleva su número: una sin él es un cambio de «#».
  escribirPaso(cuentas.esta);
  window.addEventListener("popstate", llegar);
  // En la fase de captura, para que el toque cuente antes de que el botón pulsado haga nada.
  window.addEventListener("pointerup", tocar, true);
  window.addEventListener("keydown", tocar, true);
  return {
    querer(quiere) {
      cuentas = { ...cuentas, quiere };
      cuadrar();
    },
    cerrar() {
      clearTimeout(espera);
      clearTimeout(vuelta);
      window.removeEventListener("popstate", llegar);
      window.removeEventListener("pointerup", tocar, true);
      window.removeEventListener("keydown", tocar, true);
    },
  };
}

// `quiere`: cuántas cosas se pueden deshacer ahora. `alAtras()`: la persona ha vuelto atrás.
export function useHistoria(quiere, alAtras) {
  const alAtrasDeAhora = useRef(alAtras);
  useEffect(() => { alAtrasDeAhora.current = alAtras; });
  const historia = useRef(null);
  useEffect(() => {
    historia.current = abrirHistoria(() => alAtrasDeAhora.current());
    return () => historia.current.cerrar();
  }, []);
  useEffect(() => { historia.current.querer(quiere); }, [quiere]);
}
