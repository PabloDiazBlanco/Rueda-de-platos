// En qué página se queda quien ordena el inicio (`quedarse`, `recordar` y las ventanas vacías, ui/estado/ordenar.js): la que estaba viendo, haga lo que haga con
// los iconos. Y lo que deja de valer al coger uno o al irse. Los gestos, en ordenar-gestos.spec.mjs; lo demás de ordenar, en ordenar.spec.mjs.
import { test, expect, boton, casita } from "./ayudas-app.mjs";
import { LISTO, VENTANA, CARPETAS_NO, titulo, copias, elegidos, sinOrdenar, empezar, dice, sonLasPaginas, esLaBarra, seGuarda, ponerOrden, nadaPendiente, centro } from "./ayudas-ordenar.mjs";
import { MOVIL, LOS_25, abrir, icono, enLaBarra, iconosPorPagina, punto, aLaVista, seVeLaDe, ponerUnDedo } from "./ayudas-ventanas.mjs";

const CON_DEDO = { isMobile: true, hasTouch: true };
const TRES = ["nutricion fitdraft cuerpo informes", "premium a-menu-hoy", "periodo a-empezar-entreno"];
const BARRA = "perfil ajustes ayuda";
const [EN_EL_BORDE, DENTRO] = [[370, 300], [200, 300]]; // a media altura, donde no hay iconos

// Se ve esa página, y sigue ahí un momento después: saltar a otra tarda un poco.
async function seQuedaEnLaDe(a, clave) {
  await seVeLaDe(a, clave);
  await a.waitForTimeout(500);
  expect(await aLaVista(a)).toContain(clave);
}

test("Con el dedo: «atrás» y una carpeta que no puede ir a la barra dejan en la página que se veía; y una ventana recién añadida se llena sin que salga otra", async ({ aparatos }) => {
  const { cuenta, a } = await abrir(aparatos, MOVIL, CON_DEDO);
  await ponerOrden(cuenta, a, TRES, BARRA);
  await empezar(a);
  const dedo = await ponerUnDedo(a);
  const coger = async (clave) => { await dedo.poner(await centro(icono(a, clave))); await a.waitForTimeout(60); };

  // 1. A la segunda, y «atrás» con el icono aún en el dedo: vuelve a su sitio, pero se sigue viendo la segunda. El que se había elegido antes ya no lo está.
  await icono(a, "fitdraft").tap();
  await expect(elegidos(a)).toHaveCount(1);
  await coger("informes");
  await dedo.llevar(EN_EL_BORDE);
  await seVeLaDe(a, "premium");
  await dedo.llevar(DENTRO);
  await sonLasPaginas(a, "nutricion fitdraft cuerpo", "premium a-menu-hoy informes", "periodo a-empezar-entreno");
  await expect(copias(a)).toHaveCount(1);
  await expect(elegidos(a)).toHaveCount(0);
  await a.goBack();
  await sonLasPaginas(a, ...TRES);
  await seQuedaEnLaDe(a, "premium");
  await dedo.levantar();

  // 2. Una carpeta que ha pasado a la segunda, y de ahí a la barra.
  await punto(a, 1, 3).click();
  await seVeLaDe(a, "cuerpo");
  await coger("cuerpo");
  await dedo.llevar(EN_EL_BORDE);
  await seVeLaDe(a, "premium");
  await dedo.llevar(await centro(enLaBarra(a, "ajustes")));
  await sonLasPaginas(a, ...TRES);
  await seQuedaEnLaDe(a, "premium");
  await dedo.levantar();
  await dice(a, CARPETAS_NO);
  await seQuedaEnLaDe(a, "premium");

  // 3. A una ventana recién añadida: con el icono encima ya no está vacía, y sigue siendo la cuarta.
  await boton(a, VENTANA).click();
  await expect(punto(a, 4, 4)).toHaveAttribute("aria-current", "true");
  await punto(a, 3, 4).click();
  await seVeLaDe(a, "periodo");
  await coger("periodo");
  await dedo.llevar(EN_EL_BORDE);
  const CUATRO = [TRES[0], TRES[1], "a-empezar-entreno", "periodo"];
  await sonLasPaginas(a, ...CUATRO);
  await dedo.llevar(DENTRO);
  await dedo.levantar();
  await seGuarda(cuenta, CUATRO, BARRA);
  await sonLasPaginas(a, ...CUATRO);
  await aparatos.comprobarAlFinal();
});

test("Tocando: quitar el primero de una página y terminar en una vacía no llevan a la primera; ordenando, una carpeta no dice que se abre; y un aviso pulsado termina", async ({ aparatos }) => {
  const { cuenta, a } = await abrir(aparatos, MOVIL);

  // 1. Una carpeta dice que abre algo; ordenando, no, porque no lo abre.
  const queAbren = a.locator("main [data-icono][aria-haspopup]");
  await expect(queAbren).toHaveCount(3);
  await empezar(a);
  await expect(queAbren).toHaveCount(0);

  // 2. En una ventana de varias páginas, la segunda se recuerda por su primer icono. Si es el que se quita, por el siguiente.
  await ponerOrden(cuenta, a, [LOS_25.join(" ")], BARRA);
  const paginas = await iconosPorPagina(a);
  expect(paginas.length).toBeGreaterThan(1);
  const [primero, siguiente] = paginas[1].split(" ");
  await punto(a, 2, paginas.length).click();
  await seVeLaDe(a, primero);
  await a.locator(`[data-celda="${primero}"] [data-quitar]`).click();
  await expect(icono(a, primero)).toHaveCount(0);
  await seQuedaEnLaDe(a, siguiente);

  // 3. «Listo» en una ventana vacía, que desaparece: se queda en la de al lado.
  await nadaPendiente(a);
  await ponerOrden(cuenta, a, TRES, BARRA);
  await boton(a, VENTANA).click();
  await expect(punto(a, 4, 4)).toHaveAttribute("aria-current", "true");
  await boton(a, LISTO).click();
  await sinOrdenar(a);
  await seQuedaEnLaDe(a, "periodo");

  // 4. Pulsar un aviso se va a su pantalla, y al volver ya no se ordena.
  await empezar(a);
  await icono(a, "informes").click();
  await a.evaluate(() => {
    window.avisoPulsado = { aviso: "recordatorio-pesaje" };
    window.dispatchEvent(new Event("aviso-pulsado"));
  });
  await expect(titulo(a)).toHaveText("Peso");
  await casita(a).click();
  await expect(titulo(a)).toHaveText("FoodDraft");
  await sinOrdenar(a);
  await esLaBarra(a, "perfil ajustes ayuda");
  await aparatos.comprobarAlFinal();
});
