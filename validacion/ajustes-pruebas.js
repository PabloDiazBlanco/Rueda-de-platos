// Casos de Ajustes: el buscador (logica/buscar-por-palabras.js) y su índice (ui/ajustes/indice.js), que se compara con los apartados pintados de verdad.
// Los importa validacion/tests.js. No forma parte de la app. Los valores esperados, a mano. Lo que pasa al tocar un resultado (a la vista, resaltado
// y con el foco), con el navegador, en ci/pruebas-app/ajustes.spec.mjs.
import React from "react";
import { DE_SERIE } from "avatar";
import { buscarPorPalabras } from "buscar-por-palabras";
import { AJUSTES_POR_DEFECTO } from "entreno-almacen";
import { clavesDeIdioma, t } from "i18n";
import { AJUSTES, filaDe, indiceEn, loQueSeBusca } from "../ui/ajustes/indice.js";
import { antepasadosDe, tituloDe } from "../ui/marco/navegacion.js";
import { caso, pintar } from "./navegacion-pruebas.js";

const APARIENCIA = { aspecto: DE_SERIE, fondo: { cual: "crema", dibujos: true }, cambiarFondo: () => {}, volverAlPrincipio: () => {} };

// ---------- El buscador ----------
const INDICE = [
  { clave: "pesaje", etiqueta: "Recordatorio de pesaje", apartado: "Notificaciones", otras: "avisos peso báscula" },
  { clave: "descongelar", etiqueta: "Aviso para descongelar", apartado: "Notificaciones", otras: "avisos nevera" },
  { clave: "peso", etiqueta: "Peso", apartado: "FitDraft", otras: "unidades kilos libras kg lb" },
  { clave: "vibracion", etiqueta: "Vibración al acabar el descanso", apartado: "FitDraft", otras: "silencio" },
  { clave: "esfuerzo", etiqueta: "Columna de esfuerzo (RIR)", apartado: "FitDraft", otras: "anotar" },
  { clave: "salir", etiqueta: "Cerrar sesión", apartado: "Mi cuenta", otras: "desconectar" },
];
const busca = (texto) => buscarPorPalabras(texto, INDICE).map((a) => a.clave).join(" ");
const cuantos = (texto) => buscarPorPalabras(texto, INDICE).length;

const casosDelBuscador = [
  caso("Por su nombre, por otra palabra o por su apartado, y con los mismos datos que tenía", () => ({
    nombre: busca("descanso"), otra: busca("libras"), apartado: busca("cuenta"), entero: buscarPorPalabras("libras", INDICE)[0] === INDICE[2],
  }), { nombre: "vibracion", otra: "peso", apartado: "salir", entero: true }),
  caso("Sin mirar mayúsculas, tildes ni signos, en lo escrito y en lo guardado", () => ({
    sinTilde: busca("VIBRACION"), conTilde: busca("vibración"), sesion: busca("cerrar sesion"), bascula: busca("bascula"), signos: busca("¿esfuerzo (rir)?"),
  }), { sinTilde: "vibracion", conTilde: "vibracion", sesion: "salir", bascula: "pesaje", signos: "esfuerzo" }),
  caso("Con varias palabras tienen que estar todas, en cualquier orden y aunque una esté en el nombre y otra no", () => ({
    las2: busca("kilos peso"), delReves: busca("peso kilos"), faltaUna: busca("peso desconectar"), conApartado: busca("fitdraft kilos"),
  }), { las2: "peso", delReves: "peso", faltaUna: "", conApartado: "peso" }),
  // «peso» está en tres: el pesaje va antes en Ajustes, pero el que se llama así es el otro.
  caso("Primero los que empiezan por lo escrito, y los demás en el orden de Ajustes", () => ({
    peso: busca("peso"), aMedias: busca("p"), avisos: busca("aviso"), notificaciones: busca("notificaciones"),
  }), { peso: "peso pesaje", aMedias: "peso pesaje descongelar", avisos: "descongelar pesaje", notificaciones: "pesaje descongelar" }),
  caso("Mientras se escribe: vale un trozo de una palabra", () => ({ principio: busca("vib"), dentro: busca("congelar"), dos: busca("ce se") }),
    { principio: "vibracion", dentro: "descongelar", dos: "salir" }),
  caso("Sin nada escrito, con espacios o solo con signos, ninguno; y con algo que no está, tampoco", () => ({
    nada: cuantos(""), espacios: cuantos("   "), signos: cuantos("?!"), noEsta: cuantos("cafetera"),
  }), { nada: 0, espacios: 0, signos: 0, noEsta: 0 }),
];

// ---------- El índice y los apartados ----------
const TODO = { avisosSinLlegar: true, periodo: true };
const CON_AVISOS = { sexo: "mujer", idioma: "es", notificacionesPush: true, avisoDescongelar: true };
// Lo que necesitan los apartados, con todo lo que pueden enseñar: el permiso del período dado y un aparato al que no le llegan los avisos.
const contexto = (idioma, periodoActivo, perfil = { ...CON_AVISOS, idioma }) => ({
  idioma, params: null, entrar: () => {}, empezar: () => {}, irAOrdenar: () => {}, apariencia: APARIENCIA, premium: { sabido: true, active: false },
  data: { perfil, pesoTracking: null },
  perfil: { savePerfil: () => {}, repetirCuestionarioCatalogo: () => {} },
  entreno: { ajustes: { ...AJUSTES_POR_DEFECTO }, catalogo: null, lista: [], cola: [], cambiarAjustes: () => {} },
  cuerpo: { periodo: { doc: null, permiso: { activo: periodoActivo, version: "1", firma: "f1" }, copiaSinSubir: false, completarRetirada: async () => {} } },
});

// Las filas con ajuste de cada apartado, pintadas: `{ clave, apartado, texto }`, con el texto de la fila, el de su grupo y el título de la pantalla.
async function filasPintadas(Pantalla, idioma, { permiso, periodo, perfil }) {
  const antes = { estado: window.estadoAvisosEsteAparato, firma: window.leerFirmaPeriodo };
  window.estadoAvisosEsteAparato = () => permiso;
  window.leerFirmaPeriodo = async () => null;
  try {
    const filas = [];
    for (const apartado of new Set(Object.values(AJUSTES).map((a) => a.en))) {
      await pintar(React.createElement(Pantalla, { destino: apartado, ctx: contexto(idioma, periodo, perfil) }), (_, caja) => {
        for (const fila of caja.querySelectorAll("[data-ajuste]")) {
          const grupo = fila.closest("section").querySelector("h2");
          filas.push({ clave: fila.dataset.ajuste, apartado, texto: [fila.textContent, grupo && grupo.textContent, t(idioma, tituloDe(apartado))].join(" | ") });
        }
      });
    }
    return filas;
  } finally {
    window.estadoAvisosEsteAparato = antes.estado;
    window.leerFirmaPeriodo = antes.firma;
  }
}
const enOrden = (claves) => [...claves].sort().join(" ");
const primero = (idioma, texto) => (buscarPorPalabras(texto, indiceEn(idioma, {}))[0] || { clave: "nada" }).clave;

const casosDelIndice = ({ Pantalla }) => [
  caso("Cada ajuste del índice sale en su apartado, y cada fila con ajuste está en el índice, una vez", async () => {
    const filas = await filasPintadas(Pantalla, "es", { permiso: "sin-pedir", periodo: true });
    return enOrden(filas.map((f) => `${f.apartado}:${f.clave}`)) === enOrden(Object.entries(AJUSTES).map(([clave, { en }]) => `${en}:${clave}`)) || enOrden(filas.map((f) => f.clave));
  }, true),
  caso("Lo que solo sale a veces, el índice lo ofrece solo entonces", async () => {
    const claves = async (cuando) => enOrden((await filasPintadas(Pantalla, "es", cuando)).map((f) => f.clave));
    const enIndice = (hay) => enOrden(indiceEn("es", hay).map((a) => a.clave));
    return {
      todo: (await claves({ permiso: "sin-pedir", periodo: true })) === enIndice(TODO), bloqueado: (await claves({ permiso: "bloqueado", periodo: false })) === enIndice({ avisosSinLlegar: true }),
      nada: (await claves({ permiso: "concedido", periodo: false })) === enIndice({}),
      sinPerfil: (await claves({ permiso: "sin-pedir", periodo: false, perfil: null })) === enIndice({}), deMas: indiceEn("es", TODO).length - indiceEn("es", {}).length,
    };
  }, { todo: true, bloqueado: true, nada: true, sinPerfil: true, deMas: 2 }),
  ...["es", "en", "ca", "gl", "eu"].map((idioma) => caso(`En la pantalla se llama igual que en el buscador, con el permiso por pedir y bloqueado (${idioma})`, async () => {
    const etiquetas = Object.fromEntries(indiceEn(idioma, TODO).map((a) => [a.clave, a.etiqueta]));
    const filas = [...await filasPintadas(Pantalla, idioma, { permiso: "sin-pedir", periodo: true }), ...await filasPintadas(Pantalla, idioma, { permiso: "bloqueado", periodo: true })];
    return filas.filter((f) => !f.texto.includes(etiquetas[f.clave])).map((f) => f.clave).join(" ");
  }, "")),
  // Lo que escribiría cada persona en su idioma: kilos, libras, salir y borrar.
  caso("Con otras palabras también se encuentra, en los cinco idiomas", () => Object.fromEntries(Object.entries({
    es: ["kilos", "libras", "salir", "borrar"], en: ["kilos", "pounds", "log out", "delete"], ca: ["quilos", "lliures", "sortir", "esborrar"],
    gl: ["quilos", "libras", "saír", "borrar"], eu: ["kiloak", "librak", "irten", "ezabatu"],
  }).map(([idioma, palabras]) => [idioma, palabras.map((p) => primero(idioma, p)).join(" ")])),
  Object.fromEntries(["es", "en", "ca", "gl", "eu"].map((idioma) => [idioma, "peso peso cerrar-sesion eliminar-cuenta"]))),
  // El fondo, como se diga: por su nombre, «papel tapiz» y el color; y lo de deshacer los cambios.
  caso("El fondo del inicio y volver a como estaba se encuentran, en los cinco idiomas", () => Object.fromEntries(Object.entries({
    es: ["fondo", "papel tapiz", "dibujitos", "restablecer"], en: ["background", "wallpaper", "drawings", "reset"], ca: ["fons de pantalla", "color", "dibuixets", "restablir"],
    gl: ["fondo", "papel tapiz", "debuxiños", "restablecer"], eu: ["atzeko planoa", "horma papera", "marrazkitxoak", "berrezarri"],
  }).map(([idioma, palabras]) => [idioma, palabras.map((p) => primero(idioma, p)).join(" ")])),
  Object.fromEntries(["es", "en", "ca", "gl", "eu"].map((idioma) => [idioma, "fondo fondo dibujos volver-al-principio"]))),
  // Se cambiaba aquí hasta esta versión de la app. «Muñeco» encuentra también el del paseo por el gimnasio, que va detrás.
  caso("El avatar se encuentra también desde aquí, aunque no sea un ajuste, en los cinco idiomas", () => Object.fromEntries(Object.entries({
    es: ["avatar", "muñeco", "pelo"], en: ["avatar", "character", "hair"], ca: ["avatar", "ninot", "cabell"], gl: ["avatar", "boneco", "pelo"], eu: ["avatarra", "panpina", "ilea"],
  }).map(([idioma, palabras]) => [idioma, palabras.map((palabra) => {
    const { clave, destino, etiqueta, apartado } = buscarPorPalabras(palabra, loQueSeBusca(idioma, TODO))[0];
    return [clave, destino, etiqueta, apartado].join(" | ");
  }).filter((sale, i, todas) => todas.indexOf(sale) === i).join(" / ")])), {
    es: "avatar | avatar | Tu avatar | Tu perfil", en: "avatar | avatar | Your avatar | Your profile", ca: "avatar | avatar | El teu avatar | El teu perfil",
    gl: "avatar | avatar | O teu avatar | O teu perfil", eu: "avatar | avatar | Zure avatarra | Zure profila",
  }),
  caso("Y no les quita el sitio a los ajustes: lo demás se encuentra igual", () => ["peso", "dibujitos", "pe", "paseo", "fondo", "color"].map((p) => buscarPorPalabras(p, loQueSeBusca("es", TODO))[0].clave).join(" "),
    "peso dibujos peso paseo fondo fondo"),
  // El texto exacto de cada fila, sin contar su valor («Español»): encuentra todo lo de su apartado, también lo que está una pantalla más adentro.
  caso("Cada apartado se encuentra por lo que dice su fila, en los cinco idiomas", () => ["es", "en", "ca", "gl", "eu"].flatMap((idioma) =>
    [...new Set(Object.values(AJUSTES).map((a) => a.en))].filter((destino) => {
      const suyos = Object.entries(AJUSTES).filter(([, a]) => a.en === destino || antepasadosDe(a.en).includes(destino)).map(([clave]) => clave);
      const encontrados = buscarPorPalabras(filaDe(idioma, destino), indiceEn(idioma, TODO)).map((a) => a.clave);
      return !suyos.every((clave) => encontrados.includes(clave));
    }).map((destino) => `${idioma}:${destino}`)).join(" "), ""),
  // El camino que se enseña es el que hay que seguir. «Ajustes» lo pone la portada, y no cuenta para buscar: está en todos.
  caso("Dónde está cada uno: el camino entero desde la portada, y «Ajustes» no los encuentra todos", () => {
    const donde = (idioma) => Object.fromEntries(indiceEn(idioma, TODO).map((a) => [a.clave, a.apartado]));
    const { fondo, dibujos, "volver-al-principio": volver, peso } = donde("es");
    return { fondo, dibujos, volver, peso, enEuskera: donde("eu").fondo, ajustes: buscarPorPalabras("ajustes", indiceEn("es", TODO)).length };
  }, {
    fondo: "Pantalla de inicio › Fondo", dibujos: "Pantalla de inicio › Fondo", volver: "Pantalla de inicio", peso: "FitDraft", enEuskera: "Hasierako pantaila › Atzeko planoa", ajustes: 0,
  }),
  // Quien tiene la app en un idioma que no entiende escribe el nombre del suyo. En los cinco, los cinco.
  caso("El idioma se encuentra por el nombre de cada uno en su lengua, esté la app en el que esté", () => ["es", "en", "ca", "gl", "eu"].flatMap((idioma) =>
    ["Español", "English", "Català", "Galego", "Euskara", "language"].filter((nombre) => primero(idioma, nombre) !== "idioma").map((nombre) => `${idioma}:${nombre}`)).join(" "), ""),
  // Las que no daban nada en la revisión de la parte 2a, y las parecidas de los otros idiomas.
  caso("Palabras muy normales: el plural, el verbo, la otra ortografía", () => ({
    es: ["idiomas", "lenguaje", "cambiar idioma", "descansos", "descansar", "gym", "cerrar cuenta"].map((p) => primero("es", p)).join(" "),
    en: ["license", "licenses", "signout", "change language", "resting"].map((p) => primero("en", p)).join(" "),
    ca: ["tancar", "descarregar", "cancellar", "eliminar", "descansos"].map((p) => primero("ca", p)).join(" "),
    gl: ["linguas", "descansar", "pechar conta"].map((p) => primero("gl", p)).join(" "),
    eu: ["desizoztu", "osasuna", "atsedenak", "itxi kontua"].map((p) => primero("eu", p)).join(" "),
  }), {
    es: "idioma idioma idioma entre-series entre-series gimnasio cerrar-sesion", en: "librerias librerias cerrar-sesion idioma entre-series",
    ca: "cerrar-sesion descargar eliminar-cuenta eliminar-cuenta entre-series", gl: "idioma entre-series cerrar-sesion", eu: "descongelar salud entre-series cerrar-sesion",
  }),
  // «fr»: elegido en otro aparato con una app más nueva. Los textos salen en español, y es lo que dice la fila.
  caso("Con un idioma que esta copia de la app no conoce, Ajustes abre, y en Idioma sale marcado el español", async () => {
    const visto = {};
    await pintar(React.createElement(Pantalla, { destino: "ajustes", ctx: contexto("fr", false) }), (_, caja) => { visto.portada = /IdiomaEspañol/.test(caja.textContent); });
    await pintar(React.createElement(Pantalla, { destino: "ajustes-idioma", ctx: contexto("fr", false) }), (_, caja) => {
      visto.marcado = [...caja.querySelectorAll('[aria-pressed="true"]')].map((b) => b.textContent).join();
    });
    return visto;
  }, { portada: true, marcado: "Español" }),
  caso("Todos los ajustes tienen sus otras palabras, y no sobra ninguna", () =>
    enOrden(clavesDeIdioma("es").filter((k) => k.startsWith("ajustes.buscar.")).map((k) => k.slice("ajustes.buscar.".length))) === enOrden(Object.keys(AJUSTES)), true),
];

// ---------- Ayuda y Notificaciones ----------
const veces = (texto, trozo) => texto.split(trozo).length - 1;

const casosDeAyudaYNotificaciones = ({ Pantalla }) => [
  caso("Ayuda: el buscador primero, los siete temas de correo y Compartir, y la dirección a la vista", async () => {
    const ctx = { ...contexto("es", false), entreno: { ejercicioDe: () => null }, abrirBuscador: () => {} };
    return pintar(React.createElement(Pantalla, { destino: "feedback", ctx }), (_, caja) => ({
      filas: [...caja.querySelectorAll("button")].map((b) => b.textContent).join(" | "), direccion: veces(caja.textContent, "draftedfood@gmail.com"),
    }));
  }, {
    filas: "¿Dónde está...?Busca cualquier cosa de la app | Algo no funciona bien | Tengo una idea | Algo está mal traducido | Un ejercicio tiene un dato mal | Premium o el cobro | "
      + "Mis datos y mi privacidad | Otra cosa | Compartir la appEl enlace, para quien quiera probarla",
    direccion: 1,
  }),
  caso("Ayuda desde la ficha de un ejercicio: escribir sobre ese, arriba del todo, y lo demás igual", async () => {
    const ctx = { ...contexto("es", false), params: { categoria: "ejercicio", ejercicioId: "x1" }, entreno: { ejercicioDe: () => ({ id: "x1", nombre: "Remo raro" }) }, abrirBuscador: () => {} };
    return pintar(React.createElement(Pantalla, { destino: "feedback", ctx }), (_, caja) => {
      const filas = [...caja.querySelectorAll("button")];
      return { cuantas: filas.length, primera: filas[0].textContent.startsWith("Escribir sobre «Remo raro»") };
    });
  }, { cuantas: 10, primera: true }),
  // «llegan» solo si se quiere algún aviso y el permiso está dado: sin avisos o en un navegador que no los admite, decirlo sería mentira.
  caso("Notificaciones: qué dice de este dispositivo con cada permiso, y lo del iPhone siempre una vez", async () => {
    const antes = window.estadoAvisosEsteAparato;
    const dice = async (permiso, perfil) => {
      window.estadoAvisosEsteAparato = () => permiso;
      return pintar(React.createElement(Pantalla, { destino: "ajustes-notificaciones", ctx: contexto("es", false, { idioma: "es", ...perfil }) }), (_, caja) => [
        /Los avisos llegan aquí/.test(caja.textContent) && "llegan", /cada dispositivo necesita/.test(caja.textContent) && "recibir", /tiene bloqueadas/.test(caja.textContent) && "bloqueado",
        `iPhone ${veces(caja.textContent, "iPhone")}`,
      ].filter(Boolean).join(", "));
    };
    const conUno = { avisoDescongelar: true };
    try {
      return {
        concedido: await dice("concedido", conUno), sinPedir: await dice("sin-pedir", conUno), bloqueado: await dice("bloqueado", conUno), sinSoporte: await dice("sin-soporte", conUno),
        sinAvisos: await dice("concedido", {}),
      };
    } finally {
      window.estadoAvisosEsteAparato = antes;
    }
  }, { concedido: "llegan, iPhone 1", sinPedir: "recibir, iPhone 1", bloqueado: "bloqueado, iPhone 1", sinSoporte: "iPhone 1", sinAvisos: "iPhone 1" }),
  // El navegador da el permiso y luego no consigue el identificador (`token-failed`): el aparato no se ha apuntado. A la segunda va bien.
  caso("Notificaciones: si la activación falla con el permiso ya dado, no dice que lleguen, y se puede reintentar", async () => {
    const DEL_NAVEGADOR = ["estadoAvisosEsteAparato", "requestPushPermission", "sincronizarBuzonAvisos"];
    const antes = DEL_NAVEGADOR.map((n) => window[n]);
    let permiso = "sin-pedir", falla = true, apuntados = 0;
    window.estadoAvisosEsteAparato = () => permiso;
    window.requestPushPermission = async () => {
      permiso = "concedido";
      if (falla) throw Object.assign(new Error("sin identificador"), { code: "token-failed" });
    };
    window.sincronizarBuzonAvisos = () => { apuntados += 1; };
    const tocar = async (caja, cual) => {
      caja.querySelector(`[data-ajuste="${cual}"] button`).click();
      await new Promise((listo) => { setTimeout(listo, 50); });
      return [
        caja.querySelector('[data-ajuste="recibir-aqui"]') && "recibir", /No se han podido activar/.test(caja.textContent) && "fallo", /Los avisos llegan aquí/.test(caja.textContent) && "llegan",
        `apuntados ${apuntados}`,
      ].filter(Boolean).join(", ");
    };
    const pantalla = () => React.createElement(Pantalla, { destino: "ajustes-notificaciones", ctx: contexto("es", false, { idioma: "es", avisoDescongelar: true }) });
    try {
      const visto = await pintar(pantalla(), async (_, caja) => {
        const recibir = await tocar(caja, "recibir-aqui");
        falla = false;
        return { recibir, otraVez: await tocar(caja, "recibir-aqui") };
      });
      falla = true;
      apuntados = 0;
      return { ...visto, conElOtroPuesto: await pintar(pantalla(), (_, caja) => tocar(caja, "pesaje")) };
    } finally {
      DEL_NAVEGADOR.forEach((n, i) => { window[n] = antes[i]; });
    }
  }, { recibir: "recibir, fallo, apuntados 0", otraVez: "llegan, apuntados 1", conElOtroPuesto: "fallo, apuntados 0" }),
  caso("Los dos avisos se encuentran también por su nombre de antes, en los cinco idiomas", () => Object.fromEntries(Object.entries({
    es: ["recordatorio de pesaje", "aviso para descongelar"], en: ["weigh-in reminder", "defrost reminder"], ca: ["recordatori de pesada", "avís per descongelar"],
    gl: ["recordatorio de pesaxe", "aviso para desconxelar"], eu: ["pisatzeko oroigarria", "desizozteko abisua"],
  }).map(([idioma, palabras]) => [idioma, palabras.map((p) => primero(idioma, p)).join(" ")])),
  Object.fromEntries(["es", "en", "ca", "gl", "eu"].map((idioma) => [idioma, "pesaje descongelar"]))),
];

export const gruposAjustes = (mod) => [
  { grupo: "Ajustes: el buscador", casos: casosDelBuscador },
  { grupo: "Ajustes: el índice y los apartados", casos: casosDelIndice(mod) },
  { grupo: "Ayuda y Notificaciones", casos: casosDeAyudaYNotificaciones(mod) },
];
