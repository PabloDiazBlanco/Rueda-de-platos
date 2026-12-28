// Los avisos de salud y de privacidad que se ven siempre, sin × (documentacion/navegacion.md, «Las explicaciones»): el pie de los informes que
// interpretan el cuerpo, la valoración del peso y la foto que se envía a Google. validacion/explicaciones-pruebas.js (`AVISOS_FIJOS`) mira que estén
// escritos en el código de su pantalla; aquí, que se vean, que se lean enteros a 320 px en los cinco idiomas y que salgan antes de lo que avisan.
import {
  test, expect, cuentaNueva, contestarFuncion, darPremium, irA, boton, icono, leerClave, escribirClave, hoyEnEspana, masDias, DATOS, LLEGA_EN,
} from "./ayudas-app.mjs";

const MOVIL_ESTRECHO = { width: 320, height: 640 };
// Un punto rojo: a la prueba le da igual lo que se vea, pero el navegador tiene que poder abrirla para reducirla (ui/comun/reducir-foto.js).
const FOTO = {
  name: "etiqueta.png", mimeType: "image/png",
  buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64"),
};

async function cambiarDatos(uid, cambiar) {
  await escribirClave(uid, DATOS, cambiar(await leerClave(uid, DATOS)));
}
async function seLeeEntero(pagina, aviso) {
  await expect(aviso).toBeVisible({ timeout: LLEGA_EN });
  await aviso.scrollIntoViewIfNeeded();
  const { x, width } = await aviso.boundingBox();
  expect(x >= 0 && x + width <= 320).toBe(true);
  expect(await pagina.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
}
// `textos`: el del aviso en cada idioma. `donde(texto)`: los sitios de la pantalla donde tiene que estar.
async function enLosCincoIdiomas(pagina, uid, textos, donde) {
  expect(Object.keys(textos)).toHaveLength(5);
  for (const [idioma, texto] of Object.entries(textos)) {
    await cambiarDatos(uid, (datos) => ({ ...datos, perfil: { ...datos.perfil, idioma } }));
    for (const aviso of donde(texto)) await seLeeEntero(pagina, aviso);
  }
}
async function vaAntes(uno, otro) {
  for (const pieza of [uno, otro]) await expect(pieza).toBeVisible(); // si falta una, se dice enseguida: medirla la esperaría hasta el final
  expect((await uno.boundingBox()).y).toBeLessThan((await otro.boundingBox()).y);
}

test("Cruzados y el Constructor dicen siempre al pie que no sustituyen a un profesional", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaNueva(aparatos, MOVIL_ESTRECHO);
  await darPremium(cuenta.uid);
  await irA(a, "Cruzados");
  const pie = (texto) => a.getByRole("main").getByText(texto);
  await seLeeEntero(a, pie(/no sustituyen la valoración de un profesional/));
  await icono(a.getByRole("navigation"), "Constructor").click();
  await enLosCincoIdiomas(a, cuenta.uid, {
    es: /no sustituyen la valoración de un profesional/, en: /don’t replace advice from a nutrition, training or health professional/,
    ca: /no substitueixen la valoració d’un professional/, gl: /non substitúen a valoración dun profesional/, eu: /ez dute ordezten .* profesional baten balorazioa/,
  }, (texto) => [pie(texto)]);
  await aparatos.comprobarAlFinal();
});

test("Peso: al cerrar un ciclo, la valoración dice que es orientativa antes de ofrecer el cambio de calorías", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaNueva(aparatos, MOVIL_ESTRECHO);
  await darPremium(cuenta.uid);
  // Cuatro semanas en definición perdiendo 1,6 kg cada una, un 2 % (el riesgo se avisa desde el 1,5 %): el ciclo, de tres, está para cerrar.
  const hoy = hoyEnEspana();
  const entradas = [80, 78.4, 76.8, 75.2].map((peso, i) => (
    { id: `aviso${i}`, fecha: masDias(hoy, 7 * i - 28), peso, atipico: false, motivo: "", fuente: "bascula" }
  ));
  await cambiarDatos(cuenta.uid, (datos) => ({
    ...datos,
    perfil: { ...datos.perfil, objetivo: "definicion" },
    pesoTracking: { ...datos.pesoTracking, duracionSemanas: 3, cicloInicio: entradas[0].fecha, entradas, recordatorioDescartadoFecha: hoy },
  }));
  await irA(a, "Peso");
  const valoracion = a.getByText(/^Estás perdiendo peso muy rápido .* con riesgo de perder masa muscular/);
  await expect(valoracion).toBeVisible({ timeout: LLEGA_EN });
  const aviso = (texto) => a.getByRole("main").getByText(texto);
  await vaAntes(valoracion, aviso(/no sustituye la de un profesional/));
  await vaAntes(aviso(/no sustituye la de un profesional/), a.getByRole("checkbox", { name: /Aplicar ajuste: \+200 kcal/ }));
  await enLosCincoIdiomas(a, cuenta.uid, {
    es: /no sustituye la de un profesional de la salud o de la nutrición/, en: /doesn’t replace advice from a health or nutrition professional/,
    ca: /no substitueix la d’un professional de la salut o de la nutrició/, gl: /non substitúe a dun profesional da saúde ou da nutrición/,
    eu: /ez du ordezten osasun edo elikadura arloko profesional batena/,
  }, (texto) => [aviso(texto)]);
  await aparatos.comprobarAlFinal();
});

test("Lector de etiquetas: que la foto va a Google se lee antes de hacerla, antes de enviarla y antes de volver a leerla", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaNueva(aparatos, MOVIL_ESTRECHO);
  await darPremium(cuenta.uid);
  const enviadas = await contestarFuncion(a, "analyzeFoodPhoto", () => ({ kcal: 120, prot: 10, fat: 5, carb: 8 }));
  const texto = "Para leer la etiqueta, la foto se envía al asistente de IA de Google (Gemini).";

  // 1. En el catálogo, al lado del botón que abre la cámara y sin haberlo tocado.
  await irA(a, "Catálogo");
  await seLeeEntero(a, a.getByRole("main").getByText(texto));

  // 2. Con la foto ya elegida, encima del botón que la envía. Hasta tocarlo no ha salido nada.
  await a.locator('input[type="file"]').setInputFiles(FOTO);
  const enCatalogo = (aviso) => a.getByRole("main").getByText(aviso);
  const enLaVentana = (aviso) => a.getByText(aviso).nth(1); // se pinta después del catálogo, que sigue detrás
  const enviar = boton(a, "🔍 Leer valores de la foto");
  await expect(enviar).toBeVisible();
  await vaAntes(enLaVentana(texto), enviar);
  expect(enviadas).toHaveLength(0);

  // 3. Leída, sigue encima de «Volver a leer la foto», que la envía otra vez.
  await enviar.click();
  await expect(boton(a, "Volver a leer la foto")).toBeVisible({ timeout: LLEGA_EN });
  expect(enviadas).toHaveLength(1);
  await vaAntes(enLaVentana(texto), boton(a, "Volver a leer la foto"));

  // 4. En los cinco idiomas, en los dos sitios.
  await enLosCincoIdiomas(a, cuenta.uid, {
    es: texto, en: "To read the label, the photo is sent to Google’s AI assistant (Gemini).",
    ca: "Per llegir l’etiqueta, la foto s’envia a l’assistent d’IA de Google (Gemini).",
    gl: "Para ler a etiqueta, a foto envíase ao asistente de IA de Google (Gemini).",
    eu: "Etiketa irakurtzeko, argazkia Googleren AA laguntzaileari (Gemini) bidaltzen zaio.",
  }, (enSuIdioma) => [enCatalogo(enSuIdioma), enLaVentana(enSuIdioma)]);
  await aparatos.comprobarAlFinal();
});
