// Casos del aviso de actividad de FitDraft con la pantalla «Entrenar» de verdad (ui/pantallas/entreno.jsx), el hook del entreno
// (ui/estado/entreno.js) y el motor con la nube falsa de validacion/sincro-pruebas.js. La regla (cuándo toca avisar) tiene sus casos en
// tests.js; aquí se prueba **con qué meses** se calcula: que un mes que falta nunca cuente como un mes sin entrenos («has anotado 0
// entrenos por semana», que era falso). Los importa validacion/tests.js. No forma parte de la app.
//
// Los valores esperados, a mano. Hoy es el miércoles 2 de diciembre de 2026: la semana empieza el lunes 30 de noviembre, así que el
// Dibujo escucha noviembre, y las tres semanas completas (9-15, 16-22 y 23-29) caen enteras en él. El perfil declara 4 por semana. Con 4
// anotadas en cada una no toca avisar; con 1 en cada una (menos de la mitad), sí, con media 1. El aviso pide además 4 registradas en total: la
// cuarta es de la semana anterior a esas tres.
import React from "react";
import { cargarApp } from "cargador-ui";
import { t } from "i18n";
import { registroDeLaApp } from "sincro-registro";
import { claveMes, migrarMes, migrarCatalogo, reconstruirIndice } from "entreno-almacen";
import { CLAVE_CATALOGO, CLAVE_INDICE, CLAVE_BORRADOR } from "entreno-operaciones";
import { ejercicioPorId } from "entreno-ejercicios";
import { DE_SERIE } from "avatar";
import { useEntreno } from "../ui/estado/entreno.js";
import { comparar, crearMundo, crearNube, crearAparato, abrir } from "./sincro-pruebas.js";
import { pintar } from "./navegacion-pruebas.js";

const h = React.createElement;
const NOV = "2026-11";
const DIC = "2026-12";
const HOY = new Date(2026, 11, 2, 12).getTime();
// La app, abierta desde diciembre, vuelve el martes 26 de enero: las tres semanas (4-10, 11-17 y 18-24) son de enero, que no se ha leído.
const EN_ENERO = new Date(2027, 0, 26, 12).getTime();
const PERFIL = { entrenamientos: [{ tipo: "pesas", horas: 1, frecuenciaSemanal: 4 }] };
const CLAVE_VISTA = "fooddraft:vista-gimnasio";

const sesion = (mes, dia) => ({
  id: `s_${mes}_${dia}`, nombre: "Torso", inicio: new Date(Number(mes.slice(0, 4)), Number(mes.slice(5)) - 1, dia, 12).toISOString(),
  ejercicios: [{ id: "e1", ejercicioId: "ex_press_banca_barra", series: [{ id: "a", tipo: "normal", kg: 50, reps: 8, hecha: true }] }],
});
const mesCon = (mes, dias) => ({ ...migrarMes(null, mes).valor, sesiones: dias.map((d) => sesion(mes, d)) });
const MUCHOS = [9, 10, 12, 14, 16, 17, 19, 21, 23, 24, 26, 28]; // 4, 4 y 4
const POCOS = [3, 12, 17, 24]; // 1, 1 y 1, y una de antes

// Lo que la app recuerda en el aparato (la vista, que la puerta del gimnasio ya se ha visto hoy...): el Dibujo lo escribe al abrirse.
const comodidades = () => Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith("fooddraft:")).map((k) => [k, localStorage.getItem(k)]));

// La pantalla de verdad, cargada una vez. Con ella, el hook es el mismo archivo que usa la app.
let pantallas = null;
const pantallaEntrenar = async () => {
  pantallas = pantallas || cargarApp({ base: "../", entrada: "ui/pantallas/entreno.jsx", cacheTransformado: false, soloEntrada: true });
  return (await pantallas).PANTALLAS_ENTRENO.entreno;
};

// Monta el hook (y, con `Pantalla`, la pantalla) con una cuenta que entrenó los `dias` de noviembre, y llama a `probar`. `avisos` junta
// todo texto del aviso que haya llegado a verse, aunque sea un momento. Lo que se toca del navegador se deja como estaba.
async function conEntreno({ dias = MUCHOS, vista = "dibujo", Pantalla = null }, probar) {
  const mundo = crearMundo();
  const nube = crearNube(mundo);
  const aparato = crearAparato(mundo, nube);
  const docs = [mesCon(NOV, dias), mesCon(DIC, [])];
  docs.forEach((d) => nube.escribirACiegas(claveMes(d.mes), JSON.stringify(d)));
  nube.escribirACiegas(CLAVE_CATALOGO, JSON.stringify(migrarCatalogo(null).valor));
  nube.escribirACiegas(CLAVE_INDICE, JSON.stringify(reconstruirIndice(docs, (id) => ejercicioPorId(null, id), 80)));

  const antes = { ahora: Date.now, motor: window.motor, local: comodidades() };
  const avisos = new Set();
  const m = { mundo, nube, aparato, avisos, entreno: null, caja: null };
  // Deja correr el motor (su reloj es el del mundo) y React, que va por su cuenta.
  m.pasa = async () => {
    for (let i = 0; i < 12; i++) {
      await mundo.avanzar(20);
      await new Promise((r) => { setTimeout(r, 0); });
    }
  };
  // Dentro de un `main`, como en la app: el Dibujo mide dónde empieza, y sin él no se pinta.
  function App() {
    const entreno = useEntreno(null, DE_SERIE);
    m.entreno = entreno;
    m.repintar = React.useReducer((n) => n + 1, 0)[1];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se carga una vez, como la app
    React.useEffect(() => { entreno.cargar(); }, []);
    return Pantalla && entreno.cargado ? h("main", null, h(Pantalla, { data: { perfil: PERFIL }, idioma: "es", entreno, entrar: () => {} })) : null;
  }
  const inicioDelAviso = t("es", "entreno.aviso.textoMenos", { n: "#", d: "#" }).split("#")[0];
  const mirar = () => m.caja.querySelectorAll("[role=status]").forEach((e) => {
    if (e.textContent.startsWith(inicioDelAviso)) avisos.add(e.textContent.slice(inicioDelAviso.length).split(" ")[0]);
  });
  try {
    Date.now = () => HOY;
    localStorage.setItem(CLAVE_VISTA, vista);
    window.motor = (await abrir(mundo, aparato, { registro: registroDeLaApp() }, [CLAVE_CATALOGO, CLAVE_INDICE, CLAVE_BORRADOR])).motor;
    return await pintar(null, async (pinta, caja) => {
      m.caja = caja;
      const vigia = new MutationObserver(mirar);
      vigia.observe(caja, { childList: true, subtree: true, characterData: true });
      try {
        await pinta(h(App));
        await m.pasa();
        return await probar(m);
      } finally {
        vigia.disconnect();
      }
    });
  } finally {
    Date.now = antes.ahora;
    window.motor = antes.motor;
    Object.keys(comodidades()).forEach((k) => localStorage.removeItem(k));
    Object.entries(antes.local).forEach(([k, v]) => localStorage.setItem(k, v));
  }
}
const pulsar = (m, v) => [...m.caja.querySelectorAll("button")].find((b) => b.textContent === t("es", "fitdraft.vista." + v)).click();
const vistos = (m) => [...m.avisos].join(" y ") || "ninguno";
const terminarEnNoviembre = () => window.motor.hacer("terminarSesion", {
  sesion: sesion(NOV, 29), mes: NOV, defs: { ex_press_banca_barra: { tipo: "peso_reps", pareja: false, unilateral: false } }, pesoCorporal: 80,
});
const enNoviembre = (m) => m.entreno.sesionesDeMes(NOV).length;

const caso = (nombre, ejecutar, esperado) => ({ nombre, ejecutar: async () => comparar(await ejecutar(), esperado) });

export function gruposAvisoActividadPantalla() {
  return [{
    grupo: "El aviso de actividad, en la pantalla (qué meses usa)",
    casos: [
      caso("Del Dibujo a la Lista, con la semana empezada el mes anterior: 4 por semana anotadas, ningún aviso", async () =>
        conEntreno({ Pantalla: await pantallaEntrenar() }, async (m) => {
          const enElDibujo = enNoviembre(m);
          pulsar(m, "lista");
          await m.pasa();
          return { enElDibujo, enLaLista: enNoviembre(m), avisos: vistos(m) };
        }), { enElDibujo: 12, enLaLista: 12, avisos: "ninguno" }),
      caso("Lo mismo con 1 por semana anotada: el aviso sale, y con la media de verdad", async () =>
        conEntreno({ dias: POCOS, Pantalla: await pantallaEntrenar() }, async (m) => {
          pulsar(m, "lista");
          await m.pasa();
          return { avisos: vistos(m) };
        }), { avisos: "1" }),
      caso("Abierta en la Lista: mientras noviembre no ha llegado, tampoco dice «0»", async () =>
        conEntreno({ vista: "lista", Pantalla: await pantallaEntrenar() }, async (m) => ({ enLaLista: enNoviembre(m), avisos: vistos(m) })),
        { enLaLista: 12, avisos: "ninguno" }),
      caso("Del Dibujo a la Lista sin conexión: noviembre no se puede leer, así que no se dice nada de él", async () =>
        conEntreno({ Pantalla: await pantallaEntrenar() }, async (m) => {
          m.aparato.desconectar();
          pulsar(m, "lista");
          await m.pasa();
          return { avisos: vistos(m) };
        }), { avisos: "ninguno" }),
      caso("Un mes leído mientras otra pantalla lo escucha no se pierde cuando ella lo suelta", () =>
        conEntreno({}, async (m) => {
          const uso = m.entreno.usarMes(NOV);
          await m.pasa();
          const leido = await m.entreno.leerMeses([NOV]);
          uso.soltar();
          await m.pasa();
          return { docs: leido.docs.length, faltan: leido.faltan, quedan: enNoviembre(m) };
        }), { docs: 1, faltan: 0, quedan: 12 }),
      caso("Tampoco si se suelta antes de que llegue su primera foto: se lee del servidor", () =>
        conEntreno({}, async (m) => {
          m.aparato.retenerFotos = true;
          const uso = m.entreno.usarMes(NOV);
          await new Promise((r) => { setTimeout(r, 0); });
          const lectura = m.entreno.leerMeses([NOV]);
          m.aparato.soltarFotos();
          uso.soltar();
          await m.pasa();
          const { docs, faltan } = await lectura;
          return { docs: docs.length, faltan, quedan: enNoviembre(m) };
        }), { docs: 1, faltan: 0, quedan: 12 }),
      caso("Con la Lista abierta, la app vuelve otro mes y sin conexión: tampoco dice «0»", async () =>
        conEntreno({ Pantalla: await pantallaEntrenar(), vista: "lista" }, async (m) => {
          const enDiciembre = vistos(m);
          m.aparato.desconectar();
          Date.now = () => EN_ENERO;
          document.dispatchEvent(new Event("visibilitychange"));
          m.repintar();
          await m.pasa();
          return { enDiciembre, enEnero: vistos(m) };
        }), { enDiciembre: "ninguno", enEnero: "ninguno" }),
      // Las 12 leídas y la pendiente. Mientras se escucha, noviembre es provisional: solo trae la que se acaba de terminar.
      caso("Un mes leído entero no lo sustituye lo provisional: se termina un entreno en él sin conexión, se suelta y sigue entero", () =>
        conEntreno({}, async (m) => {
          await Promise.all([m.entreno.leerMeses([NOV]), m.pasa()]);
          m.aparato.desconectar();
          await m.pasa();
          const uso = m.entreno.usarMes(NOV);
          await m.pasa();
          terminarEnNoviembre();
          await m.pasa();
          const escuchado = m.entreno.meses[NOV].sesiones.length;
          const [{ faltan }] = await Promise.all([m.entreno.leerMeses([NOV]), m.pasa()]);
          uso.soltar();
          await m.pasa();
          return { escuchado, faltan, quedan: enNoviembre(m) };
        }), { escuchado: 1, faltan: 1, quedan: 13 }),
      caso("Tampoco si se suelta justo al llegar su foto, antes de que React pinte lo que trae", () =>
        conEntreno({}, async (m) => {
          await Promise.all([m.entreno.leerMeses([NOV]), m.pasa()]);
          m.aparato.retenerFotos = true;
          const uso = m.entreno.usarMes(NOV);
          terminarEnNoviembre();
          await new Promise((r) => { setTimeout(r, 0); });
          const escuchado = m.entreno.meses[NOV].sesiones.length;
          const suelto = uso.cargado.then(() => uso.soltar());
          m.aparato.soltarFotos();
          await Promise.all([suelto, m.pasa()]);
          return { escuchado, quedan: enNoviembre(m) };
        }), { escuchado: 1, quedan: 13 }),
    ],
  }];
}
