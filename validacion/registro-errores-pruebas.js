// Casos del registro de errores (logica/registro-errores.js; R18, punto 19 de la auditoría de noviembre de 2026; qué se manda
// y qué hacer con cada aviso, documentacion/backend.md, «Registro de errores y alertas»). Los importa validacion/tests.js. No
// forma parte de la app.
//
// - el lugar, con las pilas **de verdad** de tres motores de navegador (validacion/pilas-reales.js) y con mensajes que imitan
//   una pila;
// - cada campo y cada «no se manda si»;
// - el centinela: un texto marcado en todas partes de un error, por todos los códigos, no sale nunca;
// - los límites de una visita y la espera sin conexión;
// - el período: ningún archivo que use sus datos puede dejar su línea en un aviso;
// - lo que cuenta el motor de sincronización, con la nube falsa de validacion/sincro-pruebas.js.
// Los valores esperados se han sacado a mano: los lugares, leyendo cada pila; lo demás, de las reglas.

import {
  CAUSAS, CAUSA_DESCONOCIDA, CODIGOS, CODIGO_DESCONOCIDO, ARCHIVOS_SIN_LUGAR, ARCHIVOS_SIN_LINEA, OPERACIONES_SIN_AVISO, AVISOS_POR_VISITA,
  lugarDeLaPila, causaDe, esSinConexion, publicacionDe, navegadorDe, sistemaDe, prepararAviso, crearRegistroErrores,
} from "registro-errores";
import { esFalloDeConexion, claveCola } from "sincro-cola";
import { MOTIVOS } from "sincro-operaciones";
import { registroDeLaApp } from "sincro-registro";
import { OPERACIONES_PERIODO } from "periodo";
import { BASE, MENSAJE, PILAS, AGENTES } from "./pilas-reales.js";
import {
  comparar, json, T0, MIN, crearMundo, crearNube, crearAparato, abrir, resultadoDe, UID, DIARIO_PRUEBA as DIARIO, LISTA_PRUEBA as LISTA,
} from "./sincro-pruebas.js";

const ARCHIVOS = [
  "ui/menu/generando.jsx", "ui/cuerpo/periodo.jsx", "ui/cuerpo/informes.jsx", "ui/ajustes/exportar.js",
  "logica/comun.js", "logica/periodo.js", "logica/informes.js", "cargador-ui.js", "auth-bootstrap.jsx",
];
const REGISTRO = registroDeLaApp();
const ENTORNO = { base: BASE, archivos: ARCHIVOS, enLinea: true, esOperacion: (n) => !!REGISTRO.operacion(n), aparato: {} };

// Un error con la forma que se quiera, sin la pila de este archivo.
const falso = (campos) => Object.assign(Object.create(Error.prototype), { name: "Error", message: "", stack: "" }, campos);
// Una pila de Chrome que apunta a esos sitios (`archivo:línea:columna`, o una dirección entera).
const pilaDe = (sitios, { name = "Error", message = "m" } = {}) => falso({
  name, message, stack: `${name}: ${message}\n` + sitios.map((s) => `    at f (${/^[a-z-]+:\/\//.test(s) ? s : BASE + s})`).join("\n"),
});
const lugar = (e) => lugarDeLaPila(e, { base: BASE, archivos: ARCHIVOS });
const seManda = (codigo, error, entorno = {}, opciones = {}) => prepararAviso(codigo, error, opciones, { ...ENTORNO, ...entorno }) !== null;

export function gruposRegistroErrores() {
  return [grupoLugar(), grupoAviso(), grupoVisita(), grupoMotor()];
}

function grupoLugar() {
  // Lo que se lee en cada pila de verdad. Safari solo da el archivo en lo de logica/. auth-bootstrap.jsx va dos veces: con su
  // nombre suelto, como salía hasta diciembre de 2026 (`arranque`), y con su dirección entera (`arranqueCargador`).
  const LUGARES = {
    chrome: {
      arranque: ["2558:13", "2563:15", "2570:11", "2573:10", "2576:10", "2579:14", "2582:11"],
      arranqueCargador: ["2721:13", "2726:15", "2733:11", "2736:10", "2740:10", "2743:14", "2747:13"],
      ui: ["443:13", "448:15", "455:11", "458:10", "461:10", "464:14", "467:11"],
      logica: ["35:40", "36:24", "37:37", "38:19", "39:17", "40:22", "41:39"],
    },
    firefox: {
      arranque: ["2558:13", "2563:15", "2570:11", "2573:10", "2576:5", "2579:14", "2582:11"],
      arranqueCargador: ["2721:13", "2726:15", "2733:11", "2736:10", "2740:5", "2743:14", "2747:13"],
      ui: ["443:13", "448:15", "455:11", "458:10", "461:5", "464:14", "467:11"],
      logica: ["35:40", "36:24", "37:37", "38:19", "39:12", "40:22", "41:39"],
    },
    safari: { logica: ["35:53", "36:33", "37:51", "38:24", "39:16", "40:35", "41:48"] },
  };
  const ORDEN = ["sinc", "propio", "asinc", "nativo", "nulo", "domex", "flecha"];
  const ARCHIVO = { arranque: "auth-bootstrap.jsx", arranqueCargador: "auth-bootstrap.jsx", ui: "ui/menu/generando.jsx", logica: "logica/comun.js" };
  return {
    grupo: "Registro de errores: el lugar (R18)",
    casos: [
      ...Object.keys(LUGARES).map((motor) => ({
        nombre: `Pilas de verdad de ${motor}: el archivo, la línea y la columna de cada una${motor === "safari" ? " (Safari solo dice el archivo en logica/)" : ""}`,
        ejecutar: () => {
          const actual = {};
          const esperado = {};
          for (const zona of Object.keys(ARCHIVO)) {
            ORDEN.forEach((como, i) => {
              actual[`${zona}.${como}`] = lugar(PILAS[`${motor} · ${zona}.${como}`]);
              const sitio = LUGARES[motor][zona];
              esperado[`${zona}.${como}`] = sitio ? `${ARCHIVO[zona]}:${sitio[i]}` : "";
            });
          }
          return comparar(actual, esperado);
        },
      })),
      {
        // Un componente que falla al pintarse, y lo que no es de la app o no se sabe: Firebase por dentro, algo escrito en la
        // consola y lo de antes de poner `sourceURL` en auth-bootstrap.jsx. Firefox sigue la pila hasta quien llamó a Firebase, y
        // en la de Authentication sale la línea de auth-bootstrap.jsx (2586:53, detrás de las doce de firebase-auth.js); Chrome no.
        nombre: "Pilas de verdad: un componente de React dice su archivo; las de Firebase, quien lo llamó si sale; la consola y las que no llevan sourceURL, nada",
        ejecutar: () => {
          const deFuera = Object.keys(PILAS).filter((k) => /· (?:auth|firestore|eval|importRoto|arranque sin sourceURL)$/.test(k));
          return comparar(
            { chrome: lugar(PILAS["chrome · react"]), firefox: lugar(PILAS["firefox · react"]), cuantas: deFuera.length, conLugar: deFuera.filter((k) => lugar(PILAS[k]) !== "").map((k) => `${k} ${lugar(PILAS[k])}`).join(",") },
            // auth 3 + firestore 3 + eval 3 + importRoto 2 (Safari no dio pila) + sin sourceURL 3 = 14.
            { chrome: "ui/menu/generando.jsx:473:11", firefox: "ui/menu/generando.jsx:473:11", cuantas: 14, conLugar: "firefox · auth auth-bootstrap.jsx:2586:53" }
          );
        },
      },
      {
        // Las librerías se sirven desde nuestra misma web, pero no son archivos nuestros: se saltan y sale quien las llamó.
        nombre: "Pilas de verdad: un fallo lanzado dentro de React (librerias/) dice el archivo nuestro que lo llamó, en Chrome y en Safari",
        ejecutar: () => comparar(
          { chrome: lugar(PILAS["chrome · libreria"]), safari: lugar(PILAS["safari · libreria"]) },
          { chrome: "logica/comun.js:34:60", safari: "logica/comun.js:34:64" }
        ),
      },
      {
        // El mensaje de las pilas de verdad ya imita una. Aquí, además: cambiado después de crear el error (la pila lleva el de
        // antes, que no se puede quitar), vacío, y uno que empieza como una línea de Firefox. Ninguno da una ruta inventada.
        nombre: "Un mensaje que imita una pila no se confunde con ella, tampoco si se cambia después; ante la duda, sin lugar",
        ejecutar: () => {
          const chrome = PILAS["chrome · ui.sinc"];
          const firefox = PILAS["firefox · ui.sinc"];
          return comparar(
            {
              cambiado: lugar({ ...chrome, message: "otro" }), vaciado: lugar({ ...chrome, message: "" }),
              cambiadoFirefox: lugar({ ...firefox, message: "otro" }),
              sinMensaje: lugar(falso({ stack: `Error\n    at f (${BASE}logica/comun.js:1:2)` })),
              deFirefox: lugar(falso({ message: `x@${BASE}ui/menu/generando.jsx:7:7`, stack: `Error: x@${BASE}ui/menu/generando.jsx:7:7\n    at f (${BASE}logica/comun.js:1:2)` })),
              soloMensaje: lugar(falso({ message: MENSAJE, stack: `Error: ${MENSAJE}` })),
              // Cambiado por un trozo del de antes: sigue sin saberse dónde acaba. Sin nombre delante, y Firefox sin mensaje: sí.
              unTrozo: lugar(falso({ message: "mundo", stack: `Error: hola mundo\n    at f (${BASE}logica/comun.js:1:2)` })),
              elPrincipio: lugar(falso({ message: "hola", stack: `Error: hola mundo\n    at f (${BASE}logica/comun.js:1:2)` })),
              mezclada: lugar(falso({ message: "otro", stack: `Error: x@${BASE}ui/menu/generando.jsx:7:7\nf@${BASE}logica/comun.js:1:2` })),
              sinNombre: lugar(falso({ message: "hola", stack: `hola\n    at f (${BASE}logica/comun.js:1:2)` })),
              firefoxSinMensaje: lugar(falso({ stack: `f@${BASE}logica/comun.js:1:2\n` })),
            },
            { unTrozo: "", elPrincipio: "", mezclada: "", sinNombre: "logica/comun.js:1:2", firefoxSinMensaje: "logica/comun.js:1:2", cambiado: "", vaciado: "", cambiadoFirefox: "ui/menu/generando.jsx:443:13", sinMensaje: "logica/comun.js:1:2", deFirefox: "logica/comun.js:1:2", soloMensaje: "" }
          );
        },
      },
      {
        // Las librerías y las extensiones se saltan; un archivo de nuestro origen que no es de la app corta la búsqueda. `?` y
        // `#` no son parte del nombre. Con siete cifras, solo el archivo. Otra carpeta del mismo origen no es la app.
        nombre: "Solo archivos de la app: lo de fuera se salta, uno desconocido corta, y sin pila, sin base o sin error no hay lugar",
        ejecutar: () => comparar(
          {
            libreria: lugar(pilaDe(["https://www.gstatic.com/recaptcha/x.js:2:9", "logica/comun.js:5:6"])),
            // Las nuestras están en nuestra misma web (librerias/), y se saltan igual. Lo demás de fuera de la app sigue cortando.
            copia: lugar(pilaDe(["librerias/react-dom-18.3.1/react-dom.production.min.js:2:9", "librerias/firebase-12.19.0/firebase-app.min.js:1:9", "logica/comun.js:5:6"])),
            soloCopia: lugar(pilaDe(["librerias/react-18.3.1/react.production.min.js:2:9"])), adaptador: lugar(pilaDe(["adaptadores/react.js:2:9", "logica/comun.js:5:6"])),
            extension: lugar(pilaDe(["chrome-extension://abc/contenido.js:1:1"])),
            desconocido: lugar(pilaDe(["ui/inventado.jsx:1:1", "logica/comun.js:5:6"])),
            consulta: lugar(pilaDe(["logica/comun.js?v=2:5:6"])),
            largo: lugar(pilaDe(["logica/comun.js:1234567:6"])), ancho: lugar(pilaDe(["logica/comun.js:6:1234567"])),
            // Safari no dice de qué archivo es una pantalla: puede ser la del período, y lo de debajo no es donde ha fallado.
            safariSinArchivo: lugar(falso({ message: "m", stack: `pantalla@\nf@${BASE}logica/comun.js:5:6` })),
            otraCarpeta: lugarDeLaPila(pilaDe([`${BASE}otra/logica/comun.js:5:6`]), { base: `${BASE}app/`, archivos: ARCHIVOS }),
            sinPila: lugar(falso({ stack: undefined })), texto: lugar("un texto"), nada: lugar(undefined), sinBase: lugarDeLaPila(pilaDe(["logica/comun.js:5:6"]), { base: "", archivos: ARCHIVOS }),
          },
          {
            libreria: "logica/comun.js:5:6", copia: "logica/comun.js:5:6", soloCopia: "", adaptador: "", extension: "", desconocido: "", consulta: "logica/comun.js:5:6", largo: "logica/comun.js", ancho: "logica/comun.js", safariSinArchivo: "",
            otraCarpeta: "", sinPila: "", texto: "", nada: "", sinBase: "",
          }
        ),
      },
      {
        // El primero de la app es del período: nada, aunque debajo haya otro. En los que lo usan para una parte, sin la línea.
        nombre: "El período: de sus archivos no sale nada (ni se busca más abajo) y de los que lo usan, solo el archivo",
        ejecutar: () => comparar(
          {
            logica: lugar(pilaDe(["logica/periodo.js:9:9", "logica/comun.js:5:6"])), pantalla: lugar(pilaDe(["ui/cuerpo/periodo.jsx:9:9", "logica/comun.js:5:6"])),
            suelto: seManda("app.excepcion", pilaDe(["ui/cuerpo/periodo.jsx:9:9"])), permiso: lugar(pilaDe(["ui/ajustes/periodo.jsx:9:9", "logica/comun.js:5:6"])),
            informes: lugar(pilaDe(["logica/informes.js:9:9"])), cuerpo: lugar(pilaDe(["ui/cuerpo/informes.jsx:9:9"])), exportar: lugar(pilaDe(["ui/ajustes/exportar.js:9:9"])),
            alCargar: json(prepararAviso("app.cargar", falso({ archivo: "ui/cuerpo/periodo.jsx" }), {}, ENTORNO)),
          },
          {
            logica: "", pantalla: "", suelto: false, permiso: "", informes: "logica/informes.js", cuerpo: "ui/cuerpo/informes.jsx", exportar: "ui/ajustes/exportar.js",
            alCargar: json({ codigo: "app.cargar", causa: "Error" }),
          }
        ),
      },
      {
        // El servidor los reconoce por el nombre del archivo (`lugar`, en functions/registrarError.js; la expresión, copiada de allí): uno que se
        // llame de otra forma se quedaría sin esa segunda barrera.
        nombre: "Los archivos del período tienen el nombre que el servidor tampoco escribe",
        ejecutar: () => comparar({ sinBarrera: ARCHIVOS_SIN_LUGAR.filter((r) => !/(?:^|\/)periodo\.jsx?(?::|$)/.test(r + ":9:9")).join(",") }, { sinBarrera: "" }),
      },
      {
        // Lee todo el código de la app y busca quién usa los datos del período. Si alguien nuevo los usa, este caso falla hasta
        // que se ponga en la lista de logica/registro-errores.js (o viva en ui/cuerpo/).
        nombre: "Todo archivo que usa los datos del período está en las listas de los que no dicen su línea",
        ejecutar: async () => {
          const { imports } = JSON.parse(document.querySelector('script[type="importmap"]').textContent);
          const rutas = [
            ...Object.values(imports).filter((r) => r.startsWith("../logica/")).map((r) => r.slice(3)),
            ...(await (await fetch("../ui/archivos.json", { cache: "no-cache" })).json()), "app.jsx", "auth-bootstrap.jsx",
          ];
          const usan = [];
          await Promise.all(rutas.map(async (r) => {
            const res = await fetch("../" + r, { cache: "no-cache" });
            if (!res.ok) throw new Error(`${r}: ${res.status}`);
            if (/\b(?:leerCopiaPeriodo|quitarCopiaPeriodo|darPermisoPeriodo|retirarPermisoPeriodo|completarRetiradaPeriodo|atenderCopiaPeriodo|cicloDia|iniciosDeRegla|listasDelPeriodo|permisoDelPeriodo|queHacerConLaCopia|opDiaPeriodo|CLAVE_PERIODO|pidePermisoPeriodo|siguienteFirmaAlDar|siguienteFirmaAlRetirar)\b/.test(await res.text())) usan.push(r);
          }));
          const libres = usan.filter((r) => !ARCHIVOS_SIN_LUGAR.includes(r) && !ARCHIVOS_SIN_LINEA.includes(r) && !r.startsWith("ui/cuerpo/"));
          return comparar({ libres: libres.join(","), encuentra: usan.includes("logica/periodo.js") && usan.includes("ui/cuerpo/periodo.jsx"), existen: [...ARCHIVOS_SIN_LUGAR, ...ARCHIVOS_SIN_LINEA].filter((r) => !rutas.includes(r)).join(",") }, { libres: "", encuentra: true, existen: "" });
        },
      },
    ],
  };
}

function grupoAviso() {
  const conCodigo = (code) => falso({ name: "FirebaseError", code });
  return {
    grupo: "Registro de errores: qué se manda y qué no (R18)",
    casos: [
      {
        nombre: "Un aviso entero: los ocho campos, y ninguno más",
        ejecutar: () => {
          const aparato = { publicacion: "2026-12-23T09:59:53Z", navegador: "chrome 143", sistema: "android", instalada: true, otro: "no sale" };
          const e = Object.assign(pilaDe(["logica/comun.js:5:6"], { name: "FirebaseError" }), { code: "permission-denied" });
          return comparar(
            { todo: json(prepararAviso("motor.apartado", e, { operacion: "ponerPesada", args: { peso: 80 } }, { ...ENTORNO, aparato })), minimo: json(prepararAviso("datos.tope", undefined, undefined, ENTORNO)) },
            {
              todo: json({ codigo: "motor.apartado", causa: "permission-denied", operacion: "ponerPesada", lugar: "logica/comun.js:5:6", publicacion: "2026-12-23T09:59:53Z", navegador: "chrome 143", sistema: "android", instalada: true }),
              minimo: json({ codigo: "datos.tope" }),
            }
          );
        },
      },
      {
        // El caso que sostiene la promesa de la política de privacidad: un texto marcado en el mensaje, el código, el nombre, la pila, el
        // motivo, el archivo, un campo cualquiera y la operación, por todos los códigos. Puede no mandarse nada, pero lo que se mande no
        // lo lleva. También con un código inventado, con la marca como error entero y con el lugar de verdad por encima.
        nombre: "Centinela: un texto marcado en todas las partes de un error no sale en ningún aviso, con ninguno de los códigos",
        ejecutar: () => {
          const M = "CENTINELA 82,4 kg";
          const limpio = pilaDe(["logica/comun.js:5:6"], { message: M });
          const errores = [
            M,
            falso({ name: M, message: M, code: M, motivo: M, archivo: M, dato: M, customData: { M }, stack: `${M}: ${M}\n    at ${M} (${BASE}${M}:1:2)\n    at f (${BASE}ui/${M}.jsx:1:2)` }),
            Object.assign(limpio, { code: M, motivo: M, archivo: M, dato: M }),
            falso({ message: `${M}\n    at f (${BASE}logica/comun.js:80:80)`, stack: `Error: ${M}\n    at f (${BASE}logica/comun.js:80:80)\n    at f (${BASE}logica/comun.js:5:6)` }),
            { [M]: M, toString: () => M },
          ];
          const malos = [];
          let mandados = 0;
          for (const codigo of [...Object.keys(CODIGOS), M]) {
            for (const e of errores) {
              const aviso = prepararAviso(codigo, e, { operacion: M, args: { M } }, ENTORNO);
              if (!aviso) continue;
              mandados++;
              if (/CENTINELA|82|80:80/.test(JSON.stringify(aviso))) malos.push(codigo);
            }
          }
          return comparar({ malos: malos.join(","), prueba: mandados > 100 }, { malos: "", prueba: true });
        },
      },
      {
        // El mismo texto, por el registro entero y hasta lo que saldría por la red.
        nombre: "Centinela en el registro entero: tampoco sale por la red ni en la línea de localhost",
        ejecutar: () => {
          const salidas = [];
          for (const local of [false, true]) {
            const r = crearRegistroErrores({ entorno: () => ENTORNO, enviar: (a) => salidas.push(a), ensenar: (a) => salidas.push(a), local });
            r.registrar("motor.apartado", falso({ message: "CENTINELA", code: "CENTINELA" }), { operacion: "CENTINELA" });
            r.registrar("CENTINELA", "CENTINELA", "CENTINELA");
          }
          return comparar({ json: json(salidas) }, { json: json([{ codigo: "motor.apartado", causa: "Error" }, { codigo: CODIGO_DESCONOCIDO, causa: "otra" }, { codigo: "motor.apartado", causa: "Error" }, { codigo: CODIGO_DESCONOCIDO, causa: "otra" }]) });
        },
      },
      {
        nombre: "La causa: sin el prefijo del servicio, el motivo del motor, el nombre del error o «otra»; sin error, ninguna",
        ejecutar: () => comparar(
          {
            firestore: causaDe(conCodigo("firestore/permission-denied")), funciones: causaDe(conCodigo("functions/internal")), auth: causaDe(conCodigo("auth/internal-error")),
            raro: causaDe(conCodigo("auth/lo-que-sea")), nativo: causaDe(new TypeError("x")), nombreRaro: causaDe(falso({ name: "Mi error" })),
            motivo: causaDe("vieja"), motivoDentro: causaDe(falso({ motivo: "lanza" })), texto: causaDe("hola"), numero: causaDe(7), codigoNumero: causaDe(falso({ code: 20 })),
            sin: causaDe(undefined) === undefined, nulo: causaDe(null) === undefined,
          },
          {
            firestore: "permission-denied", funciones: "internal", auth: "auth/internal-error", raro: "FirebaseError", nativo: "TypeError", nombreRaro: "otra",
            motivo: "vieja", motivoDentro: "lanza", texto: "otra", numero: "otra", codigoNumero: "Error", sin: true, nulo: true,
          }
        ),
      },
      {
        // Las dos cosas que el módulo repite porque no importa nada. En esSinConexion, los de red de Authentication y App Check son de más.
        nombre: "Lo repetido de otros módulos es lo mismo: los motivos del motor y qué es un fallo de conexión",
        ejecutar: () => {
          const tabla = [
            null, undefined, "unavailable", conCodigo("unavailable"), conCodigo("firestore/unavailable"), conCodigo("permission-denied"), falso({ sinConexion: true }),
            falso({ sinConexion: true, ilegible: true }), falso({ code: "unavailable", versionMayor: true }), falso({ code: "unavailable", cuentaEliminada: true }), falso({}),
          ];
          return comparar(
            {
              motivos: Object.values(MOTIVOS).filter((m) => causaDe(m) !== m).join(","), distintos: tabla.filter((e) => esSinConexion(e) !== esFalloDeConexion(e)).length, sinRed: tabla.filter((e) => esSinConexion(e)).length,
              auth: esSinConexion(conCodigo("auth/network-request-failed")), appCheck: esSinConexion(conCodigo("appCheck/fetch-network-error")), aparato: esSinConexion(new TypeError("x"), false),
            },
            { motivos: "", distintos: 0, sinRed: 3, auth: true, appCheck: true, aparato: true }
          );
        },
      },
      {
        // «No se manda si…», código por código. Con cada uno, lo que se calla y, al lado, algo parecido que sí se manda.
        nombre: "Cada «no se manda si»: lo normal de cada código se calla y lo demás se manda",
        ejecutar: () => {
          const ver = (codigo, codes, entorno) => codes.map((c) => (seManda(codigo, conCodigo(c), entorno) ? "sí" : "no")).join(",");
          const previstas = ["unauthenticated", "permission-denied", "resource-exhausted", "invalid-argument", "failed-precondition", "unavailable", "out-of-range"];
          const esperado = "no,no,no,no,no,no,no,sí,sí";
          return comparar(
            {
              entrar: ver("cuenta.entrar", ["auth/wrong-password", "auth/invalid-credential", "auth/email-already-in-use", "auth/weak-password", "auth/popup-closed-by-user", "auth/popup-blocked", "auth/too-many-requests", "auth/network-request-failed", "auth/user-token-expired", "auth/user-disabled", "auth/internal-error", "auth/unauthorized-domain"]),
              eliminar: ver("cuenta.eliminar", ["failed-precondition", "internal", "unavailable"]),
              avisos: ver("avisos.token", ["messaging/permission-blocked", "messaging/permission-default", "messaging/token-subscribe-failed"]),
              ...Object.fromEntries(["pago.abrir", "pago.portal", "ia.foto", "ia.recetas"].map((c) => [c, ver(c, [...previstas.map((p) => "functions/" + p), "functions/internal", "functions/not-found"])])),
              copiar: `${seManda("datos.copiarAntiguos", falso({ name: "SecurityError" }))},${seManda("datos.copiarAntiguos", conCodigo("permission-denied"))}`,
              enElMotor: ver("motor.apartado", ["permission-denied", "invalid-argument"]),
              terminar: seManda("entreno.terminar", undefined), manual: seManda("prueba.manual"),
            },
            {
              entrar: "no,no,no,no,no,no,no,no,no,no,sí,sí", eliminar: "no,sí,sí", avisos: "no,no,sí",
              "pago.abrir": esperado, "pago.portal": esperado, "ia.foto": esperado, "ia.recetas": esperado,
              copiar: "false,true", enElMotor: "sí,sí", terminar: true, manual: true,
            }
          );
        },
      },
      {
        // Sin conexión (el aparato lo dice, o el `unavailable` de Firestore). Los que se mandan igual son los que no dependen de la red.
        nombre: "Sin conexión: qué códigos se callan cuando lo dice el aparato y cuáles cuando lo dice el error",
        ejecutar: () => {
          const e = pilaDe(["logica/comun.js:5:6"]);
          const corte = Object.assign(pilaDe(["logica/comun.js:5:6"]), { code: "unavailable" });
          return comparar(
            {
              aparato: Object.keys(CODIGOS).filter((c) => !seManda(c, e, { enLinea: false })).sort().join(" "),
              error: Object.keys(CODIGOS).filter((c) => !seManda(c, corte)).sort().join(" "),
            },
            {
              aparato: "app.cargar app.promesa avisos.token cuenta.eliminar cuenta.entrar cuenta.firmar cuenta.leerFirmas datos.cargar datos.copiarAntiguos datos.mudarComidas ia.foto ia.recetas motor.arrancar motor.directa motor.enviar motor.escuchar motor.ilegible pago.abrir pago.portal",
              error: "app.cargar app.promesa avisos.token cuenta.entrar cuenta.firmar cuenta.leerFirmas datos.cargar datos.copiarAntiguos datos.mudarComidas ia.foto ia.recetas motor.arrancar motor.directa motor.enviar motor.escuchar motor.ilegible pago.abrir pago.portal",
            }
          );
        },
      },
      {
        nombre: "Con una copia vieja de la app, la cuenta eliminada, las escrituras en pausa o la sesión cerrada no se manda ningún código",
        ejecutar: () => {
          const e = (campo) => Object.assign(pilaDe(["logica/comun.js:5:6"]), { [campo]: true });
          return comparar(
            Object.fromEntries(["versionMayor", "cuentaEliminada", "pausa", "cerrado", "ilegible"].map((c) => [c, Object.keys(CODIGOS).filter((x) => seManda(x, e(c))).length])),
            { versionMayor: 0, cuentaEliminada: 0, pausa: 0, cerrado: 0, ilegible: Object.keys(CODIGOS).length }
          );
        },
      },
      {
        // Una extensión del navegador también falla dentro de la página: `error` y `unhandledrejection` la ven.
        nombre: "Los errores sueltos: sin un archivo de la app no se mandan; una promesa, también si es de Firebase",
        ejecutar: () => comparar(
          {
            excepcion: `${seManda("app.excepcion", pilaDe(["logica/comun.js:5:6"]))},${seManda("app.excepcion", pilaDe(["chrome-extension://abc/x.js:1:1"]))},${seManda("app.excepcion", null)},${seManda("app.excepcion", conCodigo("permission-denied"))}`,
            promesa: `${seManda("app.promesa", pilaDe(["logica/comun.js:5:6"]))},${seManda("app.promesa", pilaDe(["chrome-extension://abc/x.js:1:1"]))},${seManda("app.promesa", undefined)},${seManda("app.promesa", conCodigo("permission-denied"))},${seManda("app.promesa", "texto")}`,
          },
          { excepcion: "true,false,false,false", promesa: "true,false,false,true,false" }
        ),
      },
      {
        // El cargador dice qué archivo no ha llegado. Solo vale con `app.cargar`, y solo si es de la app.
        nombre: "Al cargar la app, el lugar es el archivo que ha fallado, si es uno de los suyos",
        ejecutar: () => {
          const con = (codigo, archivo) => (prepararAviso(codigo, falso({ archivo }), {}, ENTORNO) || {}).lugar || "";
          return comparar({ suyo: con("app.cargar", "ui/menu/generando.jsx"), otro: con("app.cargar", "ui/82,4.jsx"), otroCodigo: con("datos.cargar", "ui/menu/generando.jsx") }, { suyo: "ui/menu/generando.jsx", otro: "", otroCodigo: "" });
        },
      },
      {
        // Quitar solo el nombre no vale: el aviso de la pesada lo lleva, y el del período, al no llevarlo, se señalaría solo. Con
        // todos los códigos del motor y con los dos tipos de error que llegan (un motivo y un error del servidor).
        nombre: "El período: si falla una de sus operaciones no sale ningún aviso, ni sin nombre; la lista es la del motor",
        ejecutar: () => {
          const delMotor = Object.keys(CODIGOS).filter((c) => c.startsWith("motor."));
          const salen = (operacion) => delMotor.flatMap((c) => ["lanza", falso({ code: "permission-denied" })].map((e) => prepararAviso(c, e, { operacion }, ENTORNO))).filter(Boolean).length;
          return comparar(
            { lista: [...OPERACIONES_SIN_AVISO].sort().join(","), motor: Object.keys(OPERACIONES_PERIODO).filter((n) => REGISTRO.operacion(n)).sort().join(","), periodo: OPERACIONES_SIN_AVISO.map(salen).join(","), pesada: salen("ponerPesada") === delMotor.length * 2 },
            { lista: "activarPeriodo,borrarPeriodo,importarPeriodo,ponerDiaPeriodo,quitarDiaPeriodo", motor: "activarPeriodo,borrarPeriodo,importarPeriodo,ponerDiaPeriodo,quitarDiaPeriodo", periodo: "0,0,0,0,0", pesada: true }
          );
        },
      },
      {
        nombre: "La operación: solo si es una de las del motor y solo en los códigos del motor",
        ejecutar: () => {
          const op = (codigo, operacion) => (prepararAviso(codigo, undefined, { operacion }, ENTORNO) || {}).operacion || "";
          return comparar({ buena: op("motor.apartado", "ponerPesada"), inventada: op("motor.apartado", "toString"), otra: op("datos.cargar", "ponerPesada"), objeto: op("motor.apartado", { ponerPesada: 1 }) }, { buena: "ponerPesada", inventada: "", otra: "", objeto: "" });
        },
      },
      {
        // 23 de diciembre de 2026, 10:59:53 de aquí, pasado a UTC con la hora de este aparato. Lo que no tiene la forma, vacío.
        nombre: "La publicación: document.lastModified, de hora local a UTC y con segundos",
        ejecutar: () => comparar(
          {
            local: publicacionDe("12/23/2026 10:59:53"), forma: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(publicacionDe("12/23/2026 10:59:53")), deVerdad: publicacionDe(document.lastModified) !== "",
            otra: publicacionDe("2026-12-23 10:59"), nada: publicacionDe(undefined), sobra: publicacionDe("x12/23/2026 10:59:53") + publicacionDe("12/23/2026 10:59:53x"),
          },
          { local: new Date(2026, 11, 23, 10, 59, 53).toISOString().slice(0, 19) + "Z", forma: true, deVerdad: true, otra: "", nada: "", sobra: "" }
        ),
      },
      {
        nombre: "El navegador y el sistema: de la lista y con la versión mayor, nunca el texto entero",
        ejecutar: () => {
          const W = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
          const A = "Mozilla/5.0 (Linux; Android 15; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko)";
          const I = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
          const ver = (ua, tactil = 0) => `${navegadorDe(ua)}|${sistemaDe(ua, tactil)}`;
          return comparar(
            {
              ...Object.fromEntries(Object.entries(AGENTES).map(([k, ua]) => [k, ver(ua)])),
              windows: ver(W), edge: ver(W + " Edg/143.0.0.0"), opera: ver(W + " OPR/120.0.0.0"), samsung: ver(A + " SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36"),
              instalada: ver(I + " Mobile/15E148"), chromeEnIphone: ver(I + " CriOS/143.0.0.0 Mobile/15E148 Safari/604.1"), dentroDeOtra: ver(I + " Mobile/15E148 Instagram 400.0"),
              ipad: ver(AGENTES.safari, 5), macConUnPunto: ver(AGENTES.safari, 1), versionRara: ver(W.replace("143", "1434")), raro: ver("curl/8"), nada: ver(undefined),
            },
            {
              chrome: "chrome 159|linux", firefox: "firefox 159|linux", safari: "safari 27|mac", "safari en iPhone": "safari 27|ios",
              windows: "chrome 143|windows", edge: "edge 143|windows", opera: "otro|windows", samsung: "samsung 29|android",
              instalada: "safari|ios", chromeEnIphone: "chrome 143|ios", dentroDeOtra: "otro|ios", ipad: "safari 27|ios", macConUnPunto: "safari 27|mac", versionRara: "chrome|windows", raro: "otro|otro", nada: "otro|otro",
            }
          );
        },
      },
      {
        // Que los acepte la función lo mira functions/pruebas-funciones/errores.test.js con sus patrones de verdad.
        nombre: "Las listas: sin repetidos, «otra» y el código desconocido dentro, y las previstas de cada código son causas que existen",
        ejecutar: () => {
          const repetidas = CAUSAS.filter((c, i) => CAUSAS.indexOf(c) !== i);
          const sueltas = Object.values(CODIGOS).flatMap((r) => r.previstas || []).filter((c) => !CAUSAS.includes(c));
          return comparar({ repetidas: repetidas.join(","), sueltas: sueltas.join(","), otra: CAUSAS.includes(CAUSA_DESCONOCIDA), desconocido: CODIGO_DESCONOCIDO in CODIGOS }, { repetidas: "", sueltas: "", otra: true, desconocido: true });
        },
      },
    ],
  };
}

function grupoVisita() {
  // Un registro con todo a la vista: lo enviado y lo enseñado, en orden, y la red a mano.
  function montar(opciones = {}) {
    const m = { enviados: [], ensenados: [], enLinea: true };
    const r = crearRegistroErrores({
      entorno: () => ({ ...ENTORNO, enLinea: m.enLinea }), enviar: (a) => { m.enviados.push(a.codigo); }, ensenar: (a) => m.ensenados.push(a.codigo), ...opciones,
    });
    return Object.assign(m, r);
  }
  return {
    grupo: "Registro de errores: una visita (R18)",
    casos: [
      {
        // Lo mismo dos veces, una; otro lugar u otra operación, otra vez. El mismo error por dos sitios, el primero.
        nombre: "Cada código con su lugar y su operación, una vez; y un mismo error que pasa por dos sitios, solo en el primero",
        ejecutar: () => {
          const m = montar();
          m.registrar("motor.suscriptor", pilaDe(["logica/comun.js:5:6"]));
          m.registrar("motor.suscriptor", pilaDe(["logica/comun.js:5:6"], { name: "TypeError" }));
          m.registrar("motor.suscriptor", pilaDe(["logica/comun.js:7:6"]));
          m.registrar("motor.apartado", "lanza", { operacion: "ponerPesada" });
          m.registrar("motor.apartado", "vieja", { operacion: "ponerPesada" });
          m.registrar("motor.apartado", "vieja", { operacion: "quitarPesada" });
          const e = new Error("x");
          m.registrar("datos.cargar", e);
          m.registrar("motor.arrancar", e);
          return comparar({ enviados: m.enviados.join(",") }, { enviados: "motor.suscriptor,motor.suscriptor,motor.apartado,motor.apartado,datos.cargar" });
        },
      },
      {
        // 15 lugares distintos: salen 10. Los que se callan (sin lugar) no gastan de esos 10.
        nombre: "Como mucho 10 avisos por visita, y los que no se mandan no cuentan",
        ejecutar: () => {
          const m = montar();
          for (let i = 0; i < 20; i++) m.registrar("app.excepcion", pilaDe(["chrome-extension://abc/x.js:1:1"]));
          for (let i = 1; i <= 15; i++) m.registrar("app.excepcion", pilaDe([`logica/comun.js:${i}:1`]));
          return comparar({ tope: AVISOS_POR_VISITA, enviados: m.enviados.length }, { tope: 10, enviados: 10 });
        },
      },
      {
        nombre: "Sin conexión, los avisos esperan en memoria y salen una vez al volver la red",
        ejecutar: () => {
          const m = montar();
          m.enLinea = false;
          m.registrar("motor.apartado", "lanza");
          m.registrar("datos.cargar", new Error("x")); // de los que se callan sin conexión
          const antes = m.enviados.join(",");
          m.enLinea = true;
          m.alVolverLaRed();
          m.alVolverLaRed();
          return comparar({ antes, despues: m.enviados.join(",") }, { antes: "", despues: "motor.apartado" });
        },
      },
      {
        // El orden importa: las pruebas de la app son un navegador automático en localhost, y leen la línea.
        nombre: "En localhost se enseña y no se envía, también con un navegador automático; en la web, uno automático no manda nada",
        ejecutar: () => {
          const ver = (o) => {
            const m = montar(o);
            m.registrar("prueba.manual");
            return `${m.enviados.length}/${m.ensenados.length}`;
          };
          return comparar(
            { web: ver({}), local: ver({ local: true }), pruebas: ver({ local: true, automatico: true }), robot: ver({ automatico: true }) },
            { web: "1/0", local: "0/1", pruebas: "0/1", robot: "0/0" }
          );
        },
      },
      {
        // Nada de esto puede salir hacia quien llama: un envío que falla (al momento o después), un entorno roto, un error que
        // lanza al mirarlo. Y siempre devuelve undefined.
        nombre: "No lanza nunca y no devuelve nada, falle lo que falle; un envío fallido se abandona sin reintentar",
        ejecutar: async () => {
          let intentos = 0;
          const sueltas = [];
          const oir = (ev) => { sueltas.push(ev.reason); ev.preventDefault(); };
          window.addEventListener("unhandledrejection", oir);
          const casos = [
            montar({ enviar: () => { intentos++; throw new Error("a"); } }),
            montar({ enviar: () => { intentos++; return Promise.reject(new Error("b")); } }),
            montar({ entorno: () => { throw new Error("c"); } }),
          ];
          const trampa = {};
          Object.defineProperty(trampa, "stack", { get() { throw new Error("d"); } });
          const devueltos = casos.flatMap((m) => [m.registrar("prueba.manual", new Error("x")), m.registrar("prueba.manual", new Error("x")), m.registrar("app.excepcion", trampa), m.registrar(undefined, null, null)]);
          await new Promise((r) => { setTimeout(r, 20); });
          window.removeEventListener("unhandledrejection", oir);
          // Por cada registro que envía: «prueba.manual» una vez y el código desconocido otra = 2 × 2.
          return comparar({ devueltos: devueltos.every((x) => x === undefined), intentos, sueltas: sueltas.length }, { devueltos: true, intentos: 4, sueltas: 0 });
        },
      },
    ],
  };
}

function grupoMotor() {
  const D = "2026-12-20";
  const conCola = (A, ops) => A.almacen.vista("x").setItem(claveCola(UID), JSON.stringify({ version: 1, ops }));
  return {
    grupo: "Registro de errores: lo que cuenta el motor (R18)",
    casos: [
      {
        // Al abrir: una que lanza y una de hace 401 días (más vieja que la poda). Después, una que el servidor rechaza.
        nombre: "Un cambio apartado se cuenta con su motivo (o el código del servidor) y su operación, venga de la cola o del rechazo",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          conCola(A, [
            { id: "v1", op: "quitarDia", args: { fecha: D }, creada: T0 - 401 * 24 * 60 * MIN, claves: [DIARIO], estado: "pendiente" },
            { id: "v2", op: "lanzar", args: {}, creada: T0 - 2, claves: [DIARIO], estado: "pendiente" },
          ]);
          const a = await abrir(m, A);
          await m.avanzar(1500);
          const alAbrir = a.errores.slice().sort().join(",");
          nube.rechazar = (clave) => (clave === LISTA ? "permission-denied" : null);
          a.motor.hacer("crearCosa", { cosa: { id: "c1", nombre: "82,4" } });
          await m.avanzar(10000);
          return comparar({ alAbrir, rechazo: a.errores.slice(2).join(",") }, { alAbrir: "motor.apartado|lanza|lanzar,motor.apartado|vieja|quitarDia", rechazo: "motor.apartado|permission-denied|crearCosa" });
        },
      },
      {
        // El servidor ha cambiado y a este aparato aún no le ha llegado (las fotos, retenidas): aquí el cambio va bien, y al
        // enviarlo, sobre lo del servidor, no. Dos a la vez, para que cada uno se cuente con su operación. Después, el otro
        // documento pasa a no ser JSON.
        nombre: "Un cambio que falla al aplicarlo sobre lo del servidor se cuenta con su operación; un documento ilegible al enviar, también",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          const a = await abrir(m, A);
          a.motor.hacer("crearCosa", { cosa: { id: "c0", nombre: "arroz" } });
          await m.avanzar(10000);
          A.retenerFotos = true;
          nube.escribirACiegas(LISTA, JSON.stringify({ version: 1, cosas: "no es una lista" }));
          a.motor.hacer("crearCosa", { cosa: { id: "c1", nombre: "pan" } });
          a.motor.hacer("editarCosa", { id: "c0", cambios: { nombre: "arroz integral" } });
          await m.avanzar(10000);
          const apartados = a.errores.slice().sort().join(",");
          const n = a.errores.length;
          nube.escribirACiegas(DIARIO, "{roto");
          a.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          await m.avanzar(1500);
          return comparar(
            { apartados, alEnviar: a.errores.slice(n).map((e) => e.split("|")[0]).join(","), sigueEnLaCola: a.motor.estado().pendientes },
            { apartados: "motor.apartado|lanza|crearCosa,motor.apartado|lanza|editarCosa", alEnviar: "motor.ilegible", sigueEnLaCola: 1 }
          );
        },
      },
      {
        nombre: "Una operación que falla al hacerla, un suscriptor que falla y una directa que no se puede hacer también se cuentan",
        ejecutar: async () => {
          const m = crearMundo();
          const a = await abrir(m, crearAparato(m, crearNube(m)));
          a.motor.hacer("lanzar", {});
          a.motor.suscribir(DIARIO, () => { throw new Error("pantalla"); });
          a.motor.suscribirEstado(() => { throw new Error("cabecera"); });
          a.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          const directa = await resultadoDe(a.motor.directa("ponerDia", {}));
          const antes = [...new Set(a.errores)].sort().join(","); // el orden entre ellos da igual
          a.motor.cerrar();
          const n = a.errores.length;
          await resultadoDe(a.motor.directa("ponerDia", {}));
          return comparar(
            { antes, directa: directa.includes("no es una operación directa"), cerrado: a.errores.length - n },
            { antes: "motor.directa|ponerDia no es una operación directa: va por la cola (hacer)|ponerDia,motor.operacion|lanza|lanzar,motor.suscriptor|cabecera|,motor.suscriptor|pantalla|", directa: true, cerrado: 0 }
          );
        },
      },
      {
        // Desaparece un documento y Authentication dice que la cuenta sigue. A la primera no se cuenta (podría estarse eliminando);
        // un minuto después, a la segunda, sí; y más tarde no se repite.
        nombre: "Un documento perdido se cuenta a la segunda vez que la cuenta «existe», y una sola vez",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          nube.escribirACiegas(DIARIO, JSON.stringify({ version: 1, dias: { [D]: 1 } }));
          const a = await abrir(m, crearAparato(m, nube), { comprobarCuenta: async () => "existe" });
          nube.borrarTodo();
          const pasos = [];
          for (const ms of [1000, 58000, 5 * MIN]) {
            await m.avanzar(ms);
            pasos.push(a.errores.filter((e) => e.startsWith("motor.documentoPerdido")).length);
          }
          // El primero, enseguida; a los 59 s aún no ha pasado el minuto; a los 6 minutos, contado una vez.
          return comparar({ eliminada: a.motor.estado().cuentaEliminada, pasos: pasos.join(",") }, { eliminada: true, pasos: "0,0,1" });
        },
      },
      {
        // La cola escrita con basura se guarda aparte; un documento del servidor que no es JSON no se puede leer.
        nombre: "Una cola que no se puede leer y un documento del servidor ilegible se cuentan",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          A.almacen.vista("x").setItem(claveCola(UID), "{roto");
          nube.escribirACiegas(DIARIO, "{roto");
          const a = A.pestana();
          a.motor.iniciar();
          await m.avanzar(1000);
          const codigos = [...new Set(a.errores.map((e) => e.split("|")[0]))].sort().join(",");
          return comparar({ codigos }, { codigos: "motor.colaLocal,motor.ilegible" });
        },
      },
      {
        // Un mes antiguo no se escucha: se lee una vez, y la pantalla solo dice que falta.
        nombre: "Un mes antiguo que no se puede leer se cuenta, aunque la pantalla solo diga que falta",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const MES = "rueda-de-platos:entreno-2026-03-v1";
          nube.escribirACiegas(MES, "{roto");
          const a = await abrir(m, crearAparato(m, nube), { registro: REGISTRO }, []);
          const leido = await resultadoDe(a.motor.leer([MES]));
          return comparar({ leido, codigos: a.errores.map((e) => e.split("|")[0]).join(","), consola: a.consola.filter((l) => l.includes(MES)).length }, { leido: "ilegible", codigos: "motor.ilegible", consola: 1 });
        },
      },
      {
        // «Cerrar sesión» con la carga a medias: la app sigue montada unos segundos y ve fallar lo que había pedido.
        nombre: "Cerrar la sesión con una carga a medias, o pedir algo después, no se manda con ningún código",
        ejecutar: async () => {
          const m = crearMundo();
          const A = crearAparato(m, crearNube(m));
          A.retenerFotos = true;
          const a = A.pestana();
          a.motor.iniciar();
          const errorDe = (p) => p.then(() => null, (e) => e);
          const aMedias = errorDe(a.motor.cargar(DIARIO));
          await m.avanzar(100);
          a.motor.cerrar();
          const errores = [await aMedias, await errorDe(a.motor.cargar(DIARIO)), await errorDe(a.motor.leer([DIARIO])), await errorDe(a.motor.directa("ponerDia", {}))];
          return comparar(
            { fallan: errores.filter(Boolean).length, mandados: Object.keys(CODIGOS).filter((c) => errores.some((e) => seManda(c, e))).join(","), delMotor: a.errores.length },
            { fallan: 4, mandados: "", delMotor: 0 }
          );
        },
      },
      {
        // En aparatos distintos: `localStorage` sin sitio (al escribir la cola, y al quedarse el cambio solo en la memoria); las
        // reglas que no dejan escuchar una clave; y 121 cambios por minuto durante tres minutos.
        nombre: "La cola que no cabe, una escucha rechazada y un ritmo anormal se cuentan, cada uno con su código",
        ejecutar: async () => {
          const unicos = (p) => [...new Set(p.errores)].sort().join(",");
          const m = crearMundo();
          const lleno = await abrir(m, crearAparato(m, crearNube(m), { cuota: 0 }));
          lleno.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          await m.avanzar(100);

          const nube = crearNube(m);
          const original = nube.paraAparato;
          nube.paraAparato = (ap) => {
            const n = original(ap);
            return {
              ...n,
              escuchar(clave, alFoto, alError) {
                if (clave !== LISTA) return n.escuchar(clave, alFoto, alError);
                m.programar(() => alError(Object.assign(new Error("Firestore"), { code: "permission-denied" })), 0);
                return () => {};
              },
            };
          };
          const sorda = await abrir(m, crearAparato(m, nube), {}, [DIARIO]);

          const loca = await abrir(m, crearAparato(m, crearNube(m)));
          for (let minuto = 0; minuto < 3; minuto++) {
            if (minuto) await m.avanzar(MIN);
            for (let i = 0; i < 121; i++) loca.motor.hacer("ponerDia", { fecha: D, valor: i });
          }
          return comparar(
            { llena: unicos(lleno), sorda: unicos(sorda), loca: loca.errores.join(",") },
            { llena: "motor.colaLocal|QuotaExceededError|,motor.colaLocal||", sorda: "motor.escuchar|permission-denied|", loca: "motor.parado||" }
          );
        },
      },
      {
        // Lo previsto no se cuenta: una sesión normal, y otra que se queda sin conexión y la recupera (lo que diga entonces, la
        // regla de «sin conexión» del registro lo calla).
        nombre: "Una sesión normal no cuenta nada, y con un corte de red no se mandaría nada",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          const mandaria = [];
          const p = A.pestana();
          p.errores.push = (linea) => {
            const [codigo, code] = linea.split("|");
            if (prepararAviso(codigo, falso({ code }), {}, ENTORNO)) mandaria.push(linea);
          };
          p.motor.iniciar();
          await m.avanzar(0);
          await p.motor.cargar(DIARIO);
          p.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          await m.avanzar(1500);
          A.desconectar();
          p.motor.hacer("ponerDia", { fecha: D, valor: 2 });
          await m.avanzar(5 * MIN);
          A.conectar();
          await m.avanzar(MIN);
          return comparar({ mandaria: mandaria.join(","), nube: nube.doc(DIARIO).dias[D] }, { mandaria: "", nube: 2 });
        },
      },
    ],
  };
}
