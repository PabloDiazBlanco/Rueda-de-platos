// Casos de las librerías copiadas en librerias/ y sus adaptadores (documentacion/arquitectura.md, «Las librerías»). Los importa
// validacion/tests.js. No forma parte de la app.
//
// Lo que se puede mirar leyendo los archivos (que las copias son las de npm, que están registradas, que existe cada icono) lo mira
// ci/comprobaciones-fijas.mjs en cada push, y lo del service worker, ci/pruebas/librerias.spec.mjs. Aquí, lo que solo se sabe con las
// librerías cargadas.
import * as react from "react";
import { piezas } from "lucide-react";
import { archivosDeLaApp } from "cargador-ui";
import { comparar } from "./sincro-pruebas.js";

export function gruposLibrerias() {
  return [{
    grupo: "Las librerías",
    casos: [
      {
        // La lista de nombres de adaptadores/react.js va escrita a mano (un módulo no puede reexportar «todo lo que haya» en una
        // global). Si falta uno, la pantalla que lo use lo recibe vacío y falla al pintarse, no al cargar.
        nombre: "El adaptador de React entrega todo lo que trae React, con sus nombres, y nada que no exista",
        ejecutar: () => {
          const { default: React, ...entregado } = react;
          const internos = /^__/; // las tripas de React: nadie de fuera debe usarlas
          return comparar(
            {
              faltan: Object.keys(React).filter((n) => !internos.test(n) && entregado[n] !== React[n]).join(","),
              sobran: Object.keys(entregado).filter((n) => entregado[n] === undefined || !(n in React)).join(","),
              version: entregado.version,
            },
            { faltan: "", sobran: "", version: "18.3.1" }
          );
        },
      },
      {
        // Los tres tienen que usar el mismo React: con dos, los hooks fallan en la primera pantalla. Un icono es un `forwardRef`
        // de React, y el React que lo creó pone la misma marca en los suyos.
        nombre: "Los iconos están hechos con el mismo React que usa la app",
        ejecutar: () => {
          const marca = react.forwardRef(() => null).$$typeof;
          return comparar({ icono: piezas.ChevronDown.$$typeof === marca, unaGlobal: globalThis.React === react.default && globalThis.react === react.default }, { icono: true, unaGlobal: true });
        },
      },
      {
        // Las librerías están ahora en nuestra misma web. Si contaran como archivos de la app, un fallo dentro de React saldría en los
        // avisos con la línea de React en vez de la nuestra, y el servidor lo rechazaría.
        nombre: "Las librerías y los adaptadores no son archivos de la app para el registro de errores",
        ejecutar: () => {
          const archivos = archivosDeLaApp();
          return comparar(
            { deLibreria: archivos.filter((r) => /librerias\/|adaptadores\//.test(r)).join(","), siguenLosNuestros: ["logica/comun.js", "cargador-ui.js"].every((r) => archivos.includes(r)) },
            { deLibreria: "", siguenLosNuestros: true }
          );
        },
      },
    ],
  }];
}
