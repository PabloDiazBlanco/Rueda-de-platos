// Casos de la compra pegada en la nevera: lo que se decide sin pintar (logica/compra-notas.js), de qué es cada nota (ui/menu/notas-compra.js) y la nevera
// pintada de verdad, con sus líneas que se tachan (ui/menu/nevera-compra.jsx). Los importa validacion/tests.js. No forma parte de la app. Los valores
// esperados, a mano. Con dos aparatos y el menú entero, en ci/pruebas-app/ (menus-despensa, pantallas y fecha-menu).
import React from "react";
import { cargarApp } from "cargador-ui";
import { altoDeNota, cuentaDeLaCompra, partirNombre, repartirNotas, separarAcabadas, tachadasAlFinal } from "compra-notas";
import { caso, pintar } from "./navegacion-pruebas.js";

const h = React.createElement;
// Con el cargador, y no con un `import`: notas-compra.js trae iconos (ui/comun/categorias.js), que solo existen pasando por él.
const traer = (archivo) => cargarApp({ base: "../", entrada: archivo, soloEntrada: true });
const deQueSon = () => traer("ui/menu/notas-compra.js");
// «arroz+» es una fila tachada; «arroz», una sin tachar.
const fila = (x) => ({ clave: x.replace("+", ""), nombre: x.replace("+", ""), tachada: x.endsWith("+") });
const nota = (clave, filas, resto = {}) => ({ clave, titulo: clave.toUpperCase(), filas: filas.split(" ").filter(Boolean).map(fila), ...resto });
const enTexto = (notas) => notas.map((n) => `${n.clave}[${n.filas.map((f) => f.nombre + (f.tachada ? "+" : "")).join(" ")}]`).join(" ");

const casosDeLasNotas = [
  caso("Lo tachado baja al final de su nota, y cada mitad sigue en su orden", () => tachadasAlFinal("a+ b c+ d".split(" ").map(fila)).map((f) => f.nombre).join(" "), "b d a c"),
  caso("La carpeta con todo tachado pasa a «Listas»; una con algo pendiente se queda", () => {
    const { enLaNevera, acabadas } = separarAcabadas([nota("carne", "pollo+ pavo"), nota("fruta", "pera+"), nota("pan", "barra")]);
    return { nevera: enTexto(enLaNevera), listas: enTexto(acabadas) };
  }, { nevera: "carne[pavo pollo+] pan[barra]", listas: "fruta[pera+]" }),
  // Patata: comprada para la semana 1, y en la 2 hace falta más.
  caso("Lo tachado que no llega no está hecho: se queda arriba, su nota no se va a «Listas» y cuenta como que queda", () => {
    const notas = [{ clave: "n", filas: [fila("arroz+"), { ...fila("patata+"), falta: "500 g" }] }];
    const { enLaNevera, acabadas } = separarAcabadas(notas);
    return { nevera: enTexto(enLaNevera), listas: enTexto(acabadas), quedan: cuentaDeLaCompra(notas).quedan };
  }, { nevera: "n[patata+ arroz+]", listas: "", quedan: 1 }),
  // Es por donde se apunta: acabada, lo suyo se va y ella se queda. Vacía, no es que esté acabada.
  caso("«Limpieza y casa» no se va nunca, ni acabada ni vacía", () => {
    const con = (filas) => separarAcabadas([nota("limpieza", filas, { fija: true })]);
    const ver = ({ enLaNevera, acabadas }) => `${enTexto(enLaNevera)} / ${enTexto(acabadas)}`;
    return { acabada: ver(con("gel+")), vacia: ver(con("")), aMedias: ver(con("gel+ papel")) };
  }, { acabada: "limpieza[] / limpieza[gel+]", vacia: "limpieza[] / ", aMedias: "limpieza[papel gel+] / " }),
  caso("Cuánto queda cuenta todas las notas; sin ninguna fila, todo a cero", () => {
    const ver = (...notas) => { const { quedan, hechas, total } = cuentaDeLaCompra(notas); return `quedan ${quedan}, ${hechas} de ${total}`; };
    return { varias: ver(nota("a", "1+ 2 3"), nota("b", "4+"), nota("c", "")), nada: ver(nota("c", "")) };
  }, { varias: "quedan 2, 2 de 4", nada: "quedan 0, 0 de 0" }),
  // 74 del título; 3 letras, un renglón: 39; 14 letras, dos: 2 × 19 + 6 = 44; 27 letras, tres: 3 × 19 + 6 = 63.
  caso("El alto de una nota: su título y cada línea, más alta si el nombre ocupa varios renglones", () => ({
    vacia: altoDeNota({ filas: [] }), tres: altoDeNota({ filas: [3, 14, 27].map((n) => ({ nombre: "x".repeat(n) })) }),
  }), { vacia: 74, tres: 220 }),
  // Con k líneas cortas mide 74 + 39k: A 230; B, C, D, E y F, 113. Izquierda: A 230. Derecha: B 113, C 226 y D 339 (226 < 230). E, a la izquierda
  // (230 < 339): 343. F, a la derecha (339 < 343).
  caso("Cada nota va a la columna más corta, y si empatan, a la izquierda", () => {
    const repartir = (notas, columnas) => repartirNotas(notas, columnas).map((c) => c.map((n) => n.clave).join("")).join(" | ");
    const seis = [nota("A", "1 2 3 4"), ..."BCDEF".split("").map((x) => nota(x, "1"))];
    return { dos: repartir(seis, 2), una: repartir(seis, 1), empate: repartir([nota("X", "1"), nota("Y", "1"), nota("Z", "1")], 2), ninguna: repartir([], 2) };
  }, { dos: "AE | BCDF", una: "ABCDEF", empate: "XZ | Y", ninguna: " | " }),
  caso("Lo del paréntesis final va aparte; uno en medio o un nombre que es todo paréntesis, no", () => {
    const ver = (x) => { const { principal, resto } = partirNombre(x); return `${principal}~${resto}`; };
    return [ver("Arroz basmati (crudo, Hacendado)"), ver("Lechuga"), ver("Pan (molde) integral"), ver("Yogur (0%) natural (Hacendado)"), ver("(sin nombre)"), ver("")].join(" · ");
  }, "Arroz basmati~(crudo, Hacendado) · Lechuga~null · Pan (molde) integral~null · Yogur (0%) natural~(Hacendado) · (sin nombre)~null · ~null"),
];

// ---------- De qué es cada nota ----------
// Lo que da `listaNeta` de useDespensa, con lo justo. Arroz: hacen falta 500 g y hay 200. Pollo: 1.250 g y nada en casa. Huevo: comprado, 396 g.
// Lenteja: hay de sobra. Tomate y lechuga, sin cantidad: uno falta y la otra está.
const NETA = [
  { key: "pollo", nombre: "Pollo", categoria: "proteinas", necesito: 1250, tengo: 0, comprar: 1250 },
  { key: "huevo", nombre: "Huevo", categoria: "proteinas", necesito: 396, tengo: 396, comprar: 0, comprado: true, compra: { delta: 396 } },
  { key: "arroz", nombre: "Arroz", categoria: "carbohidratos", necesito: 500, tengo: 200, comprar: 300 },
  { key: "lenteja", nombre: "Lenteja", categoria: "legumbres", necesito: 60, tengo: 900, comprar: 0 },
  { key: "tomate", nombre: "Tomate", categoria: "vegetales", sinCantidad: true, comprar: true },
  { key: "lechuga", nombre: "Lechuga", categoria: "vegetales", sinCantidad: true, comprar: false },
  { key: "raro", nombre: "Raro", categoria: "de-antes", necesito: 10, tengo: 0, comprar: 10 },
];
const despensaCon = (confirmado, hechas = []) => ({
  confirmado, listaNeta: () => NETA, comprar: (f) => hechas.push("compra " + f.key), desComprar: (f) => hechas.push("quita " + f.key),
});

const casosDeQueEsCadaNota = [
  caso("Del menú completo: una por carpeta, en su orden; qué se compra, lo que ya hay solo si hay algo, y lo de casa aparte", async () => {
    const { comidaDelCompleto } = await deQueSon();
    const { notas, enCasa } = comidaDelCompleto(despensaCon(true), 1, "es");
    return {
      notas: notas.map((n) => `${n.titulo}: ${n.filas.map((f) => [f.nombre, f.cantidad, f.debajo, f.tachada && "tachada"].filter(Boolean).join(", ")).join("; ")}`).join(" | "),
      enCasa: enCasa.map((f) => `${f.nombre}, ${f.detalle}`).join(" | "),
    };
  }, {
    notas: "Proteínas: Pollo, 1.3 kg; Huevo, 396 g, tachada | Hidratos: Arroz, 300 g, necesitas 500 g · tienes 200 g | Verduras: Tomate | Sin categoría: Raro, 10 g",
    enCasa: "Lenteja, necesitas 60 g · tienes 900 g | Lechuga, lo tienes",
  }),
  // Compradas 1.000 g de cada una. Patata: hacen falta 1.500 y siguen los 1.000, faltan 500. Arroz: hacen falta 800, llega. Pan: hacen falta 648, pero de
  // los 1.000 solo quedan 48, faltan 600. Avena: 400 y quedan 397, lo que se pierde redondeando al
  // cocinar. Semillas: 8 y no queda nada, faltan 8 (se perdona hasta la mitad, 4). Fruta, sin cantidad: no se sabe. Lo que se comparte, solo lo que falta.
  caso("De lo tachado se dice cuánto falta todavía, mirando lo que hay de verdad en la despensa, y es lo que se comparte", async () => {
    const { comidaDelCompleto } = await deQueSon();
    const { documentoDeLaCompra } = await traer("ui/menu/lista-compra-piezas.jsx");
    const comprada = (foodId, necesito, resto) => ({ key: foodId, foodId, nombre: foodId, categoria: "panes", necesito, tengo: 0, comprar: necesito, comprado: true, compra: { delta: 1000 }, ...resto });
    const filas = [comprada("patata", 1500), comprada("arroz", 800), comprada("pan", 648), comprada("avena", 400), comprada("semillas", 8), comprada("fruta", true, { sinCantidad: true, compra: {} })];
    const gramos = { patata: 1000, arroz: 1000, pan: 48, avena: 397, semillas: 0 };
    const items = [...Object.keys(gramos).map((foodId) => ({ id: foodId, foodId, gramos: gramos[foodId] })), { id: "fruta", foodId: "fruta", tengo: true }];
    const { notas } = comidaDelCompleto({ ...despensaCon(true), despensa: { items }, listaNeta: () => filas }, 2, "es");
    const { lineas } = documentoDeLaCompra({ notas, fecha: {}, alcance: 2, idioma: "es" }).secciones[0];
    return { falta: notas[0].filas.map((f) => `${f.nombre} ${f.falta}`).join(", "), compartido: lineas.map((l) => `${l.texto} ${l.detalle}`).join(", ") };
  }, { falta: "patata 500 g, arroz null, pan 600 g, avena null, semillas 8 g, fruta null", compartido: "patata 500 g, pan 600 g, semillas 8 g" }),
  caso("Confirmado, tocar lo pendiente lo compra y lo comprado lo quita; sin confirmar, no se toca nada", async () => {
    const { comidaDelCompleto } = await deQueSon();
    const hechas = [];
    comidaDelCompleto(despensaCon(true, hechas), 1, "es").notas[0].filas.forEach((f) => f.alternar());
    return { hechas: hechas.join(", "), sinConfirmar: comidaDelCompleto(despensaCon(false), 1, "es").notas.flatMap((n) => n.filas).filter((f) => f.alternar).length };
  }, { hechas: "compra pollo, quita huevo", sinConfirmar: 0 }),
  caso("«Limpieza y casa» está siempre y se tacha sin confirmar ningún menú", async () => {
    const { notaDeLimpieza } = await deQueSon();
    const tocadas = [];
    const { fija, filas } = notaDeLimpieza({ limpieza: [{ id: "l1", nombre: "Gel", comprado: true }, { id: "l2", nombre: "Papel" }], alternarLimpieza: (id) => tocadas.push(id) }, "es");
    filas.forEach((f) => f.alternar());
    return { fija, filas: enTexto([{ clave: "", filas }]), tocadas: tocadas.join(" "), vacia: notaDeLimpieza({ limpieza: [] }, "es").filas.length };
  }, { fija: true, filas: "[Gel+ Papel]", tocadas: "l1 l2", vacia: 0 }),
];

// ---------- La nevera pintada ----------
const unMomento = () => new Promise((listo) => setTimeout(listo, 30));
const casosPintados = [
  // El foco: al tachar, la línea se mueve de sitio, y el navegador se lo quitaría a quien va con el teclado.
  caso("Tocar una línea la tacha y baja con el foco puesto; la última de su nota se va a «Listas», y el foco, con ella", async () => {
    const { NeveraCompra } = await traer("ui/menu/nevera-compra.jsx");
    function Prueba() {
      const [tachadas, setTachadas] = React.useState(["pera"]);
      const alternar = (clave) => () => setTachadas((v) => (v.includes(clave) ? v.filter((x) => x !== clave) : [...v, clave]));
      const filas = (...claves) => claves.map((clave) => ({ clave, nombre: clave, tachada: tachadas.includes(clave), alternar: alternar(clave) }));
      return h(NeveraCompra, { idioma: "es", onApuntar: () => {}, notas: [
        { clave: "carne", titulo: "Carne", filas: filas("pollo", "pavo") }, { clave: "fruta", titulo: "Fruta", filas: filas("pera") }, { clave: "pan", titulo: "Pan", filas: [{ clave: "barra", nombre: "barra" }] },
      ] });
    }
    return pintar(h(Prueba), async (_, caja) => {
      document.body.append(caja);
      try {
        const lineas = () => [...caja.querySelectorAll("[role=checkbox]")];
        const ver = () => lineas().map((e) => e.textContent + (e.getAttribute("aria-checked") === "true" ? "+" : "")).join(" ");
        const tocar = async (nombre) => { const e = lineas().find((x) => x.textContent === nombre); e.focus(); e.click(); await unMomento(); };
        const conFoco = () => document.activeElement.dataset.linea || (document.activeElement.hasAttribute("data-listas") ? "Listas" : "nada");
        const visto = { alAbrir: ver() };
        await tocar("pollo");
        Object.assign(visto, { uno: ver(), focoUno: conFoco() });
        await tocar("pavo");
        Object.assign(visto, { todos: ver(), focoTodos: conFoco(), listas: caja.querySelector("[data-listas]").textContent });
        caja.querySelector("[data-listas]").click();
        await unMomento();
        visto.abierta = ver();
        return visto;
      } finally {
        caja.remove();
      }
    });
  }, { alAbrir: "pollo pavo", uno: "pavo pollo+", focoUno: "pollo", todos: "", focoTodos: "Listas", listas: "Listas Carne · Fruta", abierta: "pollo+ pavo+ pera+" }),
];

export const gruposCompraNotas = () => [
  { grupo: "Compra en la nevera: las notas", casos: casosDeLasNotas },
  { grupo: "Compra en la nevera: de qué es cada una", casos: casosDeQueEsCadaNota },
  { grupo: "Compra en la nevera: tachar tocando", casos: casosPintados },
];
