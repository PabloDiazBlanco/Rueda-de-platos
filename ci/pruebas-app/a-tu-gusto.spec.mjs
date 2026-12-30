// El inicio a tu gusto (ui/inicio/fondos.js, Ajustes › Pantalla de inicio; documentacion/navegacion.md): el fondo se ve en el inicio y en ninguna otra
// pantalla, se queda al recargar y llega al otro aparato; «Volver a como estaba al principio» no toca nada más; y quien no cambia nada no escribe nada.
// Las cuentas (qué operación gana, el contraste de los nombres), en validacion/apariencia-pruebas.js y validacion/fondos-pruebas.js.
import {
  test, expect, crearCuentaVerificada, cuentaEnDosAparatos, dejarListaSinConexion, entrar, hacerAlta, enLaApp, irA, irAAjuste, casita, boton,
  leerClave, escribirClave, pendientesEnLaCola, DATOS, LLEGA_EN, ERRORES_SIN_CONEXION, MUNECO_DE_SERIE,
} from "./ayudas-app.mjs";

const ESTRECHO = { viewport: { width: 320, height: 640 } };
const IDIOMAS = ["es", "en", "ca", "gl", "eu"];
const VOLVER = "Volver a como estaba al principio";
const titulo = (pagina) => pagina.getByRole("banner").getByRole("heading", { level: 1 });
const dibujitos = (pagina) => pagina.getByRole("switch", { name: "Dibujitos de fondo" });
const apariencia = async (cuenta) => (await leerClave(cuenta.uid, DATOS)).apariencia;
// Todo lo demás de la cuenta, sin los sellos del motor, que cambian con cada operación. Los dos avisos, apagados si no están: la migración los pone, y
// se guardan con la primera operación que escriba después del alta, sea la que sea.
async function loDemas(cuenta) {
  const { apariencia: _suya, _sellos, perfil, ...resto } = await leerClave(cuenta.uid, DATOS);
  return { ...resto, perfil: { notificacionesPush: false, avisoDescongelar: false, ...perfil } };
}
async function abrirFondo(pagina) {
  await irAAjuste(pagina, "Pantalla de inicio");
  await boton(pagina, /^Fondo/).click();
  await expect(titulo(pagina)).toHaveText("Fondo");
}
// Lo que hay pintado detrás de todo: un color de cada fondo, que ningún otro tiene, y si lleva dibujitos.
const COLORES = { Crema: "rgb(241, 237, 224)", Menta: "rgb(188, 216, 197)", Noche: "rgb(43, 70, 96)" };
const detras = (pagina) => pagina.locator("main").evaluate((main) => {
  const { backgroundColor, backgroundImage } = getComputedStyle(main.parentElement);
  return `${backgroundImage} ${backgroundColor}`;
});
async function seVe(pagina, nombre, conDibujos) {
  await expect.poll(() => detras(pagina), { timeout: LLEGA_EN }).toContain(COLORES[nombre]);
  expect((await detras(pagina)).includes("data:image/svg+xml"), "los dibujitos").toBe(conDibujos);
}

test("El fondo se elige, se ve solo en el inicio, sigue al recargar y llega al otro aparato; volver al principio lo quita en los dos, y nada más", async ({ aparatos }) => {
  const { cuenta, a, b } = await cuentaEnDosAparatos(aparatos);

  // 1. Cuenta nueva: el de siempre, con sus dibujitos. Mirar no escribe, y tocar el que ya está puesto o volver a lo de serie, tampoco.
  await seVe(a, "Crema", true);
  await expect(a.getByRole("main")).not.toContainText(/fondo|pantalla de inicio/i);
  for (const pagina of [a, b]) await expect.poll(() => pendientesEnLaCola(pagina), { timeout: LLEGA_EN }).toEqual([]);
  const deAntes = await leerClave(cuenta.uid, DATOS);
  await abrirFondo(a);
  await expect(boton(a, "Crema")).toHaveAttribute("aria-pressed", "true");
  await expect(dibujitos(a)).toBeChecked();
  await boton(a, "Crema").click();
  await boton(a, "← Pantalla de inicio").click();
  await boton(a, VOLVER).click();
  await boton(a, "Sí, volver").click();
  await expect(titulo(a)).toHaveText("FoodDraft");
  await a.waitForTimeout(3000); // lo que se comprueba es que no salga nada
  expect(await pendientesEnLaCola(a)).toEqual([]);
  expect(await leerClave(cuenta.uid, DATOS)).toEqual(deAntes);

  // 2. Menta y sin dibujitos. Solo el inicio cambia; y el otro aparato, sin tocarlo.
  const resto = await loDemas(cuenta);
  await abrirFondo(a);
  await boton(a, "Menta").click();
  await expect(boton(a, "Menta")).toHaveAttribute("aria-pressed", "true");
  await expect(boton(a, "Crema")).toHaveAttribute("aria-pressed", "false");
  await dibujitos(a).click();
  await expect(dibujitos(a)).not.toBeChecked();
  await seVe(a, "Crema", false); // Ajustes, con el papel de siempre
  await boton(a, "← Pantalla de inicio").click();
  await expect(boton(a, /^Fondo/)).toHaveText("FondoMenta");
  await casita(a).click();
  await seVe(a, "Menta", false);
  await seVe(b, "Menta", false);
  await expect.poll(() => apariencia(cuenta), { timeout: LLEGA_EN }).toEqual({ aspecto: MUNECO_DE_SERIE, fondo: { cual: "menta", dibujos: false } });
  await a.reload();
  await enLaApp(a);
  await seVe(a, "Menta", false);

  // 3. Volver a como estaba, desde el otro. «Cancelar» no hace nada.
  await irAAjuste(b, "Pantalla de inicio");
  await boton(b, VOLVER).click();
  await expect(b.getByText(/también en tus otros dispositivos/)).toBeVisible();
  await boton(b, "Cancelar").click();
  await expect(boton(b, /^Fondo/)).toHaveText("FondoMenta");
  await boton(b, VOLVER).click();
  await boton(b, "Sí, volver").click();
  await expect(titulo(b)).toHaveText("FoodDraft");
  await seVe(b, "Crema", true);
  await seVe(a, "Crema", true);
  await expect.poll(() => apariencia(cuenta), { timeout: LLEGA_EN }).toEqual({ aspecto: MUNECO_DE_SERIE, orden: null, fondo: null });
  expect(await loDemas(cuenta)).toEqual(resto);

  await aparatos.comprobarAlFinal();
});

test("Sin conexión el fondo cambia igual y sale solo al volver la red; y el orden que guardó otra versión de la app se respeta sin tocarlo", async ({ aparatos }) => {
  const { cuenta, A, a, b } = await cuentaEnDosAparatos(aparatos);
  await dejarListaSinConexion(a);
  await A.conConexion(false);
  await abrirFondo(a);
  await boton(a, "Noche").click();
  await casita(a).click();
  await seVe(a, "Noche", true);
  // Con el fondo oscuro, los nombres van en blanco y con su sombra.
  expect(await boton(a, "Premium").locator("span").last().evaluate((nombre) => {
    const { color, textShadow } = getComputedStyle(nombre);
    return `${color}, ${textShadow}`;
  })).toBe("rgb(255, 255, 255), rgba(0, 0, 0, 0.5) 0px 1px 3px");
  expect((await pendientesEnLaCola(a)).map((c) => c.op)).toEqual(["editarApariencia"]);
  // Recargada sin red, la app no se abre (sin los datos del servidor no se da nada por cargado): el cambio espera en el aparato.
  await a.reload();
  await expect(a.getByText("No se han podido cargar tus datos")).toBeVisible({ timeout: LLEGA_EN });
  await seVe(b, "Crema", true);
  await A.conConexion(true);
  await boton(a, "Reintentar").click();
  await enLaApp(a);
  await seVe(a, "Noche", true);
  await seVe(b, "Noche", true);
  await expect.poll(() => apariencia(cuenta), { timeout: LLEGA_EN }).toEqual({ aspecto: MUNECO_DE_SERIE, fondo: { cual: "noche", dibujos: true } });

  // Un orden con uno que esta copia no conoce, y sin el del avatar, como el de quien lo guardó antes de que lo hubiera: le sale al final de la barra.
  const orden = { ventanas: [["premium", "del-futuro", "nutricion"], ["cuerpo", "fitdraft", "informes"]], barra: ["ayuda", "perfil", "ajustes"] };
  const datos = await leerClave(cuenta.uid, DATOS);
  await escribirClave(cuenta.uid, DATOS, { ...datos, apariencia: { ...datos.apariencia, orden } });
  const nombres = (pagina, donde) => pagina.locator(`${donde} button`).evaluateAll((botones) => botones.map((x) => x.innerText.replace(/\u00AD/g, "").trim()));
  await expect.poll(async () => (await nombres(b, "main"))[0], { timeout: LLEGA_EN }).toBe("Premium");
  expect((await nombres(b, "main")).slice(0, 5)).toEqual(["Premium", "Nutrición", "Cuerpo", "FitDraft", "Informes"]);
  expect(await nombres(b, "nav")).toEqual(["Ayuda", "Perfil", "Ajustes", "Avatar"]);
  await irA(b, "Premium");
  await casita(b).click();
  expect((await apariencia(cuenta)).orden).toEqual(orden);

  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});

// Con el teclado: el marco de dónde se está va dentro de la miniatura, así que no puede tocar el nombre ni confundirse con el verde de la elegida.
async function elFocoSeVe(pagina) {
  const marcos = () => pagina.getByRole("main").locator("[aria-pressed]").evaluateAll((opciones) => opciones
    .filter((o) => getComputedStyle(o.firstElementChild, "::after").content !== "none")
    .map((o) => {
      const { outlineStyle, outlineWidth, outlineOffset, boxShadow } = getComputedStyle(o.firstElementChild, "::after");
      return `${o.textContent}: ${outlineStyle} ${outlineWidth} a ${outlineOffset}, ${boxShadow}, y en el botón ${getComputedStyle(o).outlineStyle}`;
    }));
  const como = "solid 3px a -3px, rgb(255, 253, 247) 0px 0px 0px 5px inset, y en el botón none"; // y 2 px claros por dentro, para los fondos oscuros
  expect(await marcos()).toEqual([]);
  await boton(pagina, "← Pantalla de inicio").focus();
  await pagina.keyboard.press("Tab");
  await expect(boton(pagina, "Crema")).toBeFocused();
  await expect(boton(pagina, "Crema")).toHaveAttribute("aria-pressed", "true");
  expect(await marcos()).toEqual([`Crema: ${como}`]);
  await pagina.keyboard.press("Tab");
  expect(await marcos()).toEqual([`Menta: ${como}`]);
}

test("El apartado cabe a 320 px en los cinco idiomas, y todo se toca en 44 px; con el teclado se ve en qué fondo se está", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  const a = await (await aparatos.abrir("A", ESTRECHO)).pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  const malos = [];
  const medir = async (donde) => malos.push(...(await a.evaluate(() => {
    const ancho = document.documentElement.clientWidth;
    return [...document.querySelectorAll("main button")].filter((e) => !/^←/.test(e.textContent)).flatMap((e) => {
      const caja = e.getBoundingClientRect();
      if (e.hasAttribute("aria-pressed")) e.style.fontWeight = "700"; // el elegido va más grueso, y puede ser cualquiera
      const texto = document.createRange();
      texto.selectNodeContents(e);
      const seSale = [...texto.getClientRects()].some((r) => r.left < caja.left - 1 || r.right > caja.right + 1);
      return [caja.height < 44 && "bajo", (seSale || caja.right > ancho) && "se sale"].filter(Boolean).map((mal) => `${e.textContent}: ${mal}`);
    });
  })).map((mal) => `${donde}: ${mal}`));
  await abrirFondo(a);
  await elFocoSeVe(a);
  for (const idioma of IDIOMAS) {
    const datos = await leerClave(cuenta.uid, DATOS);
    await escribirClave(cuenta.uid, DATOS, { ...datos, perfil: { ...datos.perfil, idioma } });
    await expect.poll(() => a.evaluate(() => document.documentElement.lang), { timeout: LLEGA_EN }).toBe(idioma);
    await expect(a.getByRole("main").locator("[aria-pressed]")).toHaveCount(8);
    await medir(`${idioma}, Fondo`);
    await a.getByRole("main").getByRole("button").first().click(); // la flecha
    await expect(a.locator('[data-ajuste="volver-al-principio"]')).toBeVisible();
    await medir(`${idioma}, Pantalla de inicio`);
    await a.getByRole("main").getByRole("button").nth(1).click();
  }
  expect(malos).toEqual([]);
  await aparatos.comprobarAlFinal();
});
