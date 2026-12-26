// El arranque de las páginas que abre la gente (15b-1, revisión ronda 1, M3; documentacion/pruebas-automaticas.md).
//
// validacion/ no carga index.html ni auth-bootstrap.jsx, ni las páginas legales. Un error de sintaxis en
// auth-bootstrap.jsx, o un import de algo que otro módulo no exporta, deja la app en blanco para todos y pasaría todo
// lo demás. Aquí se abre cada página como la abriría alguien sin sesión y se mira que llegue a pintarse:
// - index.html: React sustituye el marcador de arranque (`.marcador-arranque`) por la pantalla de bienvenida. Sin
//   sesión, la app no lee ni escribe nada en Firebase (solo se cargan sus librerías, de nuestra copia): ningún dato y
//   ninguna cuenta. Lo de dentro de la app, con sesión, lo prueban validacion/ y, más adelante, las pruebas con los
//   emuladores (15b-3);
// - privacidad.html y terminos.html: su script pone los botones de idioma y los textos de logica/i18n.js.
// Y en las tres, la consola sin errores, como en validacion/ (ayudas.mjs), y nada pedido a otras webs que no sean de Google:
// las librerías son copias nuestras (documentacion/arquitectura.md, «Las librerías»), también las de Firebase.
//
// Esta misma prueba abre después las páginas en la web de verdad, tras cada publicación (web-publicada.mjs, grupo
// «publicada» de playwright.config.mjs). Ahí hay una diferencia: index.html carga App Check con reCAPTCHA (en local no),
// y a un navegador automático reCAPTCHA puede negarle el permiso. Sus errores se enseñan, pero no hacen fallar. Y ahí se carga además la
// interfaz (no necesita sesión), para mirar que la web de verdad abre sin Babel (documentacion/arquitectura.md, «Publicar ya
// traducido»): si dejara de aprovechar lo ya traducido, abriría igual, mucho más despacio y sin ningún error.

import { test, expect } from "@playwright/test";
import { vigilarErrores, esperar, alResumen, esDeAppCheck } from "./ayudas.mjs";

// Cuándo se da por pintada cada página. Si en este rato no lo está, algo ha fallado. Tras una
// excepción sin capturar se corta a los pocos segundos (ayudas.mjs, `esperar`).
const LIMITE = 60 * 1000;

// De fuera solo puede venir lo de Google que no se puede copiar (reCAPTCHA, «Entrar con Google», los servidores de Firebase).
// Sus librerías de gstatic, no: sería que un archivo de Firebase no encuentra nuestra copia.
const DE_GOOGLE = /(?:^|\.)(?:google\.com|gstatic\.com|googleapis\.com|recaptcha\.net|firebaseapp\.com)$/;
const noDeberiaPedirse = (url) => {
  const { protocol, hostname, pathname } = new URL(url);
  return protocol.startsWith("http") && (!DE_GOOGLE.test(hostname) || pathname.startsWith("/firebasejs/"));
};

const PAGINAS = [
  {
    ruta: "/index.html",
    que: "la pantalla de bienvenida sustituye al marcador de arranque",
    pintada: () => {
      const raiz = document.getElementById("root");
      return !!raiz && !raiz.querySelector(":scope > .marcador-arranque") && raiz.innerText.trim().length > 0;
    },
  },
  {
    ruta: "/privacidad.html",
    que: "los botones de idioma y los textos traducidos",
    pintada: () =>
      document.querySelectorAll("#idioma-switch button").length > 0 &&
      [...document.querySelectorAll("[data-i18n-html]")].every((el) => el.innerHTML.trim().length > 0),
  },
  {
    ruta: "/terminos.html",
    que: "los botones de idioma y los textos traducidos",
    pintada: () =>
      document.querySelectorAll("#idioma-switch button").length > 0 &&
      [...document.querySelectorAll("[data-i18n-html]")].every((el) => el.innerHTML.trim().length > 0),
  },
];

for (const { ruta, que, pintada } of PAGINAS) {
  test(`arranque de ${ruta}: ${que}, sin errores`, async ({ page }, info) => {
    const vigilancia = vigilarErrores(page);
    const deFuera = new Set();
    page.on("request", (p) => {
      if (new URL(p.url()).origin !== new URL(info.project.use.baseURL).origin && noDeberiaPedirse(p.url())) deFuera.add(p.url());
    });
    // «./index.html»: dentro de la carpeta de la app. Con «/index.html», en la web de verdad saldría de ella.
    await page.goto("." + ruta);
    const espera = await esperar(page, pintada, vigilancia, { limite: LIMITE });
    const llega = !!espera.valor;
    // Un momento más, por si algo falla justo después de pintar.
    if (llega) await page.waitForTimeout(1000);
    const mirarBabel = llega && ruta === "/index.html" && info.project.name === "publicada";
    const babel = mirarBabel && (await page.evaluate(async () => {
      const { cargarApp, USAR_TRADUCIDO } = await import("cargador-ui");
      const enLaBienvenida = !!window.Babel;
      await cargarApp();
      return { conTraducido: !!USAR_TRADUCIDO, enLaBienvenida, enLaInterfaz: !!window.Babel };
    }));
    const tolerados = info.project.name === "publicada" ? vigilancia.errores.filter(esDeAppCheck) : [];
    const errores = vigilancia.errores.filter((e) => !tolerados.includes(e));

    const porque = espera.motivo === "excepcion" ? "se ha parado tras una excepción sin capturar" : `en ${LIMITE / 1000} s`;
    const cabecera = `${ruta}: ${llega ? "se pinta" : `no se ha pintado (${que}): ${porque}`}`;
    const informe = [
      cabecera,
      ...(errores.length ? ["", `Errores en la consola (${errores.length}):`, ...errores.map((e) => "  - " + e)] : []),
      ...(tolerados.length ? ["", `De App Check, que no cuentan (${tolerados.length}):`, ...tolerados.map((e) => "  - " + e)] : []),
    ].join("\n");
    console.log(informe);
    const bien = llega && !errores.length;
    alResumen(
      `### Arranque de ${ruta}\n\n${bien ? "✅" : "❌"} ${cabecera}` +
        `${errores.length ? `, ${errores.length} error(es) en la consola` : ", consola sin errores"}` +
        `${tolerados.length ? ` (de App Check, sin contar: ${tolerados.length})` : ""}\n\n` +
        (bien ? "" : "```\n" + informe + "\n```\n")
    );

    expect(llega, informe).toBe(true);
    expect(errores, informe).toEqual([]);
    expect([...deFuera], "pedido a otras webs").toEqual([]);
    // Con el interruptor del cargador apagado (la vuelta atrás), traduce Babel, y está bien.
    if (mirarBabel) expect(babel, "si la web ha cargado Babel").toEqual({ ...babel, enLaBienvenida: !babel.conTraducido, enLaInterfaz: !babel.conTraducido });
  });
}
