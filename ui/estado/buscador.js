// ---------- ui/estado/buscador.js ----------
// Cuándo está abierto el buscador de apps (ui/inicio/panel-buscar.jsx) y con qué se abre: deslizando un dedo hacia arriba en el inicio, con la rueda del ratón,
// con el botón que no se ve del inicio y desde Ayuda. No tiene ningún botón a la vista, a propósito.
//
// Lo pinta app.jsx y no el inicio, porque también se abre en Ayuda. **Solo vale en la visita en la que se abrió** (`nav.visita`): así, un aviso pulsado se lo
// lleva por delante, y no se queda tapando la pantalla a la que lleva.
import { useEffect, useState } from "react";
import { hayAlgoAbierto } from "../comun/atras.js";
import { estaAmpliada, useDeslizar, useMarcaDeAmpliada, useRueda } from "../comun/deslizar.js";
import { laPaginaEstaQuieta } from "../inicio/medida.js";

// Con un gesto, solo en el inicio, sin nada abierto encima (una carpeta, una ventana, una pregunta, el modo de ordenar) y si la página no se desplaza: con el móvil
// tumbado, donde no cabe ni una fila de iconos, ese mismo gesto es el de moverla. Y si se hace en la app: la bienvenida de la primera vez se pinta aparte,
// encima de ella (auth-bootstrap.jsx), y sin saberlo aquí; quien gira la rueda para leerla se lo encontraría abierto al cerrarla.
const puedeAbrirse = (e) => !!e.target.closest("#root") && laPaginaEstaQuieta() && !hayAlgoAbierto() && !estaAmpliada();

// ¿Se ha tocado con un dedo? Con el teclado, el clic no trae ninguna pulsación (`detail` es 0).
const conElDedo = (clic) => clic.detail > 0 && window.matchMedia("(pointer: coarse)").matches;

// `enLaApp`: el de app.jsx. Lo que devuelve es lo que pide `PanelBuscar`. `alCampo`: si al abrirse se va a escribir. Con el dedo no, porque saldría el teclado del móvil y taparía los iconos.
export function useBuscador({ visita, enLaApp }) {
  const [abierto, setAbierto] = useState(null); // { visita, alCampo }
  const abrir = (alCampo) => setAbierto({ visita, alCampo });
  useMarcaDeAmpliada();
  useDeslizar("arriba", () => abrir(false), puedeAbrirse);
  useRueda(() => abrir(true), puedeAbrirse);
  // Si la app deja de verse (se repite el cuestionario desde otro aparato) y vuelve sin haber cambiado de pantalla, no reaparece.
  useEffect(() => { if (!enLaApp) setAbierto(null); }, [enLaApp]);
  return {
    abierto: !!abierto && abierto.visita === visita, alCampo: !!abierto && abierto.alCampo,
    abrir: (clic) => abrir(!conElDedo(clic)), cerrar: () => setAbierto(null),
  };
}
