// Casos del sueño de 0 a 24 h, de la versión 2 del diario del cuerpo y de los pasos de otros días (logica/cuerpo-diario.js; diseño de
// los cambios de forma, local/auditoria-2026-11/19-cambios-de-forma.md, §5): qué se guarda, quién lo lee y qué pasa con una copia
// de la app sin actualizar. Los importa validacion/tests.js. No forma parte de la app.
// Los valores esperados se han calculado a mano a partir de las reglas, antes de ejecutar los casos.
import { aplicarOperacion, crearRegistro } from "sincro-operaciones";
import { congelar, conSello } from "sincro-sellos";
import { registroDeLaApp } from "sincro-registro";
import { exigirVersionConocida, versionConocida } from "versiones";
import {
  CLAVE_DIARIO, OPERACIONES_CUERPO, migrarDiario, apuntarNoche, apuntarSueno, opNoche, puedeSerRecorte, altoDeBarra, ultimosDias, ultimoSueno, mediaSinHuecos,
} from "cuerpo-diario";
import { construirSerie } from "cuerpo-series";
import { construirExportacion, filasSuenoPasos, CABECERAS } from "exportacion";
import { comparar, T0, MIN, HORA, crearMundo, crearNube, crearAparato, abrir, estadosCola, escriturasDe, canon } from "./sincro-pruebas.js";

const K = CLAVE_DIARIO;
const REG = registroDeLaApp();
const F = "2026-12-24";
const AYER = "2026-12-23";
const SELLO = (f, dato, ms, id) => ({ [`dias.${f}.${dato}`]: [ms, id] });

export function gruposSuenoPasos() {
  return [grupoNoches(), grupoVersionDos(), grupoCopiaVieja(), grupoPasosOtrosDias()];
}

// Pasa operaciones, en orden, sobre un documento (null = no existe). Cada una: [nombre, args, ms desde T0, id].
function pasar(doc, ops) {
  let estados = { [K]: doc };
  const resultados = ops.map(([op, args, ms = 0, id = `o${ms}`]) => {
    const r = aplicarOperacion(REG, congelar({ id, op, args, creada: T0 + ms, claves: [K], estado: "pendiente" }), estados, T0);
    if (r.estados) estados = r.estados;
    return r.apartar || r.resultado;
  });
  return { doc: estados[K], resultados: resultados.join(",") };
}

function grupoNoches() {
  return {
    grupo: "Sueño de 0 a 24 h: lo que se apunta, lo que se guarda y lo que se lee",
    casos: [
      {
        // Al cuarto más cercano: 7,3 × 4 = 29,2 → 29 cuartos = 7,25; 13,9 × 4 = 55,6 → 56 = 14. Solo el 3 y el 11 llevan la marca;
        // 2,9 × 4 = 11,6 → 12 cuartos = 3 (con ella) y 10,8 × 4 = 43,2 → 43 = 10,75 (sin ella).
        nombre: "De la pantalla a lo guardado: 1, 2 y 13 h se guardan tal cual, y 3 y 11 dicen que no son un recorte",
        ejecutar: () => {
          const guardado = (horas) => {
            const op = opNoche(null, F, horas, 6);
            return JSON.stringify(pasar(null, [[op.op, op.args]]).doc.dias[F].sueno);
          };
          const con = (horas) => JSON.stringify({ horas, calidad: 6 });
          const marcada = (horas) => JSON.stringify({ horas, calidad: 6, sinRecorte: true });
          const pares = [[0, con(0)], [1, con(1)], [2, con(2)], [2.9, marcada(3)], [3, marcada(3)], [7.3, con(7.25)], [10.8, con(10.75)], [11, marcada(11)], [13, con(13)], [13.9, con(14)], [24, con(24)]];
          return comparar(Object.fromEntries(pares.map(([h]) => [`h${h}`, guardado(h)])), Object.fromEntries(pares.map(([h, g]) => [`h${h}`, g])));
        },
      },
      {
        // Unas horas imposibles no se llevan al borde: -1 no es una noche en blanco ni 25 un día entero. Ni operación ni noche.
        nombre: "Horas que no pueden ser de una noche: la pantalla no manda nada y la operación se aparta",
        ejecutar: () => {
          const malas = [-1, 24.25, "mucho", null, undefined, NaN, "  "]; // un texto en blanco no es un 0
          const r = pasar(null, malas.map((horas, i) => ["ponerNoche", { fecha: F, horas, calidad: 6 }, i]));
          return comparar(
            { ops: malas.map((h) => opNoche(null, F, h, 6)).filter(Boolean).length, resultados: r.resultados, doc: r.doc, fecha: pasar(null, ["ayer", `x${F}`, `${F}T08:00`].map((fecha, i) => ["ponerNoche", { fecha, horas: 7, calidad: 6 }, i])).resultados },
            { ops: 0, resultados: Array(7).fill("lanza").join(","), doc: null, fecha: "lanza,lanza,lanza" }
          );
        },
      },
      {
        // La misma noche no se vuelve a mandar. Un 3 de antes (sin marca) sí: al confirmarlo queda dicho que son 3 de verdad.
        nombre: "Volver a apuntar lo mismo no manda nada, salvo un 3 o un 11 de antes, que quedan confirmados",
        ejecutar: () => {
          const d = { version: 2, dias: { a: { sueno: { horas: 7, calidad: 6 } }, b: { sueno: { horas: 3, calidad: 6 } }, c: { sueno: { horas: 11, calidad: 6, sinRecorte: true } }, d: { sueno: { horas: 11, calidad: 6 } } } };
          const que = (f, h, c) => { const op = opNoche(d, f, h, c); return op ? `${op.op}:${op.args.horas}:${op.args.calidad}` : "nada"; };
          return comparar(
            { igual: que("a", 7, 6), otraCara: que("a", 7, 8), otrasHoras: que("a", 2, 6), tres: que("b", 3, 6), onceYa: que("c", 11, 6), once: que("d", 11, 6), nueva: que("e", 7, 6) },
            { igual: "nada", otraCara: "ponerNoche:7:8", otrasHoras: "ponerNoche:2:6", tres: "ponerNoche:3:6", onceYa: "nada", once: "ponerNoche:11:6", nueva: "ponerNoche:7:6" }
          );
        },
      },
      {
        // Un 3 de antes con otra cara y sin mover el deslizador: sigue sin marca. Moviéndolo (aunque vuelva al 3), con otras horas o
        // repitiendo lo mismo, las horas quedan dichas. En una noche ya marcada, o que no es 3 ni 11, la cara no cambia nada de esto.
        nombre: "Cambiar solo la cara de un 3 o un 11 de antes no confirma sus horas: sigue pudiendo ser un recorte",
        ejecutar: () => {
          const d = congelar({ version: 2, dias: { "2026-12-01": { sueno: { horas: 3, calidad: 2 } }, "2026-12-02": { sueno: { horas: 11, calidad: 2 } }, "2026-12-03": { sueno: { horas: 3, calidad: 2, sinRecorte: true } }, "2026-12-04": { sueno: { horas: 7, calidad: 2 } } } });
          const queda = (f, h, c, tocadas) => { const op = opNoche(d, f, h, c, tocadas); return JSON.stringify(pasar(d, [[op.op, op.args]]).doc.dias[f].sueno); };
          return comparar(
            {
              cara3: queda("2026-12-01", 3, 8, false), cara11: queda("2026-12-02", 11, 8, false), tocadas: queda("2026-12-01", 3, 8, true), otras: queda("2026-12-01", 11, 8, false),
              igual: queda("2026-12-01", 3, 2, false), marcada: queda("2026-12-03", 3, 8, false), siete: queda("2026-12-04", 7, 8, false), nueva: queda("2026-12-05", 3, 8, false),
              args: JSON.stringify([opNoche(d, "2026-12-01", 3, 8, false).args, opNoche(d, "2026-12-04", 7, 8, false).args]),
            },
            {
              cara3: '{"horas":3,"calidad":8}', cara11: '{"horas":11,"calidad":8}', tocadas: '{"horas":3,"calidad":8,"sinRecorte":true}', otras: '{"horas":11,"calidad":8,"sinRecorte":true}',
              igual: '{"horas":3,"calidad":2,"sinRecorte":true}', marcada: '{"horas":3,"calidad":8,"sinRecorte":true}', siete: '{"horas":7,"calidad":8}', nueva: '{"horas":3,"calidad":8,"sinRecorte":true}',
              args: '[{"fecha":"2026-12-01","horas":3,"calidad":8,"dudosa":true},{"fecha":"2026-12-04","horas":7,"calidad":8}]',
            }
          );
        },
      },
      {
        // La marca es de unas horas: al corregir se rehace la noche entera. Lo demás del día se queda.
        nombre: "Corregir una noche marcada la rehace sin la marca, y no toca los pasos de ese día",
        ejecutar: () => {
          const d = apuntarNoche({ version: 2, dias: { [F]: { pasos: 4000 } } }, F, 3, 2);
          return comparar(
            // Sin horas que valgan, apuntar es quitar: no se queda la noche de antes.
            { sin: canon(apuntarNoche(d, F, 25, 2).dias[F]), sinAntes: canon(apuntarSueno(d, F, "", 2).dias[F]), con3: canon(d.dias[F]), con2: canon(apuntarNoche(d, F, 2, 2).dias[F]), recortes: [{ horas: 3 }, { horas: 11 }, { horas: 3, sinRecorte: true }, { horas: 7 }, null].map((s) => puedeSerRecorte(s)).join(",") },
            { sin: canon({ pasos: 4000 }), sinAntes: canon({ pasos: 4000 }), con3: canon({ pasos: 4000, sueno: { horas: 3, calidad: 2, sinRecorte: true } }), con2: canon({ pasos: 4000, sueno: { horas: 2, calidad: 2 } }), recortes: "true,true,false,false,false" }
          );
        },
      },
      {
        // Escala 14 y 70 px: 7 h = 35; 13 h = 65; 14 h y más, llena. Un 0 es una raya de 3 px, no «sin dato» (null). Pasos: 14 000 y 56 px.
        nombre: "Las barras: escala de 14 h con tope, y un 0 se dibuja como 0 y no como «sin dato»",
        ejecutar: () => comparar(
          { sueno: JSON.stringify([null, undefined, 0, 0.5, 7, 13, 14, 24].map((h) => altoDeBarra(h, 14, 70))), pasos: JSON.stringify([null, 0, 7000, 20000].map((p) => altoDeBarra(p, 14000, 56))) },
          { sueno: "[null,null,3,3,35,65,70,70]", pasos: "[null,3,28,56]" }
        ),
      },
      {
        // Las noches del 20 al 24: nada, 0, 2, 13 y 3 (de antes). La media de las cuatro: 18 / 4 = 4,5.
        nombre: "Quién la lee: los últimos días, la última noche, la media, los informes y la descarga ven 0, 2 y 13 h tal cual",
        ejecutar: () => {
          const diario = migrarDiario({
            version: 1,
            dias: { "2026-12-21": { sueno: { horas: 0, calidad: 2 } }, "2026-12-22": { sueno: { horas: 2, calidad: 2 }, pasos: 0 }, "2026-12-23": { sueno: { horas: 13, calidad: null } }, "2026-12-24": { sueno: { horas: 3, calidad: 6 } }, "2026-12-19": { sueno: { horas: 11, calidad: 8, sinRecorte: true } } },
          }).diario;
          const ult = ultimosDias(diario, F, 5).map((d) => (d.sueno ? d.sueno.horas : null));
          const serie = construirSerie({ data: { perfil: {}, comidasCompletadas: {} }, diario, hoy: F });
          const deSerie = serie.dias.filter((d) => d.fecha >= "2026-12-20").map((d) => d.sueno);
          const exp = construirExportacion({ ahora: 0, cuerpo: { diario } });
          return comparar(
            { ult: JSON.stringify(ult), media: mediaSinHuecos(ult), ultima: ultimoSueno(diario, AYER).horas, deSerie: JSON.stringify(deSerie), cabecera: CABECERAS.suenoPasos.join(";"), filas: filasSuenoPasos(exp).map((f) => f.join(";")).join("\n"), json: canon(exp.cuerpo.diario.dias["2026-12-19"]) },
            {
              ult: "[null,0,2,13,3]", media: 4.5, ultima: 13, deSerie: "[null,0,2,13,3]",
              cabecera: "fecha;sueno_horas;sueno_calidad;pasos;sueno_posible_recorte",
              filas: "2026-12-19;11;8;;0\n2026-12-21;0;2;;0\n2026-12-22;2;2;0;0\n2026-12-23;13;;;0\n2026-12-24;3;6;;1",
              json: canon({ sueno: { horas: 11, calidad: 8, sinRecorte: true } }),
            }
          );
        },
      },
    ],
  };
}

function grupoVersionDos() {
  return {
    grupo: "Sueño y pasos: el diario pasa a la versión 2",
    casos: [
      {
        // Cuatro días de la versión 1, con las horas en sus dos bordes. Solo cambia la versión: ni un valor ni un campo desconocido, y nadie marca el 3.
        nombre: "De la 1 a la 2 no cambia ningún valor: ni los 3 y los 11 de antes, ni lo que no se conoce",
        ejecutar: () => {
          const dias = {
            "2026-11-01": { sueno: { horas: 3, calidad: 2 }, pasos: 0 }, "2026-11-02": { sueno: { horas: 11, calidad: 10 } }, "2026-11-03": { sueno: { horas: 7.25, calidad: null, fuente: "reloj" }, nota: "x" }, "2026-11-04": { pasos: 100000 },
          };
          const m = migrarDiario({ version: 1, dias, _sellos: SELLO("2026-11-01", "sueno", 5, "a"), extra: 1 });
          const otra = migrarDiario(m.diario);
          return comparar(
            { doc: canon(m.diario), changed: m.changed, otraVez: canon(otra.diario) === canon(m.diario), otraChanged: otra.changed },
            { doc: canon({ version: 2, dias, _sellos: SELLO("2026-11-01", "sueno", 5, "a"), extra: 1 }), changed: true, otraVez: true, otraChanged: false }
          );
        },
      },
      {
        // Con el diario en la 1: unos pasos lo dejan en la 2 con la noche de antes tal cual. Una operación que no cambia nada (otra más
        // nueva ya puso esos pasos) sale «hecha» y no lo sube.
        nombre: "La 2 la pone la primera escritura del diario, también la de unos pasos o la de quitar; una que no hace nada, no",
        ejecutar: () => {
          const de = () => congelar(migrarDiario({ version: 1, dias: { [AYER]: { sueno: { horas: 3, calidad: 6 } } } }).diario);
          const conPasos = pasar(de(), [["ponerPasos", { fecha: F, pasos: 500 }]]).doc;
          const sin = pasar(de(), [["quitarSueno", { fecha: AYER }]]).doc;
          const nuevo = pasar(null, [["ponerPasos", { fecha: F, pasos: 500 }]]).doc;
          return comparar(
            { conPasos: canon(conPasos), sin: `${sin.version}|${JSON.stringify(sin.dias)}`, nuevo: nuevo.version },
            { conPasos: canon({ version: 2, dias: { [AYER]: { sueno: { horas: 3, calidad: 6 } }, [F]: { pasos: 500 } }, _sellos: SELLO(F, "pasos", T0, "o0") }), sin: "2|{}", nuevo: 2 }
          );
        },
      },
      {
        // Abrir la app no escribe. Los pasos del 24 suben el diario a la 2, y el otro aparato, también actualizado, lo ve.
        nombre: "Con el motor: abrir una cuenta de antes no escribe nada; apuntar los pasos la pasa a la 2",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const antes = { version: 1, dias: { [AYER]: { sueno: { horas: 11, calidad: 8 } } } };
          nube.escribirACiegas(K, JSON.stringify(antes));
          const a = await abrir(m, crearAparato(m, nube, { nombre: "a" }), { registro: REG }, [K]);
          const b = await abrir(m, crearAparato(m, nube, { nombre: "b" }), { registro: REG }, [K]);
          await m.avanzar(10000);
          const alAbrir = `${escriturasDe(nube, K)}|${nube.doc(K).version}`;
          a.motor.hacer("ponerPasos", { fecha: F, pasos: 500 });
          await m.avanzar(10000);
          return comparar(
            { alAbrir, version: nube.doc(K).version, dias: canon(nube.doc(K).dias), enB: canon(b.motor.valor(K).dias), bloqueos: a.bloqueos.length + b.bloqueos.length },
            { alAbrir: "0|1", version: 2, dias: canon({ ...antes.dias, [F]: { pasos: 500 } }), enB: canon({ ...antes.dias, [F]: { pasos: 500 } }), bloqueos: 0 }
          );
        },
      },
      {
        // ponerSueno sigue haciendo lo de siempre: 2 → 3 y 13 → 11, sin marca. Las dos tocan el mismo dato: gana la hecha más tarde,
        // llegue cuando llegue. q1 (T0+5, 2 h) gana a v1 (T0), pero no a v2 (T0+9), que la deja en 11.
        nombre: "La operación de antes, `ponerSueno`, sigue recortando a 3-11; entre las dos gana la hecha más tarde",
        ejecutar: () => {
          const v = (horas, ms, id) => ["ponerSueno", { fecha: F, horas, calidad: 6 }, ms, id];
          const q = ["ponerNoche", { fecha: F, horas: 2, calidad: 6 }, 5, "q1"];
          const ver = (ops) => { const r = pasar(null, ops); return `${r.resultados}|${JSON.stringify(r.doc.dias[F].sueno)}`; };
          return comparar(
            { dos: ver([v(2, 0, "v1")]), trece: ver([v(13, 0, "v1")]), nuevaGana: ver([v(2, 0, "v1"), q]), nuevaAntes: ver([q, v(2, 0, "v1")]), viejaDespues: ver([q, v(13, 9, "v2")]), siete: ver([v("7.3", 0, "v1")]), mala: pasar(null, [v("mucho", 0, "v1")]).resultados },
            {
              dos: 'aplicada|{"horas":3,"calidad":6}', trece: 'aplicada|{"horas":11,"calidad":6}', nuevaGana: 'aplicada,aplicada|{"horas":2,"calidad":6}',
              nuevaAntes: 'aplicada,hecha|{"horas":2,"calidad":6}', viejaDespues: 'aplicada,aplicada|{"horas":11,"calidad":6}', siete: 'aplicada|{"horas":7.25,"calidad":6}', mala: "lanza",
            }
          );
        },
      },
    ],
  };
}

// ---------- Una copia de la app sin actualizar ----------
// Su migración (3-11 en todo el documento, y la versión 1), su operación del sueño y las de los pasos, como en main antes de C4.
const recortar = (h) => Math.min(11, Math.max(3, Math.round(h * 4) / 4));
function migrarComoAntes(g) {
  exigirVersionConocida(g, 1, K);
  const dias = Object.fromEntries(Object.entries((g && g.dias) || {}).map(([f, d]) => [f, d.sueno ? { ...d, sueno: { ...d.sueno, horas: recortar(d.sueno.horas) } } : d]));
  return { ...g, version: 1, dias };
}
function ponerPasosComoAntes(e, a, ctx) {
  const d = e[K] || { version: 1, dias: {} };
  return { resultado: "aplicada", estados: { [K]: conSello({ ...d, dias: { ...d.dias, [a.fecha]: { ...d.dias[a.fecha], pasos: a.pasos } } }, `dias.${a.fecha}.pasos`, ctx) } };
}
const REG_VIEJO = crearRegistro({
  claves: { [K]: { migrar: migrarComoAntes } },
  operaciones: { ponerSueno: OPERACIONES_CUERPO.ponerSueno, ponerPasos: { claves: () => [K], aplicar: ponerPasosComoAntes } },
});
const VIEJA = { registro: REG_VIEJO, versionConocida: (clave) => (clave === K ? 1 : versionConocida(clave)) };

function grupoCopiaVieja() {
  const NOCHES = { [AYER]: { sueno: { horas: 2, calidad: 2 } }, [F]: { sueno: { horas: 13, calidad: 8 } } };
  // A, actualizado; B, sin actualizar. El diario, el que se diga.
  async function montar(doc) {
    const m = crearMundo();
    const nube = crearNube(m);
    nube.escribirACiegas(K, JSON.stringify(doc));
    const A = crearAparato(m, nube, { nombre: "a" });
    const B = crearAparato(m, nube, { nombre: "b" });
    const a = await abrir(m, A, { registro: REG }, [K]);
    const b = await abrir(m, B, VIEJA, [K]);
    return { m, nube, A, B, a, b };
  }
  return {
    grupo: "Sueño y pasos: otro aparato con la app sin actualizar",
    casos: [
      {
        // El porqué de la versión 2, visto fallar: con las mismas noches en un diario de la 1, unos pasos apuntados en la copia vieja las
        // cambian a 3 y 11. Si este caso deja de dar 3 y 11, los de abajo ya no prueban nada.
        nombre: "Sin subir la versión, unos pasos en la copia vieja cambiarían la noche de 2 h a 3 y la de 13 a 11",
        ejecutar: async () => {
          const { m, nube, b } = await montar({ version: 1, dias: NOCHES });
          b.motor.hacer("ponerPasos", { fecha: F, pasos: 500 });
          await m.avanzar(10000);
          const d = nube.doc(K);
          return comparar({ ayer: d.dias[AYER].sueno.horas, hoy: d.dias[F].sueno.horas, version: d.version }, { ayer: 3, hoy: 11, version: 1 });
        },
      },
      {
        // A apunta 2 h ayer y 13 hoy: el diario queda en la 2. B lo ve, se bloquea y sus pasos ya no salen. Las noches, como estaban.
        nombre: "La noche de 2 h y la de 13 h se quedan tal cual: la copia vieja se bloquea y no escribe nada",
        ejecutar: async () => {
          const { m, nube, a, b } = await montar({ version: 1, dias: {} });
          for (const [f, d] of Object.entries(NOCHES)) a.motor.hacer("ponerNoche", { fecha: f, ...d.sueno });
          await m.avanzar(10000);
          const r = b.motor.hacer("ponerPasos", { fecha: F, pasos: 500 }).resultado;
          await m.avanzar(HORA);
          return comparar(
            { dias: canon(nube.doc(K).dias), enA: canon(a.motor.valor(K).dias), version: nube.doc(K).version, bloqueo: b.bloqueos.map((x) => `${x.guardada}|${x.conocida}`).join(","), r, escribe: nube.escrituras.filter((x) => x.aparato === "b").length },
            { dias: canon(NOCHES), enA: canon(NOCHES), version: 2, bloqueo: "2|1", r: "bloqueado", escribe: 0 }
          );
        },
      },
      {
        // B, sin conexión, apunta 4000 pasos hoy y, con su operación de antes, 2 h anteayer (serán 3). A apunta entretanto 2 h ayer. Al
        // volver, B se bloquea sin mandar nada, pero su cola sigue ahí; cuando se actualiza, sale: los pasos y la noche de anteayer (3, sin
        // marca: puede ser un recorte). La de ayer sigue en 2.
        nombre: "Lo que la copia vieja apuntó sin conexión no se pierde: espera, y sale al actualizarse",
        ejecutar: async () => {
          const ANTEAYER = "2026-12-22";
          const { m, nube, B, a, b } = await montar({ version: 1, dias: {} });
          B.desconectar();
          await m.avanzar(0);
          b.motor.hacer("ponerPasos", { fecha: F, pasos: 4000 });
          b.motor.hacer("ponerSueno", { fecha: ANTEAYER, horas: 2, calidad: 4 });
          await m.avanzar(MIN);
          a.motor.hacer("ponerNoche", { fecha: AYER, horas: 2, calidad: 2 });
          await m.avanzar(10000);
          B.conectar();
          await m.avanzar(10000);
          const alVolver = `${b.bloqueos.length}|${estadosCola(b)}|${Object.keys(nube.doc(K).dias).join(",")}`;
          b.motor.cerrar();
          const b2 = await abrir(m, B, { registro: REG }, [K]);
          await m.avanzar(10000);
          return comparar(
            { alVolver, dias: canon(nube.doc(K).dias), cola: estadosCola(b2) },
            {
              alVolver: `1|ponerPasos:pendiente,ponerSueno:pendiente|${AYER}`,
              dias: canon({ [ANTEAYER]: { sueno: { horas: 3, calidad: 4 } }, [AYER]: { sueno: { horas: 2, calidad: 2 } }, [F]: { pasos: 4000 } }), cola: "",
            }
          );
        },
      },
      {
        // Sin conexión, la misma noche tres veces: 9 h, 2 h y, por último, 1 h. En la cola se queda solo la última; otra noche, aparte.
        nombre: "Corregir la misma noche varias veces sin conexión deja un solo cambio en la cola, el último",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube, { nombre: "a" });
          const a = await abrir(m, A, { registro: REG }, [K]);
          A.desconectar();
          await m.avanzar(0);
          for (const horas of [9, 2, 1]) a.motor.hacer("ponerNoche", { fecha: F, horas, calidad: 2 });
          a.motor.hacer("ponerNoche", { fecha: AYER, horas: 13, calidad: 8 });
          await m.avanzar(1000);
          const cola = estadosCola(a);
          A.conectar();
          await m.avanzar(10000);
          return comparar(
            { cola, dias: canon(nube.doc(K).dias) },
            { cola: "ponerNoche:pendiente,ponerNoche:pendiente", dias: canon({ [F]: { sueno: { horas: 1, calidad: 2 } }, [AYER]: { sueno: { horas: 13, calidad: 8 } } }) }
          );
        },
      },
      {
        // Dos pestañas del mismo aparato comparten la cola: una sin actualizar no conoce `ponerNoche`, así que ni la manda ni la recorta.
        // La actualizada la envía. Al revés, `ponerSueno` de la vieja sale recortada, como siempre.
        nombre: "Una pestaña vieja en el mismo aparato no toca la noche que apuntó la nueva",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube, { nombre: "a" });
          const vieja = await abrir(m, A, VIEJA, [K]);
          const nueva = await abrir(m, A, { registro: REG }, [K]);
          A.desconectar();
          await m.avanzar(0);
          nueva.motor.hacer("ponerNoche", { fecha: F, horas: 2, calidad: 2 });
          await m.avanzar(1000);
          const desconocidas = vieja.motor.estado().desconocidas;
          A.conectar();
          await m.avanzar(30000);
          return comparar(
            { desconocidas, noche: canon(nube.doc(K).dias), cola: estadosCola(nueva), escrituras: escriturasDe(nube, K), bloqueada: vieja.bloqueos.length, nuevaBien: nueva.bloqueos.length },
            { desconocidas: 1, noche: canon({ [F]: { sueno: { horas: 2, calidad: 2 } } }), cola: "", escrituras: 1, bloqueada: 1, nuevaBien: 0 }
          );
        },
      },
    ],
  };
}

function grupoPasosOtrosDias() {
  // La semana del 18 al 24 (y el 17, fuera), con pasos en todos los días menos el 20, y una noche el 21.
  const DIAS = { "2026-12-17": { pasos: 1 }, "2026-12-18": { pasos: 1800 }, "2026-12-19": { pasos: 1900 }, "2026-12-21": { pasos: 2100, sueno: { horas: 2, calidad: 2 } }, "2026-12-22": { pasos: 2200 }, "2026-12-23": { pasos: 2300 }, "2026-12-24": { pasos: 2400 } };
  const doc = () => congelar({ version: 2, dias: DIAS });
  return {
    grupo: "Pasos de otros días: se corrige el que se toca, y solo ese",
    casos: [
      {
        nombre: "Corregir el 21, rellenar el 20 y vaciar el 22: los demás días y la noche del 21, como estaban, también en los informes y la descarga",
        ejecutar: () => {
          const r = pasar(doc(), [["ponerPasos", { fecha: "2026-12-21", pasos: 9000 }, 1], ["ponerPasos", { fecha: "2026-12-20", pasos: 0 }, 2], ["quitarPasos", { fecha: "2026-12-22" }, 3]]);
          const esperado = { ...DIAS, "2026-12-21": { ...DIAS["2026-12-21"], pasos: 9000 }, "2026-12-20": { pasos: 0 } };
          delete esperado["2026-12-22"];
          const semana = "[1800,1900,0,9000,null,2300,2400]";
          const serie = construirSerie({ data: { perfil: {}, comidasCompletadas: {} }, diario: r.doc, hoy: F });
          const fila = filasSuenoPasos(construirExportacion({ ahora: 0, cuerpo: { diario: r.doc } })).find((f) => f[0] === "2026-12-21").join(";");
          return comparar(
            { resultados: r.resultados, dias: canon(r.doc.dias), semana: JSON.stringify(ultimosDias(r.doc, F, 7).map((d) => d.pasos)), serie: JSON.stringify(serie.dias.filter((d) => d.fecha >= "2026-12-18").map((d) => d.pasos)), fila },
            { resultados: "aplicada,aplicada,aplicada", dias: canon(esperado), semana, serie: semana, fila: "2026-12-21;2;2;9000;0" }
          );
        },
      },
      {
        // A, sin conexión, corrige el 21 (T0). B corrige el 23 y, un minuto después, también el 21. Al volver A: el 23 es de B, y el 21, el
        // de B (hecho más tarde). Los demás no los toca nadie.
        nombre: "Dos aparatos: cada uno corrige un día y se quedan los dos; el mismo día, gana el corregido más tarde",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          nube.escribirACiegas(K, JSON.stringify(doc()));
          const A = crearAparato(m, nube, { nombre: "a" });
          const a = await abrir(m, A, { registro: REG }, [K]);
          const b = await abrir(m, crearAparato(m, nube, { nombre: "b" }), { registro: REG }, [K]);
          A.desconectar();
          await m.avanzar(0);
          a.motor.hacer("ponerPasos", { fecha: "2026-12-21", pasos: 111 });
          a.motor.hacer("ponerPasos", { fecha: "2026-12-19", pasos: 119 });
          b.motor.hacer("ponerPasos", { fecha: "2026-12-23", pasos: 223 });
          await m.avanzar(MIN);
          b.motor.hacer("ponerPasos", { fecha: "2026-12-21", pasos: 221 });
          await m.avanzar(10000);
          A.conectar();
          await m.avanzar(10000);
          const pasos = (d) => ultimosDias(d, F, 8).map((x) => x.pasos).join(",");
          const final = "1,1800,119,,221,2200,223,2400";
          return comparar({ nube: pasos(nube.doc(K)), a: pasos(a.motor.valor(K)), b: pasos(b.motor.valor(K)), noche: nube.doc(K).dias["2026-12-21"].sueno.horas }, { nube: final, a: final, b: final, noche: 2 });
        },
      },
    ],
  };
}
