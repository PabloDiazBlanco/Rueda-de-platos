// Casos de los textos de la interfaz, un archivo por idioma (logica/i18n.js): qué está listo desde el principio, qué sale mientras un idioma no
// ha llegado, y que pedirlo no falla nunca. Los importa validacion/tests.js. No forma parte de la app. Los valores esperados, a mano.
//
// La página de validacion/ carga los cinco antes de empezar. Para verlo desde el principio, el caso pide otra copia del módulo, recién
// estrenada (con «?copia=...», que para el navegador es otro módulo). Lo que pasa cuando un archivo no llega, en ci/pruebas/idiomas.spec.mjs.
import { t, idiomaListo, cargarIdioma, cargarTodosLosIdiomas, tieneTraduccion, clavesDeIdioma, IDIOMAS_DISPONIBLES } from "i18n";
import { comparar } from "./sincro-pruebas.js";

const IDS = IDIOMAS_DISPONIBLES.map(({ key }) => key);
const listos = (m) => IDS.filter((id) => m.idiomaListo(id)).join(" ");
const enLinea = (o) => Object.values(o).join(" | "); // `comparar` compara valores sueltos
let copias = 0;

export function gruposIdiomas() {
  return [{
    grupo: "Los textos, un archivo por idioma",
    casos: [
      {
        nombre: "Recién abierto solo está el español; un idioma que no ha llegado sale en español, y al llegar, en el suyo",
        ejecutar: async () => {
          const m = await import(new URL(`../logica/i18n.js?copia=${++copias}`, import.meta.url).href);
          const antes = { listos: listos(m), texto: m.t("en", "common.cancelar"), claves: m.clavesDeIdioma("en").length, traducida: m.tieneTraduccion("en", "common.cancelar") };
          const [una, otra] = [m.cargarIdioma("en"), m.cargarIdioma("en")];
          const dosALaVez = una === otra;
          const llega = await una;
          const despues = { listos: listos(m), texto: m.t("en", "common.cancelar"), traducida: m.tieneTraduccion("en", "common.cancelar") };
          const todos = (await m.cargarTodosLosIdiomas()).join(" ");
          return comparar(
            { antes: enLinea(antes), dosALaVez, llega, despues: enLinea(despues), todos, alFinal: listos(m) },
            {
              antes: "es | Cancelar | 0 | false", dosALaVez: true, llega: true,
              despues: "es en | Cancel | true", todos: "true true true true true", alFinal: "es en ca gl eu",
            }
          );
        },
      },
      {
        nombre: "Con tope de espera, el que llega a tiempo se usa igual, y el que ya está no espera ni con el tope a cero",
        ejecutar: async () => {
          const m = await import(new URL(`../logica/i18n.js?copia=${++copias}`, import.meta.url).href);
          return comparar(
            { llega: await m.cargarIdiomaConTope("gl", 30000), listos: listos(m), yaEstaba: await m.cargarIdiomaConTope("es", 0), noExiste: await m.cargarIdiomaConTope("fr", 0) },
            { llega: true, listos: "es gl", yaEstaba: true, noExiste: true }
          );
        },
      },
      {
        nombre: "Con el plazo de un idioma vencido no se vuelve a esperar por él; por otro, sí",
        ejecutar: async () => {
          const m = await import(new URL(`../logica/i18n.js?copia=${++copias}`, import.meta.url).href);
          // Con el plazo a cero, el archivo puede ganar o no la carrera: lo que cuenta es que la segunda no espere sus 30 s, y que el otro llegue.
          await m.cargarIdiomaConTope("ca", 0);
          const desde = Date.now();
          await m.cargarIdiomaConTope("ca", 30000);
          return comparar({ alMomento: Date.now() - desde < 5000, otro: await m.cargarIdiomaConTope("en", 30000) }, { alMomento: true, otro: true });
        },
      },
      {
        nombre: "Pedir uno que ya está, uno que no existe o ninguno no espera a nada: lo que no existe sale en español",
        ejecutar: async () => comparar(
          {
            llegan: [await cargarIdioma("eu"), await cargarIdioma("es"), await cargarIdioma("fr"), await cargarIdioma(undefined)].join(" "),
            listos: [idiomaListo("fr"), idiomaListo(undefined)].join(" "), frances: t("fr", "common.cancelar"), sinClave: t("en", "no.existe"),
            traducida: tieneTraduccion("fr", "common.cancelar"), claves: clavesDeIdioma("fr").length,
          },
          { llegan: "true true true true", listos: "true true", frances: "Cancelar", sinClave: "no.existe", traducida: false, claves: 0 }
        ),
      },
      {
        nombre: "Los cinco archivos llevan exactamente las mismas claves",
        ejecutar: async () => {
          await cargarTodosLosIdiomas();
          const es = new Set(clavesDeIdioma("es"));
          const distintas = IDS.filter((id) => clavesDeIdioma(id).length !== es.size || clavesDeIdioma(id).some((k) => !es.has(k)));
          return comparar({ distintas: distintas.join(" "), hay: es.size > 2000 }, { distintas: "", hay: true });
        },
      },
    ],
  }];
}
