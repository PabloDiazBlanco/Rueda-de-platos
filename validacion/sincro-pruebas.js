// Casos de prueba del motor de sincronización entre aparatos (R4, subtarea S1a). Diseño:
// local/auditoria-2026-11/13-r4-diseno-sincronizacion.md (§5 y §5.13); resumen: documentacion/sincronizacion.md.
// Los importa validacion/tests.js (al final de la lista de grupos). No forma parte de la app.
//
// Hay dos clases de casos:
// - **lógica pura** (sellos, reloj del motor, operaciones, cola): entradas pequeñas con el resultado calculado a mano;
// - **el motor entero contra una nube falsa**: una imitación en memoria de lo que hace Firestore con
//   `users/{uid}/keys/` (transacciones que chocan y se repiten, respuestas perdidas, fotos de la caché sin conexión, fotos
//   que llegan antes o después de que se resuelva la promesa, versiones mayores, cuenta eliminada) y uno o dos «aparatos»
//   con su `localStorage`, sus cerrojos (`navigator.locks`) y su reloj, que puede ir adelantado. El tiempo es virtual
//   (`mundo.avanzar(ms)`): los temporizadores del motor se ejecutan en orden sin esperar de verdad, así que los casos son
//   deterministas. La nube va envuelta en el `protegerVersiones` de verdad (logica/versiones.js), como en la app.
//
// Las operaciones de los casos son de prueba (un «diario» con un valor por día, una «lista» de cosas con campos, una
// «suma» que acumula), escritas con las mismas reglas que las de verdad (§5.1): deterministas, idempotentes, con sellos,
// y «crear» distinto de «editar». Las claves de prueba no existen en la app; para las versiones se usa una clave real.
// Los valores esperados se han calculado a mano a partir de las reglas del diseño, antes de ejecutar los casos.

import {
  normalizarSello, compararSellos, selloEfectivo, selloDe, gana, conSello, podarSellos, selloMaximo, observar,
  siguienteCreada, iguales, congelar, TOPE_FUTURO_MS, PODA_MS,
} from "sincro-sellos";
import {
  APLICADA, HECHA, DESCARTADA, crearRegistro, aplicarOperacion, aplicarGrupo, vistaDe, confirmadasQueSalen, ordenar,
} from "sincro-operaciones";
import {
  leerCola, anadir, marcar, grupos, esperaEntreEnvios, ritmoAnormal, debeRepender, cabeEnPresupuesto, pestanaDeClave,
  claveCola, claveColaPestana, claveColaIlegible, reanudarApartadas, esErrorPermanente, PRESUPUESTO_COLA,
  VENTANA_CONFIRMADA_MS, cubre, resumenParaCabecera, esperaAntesDeReintentarCarga, ESPERAS_CARGA_MS, cargarConReintentos,
} from "sincro-cola";
import { crearMotor } from "sincro-motor";
import { protegerVersiones, VERSIONES, exigirVersionConocida } from "versiones";
import { CLAVES_CUERPO, OPERACIONES_CUERPO, CLAVE_DIARIO, CLAVE_FAVORITOS } from "cuerpo-diario";

// ---------- Utilidades ----------

// Compara solo las claves presentes en `esperado`, con ===, como `comparar` de tests.js (no se importa de allí para
// no hacer un ciclo entre los dos archivos).
function comparar(actual, esperado) {
  const diffs = [];
  for (const k of Object.keys(esperado)) {
    if (actual[k] !== esperado[k]) diffs.push(`${k}: esperado ${JSON.stringify(esperado[k])}, obtenido ${JSON.stringify(actual[k])}`);
  }
  return { ok: diffs.length === 0, diffs };
}
const json = (x) => JSON.stringify(x === undefined ? null : x);
// Hora de partida de todos los escenarios: 19-nov-2026, 08:00 UTC.
const T0 = Date.UTC(2026, 10, 19, 8, 0, 0);
const MIN = 60 * 1000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;
const UID = "u1";

// Vacía las tareas pendientes de verdad (promesas y lo que encadenen) sin esperar al temporizador del navegador.
function tarea() {
  return new Promise((resolver) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => resolver();
    c.port2.postMessage(0);
  });
}
async function vaciar() {
  for (let i = 0; i < 4; i++) await tarea();
}

// ---------- El mundo: reloj y temporizadores virtuales ----------
function crearMundo() {
  let ahora = T0;
  let orden = 0;
  const temporizadores = [];
  const mundo = {
    ahora: () => ahora,
    programar(fn, ms) {
      const t = { cuando: ahora + Math.max(0, ms || 0), orden: orden++, fn, vivo: true };
      temporizadores.push(t);
      return () => {
        t.vivo = false;
      };
    },
    // Avanza `ms` de tiempo virtual, ejecutando en orden los temporizadores que vencen y dejando correr las promesas
    // entre uno y otro.
    async avanzar(ms = 0) {
      const fin = ahora + ms;
      for (let vueltas = 0; ; vueltas++) {
        if (vueltas > 20000) throw new Error("Demasiados temporizadores seguidos: ¿un bucle?");
        await vaciar();
        let siguiente = null;
        for (const t of temporizadores) if (t.vivo && t.cuando <= fin && (!siguiente || t.cuando < siguiente.cuando || (t.cuando === siguiente.cuando && t.orden < siguiente.orden))) siguiente = t;
        if (!siguiente) break;
        siguiente.vivo = false;
        temporizadores.splice(temporizadores.indexOf(siguiente), 1);
        ahora = Math.max(ahora, siguiente.cuando);
        siguiente.fn();
      }
      ahora = fin;
      await vaciar();
    },
  };
  return mundo;
}

// ---------- La nube falsa ----------
// Un error con el código de Firestore.
function errorFirestore(code) {
  const e = new Error(`Firestore: ${code}`);
  e.code = code;
  e.name = "FirebaseError";
  return e;
}
// Los documentos de una cuenta (`clave → { texto }`) y quién los escucha. Con ganchos para los casos difíciles:
// - `alLeer({ aparato, claves, intento })` (async): entre la lectura y la escritura de una transacción (para que otro
//   aparato escriba en medio y la transacción tenga que repetirse);
// - `rechazar(clave, texto)`: un código de error permanente si el servidor no acepta esa escritura (reglas, tamaño);
// - `perderRespuesta`: "repetir" (la escritura llega pero la respuesta no, y el SDK repite la transacción, como hace
//   Firestore con un fallo pasajero) o "fallar" (llega, pero al motor le llega el error); se gasta en una transacción;
// - `fotoAntes`: la foto de lo escrito llega antes de que se resuelva la transacción.
function crearNube(mundo) {
  const docs = new Map();
  const oyentes = new Set();
  const nube = {
    escrituras: [],
    llamadas: 0,
    horas: [], // la hora (virtual) de cada transacción
    conflictos: 0,
    alLeer: null,
    rechazarLectura: null, // (aparato) => código de error al leer (App Check, la sesión...), o null
    trasEscribir: null, // ({ aparato }) => algo que pasa entre escribir y resolver la transacción
    rechazar: null,
    perderRespuesta: null,
    fotoAntes: false,
    texto: (clave) => (docs.has(clave) ? docs.get(clave).texto : null),
    escuchasActivas: (aparato) => [...oyentes].filter((o) => o.aparato === aparato).length,
    doc: (clave) => (docs.has(clave) ? JSON.parse(docs.get(clave).texto) : null),
    // Lo que escribe una copia de la app anterior al motor (o la consola): el documento entero, a ciegas.
    escribirACiegas(clave, texto) {
      escribir(clave, texto);
    },
    // La cuenta se elimina (en otro aparato): `users/{uid}` entero.
    borrarTodo() {
      for (const clave of [...docs.keys()]) {
        docs.delete(clave);
        avisarCambio(clave);
      }
    },
  };
  function escribir(clave, texto) {
    docs.set(clave, { texto });
    avisarCambio(clave);
  }
  function fotoDe(clave) {
    const d = docs.get(clave);
    return { existe: !!d, texto: d ? d.texto : null, delServidor: true };
  }
  function avisarCambio(clave) {
    for (const o of oyentes) if (o.clave === clave) entregar(o, nube.fotoAntesAhora);
  }
  function entregar(o, yaMismo = false) {
    if (!o.aparato.enLinea) return; // sin conexión no llega nada hasta reconectar
    const foto = fotoDe(o.clave);
    o.cache = foto;
    o.aparato.encolarFoto(o, foto, yaMismo);
  }
  nube.alDesconectar = (aparato) => {
    for (const o of oyentes) if (o.aparato === aparato) aparato.encolarFoto(o, { ...(o.cache || { existe: false, texto: null }), delServidor: false });
  };
  nube.alConectar = (aparato) => {
    for (const o of oyentes) if (o.aparato === aparato) entregar(o);
  };
  nube.paraAparato = (aparato) => ({
    async get(clave) {
      await Promise.resolve();
      if (!aparato.enLinea) throw errorFirestore("unavailable");
      const t = nube.texto(clave);
      return t === null ? null : { key: clave, value: t, shared: false };
    },
    async set(clave, valor) {
      escribir(clave, valor);
      return { key: clave, value: valor, shared: false };
    },
    async delete(clave) {
      docs.delete(clave);
      avisarCambio(clave);
      return { key: clave, deleted: true, shared: false };
    },
    async transaccion(claves, fn) {
      nube.llamadas++;
      nube.horas.push(mundo.ahora());
      for (let intento = 1; intento <= 5; intento++) {
        await Promise.resolve();
        if (!aparato.enLinea) throw errorFirestore("unavailable");
        const rechazo = nube.rechazarLectura && nube.rechazarLectura(aparato);
        if (rechazo) {
          // Como makeFirestoreStorage: un error al leer va marcado con `alLeer`.
          const e = errorFirestore(rechazo);
          e.alLeer = true;
          throw e;
        }
        const leidas = claves.map((k) => docs.get(k));
        const leidos = {};
        claves.forEach((k, i) => {
          leidos[k] = leidas[i] ? leidas[i].texto : null;
        });
        if (nube.alLeer) await nube.alLeer({ aparato, claves, intento });
        const res = fn(leidos); // si lanza, la transacción falla sin repetirse (como en el SDK)
        if (claves.some((k, i) => docs.get(k) !== leidas[i])) {
          nube.conflictos++;
          continue;
        }
        if (!aparato.enLinea) throw errorFirestore("unavailable");
        const { escribir: aEscribir = {}, ...resto } = res || {};
        for (const [k, t] of Object.entries(aEscribir)) {
          const codigo = nube.rechazar && nube.rechazar(k, t);
          if (codigo) throw errorFirestore(codigo);
        }
        nube.fotoAntesAhora = nube.fotoAntes;
        for (const [k, t] of Object.entries(aEscribir)) {
          nube.escrituras.push({ aparato: aparato.nombre, clave: k });
          escribir(k, t);
        }
        if (nube.trasEscribir) nube.trasEscribir({ aparato });
        nube.fotoAntesAhora = false;
        const perder = nube.perderRespuesta;
        if (perder) nube.perderRespuesta = null;
        if (perder === "repetir") continue;
        if (perder === "fallar") throw errorFirestore("unavailable");
        return resto;
      }
      throw errorFirestore("aborted");
    },
    escuchar(clave, alFoto, alError) {
      const o = { aparato, clave, alFoto, alError, cache: null, vivo: true };
      oyentes.add(o);
      if (aparato.enLinea) entregar(o);
      else aparato.encolarFoto(o, { existe: false, texto: null, delServidor: false });
      return () => {
        o.vivo = false;
        oyentes.delete(o);
      };
    },
  });
  return nube;
}

// ---------- Aparatos y pestañas ----------
// `localStorage` de mentira de un aparato (lo comparten sus pestañas), con cuota y el evento `storage`, que llega a las
// demás pestañas al cabo de `retrasoEventos` ms. Con `falla = true`, toda escritura lanza (lleno, Safari en privado).
function crearAlmacenLocal(mundo, { cuota = 5000000 } = {}) {
  const d = new Map();
  const almacen = {
    d,
    falla: false,
    retrasoEventos: 0,
    oyentes: new Set(), // { pestana, fn }
    usado: () => [...d].reduce((n, [k, v]) => n + k.length + v.length, 0),
    vista(pestana) {
      const avisar = (clave) => {
        for (const o of almacen.oyentes) if (o.pestana !== pestana) mundo.programar(() => o.fn(clave), almacen.retrasoEventos);
      };
      return {
        getItem: (k) => (d.has(k) ? d.get(k) : null),
        setItem(k, v) {
          if (almacen.falla) throw new Error("QuotaExceededError");
          const texto = String(v);
          const antes = d.has(k) ? k.length + d.get(k).length : 0;
          if (almacen.usado() - antes + k.length + texto.length > cuota) throw new Error("QuotaExceededError");
          d.set(k, texto);
          avisar(k);
        },
        removeItem(k) {
          if (!d.has(k)) return;
          d.delete(k);
          avisar(k);
        },
        claves: () => [...d.keys()],
      };
    },
  };
  return almacen;
}
// `navigator.locks` de mentira, compartido por las pestañas de un aparato: un cerrojo por nombre, en fila, y
// `ifAvailable` que no espera.
function crearCerrojos() {
  const colas = new Map();
  return {
    request(nombre, opciones, fn) {
      if (typeof opciones === "function") {
        fn = opciones;
        opciones = {};
      }
      if (!colas.has(nombre)) colas.set(nombre, { ocupado: false, espera: [] });
      const c = colas.get(nombre);
      if (opciones && opciones.ifAvailable && c.ocupado) return Promise.resolve().then(() => fn(null));
      return new Promise((resolver, rechazar) => {
        const correr = () => {
          c.ocupado = true;
          Promise.resolve()
            .then(() => fn({ name: nombre }))
            .then(resolver, rechazar)
            .finally(() => {
              c.ocupado = false;
              const siguiente = c.espera.shift();
              if (siguiente) siguiente();
            });
        };
        if (!c.ocupado) correr();
        else c.espera.push(correr);
      });
    },
  };
}
function crearAparato(mundo, nube, { nombre = "a", desfase = 0, conCerrojos = true, cuota } = {}) {
  const almacen = crearAlmacenLocal(mundo, { cuota });
  const cerrojos = conCerrojos ? crearCerrojos() : null;
  const pendientes = new Map(); // oyente → foto (solo la última: Firestore entrega el estado más reciente)
  const primeras = new Map(); //   oyente → su primera foto, apartada (`apartarPrimeras`)
  const aparato = {
    nombre,
    desfase,
    enLinea: true,
    retenerFotos: false,
    // Con `apartarPrimeras`, la primera foto de cada escucha nueva se aparta, tal como era al abrirla, hasta
    // `entregarPrimeras()`. Es lo que puede hacer Firestore: el servidor toma esa foto al abrir la escucha, y la escucha y
    // las transacciones van por conexiones distintas, así que una transacción de esta misma pestaña puede escribir y
    // resolverse antes de que llegue la foto, que dice lo de antes de escribir («no existe»). Lo que llega después a esa
    // escucha va detrás, como siempre (con `retenerFotos`, se retiene).
    apartarPrimeras: false,
    almacen,
    cerrojos,
    pestanas: [],
    encolarFoto(o, foto, yaMismo) {
      if (aparato.apartarPrimeras && !o.primeraVista) {
        o.primeraVista = true;
        primeras.set(o, foto);
        return;
      }
      o.primeraVista = true;
      if (yaMismo && !aparato.retenerFotos) {
        if (o.vivo) o.alFoto(foto);
        return;
      }
      pendientes.set(o, foto);
      if (!aparato.retenerFotos) mundo.programar(() => aparato.entregarFotos(), 0);
    },
    entregarFotos() {
      const lista = [...pendientes];
      pendientes.clear();
      for (const [o, foto] of lista) if (o.vivo) o.alFoto(foto);
    },
    // Solo las retenidas de una clave (S3: las fotos de dos documentos escritos a la vez pueden llegar por separado).
    entregarFotosDe(clave) {
      for (const [o, foto] of [...pendientes]) {
        if (o.clave !== clave) continue;
        pendientes.delete(o);
        if (o.vivo) o.alFoto(foto);
      }
    },
    soltarFotos() {
      aparato.retenerFotos = false;
      aparato.entregarFotos();
    },
    // Las primeras fotos apartadas, viejas (las de cuando se abrió cada escucha), antes que lo retenido.
    entregarPrimeras() {
      aparato.apartarPrimeras = false;
      const lista = [...primeras];
      primeras.clear();
      for (const [o, foto] of lista) if (o.vivo) o.alFoto(foto);
    },
    desconectar() {
      aparato.enLinea = false;
      nube.alDesconectar(aparato);
    },
    conectar() {
      aparato.enLinea = true;
      nube.alConectar(aparato);
      aparato.pestanas.forEach((p) => p.volver());
    },
    // Una pestaña con su motor (sin iniciar). `ids`: prefijo de los ids de sus operaciones (deciden los empates).
    // `versionConocida` (opcional, R4 · S5b): la versión que conoce esta pestaña de cada clave, para hacer de copia de antes de una
    // subida de versión (la de `protegerVersiones`, que por defecto es la de VERSIONES).
    pestana({ registro = registroDePrueba(), ids = nombre, idPestana = "t" + (aparato.pestanas.length + 1), comprobarCuenta = null, versionConocida = null } = {}) {
      const volver = new Set();
      const ocultar = new Set();
      let n = 0;
      const consola = [];
      const avisos = [];
      const errores = []; // lo que el motor da al registro de errores (R18): «codigo|motivo o código del error|operación»
      const bloqueos = [];
      const vistaAlmacen = almacen.vista(idPestana);
      const entorno = {
        ahora: () => mundo.ahora() + aparato.desfase,
        programar: (fn, ms) => mundo.programar(fn, ms),
        almacenLocal: vistaAlmacen,
        cerrojos,
        alCambiarAlmacen: (fn) => {
          const o = { pestana: idPestana, fn };
          almacen.oyentes.add(o);
          return () => almacen.oyentes.delete(o);
        },
        alOcultar: (fn) => {
          ocultar.add(fn);
          return () => ocultar.delete(fn);
        },
        alVolver: (fn) => {
          volver.add(fn);
          return () => volver.delete(fn);
        },
        consola: { warn: (...args) => consola.push(args.map(String).join(" ")) },
        idPestana,
        aleatorio: () => `${ids}${String(++n).padStart(3, "0")}`,
      };
      const almacenNube = protegerVersiones(nube.paraAparato(aparato), (info) => bloqueos.push(info), versionConocida ? { versionConocida } : undefined);
      const motor = crearMotor({ uid: UID, nube: almacenNube, registro, entorno, comprobarCuenta, alAviso: (a) => avisos.push(a),
        alError: (codigo, e, { operacion } = {}) => errores.push([codigo, typeof e === "string" ? e : (e && (e.motivo || e.code || e.message)) || "", operacion || ""].join("|")) });
      const p = {
        motor,
        nube: almacenNube,
        consola,
        avisos,
        errores,
        bloqueos,
        almacenLocal: vistaAlmacen,
        volver: () => [...volver].forEach((f) => f()),
        ocultar: () => [...ocultar].forEach((f) => f()),
        cola: () => leerCola(vistaAlmacen.getItem(claveCola(UID))).cola,
      };
      aparato.pestanas.push(p);
      return p;
    },
  };
  return aparato;
}

// ---------- Las claves y operaciones de prueba ----------
const DIARIO = "prueba:diario";
const LISTA = "prueba:lista";
const SUMA = "prueba:suma";
const REAL = "rueda-de-platos:cuerpo-diario-v1"; // una clave de verdad, para las versiones (R12)
const migrarPrueba = (g) => ({ version: 1, ...g });

// «pon» con sello: `dias.<fecha>` vale `valor` si la operación es más nueva que el último cambio de ese día.
function ponerEnDias(clave) {
  return (e, a, ctx) => {
    const d = e[clave];
    const ruta = `dias.${a.fecha}`;
    if (!gana(ctx, d, ruta)) return { resultado: HECHA };
    const base = d || { version: 1, dias: {} };
    return { resultado: APLICADA, estados: { [clave]: conSello({ ...base, dias: { ...(base.dias || {}), [a.fecha]: a.valor } }, ruta, ctx) } };
  };
}
const OPERACIONES_PRUEBA = {
  ponerDia: { claves: () => [DIARIO], datos: (a) => [`${DIARIO}|dias.${a.fecha}`], aplicar: ponerEnDias(DIARIO) },
  quitarDia: {
    claves: () => [DIARIO],
    datos: (a) => [`${DIARIO}|dias.${a.fecha}`],
    aplicar(e, a, ctx) {
      const d = e[DIARIO];
      const ruta = `dias.${a.fecha}`;
      if (!d || !d.dias || !(a.fecha in d.dias) || !gana(ctx, d, ruta)) return { resultado: HECHA };
      const { [a.fecha]: fuera, ...resto } = d.dias;
      return { resultado: APLICADA, estados: { [DIARIO]: conSello({ ...d, dias: resto }, ruta, ctx) } };
    },
  },
  // «crear»: no hace nada si el id ya existe o si un cambio más nuevo lo quitó.
  crearCosa: {
    claves: () => [LISTA],
    aplicar(e, a, ctx) {
      const l = e[LISTA];
      const ruta = `cosas.${a.cosa.id}`;
      if ((l && (l.cosas || []).some((c) => c.id === a.cosa.id)) || !gana(ctx, l, ruta)) return { resultado: HECHA };
      const base = l || { version: 1, cosas: [] };
      return { resultado: APLICADA, estados: { [LISTA]: conSello({ ...base, cosas: [...(base.cosas || []), a.cosa] }, ruta, ctx) } };
    },
  },
  // «editar»: solo los campos cambiados, cada uno con su sello; descartada si la cosa ya no existe (D-R4-2).
  editarCosa: {
    claves: () => [LISTA],
    datos: (a) => Object.keys(a.cambios).map((c) => `${LISTA}|cosas.${a.id}.${c}`),
    aplicar(e, a, ctx) {
      const l = e[LISTA];
      const i = l ? (l.cosas || []).findIndex((c) => c.id === a.id) : -1;
      if (i < 0) return { resultado: DESCARTADA };
      let doc = l;
      let cosa = l.cosas[i];
      let cambia = false;
      for (const [campo, valor] of Object.entries(a.cambios)) {
        const ruta = `cosas.${a.id}.${campo}`;
        if (!gana(ctx, doc, ruta)) continue;
        cosa = { ...cosa, [campo]: valor };
        doc = conSello(doc, ruta, ctx);
        cambia = true;
      }
      if (!cambia) return { resultado: HECHA };
      const cosas = [...l.cosas];
      cosas[i] = cosa;
      return { resultado: APLICADA, estados: { [LISTA]: { ...doc, cosas } } };
    },
  },
  quitarCosa: {
    claves: () => [LISTA],
    aplicar(e, a, ctx) {
      const l = e[LISTA];
      const ruta = `cosas.${a.id}`;
      if (!l || !(l.cosas || []).some((c) => c.id === a.id) || !gana(ctx, l, ruta)) return { resultado: HECHA };
      return { resultado: APLICADA, estados: { [LISTA]: conSello({ ...l, cosas: l.cosas.filter((c) => c.id !== a.id) }, ruta, ctx) } };
    },
  },
  // Una que **suma** (como añadir arroz a la despensa): lleva su id en `_aplicadas` para no sumar dos veces.
  sumar: {
    claves: () => [SUMA],
    aplicar(e, a, ctx) {
      const s = e[SUMA] || { version: 1, total: 0, _aplicadas: [] };
      const ap = s._aplicadas || [];
      if (ap.includes(ctx.id)) return { resultado: HECHA };
      return { resultado: APLICADA, estados: { [SUMA]: { ...s, total: (s.total || 0) + a.cantidad, _aplicadas: [...ap, ctx.id].slice(-300) } } };
    },
  },
  // Toca dos claves a la vez (un día del diario y una cosa de la lista): va en el grupo de las dos.
  apuntarAmbos: {
    claves: () => [DIARIO, LISTA],
    aplicar(e, a, ctx) {
      const r1 = OPERACIONES_PRUEBA.ponerDia.aplicar(e, a, ctx);
      const r2 = OPERACIONES_PRUEBA.crearCosa.aplicar(e, a, ctx);
      const estados = { ...(r1.estados || {}), ...(r2.estados || {}) };
      return { resultado: Object.keys(estados).length ? APLICADA : HECHA, estados };
    },
  },
  // Lanza siempre (un fallo del código).
  lanzar: { claves: () => [DIARIO], aplicar() { throw new Error("fallo a propósito"); } },
  // Intenta cambiar lo que recibe en vez de devolver una copia.
  mutar: { claves: () => [DIARIO], aplicar(e) { e[DIARIO].dias.x = 1; return { resultado: APLICADA, estados: {} }; } },
  // Devuelve un documento de una clave que no ha declarado.
  colarse: { claves: () => [DIARIO], aplicar() { return { resultado: APLICADA, estados: { [LISTA]: { version: 1, cosas: [] } } }; } },
  // En la clave de verdad, para las versiones.
  ponerReal: { claves: () => [REAL], aplicar: ponerEnDias(REAL) },
};
function registroDePrueba({ sin = [] } = {}) {
  const operaciones = {};
  for (const [nombre, def] of Object.entries(OPERACIONES_PRUEBA)) if (!sin.includes(nombre)) operaciones[nombre] = def;
  return crearRegistro({
    claves: {
      [DIARIO]: { migrar: migrarPrueba },
      [LISTA]: { migrar: migrarPrueba },
      [SUMA]: { migrar: migrarPrueba },
      [REAL]: { migrar: (g) => { exigirVersionConocida(g, VERSIONES.cuerpoDiario, REAL); return { version: 1, ...g }; } },
    },
    operaciones,
  });
}
const REG = registroDePrueba();
// Una entrada de cola para los casos de lógica pura.
const entrada = (id, op, args, creada, extra = {}) => congelar({ id, op, args, creada, claves: REG.clavesDe({ op, args }) || [], estado: "pendiente", ...extra });
const docDiario = (dias, sellos) => congelar({ version: 1, dias, ...(sellos ? { _sellos: sellos } : {}) });

// Abre una pestaña, la inicia y espera a que carguen sus claves (las que se pidan).
async function abrir(mundo, aparato, opciones = {}, claves = [DIARIO, LISTA, SUMA]) {
  const p = aparato.pestana(opciones);
  p.motor.iniciar();
  await mundo.avanzar(0);
  for (const c of claves) await p.motor.cargar(c);
  return p;
}
// Los días con las claves en orden (el orden de llegada de dos aparatos no tiene por qué ser el mismo).
const ordenado = (o) => Object.fromEntries(Object.keys(o || {}).sort().map((k) => [k, o[k]]));
const dias = (p) => {
  const v = p.motor.valor(DIARIO);
  return v ? json(ordenado(v.dias)) : null;
};
const diasNube = (nube) => {
  const d = nube.doc(DIARIO);
  return d ? json(ordenado(d.dias)) : null;
};
const estadosCola = (p) => p.cola().ops.map((e) => `${e.op}:${e.estado}`).join(",");
const escriturasDe = (nube, clave) => nube.escrituras.filter((x) => !clave || x.clave === clave).length;
async function resultadoDe(promesa) {
  try {
    await promesa;
    return "ok";
  } catch (e) {
    if (e && e.versionMayor) return "versionMayor";
    if (e && e.sinConexion) return "sinConexion";
    if (e && e.ilegible) return "ilegible";
    if (e && e.cuentaEliminada) return "cuentaEliminada";
    return String((e && e.message) || e);
  }
}

// ---------- Grupos ----------

export function gruposSincronizacion() {
  return [
    grupoSellos(), grupoOperaciones(), grupoCola(), grupoMotorUnAparato(), grupoMotorDosAparatos(), grupoMotorPestanas(), grupoMotorCuenta(),
    grupoCuerpoOperaciones(), grupoCuerpoDosAparatos(), grupoLoQueSeVe(),
  ];
}

function grupoSellos() {
  return {
    grupo: "Sincronización (R4): sellos y reloj del motor",
    casos: [
      {
        nombre: "Sellos: orden por hora y, si empatan, por id; un número suelto vale con id vacío; lo que no es sello vale «hora 0»",
        ejecutar: () => comparar(
          {
            antesPorId: compararSellos([5, "a"], [5, "b"]), despuesPorHora: compararSellos([6, ""], [5, "z"]), mismo: compararSellos([5, "a"], [5, "a"]),
            numero: json(normalizarSello(7)), texto: json(normalizarSello("x")), sinId: json(normalizarSello([9])),
            deDoc: json(selloDe({ _sellos: { "dias.x": [3, "q"] } }, "dias.x")), sinSellos: json(selloDe({}, "dias.x")),
          },
          { antesPorId: -1, despuesPorHora: 1, mismo: 0, numero: "[7,\"\"]", texto: "[0,\"\"]", sinId: "[9,\"\"]", deDoc: "[3,\"q\"]", sinSellos: "[0,\"\"]" }
        ),
      },
      {
        // 25 h por delante de la hora del aparato: no cuenta (hora 0); 23 h, sí.
        nombre: "Tope de 24 h al comparar: un sello más de 24 h por delante cuenta como «hora 0»",
        ejecutar: () => comparar(
          {
            lejos: json(selloEfectivo([T0 + 25 * HORA, "x"], T0)), cerca: selloEfectivo([T0 + 23 * HORA, "x"], T0)[0] === T0 + 23 * HORA,
            justo: selloEfectivo([T0 + TOPE_FUTURO_MS, "x"], T0)[0] === T0 + TOPE_FUTURO_MS,
            ganaAlLejano: gana({ id: "b", creada: T0, ahora: T0 }, { _sellos: { r: [T0 + 3 * DIA, "a"] } }, "r"),
            noGanaAlCercano: gana({ id: "b", creada: T0, ahora: T0 }, { _sellos: { r: [T0 + 1 * HORA, "a"] } }, "r"),
          },
          { lejos: "[0,\"\"]", cerca: true, justo: true, ganaAlLejano: true, noGanaAlCercano: false }
        ),
      },
      {
        // La misma operación otra vez (mismo sello) no gana: es lo que hace que repetirla no cambie nada.
        nombre: "gana y conSello: más nueva gana; la misma repetida y una más vieja, no; conSello no toca el resto ni lo que recibe",
        ejecutar: () => {
          const ctx = { id: "m", creada: T0, ahora: T0 };
          const doc = congelar({ version: 1, dias: { a: 1 }, _sellos: { otra: [1, "z"] } });
          const sellado = conSello(doc, "dias.a", ctx);
          return comparar(
            {
              sinSello: gana(ctx, doc, "dias.a"), misma: gana(ctx, sellado, "dias.a"),
              vieja: gana({ id: "z", creada: T0 - 1, ahora: T0 }, sellado, "dias.a"), nueva: gana({ id: "a", creada: T0 + 1, ahora: T0 }, sellado, "dias.a"),
              mismaHoraIdMayor: gana({ id: "n", creada: T0, ahora: T0 }, sellado, "dias.a"),
              sellos: json(sellado._sellos), resto: json(sellado.dias), original: json(doc._sellos), deNull: json(conSello(null, "r", ctx)),
            },
            {
              sinSello: true, misma: false, vieja: false, nueva: true, mismaHoraIdMayor: true,
              sellos: json({ otra: [1, "z"], "dias.a": [T0, "m"] }), resto: "{\"a\":1}", original: "{\"otra\":[1,\"z\"]}", deNull: json({ _sellos: { r: [T0, "m"] } }),
            }
          );
        },
      },
      {
        // R3-M3: 10 min adelantado se adopta (+1 ms); 3 días por delante no se adopta; lo visto no baja.
        nombre: "Reloj del motor: la mayor entre la hora del aparato y lo visto + 1 ms; lo de más de 24 h por delante no se adopta",
        ejecutar: () => comparar(
          {
            sinVisto: siguienteCreada(T0, 0) - T0, conVistoAdelantado: siguienteCreada(T0, T0 + 10 * MIN) - T0, conVistoAtrasado: siguienteCreada(T0, T0 - 5) - T0,
            adopta23h: observar(0, T0 + 23 * HORA, T0) - T0, noAdopta3d: observar(0, T0 + 3 * DIA, T0), noBaja: observar(T0 + 5, T0 + 1, T0) - T0,
            maxDeDoc: selloMaximo({ _sellos: { a: [T0 + 2, "x"], b: [T0 + 3 * DIA, "y"], c: 7 } }, T0) - T0,
          },
          { sinVisto: 0, conVistoAdelantado: 10 * MIN + 1, conVistoAtrasado: 0, adopta23h: 23 * HORA, noAdopta3d: 0, noBaja: 5, maxDeDoc: 2 }
        ),
      },
      {
        // 401 días: fuera; 399: se queda; uno mal formado: fuera. Sin nada que podar, el mismo objeto.
        nombre: "Poda: los sellos de más de 400 días (y los mal formados) se quitan al escribir; sin nada que podar, el mismo documento",
        ejecutar: () => {
          const doc = { version: 1, _sellos: { viejo: [T0 - 401 * DIA, "a"], joven: [T0 - 399 * DIA, "b"], malo: "x" } };
          const limpio = { version: 1, _sellos: { joven: [T0 - 399 * DIA, "b"] } };
          return comparar(
            { quedan: Object.keys(podarSellos(doc, T0)._sellos).join(","), mismo: podarSellos(limpio, T0) === limpio, sinSellos: podarSellos({ a: 1 }, T0).a, poda: PODA_MS === 400 * DIA },
            { quedan: "joven", mismo: true, sinSellos: 1, poda: true }
          );
        },
      },
      {
        nombre: "iguales: en los objetos no importa el orden de los campos; en las listas, sí; lo indefinido no cuenta",
        ejecutar: () => comparar(
          {
            orden: iguales({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 }), lista: iguales([1, 2], [2, 1]), indefinido: iguales({ a: 1, b: undefined }, { a: 1 }),
            distinto: iguales({ a: 1 }, { a: "1" }), nulos: iguales(null, null), nuloObjeto: iguales(null, {}),
          },
          { orden: true, lista: false, indefinido: true, distinto: false, nulos: true, nuloObjeto: false }
        ),
      },
    ],
  };
}

function grupoOperaciones() {
  const D = "2026-11-19";
  return {
    grupo: "Sincronización (R4): operaciones (aplicada, hecha en silencio, descartada)",
    casos: [
      {
        // Sobre nada: crea el diario (aplicada). La misma entrada otra vez: hecha (respuesta perdida). Editar una cosa
        // que no existe: descartada (D-R4-2). Quitar una que ya no está: hecha (R3-M4: sin aviso falso).
        nombre: "Los tres resultados: aplicada; repetida, hecha; editar lo que no existe, descartada; quitar lo que ya no está, hecha",
        ejecutar: () => {
          const e1 = entrada("a1", "ponerDia", { fecha: D, valor: 80.2 }, T0);
          const r1 = aplicarOperacion(REG, e1, { [DIARIO]: null }, T0);
          const r2 = aplicarOperacion(REG, e1, r1.estados, T0);
          const lista = congelar({ version: 1, cosas: [{ id: "c1", nombre: "Arroz" }] });
          const r3 = aplicarOperacion(REG, entrada("a2", "editarCosa", { id: "c9", cambios: { kcal: 1 } }, T0), { [LISTA]: lista }, T0);
          const r4 = aplicarOperacion(REG, entrada("a3", "quitarCosa", { id: "c9" }, T0), { [LISTA]: lista }, T0);
          return comparar(
            {
              r1: r1.resultado, dias: json(r1.estados[DIARIO].dias), sello: json(r1.estados[DIARIO]._sellos[`dias.${D}`]),
              r2: r2.resultado, mismoObjeto: r2.estados === r1.estados, r3: r3.resultado, r4: r4.resultado, congelado: Object.isFrozen(r1.estados[DIARIO].dias),
            },
            { r1: APLICADA, dias: json({ [D]: 80.2 }), sello: json([T0, "a1"]), r2: HECHA, mismoObjeto: true, r3: DESCARTADA, r4: HECHA, congelado: true }
          );
        },
      },
      {
        // §5.3: la de las 7:00 (80,2) llega después de la de las 8:00 (80,5): queda 80,5, en los dos órdenes.
        nombre: "Sellos: gana el cambio hecho más tarde aunque llegue antes; los dos órdenes dan exactamente lo mismo",
        ejecutar: () => {
          const a7 = entrada("a1", "ponerDia", { fecha: D, valor: 80.2 }, T0 - HORA);
          const b8 = entrada("b1", "ponerDia", { fecha: D, valor: 80.5 }, T0);
          const uno = aplicarOperacion(REG, a7, aplicarOperacion(REG, b8, { [DIARIO]: null }, T0).estados, T0);
          const otro = aplicarOperacion(REG, b8, aplicarOperacion(REG, a7, { [DIARIO]: null }, T0).estados, T0);
          return comparar(
            { primero: uno.resultado, valor: uno.estados[DIARIO].dias[D], igual: iguales(uno.estados, otro.estados), segundo: otro.resultado },
            { primero: HECHA, valor: 80.5, igual: true, segundo: APLICADA }
          );
        },
      },
      {
        // Mismo milisegundo, dos aparatos: el desempate por id da lo mismo en los dos órdenes ("b1" > "a1").
        nombre: "Empate en el mismo milisegundo: decide el id de la operación, igual en los dos órdenes",
        ejecutar: () => {
          const a = entrada("a1", "ponerDia", { fecha: D, valor: "A" }, T0);
          const b = entrada("b1", "ponerDia", { fecha: D, valor: "B" }, T0);
          const ab = aplicarOperacion(REG, b, aplicarOperacion(REG, a, { [DIARIO]: null }, T0).estados, T0).estados;
          const ba = aplicarOperacion(REG, a, aplicarOperacion(REG, b, { [DIARIO]: null }, T0).estados, T0).estados;
          return comparar({ ab: ab[DIARIO].dias[D], ba: ba[DIARIO].dias[D], igual: iguales(ab, ba) }, { ab: "B", ba: "B", igual: true });
        },
      },
      {
        // Determinista: la misma entrada sobre el mismo estado da lo mismo; idempotente: dos veces = una.
        nombre: "Deterministas e idempotentes: la misma entrada da siempre lo mismo, y aplicarla dos veces es como una",
        ejecutar: () => {
          const base = { [LISTA]: congelar({ version: 1, cosas: [{ id: "c1", nombre: "Arroz", kcal: 100 }] }) };
          const e = entrada("a1", "editarCosa", { id: "c1", cambios: { kcal: 120 } }, T0);
          const una = aplicarOperacion(REG, e, base, T0).estados;
          const otra = aplicarOperacion(REG, e, base, T0).estados;
          const dos = aplicarOperacion(REG, e, una, T0).estados;
          const s = aplicarOperacion(REG, entrada("a2", "sumar", { cantidad: 500 }, T0), { [SUMA]: null }, T0).estados;
          const s2 = aplicarOperacion(REG, entrada("a2", "sumar", { cantidad: 500 }, T0), s, T0).estados;
          return comparar(
            { determinista: iguales(una, otra), idempotente: dos === una, kcal: una[LISTA].cosas[0].kcal, suma: s2[SUMA].total, mismaSuma: s2 === s },
            { determinista: true, idempotente: true, kcal: 120, suma: 500, mismaSuma: true }
          );
        },
      },
      {
        // Editar solo lo cambiado: el portátil cambia kcal (hecho a las 7:00) y el móvil el nombre (8:00): se quedan las
        // dos cosas. Si los dos cambian kcal, gana el de las 8:00 y el nombre del portátil (más nuevo) se queda.
        nombre: "Editar lleva solo lo cambiado, campo a campo: dos aparatos que cambian campos distintos no se pisan",
        ejecutar: () => {
          const base = { [LISTA]: congelar({ version: 1, cosas: [{ id: "c1", nombre: "Arroz", kcal: 100 }] }) };
          const movil = entrada("b1", "editarCosa", { id: "c1", cambios: { nombre: "Arroz integral" } }, T0);
          const portatil = entrada("a1", "editarCosa", { id: "c1", cambios: { kcal: 120 } }, T0 - HORA);
          const fin = aplicarOperacion(REG, portatil, aplicarOperacion(REG, movil, base, T0).estados, T0).estados;
          const movil2 = entrada("b2", "editarCosa", { id: "c1", cambios: { kcal: 150 } }, T0);
          const portatil2 = entrada("a2", "editarCosa", { id: "c1", cambios: { kcal: 120, nombre: "Basmati" } }, T0 - HORA);
          const r2 = aplicarOperacion(REG, portatil2, aplicarOperacion(REG, movil2, base, T0).estados, T0);
          return comparar(
            { cosa: json(fin[LISTA].cosas[0]), cosa2: json(r2.estados[LISTA].cosas[0]), resultado2: r2.resultado },
            { cosa: json({ id: "c1", nombre: "Arroz integral", kcal: 120 }), cosa2: json({ id: "c1", nombre: "Basmati", kcal: 150 }), resultado2: APLICADA }
          );
        },
      },
      {
        // 401 días: vieja. Una que no conoce: desconocida. Una que lanza, que cambia lo que recibe (congelado) o que toca
        // una clave que no ha declarado: lanza. Sin la clave cargada: faltan.
        nombre: "Apartadas: vieja (más de 400 días), desconocida, que lanza, que cambia lo que recibe, que toca otra clave; sin cargar, «faltan»",
        ejecutar: () => {
          const base = { [DIARIO]: docDiario({ a: 1 }), [LISTA]: null };
          const r = (e, est = base) => aplicarOperacion(REG, e, est, T0);
          return comparar(
            {
              vieja: r(entrada("x1", "ponerDia", { fecha: D, valor: 1 }, T0 - 401 * DIA)).apartar,
              joven: r(entrada("x2", "ponerDia", { fecha: D, valor: 1 }, T0 - 399 * DIA)).resultado,
              desconocida: r({ id: "x3", op: "deOtraVersion", args: {}, creada: T0 }).apartar,
              lanza: r(entrada("x4", "lanzar", {}, T0)).apartar, mutar: r(entrada("x5", "mutar", {}, T0)).apartar,
              colarse: r(entrada("x6", "colarse", {}, T0)).apartar, intacto: base[DIARIO].dias.x,
              faltan: r(entrada("x7", "ponerDia", { fecha: D, valor: 1 }, T0), { [LISTA]: null }).faltan,
              malFormada: r({ id: "x8", op: "ponerDia", args: { fecha: D }, creada: "ayer" }).apartar,
            },
            { vieja: "vieja", joven: APLICADA, desconocida: "desconocida", lanza: "lanza", mutar: "lanza", colarse: "lanza", intacto: undefined, faltan: true, malFormada: "malFormada" }
          );
        },
      },
      {
        // Dentro de la transacción: solo se escribe lo que cambia (la lista no), con los sellos viejos podados; una que
        // lanza se aparta y las de detrás siguen.
        nombre: "aplicarGrupo: escribe solo las claves que cambian, poda los sellos viejos y aparta la que lanza sin frenar a las demás",
        ejecutar: () => {
          const leidos = {
            [DIARIO]: JSON.stringify({ version: 1, dias: { v: 1 }, _sellos: { viejo: [T0 - 500 * DIA, "z"], "dias.v": [T0 - HORA, "z"] } }),
            [LISTA]: JSON.stringify({ version: 1, cosas: [] }),
          };
          const entradas = [entrada("a1", "lanzar", {}, T0), entrada("a2", "ponerDia", { fecha: D, valor: 7 }, T0 + 1), entrada("a3", "quitarCosa", { id: "c9" }, T0 + 2)];
          const r = aplicarGrupo({ registro: REG, leidos, claves: [DIARIO, LISTA], entradas, ahora: T0 });
          const escrito = JSON.parse(r.escribir[DIARIO]);
          return comparar(
            {
              claves: Object.keys(r.escribir).join(","), dias: json(escrito.dias), sellos: Object.keys(escrito._sellos).sort().join(","),
              resultados: json(r.resultados), apartar: r.apartar.map((a) => `${a.id}:${a.motivo}`).join(","), existentes: r.existentes.join(","),
              vistoMax: r.vistoMax === T0 - HORA,
            },
            {
              claves: DIARIO, dias: json({ v: 1, [D]: 7 }), sellos: `dias.${D},dias.v`, resultados: json({ a2: APLICADA, a3: HECHA }),
              apartar: "a1:lanza", existentes: `${DIARIO},${LISTA}`, vistoMax: true,
            }
          );
        },
      },
      {
        // Una clave que existía y ya no existe: cuenta eliminada, no «empezar de cero». JSON roto: ilegible, nunca vacío.
        // Una versión mayor de una clave de verdad: el error de versiones (bloquea). En los tres casos no se escribe nada.
        nombre: "aplicarGrupo: si una clave que existía no existe, si el JSON está roto o si es de una versión mayor, lanza y no escribe nada",
        ejecutar: async () => {
          const e = [entrada("a1", "ponerDia", { fecha: D, valor: 1 }, T0)];
          const intentar = (fn) => resultadoDe(Promise.resolve().then(fn));
          return comparar(
            {
              eliminada: await intentar(() => aplicarGrupo({ registro: REG, leidos: { [DIARIO]: null }, claves: [DIARIO], entradas: e, ahora: T0, existian: new Set([DIARIO]) })),
              nueva: Object.keys(aplicarGrupo({ registro: REG, leidos: { [DIARIO]: null }, claves: [DIARIO], entradas: e, ahora: T0 }).escribir).join(","),
              ilegible: await intentar(() => aplicarGrupo({ registro: REG, leidos: { [DIARIO]: "{roto" }, claves: [DIARIO], entradas: e, ahora: T0 })),
              mayor: await intentar(() => aplicarGrupo({
                registro: REG, leidos: { [REAL]: JSON.stringify({ version: 3, dias: {} }) }, claves: [REAL],
                entradas: [entrada("a2", "ponerReal", { fecha: D, valor: 1 }, T0)], ahora: T0,
              })),
            },
            { eliminada: "cuentaEliminada", nueva: DIARIO, ilegible: "ilegible", mayor: "versionMayor" }
          );
        },
      },
      {
        // R3-M2. Confirmadas, en orden: crear c1 (C1) y editar su kcal (C2).
        // - Foto sin ninguna: las dos cambian algo → no sale ninguna (C2 se mira sobre C1 aplicada: si no, saldría antes
        //   de tiempo y la pantalla iría hacia atrás).
        // - Foto con C1: C1 ya no cambia nada → sale; C2 sigue.
        // - Foto con las dos: salen las dos.
        // - Foto con algo más nuevo en kcal (el otro aparato): C2 ya no cambia nada → sale (superada).
        // - Foto sin c1 (la borró el otro aparato): C2 se descarta → sale (lo que tocaba ya no existe).
        nombre: "Confirmadas: salen cuando aplicarlas sobre la foto del servidor ya no cambia nada (la contiene, superada o lo que tocaban ya no existe)",
        ejecutar: () => {
          const c1 = entrada("a1", "crearCosa", { cosa: { id: "c1", nombre: "Arroz", kcal: 100 } }, T0, { estado: "confirmada" });
          const c2 = entrada("a2", "editarCosa", { id: "c1", cambios: { kcal: 120 } }, T0 + 1, { estado: "confirmada" });
          const salen = (doc) => confirmadasQueSalen({ registro: REG, base: { [LISTA]: doc }, entradas: [c1, c2], ahora: T0 }).join(",");
          const conC1 = aplicarOperacion(REG, c1, { [LISTA]: null }, T0).estados[LISTA];
          const conLasDos = aplicarOperacion(REG, c2, { [LISTA]: conC1 }, T0).estados[LISTA];
          const superada = aplicarOperacion(REG, entrada("b1", "editarCosa", { id: "c1", cambios: { kcal: 150 } }, T0 + 5), { [LISTA]: conLasDos }, T0).estados[LISTA];
          const sinC1 = congelar({ ...conC1, cosas: [], _sellos: { ...conC1._sellos, "cosas.c1": [T0 + 9, "b2"] } });
          const vista = vistaDe({ registro: REG, base: { [LISTA]: null }, entradas: [c1, c2], ahora: T0 }).valores[LISTA].cosas[0].kcal;
          return comparar(
            { ninguna: salen(null), conC1: salen(conC1), conLasDos: salen(conLasDos), superada: salen(superada), borrada: salen(sinC1), vista },
            { ninguna: "", conC1: "a1", conLasDos: "a1,a2", superada: "a1,a2", borrada: "a1,a2", vista: 120 }
          );
        },
      },
      {
        nombre: "El orden de las operaciones es el de su `creada` (y su id si empatan)",
        ejecutar: () => comparar(
          { orden: ordenar([{ id: "b", creada: 2 }, { id: "c", creada: 1 }, { id: "a", creada: 2 }]).map((e) => e.id).join("") },
          { orden: "cab" }
        ),
      },
    ],
  };
}

function grupoCola() {
  return {
    grupo: "Sincronización (R4): la cola del aparato",
    casos: [
      {
        // Sin texto: vacía. Roto: ilegible. Versión 2: mayor (R12). Una sin id se quita; una sin nombre se aparta; un
        // estado raro es pendiente; lo desconocido se conserva; queda ordenada por `creada`.
        nombre: "leerCola: vacía, ilegible, de una versión mayor, entradas sin id o sin nombre, estado raro, campos desconocidos, orden",
        ejecutar: () => {
          const texto = JSON.stringify({
            version: 1, nuevo: "x",
            ops: [
              { id: "b", op: "ponerDia", args: {}, creada: 2, estado: "pendiente", extra: 1 },
              { op: "ponerDia", creada: 1 },
              { id: "c", args: {}, creada: 3, estado: "pendiente" },
              { id: "a", op: "ponerDia", args: {}, creada: 1, estado: "rarisimo" },
            ],
          });
          const r = leerCola(texto).cola;
          return comparar(
            {
              vacia: json(leerCola(null).cola), ilegible: leerCola("{roto").ilegible, mayor: json(leerCola("{\"version\":2,\"ops\":[]}").versionMayor),
              ids: r.ops.map((e) => e.id).join(""), estados: r.ops.map((e) => e.estado).join(","), motivo: r.ops[2].motivo, extra: r.ops[1].extra, nuevo: r.nuevo,
            },
            {
              vacia: json({ version: 1, ops: [] }), ilegible: true, mayor: json({ guardada: 2, conocida: 1 }),
              ids: "abc", estados: "pendiente,pendiente,apartada", motivo: "malFormada", extra: 1, nuevo: "x",
            }
          );
        },
      },
      {
        // editar {kcal} y luego {nombre}: no se compactan (se perdería kcal). {kcal} y luego {kcal, nombre}: la nueva cubre
        // a la vieja. Crear no se compacta nunca. Una confirmada no se compacta. La nueva lleva siempre su propio id.
        nombre: "Compactar: solo si la nueva cubre todos los datos de una pendiente; crear y las confirmadas, nunca",
        ejecutar: () => {
          const vacia = { version: 1, ops: [] };
          const e1 = entrada("e1", "editarCosa", { id: "c1", cambios: { kcal: 1 } }, 1);
          const e2 = entrada("e2", "editarCosa", { id: "c1", cambios: { nombre: "x" } }, 2);
          const e3 = entrada("e3", "editarCosa", { id: "c1", cambios: { kcal: 2, nombre: "y" } }, 3);
          const sinCompactar = anadir(anadir(vacia, e1, REG).cola, e2, REG).cola;
          const compactada = anadir(anadir(vacia, e1, REG).cola, e3, REG);
          const crear = anadir(anadir(vacia, entrada("k1", "crearCosa", { cosa: { id: "c2" } }, 1), REG).cola, entrada("k2", "crearCosa", { cosa: { id: "c2" } }, 2), REG).cola;
          const conConfirmada = anadir({ version: 1, ops: [{ ...e1, estado: "confirmada" }] }, e3, REG).cola;
          const dias = anadir(anadir(vacia, entrada("d1", "ponerDia", { fecha: "x", valor: 1 }, 1), REG).cola, entrada("d2", "quitarDia", { fecha: "x" }, 2), REG).cola;
          return comparar(
            {
              sinCompactar: sinCompactar.ops.map((e) => e.id).join(","), compactada: compactada.cola.ops.map((e) => e.id).join(","), quitadas: compactada.quitadas.join(","),
              crear: crear.ops.map((e) => e.id).join(","), conConfirmada: conConfirmada.ops.map((e) => e.id).join(","), dias: dias.ops.map((e) => e.id).join(","),
            },
            { sinCompactar: "e1,e2", compactada: "e3", quitadas: "e1", crear: "k1,k2", conConfirmada: "e1,e3", dias: "d2" }
          );
        },
      },
      {
        nombre: "marcar: confirmar (con hora), quitar, apartar solo pendientes, volver a pendiente; al abrir se reanudan las que lanzaban, las rechazadas y las desconocidas de antes, no las viejas",
        ejecutar: () => {
          const c = { version: 1, ops: [entrada("a", "ponerDia", {}, 1), entrada("b", "ponerDia", {}, 2), entrada("c", "ponerDia", {}, 3, { estado: "confirmada", confirmadaEn: 5 }), entrada("d", "ponerDia", {}, 4)] };
          const m = marcar(c, { confirmar: ["a"], quitar: ["b"], apartar: [{ id: "d", motivo: "lanza", error: "x" }, { id: "c", motivo: "lanza" }], repender: ["c"], ahora: 9 });
          const sinCambios = marcar(c, { confirmar: ["zz"], ahora: 9 });
          const apartadas = { version: 1, ops: [{ id: "u", estado: "apartada", motivo: "desconocida" }, { id: "v", estado: "apartada", motivo: "vieja" }, { id: "r", estado: "apartada", motivo: "rechazada" }, { id: "w", estado: "apartada", motivo: "lanza", error: "e" }] };
          return comparar(
            {
              estados: m.ops.map((e) => `${e.id}:${e.estado}`).join(","), confirmadaEn: m.ops[0].confirmadaEn, sinHora: m.ops[1].confirmadaEn, motivo: m.ops[2].motivo,
              mismo: sinCambios === c, reanudadas: reanudarApartadas(apartadas).ops.map((e) => `${e.id}:${e.estado}`).join(","), sinError: reanudarApartadas(apartadas).ops[3].error, enviadaEn: m.ops[0].enviadaEn,
            },
            { enviadaEn: 9, estados: "a:confirmada,c:pendiente,d:apartada", confirmadaEn: 9, sinHora: undefined, motivo: "lanza", mismo: true, reanudadas: "u:pendiente,v:apartada,r:pendiente,w:pendiente", sinError: undefined }
          );
        },
      },
      {
        // ponerDia (diario), crearCosa (lista), apuntarAmbos (las dos) y sumar (suma): diario y lista van juntos porque
        // apuntarAmbos los une; la suma, aparte.
        nombre: "Grupos de envío: las que comparten una clave van en el mismo grupo, en orden; las demás, aparte",
        ejecutar: () => {
          const es = [entrada("1", "ponerDia", { fecha: "x" }, 1), entrada("2", "crearCosa", { cosa: { id: "c" } }, 2), entrada("3", "sumar", { cantidad: 1 }, 3), entrada("4", "apuntarAmbos", { fecha: "y", cosa: { id: "d" } }, 4)];
          const gs = grupos(es, (e) => REG.clavesDe(e));
          return comparar(
            { n: gs.length, primero: `${gs[0].claves.join("+")}=${gs[0].entradas.map((e) => e.id).join("")}`, segundo: `${gs[1].claves.join("+")}=${gs[1].entradas.map((e) => e.id).join("")}` },
            { n: 2, primero: `${LISTA}+${DIARIO}=124`.split("=")[0].split("+").sort().join("+") + "=124", segundo: `${SUMA}=3` }
          );
        },
      },
      {
        // 9 envíos en el último minuto: 1 s; 10: 5 s; 30: 30 s. 40 hace 5 minutos: 30 s (están en los últimos 10). 30
        // repartidos entre hace 9 minutos y hace 105 s (ninguno en el último minuto): 30 s; con 29, 1 s. 40 hace 11
        // minutos: 1 s. Ritmo: 121, 121 y 121 en los tres últimos minutos → parar; 121, 121 y 120 → no.
        nombre: "Ritmo: espera entre envíos de una clave (1 s; 5 s con 10 en el último minuto; 30 s con 30 en los últimos 10) y parada solo ante más de 120 por minuto durante 3 minutos",
        ejecutar: () => {
          const veces = (n, desde) => Array.from({ length: n }, (_, i) => desde + i * 10);
          const t = 10 * MIN;
          const porMinuto = (a, b, c) => [...veces(a, t - MIN + 1), ...veces(b, t - 2 * MIN + 1), ...veces(c, t - 3 * MIN + 1)];
          const repartidos = (n) => Array.from({ length: n }, (_, i) => t - 9 * MIN + i * 15000);
          return comparar(
            {
              nueve: esperaEntreEnvios(veces(9, t - 30000), t), diez: esperaEntreEnvios(veces(10, t - 30000), t), treinta: esperaEntreEnvios(veces(30, t - 30000), t),
              cincoMinutos: esperaEntreEnvios(veces(40, t - 5 * MIN), t), repartidos: esperaEntreEnvios(repartidos(30), t),
              veintinueve: esperaEntreEnvios(repartidos(29), t), once: esperaEntreEnvios(veces(40, t - 11 * MIN), t), parar: ritmoAnormal(porMinuto(121, 121, 121), t), noParar: ritmoAnormal(porMinuto(121, 121, 120), t),
            },
            { nueve: 1000, diez: 5000, treinta: 30000, cincoMinutos: 30000, repartidos: 30000, veintinueve: 1000, once: 1000, parar: true, noParar: false }
          );
        },
      },
      {
        nombre: "Volver a pendiente: solo confirmadas, pasada la ventana y con una foto llegada después de confirmarse",
        ejecutar: () => {
          const c = { estado: "confirmada", confirmadaEn: T0 };
          return comparar(
            {
              dentro: debeRepender(c, T0 + VENTANA_CONFIRMADA_MS - 1, true), fuera: debeRepender(c, T0 + VENTANA_CONFIRMADA_MS, true),
              sinFoto: debeRepender(c, T0 + VENTANA_CONFIRMADA_MS, false), pendiente: debeRepender({ estado: "pendiente", confirmadaEn: T0 }, T0 + DIA, true),
              ventana: VENTANA_CONFIRMADA_MS,
            },
            { dentro: false, fuera: true, sinFoto: false, pendiente: false, ventana: 3 * MIN }
          );
        },
      },
      {
        nombre: "Nombres de la cola (acaban en el uid), presupuesto de 1 MB y errores que el servidor no va a aceptar nunca",
        ejecutar: () => comparar(
          {
            cola: claveCola("u9"), pestana: claveColaPestana("t1", "u9"), ilegible: claveColaIlegible("u9"),
            dePestana: pestanaDeClave("fooddraft:pendientes:t1:u9", "u9"), principal: pestanaDeClave("fooddraft:pendientes:u9", "u9"), otraCuenta: pestanaDeClave("fooddraft:pendientes:t1:u8", "u9"),
            cabe: cabeEnPresupuesto("x".repeat(PRESUPUESTO_COLA)), noCabe: cabeEnPresupuesto("x".repeat(PRESUPUESTO_COLA + 1)),
            permiso: esErrorPermanente({ code: "permission-denied" }), tamano: esErrorPermanente({ code: "invalid-argument" }), red: esErrorPermanente({ code: "unavailable" }), sinCodigo: esErrorPermanente(new Error("x")),
          },
          {
            cola: "fooddraft:pendientes:u9", pestana: "fooddraft:pendientes:t1:u9", ilegible: "fooddraft:pendientes-ilegible:u9",
            dePestana: "t1", principal: null, otraCuenta: null, cabe: true, noCabe: false, permiso: true, tamano: true, red: false, sinCodigo: false,
          }
        ),
      },
      {
        // esperaAntesDeReintentarCarga (logica/sincro-cola.js): la carga inicial se vuelve a pedir sola al cabo de 1, 2 y 4 s
        // (intentos 0, 1 y 2) solo si **todo** lo que ha fallado es de conexión y el navegador dice que hay red. De conexión:
        // `unavailable`, con o sin el prefijo `firestore/`, o `sinConexion` del motor aunque no traiga código. A la cuarta vuelta
        // (intentos 3), ya no: «Reintentar». Un solo fallo que no lo sea basta para no esperar, aunque los demás sí lo sean:
        // ilegible (aunque traiga `unavailable`), versión mayor, cuenta eliminada, `permission-denied`, la sesión cerrada (sin
        // código) o un `null`. Sin errores, sin lista, o con `intentos` que no es un entero de 0 a 2, tampoco.
        // Valores, por orden: 1000, 2000, 4000, null (intentos 3), null (sin red), null (con un ilegible), null (ilegible con
        // unavailable), null (versión mayor), null (cuenta eliminada), null (permiso), null (sesión cerrada), null ([]),
        // null (null), null (-1), null (1,5), 1000 (solo sinConexion), null ([null]).
        nombre: "Carga inicial: se reintenta sola (1, 2 y 4 s) solo si todo lo que falla es de conexión y hay red; luego «Reintentar»",
        ejecutar: () => {
          const red = { code: "unavailable", sinConexion: true };
          const r = [
            esperaAntesDeReintentarCarga([red], 0),
            esperaAntesDeReintentarCarga([red, { code: "unavailable" }], 1),
            esperaAntesDeReintentarCarga([{ code: "firestore/unavailable" }], 2),
            esperaAntesDeReintentarCarga([red], 3),
            esperaAntesDeReintentarCarga([red], 0, { enLinea: false }),
            esperaAntesDeReintentarCarga([red, { ilegible: true }], 0),
            esperaAntesDeReintentarCarga([{ code: "unavailable", ilegible: true }], 0),
            esperaAntesDeReintentarCarga([{ code: "unavailable", versionMayor: true }], 0),
            esperaAntesDeReintentarCarga([{ sinConexion: true, cuentaEliminada: true }], 0),
            esperaAntesDeReintentarCarga([red, { code: "permission-denied" }], 0),
            esperaAntesDeReintentarCarga([new Error("Sesión cerrada")], 0),
            esperaAntesDeReintentarCarga([], 0),
            esperaAntesDeReintentarCarga(null, 0),
            esperaAntesDeReintentarCarga([red], -1),
            esperaAntesDeReintentarCarga([red], 1.5),
            esperaAntesDeReintentarCarga([{ sinConexion: true }], 0),
            esperaAntesDeReintentarCarga([null], 0),
          ].map(String).join(",");
          return comparar(
            { r, esperas: ESPERAS_CARGA_MS.join(",") },
            { r: "1000,2000,4000,null,null,null,null,null,null,null,null,null,null,null,null,1000,null", esperas: "1000,2000,4000" }
          );
        },
      },
      {
        // cargarConReintentos (logica/sincro-cola.js), el bucle de useCargaInicial y de las firmas, con un reloj falso:
        // `esperar` apunta los ms y resuelve al momento. Cada cargador sigue un guion («ok», «red» = sin conexión, «roto» =
        // ilegible; el último se repite). Lo que sale: resultado | cargadores pedidos en cada vuelta | esperas | fallos que
        // ve alVuelta en cada vuelta («-» = ninguno) | avisos de alReintentar (fallos/total@ms).
        // A) 0 carga; 1 falla dos veces sin conexión y luego carga: vueltas 01·1·1 (solo lo que falló), esperas 1000,2000,
        //    alVuelta 1·1·-, avisos 1/2@1000 y 1/1@2000, y termina sin fallos.
        // B) siempre sin conexión: cuatro vueltas, esperas 1000,2000,4000 y termina con el fallo (después, «Reintentar»).
        // C) sin conexión + ilegible: una vuelta y sin esperas; termina con los dos fallos e ilegible.
        // D) sin red según el navegador: una vuelta y sin esperas.
        // E) la tanda deja de valer tras la primera carga: null, sin alVuelta ni esperas.
        // F) la espera se cancela: null tras una vuelta y una espera.
        // G) la tanda deja de valer durante la espera: null tras una vuelta y una espera.
        nombre: "Carga inicial: el bucle pide solo lo que falló, espera 1, 2 y 4 s, se rinde a tiempo y se para si la tanda deja de valer",
        ejecutar: async () => {
          const error = (x) => Object.assign(new Error(x), x === "red" ? { code: "unavailable", sinConexion: true } : { ilegible: true });
          async function probar(guion, { enLinea = true, cancelar = false, sigue = () => true } = {}) {
            const llamadas = guion.map(() => 0);
            const vueltas = [];
            const esperas = [];
            const alVueltas = [];
            const avisos = [];
            let n = 0;
            const r = await cargarConReintentos({
              indices: guion.map((_, i) => i),
              cargar: (indices) => {
                vueltas.push(indices.join(""));
                return Promise.allSettled(indices.map((i) => {
                  const x = guion[i][Math.min(llamadas[i]++, guion[i].length - 1)];
                  return x === "ok" ? Promise.resolve(i) : Promise.reject(error(x));
                }));
              },
              esperar: async (ms) => {
                esperas.push(ms);
                return !cancelar;
              },
              enLinea: () => enLinea,
              sigue: () => sigue(++n),
              alVuelta: ({ fallos }) => alVueltas.push(fallos.join("") || "-"),
              alReintentar: ({ fallos, total, ms }) => avisos.push(`${fallos}/${total}@${ms}`),
            });
            const fin = r ? `fallos:${r.fallos.join("")} ilegible:${r.ilegible}` : "null";
            return `${fin} | ${vueltas.join("·")} | ${esperas.join(",")} | ${alVueltas.join("·")} | ${avisos.join(",")}`;
          }
          return comparar(
            {
              a: await probar([["ok"], ["red", "red", "ok"]]),
              b: await probar([["red"]]),
              c: await probar([["red"], ["roto"]]),
              d: await probar([["red"]], { enLinea: false }),
              e: await probar([["red"]], { sigue: () => false }),
              f: await probar([["red"]], { cancelar: true }),
              g: await probar([["red"]], { sigue: (n) => n < 2 }),
            },
            {
              a: "fallos: ilegible:false | 01·1·1 | 1000,2000 | 1·1·- | 1/2@1000,1/1@2000",
              b: "fallos:0 ilegible:false | 0·0·0·0 | 1000,2000,4000 | 0·0·0·0 | 1/1@1000,1/1@2000,1/1@4000",
              c: "fallos:01 ilegible:true | 01 |  | 01 | ",
              d: "fallos:0 ilegible:false | 0 |  | 0 | ",
              e: "null | 0 |  |  | ",
              f: "null | 0 | 1000 | 0 | 1/1@1000",
              g: "null | 0 | 1000 | 0 | 1/1@1000",
            }
          );
        },
      },
    ],
  };
}

function grupoMotorUnAparato() {
  const D = "2026-11-19";
  return {
    grupo: "Sincronización (R4): el motor con la nube falsa (un aparato)",
    casos: [
      {
        // Se ve al momento, espera en la cola, sale ~1 s después en una transacción, queda confirmada hasta verse en la
        // foto y entonces sale de la cola.
        nombre: "Un cambio: se ve al momento, espera en la cola de localStorage, sale al cabo de ~1 s y sale de la cola al verse en la foto",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          A.retenerFotos = false;
          const a = await abrir(m, A);
          const r = a.motor.hacer("ponerDia", { fecha: D, valor: 80.2 });
          const visto = dias(a);
          await m.avanzar(0);
          const enCola = estadosCola(a);
          const antes = nube.llamadas;
          await m.avanzar(900);
          const a900 = nube.llamadas;
          A.retenerFotos = true;
          await m.avanzar(200);
          const trasEnviar = estadosCola(a);
          A.soltarFotos();
          await m.avanzar(0);
          const doc = nube.doc(DIARIO);
          return comparar(
            {
              resultado: r.resultado, visto, enCola, antes, a900, trasEnviar, alFinal: estadosCola(a), nube: json(doc.dias), sello: json(doc._sellos[`dias.${D}`]),
              guardada: a.almacenLocal.getItem(claveCola(UID)), estado: json(a.motor.estado()),
            },
            {
              resultado: APLICADA, visto: json({ [D]: 80.2 }), enCola: "ponerDia:pendiente", antes: 0, a900: 0, trasEnviar: "ponerDia:confirmada", alFinal: "",
              nube: json({ [D]: 80.2 }), sello: json([T0, "a001"]), guardada: null,
              estado: json({ pendientes: 0, desconocidas: 0, confirmadas: 0, apartadas: 0, soloEnMemoria: 0, sinConexion: false, parado: false, cuentaEliminada: false, bloqueado: false, cerrado: false }),
            }
          );
        },
      },
      {
        // Tres toques en 300 ms: una sola transacción, una escritura. Lo que ya está así (hecha) no se guarda ni se envía,
        // y editar algo que no existe se descarta al momento, sin guardarlo.
        nombre: "Toques seguidos: una sola transacción; lo que no cambia nada (hecha) y lo descartado no se guardan",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const a = await abrir(m, crearAparato(m, nube));
          a.motor.hacer("ponerDia", { fecha: "d1", valor: 1 });
          await m.avanzar(100);
          a.motor.hacer("ponerDia", { fecha: "d2", valor: 2 });
          await m.avanzar(200);
          a.motor.hacer("ponerDia", { fecha: "d3", valor: 3 });
          await m.avanzar(3000);
          const hecha = a.motor.hacer("quitarDia", { fecha: "nada" });
          const descartada = a.motor.hacer("editarCosa", { id: "nada", cambios: { kcal: 1 } });
          await m.avanzar(0);
          return comparar(
            { llamadas: nube.llamadas, escrituras: escriturasDe(nube, DIARIO), nube: diasNube(nube), hecha: hecha.resultado, descartada: descartada.resultado, cola: estadosCola(a), mas: nube.llamadas },
            { llamadas: 1, escrituras: 1, nube: json({ d1: 1, d2: 2, d3: 3 }), hecha: HECHA, descartada: DESCARTADA, cola: "", mas: 1 }
          );
        },
      },
      {
        // Un cambio cada 1,2 s: cada uno sale 1 s después (1,0; 2,2; ... 11,8 s: 10 envíos). El 11.º (12,0 s) ya no puede
        // salir hasta 5 s después del último envío (16,8 s), y el 12.º (13,2 s) se le junta: 11 transacciones en total.
        nombre: "Ritmo: con 10 envíos en el último minuto, el siguiente espera 5 s y junta los cambios que lleguen entretanto",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const a = await abrir(m, crearAparato(m, nube));
          for (let i = 1; i <= 12; i++) {
            a.motor.hacer("ponerDia", { fecha: `d${i}`, valor: i });
            await m.avanzar(1200);
          }
          const a14 = nube.llamadas;
          await m.avanzar(3000);
          return comparar({ a14, llamadas: nube.llamadas, dias: Object.keys(nube.doc(DIARIO).dias).length }, { a14: 10, llamadas: 11, dias: 12 });
        },
      },
      {
        // Sin conexión: intentos a 1 s y luego con espera creciente (2, 5, 15 s): a 1, 3, 8 y 23 s. Al volver la
        // conexión (evento `online`), sale enseguida, sin esperar a la siguiente.
        nombre: "Sin conexión: se reintenta con espera creciente (temporizador, por la wifi sin salida) y sale en cuanto vuelve la red",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          const a = await abrir(m, A);
          A.desconectar();
          await m.avanzar(0);
          a.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          await m.avanzar(23500);
          const intentos = nube.llamadas;
          const sinConexion = a.motor.estado().sinConexion;
          await m.avanzar(10000);
          A.conectar();
          await m.avanzar(10);
          return comparar(
            { intentos, sinConexion, tras: nube.llamadas, nube: diasNube(nube), ahora: a.motor.estado().sinConexion },
            { intentos: 4, sinConexion: true, tras: 5, nube: json({ [D]: 1 }), ahora: false }
          );
        },
      },
      {
        nombre: "Al ocultarse la app (visibilitychange, pagehide) se envía ya, sin esperar a agrupar",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const a = await abrir(m, crearAparato(m, nube));
          a.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          await m.avanzar(0);
          a.ocultar();
          await m.avanzar(0);
          return comparar({ llamadas: nube.llamadas, nube: diasNube(nube) }, { llamadas: 1, nube: json({ [D]: 1 }) });
        },
      },
      {
        // Abrir sin red: la primera foto llega de la caché diciendo «no existe»; la carga falla como hoy (Reintentar) y no
        // se ve nada. Al volver la red, la carga va bien y trae lo del servidor.
        nombre: "Abrir sin conexión: el «no existe» de la caché no cuenta; la carga falla (Reintentar) y al volver la red trae lo del servidor",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          nube.escribirACiegas(DIARIO, JSON.stringify({ version: 1, dias: { [D]: 70 } }));
          const A = crearAparato(m, nube);
          A.enLinea = false;
          const a = A.pestana();
          a.motor.iniciar();
          const carga = resultadoDe(a.motor.cargar(DIARIO));
          await m.avanzar(0);
          const primera = await carga;
          const visto = a.motor.valor(DIARIO);
          const otraVez = await resultadoDe(a.motor.cargar(DIARIO));
          A.conectar();
          await m.avanzar(0);
          const tras = await a.motor.cargar(DIARIO);
          return comparar({ primera, visto, otraVez, tras: json(tras.dias) }, { primera: "sinConexion", visto: undefined, otraVez: "sinConexion", tras: json({ [D]: 70 }) });
        },
      },
      {
        // La regla de la carga inicial (esperaAntesDeReintentarCarga) con los errores que da de verdad el motor. Abrir sin
        // red da `sinConexion`: se reintenta sola, la primera vez al cabo de 1 s (1000), salvo que el navegador diga que no
        // hay red (null). Un documento ilegible da `ilegible`: no se espera (null), y con los dos a la vez tampoco (null). Y el
        // reintento sirve: al volver la red, la misma carga trae lo del servidor ({ D: 70 }), que es lo que hace
        // useCargaInicial al cabo de la espera.
        nombre: "Carga inicial con los errores del motor: sin conexión se reintenta sola y luego carga; un documento ilegible no espera",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          nube.escribirACiegas(DIARIO, JSON.stringify({ version: 1, dias: { [D]: 70 } }));
          nube.escribirACiegas(LISTA, "{roto");
          const A = crearAparato(m, nube);
          A.enLinea = false;
          const a = A.pestana();
          a.motor.iniciar();
          const sinRed = a.motor.cargar(DIARIO).then(() => null, (e) => e);
          await m.avanzar(0);
          const eRed = await sinRed;
          A.conectar();
          await m.avanzar(0);
          const eRoto = await a.motor.cargar(LISTA).then(() => null, (e) => e);
          const tras = await a.motor.cargar(DIARIO);
          return comparar(
            {
              red: esperaAntesDeReintentarCarga([eRed], 0),
              sinRedNavegador: esperaAntesDeReintentarCarga([eRed], 0, { enLinea: false }),
              roto: esperaAntesDeReintentarCarga([eRoto], 0),
              juntos: esperaAntesDeReintentarCarga([eRed, eRoto], 0),
              tras: json(tras.dias),
            },
            { red: 1000, sinRedNavegador: null, roto: null, juntos: null, tras: json({ [D]: 70 }) }
          );
        },
      },
      {
        // Mientras se lee, otro aparato escribe a ciegas el mismo documento: la transacción choca, se repite sobre lo
        // nuevo y se quedan las dos cosas.
        nombre: "Transacciones que chocan: si el documento cambia entre leer y escribir, se repite sobre lo nuevo y no se pisa nada",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          nube.escribirACiegas(DIARIO, JSON.stringify({ version: 1, dias: {} }));
          const a = await abrir(m, crearAparato(m, nube));
          nube.alLeer = async ({ intento }) => {
            if (intento === 1) nube.escribirACiegas(DIARIO, JSON.stringify({ version: 1, dias: { otro: 9 } }));
          };
          a.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          await m.avanzar(1500);
          return comparar({ conflictos: nube.conflictos, nube: diasNube(nube), visto: dias(a) }, { conflictos: 1, nube: json({ [D]: 1, otro: 9 }), visto: json({ [D]: 1, otro: 9 }) });
        },
      },
      {
        // La respuesta del servidor se pierde: con «repetir», el SDK repite la transacción, que ve la operación ya hecha
        // (en silencio); con «fallar», el motor recibe el error y reintenta, y también la ve hecha. La suma no cuenta dos
        // veces y no sale ningún aviso falso de «se borró en el otro aparato» (R3-M4).
        nombre: "Respuesta perdida: la operación ya está y sale en silencio, sin sumar dos veces ni aviso falso de descartada",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          nube.escribirACiegas(LISTA, JSON.stringify({ version: 1, cosas: [{ id: "c1", kcal: 100 }] }));
          const a = await abrir(m, crearAparato(m, nube));
          nube.perderRespuesta = "repetir";
          a.motor.hacer("sumar", { cantidad: 500 });
          await m.avanzar(1500);
          nube.perderRespuesta = "fallar";
          a.motor.hacer("quitarCosa", { id: "c1" });
          await m.avanzar(1500);
          const colaTrasFallo = estadosCola(a);
          await m.avanzar(5000);
          return comparar(
            { suma: nube.doc(SUMA).total, cosas: nube.doc(LISTA).cosas.length, colaTrasFallo, cola: estadosCola(a), avisos: a.avisos.length },
            { suma: 500, cosas: 0, colaTrasFallo: "quitarCosa:pendiente", cola: "", avisos: 0 }
          );
        },
      },
      {
        // La foto de lo escrito llega antes de que se resuelva la transacción: la pantalla nunca va hacia atrás (cada
        // valor que recibe el suscriptor tiene el día apuntado).
        nombre: "Foto antes de que se resuelva la promesa: lo que se ve nunca va hacia atrás",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const a = await abrir(m, crearAparato(m, nube));
          nube.fotoAntes = true;
          const vistos = [];
          a.motor.suscribir(DIARIO, (v) => vistos.push(v && v.dias && v.dias[D]));
          a.motor.hacer("ponerDia", { fecha: D, valor: 5 });
          await m.avanzar(1500);
          return comparar({ vistos: vistos.join(","), cola: estadosCola(a), nube: diasNube(nube) }, { vistos: "5", cola: "", nube: json({ [D]: 5 }) });
        },
      },
      {
        // Dos claves en una operación: una transacción, una escritura por clave.
        nombre: "Una operación con dos claves va en una transacción con las dos",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const a = await abrir(m, crearAparato(m, nube));
          a.motor.hacer("apuntarAmbos", { fecha: D, valor: 1, cosa: { id: "c1" } });
          await m.avanzar(1500);
          return comparar({ llamadas: nube.llamadas, escrituras: nube.escrituras.map((x) => x.clave).sort().join(","), cola: estadosCola(a) }, { llamadas: 1, escrituras: `${LISTA},${DIARIO}`.split(",").sort().join(","), cola: "" });
        },
      },
      {
        // El servidor rechaza todo lo de la lista que diga «malo»: el grupo de la lista (3 cambios) se envía de uno en
        // uno para saber cuál es; ese se aparta (rechazada) y los otros dos salen. El diario sale aparte sin esperar.
        nombre: "Grupo rechazado: se envían de uno en uno para saber cuál es, ese se aparta y los demás salen; otro grupo no espera",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const a = await abrir(m, crearAparato(m, nube));
          nube.rechazar = (clave, texto) => (clave === LISTA && texto.includes("malo") ? "permission-denied" : null);
          a.motor.hacer("crearCosa", { cosa: { id: "c1", nombre: "bueno" } });
          a.motor.hacer("crearCosa", { cosa: { id: "c2", nombre: "malo" } });
          a.motor.hacer("crearCosa", { cosa: { id: "c3", nombre: "bueno" } });
          a.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          await m.avanzar(1100);
          const diarioYa = diasNube(nube);
          await m.avanzar(10000);
          const apartada = a.cola().ops.find((e) => e.estado === "apartada");
          return comparar(
            { diarioYa, cosas: nube.doc(LISTA).cosas.map((c) => c.id).join(","), apartada: apartada && `${apartada.args.cosa.id}:${apartada.motivo}`, estado: a.motor.estado().apartadas, visto: a.motor.valor(LISTA).cosas.map((c) => c.id).join(",") },
            { diarioYa: json({ [D]: 1 }), cosas: "c1,c3", apartada: "c2:rechazada", estado: 1, visto: "c1,c3" }
          );
        },
      },
      {
        // En la cola de antes hay una de una versión más nueva de la app (desconocida) y una que lanza. La desconocida no se
        // aplica ni se envía, pero tampoco se aparta (sigue pendiente, y cuenta en `desconocidas`); la que lanza, sí. La de
        // detrás sale. Al «actualizar la app» (otro motor con un registro que la conoce), la desconocida sale.
        nombre: "Operación desconocida: no se aplica ni se envía, pero sigue pendiente; la que lanza se aparta; al actualizar la app, la desconocida sale",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          A.almacen.vista("x").setItem(claveCola(UID), JSON.stringify({ version: 1, ops: [
            { id: "v1", op: "sumar", args: { cantidad: 7 }, creada: T0 - 3, claves: [SUMA], estado: "pendiente" },
            { id: "v2", op: "lanzar", args: {}, creada: T0 - 2, claves: [DIARIO], estado: "pendiente" },
            { id: "v3", op: "ponerDia", args: { fecha: D, valor: 3 }, creada: T0 - 1, claves: [DIARIO], estado: "pendiente" },
          ] }));
          const a = await abrir(m, A, { registro: registroDePrueba({ sin: ["sumar"] }) });
          await m.avanzar(1500);
          const antes = { diario: diasNube(nube), suma: nube.doc(SUMA), cola: estadosCola(a), desconocidas: a.motor.estado().desconocidas };
          a.motor.cerrar();
          await abrir(m, A);
          await m.avanzar(1500);
          return comparar(
            { diario: antes.diario, suma: antes.suma, cola: antes.cola, desconocidas: antes.desconocidas, sumaDespues: nube.doc(SUMA).total },
            { diario: json({ [D]: 3 }), suma: null, cola: "sumar:pendiente,lanzar:apartada", desconocidas: 1, sumaDespues: 7 }
          );
        },
      },
      {
        // Una confirmada que ya no se puede aplicar (aquí, una que lanza) está en el servidor: sale de la cola, no se
        // aparta (apartar es solo para pendientes; si se intentara, se pediría sin fin). La pendiente igual, sí se aparta.
        nombre: "Una confirmada que ya no se puede aplicar sale de la cola; una pendiente igual se aparta",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          A.almacen.vista("x").setItem(claveCola(UID), JSON.stringify({ version: 1, ops: [
            { id: "c1", op: "lanzar", args: {}, creada: T0 - 2, claves: [DIARIO], estado: "confirmada", confirmadaEn: T0 - 1 },
            { id: "p1", op: "lanzar", args: {}, creada: T0 - 1, claves: [DIARIO], estado: "pendiente" },
          ] }));
          const a = await abrir(m, A);
          await m.avanzar(1500);
          return comparar({ cola: a.cola().ops.map((e) => `${e.id}:${e.estado}`).join(","), llamadas: nube.llamadas }, { cola: "p1:apartada", llamadas: 0 });
        },
      },
      {
        // M2 de la revisión: la escritura llega pero la respuesta no, y el reintento la ve hecha. Con la foto aún sin llegar,
        // pasa a confirmada (no sale de la cola), así que lo que se ve sigue siendo 7; al llegar la foto, sale.
        nombre: "Respuesta perdida con la foto aún por llegar: «hecha» pasa a confirmada y lo que se ve no va hacia atrás",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          const a = await abrir(m, A);
          const vistos = [];
          a.motor.suscribir(SUMA, (v) => vistos.push(v ? v.total : null));
          A.retenerFotos = true;
          nube.perderRespuesta = "repetir";
          a.motor.hacer("sumar", { cantidad: 7 });
          await m.avanzar(1500);
          const antes = estadosCola(a);
          A.soltarFotos();
          await m.avanzar(0);
          return comparar({ vistos: vistos.join(","), antes, despues: estadosCola(a), nube: nube.doc(SUMA).total }, { vistos: "7", antes: "sumar:confirmada", despues: "", nube: 7 });
        },
      },
      {
        // M1 de la revisión: un fallo que crea un cambio por segundo (por debajo de la parada de 120 por minuto). Cada cambio
        // sale 1 s después: envíos a 1, 2, ... 10 s. Con 10 en el último minuto, 5 s: 15, 20, ... 110 s (el 30.º). Con 30
        // en los últimos 10 minutos, 30 s: 140 y 170 s. A los 180 s, 32 envíos.
        nombre: "Ritmo con un cambio por segundo sin parar: 1 s entre envíos, 5 s desde el 11.º y 30 s desde el 31.º",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const a = await abrir(m, crearAparato(m, nube));
          for (let i = 0; i < 180; i++) {
            a.motor.hacer("ponerDia", { fecha: D, valor: i });
            await m.avanzar(1000);
          }
          const s = (n) => (nube.horas[n - 1] - T0) / 1000;
          return comparar(
            { total: nube.horas.length, p1: s(1), p10: s(10), p11: s(11), p12: s(12), p30: s(30), p31: s(31), p32: s(32), parado: a.motor.estado().parado },
            { total: 32, p1: 1, p10: 10, p11: 15, p12: 20, p30: 110, p31: 140, p32: 170, parado: false }
          );
        },
      },
      {
        // S3 de la revisión: Firestore puede entregar la foto antes de resolver la transacción, y una copia anterior al motor
        // puede escribir justo en medio. La última foto (la de la copia, sin el cambio) llega antes de confirmarse; aun así
        // cuenta como «posterior» (desde que empezó a enviarse), y a los 3 minutos la confirmada se reenvía.
        nombre: "Una copia anterior escribe entre la escritura y la respuesta (foto antes de confirmarse): la confirmada se reenvía igualmente",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const a = await abrir(m, crearAparato(m, nube));
          nube.fotoAntes = true;
          nube.trasEscribir = () => {
            nube.trasEscribir = null;
            nube.escribirACiegas(DIARIO, JSON.stringify({ version: 1, dias: { vieja: 1 } }));
          };
          a.motor.hacer("ponerDia", { fecha: D, valor: "A" });
          await m.avanzar(1500);
          const tras = { cola: estadosCola(a), nube: diasNube(nube) };
          nube.fotoAntes = false;
          await m.avanzar(4 * MIN);
          return comparar({ ...tras, final: estadosCola(a), nubeFinal: diasNube(nube) }, { cola: "ponerDia:confirmada", nube: json({ vieja: 1 }), final: "", nubeFinal: json({ [D]: "A", vieja: 1 }) });
        },
      },
      {
        // I2 de la revisión: un rechazo al leer (App Check sin token válido, la sesión) no es culpa de las operaciones:
        // durante 2 minutos se reintenta (1, 3, 8, 23, 53 y 113 s) sin apartar nada; cuando cesa, el siguiente intento
        // (173 s) lo envía todo.
        nombre: "Un rechazo al leer (App Check, la sesión) es pasajero: no aparta nada y, cuando cesa, sale todo",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const a = await abrir(m, crearAparato(m, nube));
          let rechazando = true;
          nube.rechazarLectura = () => (rechazando ? "permission-denied" : null);
          a.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          a.motor.hacer("crearCosa", { cosa: { id: "c1" } });
          a.motor.hacer("sumar", { cantidad: 3 });
          await m.avanzar(2 * MIN);
          const durante = { cola: estadosCola(a), apartadas: a.motor.estado().apartadas };
          rechazando = false;
          await m.avanzar(2 * MIN);
          return comparar(
            { ...durante, final: estadosCola(a), diario: diasNube(nube), cosas: nube.doc(LISTA).cosas.length, suma: nube.doc(SUMA).total },
            { cola: "ponerDia:pendiente,crearCosa:pendiente,sumar:pendiente", apartadas: 0, final: "", diario: json({ [D]: 1 }), cosas: 1, suma: 3 }
          );
        },
      },
      {
        // I2 de la revisión, segunda parte: una apartada porque el servidor la rechazaba se vuelve a probar al abrir.
        nombre: "Al abrir, una apartada porque el servidor la rechazaba se vuelve a probar (y sale si ya la acepta)",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          A.almacen.vista("x").setItem(claveCola(UID), JSON.stringify({ version: 1, ops: [
            { id: "r1", op: "ponerDia", args: { fecha: D, valor: 5 }, creada: T0 - 1, claves: [DIARIO], estado: "apartada", motivo: "rechazada", error: "permission-denied" },
          ] }));
          const a = await abrir(m, A);
          await m.avanzar(1500);
          return comparar({ nube: diasNube(nube), cola: estadosCola(a) }, { nube: json({ [D]: 5 }), cola: "" });
        },
      },
      {
        // Cuota de 1,2 MB: la cola ya ocupa ~1 MB (9 apartadas de ~111 KB, «viejas»: no se reanudan al abrir). Un cambio más no cabe en el presupuesto: se queda
        // en la memoria de la pestaña (y sale igual); y el período (150 KB) se sigue pudiendo guardar.
        nombre: "Cola llena: lo que no cabe en 1 MB se queda en memoria y sale igual, y el período se sigue guardando",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube, { cuota: 1200000 });
          const grande = "x".repeat(111200);
          A.almacen.vista("x").setItem(claveCola(UID), JSON.stringify({ version: 1, ops: Array.from({ length: 9 }, (_, i) => ({ id: `g${i}`, op: "ponerDia", args: { fecha: "z", valor: grande }, creada: T0 - 100 + i, claves: [DIARIO], estado: "apartada", motivo: "vieja" })) }));
          const a = await abrir(m, A);
          a.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          await m.avanzar(0);
          const enMemoria = a.motor.estado().soloEnMemoria;
          const enLocal = a.cola().ops.length;
          let periodo = "ok";
          try {
            a.almacenLocal.setItem("fooddraft:periodo-v1:u1", "p".repeat(150000));
          } catch (e) {
            periodo = "lleno";
          }
          await m.avanzar(1500);
          return comparar(
            { enMemoria, enLocal, periodo, nube: diasNube(nube), aviso: a.consola.some((x) => x.includes("llena")) },
            { enMemoria: 1, enLocal: 9, periodo: "ok", nube: json({ [D]: 1 }), aviso: true }
          );
        },
      },
      {
        // localStorage no deja escribir (Safari en privado): la cola vive en memoria, como hoy, y sale igual.
        nombre: "Sin localStorage que funcione: la cola sigue en la memoria de la pestaña y sale igual",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          A.almacen.falla = true;
          const a = await abrir(m, A);
          a.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          await m.avanzar(0);
          const enMemoria = a.motor.estado().soloEnMemoria;
          await m.avanzar(1500);
          return comparar({ enMemoria, nube: diasNube(nube), despues: a.motor.estado().soloEnMemoria }, { enMemoria: 1, nube: json({ [D]: 1 }), despues: 0 });
        },
      },
      {
        // R12 en la escucha: el otro aparato (una versión más nueva) pone la clave de verdad en la versión 3 (esta conoce la 2). Este aparato
        // lo ve en la foto y bloquea al momento: no envía su cambio pendiente ni nada más; la cola se conserva.
        nombre: "Versiones (R12): una foto con una versión mayor bloquea al momento; no se envía nada, la cola se conserva y no queda ninguna escucha abierta",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          const a = await abrir(m, A, {}, [DIARIO, REAL]);
          const escuchasAntes = nube.escuchasActivas(A);
          a.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          nube.escribirACiegas(REAL, JSON.stringify({ version: 3, dias: {} }));
          await m.avanzar(3000);
          const hacer = a.motor.hacer("ponerDia", { fecha: "d2", valor: 2 }).resultado;
          return comparar(
            { bloqueos: a.bloqueos.map((b) => `${b.clave}|${b.guardada}`).join(","), llamadas: nube.llamadas, cola: estadosCola(a), hacer, estado: a.motor.estado().bloqueado, carga: await resultadoDe(a.motor.cargar(DIARIO)), escuchasAntes, escuchas: nube.escuchasActivas(A) },
            { bloqueos: `${REAL}|3`, llamadas: 0, cola: "ponerDia:pendiente", hacer: "bloqueado", estado: true, carga: "versionMayor", escuchasAntes: 4, escuchas: 0 }
          );
        },
      },
      {
        // R12 en la transacción: la versión mayor aparece entre la última foto y el envío (la foto aún no ha llegado). La
        // transacción la ve al leer, bloquea y no escribe nada.
        nombre: "Versiones (R12): una versión mayor leída en la transacción bloquea y no escribe nada",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          const a = await abrir(m, A, {}, [REAL]);
          A.retenerFotos = true;
          nube.escribirACiegas(REAL, JSON.stringify({ version: 3, dias: { suyo: 1 } }));
          a.motor.hacer("ponerReal", { fecha: D, valor: 1 });
          await m.avanzar(1500);
          return comparar(
            { bloqueos: a.bloqueos.length, intacto: json(nube.doc(REAL)), cola: estadosCola(a), bloqueado: a.motor.estado().bloqueado },
            { bloqueos: 1, intacto: json({ version: 3, dias: { suyo: 1 } }), cola: "ponerReal:pendiente", bloqueado: true }
          );
        },
      },
      {
        // R12 en la cola: una cola del aparato de una versión más nueva no se toca (bloquea, como el período).
        nombre: "Versiones (R12): una cola del aparato de una versión mayor bloquea y no se toca",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          const texto = JSON.stringify({ version: 2, ops: [], algo: "nuevo" });
          A.almacen.vista("x").setItem(claveCola(UID), texto);
          const a = A.pestana();
          a.motor.iniciar();
          await m.avanzar(1000);
          return comparar({ bloqueos: a.bloqueos.map((b) => b.clave).join(","), intacta: a.almacenLocal.getItem(claveCola(UID)) === texto, bloqueado: a.motor.estado().bloqueado }, { bloqueos: claveCola(UID), intacta: true, bloqueado: true });
        },
      },
      {
        // Una cola que no se puede leer se guarda aparte (no se tira ni se escribe encima) y se empieza otra.
        nombre: "Cola ilegible: se guarda aparte y se empieza otra",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          A.almacen.vista("x").setItem(claveCola(UID), "{roto");
          const a = await abrir(m, A);
          a.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          await m.avanzar(1500);
          return comparar({ aparte: a.almacenLocal.getItem(claveColaIlegible(UID)), nube: diasNube(nube) }, { aparte: "{roto", nube: json({ [D]: 1 }) });
        },
      },
      {
        // Un documento del servidor ilegible: la carga falla («ilegible», no vacío) y no se envía nada de esa clave; la
        // otra clave sale igual.
        nombre: "Documento ilegible en el servidor: la carga falla como ilegible, no se escribe encima y las demás claves siguen",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          nube.escribirACiegas(LISTA, "{roto");
          const A = crearAparato(m, nube);
          const a = A.pestana();
          a.motor.iniciar();
          await m.avanzar(0);
          const carga = await resultadoDe(a.motor.cargar(LISTA));
          await a.motor.cargar(DIARIO);
          a.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          await m.avanzar(1500);
          return comparar({ carga, lista: nube.texto(LISTA), diario: diasNube(nube) }, { carga: "ilegible", lista: "{roto", diario: json({ [D]: 1 }) });
        },
      },
    ],
  };
}

function grupoMotorDosAparatos() {
  const D = "2026-11-19";
  // Dos aparatos con la misma cuenta: A y B. `opcA`/`opcB`: opciones de cada uno (desfase del reloj...).
  async function dos(opcA = {}, opcB = {}) {
    const m = crearMundo();
    const nube = crearNube(m);
    const A = crearAparato(m, nube, { nombre: "a", ...opcA });
    const B = crearAparato(m, nube, { nombre: "b", ...opcB });
    const a = await abrir(m, A);
    const b = await abrir(m, B);
    return { m, nube, A, B, a, b };
  }
  return {
    grupo: "Sincronización (R4): dos aparatos con la misma cuenta",
    casos: [
      {
        // Q1 y Q2: cada uno apunta un día distinto sin conexión; al volver, se quedan los dos, y cada aparato ve lo del
        // otro sin recargar.
        nombre: "Cambios distintos en dos aparatos, con y sin conexión: se quedan los dos y cada uno ve lo del otro sin recargar",
        ejecutar: async () => {
          const { m, nube, A, B, a, b } = await dos();
          A.desconectar();
          B.desconectar();
          await m.avanzar(0);
          a.motor.hacer("ponerDia", { fecha: "d1", valor: "A" });
          b.motor.hacer("ponerDia", { fecha: "d2", valor: "B" });
          await m.avanzar(5000);
          A.conectar();
          B.conectar();
          await m.avanzar(3000);
          return comparar({ nube: diasNube(nube), a: dias(a), b: dias(b), colas: estadosCola(a) + estadosCola(b) }, { nube: json({ d1: "A", d2: "B" }), a: json({ d1: "A", d2: "B" }), b: json({ d1: "A", d2: "B" }), colas: "" });
        },
      },
      {
        // §5.3: el portátil (A), sin conexión, apunta 80,2 a las 7:00; el móvil (B) corrige a 80,5 a las 8:00; lo de A
        // llega a las 9:00. Queda 80,5 y A lo ve; su operación sale en silencio (hecha), sin aviso.
        nombre: "El mismo dato: gana el cambio hecho más tarde aunque el otro llegue después (80,2 a las 7:00 contra 80,5 a las 8:00)",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dos();
          A.desconectar();
          await m.avanzar(0);
          a.motor.hacer("ponerDia", { fecha: D, valor: 80.2 });
          await m.avanzar(HORA);
          b.motor.hacer("ponerDia", { fecha: D, valor: 80.5 });
          await m.avanzar(HORA);
          A.conectar();
          await m.avanzar(3000);
          return comparar({ nube: diasNube(nube), a: dias(a), cola: estadosCola(a), avisos: a.avisos.length }, { nube: json({ [D]: 80.5 }), a: json({ [D]: 80.5 }), cola: "", avisos: 0 });
        },
      },
      {
        // Formulario abierto: A cambia solo kcal (sin conexión); B, el nombre. Se quedan los dos campos.
        nombre: "Formulario abierto mientras el otro aparato cambia el mismo objeto: cada uno manda solo lo suyo y se quedan los dos",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dos();
          a.motor.hacer("crearCosa", { cosa: { id: "c1", nombre: "Arroz", kcal: 100 } });
          await m.avanzar(3000);
          A.desconectar();
          await m.avanzar(0);
          a.motor.hacer("editarCosa", { id: "c1", cambios: { kcal: 120 } });
          await m.avanzar(MIN);
          b.motor.hacer("editarCosa", { id: "c1", cambios: { nombre: "Arroz integral" } });
          await m.avanzar(3000);
          A.conectar();
          await m.avanzar(3000);
          return comparar({ nube: json(nube.doc(LISTA).cosas), a: json(a.motor.valor(LISTA).cosas) }, { nube: json([{ id: "c1", nombre: "Arroz integral", kcal: 120 }]), a: json([{ id: "c1", nombre: "Arroz integral", kcal: 120 }]) });
        },
      },
      {
        // D-R4-2: B borra c1; A, sin conexión, la edita. Al volver, la edición se descarta con aviso y A deja de verla.
        nombre: "Editar algo que el otro aparato ha borrado: se descarta con aviso (D-R4-2) y desaparece de la pantalla",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dos();
          a.motor.hacer("crearCosa", { cosa: { id: "c1", nombre: "Arroz", kcal: 100 } });
          await m.avanzar(3000);
          A.desconectar();
          await m.avanzar(0);
          a.motor.hacer("editarCosa", { id: "c1", cambios: { kcal: 120 } });
          const conEdicion = a.motor.valor(LISTA).cosas.length;
          b.motor.hacer("quitarCosa", { id: "c1" });
          await m.avanzar(3000);
          A.conectar();
          await m.avanzar(3000);
          return comparar(
            { conEdicion, nube: nube.doc(LISTA).cosas.length, a: a.motor.valor(LISTA).cosas.length, avisos: a.avisos.map((x) => `${x.tipo}:${x.op}`).join(","), cola: estadosCola(a) },
            { conEdicion: 1, nube: 0, a: 0, avisos: "descartada:editarCosa", cola: "" }
          );
        },
      },
      {
        // §5.3: el reloj de A va 10 minutos adelantado. A cambia el día; un minuto después (hora real), B lo cambia: B ya
        // había visto el sello de A y su reloj del motor va por delante, así que gana B.
        nombre: "Reloj adelantado 10 minutos: un cambio posterior desde otro aparato que ya lo ha visto le gana igualmente",
        ejecutar: async () => {
          const { m, nube, a, b } = await dos({ desfase: 10 * MIN });
          a.motor.hacer("ponerDia", { fecha: D, valor: "A" });
          await m.avanzar(MIN);
          b.motor.hacer("ponerDia", { fecha: D, valor: "B" });
          await m.avanzar(3000);
          const sello = nube.doc(DIARIO)._sellos[`dias.${D}`];
          return comparar({ nube: diasNube(nube), selloB: sello[1], selloHora: sello[0] - T0 }, { nube: json({ [D]: "B" }), selloB: "b001", selloHora: 10 * MIN + 1 });
        },
      },
      {
        // R3-M3: el reloj de A va 3 días adelantado. Su sello no se adopta en B ni cuenta al comparar (vale «hora 0»):
        // B le gana con su hora de verdad y su reloj del motor no se va 3 días (su sello es la hora real + lo que pasó).
        nombre: "Reloj adelantado 3 días: no arrastra a nadie (no se adopta y no cuenta al comparar)",
        ejecutar: async () => {
          const { m, nube, a, b } = await dos({ desfase: 3 * DIA });
          a.motor.hacer("ponerDia", { fecha: D, valor: "A" });
          await m.avanzar(3000);
          const deA = diasNube(nube);
          b.motor.hacer("ponerDia", { fecha: D, valor: "B" });
          await m.avanzar(3000);
          const sello = nube.doc(DIARIO)._sellos[`dias.${D}`];
          return comparar({ deA, nube: diasNube(nube), selloHora: sello[0] - T0, a: dias(a) }, { deA: json({ [D]: "A" }), nube: json({ [D]: "B" }), selloHora: 3000, a: json({ [D]: "B" }) });
        },
      },
      {
        // Empate: los dos, sin conexión, cambian el mismo día en el mismo milisegundo. Gana el id mayor ("b001" > "a001"),
        // conecte primero el que conecte.
        nombre: "Empate en el mismo milisegundo en dos aparatos: el mismo resultado conecte primero quien conecte",
        ejecutar: async () => {
          const final = async (primero) => {
            const { m, nube, A, B, a, b } = await dos();
            A.desconectar();
            B.desconectar();
            await m.avanzar(0);
            a.motor.hacer("ponerDia", { fecha: D, valor: "A" });
            b.motor.hacer("ponerDia", { fecha: D, valor: "B" });
            const [x, y] = primero === "a" ? [A, B] : [B, A];
            x.conectar();
            await m.avanzar(3000);
            y.conectar();
            await m.avanzar(3000);
            return `${diasNube(nube)}|${dias(a)}|${dias(b)}`;
          };
          const r = json({ [D]: "B" });
          return comparar({ aPrimero: await final("a"), bPrimero: await final("b") }, { aPrimero: `${r}|${r}|${r}`, bPrimero: `${r}|${r}|${r}` });
        },
      },
      {
        // Dos sumas de 500 desde dos aparatos cuentan las dos (no son la misma operación): 1000.
        nombre: "Dos sumas de verdad desde dos aparatos cuentan las dos",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dos();
          A.desconectar();
          await m.avanzar(0);
          a.motor.hacer("sumar", { cantidad: 500 });
          b.motor.hacer("sumar", { cantidad: 500 });
          await m.avanzar(3000);
          A.conectar();
          await m.avanzar(3000);
          return comparar({ nube: nube.doc(SUMA).total, a: a.motor.valor(SUMA).total }, { nube: 1000, a: 1000 });
        },
      },
      {
        // R3-M2: A confirma su cambio, pero antes de que le llegue la foto una copia anterior al motor escribe a ciegas el
        // documento entero sin él. A recibe esa foto (Firestore entrega la última): su confirmada sigue cambiando algo. A
        // los 3 minutos vuelve a pendiente, se reenvía y el servidor vuelve a tenerlo.
        nombre: "Confirmada que una copia anterior al motor ha borrado: pasados unos minutos vuelve a pendiente y se reenvía",
        ejecutar: async () => {
          const { m, nube, A, a } = await dos();
          a.motor.hacer("ponerDia", { fecha: "d1", valor: "base" });
          await m.avanzar(3000);
          A.retenerFotos = true;
          a.motor.hacer("ponerDia", { fecha: D, valor: "A" });
          await m.avanzar(1500);
          nube.escribirACiegas(DIARIO, JSON.stringify({ version: 1, dias: { d1: "base", vieja: 1 } }));
          A.soltarFotos();
          await m.avanzar(0);
          const tras = { cola: estadosCola(a), visto: dias(a) };
          await m.avanzar(2 * MIN);
          const a2 = estadosCola(a);
          await m.avanzar(2 * MIN);
          return comparar(
            { cola: tras.cola, visto: tras.visto, a2, nube: diasNube(nube), final: estadosCola(a), consola: a.consola.some((x) => x.includes("se vuelven a enviar")) },
            { cola: "ponerDia:confirmada", visto: json({ [D]: "A", d1: "base", vieja: 1 }), a2: "ponerDia:confirmada", nube: json({ [D]: "A", d1: "base", vieja: 1 }), final: "", consola: true }
          );
        },
      },
      {
        // R3-M2: A confirma kcal = 120; antes de verlo, B pone kcal = 150 (más nuevo). La foto que llega a A ya trae lo de
        // B: la confirmada de A no cambia nada → sale, y A ve 150.
        nombre: "Confirmada superada por un cambio más nuevo del otro aparato: sale de la cola y se ve lo del otro",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dos();
          a.motor.hacer("crearCosa", { cosa: { id: "c1", kcal: 100 } });
          await m.avanzar(3000);
          A.retenerFotos = true;
          a.motor.hacer("editarCosa", { id: "c1", cambios: { kcal: 120 } });
          await m.avanzar(1500);
          b.motor.hacer("editarCosa", { id: "c1", cambios: { kcal: 150 } });
          await m.avanzar(1500);
          A.soltarFotos();
          await m.avanzar(0);
          return comparar({ cola: estadosCola(a), a: a.motor.valor(LISTA).cosas[0].kcal, nube: nube.doc(LISTA).cosas[0].kcal }, { cola: "", a: 150, nube: 150 });
        },
      },
    ],
  };
}

function grupoMotorPestanas() {
  const D = "2026-11-19";
  return {
    grupo: "Sincronización (R4): pestañas del mismo navegador",
    casos: [
      {
        // Dos pestañas sin conexión comparten la cola: las dos ven lo mismo (y las dos han intentado enviar). Al volver la
        // red, solo envía una a la vez (cerrojo) y no se envía nada dos veces: una sola transacción.
        nombre: "Dos pestañas comparten la cola: ven lo mismo sin conexión y, al volver, lo envía una sola vez",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          const p1 = await abrir(m, A, { ids: "x" });
          const p2 = await abrir(m, A, { ids: "y" });
          A.desconectar();
          await m.avanzar(0);
          p1.motor.hacer("ponerDia", { fecha: "d1", valor: 1 });
          await m.avanzar(100);
          p2.motor.hacer("ponerDia", { fecha: "d2", valor: 2 });
          await m.avanzar(3000);
          const vistas = `${dias(p1)}|${dias(p2)}`;
          const llamadasSinRed = nube.llamadas;
          nube.llamadas = 0;
          A.conectar();
          await m.avanzar(5000);
          return comparar(
            { vistas, llamadas: nube.llamadas, escrituras: escriturasDe(nube, DIARIO), nube: diasNube(nube), cola: estadosCola(p1), sinRed: llamadasSinRed > 0 },
            { vistas: `${json({ d1: 1, d2: 2 })}|${json({ d1: 1, d2: 2 })}`, llamadas: 1, escrituras: 1, nube: json({ d1: 1, d2: 2 }), cola: "", sinRed: true }
          );
        },
      },
      {
        // R3-M3: la pestaña 2 aún no ha recibido el evento `storage` de la pestaña 1 (tarda 5 s) y cambia el mismo día en
        // el mismo milisegundo. Como «lo visto» incluye la cola compartida, su `creada` va por delante y gana ella, aunque
        // su id ("a…") sea menor que el de la otra ("z…").
        nombre: "Pestaña que aún no ha visto la operación de otra: la suya va por delante igualmente (la cola compartida cuenta como «visto»)",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          A.almacen.retrasoEventos = 5000;
          const p1 = await abrir(m, A, { ids: "z" });
          const p2 = await abrir(m, A, { ids: "a" });
          A.desconectar();
          await m.avanzar(0);
          p1.motor.hacer("ponerDia", { fecha: D, valor: "primero" });
          await vaciar();
          p2.motor.hacer("ponerDia", { fecha: D, valor: "despues" });
          await m.avanzar(10);
          A.conectar();
          await m.avanzar(6000);
          return comparar({ nube: diasNube(nube), p1: dias(p1) }, { nube: json({ [D]: "despues" }), p1: json({ [D]: "despues" }) });
        },
      },
      {
        // I1 de la revisión: una pestaña abierta con una versión anterior de la app (no conoce `sumar`) y otra al día, en el
        // mismo navegador. La de antes no aparta la operación nueva en la cola compartida (solo la cuenta como
        // desconocida); la nueva la sigue viendo y la envía, y la saca de la cola al verla en la foto.
        nombre: "Una pestaña con una versión anterior no aparta las operaciones nuevas de otra pestaña: la nueva las ve y las envía",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          const vieja = await abrir(m, A, { ids: "v", registro: registroDePrueba({ sin: ["sumar"] }) });
          const nueva = await abrir(m, A, { ids: "n" });
          nueva.motor.hacer("sumar", { cantidad: 500 });
          await m.avanzar(100);
          const durante = { cola: estadosCola(vieja), desconocidas: vieja.motor.estado().desconocidas, vista: nueva.motor.valor(SUMA).total };
          await m.avanzar(6000);
          return comparar(
            { ...durante, nube: nube.doc(SUMA).total, vistaFinal: nueva.motor.valor(SUMA).total, colaFinal: estadosCola(vieja), desconocidasFinal: vieja.motor.estado().desconocidas },
            { cola: "sumar:pendiente", desconocidas: 1, vista: 500, nube: 500, vistaFinal: 500, colaFinal: "", desconocidasFinal: 0 }
          );
        },
      },
      {
        // Sin navigator.locks (Safari < 15.4): cada pestaña tiene su cola. La 1 apunta algo sin conexión y se cierra. La 2
        // no la adopta mientras no pasen 10 minutos sin tocarse; después, sí, y la envía.
        nombre: "Sin cerrojos: cada pestaña con su cola; una pestaña adopta la de otra que lleva 10 minutos sin tocarse",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube, { conCerrojos: false });
          const p1 = await abrir(m, A, { ids: "x", idPestana: "t1" });
          A.desconectar();
          await m.avanzar(0);
          p1.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          await m.avanzar(100);
          const propia = p1.almacenLocal.getItem(claveColaPestana("t1", UID)) !== null && p1.almacenLocal.getItem(claveCola(UID)) === null;
          p1.motor.cerrar();
          A.conectar();
          await abrir(m, A, { ids: "y", idPestana: "t2" });
          await m.avanzar(5 * MIN);
          const a5 = diasNube(nube);
          await m.avanzar(7 * MIN);
          return comparar(
            { propia, a5, nube: diasNube(nube), quedan: A.almacen.vista("z").claves().filter((k) => k.startsWith("fooddraft:pendientes")).join(",") },
            { propia: true, a5: null, nube: json({ [D]: 1 }), quedan: "" }
          );
        },
      },
      {
        // El navegador pasa a tener cerrojos (Safari actualizado): la cola única adopta al abrir las colas de pestaña que
        // queden, sin esperar.
        nombre: "Con cerrojos, al abrir se adoptan las colas de pestaña que queden (navegador actualizado)",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          A.almacen.vista("x").setItem(claveColaPestana("viejo", UID), JSON.stringify({ version: 1, tocada: T0, ops: [{ id: "v1", op: "ponerDia", args: { fecha: D, valor: 1 }, creada: T0 - 5, claves: [DIARIO], estado: "pendiente" }] }));
          A.almacen.vista("x").setItem(claveColaPestana("viejo", "otra"), "{}");
          const a = await abrir(m, A);
          await m.avanzar(1500);
          return comparar(
            { nube: diasNube(nube), suya: a.almacenLocal.getItem(claveColaPestana("viejo", UID)), deOtra: a.almacenLocal.getItem(claveColaPestana("viejo", "otra")) },
            { nube: json({ [D]: 1 }), suya: null, deOtra: "{}" }
          );
        },
      },
    ],
  };
}

function grupoMotorCuenta() {
  const D = "2026-11-19";
  return {
    grupo: "Sincronización (R4): eliminar la cuenta, cerrar sesión y ritmo anormal",
    casos: [
      {
        // §5.7 y §5.8: la cuenta se elimina en otro aparato. Este ve que claves que existían ya no existen: no envía su
        // cambio pendiente (no vuelve a crear nada), avisa, y conserva la cola mientras Authentication no lo confirme.
        // Al confirmarlo (la segunda pregunta), borra la cola y se cierra.
        nombre: "Cuenta eliminada en otro aparato: no se vuelve a crear nada, la cola se conserva hasta que Authentication lo confirma",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          nube.escribirACiegas(DIARIO, JSON.stringify({ version: 1, dias: { d0: 1 } }));
          const A = crearAparato(m, nube);
          let respuestas = ["no-se-sabe", "no-existe"];
          const a = await abrir(m, A, { comprobarCuenta: async () => respuestas.shift() });
          A.desconectar();
          await m.avanzar(0);
          a.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          await m.avanzar(100);
          nube.borrarTodo();
          A.conectar();
          await m.avanzar(5000);
          const durante = { nube: nube.texto(DIARIO), cola: estadosCola(a), eliminada: a.motor.estado().cuentaEliminada, hacer: a.motor.hacer("ponerDia", { fecha: "d2", valor: 2 }).resultado };
          await m.avanzar(2 * MIN);
          return comparar(
            { ...durante, avisos: a.avisos.map((x) => x.tipo).join(","), colaFinal: a.almacenLocal.getItem(claveCola(UID)), cerrado: a.motor.estado().cerrado, nubeFinal: nube.texto(DIARIO) },
            { nube: null, cola: "ponerDia:pendiente", eliminada: true, hacer: "bloqueado", avisos: "cuentaEliminada,cuentaNoExiste", colaFinal: null, cerrado: true, nubeFinal: null }
          );
        },
      },
      {
        // Una pestaña se abre con un cambio pendiente de una clave que aún no existe (la prueba 3 de S5: marcar sin
        // conexión, cerrar la pestaña y abrir otra con conexión). El motor lo envía al abrir y la transacción crea la clave;
        // la primera foto de la escucha, tomada antes, llega después y dice «no existe» (Firestore lleva la escucha y las
        // transacciones por conexiones distintas: lo encontró la prueba automática con los emuladores, 15b-3a). No es una
        // cuenta eliminada: solo cuenta lo que una foto había enseñado existiendo. Mientras, se sigue viendo el cambio (la
        // confirmada va encima de la base vacía), y la foto siguiente lo trae y lo saca de la cola.
        nombre: "La primera foto de una clave que esta pestaña acaba de crear llega después, de antes de crearla: no es una cuenta eliminada",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          A.almacen.vista("x").setItem(claveCola(UID), JSON.stringify({ version: 1, ops: [
            { id: "v1", op: "ponerDia", args: { fecha: D, valor: 5 }, creada: T0 - 1, claves: [DIARIO], estado: "pendiente" },
          ] }));
          A.retenerFotos = true;
          A.apartarPrimeras = true;
          const a = A.pestana();
          a.motor.iniciar();
          await m.avanzar(1000);
          const trasEnviar = { creada: diasNube(nube), cola: estadosCola(a) };
          A.entregarPrimeras();
          await m.avanzar(0);
          const conLaVieja = { eliminada: a.motor.estado().cuentaEliminada, visto: dias(a) };
          A.soltarFotos();
          await m.avanzar(0);
          return comparar(
            {
              creada: trasEnviar.creada, trasEnviar: trasEnviar.cola, eliminada: conLaVieja.eliminada, visto: conLaVieja.visto,
              avisos: a.avisos.map((x) => x.tipo).join(","), alFinal: estadosCola(a), vistoAlFinal: dias(a), eliminadaAlFinal: a.motor.estado().cuentaEliminada,
            },
            {
              creada: json({ [D]: 5 }), trasEnviar: "ponerDia:confirmada", eliminada: false, visto: json({ [D]: 5 }),
              avisos: "", alFinal: "", vistoAlFinal: json({ [D]: 5 }), eliminadaAlFinal: false,
            }
          );
        },
      },
      {
        // Lo mismo, pero la cuenta se elimina en otro aparato antes de que llegue ninguna foto con la clave. Esta pestaña
        // solo sabe que existía por su propia transacción, y con eso una foto que dice «no existe» no basta (podría ser la
        // vieja del caso de arriba). Lo ve la transacción siguiente, que lee lo de ahora: es una cuenta eliminada y no
        // vuelve a crear nada. Es el precio del arreglo de arriba, no el fallo: antes, esta foto ya bastaba (sin el arreglo,
        // este caso falla en `conLaFoto`, que sale true). Lo que fija es que lo que se pierde es poco: entre la foto y la
        // transacción siguiente, la pestaña sigue enseñando su cambio confirmado (encima de la base vacía, como arriba), y
        // la transacción siguiente lo recupera sin escribir nada.
        nombre: "Una clave que solo se sabe creada por una transacción de aquí: la cuenta eliminada la ve la transacción siguiente, sin volver a crearla",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          A.almacen.vista("x").setItem(claveCola(UID), JSON.stringify({ version: 1, ops: [
            { id: "v1", op: "ponerDia", args: { fecha: D, valor: 5 }, creada: T0 - 1, claves: [DIARIO], estado: "pendiente" },
          ] }));
          A.retenerFotos = true;
          A.apartarPrimeras = true;
          const a = A.pestana();
          a.motor.iniciar();
          await m.avanzar(1000);
          A.entregarPrimeras();
          await m.avanzar(0);
          nube.borrarTodo();
          A.soltarFotos();
          await m.avanzar(0);
          const conLaFoto = a.motor.estado().cuentaEliminada;
          const vistoTrasLaFoto = dias(a);
          a.motor.hacer("ponerDia", { fecha: "d2", valor: 2 });
          await m.avanzar(1500);
          return comparar(
            { conLaFoto, vistoTrasLaFoto, eliminada: a.motor.estado().cuentaEliminada, avisos: a.avisos.map((x) => x.tipo).join(","), nube: nube.texto(DIARIO) },
            { conLaFoto: false, vistoTrasLaFoto: json({ [D]: 5 }), eliminada: true, avisos: "cuentaEliminada", nube: null }
          );
        },
      },
      {
        // «Eliminar cuenta» en este aparato: se paran las escuchas y se pausan las escrituras mientras la transacción ya
        // ha leído. La pausa se mira después de leer: no se escribe nada. Al terminar, se cierra borrando la cola.
        nombre: "Eliminar cuenta aquí: con la pausa puesta a mitad de una transacción no se escribe nada; luego se cierra y se borra la cola",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          const a = await abrir(m, A);
          nube.alLeer = async () => {
            a.motor.dejarDeEscuchar();
            a.nube.pausarEscrituras("Eliminando la cuenta");
          };
          a.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          await m.avanzar(1500);
          const durante = { nube: nube.texto(DIARIO), cola: estadosCola(a), consola: a.consola.some((x) => x.includes("apartado")) };
          nube.alLeer = null;
          nube.escribirACiegas(DIARIO, JSON.stringify({ version: 1, dias: { otro: 1 } }));
          await m.avanzar(0);
          const sinEscuchar = dias(a);
          a.motor.cerrar({ borrarCola: true });
          await m.avanzar(60000);
          return comparar(
            { ...durante, sinEscuchar, cola: durante.cola, colaFinal: a.almacenLocal.getItem(claveCola(UID)), nubeFinal: diasNube(nube) },
            { nube: null, cola: "ponerDia:pendiente", consola: false, sinEscuchar: json({ [D]: 1 }), colaFinal: null, nubeFinal: json({ otro: 1 }) }
          );
        },
      },
      {
        // Cerrar sesión con una transacción en marcha: lo que llegue tarde no toca nada de este aparato (ni recrea la
        // cola borrada ni avisa a nadie). El servidor sí recibe ese cambio: ya había salido.
        nombre: "Cerrar sesión: lo que llega tarde de la sesión anterior no toca nada (la cola borrada no reaparece)",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          const a = await abrir(m, A);
          let soltar;
          const espera = new Promise((r) => { soltar = r; });
          nube.alLeer = () => espera;
          const vistos = [];
          a.motor.suscribirEstado((e) => vistos.push(e.cerrado));
          a.motor.hacer("ponerDia", { fecha: D, valor: 1 });
          await m.avanzar(1500);
          a.motor.cerrar({ borrarCola: true });
          const trasCerrar = vistos.length;
          soltar();
          await m.avanzar(5000);
          return comparar(
            { cola: a.almacenLocal.getItem(claveCola(UID)), nube: diasNube(nube), avisosTras: vistos.length - trasCerrar, ultimo: vistos[vistos.length - 1], hacer: await resultadoDe(Promise.resolve().then(() => a.motor.hacer("ponerDia", { fecha: "x", valor: 1 }))) },
            { cola: null, nube: json({ [D]: 1 }), avisosTras: 0, ultimo: true, hacer: "El motor de sincronización está cerrado" }
          );
        },
      },
      {
        // Un fallo que crea una operación cada 480 ms (125 por minuto). Mientras dura, se envía igualmente (agrupar nunca
        // retrasa más de 5 s). Con la operación 370 (a los 177,6 s) el minuto más antiguo llega a 121 (las 0..120) y los
        // otros dos tienen 125: se para de enviar, y el último cambio se queda en la cola. Con la 369, aquel minuto tenía
        // 120 (las 0..119): aún no.
        nombre: "Ritmo anormal: más de 120 cambios por minuto durante 3 minutos paran el envío (y no antes)",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const a = await abrir(m, crearAparato(m, nube));
          let en369 = null;
          for (let k = 0; k <= 370; k++) {
            a.motor.hacer("ponerDia", { fecha: D, valor: k });
            if (k === 369) en369 = a.motor.estado().parado;
            if (k < 370) await m.avanzar(480);
          }
          const parado = a.motor.estado().parado;
          const llamadas = nube.llamadas;
          const enviaba = llamadas > 20;
          await m.avanzar(5 * MIN);
          return comparar(
            { en369, parado, enviaba, sinMas: nube.llamadas === llamadas, aviso: a.avisos.map((x) => x.tipo).join(","), cola: estadosCola(a) },
            { en369: false, parado: true, enviaba: true, sinMas: true, aviso: "parado", cola: "ponerDia:pendiente" }
          );
        },
      },
    ],
  };
}

// ---------- S1b: sueño, pasos y favoritos en el motor (las operaciones de verdad) ----------
// Las operaciones y las claves son las de la app (logica/cuerpo-diario.js), con el mismo registro que arma
// auth-bootstrap.jsx. Los valores esperados se han calculado a mano a partir de las reglas de §5.1:
// - el sello de cada dato es `[creada, id]` de la última operación que lo cambió; gana la más nueva;
// - «quitar» deja su sello aunque lo quitado ya no estuviera (lo hecho antes ya no vuelve);
// - unos datos sin sentido (una fecha que no lo es, unas horas que no son número) lanzan: la operación se aparta.
const REGC = crearRegistro({ claves: CLAVES_CUERPO, operaciones: OPERACIONES_CUERPO });
const DC = CLAVE_DIARIO;
const FC = CLAVE_FAVORITOS;
const F = "2026-11-19";
const F2 = "2026-11-18";
const entradaC = (id, op, args, creada) => congelar({ id, op, args, creada, claves: REGC.clavesDe({ op, args }) || [], estado: "pendiente" });
// Aplica unas entradas en orden (como la transacción o lo que se ve) y devuelve lo que queda y cada resultado.
function aplicarC(estados, entradas, ahora = T0 + HORA) {
  let e = estados;
  const res = [];
  for (const x of entradas) {
    const r = aplicarOperacion(REGC, x, e, ahora);
    if (r.apartar) {
      res.push("apartada:" + r.apartar);
      continue;
    }
    res.push(r.resultado);
    e = r.estados;
  }
  return { estados: e, resultados: res.join(",") };
}
// JSON con los campos de cada objeto ordenados: el orden en que se añaden no importa (las listas, sí).
const canon = (x) => JSON.stringify(x, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((c) => [c, v[c]])) : v));

function grupoCuerpoOperaciones() {
  return {
    grupo: "Sincronización (R4, S1b): sueño, pasos y favoritos como operaciones",
    casos: [
      {
        // o1 crea el diario (no existía) con su sello [T0, o1]; repetida (respuesta perdida) y una hecha antes (o0, T0-1)
        // salen «hechas». o2 (T0+5) quita la noche: el día se queda vacío y desaparece, pero el sello se queda; o3, que se
        // hizo antes del borrado (T0+2), ya no la trae de vuelta; o4 (T0+9) es otro borrado posterior: solo cambia el
        // sello. o5 (fecha «ayer») y o6 (horas «mucho») lanzan y se apartan.
        nombre: "Sueño: poner crea el diario con su sello; repetida o hecha antes, en silencio; quitar deja su sello y lo de antes no vuelve; datos sin sentido, apartada",
        ejecutar: () => {
          const x = aplicarC({ [DC]: null }, [
            entradaC("o1", "ponerSueno", { fecha: F, horas: 7.3, calidad: 6 }, T0),
            entradaC("o1", "ponerSueno", { fecha: F, horas: 7.3, calidad: 6 }, T0),
            entradaC("o0", "ponerSueno", { fecha: F, horas: 8, calidad: 8 }, T0 - 1),
          ]);
          const y = aplicarC(x.estados, [
            entradaC("o2", "quitarSueno", { fecha: F }, T0 + 5),
            entradaC("o3", "ponerSueno", { fecha: F, horas: 8, calidad: 8 }, T0 + 2),
            entradaC("o4", "quitarSueno", { fecha: F }, T0 + 9),
            entradaC("o5", "ponerSueno", { fecha: "ayer", horas: 7, calidad: 6 }, T0 + 10),
            entradaC("o6", "ponerSueno", { fecha: F, horas: "mucho", calidad: 6 }, T0 + 11),
          ]);
          return comparar(
            { r1: x.resultados, tras1: canon(x.estados[DC]), r2: y.resultados, fin: canon(y.estados[DC]) },
            {
              r1: "aplicada,hecha,hecha",
              // 7,3 h → 29,2 cuartos → 29 → 7,25 h (redondearCuarto, como siempre).
              tras1: canon({ version: 2, dias: { [F]: { sueno: { horas: 7.25, calidad: 6 } } }, _sellos: { [`dias.${F}.sueno`]: [T0, "o1"] } }),
              r2: "aplicada,hecha,aplicada,apartada:lanza,apartada:lanza",
              fin: canon({ version: 2, dias: {}, _sellos: { [`dias.${F}.sueno`]: [T0 + 9, "o4"] } }),
            }
          );
        },
      },
      {
        // p1 pone 8420 pasos y p2 el sueño del mismo día: son datos distintos, se quedan los dos. p0 quitaba los pasos,
        // pero se hizo antes que p1 (T0-5): hecha. p3: 0 pasos es un dato («no anduve»), no un hueco. p4 lanza. p5 (T0+4)
        // quita los pasos de F: el día se queda solo con el sueño.
        nombre: "Pasos: sueño y pasos del mismo día son datos distintos; 0 es un dato; quitar hecho antes, en silencio; pasos que no son número, apartada",
        ejecutar: () => {
          const x = aplicarC({ [DC]: null }, [
            entradaC("p1", "ponerPasos", { fecha: F, pasos: 8420 }, T0),
            entradaC("p2", "ponerSueno", { fecha: F, horas: 7, calidad: 8 }, T0 + 1),
            entradaC("p0", "quitarPasos", { fecha: F }, T0 - 5),
            entradaC("p3", "ponerPasos", { fecha: F2, pasos: 0 }, T0 + 2),
            entradaC("p4", "ponerPasos", { fecha: F2, pasos: "muchos" }, T0 + 3),
            entradaC("p5", "quitarPasos", { fecha: F }, T0 + 4),
          ]);
          return comparar(
            { resultados: x.resultados, doc: canon(x.estados[DC]) },
            {
              resultados: "aplicada,aplicada,hecha,aplicada,apartada:lanza,aplicada",
              doc: canon({
                version: 2,
                dias: { [F]: { sueno: { horas: 7, calidad: 8 } }, [F2]: { pasos: 0 } },
                _sellos: { [`dias.${F}.pasos`]: [T0 + 4, "p5"], [`dias.${F}.sueno`]: [T0 + 1, "p2"], [`dias.${F2}.pasos`]: [T0 + 2, "p3"] },
              }),
            }
          );
        },
      },
      {
        // f1 pone una estrella y f2 otra (arriba la nueva). f1 repetida no la quita (es «pon», no «alterna»): hecha. f3
        // (T0+5) quita la primera; f0 la ponía, pero se hizo antes (T0+3): no vuelve. f4, de un tipo que no existe, lanza.
        nombre: "Favoritos: poner (arriba la nueva) y quitar con sello; repetida, en silencio y sin quitarla; puesta antes de quitarla, no vuelve; tipo desconocido, apartada",
        ejecutar: () => {
          const x = aplicarC({ [FC]: null }, [
            entradaC("f1", "ponerFavorito", { favorito: { id: "ce-prot", tipo: "pre" } }, T0),
            entradaC("f2", "ponerFavorito", { favorito: { id: "c1", tipo: "cons", spec: { pregunta: "p" } } }, T0 + 1),
            entradaC("f1", "ponerFavorito", { favorito: { id: "ce-prot", tipo: "pre" } }, T0),
          ]);
          const orden = x.estados[FC].lista.map((f) => f.id).join(",");
          const y = aplicarC(x.estados, [
            entradaC("f3", "quitarFavorito", { id: "ce-prot" }, T0 + 5),
            entradaC("f0", "ponerFavorito", { favorito: { id: "ce-prot", tipo: "pre" } }, T0 + 3),
            entradaC("f4", "ponerFavorito", { favorito: { id: "z", tipo: "raro" } }, T0 + 6),
          ]);
          return comparar(
            { r1: x.resultados, orden, r2: y.resultados, doc: canon(y.estados[FC]) },
            {
              r1: "aplicada,aplicada,hecha", orden: "c1,ce-prot", r2: "aplicada,hecha,apartada:lanza",
              doc: canon({ version: 1, lista: [{ id: "c1", tipo: "cons", spec: { pregunta: "p" } }], _sellos: { "lista.ce-prot": [T0 + 5, "f3"], "lista.c1": [T0 + 1, "f2"] } }),
            }
          );
        },
      },
      {
        // Compactar (§5.4): una operación nueva sustituye en la cola a una pendiente si toca el mismo dato. Quitar la noche
        // sustituye a ponerla; los pasos del mismo día, otra noche u otra estrella, no (son otros datos).
        nombre: "Compactar: la nueva sustituye a la pendiente solo si toca el mismo dato (la misma noche, los mismos pasos, la misma estrella)",
        ejecutar: () => {
          const ponerF = entradaC("v1", "ponerSueno", { fecha: F, horas: 7, calidad: 6 }, T0);
          const pasosF = entradaC("v2", "ponerPasos", { fecha: F, pasos: 100 }, T0 + 1);
          const favC1 = entradaC("v3", "ponerFavorito", { favorito: { id: "c1", tipo: "pre" } }, T0 + 2);
          return comparar(
            {
              quitarNoche: cubre(REGC, entradaC("n1", "quitarSueno", { fecha: F }, T0 + 10), ponerF),
              otraNoche: cubre(REGC, entradaC("n2", "ponerSueno", { fecha: F2, horas: 8, calidad: 8 }, T0 + 10), ponerF),
              pasosNoSueno: cubre(REGC, entradaC("n3", "ponerPasos", { fecha: F, pasos: 200 }, T0 + 10), ponerF),
              masPasos: cubre(REGC, entradaC("n4", "ponerPasos", { fecha: F, pasos: 1100 }, T0 + 10), pasosF),
              quitarEstrella: cubre(REGC, entradaC("n5", "quitarFavorito", { id: "c1" }, T0 + 10), favC1),
              otraEstrella: cubre(REGC, entradaC("n6", "quitarFavorito", { id: "c2" }, T0 + 10), favC1),
              datos: REGC.datosDe(ponerF).join("|"),
            },
            {
              quitarNoche: true, otraNoche: false, pasosNoSueno: false, masPasos: true, quitarEstrella: true, otraEstrella: false,
              datos: `${DC}|dias.${F}.sueno`,
            }
          );
        },
      },
      {
        // Las migraciones de siempre son las del motor: deterministas y conservan lo que no conocen, también `_sellos`
        // (si no, cada foto los borraría). Los pasos «12» (texto) se limpian a 12, como antes, y el diario pasa a la 2 (C4). Una versión mayor lanza el
        // error de versiones (el motor bloquea la app, R12).
        nombre: "Las claves en el motor: la migración de siempre conserva _sellos y lo desconocido, da siempre lo mismo y no acepta una versión mayor",
        ejecutar: () => {
          const guardado = { version: 1, dias: { [F]: { pasos: "12" } }, _sellos: { x: [1, "a"] }, otro: 3 };
          const migrado = CLAVES_CUERPO[DC].migrar(guardado);
          const favs = CLAVES_CUERPO[FC].migrar({ version: 1, lista: [{ id: "a", tipo: "pre" }], _sellos: { "lista.a": [1, "a"] } });
          let mayor = "no lanza";
          try {
            CLAVES_CUERPO[DC].migrar({ version: 3, dias: {} });
          } catch (e) {
            mayor = e && e.versionMayor ? "versionMayor" : String(e && e.message);
          }
          return comparar(
            { migrado: canon(migrado), igual: iguales(migrado, CLAVES_CUERPO[DC].migrar(guardado)), favs: canon(favs), mayor, claves: REGC.clavesFijas().join(",") },
            {
              migrado: canon({ version: 2, dias: { [F]: { pasos: 12 } }, _sellos: { x: [1, "a"] }, otro: 3 }), igual: true,
              favs: canon({ version: 1, lista: [{ id: "a", tipo: "pre" }], _sellos: { "lista.a": [1, "a"] } }), mayor: "versionMayor",
              claves: `${DC},${FC}`,
            }
          );
        },
      },
    ],
  };
}

function grupoCuerpoDosAparatos() {
  // Dos aparatos con la misma cuenta y el registro de la app (sueño, pasos y favoritos).
  async function dosCuerpo() {
    const m = crearMundo();
    const nube = crearNube(m);
    const A = crearAparato(m, nube, { nombre: "a" });
    const B = crearAparato(m, nube, { nombre: "b" });
    const a = await abrir(m, A, { registro: REGC }, [DC, FC]);
    const b = await abrir(m, B, { registro: REGC }, [DC, FC]);
    return { m, nube, A, B, a, b };
  }
  const diaNube = (nube, f) => {
    const d = nube.doc(DC);
    return d && d.dias ? json(d.dias[f] || null) : null;
  };
  const diaDe = (p, f) => {
    const d = p.motor.valor(DC);
    return d && d.dias ? json(d.dias[f] || null) : null;
  };
  const favs = (p) => {
    const v = p.motor.valor(FC);
    return v ? v.lista.map((x) => x.id).join(",") : null;
  };
  const favsNube = (nube) => {
    const v = nube.doc(FC);
    return v ? v.lista.map((x) => x.id).join(",") : null;
  };
  return {
    grupo: "Sincronización (R4, S1b): sueño, pasos y favoritos con dos aparatos",
    casos: [
      {
        // A (el portátil), sin conexión, apunta a las 08:00 la noche de F (7 h) y 3000 pasos de ese día. B (el móvil), a
        // las 09:00, apunta la misma noche (8 h) y 5000 pasos de F2. Al volver A: la noche es la de B (hecha más tarde);
        // los pasos de A se quedan (otro dato) y los de B también. A solo escribe una vez (sus pasos), y su noche sale de la
        // cola en silencio, sin aviso.
        nombre: "El sueño de anoche desde dos aparatos: gana el apuntado más tarde aunque llegue después; los pasos de cada uno se quedan",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dosCuerpo();
          A.desconectar();
          await m.avanzar(0);
          a.motor.hacer("ponerSueno", { fecha: F, horas: 7, calidad: 6 });
          a.motor.hacer("ponerPasos", { fecha: F, pasos: 3000 });
          await m.avanzar(HORA);
          b.motor.hacer("ponerSueno", { fecha: F, horas: 8, calidad: 8 });
          b.motor.hacer("ponerPasos", { fecha: F2, pasos: 5000 });
          await m.avanzar(5000);
          const antes = diaDe(a, F);
          A.conectar();
          await m.avanzar(10000);
          return comparar(
            {
              antes, nube: diaNube(nube, F), nubeF2: diaNube(nube, F2), a: diaDe(a, F), aF2: diaDe(a, F2), b: diaDe(b, F),
              colas: estadosCola(a) + estadosCola(b), escriturasA: nube.escrituras.filter((x) => x.aparato === "a").length, avisos: a.avisos.length + b.avisos.length,
            },
            {
              antes: json({ sueno: { horas: 7, calidad: 6 }, pasos: 3000 }),
              nube: json({ sueno: { horas: 8, calidad: 8 }, pasos: 3000 }), nubeF2: json({ pasos: 5000 }),
              a: json({ sueno: { horas: 8, calidad: 8 }, pasos: 3000 }), aF2: json({ pasos: 5000 }),
              b: json({ sueno: { horas: 8, calidad: 8 }, pasos: 3000 }),
              colas: "", escriturasA: 1, avisos: 0,
            }
          );
        },
      },
      {
        // A, sin conexión, pone la estrella X (T0); B, con conexión, la Y (T0 + 1 min). Al volver A se quedan las dos (X
        // arriba: es la que llega la última). Después B, sin conexión, quita X; entretanto A pone Z. Al volver B: X fuera
        // (se quitó después de ponerla), Z e Y se quedan, y los dos aparatos lo ven igual.
        nombre: "Las estrellas en dos aparatos: dos distintas se quedan las dos; quitar una sin conexión gana a la que se puso antes",
        ejecutar: async () => {
          const { m, nube, A, B, a, b } = await dosCuerpo();
          A.desconectar();
          await m.avanzar(0);
          a.motor.hacer("ponerFavorito", { favorito: { id: "X", tipo: "pre" } });
          await m.avanzar(MIN);
          b.motor.hacer("ponerFavorito", { favorito: { id: "Y", tipo: "pre" } });
          await m.avanzar(5000);
          A.conectar();
          await m.avanzar(10000);
          const juntas = { nube: favsNube(nube), a: favs(a), b: favs(b) };
          B.desconectar();
          await m.avanzar(0);
          b.motor.hacer("quitarFavorito", { id: "X" });
          await m.avanzar(MIN);
          a.motor.hacer("ponerFavorito", { favorito: { id: "Z", tipo: "pre" } });
          await m.avanzar(5000);
          B.conectar();
          await m.avanzar(10000);
          return comparar(
            { ...juntas, nubeFin: favsNube(nube), aFin: favs(a), bFin: favs(b), colas: estadosCola(a) + estadosCola(b) },
            { nube: "X,Y", a: "X,Y", b: "X,Y", nubeFin: "Z,Y", aFin: "Z,Y", bFin: "Z,Y", colas: "" }
          );
        },
      },
      {
        // Q4: sin conexión, el cambio se guarda en la cola del aparato (localStorage). Se cierra la app (sin cerrar sesión)
        // y se vuelve a abrir aún sin conexión: la carga falla como hoy («Reintentar», D-R4-8), pero el cambio sigue en la
        // cola y sale en cuanto vuelve la red.
        nombre: "Sin conexión: el cambio espera en la cola aunque se cierre la app, y sale al volver la red con la app abierta otra vez",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube, { nombre: "a" });
          const a = await abrir(m, A, { registro: REGC }, [DC, FC]);
          A.desconectar();
          await m.avanzar(0);
          a.motor.hacer("ponerPasos", { fecha: F, pasos: 6000 });
          await m.avanzar(3000);
          const enCola = estadosCola(a);
          a.motor.cerrar();
          const otra = A.pestana({ registro: REGC });
          otra.motor.iniciar();
          await m.avanzar(0);
          const carga = await resultadoDe(otra.motor.cargar(DC));
          A.conectar();
          await m.avanzar(10000);
          return comparar(
            { enCola, carga, nube: diaNube(nube, F), cola: estadosCola(otra), ve: diaDe(otra, F) },
            { enCola: "ponerPasos:pendiente", carga: "sinConexion", nube: json({ pasos: 6000 }), cola: "", ve: json({ pasos: 6000 }) }
          );
        },
      },
      {
        // Por qué no hay «alternar»: la escritura llega, la respuesta se pierde y Firestore repite la transacción. La
        // segunda vez, ponerFavorito ve su propio sello y no hace nada (hecha): la estrella sigue puesta, una sola
        // escritura y ningún aviso (R3-M4). Con un «alternar», la repetición la habría quitado.
        nombre: "Respuesta perdida con las operaciones de verdad: la estrella repetida no se quita, una sola escritura y sin aviso",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const a = await abrir(m, crearAparato(m, nube, { nombre: "a" }), { registro: REGC }, [DC, FC]);
          nube.perderRespuesta = "repetir";
          a.motor.hacer("ponerFavorito", { favorito: { id: "X", tipo: "pre" } });
          await m.avanzar(5000);
          return comparar(
            { nube: favsNube(nube), a: favs(a), cola: estadosCola(a), avisos: a.avisos.length, escrituras: escriturasDe(nube, FC) },
            { nube: "X", a: "X", cola: "", avisos: 0, escrituras: 1 }
          );
        },
      },
    ],
  };
}

function grupoLoQueSeVe() {
  return {
    grupo: "Sincronización (R4, S1b): la cabecera, cerrar sesión y «Descargar mis datos»",
    casos: [
      {
        // resumenParaCabecera (logica/sincro-cola.js): «Sin guardar» manda sobre lo demás (apartadas; una pendiente que
        // esta copia no conoce, que es la diferencia entre `pendientes` y `porEnviar`; algo solo en la memoria; el envío
        // parado); después, «Se guardará al volver la conexión» si hay algo esperando sin conexión, o «Guardando…» con
        // ella. Las confirmadas ya están en el servidor: no cuentan. Con la app bloqueada o la cuenta eliminada, nada
        // (la app enseña otra pantalla).
        nombre: "Cabecera: «Sin guardar» manda; luego «Se guardará al volver la conexión» o «Guardando…»; las confirmadas no cuentan",
        ejecutar: () => {
          const e = (x) => ({ pendientes: 0, desconocidas: 0, confirmadas: 0, apartadas: 0, soloEnMemoria: 0, sinConexion: false, parado: false, cuentaEliminada: false, bloqueado: false, cerrado: false, ...x });
          const r = [
            resumenParaCabecera(null, 0),
            resumenParaCabecera(e({}), 0),
            resumenParaCabecera(e({ confirmadas: 2 }), 0),
            resumenParaCabecera(e({ pendientes: 2 }), 2),
            resumenParaCabecera(e({ pendientes: 2, sinConexion: true }), 2),
            resumenParaCabecera(e({ pendientes: 2, apartadas: 1, sinConexion: true }), 2),
            resumenParaCabecera(e({ pendientes: 3 }), 2),
            resumenParaCabecera(e({ pendientes: 1, soloEnMemoria: 1 }), 1),
            resumenParaCabecera(e({ pendientes: 5, parado: true }), 5),
            resumenParaCabecera(e({ apartadas: 1, bloqueado: true }), 0),
            resumenParaCabecera(e({ pendientes: 1, cuentaEliminada: true }), 1),
          ].map(String).join(",");
          return comparar({ r }, { r: "null,null,null,guardando,sinConexion,sinGuardar,sinGuardar,sinGuardar,sinGuardar,null,null" });
        },
      },
      {
        // Dos pestañas del mismo aparato, sin conexión: la nueva (con `sumar`) hace una suma y apunta un día; la vieja (sin
        // `sumar`, de antes de actualizar) puede enviar el día (1) pero no la suma, que para ella es un cambio sin guardar.
        // La nueva puede enviar las dos (2) y no tiene nada sin guardar. Con la red de vuelta, una cosa que el servidor
        // rechaza siempre se aparta y sale en `sinGuardar` con su motivo; lo demás ha salido (porEnviar 0).
        nombre: "porEnviar y sinGuardar: lo que esta copia no conoce y lo apartado no cuentan para enviar y salen como sin guardar",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          const nueva = await abrir(m, A, { idPestana: "t1" });
          const vieja = await abrir(m, A, { idPestana: "t2", ids: "v", registro: registroDePrueba({ sin: ["sumar"] }) });
          A.desconectar();
          await m.avanzar(0);
          nueva.motor.hacer("sumar", { cantidad: 500 });
          nueva.motor.hacer("ponerDia", { fecha: "d1", valor: 1 });
          await m.avanzar(2000);
          const viejaVe = `${vieja.motor.porEnviar()}|${vieja.motor.sinGuardar().map((x) => `${x.op}:${x.motivo}`).join(",")}|${vieja.motor.estado().pendientes}`;
          const nuevaVe = `${nueva.motor.porEnviar()}|${nueva.motor.sinGuardar().length}`;
          A.conectar();
          nube.rechazar = (clave) => (clave === LISTA ? "permission-denied" : null);
          nueva.motor.hacer("crearCosa", { cosa: { id: "c1", nombre: "x" } });
          await m.avanzar(10000);
          return comparar(
            { viejaVe, nuevaVe, apartada: nueva.motor.sinGuardar().map((x) => `${x.op}:${x.estado}:${x.motivo}`).join(","), porEnviar: nueva.motor.porEnviar(), suma: nube.doc(SUMA) && nube.doc(SUMA).total },
            { viejaVe: "1|sumar:desconocida|2", nuevaVe: "2|0", apartada: "crearCosa:apartada:rechazada", porEnviar: 0, suma: 500 }
          );
        },
      },
      {
        // esperarEnvio («Descargar mis datos», §5.11): con conexión, envía ya y resuelve cuando ha salido todo; sin
        // conexión, rechaza al cumplirse el plazo (5 s aquí), y la descarga falla como cualquier lectura; sin nada que
        // enviar, resuelve al momento; con el motor cerrado, rechaza al momento.
        nombre: "esperarEnvio: con conexión resuelve cuando ha salido todo; sin conexión rechaza al cumplirse el plazo; cerrado, al momento",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const A = crearAparato(m, nube);
          const a = await abrir(m, A);
          a.motor.hacer("ponerDia", { fecha: "d1", valor: 1 });
          const p1 = resultadoDe(a.motor.esperarEnvio());
          await m.avanzar(3000);
          const conRed = await p1;
          const nube1 = diasNube(nube);
          A.desconectar();
          await m.avanzar(0);
          a.motor.hacer("ponerDia", { fecha: "d2", valor: 2 });
          const p2 = resultadoDe(a.motor.esperarEnvio({ limiteMs: 5000 }));
          await m.avanzar(6000);
          const sinRed = await p2;
          A.conectar();
          await m.avanzar(5000);
          const p3 = resultadoDe(a.motor.esperarEnvio());
          await m.avanzar(0);
          const vacio = await p3;
          a.motor.cerrar();
          const cerrado = await resultadoDe(a.motor.esperarEnvio());
          return comparar(
            { conRed, nube1, sinRed, vacio, nubeFin: diasNube(nube), cerrado },
            {
              conRed: "ok", nube1: json({ d1: 1 }), sinRed: "Los cambios de este aparato no han podido salir a tiempo (¿sin conexión?)",
              vacio: "ok", nubeFin: json({ d1: 1, d2: 2 }), cerrado: "El motor de sincronización está cerrado",
            }
          );
        },
      },
      {
        // Revisión de S1b, S3: con el envío parado por un ritmo anormal (el mismo fallo de 125 cambios por minuto que el
        // caso de la parada), esperarEnvio ya no rechaza: no va a salir nada más y todo lo pendiente está en sinGuardar,
        // así que «Descargar mis datos» puede seguir con ello aparte. Lo pendiente es solo el último cambio (k = 370, el
        // que provoca la parada): los anteriores del mismo día o han salido o los ha sustituido él en la cola (compactar).
        nombre: "Con el envío parado por un ritmo anormal, esperarEnvio resuelve y lo pendiente sale en sinGuardar",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const a = await abrir(m, crearAparato(m, nube));
          for (let k = 0; k <= 370; k++) {
            a.motor.hacer("ponerDia", { fecha: "dp", valor: k });
            if (k < 370) await m.avanzar(480);
          }
          const parado = a.motor.estado().parado;
          const r = await resultadoDe(a.motor.esperarEnvio());
          return comparar(
            { parado, r, sinGuardar: a.motor.sinGuardar().map((x) => `${x.op}:${x.estado}:${x.args.valor}:${x.motivo}`).join(","), porEnviar: a.motor.porEnviar(), colaSinMotivo: a.cola().ops.every((x) => !x.motivo) },
            { parado: true, r: "ok", sinGuardar: "ponerDia:pendiente:370:parado", porEnviar: 1, colaSinMotivo: true }
          );
        },
      },
      {
        // D-R4-2: si al hacerlo ya se ve que lo editado no existe (lo borró el otro aparato y ya llegó su foto), `hacer`
        // devuelve «descartada», no guarda nada y avisa por el mismo camino que cuando descarta el servidor.
        nombre: "Descartada en este mismo aparato: el mismo aviso que cuando la descarta el servidor (D-R4-2), y no se guarda ni se envía",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          const a = await abrir(m, crearAparato(m, nube));
          const r = a.motor.hacer("editarCosa", { id: "no-existe", cambios: { nombre: "x" } });
          await m.avanzar(3000);
          return comparar(
            { resultado: r.resultado, avisos: a.avisos.map((x) => `${x.tipo}:${x.op}`).join(","), cola: estadosCola(a), llamadas: nube.llamadas },
            { resultado: DESCARTADA, avisos: "descartada:editarCosa", cola: "", llamadas: 0 }
          );
        },
      },
    ],
  };
}

// Lo que usan los casos de las claves que pasan al motor después de Cuerpo (validacion/sincro-datos-pruebas.js, R4, S2):
// la misma nube falsa, los mismos aparatos y las mismas utilidades.
export {
  comparar, json, T0, MIN, HORA, DIA, crearMundo, crearNube, crearAparato, abrir, estadosCola, escriturasDe, resultadoDe, canon,
  registroDePrueba, UID, DIARIO as DIARIO_PRUEBA, LISTA as LISTA_PRUEBA,
};
