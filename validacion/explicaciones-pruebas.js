// Casos de las explicaciones y de los avisos que no se pueden quitar: qué pantallas tienen una (ui/marco/navegacion.js) y qué pasa al quitarla y al traerla (ui/comun/explicaciones-vistas.js).
// Los importa validacion/tests.js. No forma parte de la app. Los valores esperados, a mano. A dónde va el foco, que quitada no vuelva al recargar y
// que el título y el «?» quepan, con el navegador, en ci/pruebas-app/explicaciones.spec.mjs.
import React from "react";
import { clavesDeIdioma, tieneTraduccion, IDIOMAS_DISPONIBLES } from "i18n";
import { DESTINOS_NAV, explicacionDe } from "../ui/marco/navegacion.js";
import { useExplicacion } from "../ui/comun/explicaciones-vistas.js";
import { caso, pintar } from "./navegacion-pruebas.js";

const lista = (claves) => claves.join(", ");
const CON_PREMIUM = { active: true, sabido: true };
const SIN_PREMIUM = { active: false, sabido: true };
const SIN_SABERSE = { active: false, sabido: false };
const conNota = (premium) => Object.keys(DESTINOS_NAV).filter((d) => explicacionDe(d, premium));

const casosDeLasPantallas = [
  // Escrita a mano: una pantalla que pierda la suya, o que la gane sin querer, sale aquí.
  caso("Las pantallas que tienen una, y la de cada una", () => lista(conNota(CON_PREMIUM).map((d) => `${d} ${explicacionDe(d, CON_PREMIUM).replace("explicacion.", "")}`)),
    "menu menuCompleto, menu-simple menuSimple, compra-limpieza limpieza, despensa queTengo, proteina proteinas, carbo porcentajes, verdura porcentajes, grasa grasas, "
    + "desayuno porcentajes, media_manana porcentajes, merienda porcentajes, cerrado cerrados, especial especiales, combos combinaciones, cocinar queCocino, "
    + "alimentos catalogo, entreno-ejercicios ejercicios, perfil-peso peso, informes-nutricion informeNutricion, cuerpo-informes cruzados, "
    + "cuerpo-constructor constructor, perfil-datos tusObjetivos, actividad-diaria tusObjetivos, reparto-comidas reparto, perfil-etapas etapas, "
    + "feedback ayuda, compartir compartir"),
  caso("En las que son premium, solo para quien lo tiene: ni sin él ni mientras no se sabe", () => {
    const faltan = (premium) => lista(conNota(CON_PREMIUM).filter((d) => !conNota(premium).includes(d)));
    return { sin: faltan(SIN_PREMIUM), sinSaberse: faltan(SIN_SABERSE) };
  }, { sin: "cocinar, perfil-peso, cuerpo-informes, cuerpo-constructor", sinSaberse: "cocinar, perfil-peso, cuerpo-informes, cuerpo-constructor" }),
  // Un texto que ya estuviera fijo en una pantalla (un aviso de salud, por ejemplo) no puede servir de explicación: se podría quitar.
  caso("Cada una tiene su propio texto, en los cinco idiomas, y no sobra ninguno", () => {
    const enUso = [...new Set(Object.values(DESTINOS_NAV).map((d) => d.explicacion).filter(Boolean))];
    const textos = clavesDeIdioma("es").filter((k) => k.startsWith("explicacion."));
    return {
      deOtroSitio: lista(enUso.filter((k) => !k.startsWith("explicacion."))),
      sinTraducir: lista(IDIOMAS_DISPONIBLES.flatMap(({ key }) => [...enUso, ...textos].filter((k) => !tieneTraduccion(key, k)).map((k) => `${key}:${k}`))),
      sinUsar: lista(textos.filter((k) => !enUso.includes(k))),
    };
  }, { deOtroSitio: "", sinTraducir: "", sinUsar: "explicacion.quitar, explicacion.ver" }),
];

// ---------- Los avisos fijos ----------
// Los avisos de salud y de privacidad, y la pantalla que los enseña. A mano: si uno se quita de su pantalla, o se queda traducido sin que ninguna lo
// enseñe (le pasó a `cuerpo.informes.aviso`), sale aquí. Uno que se quite a propósito se quita también de esta lista, y es una decisión de Pablo. La
// clave acabada en punto es de las que se completan al pintarlas; que salgan todas las del permiso del período lo mira ci/pruebas-app/periodo.spec.mjs.
const AVISOS_FIJOS = {
  "ui/onboarding/antes-de-empezar.jsx": [
    "antesDeEmpezar.menor.texto", "antesDeEmpezar.salud.que", "antesDeEmpezar.salud.uso", "antesDeEmpezar.salud.casilla", "antesDeEmpezar.terminos.casilla",
  ],
  "ui/ajustes/privacidad.jsx": ["ajustes.privacidad.intro", "ajustes.privacidad.retirarTexto", "ajustes.privacidad.descargarAyuda"],
  "ui/ajustes/periodo.jsx": ["ajustes.privacidad.periodoTexto", "ajustes.privacidad.periodoCopia", "ajustes.privacidad.periodoCopiaTexto"],
  "ui/peso/seguimiento.jsx": ["pesoView.hastaElCierre", "anomaliaPeso.texto", "pesoView.sinPesadasSuficientes", "pesoView.noCambiaEtapa", "pesoView.valoracionOrientativa"],
  // Las dos valoraciones de Peso que hablan de un riesgo: el texto lo elige el cálculo, y la pantalla de arriba lo pinta.
  "logica/peso.js": ["evaluacion.definicion.accion", "evaluacion.volumen.accion"],
  "ui/menu/estadisticas.jsx": [
    "saludPublica.titulo", "saludPublica.sobreDias", "saludPublica.azucarAjustado", "saludPublica.calculoIncompleto",
    "saludPublica.detalleSal", "saludPublica.detalleAzucares", "saludPublica.detalleFibra",
  ],
  "ui/cuerpo/periodo.jsx": [
    "periodo.aviso", "periodo.privacidad", "periodo.permiso.entrada", "periodo.permiso.", "periodo.permiso.politica", "periodo.permiso.casilla", "periodo.permiso.noHaceFalta",
  ],
  "ui/cuerpo/sueno.jsx": ["cuerpo.sueno.recomendado"],
  "ui/cuerpo/pie-informes.jsx": ["cuerpo.inf.honestidad", "cuerpo.informes.aviso"],
  "ui/premium/que-cocino.jsx": ["queCocino.cuotaYPrivacidad"],
  "ui/catalogo/alimentos.jsx": ["foodsView.fotoAGoogle"],
  "ui/perfil/reparto-comidas.jsx": ["avisoCena"],
  "ui/perfil/campos.jsx": ["profileFields.formula"],
  "ui/perfil/objetivos.jsx": ["objetivosModal.formula"],
  "ui/perfil/preentreno.jsx": ["preentreno.recomendacion."],
};
const codigoDe = async (archivo) => {
  const res = await fetch("../" + archivo, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${archivo}: ${res.status}`);
  return res.text();
};

const casosDeLosAvisos = [
  caso("Cada aviso de salud y de privacidad sigue escrito en su pantalla, y en los cinco idiomas", async () => {
    const sinPantalla = [];
    for (const [archivo, claves] of Object.entries(AVISOS_FIJOS)) {
      const codigo = await codigoDe(archivo);
      sinPantalla.push(...claves.filter((k) => !codigo.includes(`t(idioma, "${k}"`)));
    }
    const claves = Object.values(AVISOS_FIJOS).flat().filter((k) => !k.endsWith("."));
    return { sinPantalla: lista(sinPantalla), sinTraducir: lista(IDIOMAS_DISPONIBLES.flatMap(({ key }) => claves.filter((k) => !tieneTraduccion(key, k)).map((k) => `${key}:${k}`))) };
  }, { sinPantalla: "", sinTraducir: "" }),
  caso("El pie de los informes está en las dos pantallas que interpretan datos del cuerpo", async () => {
    const lleva = async (archivo) => (await codigoDe(archivo)).split("<PieInformes ").length - 1;
    return { enCruzados: await lleva("ui/cuerpo/informes.jsx"), enConstructor: await lleva("ui/cuerpo/constructor.jsx") };
  }, { enCruzados: 1, enConstructor: 1 }),
  // El alta no tiene cabecera ni «?»: allí la explicación del reparto va escrita, sin ×.
  caso("Al darse de alta, el paso del reparto de comidas sigue explicado", async () =>
    (await codigoDe("ui/onboarding/asistente-perfil.jsx")).includes('t(idioma, "explicacion.reparto")'), true),
];

// ---------- Quitarla y traerla ----------
const CLAVE = "fooddraft:explicaciones-vistas";

// Con eso guardado en el aparato, una pantalla que tiene una explicación. `probar(ir, guardado)`: `ir(clave, visita)` va a una pantalla y devuelve la
// explicación tal como queda; `guardado()`, lo que hay en el aparato. Al acabar se deja lo que hubiera: esta página comparte lo guardado con la app.
async function conGuardado(valor, probar) {
  const antes = localStorage.getItem(CLAVE);
  const poner = (texto) => (texto === null ? localStorage.removeItem(CLAVE) : localStorage.setItem(CLAVE, texto));
  let ultima;
  function DeLaPantalla({ clave, visita }) {
    const explicacion = useExplicacion(clave, visita);
    React.useEffect(() => { ultima = explicacion; });
    return explicacion && React.createElement("button", { ref: explicacion.boton });
  }
  poner(valor);
  try {
    const pantalla = (clave, visita) => React.createElement(DeLaPantalla, { clave, visita });
    return await pintar(pantalla("a", 1), (repintar) => probar(async (clave = "a", visita = 1) => {
      await repintar(pantalla(clave, visita));
      return ultima;
    }, () => localStorage.getItem(CLAVE)));
  } finally {
    poner(antes);
  }
}
const estado = (e) => (e ? `${e.abierta ? "abierta" : "quitada"} ${e.traidas}` : "no hay");

const casosDeQuitarYTraer = [
  caso("Sale hasta que se quita; quitada, no vuelve, y las demás siguen", () => conGuardado(null, async (ir, guardado) => {
    const alLlegar = estado(await ir());
    const sinTocar = guardado();
    (await ir()).quitar();
    return { alLlegar, sinTocar, quitada: estado(await ir()), guardado: guardado(), alVolver: estado(await ir("a", 3)), otra: estado(await ir("b", 4)), sinNota: estado(await ir(null, 5)) };
  }), { alLlegar: "abierta 0", sinTocar: null, quitada: "quitada 0", guardado: '["a"]', alVolver: "quitada 0", otra: "abierta 0", sinNota: "no hay" }),
  caso("El «?» la trae solo para esa visita, y no deshace el haberla quitado", () => conGuardado('["a"]', async (ir, guardado) => {
    const alLlegar = estado(await ir());
    (await ir()).ver();
    const traida = estado(await ir());
    (await ir()).ver();
    return { alLlegar, traida, otraVez: estado(await ir()), guardado: guardado(), alVolver: estado(await ir("a", 2)), deNuevoAhi: (await ir("a", 2)).traidas };
  }), { alLlegar: "quitada 0", traida: "abierta 1", otraVez: "abierta 2", guardado: '["a"]', alVolver: "quitada 0", deNuevoAhi: 0 }),
  caso("Traída y quitada otra vez, se va, y no se apunta dos veces", () => conGuardado('["a"]', async (ir, guardado) => {
    (await ir()).ver();
    (await ir()).quitar();
    return { queda: estado(await ir()), guardado: guardado() };
  }), { queda: "quitada 0", guardado: '["a"]' }),
  caso("Lo quitado mientras tanto en otra pestaña no se pierde", () => conGuardado(null, async (ir, guardado) => {
    await ir();
    localStorage.setItem(CLAVE, '["b"]');
    (await ir()).quitar();
    return { guardado: guardado(), otra: estado(await ir("b", 2)) };
  }), { guardado: '["b","a"]', otra: "quitada 0" }),
  caso("Tampoco si se quitó sin que esta se volviera a pintar", () => conGuardado(null, async (ir, guardado) => {
    const antes = await ir();
    localStorage.setItem(CLAVE, '["b"]');
    antes.quitar();
    return guardado();
  }), '["b","a"]'),
  caso("Quitada en un sitio que la comparte, al llegar al otro ya no está", () => conGuardado(null, async (ir) => {
    await ir("b", 1);
    localStorage.setItem(CLAVE, '["a"]'); // la quita la otra copia, la de bajo el fregadero
    return estado(await ir("a", 2));
  }), "quitada 0"),
  caso("Con algo guardado que no se entiende, salen todas, y al quitar una se arregla", async () => {
    const con = (valor) => conGuardado(valor, async (ir, guardado) => {
      const alLlegar = estado(await ir());
      (await ir()).quitar();
      return `${alLlegar}, ${estado(await ir())}, ${guardado()}`;
    });
    return { roto: await con("["), objeto: await con('{"a":true}'), nulo: await con("null") };
  }, { roto: 'abierta 0, quitada 0, ["a"]', objeto: 'abierta 0, quitada 0, ["a"]', nulo: 'abierta 0, quitada 0, ["a"]' }),
  caso("Sin poder guardar en el aparato, quitar una vale hasta que se cierre la app, y quitar otra no la devuelve", () => conGuardado(null, async (ir) => {
    const { getItem, setItem } = Storage.prototype;
    const falla = (deVerdad) => function (clave, ...resto) {
      if (clave === CLAVE) throw new Error("sin permiso");
      return deVerdad.call(this, clave, ...resto);
    };
    Storage.prototype.getItem = falla(getItem);
    Storage.prototype.setItem = falla(setItem);
    try {
      (await ir()).quitar();
      (await ir("b", 2)).quitar();
      return { a: estado(await ir("a", 3)), b: estado(await ir("b", 4)), c: estado(await ir("c", 5)) };
    } finally {
      Object.assign(Storage.prototype, { getItem, setItem });
    }
  }), { a: "quitada 0", b: "quitada 0", c: "abierta 0" }),
];

export const gruposExplicaciones = () => [
  { grupo: "Explicaciones: las pantallas que tienen una", casos: casosDeLasPantallas },
  { grupo: "Explicaciones: los avisos que no se pueden quitar", casos: casosDeLosAvisos },
  { grupo: "Explicaciones: quitarla y traerla", casos: casosDeQuitarYTraer },
];
