// El arranque de las páginas que abre la gente (15b-1, revisión ronda 1, M3; documentacion/pruebas-automaticas.md).
//
// validacion/ no carga index.html ni auth-bootstrap.jsx, ni las páginas legales. Un error de sintaxis en
// auth-bootstrap.jsx, o un import de algo que otro módulo no exporta, deja la app en blanco para todos y pasaría todo
// lo demás. Aquí se abre cada página como la abriría alguien sin sesión y se mira que llegue a pintarse:
// - index.html: React sustituye el marcador de arranque (`.marcador-arranque`) por la pantalla de bienvenida. Sin
//   sesión, la app no lee ni escribe nada en Firebase (solo se cargan sus librerías desde gstatic): ningún dato y
//   ninguna cuenta. Lo de dentro de la app, con sesión, lo prueban validacion/ y, más adelante, las pruebas con los
//   emuladores (15b-3);
// - privacidad.html y terminos.html: su script pone los botones de idioma y los textos de logica/i18n.js.
// Y en las tres, la consola sin errores, como en validacion/ (ayudas.mjs).

import { test, expect } from "@playwright/test";
import { vigilarErrores, esperar, alResumen } from "./ayudas.mjs";

// Cuándo se da por pintada cada página. Si en este rato no lo está, algo ha fallado (o un CDN va muy lento). Tras una
// excepción sin capturar se corta a los pocos segundos (ayudas.mjs, `esperar`).
const LIMITE = 60 * 1000;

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
  test(`arranque de ${ruta}: ${que}, sin errores`, async ({ page }) => {
    const vigilancia = vigilarErrores(page);
    await page.goto(ruta);
    const espera = await esperar(page, pintada, vigilancia, { limite: LIMITE });
    const llega = !!espera.valor;
    // Un momento más, por si algo falla justo después de pintar.
    if (llega) await page.waitForTimeout(1000);
    const errores = vigilancia.errores;

    const porque = espera.motivo === "excepcion" ? "se ha parado tras una excepción sin capturar" : `en ${LIMITE / 1000} s`;
    const cabecera = `${ruta}: ${llega ? "se pinta" : `no se ha pintado (${que}): ${porque}`}`;
    const informe = [
      cabecera,
      ...(errores.length ? ["", `Errores en la consola (${errores.length}):`, ...errores.map((e) => "  - " + e)] : []),
    ].join("\n");
    console.log(informe);
    const bien = llega && !errores.length;
    alResumen(
      `### Arranque de ${ruta}\n\n${bien ? "✅" : "❌"} ${cabecera}` +
        `${errores.length ? `, ${errores.length} error(es) en la consola` : ", consola sin errores"}\n\n` +
        (bien ? "" : "```\n" + informe + "\n```\n")
    );

    expect(llega, informe).toBe(true);
    expect(errores, informe).toEqual([]);
  });
}
