// ---------- ui/comun/idioma-cargado.js ----------
// El idioma con el que se puede pintar: el pedido si sus textos ya están (cada idioma es un archivo, logica/i18n.js) y, mientras llegan, el que
// había. Así, al cambiarlo en Ajustes o desde otro aparato, la pantalla pasa de un idioma al otro sin un momento en español en medio. Si no
// llegan (sin conexión y sin copia en el aparato), se queda el de antes y se vuelven a pedir al volver la conexión.
import { useState, useEffect } from "react";
import { cargarIdioma, idiomaListo } from "i18n";

export function useIdiomaCargado(pedido) {
  const [puesto, setPuesto] = useState(pedido);
  useEffect(() => {
    let sigue = true;
    const pedir = () => cargarIdioma(pedido).then((listo) => { if (sigue && listo) setPuesto(pedido); });
    pedir();
    window.addEventListener("online", pedir);
    return () => {
      sigue = false;
      window.removeEventListener("online", pedir);
    };
  }, [pedido]);
  return idiomaListo(pedido) ? pedido : puesto;
}
