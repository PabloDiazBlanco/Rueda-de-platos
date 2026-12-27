// ---------- ui/comun/idioma-cargado.js ----------
// El idioma con el que se puede pintar: el pedido si sus textos ya están (cada idioma es un archivo, logica/i18n.js) y, mientras llegan, el que
// había. Así, al cambiarlo en Ajustes o desde otro aparato, la pantalla pasa de un idioma al otro sin un momento en español en medio. Si no
// llegan (sin conexión y sin copia en el aparato), se queda el de antes y se vuelven a pedir al volver la conexión.
//
// La interfaz pide los textos por aquí y no a logica/i18n.js: recién publicada la app, el navegador puede dar durante diez minutos la copia de
// i18n.js que ya tenía, de cuando los cinco idiomas iban juntos, que no tiene estas funciones. Entonces no hay nada que traer: ya están todos.
import { useState, useEffect } from "react";
import * as i18n from "i18n";

const sePuedePintar = (idioma) => (i18n.idiomaListo ? i18n.idiomaListo(idioma) : true);
const traerIdioma = (idioma) => (i18n.cargarIdioma ? i18n.cargarIdioma(idioma) : Promise.resolve(true));
export const traerIdiomaConTope = (idioma) => (i18n.cargarIdiomaConTope ? i18n.cargarIdiomaConTope(idioma) : Promise.resolve(true));

// Los hooks que esperan un idioma. Se les avisa cuando se han traído todos: si la petición de uno falló al abrir, sus textos llegan por ahí.
const esperando = new Set();
export async function traerTodosLosIdiomas() {
  if (i18n.cargarTodosLosIdiomas) await i18n.cargarTodosLosIdiomas();
  esperando.forEach((mirar) => mirar());
}

export function useIdiomaCargado(pedido) {
  // Si al empezar no está, se empieza en español, que es lo que se va a ver: con el pedido, al llegar no cambiaría nada y no se repintaría.
  const [puesto, setPuesto] = useState(() => (sePuedePintar(pedido) ? pedido : i18n.DEFAULT_IDIOMA));
  useEffect(() => {
    let sigue = true;
    const mirar = () => { if (sigue && sePuedePintar(pedido)) setPuesto(pedido); };
    const pedir = () => traerIdioma(pedido).then(mirar);
    pedir();
    esperando.add(mirar);
    window.addEventListener("online", pedir);
    return () => {
      sigue = false;
      esperando.delete(mirar);
      window.removeEventListener("online", pedir);
    };
  }, [pedido]);
  return sePuedePintar(pedido) ? pedido : puesto;
}
