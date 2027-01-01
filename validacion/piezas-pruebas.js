// Casos de las piezas comunes de la estética nueva (ui/comun/: numeros.js, linea.jsx, mas-menos.jsx y hoja.jsx) y de los nombres «Verduras» e
// «Hidratos». Los importa validacion/tests.js. No forma parte de la app. Los valores esperados, a mano. Cómo se usan las piezas, en
// documentacion/navegacion.md («Las piezas comunes»).
import React from "react";
import { cargarApp } from "cargador-ui";
import { IDIOMAS_DISPONIBLES, t } from "i18n";
import { alPaso, decimalesDe, elMedio, leerNumero, numeroEditable, siguientePaso } from "../ui/comun/numeros.js";
import { buscarEnLaApp } from "../ui/inicio/indice.js";
import { caso, pintar } from "./navegacion-pruebas.js";

const h = React.createElement;
const ESFUERZO = { min: 1, max: 10, paso: 0.25 };
const GRAMOS = { min: 5, max: 2000, paso: 5 };
const lista = (cosas) => cosas.map(String).join(" ");

const casosDeNumeros = [
  caso("De un paso se va al de al lado; de un número suelto, al siguiente que cae en un paso; y de los límites no se sale", () => ({
    esfuerzo: lista([siguientePaso(7.25, 1, ESFUERZO), siguientePaso(7.25, -1, ESFUERZO), siguientePaso(10, 1, ESFUERZO), siguientePaso(1, -1, ESFUERZO)]),
    gramos: lista([siguientePaso(180, 1, GRAMOS), siguientePaso(183, 1, GRAMOS), siguientePaso(183, -1, GRAMOS), siguientePaso(5, -1, GRAMOS)]),
    desdeUno: lista([siguientePaso(5, -1, { min: 1, max: 99, paso: 5 }), siguientePaso(1, 1, { min: 1, max: 99, paso: 5 })]),
  }), { esfuerzo: "7.5 7 10 1", gramos: "185 185 180 5", desdeUno: "1 5" }),
  // 0,1 tres veces da 0,30000000000000004 si no se redondea, y dividido entre 0,1 no da 3 justo.
  caso("Los decimales binarios no dejan cola ni hacen que un toque se quede donde estaba", () => {
    const limites = { min: 0, max: 1, paso: 0.1 };
    let n = 0;
    const subida = Array.from({ length: 5 }, () => (n = siguientePaso(n, 1, limites)));
    const bajada = Array.from({ length: 5 }, () => (n = siguientePaso(n, -1, limites)));
    return { subida: lista(subida), bajada: lista(bajada), casi: siguientePaso(7.2500000001, 1, ESFUERZO) };
  }, { subida: "0.1 0.2 0.3 0.4 0.5", bajada: "0.4 0.3 0.2 0.1 0", casi: 7.5 }),
  // 7,3 / 0,25 = 29,2 → 29 × 0,25 = 7,25. El medio de 1 y 10 es 5,5; el de 1 y 4, 2,5, que de 1 en 1 sube a 3. Sin tope no hay medio.
  caso("Al paso más cercano, el medio, y cuántos decimales pide un paso", () => ({
    cerca: lista([alPaso(7.3, ESFUERZO), alPaso(0.2, ESFUERZO), alPaso(11, ESFUERZO)]),
    medio: lista([elMedio(ESFUERZO), elMedio({ min: 1, max: 4, paso: 1 }), elMedio({ min: 5, max: Infinity, paso: 5 })]),
    decimales: lista([5, 0.5, 0.25].map(decimalesDe)),
  }), { cerca: "7.25 1 10", medio: "5.5 3 5", decimales: "0 1 2" }),
  caso("Se lee con coma y con punto; sin decimales, «1.800» son mil ochocientos; lo que no es un número, nada", () => ({
    conDecimales: lista(["7,25", "7.25", " 7 ", "7,", ",5"].map((x) => leerNumero(x, 2))),
    sinDecimales: lista(["1.800", "1,800", "1800", "12.345.678"].map((x) => leerNumero(x, 0))),
    nada: lista(["", "  ", ",", "-5", "12g", "1,2,3", null, undefined].map((x) => leerNumero(x, 2))),
  }), { conDecimales: "7.25 7.25 7 7 0.5", sinDecimales: "1800 1800 1800 12345678", nada: "null null null null null null null null" }),
  caso("En la casilla, con la coma o el punto de cada idioma y sin separar los miles", () =>
    lista(IDIOMAS_DISPONIBLES.map(({ key }) => `${key}:${numeroEditable(7.25, key, 2)}/${numeroEditable(1800, key, 0)}`).sort()),
  "ca:7,25/1800 en:7.25/1800 es:7,25/1800 eu:7,25/1800 gl:7,25/1800"),
];

// ---------- Pintadas de verdad ----------
const traer = async (archivo) => cargarApp({ base: "../", entrada: archivo, soloEntrada: true });
// React solo se entera de lo que se escribe en un campo si el valor se pone por debajo de él.
function escribir(campo, valor) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(campo, valor);
  campo.dispatchEvent(new Event("input", { bubbles: true }));
}
const unMomento = () => new Promise((listo) => setTimeout(listo, 30));

// Pinta una pieza con su estado, hace `pasos` y devuelve lo que ha ido avisando.
async function conPieza(Pieza, props, alEmpezar, pasos) {
  const avisos = [];
  function Prueba() {
    const [valor, setValor] = React.useState(alEmpezar);
    return h(Pieza, { etiqueta: "Cantidad", idioma: "es", ...props, valor, onCambio: (n) => { avisos.push(n); setValor(n); } });
  }
  const visto = await pintar(h(Prueba), async (_, caja) => {
    document.body.append(caja); // suelta no puede coger el foco
    try {
      return await pasos(caja);
    } finally {
      caja.remove();
    }
  });
  return { avisos: lista(avisos), ...visto };
}

const casosPintados = [
  caso("La línea sin contestar no enseña nada elegido y lo dice; tocarla en su sitio ya contesta", async () => {
    const { LineaArrastrable } = await traer("ui/comun/linea.jsx");
    return conPieza(LineaArrastrable, ESFUERZO, null, async (caja) => {
      const linea = caja.querySelector("input");
      const estado = () => `${linea.classList.contains("sin-contestar")} ${linea.getAttribute("aria-valuetext")}`;
      const antes = estado();
      linea.click();
      await unMomento();
      return { antes, despues: estado() };
    });
  }, { avisos: "5.5", antes: "true Sin contestar", despues: "false 5,5" }),
  // Donde tocar no mueve la bola, vale el sitio. En una línea de 328 px el centro de la bola recorre 300, de 14 a 314: 14 es el 1; 314, el 10; y 214,
  // dos tercios, el 7. Pasada la punta, el límite.
  caso("Sin contestar, un toque que no mueve la bola apunta el número del sitio tocado, no el del medio", async () => {
    const { LineaArrastrable } = await traer("ui/comun/linea.jsx");
    const tocando = async (x) => (await conPieza(LineaArrastrable, ESFUERZO, null, async (caja) => {
      caja.style.width = "328px";
      const linea = caja.querySelector("input");
      linea.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1, clientX: linea.getBoundingClientRect().left + x }));
      await unMomento();
      return {};
    })).avisos;
    return { alPrincipio: await tocando(14), dosTercios: await tocando(214), pasada: await tocando(327) };
  }, { alPrincipio: "1", dosTercios: "7", pasada: "10" }),
  // Con el dedo, Chrome no manda ningún clic. 164 es el centro de la línea de 328 px: el 5,5. Soltar encima lo que se pulsó fuera, o el botón derecho, nada.
  caso("Con el dedo también contesta, sin clic; soltar encima algo que se pulsó en otro sitio, no", async () => {
    const { LineaArrastrable } = await traer("ui/comun/linea.jsx");
    const con = async (tipos, button = 0) => (await conPieza(LineaArrastrable, ESFUERZO, null, async (caja) => {
      caja.style.width = "328px";
      const linea = caja.querySelector("input");
      for (const tipo of tipos) linea.dispatchEvent(new PointerEvent(tipo, { bubbles: true, button, clientX: linea.getBoundingClientRect().left + 164 }));
      await unMomento();
      return {};
    })).avisos;
    const toque = ["pointerdown", "pointerup"];
    return { dedo: await con(toque), deFuera: await con(["pointerup"]), derecho: await con(toque, 2), bajando: await con(["pointerdown", "pointercancel", "pointerup"]) };
  }, { dedo: "5.5", deFuera: "", derecho: "", bajando: "" }),
  // El dedo se posa (8) y el navegador ve que era para bajar la página: vuelve a estar sin contestar.
  caso("Bajar la página pasando el dedo por la línea no contesta por la persona", async () => {
    const { LineaArrastrable } = await traer("ui/comun/linea.jsx");
    return conPieza(LineaArrastrable, ESFUERZO, null, async (caja) => {
      const linea = caja.querySelector("input");
      linea.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      escribir(linea, "8");
      await unMomento();
      linea.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true }));
      await unMomento();
      return { queda: linea.getAttribute("aria-valuetext") };
    });
  }, { avisos: "8 null", queda: "Sin contestar" }),
  caso("− y +: sin contestar, el primer toque pone el medio; en el tope, el + se apaga sin perder el foco", async () => {
    const { MasMenos } = await traer("ui/comun/mas-menos.jsx");
    return conPieza(MasMenos, { min: 1, max: 4, paso: 1, empiezaEn: 3 }, null, async (caja) => {
      const [, mas] = caja.querySelectorAll("button");
      const vacio = caja.querySelector("input").value;
      mas.focus();
      for (let i = 0; i < 3; i++) { mas.click(); await unMomento(); }
      return { vacio, queda: caja.querySelector("input").value, apagado: mas.getAttribute("aria-disabled"), foco: document.activeElement === mas };
    });
  }, { avisos: "3 4", vacio: "", queda: "4", apagado: "true", foco: true }),
  // «1» se queda en el mínimo, 5, mientras se sigue escribiendo; borrarlo todo deja lo que había al entrar.
  caso("Escribir: avisa a cada tecla con algo que se puede guardar, y vaciar la casilla deja lo de antes", async () => {
    const { MasMenos } = await traer("ui/comun/mas-menos.jsx");
    return conPieza(MasMenos, GRAMOS, 90, async (caja) => {
      const campo = caja.querySelector("input");
      // Los avisos del foco, a mano: con la ventana del navegador en segundo plano no salen solos.
      campo.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      for (const texto of ["1", "18", "183", "", "9999"]) { escribir(campo, texto); await unMomento(); }
      const escrito = campo.value;
      campo.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
      await unMomento();
      return { escrito, queda: campo.value };
    });
  }, { avisos: "5 18 183 90 2000", escrito: "9999", queda: "2000" }),
  caso("Junto a una línea, lo escrito va al paso más cercano", async () => {
    const { MasMenos } = await traer("ui/comun/mas-menos.jsx");
    return conPieza(MasMenos, { ...ESFUERZO, soloPasos: true }, 5, async (caja) => {
      escribir(caja.querySelector("input"), "7,3");
      await unMomento();
      return {};
    });
  }, { avisos: "7.25" }),
  caso("− y +: las flechas del teclado también mueven, el número nuevo se dice en voz alta, y se calla si lo cambia otro", async () => {
    const { MasMenos } = await traer("ui/comun/mas-menos.jsx");
    return pintar(h(MasMenos, { ...GRAMOS, valor: 90, etiqueta: "Cantidad", unidad: "g", idioma: "es", onCambio() {} }), async (repintar, caja) => {
      const avisos = [];
      const con = (valor) => h(MasMenos, { ...GRAMOS, valor, etiqueta: "Cantidad", unidad: "g", idioma: "es", onCambio: (n) => avisos.push(n) });
      const dicho = () => caja.querySelector("[aria-live]").textContent;
      const tecla = (key) => caja.querySelector("input").dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      document.body.append(caja);
      try {
        await repintar(con(90));
        tecla("ArrowUp");
        await repintar(con(95));
        const sube = dicho();
        tecla("ArrowDown");
        await repintar(con(90));
        const baja = dicho();
        await repintar(con(200));
        return { avisos: lista(avisos), sube, baja, deOtro: dicho() };
      } finally {
        caja.remove();
      }
    });
  }, { avisos: "95 90", sube: "95 g", baja: "90 g", deOtro: "" }),
  caso("Con la unidad pegada («183 g») también se lee", async () => {
    const { MasMenos } = await traer("ui/comun/mas-menos.jsx");
    return conPieza(MasMenos, { ...GRAMOS, unidad: "g" }, 90, async (caja) => {
      escribir(caja.querySelector("input"), "183 g");
      await unMomento();
      return {};
    });
  }, { avisos: "183" }),
  caso("El − y el + no se mueven cuando cambia lo largo del número", async () => {
    const { MasMenos } = await traer("ui/comun/mas-menos.jsx");
    const anchos = async (props, valores) => pintar(null, async (repintar, caja) => {
      document.body.append(caja);
      try {
        const vistos = new Set();
        for (const valor of valores) {
          await repintar(h(MasMenos, { ...props, valor, etiqueta: "Cantidad", idioma: "es", onCambio() {} }));
          vistos.add(caja.querySelector('[role="group"]').getBoundingClientRect().width);
        }
        return vistos.size;
      } finally {
        caja.remove();
      }
    });
    return { esfuerzo: await anchos({ ...ESFUERZO, grande: true }, [null, 5, 5.5, 5.25, 9.75, 10]), gramos: await anchos({ ...GRAMOS, unidad: "g" }, [null, 5, 90, 180, 2000]) };
  }, { esfuerzo: 1, gramos: 1 }),
  caso("El interruptor de una fila avisa de lo contrario de lo que enseña, y ocupado no hace nada", async () => {
    const { FilaInterruptor, Grupo } = await traer("ui/comun/filas.jsx");
    const avisos = [];
    const con = (props) => h(Grupo, null, h(FilaInterruptor, { titulo: "Avisar", onCambio: (x) => avisos.push(x), ...props }));
    await pintar(con({ activo: false }), async (repintar, caja) => {
      const boton = () => caja.querySelector('[role="switch"]');
      boton().click();
      await repintar(con({ activo: true }));
      boton().click();
      await repintar(con({ activo: true, ocupada: true }));
      boton().click();
    });
    return lista(avisos);
  }, "true false"),
  caso("Con algo sin guardar, «atrás» pregunta antes de cerrar la hoja; sin nada, la cierra", async () => {
    const { HojaInferior, cerrarLaUltima } = await traer("validacion/hoja-y-atras.js");
    const conCambios = async (hayCambios) => {
      const hecho = [];
      await pintar(h(HojaInferior, { titulo: "Arroz", idioma: "es", hayCambios, onCerrar: () => hecho.push("cierra") }), () => { cerrarLaUltima(() => hecho.push("pregunta")); });
      return lista(hecho);
    };
    return { con: await conCambios(true), sin: await conCambios(false) };
  }, { con: "pregunta", sin: "cierra" }),
  caso("Con cabecera, la rayita de arriba es el botón de cerrar; y el tabulador da la vuelta, también desde una lista", async () => {
    const { HojaInferior } = await traer("ui/comun/hoja.jsx");
    let cierres = 0;
    const hoja = h(HojaInferior, { titulo: "Arroz", cabecera: h("h2", null, "Arroz"), idioma: "es", onCerrar: () => { cierres += 1; } }, h("button", null, "Uno"), h("select", null, h("option", null, "Gramos")));
    return pintar(hoja, async (_, caja) => {
      document.body.append(caja);
      try {
        const rayita = caja.querySelector('button[aria-label="Cerrar"]');
        const lista = caja.querySelector("select");
        const tabular = (shiftKey) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true }));
        lista.focus();
        tabular(false);
        const delante = document.activeElement === rayita;
        tabular(true);
        const atras = document.activeElement === lista;
        rayita.click();
        return { delante, atras, cierres };
      } finally {
        caja.remove();
      }
    });
  }, { delante: true, atras: true, cierres: 1 }),
  // Del menú ⋮ a otra hoja: la segunda recuerda un botón de la primera, que ya no está. Con `autoFocus`, la primera no llega ni a devolver el foco.
  caso("De una hoja a otra, al cerrar la segunda el foco vuelve a donde estaba antes de la primera", async () => {
    const { HojaInferior } = await traer("ui/comun/hoja.jsx");
    const conSegunda = (dentro) => pintar(h("button", { id: "abre" }), async (repintar, caja) => {
      document.body.append(caja);
      const pantalla = (hoja) => h(React.Fragment, null, h("button", { id: "abre" }), hoja);
      const hojaDe = (titulo, hijo) => h(HojaInferior, { key: titulo, titulo, idioma: "es", onCerrar() {} }, hijo);
      try {
        await repintar(pantalla(null));
        caja.querySelector("#abre").focus();
        await repintar(pantalla(hojaDe("Menú", h("button", { id: "opcion" }))));
        caja.querySelector("#opcion").focus();
        await repintar(pantalla(hojaDe("Nota", dentro)));
        await repintar(pantalla(null));
        return document.activeElement.id;
      } finally {
        caja.remove();
      }
    });
    return { normal: await conSegunda(h("button", null, "Un minuto")), conCampo: await conSegunda(h("input", { autoFocus: true })) };
  }, { normal: "abre", conCampo: "abre" }),
  caso("La hoja coge el foco, para la página de debajo y, al cerrarse, devuelve las dos cosas", async () => {
    const { HojaInferior } = await traer("ui/comun/hoja.jsx");
    const abridor = document.createElement("button");
    document.body.append(abridor);
    abridor.focus();
    const caja = document.createElement("div");
    document.body.append(caja);
    try {
      const abierta = await pintar(h(HojaInferior, { titulo: "Cada cuánto", idioma: "es", onCerrar() {} }, h("button", null, "Dos veces")), async (repintar, dentro) => {
        caja.append(dentro);
        await repintar(null); // abierta dentro del documento, que suelta no puede coger el foco
        await repintar(h(HojaInferior, { titulo: "Cada cuánto", idioma: "es", onCerrar() {} }, h("button", null, "Dos veces")));
        const dialogo = dentro.querySelector('[role="dialog"]');
        return { foco: document.activeElement === dialogo, nombre: dialogo.getAttribute("aria-label"), quieta: document.body.style.overflow };
      });
      return { ...abierta, vuelve: document.activeElement === abridor, seMueve: document.body.style.overflow };
    } finally {
      caja.remove();
      abridor.remove();
    }
  }, { foco: true, nombre: "Cada cuánto", quieta: "hidden", vuelve: true, seMueve: "" }),
];

// ---------- Los nombres ----------
const casosDeNombres = [
  caso("El mismo nombre en los platos, en el cuestionario, en el catálogo y en los objetivos", () => {
    const de = (idioma, claves) => [...new Set(claves.map((clave) => t(idioma, clave)))].join(" / ");
    return Object.fromEntries(IDIOMAS_DISPONIBLES.map(({ key }) => [key, [
      de(key, ["categoria.carbo", "cuestionario.paso.carbohidratos", "categoriaAlimento.carbohidratos", "objetivosModal.carbos", "cuerpo.var.hidr"]),
      de(key, ["categoria.verdura", "cuestionario.paso.verduras", "categoriaAlimento.vegetales"]),
    ].join(" · ")]));
  }, {
    es: "Hidratos · Verduras", en: "Carbs · Vegetables", ca: "Hidrats · Verdures", gl: "Hidratos · Verduras", eu: "Karbohidratoak · Barazkiak",
  }),
  caso("El buscador de apps sigue encontrándolos por el nombre de antes", () => {
    const sale = (texto, idioma, destino) => buscarEnLaApp(texto, idioma, { perfil: { sexo: "mujer" }, hay: {} }).some((cosa) => (cosa.icono ? cosa.icono.destino : cosa.destino) === destino);
    return {
      es: sale("carbohidratos", "es", "carbo") && sale("hidratos", "es", "carbo") && sale("vegetales", "es", "verdura") && sale("verdura", "es", "verdura"),
      ca: sale("carbohidrats", "ca", "carbo") && sale("vegetals", "ca", "verdura"),
      gl: sale("carbohidratos", "gl", "carbo") && sale("vexetais", "gl", "verdura"),
    };
  }, { es: true, ca: true, gl: true }),
];

export const gruposPiezas = () => [
  { grupo: "Piezas comunes: los números", casos: casosDeNumeros },
  { grupo: "Piezas comunes: la línea, el − y + y la hoja, pintadas", casos: casosPintados },
  { grupo: "«Verduras» e «Hidratos», en los cinco idiomas", casos: casosDeNombres },
];
