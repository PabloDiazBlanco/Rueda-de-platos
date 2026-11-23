// ---------- El entreno como operaciones del motor de sincronización (R4, subtarea S3) ----------
// Módulo de lógica pura (sin JSX, sin React, sin Firebase). Diseño: local/auditoria-2026-11/15-r4-s3-entreno.md (versión
// 2.1, aprobado por Pablo el 22-nov-2026), que parte del general de R4 (13-r4-diseno-sincronizacion.md, §5.6 «Entreno»).
// El motor y cómo se pasa una clave a él: documentacion/sincronizacion.md; el área: documentacion/entreno.md.
//
// Hasta R4 el entreno guardaba a su manera (ui/estado/entreno.js): el entreno en curso se subía entero cada 2,5 s, lo
// terminado esperaba en una cola propia del aparato, y el catálogo (rutinas, ejercicios propios, ajustes) y el índice se
// guardaban enteros desde la memoria. Con dos aparatos se pisaban: una rutina cambiada en uno la borraba el otro al
// guardar otra cosa, y el índice (la única lista de los meses con entrenos) se podía quedar sin un mes. Aquí está cada cosa
// que se puede hacer como una **operación con nombre**, con las reglas de siempre (sincro-operaciones.js, cabecera):
// deterministas, idempotentes, crear y editar distintas, un sello por dato, toda operación deja marca.
//
// Hay dos clases:
// - **por la cola** (`motor.hacer`): el catálogo dato a dato, el entreno en curso y terminarlo. Funcionan sin conexión;
//   terminar, también en un mes que el aparato aún no ha podido leer (`sinCargar`, §2.2 del diseño);
// - **directas** (`motor.directa`, `soloDirecta`): lo que necesita leer **todos** los meses (corregir o borrar un entreno
//   pasado, importar, deshacer una importación, rehacer el índice). Cada una es una sola transacción, con conexión, que
//   cambia lo que tenga que cambiar y rehace el índice con todo lo leído: nunca queda un estado a medias. Hoy ya pedían
//   conexión (D5 del diseño).
//
// En S3a nada de la app usa este módulo todavía: el entreno entra en el registro del motor (logica/sincro-registro.js) en
// S3b, que conecta ui/estado/entreno.js. Mientras, sus casos están en validacion/entreno-sincro-pruebas.js.
//
// Los sellos (cada ruta es solo la etiqueta del dato; ver sincro-sellos.js):
// - catálogo: `rutinas.<id>` y `propios.<id>` (el objeto: al crearlo y al quitarlo), `rutinas.<id>.<campo>`,
//   `propios.<id>.<campo>`, `personalizados.<ejercicio>.<campo>`, `ajustes.<campo>`, `aviso.<campo>`, `aviso.grupos.<grupo>`
//   e `importaciones.<lote>` (al deshacerla);
// - borrador: `sesion` (la sesión en curso entera: se queda entera con el último cambio) y `cerrada.<id>` (esa sesión se
//   terminó o se descartó: ya no vuelve a estar en curso en ningún aparato, D3);
// - meses: `sesiones.<id>` (al meterla y al quitarla), `sesiones.<id>.<campo>` y `sesiones.<id>.series.<serie>(.<campo>)`
//   (lo corregido en un entreno pasado).
// El índice no lleva sellos: es una caché de los meses (§4 del diseño), que nunca escribe la memoria de un aparato.

import { gana, conSello, selloDe, podarSellos, normalizarSello, compararSellos, iguales, SELLO_CERO } from "sincro-sellos";
import { APLICADA, HECHA, DESCARTADA, REPETIR } from "sincro-operaciones";
import {
  CLAVE_CATALOGO, CLAVE_INDICE, CLAVE_BORRADOR, claveMes, mesDe, migrarCatalogo, migrarBorrador, migrarMes, catalogoVacio,
  reconstruirIndice, anotarSesionMotor, migrarIndiceMotor, mesesDelIndice, decidirBorradorAlCargar, borradorParaSubir,
  VERSION_BORRADOR,
} from "entreno-almacen";
import { ejercicioPorId } from "entreno-ejercicios";
import { cambiosEntre, cambiosParaEditar } from "datos-operaciones";

export { CLAVE_CATALOGO, CLAVE_INDICE, CLAVE_BORRADOR };

const CAT = CLAVE_CATALOGO;
const IND = CLAVE_INDICE;
const BOR = CLAVE_BORRADOR;

const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const esTexto = (x) => typeof x === "string" && x.length > 0;
const esId = esTexto;
const lista = (x) => (Array.isArray(x) ? x : []);
// Un nombre de campo que se puede editar (los de la app son identificadores; `__proto__` cambiaría el prototipo).
const esCampo = (c) => typeof c === "string" && /^[A-Za-z_$][\w$]*$/.test(c) && c !== "__proto__";
const esMes = (m) => typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
const esPeso = (p) => p === null || p === undefined || (typeof p === "number" && Number.isFinite(p));

// Unos datos que no tienen sentido son un fallo del código, no del usuario: la operación lanza, `motor.hacer` devuelve
// «error» (o `motor.directa` falla) y no se guarda nada (como en cuerpo-diario.js y datos-operaciones.js).
function exigir(condicion, texto) {
  if (!condicion) throw new Error(texto);
}

const hecha = () => ({ resultado: HECHA });
const descartada = () => ({ resultado: DESCARTADA });
const aplicada = (estados) => ({ resultado: APLICADA, estados });
const ganaTodas = (ctx, doc, rutas) => rutas.every((r) => gana(ctx, doc, r));
const dato = (clave, ruta) => `${clave}|${ruta}`;
const tieneSello = (doc, ruta) => compararSellos(selloDe(doc, ruta), SELLO_CERO) !== 0;
// El sello de `ruta` pasa a ser el de la operación solo si es más nuevo; si no, se queda el que había. Lo usan los cierres
// del borrador: vaciarlo es definitivo (D3) aunque otro aparato lo tocara después, pero sin que el sello `sesion` vaya hacia
// atrás (lo que llegue después se sigue ordenando por la hora de verdad del último cambio).
const conSelloSiGana = (doc, ruta, ctx) => (gana(ctx, doc, ruta) ? conSello(doc, ruta, ctx) : doc);

// ---------- Las claves ----------

// Los meses del entreno: el mismo patrón que las reglas de Firestore (firestore.rules) y que logica/versiones.js, anclado y
// con el prefijo (si no, una clave que solo lo contuviera sería del motor). Solo de 1970 a 2099 (`ANIO_MIN_ENTRENO` y
// `ANIO_MAX_ENTRENO`, entreno-calculo.js): con otra fecha, `claveMes` da una clave que el motor no lleva y la operación no
// se puede ni preparar.
export const PATRON_MES_ENTRENO = /^rueda-de-platos:entreno-(19[7-9][0-9]|20[0-9][0-9])-(0[1-9]|1[0-2])-v1$/;
const PREFIJO_MES = "rueda-de-platos:entreno-";
export const mesDeClave = (clave) => clave.slice(PREFIJO_MES.length, PREFIJO_MES.length + 7);

// Los cierres del borrador viajan en cada envío del entreno en curso, que es lo que más se envía (~40-60 veces por hora de
// entreno). Con la poda de siempre (400 días) serían ~250 sellos, ~14 KB por envío; se quedan los de los **últimos 60 días**
// (~3 KB con 4-5 entrenos por semana; M5 de la revisión del diseño). Pasados 60 días, un `ponerBorrador` atrasado de una
// sesión cerrada casi siempre pierde igualmente contra el sello `sesion` que ponen los entrenos de después; si no hubo
// ninguno, la pantalla deja de enseñarla en curso si ya está en su mes (límite conocido, §10 del diseño).
export const DIAS_CIERRES = 60;
const DIA_MS = 24 * 60 * 60 * 1000;
export function podarBorrador(doc, ahora) {
  const podado = podarSellos(doc, ahora);
  if (!esObjeto(podado) || !esObjeto(podado._sellos)) return podado;
  const limite = ahora - DIAS_CIERRES * DIA_MS;
  let cambia = false;
  const sellos = {};
  for (const [ruta, s] of Object.entries(podado._sellos)) {
    if (ruta.startsWith("cerrada.") && normalizarSello(s)[0] < limite) cambia = true;
    else sellos[ruta] = s;
  }
  return cambia ? { ...podado, _sellos: sellos } : podado;
}

// Las claves, para el registro del motor (logica/sincro-registro.js, desde S3b). Las migraciones son las de siempre, que
// ya son deterministas y copian el documento entero (así conservan `_sellos` y lo que no conocen); la del índice es la del
// motor (entreno-almacen.js, `migrarIndiceMotor`), que no borra la señal de rehacerlo.
export const CLAVES_ENTRENO = {
  [CAT]: { migrar: (guardado) => migrarCatalogo(guardado).valor },
  [IND]: { migrar: migrarIndiceMotor },
  [BOR]: { migrar: (guardado) => migrarBorrador(guardado).valor, podar: podarBorrador },
};
export const PATRONES_ENTRENO = [
  { patron: PATRON_MES_ENTRENO, def: { migrar: (guardado, clave) => migrarMes(guardado, mesDeClave(clave)).valor } },
];

const catalogoDe = (estados) => (esObjeto(estados[CAT]) ? estados[CAT] : catalogoVacio());
const borradorDe = (estados) => (esObjeto(estados[BOR]) ? estados[BOR] : { version: VERSION_BORRADOR, sesion: null });
const mesDoc = (estados, mes) => (esObjeto(estados[claveMes(mes)]) ? estados[claveMes(mes)] : migrarMes(null, mes).valor);

// ---------- Editar campos (como en datos-operaciones.js) ----------

// Los campos que cambia una «editar»: `cambios` (campo → valor nuevo) y `quitar` (los que se dejan vacíos). Un campo no
// puede ir en los dos, e `id` no se edita.
function camposEditados(a, nombre) {
  exigir(a && esObjeto(a.cambios), `${nombre}: cambios no válidos`);
  exigir(a.quitar === undefined || (Array.isArray(a.quitar) && a.quitar.every(esCampo)), `${nombre}: quitar no válido`);
  const cambios = Object.entries(a.cambios);
  const quitar = a.quitar || [];
  exigir(cambios.every(([c]) => esCampo(c) && c !== "id") && !quitar.includes("id"), `${nombre}: un campo no se puede editar`);
  exigir(!quitar.some((c) => Object.prototype.hasOwnProperty.call(a.cambios, c)), `${nombre}: un campo cambia y se quita a la vez`);
  return { cambios, quitar };
}
// Los campos editados que ganan (la operación es más nueva que el sello del campo y que los de `padres`), con su sello ya
// puesto en `doc`. Los que pierden se descartan en silencio y el resto sigue (§5.1, regla 4 del diseño 13). `ganan` se
// aplica con `aplicarCampos`.
function camposQueGanan(doc, { cambios, quitar }, ctx, rutaDe, padres = []) {
  let d = doc;
  const ganan = { cambios: [], quitar: [] };
  const mirar = (campo) => {
    if (!ganaTodas(ctx, d, [...padres, rutaDe(campo)])) return false;
    d = conSello(d, rutaDe(campo), ctx);
    return true;
  };
  for (const [campo, valor] of cambios) if (mirar(campo)) ganan.cambios.push([campo, valor]);
  for (const campo of quitar) if (mirar(campo)) ganan.quitar.push(campo);
  return { ganan, doc: d, cambia: ganan.cambios.length + ganan.quitar.length > 0 };
}
function aplicarCampos(objeto, ganan) {
  const o = { ...objeto };
  for (const [campo, valor] of ganan.cambios) o[campo] = valor;
  for (const campo of ganan.quitar) delete o[campo];
  return o;
}
const datosDeEdicion = (clave, a, rutaDe) => {
  if (!a || !esObjeto(a.cambios)) return null;
  return [...Object.keys(a.cambios), ...lista(a.quitar)].map((c) => dato(clave, rutaDe(c)));
};

// ---------- Catálogo (por la cola) ----------
// Rutinas y ejercicios propios son objetos con id dentro de una lista: crear lleva el objeto entero y no hace nada si ese id
// ya está (o si un cambio más nuevo lo quitó); editar lleva solo los campos cambiados desde que se abrió el editor y se
// descarta si ya no está (lo borró el otro aparato: aviso de D-R4-2). Personalizar un ejercicio, los ajustes y el estado de
// los avisos son de la cuenta: editarlos los crea si faltan.

const rutaObjeto = (campoLista, id) => `${campoLista}.${id}`;
const rutaCampo = (campoLista, id) => (campo) => `${campoLista}.${id}.${campo}`;
const conId = (id) => (o) => esObjeto(o) && o.id === id;

function crearEnCatalogo(campoLista, nombre, arg) {
  return {
    claves: () => [CAT],
    aplicar(estados, a, ctx) {
      const obj = a && a[arg];
      exigir(esObjeto(obj) && esId(obj.id), `${nombre}: ${arg} no válido`);
      const doc = catalogoDe(estados);
      const objetos = lista(doc[campoLista]);
      if (objetos.some(conId(obj.id)) || !gana(ctx, doc, rutaObjeto(campoLista, obj.id))) return hecha();
      return aplicada({ [CAT]: { ...conSello(doc, rutaObjeto(campoLista, obj.id), ctx), [campoLista]: [...objetos, { ...obj }] } });
    },
  };
}
function editarEnCatalogo(campoLista, nombre) {
  return {
    claves: () => [CAT],
    datos: (a) => (a && esId(a.id) ? datosDeEdicion(CAT, a, rutaCampo(campoLista, a.id)) : null),
    aplicar(estados, a, ctx) {
      exigir(a && esId(a.id), `${nombre}: id no válido`);
      const campos = camposEditados(a, nombre);
      const doc = catalogoDe(estados);
      const objetos = lista(doc[campoLista]);
      if (!objetos.some(conId(a.id))) return descartada();
      const r = camposQueGanan(doc, campos, ctx, rutaCampo(campoLista, a.id), [rutaObjeto(campoLista, a.id)]);
      if (!r.cambia) return hecha();
      // A todos los que tengan ese id (no debería haber más de uno), como el `map` de hoy.
      return aplicada({ [CAT]: { ...r.doc, [campoLista]: objetos.map((o) => (conId(a.id)(o) ? aplicarCampos(o, r.ganan) : o)) } });
    },
  };
}

// Un objeto de la cuenta (los ajustes, el aviso, la personalización de un ejercicio): cada campo con su sello.
function editarObjetoDeCuenta(doc, objeto, cambios, ctx, rutaDe) {
  let d = doc;
  const o = { ...(esObjeto(objeto) ? objeto : {}) };
  let cambia = false;
  for (const [campo, valor] of cambios) {
    if (!gana(ctx, d, rutaDe(campo))) continue;
    d = conSello(d, rutaDe(campo), ctx);
    o[campo] = valor;
    cambia = true;
  }
  return { objeto: o, doc: d, cambia };
}

const OPERACIONES_CATALOGO = {
  crearRutina: crearEnCatalogo("rutinas", "crearRutina", "rutina"),
  editarRutina: editarEnCatalogo("rutinas", "editarRutina"),
  quitarRutina: {
    claves: () => [CAT],
    aplicar(estados, a, ctx) {
      exigir(a && esId(a.id), "quitarRutina: id no válido");
      const doc = catalogoDe(estados);
      const ruta = rutaObjeto("rutinas", a.id);
      if (!gana(ctx, doc, ruta)) return hecha();
      // Deja su sello aunque ya no esté: una edición o una creación atrasadas de esa rutina no la vuelven a poner.
      return aplicada({ [CAT]: { ...conSello(doc, ruta, ctx), rutinas: lista(doc.rutinas).filter((r) => !conId(a.id)(r)) } });
    },
  },
  crearPropio: crearEnCatalogo("propios", "crearPropio", "ejercicio"),
  editarPropio: editarEnCatalogo("propios", "editarPropio"),
  // Un propio no se borra: se archiva, para que las sesiones antiguas sigan sabiendo cómo se llamaba.
  archivarPropio: {
    claves: () => [CAT],
    datos: (a) => (a && esId(a.id) ? [dato(CAT, `propios.${a.id}.archivado`)] : null),
    aplicar(estados, a, ctx) {
      exigir(a && esId(a.id), "archivarPropio: id no válido");
      return OPERACIONES_CATALOGO.editarPropio.aplicar(estados, { id: a.id, cambios: { archivado: true } }, ctx);
    },
  },
  // Favorito, nota fija y descanso de un ejercicio (de la biblioteca o propio). El favorito llega con su valor, nunca como
  // «alternar» (repetido, deshace).
  personalizar: {
    claves: () => [CAT],
    datos: (a) => (a && esId(a.id) && esObjeto(a.cambios) ? Object.keys(a.cambios).map((c) => dato(CAT, `personalizados.${a.id}.${c}`)) : null),
    aplicar(estados, a, ctx) {
      exigir(a && esId(a.id) && a.id !== "__proto__" && esObjeto(a.cambios), "personalizar: datos no válidos");
      const cambios = Object.entries(a.cambios);
      exigir(cambios.every(([c]) => esCampo(c)), "personalizar: un campo no se puede editar");
      const doc = catalogoDe(estados);
      const personalizados = esObjeto(doc.personalizados) ? doc.personalizados : {};
      const r = editarObjetoDeCuenta(doc, personalizados[a.id], cambios, ctx, (c) => `personalizados.${a.id}.${c}`);
      if (!r.cambia) return hecha();
      return aplicada({ [CAT]: { ...r.doc, personalizados: { ...personalizados, [a.id]: r.objeto } } });
    },
  },
  editarAjustes: {
    claves: () => [CAT],
    datos: (a) => (a && esObjeto(a.cambios) ? Object.keys(a.cambios).map((c) => dato(CAT, `ajustes.${c}`)) : null),
    aplicar(estados, a, ctx) {
      exigir(a && esObjeto(a.cambios), "editarAjustes: cambios no válidos");
      const cambios = Object.entries(a.cambios);
      exigir(cambios.every(([c]) => esCampo(c)), "editarAjustes: un campo no se puede editar");
      const doc = catalogoDe(estados);
      const r = editarObjetoDeCuenta(doc, doc.ajustes, cambios, ctx, (c) => `ajustes.${c}`);
      if (!r.cambia) return hecha();
      return aplicada({ [CAT]: { ...r.doc, ajustes: r.objeto } });
    },
  },
  // El estado de los avisos de actividad y de grupos sin entrenar: `pausa` (entera), `silenciadoHasta`, `descartadoEl` y,
  // dentro de `grupos`, cada grupo con su fecha y su sello (hoy la pantalla mandaba el mapa entero: un grupo cerrado en otro
  // aparato se perdía).
  ponerAviso: {
    claves: () => [CAT],
    datos: (a) => {
      if (!a || !esObjeto(a.cambios)) return null;
      const d = [];
      for (const [c, v] of Object.entries(a.cambios)) {
        if (c === "grupos" && esObjeto(v)) Object.keys(v).forEach((g) => d.push(dato(CAT, `aviso.grupos.${g}`)));
        else d.push(dato(CAT, `aviso.${c}`));
      }
      return d;
    },
    aplicar(estados, a, ctx) {
      exigir(a && esObjeto(a.cambios), "ponerAviso: cambios no válidos");
      const cambios = Object.entries(a.cambios);
      exigir(cambios.every(([c, v]) => esCampo(c) && (c !== "grupos" || esObjeto(v))), "ponerAviso: un campo no es válido");
      const doc = catalogoDe(estados);
      const aviso = esObjeto(doc.aviso) ? doc.aviso : {};
      let d = doc;
      const nuevo = { ...aviso };
      let cambia = false;
      for (const [campo, valor] of cambios) {
        if (campo === "grupos") {
          const grupos = { ...(esObjeto(aviso.grupos) ? aviso.grupos : {}) };
          let tocaGrupos = false;
          for (const [g, fecha] of Object.entries(valor)) {
            exigir(esCampo(g), "ponerAviso: grupo no válido");
            const ruta = `aviso.grupos.${g}`;
            if (!gana(ctx, d, ruta)) continue;
            d = conSello(d, ruta, ctx);
            grupos[g] = fecha;
            tocaGrupos = true;
          }
          if (tocaGrupos) {
            nuevo.grupos = grupos;
            cambia = true;
          }
          continue;
        }
        const ruta = `aviso.${campo}`;
        if (!gana(ctx, d, ruta)) continue;
        d = conSello(d, ruta, ctx);
        nuevo[campo] = valor;
        cambia = true;
      }
      if (!cambia) return hecha();
      return aplicada({ [CAT]: { ...d, aviso: nuevo } });
    },
  },
};

// ---------- El entreno en curso y terminarlo (por la cola) ----------

// ¿Se cerró ya esta sesión (terminada o descartada)? Por su sello en el borrador, o, para las copias de la app de antes
// del motor, por el campo `cerradas` que escribía el arreglo S0b (sus ids no se repiten: es seguro tomarlo como cierre).
export function estaCerrada(borrador, id) {
  return tieneSello(borrador, `cerrada.${id}`) || !!(esObjeto(borrador && borrador.cerradas) && borrador.cerradas[id] !== undefined);
}
// Cierra la sesión `id` en el borrador: el sello `cerrada.<id>` (si aún no está: dos pasos de las copias viejas a la vez
// dan «hecha») y, si es la que está en curso, lo vacía con `actualizado` = la hora real del cierre (para que las copias de
// antes, que comparan esa hora, no vuelvan a poner la suya). Vaciar es definitivo (D3): aunque otro aparato la tocara
// después, sin haber visto el cierre.
// Un cierre más viejo que la ventana de la poda (60 días: un entreno terminado sin conexión en un aparato que no ha vuelto a
// abrir la app en dos meses) no se sella: la poda lo quitaría al escribir, la operación volvería a ponerlo en cada foto y su
// entrada no saldría nunca de la cola (M1 de la revisión de S3a). Pasado ese tiempo, el sello `sesion` de lo que se haya hecho
// después ya protege igual.
function cerrarEnBorrador(borrador, id, hora, ctx) {
  let b = borrador;
  if (!estaCerrada(b, id) && ctx.creada >= ctx.ahora - DIAS_CIERRES * DIA_MS) b = conSello(b, `cerrada.${id}`, ctx);
  if (esObjeto(b.sesion) && b.sesion.id === id) {
    b = { ...conSelloSiGana(b, "sesion", ctx), sesion: null, actualizado: Number(hora) || 0 };
  }
  return b;
}

// Las series hechas de una sesión (al terminar solo quedan las hechas: `S.terminarSesion`).
const seriesHechas = (s) => lista(s && s.ejercicios).reduce((n, ej) => n + lista(ej && ej.series).filter((sr) => sr && sr.hecha).length, 0);
// ¿Se ha corregido esta sesión desde que llegó a su mes? (lo corregido en un entreno pasado lleva sus sellos por dato)
const corregida = (mes, id) => esObjeto(mes && mes._sellos) && Object.keys(mes._sellos).some((r) => r.startsWith(`sesiones.${id}.`));

// Mete una sesión en su mes, en su sitio por hora de inicio.
const porInicio = (a, b) => new Date(a.inicio) - new Date(b.inicio);
const conSesion = (mes, sesion) => ({ ...mes, sesiones: [...lista(mes.sesiones).filter((s) => !(esObjeto(s) && s.id === sesion.id)), sesion].sort(porInicio) });

// El tipo de cada ejercicio, para los récords: lo que mira `descriptor` (entreno-calculo.js).
const definicion = (d) => (esObjeto(d) ? { tipo: d.tipo || "peso_reps", pareja: !!d.pareja, unilateral: !!d.unilateral } : null);
// Lo que lleva `terminarSesion` en `defs`: el tipo, `pareja` y `unilateral` de cada ejercicio de la sesión, decididos al
// terminar con el catálogo que se ve (S3b). Así la operación no depende del catálogo (ni lo mete en su grupo: un catálogo
// ilegible o un cambio suyo atascado no frenan un entreno terminado).
export function defsDeSesion(sesion, ejercicioDe) {
  const defs = {};
  lista(sesion && sesion.ejercicios).forEach((ej) => {
    if (ej && esId(ej.ejercicioId) && !defs[ej.ejercicioId]) {
      const d = definicion(ejercicioDe(ej.ejercicioId));
      if (d) defs[ej.ejercicioId] = d;
    }
  });
  return defs;
}

const OPERACIONES_BORRADOR = {
  // Pone la sesión en curso, entera, si gana el sello `sesion` (se queda el último cambio). No hace nada si esa sesión ya
  // se cerró (D3). `reemplaza`: la que se descarta al empezar otra («reemplazar» de Inicio), que queda cerrada. Se compacta
  // en la cola: queda solo la última (con `reemplaza`, declara también ese cierre, para que otra posterior no lo pierda).
  ponerBorrador: {
    claves: () => [BOR],
    datos: (a) => (a && esObjeto(a.sesion) ? [dato(BOR, "sesion"), ...(esId(a.reemplaza) ? [dato(BOR, `cerrada.${a.reemplaza}`)] : [])] : null),
    aplicar(estados, a, ctx) {
      exigir(a && esObjeto(a.sesion) && esId(a.sesion.id) && esTexto(a.sesion.inicio), "ponerBorrador: sesión no válida");
      exigir(a.reemplaza === undefined || a.reemplaza === null || esId(a.reemplaza), "ponerBorrador: reemplaza no válido");
      const doc = borradorDe(estados);
      if (estaCerrada(doc, a.sesion.id) || !gana(ctx, doc, "sesion")) return hecha();
      let b = { ...conSello(doc, "sesion", ctx), sesion: a.sesion, actualizado: Number(a.sesion.actualizado) || 0 };
      if (esId(a.reemplaza) && a.reemplaza !== a.sesion.id && !estaCerrada(b, a.reemplaza)) b = conSello(b, `cerrada.${a.reemplaza}`, ctx);
      return aplicada({ [BOR]: b });
    },
  },
  // Descartar el entreno en curso: cierra esa sesión y vacía el borrador solo si es ella. `hora`: la real del descarte.
  descartarBorrador: {
    claves: () => [BOR],
    aplicar(estados, a, ctx) {
      exigir(a && esId(a.sesionId) && typeof a.hora === "number" && Number.isFinite(a.hora), "descartarBorrador: datos no válidos");
      const doc = borradorDe(estados);
      const b = cerrarEnBorrador(doc, a.sesionId, a.hora, ctx);
      return b === doc ? hecha() : aplicada({ [BOR]: b });
    },
  },
  // Terminar un entreno: lo mete en su mes, pone al día el índice y lo cierra en el borrador, todo en la misma transacción.
  // `mes` y `defs` se deciden al terminar (no dependen de la zona horaria del aparato que envía ni del catálogo); el peso
  // corporal (de data-v1, otra clave) también. `sinCargar`: se puede hacer aunque el mes no se haya podido leer (sin
  // conexión, el día 1 con la app abierta desde el mes anterior); sobre un mes que no existe siempre se aplica.
  // En el mes, por este orden (diseño de S3, §3.2):
  // 1. si hay sello `sesiones.<id>` y la sesión no está, se borró (quitarSesion, deshacerImportacion): no se vuelve a crear;
  // 2. si está (una respuesta perdida, o la terminó otro aparato), D4: se sustituye solo si esta trae **más series hechas** y
  //    la que está no se ha corregido desde que llegó; si no, el mes no se toca;
  // 3. si no hay ni sello ni sesión, se mete.
  // El índice se pone al día con **la sesión que queda en el mes** (anotarSesionMotor: el máximo de `meses`, sin tocar
  // `calculo` ni crear `rutinas`), también si ya estaba: anotarla otra vez no cambia nada (`contar: false`, ya se contó), y
  // así lo que se ve no pierde la sesión en el índice cuando la foto del mes llega antes que la del índice (con la regla de
  // las confirmadas que esperan a las fotos de lo que escribieron, sincro-motor.js; lo encontró un caso de validacion/). En
  // la transacción, tras una respuesta perdida, no cambia nada. Una sesión borrada no se anota. Al sustituir, los récords
  // que solo tenía la vieja se quedan hasta que se rehaga el índice (D4).
  terminarSesion: {
    sinCargar: true,
    claves: (a) => [BOR, claveMes(a.mes), IND],
    aplicar(estados, a, ctx) {
      const s = a && a.sesion;
      exigir(esObjeto(s) && esId(s.id) && esTexto(s.inicio) && Array.isArray(s.ejercicios), "terminarSesion: sesión no válida");
      exigir(esMes(a.mes) && esObjeto(a.defs) && esPeso(a.pesoCorporal), "terminarSesion: datos no válidos");
      const km = claveMes(a.mes);
      const fuera = {};
      // El mes.
      const mes = mesDoc(estados, a.mes);
      const ruta = `sesiones.${s.id}`;
      const i = lista(mes.sesiones).findIndex(conId(s.id));
      const nueva = i < 0 && !tieneSello(mes, ruta);
      const sustituye = i >= 0 && seriesHechas(s) > seriesHechas(mes.sesiones[i]) && !corregida(mes, s.id);
      const enElMes = nueva || sustituye ? conSesion(conSelloSiGana(mes, ruta, ctx), s) : mes;
      if (enElMes !== mes) fuera[km] = enElMes;
      // El índice, con la que queda en el mes (si no se borró). La cuenta del mes, el máximo entre lo que ya contaba y las
      // sesiones que tiene (§4.1 del diseño): en la transacción el mes se ha leído y es exacta. Con el mes aún sin leer
      // (provisional), lo que se ve no baja lo que ya contaba, aunque tampoco le suma la nueva hasta volver la red (límite
      // conocido). Sumarle una (S1 de la revisión de S3a) contaría dos veces la sesión, por un momento, cada vez que la foto
      // del índice llega antes que la del mes, que es más frecuente.
      const queda = lista(enElMes.sesiones).find(conId(s.id));
      if (queda) {
        const ejercicioDe = (id) => a.defs[id] || null;
        const indice = anotarSesionMotor(estados[IND], queda, { mes: a.mes, cuenta: enElMes.sesiones.length, ejercicioDe, pesoCorporal: a.pesoCorporal ?? null, contar: nueva });
        if (!iguales(indice, estados[IND])) fuera[IND] = indice;
      }
      // El borrador.
      const doc = borradorDe(estados);
      const b = cerrarEnBorrador(doc, s.id, s.actualizado, ctx);
      if (b !== doc) fuera[BOR] = b;
      return Object.keys(fuera).length ? aplicada(fuera) : hecha();
    },
  },
};

// ---------- Lo que necesita todos los meses (directas, con conexión) ----------
// Cada una lee el catálogo, el índice y los meses que lleva en `meses` (los del índice que se veía al hacerla, el mes actual
// y los que traiga la importación), cambia lo que tenga que cambiar y **rehace el índice** con todo lo leído
// (`reconstruirIndice`, con los propios del catálogo leído y el peso corporal de la operación). Si el índice del servidor
// tiene un mes que no se ha leído (lo acaba de crear otro aparato), no escribe nada y pide repetir con él: un índice rehecho
// no puede perder un mes.

const clavesDirecta = (a) => [CAT, IND, ...lista(a && a.meses).map(claveMes)];
const mesesDe = (a, nombre) => {
  exigir(a && Array.isArray(a.meses) && a.meses.length > 0 && a.meses.every(esMes), `${nombre}: meses no válidos`);
  exigir(esPeso(a.pesoCorporal), `${nombre}: peso corporal no válido`);
  return [...new Set(a.meses)].sort();
};
// Los meses que el índice del servidor conoce y la operación no ha leído.
const faltanMeses = (estados, meses) => mesesDelIndice(estados[IND]).filter((m) => !meses.includes(m));
const repetir = (faltan) => ({ resultado: REPETIR, repetir: faltan.map(claveMes) });

// Lo que lee una directa: los meses (un mes que no existe, como uno vacío) y el catálogo. `docs0` y `cat0` son lo leído, para
// saber al final qué ha cambiado (por referencia: solo cambia lo que la operación sustituye).
function leidoDirecta(estados, meses) {
  const docs0 = Object.fromEntries(meses.map((m) => [m, mesDoc(estados, m)]));
  return { docs0, docs: { ...docs0 }, cat0: catalogoDe(estados) };
}
// Junta lo cambiado de una directa: los meses y el catálogo que la operación ha sustituido, y el índice rehecho con todo lo
// leído (con los propios del catálogo ya cambiado) si cambia. Conserva lo que no conoce del índice que había. En una cuenta
// sin índice ni entrenos no lo crea.
function resultadoDirecta(estados, meses, { docs0, docs, cat0 }, cat, pesoCorporal) {
  const fuera = {};
  for (const m of meses) if (docs[m] !== docs0[m]) fuera[claveMes(m)] = docs[m];
  if (cat !== cat0) fuera[CAT] = cat;
  const ejercicioDe = (id) => ejercicioPorId(cat, id);
  const rehecho = reconstruirIndice(meses.map((m) => docs[m]), ejercicioDe, pesoCorporal ?? null);
  const antes = estados[IND];
  const indice = { ...(esObjeto(antes) ? antes : {}), ...rehecho };
  if (!iguales(indice, antes) && (esObjeto(antes) || mesesDelIndice(indice).length)) fuera[IND] = indice;
  return Object.keys(fuera).length ? aplicada(fuera) : hecha();
}
// En qué mes está una sesión entre unos meses ya leídos (para las pantallas: corregir y borrar llevan su mes).
export function mesDeLaSesion(docsPorMes, id) {
  return Object.keys(docsPorMes || {}).sort().find((m) => esObjeto(docsPorMes[m]) && lista(docsPorMes[m].sesiones).some(conId(id))) || null;
}

const OPERACIONES_DIRECTAS = {
  // Rehacer el índice: el botón «Recalcular» de Ajustes y, al abrir, cuando hace falta (§4.4 del diseño de S3).
  recalcularIndice: {
    soloDirecta: true,
    claves: clavesDirecta,
    aplicar(estados, a) {
      const meses = mesesDe(a, "recalcularIndice");
      const faltan = faltanMeses(estados, meses);
      if (faltan.length) return repetir(faltan);
      const leido = leidoDirecta(estados, meses);
      return resultadoDirecta(estados, meses, leido, leido.cat0, a.pesoCorporal);
    },
  },
  // Corregir un entreno pasado: solo lo cambiado desde que se abrió el editor. `cambios` (y `quitar`): los campos de la
  // sesión (el nombre; también `actualizado`, la hora real de la corrección, como hasta ahora); `series`: `{ <serie>:
  // { campo: valor } }`; `quitarSeries`: las que se quitan (un ejercicio que se queda sin series sale, como en el editor).
  // Cada dato con su sello, que tiene que ganar también al de la sesión entera y al de su serie. **Descartada** si la
  // sesión ya no está (la pantalla enseña el aviso de D-R4-2).
  editarSesion: {
    soloDirecta: true,
    claves: clavesDirecta,
    aplicar(estados, a, ctx) {
      const meses = mesesDe(a, "editarSesion");
      exigir(esId(a.id) && esMes(a.mes) && meses.includes(a.mes), "editarSesion: sesión no válida");
      const campos = camposEditados({ cambios: a.cambios || {}, quitar: a.quitar }, "editarSesion");
      exigir(campos.cambios.every(([c]) => c !== "ejercicios") && !campos.quitar.includes("ejercicios"), "editarSesion: los ejercicios van por series");
      const series = esObjeto(a.series) ? Object.entries(a.series) : [];
      exigir(series.every(([sid, c]) => esId(sid) && esObjeto(c) && Object.keys(c).every((k) => esCampo(k) && k !== "id")), "editarSesion: series no válidas");
      const quitarSeries = lista(a.quitarSeries);
      exigir(quitarSeries.every(esId), "editarSesion: quitarSeries no válido");
      const faltan = faltanMeses(estados, meses);
      if (faltan.length) return repetir(faltan);
      const leido = leidoDirecta(estados, meses);
      const mes = leido.docs[a.mes];
      const i = lista(mes.sesiones).findIndex(conId(a.id));
      if (i < 0) return descartada();
      const base = `sesiones.${a.id}`;
      const r = camposQueGanan(mes, campos, ctx, (c) => `${base}.${c}`, [base]);
      let d = r.doc;
      let cambia = r.cambia;
      const sesion = r.cambia ? aplicarCampos(mes.sesiones[i], r.ganan) : mes.sesiones[i];
      const ejercicios = lista(sesion.ejercicios).map((ej) => ({
        ...ej,
        series: lista(ej && ej.series).flatMap((sr) => {
          if (!esObjeto(sr) || !esId(sr.id)) return [sr];
          const rs = `${base}.series.${sr.id}`;
          if (quitarSeries.includes(sr.id) && ganaTodas(ctx, d, [base, rs])) {
            d = conSello(d, rs, ctx);
            cambia = true;
            return [];
          }
          const c = series.find(([sid]) => sid === sr.id);
          if (!c) return [sr];
          let nueva = sr;
          for (const [campo, valor] of Object.entries(c[1])) {
            const rc = `${rs}.${campo}`;
            if (!ganaTodas(ctx, d, [base, rs, rc])) continue;
            d = conSello(d, rc, ctx);
            nueva = { ...nueva, [campo]: valor };
            cambia = true;
          }
          return [nueva];
        }),
      })).filter((ej) => lista(ej.series).length);
      if (!cambia) return hecha();
      leido.docs[a.mes] = { ...d, sesiones: lista(d.sesiones).map((s, k) => (k === i ? { ...sesion, ejercicios } : s)) };
      return resultadoDirecta(estados, meses, leido, leido.cat0, a.pesoCorporal);
    },
  },
  // Borrar un entreno pasado. Deja el sello `sesiones.<id>`: un `terminarSesion` atrasado de esa sesión no la vuelve a
  // crear (y una confirmada de la cola que se viera sin ella no la reenvía).
  quitarSesion: {
    soloDirecta: true,
    claves: clavesDirecta,
    aplicar(estados, a, ctx) {
      const meses = mesesDe(a, "quitarSesion");
      exigir(esId(a.id) && esMes(a.mes) && meses.includes(a.mes), "quitarSesion: sesión no válida");
      const faltan = faltanMeses(estados, meses);
      if (faltan.length) return repetir(faltan);
      const leido = leidoDirecta(estados, meses);
      const mes = leido.docs[a.mes];
      const ruta = `sesiones.${a.id}`;
      if (!gana(ctx, mes, ruta)) return hecha();
      leido.docs[a.mes] = { ...conSello(mes, ruta, ctx), sesiones: lista(mes.sesiones).filter((s) => !conId(a.id)(s)) };
      return resultadoDirecta(estados, meses, leido, leido.cat0, a.pesoCorporal);
    },
  },
  // Importar de otra app (G10): los propios nuevos y el registro de la importación en el catálogo (un lote que ya está no se
  // repite: antes se añadía sin mirar) y las sesiones en sus meses, por id. `porMes`: `{ "AAAA-MM": [sesiones] }`, decidido
  // al importar (como el mes de un entreno terminado); todos esos meses van en `meses`.
  importar: {
    soloDirecta: true,
    claves: clavesDirecta,
    aplicar(estados, a, ctx) {
      const meses = mesesDe(a, "importar");
      exigir(esId(a.lote) && esTexto(a.app) && esTexto(a.fecha), "importar: lote no válido");
      exigir(Array.isArray(a.propios) && a.propios.every((p) => esObjeto(p) && esId(p.id)), "importar: propios no válidos");
      exigir(esObjeto(a.porMes) && Object.keys(a.porMes).every((m) => esMes(m) && meses.includes(m)), "importar: meses no válidos");
      const porMes = Object.entries(a.porMes);
      exigir(porMes.every(([, ss]) => Array.isArray(ss) && ss.every((s) => esObjeto(s) && esId(s.id) && esTexto(s.inicio))), "importar: sesiones no válidas");
      const faltan = faltanMeses(estados, meses);
      if (faltan.length) return repetir(faltan);
      const leido = leidoDirecta(estados, meses);
      // El catálogo: los propios que no estén (ni haya quitado un cambio más nuevo).
      let cat = leido.cat0;
      const propios = lista(cat.propios);
      const nuevosPropios = a.propios.filter((p) => !propios.some(conId(p.id)) && gana(ctx, cat, rutaObjeto("propios", p.id)));
      if (nuevosPropios.length) {
        cat = { ...nuevosPropios.reduce((d, p) => conSello(d, rutaObjeto("propios", p.id), ctx), cat), propios: [...propios, ...nuevosPropios.map((p) => ({ ...p }))] };
      }
      // Las sesiones, por id: una que ya está, o que se borró (su sello), no se vuelve a meter.
      let n = 0;
      for (const [m, sesiones] of porMes) {
        let d = leido.docs[m];
        for (const s of sesiones) {
          const ruta = `sesiones.${s.id}`;
          if (lista(d.sesiones).some(conId(s.id)) || tieneSello(d, ruta)) continue;
          d = conSesion(conSello(d, ruta, ctx), s);
          n++;
        }
        leido.docs[m] = d;
      }
      // El registro, para poder deshacerla entera. Uno que ya está (la misma repetida tras una respuesta perdida) no se
      // repite; tampoco si no ha entrado nada.
      const importaciones = lista(cat.importaciones);
      if ((n > 0 || nuevosPropios.length > 0) && !importaciones.some((x) => esObjeto(x) && x.lote === a.lote) && !tieneSello(cat, `importaciones.${a.lote}`)) {
        cat = { ...cat, importaciones: [...importaciones, { lote: a.lote, app: a.app, fecha: a.fecha, sesiones: n }] };
      }
      return resultadoDirecta(estados, meses, leido, cat, a.pesoCorporal);
    },
  },
  // Deshacer una importación entera: quita de cada mes las sesiones del lote (con su sello), archiva los propios que creó
  // (no se borran: alguna sesión hecha después en la app podría usarlos) y quita el registro (con su sello).
  deshacerImportacion: {
    soloDirecta: true,
    claves: clavesDirecta,
    aplicar(estados, a, ctx) {
      const meses = mesesDe(a, "deshacerImportacion");
      exigir(esId(a.lote), "deshacerImportacion: lote no válido");
      const faltan = faltanMeses(estados, meses);
      if (faltan.length) return repetir(faltan);
      const leido = leidoDirecta(estados, meses);
      for (const m of meses) {
        const d = leido.docs[m];
        const delLote = lista(d.sesiones).filter((s) => esObjeto(s) && s.lote === a.lote);
        if (!delLote.length) continue;
        leido.docs[m] = { ...delLote.reduce((x, s) => conSello(x, `sesiones.${s.id}`, ctx), d), sesiones: lista(d.sesiones).filter((s) => !(esObjeto(s) && s.lote === a.lote)) };
      }
      let cat = leido.cat0;
      const archivar = lista(cat.propios).filter((p) => esObjeto(p) && p.lote === a.lote && p.archivado !== true && ganaTodas(ctx, cat, [rutaObjeto("propios", p.id), `propios.${p.id}.archivado`]));
      if (archivar.length) {
        const ids = new Set(archivar.map((p) => p.id));
        cat = { ...archivar.reduce((x, p) => conSello(x, `propios.${p.id}.archivado`, ctx), cat), propios: lista(cat.propios).map((p) => (esObjeto(p) && ids.has(p.id) ? { ...p, archivado: true } : p)) };
      }
      if (lista(cat.importaciones).some((x) => esObjeto(x) && x.lote === a.lote)) {
        cat = { ...conSelloSiGana(cat, `importaciones.${a.lote}`, ctx), importaciones: lista(cat.importaciones).filter((x) => !(esObjeto(x) && x.lote === a.lote)) };
      }
      return resultadoDirecta(estados, meses, leido, cat, a.pesoCorporal);
    },
  },
};

// Todas las del entreno, para el registro del motor (logica/sincro-registro.js, desde S3b).
export const OPERACIONES_ENTRENO = { ...OPERACIONES_CATALOGO, ...OPERACIONES_BORRADOR, ...OPERACIONES_DIRECTAS };

// ---------- Lo que manda cada pantalla (S3b) ----------
// Como en data-v1 (datos-operaciones.js, «Lo que manda cada pantalla»): cada función recibe lo que se ve ahora y lo que
// pide la pantalla, y devuelve la operación (`{ nombre, args }`) o `null` si no cambiaría nada. Lo que no cambia nada no crea
// una operación: tocar «Guardar» sin haber cambiado nada crearía una con una hora más nueva que ganaría a un cambio que
// otro aparato ha hecho mientras tanto y que este aún no ha visto. El hook (ui/estado/entreno.js) solo la hace.

const op = (nombre, args) => ({ nombre, args });
const enLista = (catalogo, campoLista, id) => lista(catalogo && catalogo[campoLista]).find(conId(id)) || null;

// Guardar una rutina desde el editor (o «actualizar la rutina» al terminar). `antes`: la rutina con que se abrió el editor;
// `null` si se abrió para crear (también duplicar y «guardar como rutina»); sin `antes` (undefined), lo que se ve ahora.
// Si no existía, crear; si sí, solo lo cambiado desde `antes` que no sea ya lo que se ve. Si otro aparato la ha borrado con
// el editor abierto, la edición sale (y el motor la descarta con el aviso de D-R4-2), en vez de volver a crearla.
// `actualizado` (el día de la última edición, que pone el hook) no cuenta como cambio: «Guardar» sin haber tocado nada otro
// día no crea una operación. Si cambia algo más, va con lo demás.
export function opGuardarRutina(catalogo, rutina, antes) {
  const actual = enLista(catalogo, "rutinas", rutina.id);
  if (antes === null || (antes === undefined && !actual)) return op("crearRutina", { rutina });
  const c = cambiosParaEditar(antes === undefined ? actual : antes, rutina, actual || {}, { ignorar: ["id", "actualizado"] });
  if (!c) return null;
  if (rutina.actualizado !== undefined && !iguales((actual || {}).actualizado, rutina.actualizado)) c.cambios.actualizado = rutina.actualizado;
  return op("editarRutina", { id: rutina.id, ...c });
}

// Editar un ejercicio propio: `datos`, los campos del formulario; `antes`, el ejercicio con que se abrió.
export function opEditarPropio(catalogo, id, datos, antes) {
  const actual = enLista(catalogo, "propios", id);
  const base = antes === undefined ? actual : antes;
  const c = cambiosParaEditar(base, { ...(base || {}), ...datos }, actual || {}, { ignorar: ["id"] });
  return c ? op("editarPropio", { id, ...c }) : null;
}

// Los campos que cambian frente a un objeto de la cuenta que se ve ahora.
function camposDistintos(objeto, cambios) {
  const actual = esObjeto(objeto) ? objeto : {};
  const fuera = {};
  for (const [k, v] of Object.entries(cambios || {})) if (!iguales(actual[k], v)) fuera[k] = v;
  return Object.keys(fuera).length ? fuera : null;
}
// Favorito, nota fija o descanso de un ejercicio: lo tocado que no sea ya así.
export function opPersonalizar(catalogo, id, cambios) {
  const c = camposDistintos(esObjeto(catalogo && catalogo.personalizados) ? catalogo.personalizados[id] : null, cambios);
  return c ? op("personalizar", { id, cambios: c }) : null;
}
export function opAjustes(catalogo, cambios) {
  const c = camposDistintos(catalogo && catalogo.ajustes, cambios);
  return c ? op("editarAjustes", { cambios: c }) : null;
}
// El estado de los avisos. La pantalla de grupos manda el mapa entero de grupos: aquí se queda en los grupos que cambian (si
// no, cerraría con su fecha de hoy un grupo que otro aparato acaba de cerrar con otra).
export function opAviso(catalogo, cambios) {
  const aviso = esObjeto(catalogo && catalogo.aviso) ? catalogo.aviso : {};
  const c = {};
  for (const [k, v] of Object.entries(cambios || {})) {
    if (k === "grupos" && esObjeto(v)) {
      const grupos = camposDistintos(aviso.grupos, v);
      if (grupos) c.grupos = grupos;
    } else if (!iguales(aviso[k], v)) c[k] = v;
  }
  return Object.keys(c).length ? op("ponerAviso", { cambios: c }) : null;
}

// Un cambio del entreno en curso: la sesión entera con la hora de ahora, solo si cambia algo más que `actualizado` (el
// descanso que se acaba solo ni siquiera llega aquí: no se guarda). `reemplaza`: la sesión que se descarta al empezar otra.
const sinHora = (s) => {
  if (!esObjeto(s)) return s;
  const { actualizado, ...resto } = s;
  return resto;
};
export function opPonerBorrador(actual, nueva, ahora, reemplaza = null) {
  if (!esObjeto(nueva) || !esId(nueva.id)) return null;
  const reemplazaOtra = esId(reemplaza) && reemplaza !== nueva.id;
  if (!reemplazaOtra && esObjeto(actual) && actual.id === nueva.id && iguales(sinHora(actual), sinHora(nueva))) return null;
  return op("ponerBorrador", { sesion: { ...nueva, actualizado: ahora }, ...(reemplazaOtra ? { reemplaza } : {}) });
}

// Corregir un entreno pasado (historial): lo cambiado desde que se abrió el editor (`antes`) en los campos de la sesión
// (`cambios` y `quitar`; con `actualizado`, la hora real de la corrección, como hasta ahora), en cada serie por su id
// (`series`; un campo que desaparece de una serie va como `null`) y las series quitadas (`quitarSeries`). Null si no ha
// cambiado nada. El mes y la lista de meses los pone el hook.
export function argsEditarSesion(antes, despues, ahora) {
  if (!esObjeto(antes) || !esObjeto(despues) || antes.id !== despues.id) return null;
  const sinEjercicios = (s) => {
    const { ejercicios, actualizado, id, ...resto } = s;
    return resto;
  };
  const top = cambiosEntre(sinEjercicios(antes), sinEjercicios(despues));
  const seriesDe = (s) => {
    const m = new Map();
    lista(s.ejercicios).forEach((ej) => lista(ej && ej.series).forEach((sr) => { if (esObjeto(sr) && esId(sr.id)) m.set(sr.id, sr); }));
    return m;
  };
  const seriesAntes = seriesDe(antes);
  const seriesDespues = seriesDe(despues);
  const series = {};
  for (const [sid, sr] of seriesDespues) {
    const previa = seriesAntes.get(sid);
    if (!previa) continue;
    const c = {};
    for (const k of new Set([...Object.keys(previa), ...Object.keys(sr)])) {
      if (k === "id") continue;
      if (!iguales(previa[k], sr[k])) c[k] = sr[k] === undefined ? null : sr[k];
    }
    if (Object.keys(c).length) series[sid] = c;
  }
  const quitarSeries = [...seriesAntes.keys()].filter((sid) => !seriesDespues.has(sid));
  if (!Object.keys(top.cambios).length && !top.quitar.length && !Object.keys(series).length && !quitarSeries.length) return null;
  return {
    id: antes.id,
    cambios: { ...top.cambios, actualizado: ahora },
    ...(top.quitar.length ? { quitar: top.quitar } : {}),
    ...(Object.keys(series).length ? { series } : {}),
    ...(quitarSeries.length ? { quitarSeries } : {}),
  };
}

// ---------- El paso de las copias viejas del aparato (S3b, diseño §5.1) ----------
// Hasta S3, el entreno guardaba en el aparato una copia del entreno en curso (`fooddraft:entreno-borrador:<uid>`) y una cola
// de entrenos terminados sin subir (`fooddraft:entreno-pendientes:<uid>`). La primera vez que se abre con S3, con lo del
// servidor ya leído, se pasan a operaciones del motor:
// - cada sesión de la cola vieja, un `terminarSesion` (si ya estaba en su mes, no hace nada);
// - el borrador viejo se decide como se decidía al abrir (`decidirBorradorAlCargar` con el del servidor): si gana lo del
//   aparato (se cerró la app antes de que subiera), con sesión, un `ponerBorrador`; sin ella, si `borradorParaSubir` diría que
//   hay que vaciar, un `descartarBorrador` de la sesión del servidor. Si gana el servidor, nada.
// `ejercicioDe`, para los tipos de cada sesión terminada; `pesoCorporal`, el del perfil; `mesDeSesion`, el mes de una hora
// (por defecto el de la hora local, como al terminar).
// Una sesión cuyo mes no lleva el motor (un inicio ilegible, o un año fuera de 1970-2099: una copia de antes de que «Terminar»
// limitara el año pudo guardar uno mal tecleado, y las reglas lo rechazan) no tiene operación: `motor.hacer` lanzaría al
// calcular sus claves, en cada carga. Se queda en la copia vieja (`colaViejaQueQueda`), como el borrador estropeado de abajo,
// y cuenta al cerrar sesión entre lo que no se puede guardar (revisión de S3b, C1). Sigue contando como terminada en este
// aparato para decidir el borrador.
export function opsDeLasCopiasViejas({ cola, borradorLocal, borradorNube, ejercicioDe, pesoCorporal = null, mesDeSesion = mesDe }) {
  const ops = [];
  const enCola = [];
  for (const s of Array.isArray(cola) ? cola : []) {
    if (!esObjeto(s) || !esId(s.id) || !esTexto(s.inicio) || !Array.isArray(s.ejercicios)) continue;
    enCola.push(s.id);
    const mes = mesDeSesion(s.inicio);
    if (!esMes(mes) || !PATRON_MES_ENTRENO.test(claveMes(mes))) continue;
    ops.push(op("terminarSesion", { sesion: s, mes, defs: defsDeSesion(s, ejercicioDe), pesoCorporal }));
  }
  if (esObjeto(borradorLocal)) {
    const nube = esObjeto(borradorNube) ? borradorNube : null;
    const d = decidirBorradorAlCargar(borradorLocal, nube, { enCola });
    if (d.subir) {
      // Una sesión que no se puede poner (sin id o sin inicio: un borrador estropeado) no se pasa: la operación lanzaría en
      // cada carga y las copias viejas no se borrarían nunca.
      if (esObjeto(borradorLocal.sesion)) {
        if (esId(borradorLocal.sesion.id) && esTexto(borradorLocal.sesion.inicio)) ops.push(op("ponerBorrador", { sesion: borradorLocal.sesion }));
      } else {
        const aSubir = borradorParaSubir(d.propio, nube);
        if (aSubir && nube && esObjeto(nube.sesion) && esId(nube.sesion.id)) ops.push(op("descartarBorrador", { sesionId: nube.sesion.id, hora: Number(aSubir.actualizado) || 0 }));
      }
    }
  }
  return ops;
}

// Hace en el motor las operaciones de `opsDeLasCopiasViejas`, **todas**, aunque alguna falle (revisión de S3b, C1): antes,
// la primera que fallaba cortaba el paso, y como el fallo de una sesión con fecha imposible es permanente, los entrenos
// buenos de detrás no llegaban nunca a la cola del motor (ni al historial, ni a «Descargar mis datos») y cerrar sesión los
// borraba. Devuelve:
// - `ids`: las entradas que han entrado en la cola del motor («aplicada»). Las copias viejas no se tocan mientras alguna
//   siga solo en la memoria de la pestaña;
// - `pasadas`: los ids de las sesiones de la cola vieja que ya están en la cola del motor o en su mes («aplicada» o
//   «hecha»). Las demás se quedan en la copia vieja (`colaViejaQueQueda`);
// - `borradorQueda`: si la operación del borrador viejo no ha salido bien (se conserva para la siguiente carga);
// - `errores`: los textos de las que han lanzado (para la consola).
// Un motor bloqueado da «bloqueado» en todas: no pasa nada y todo se queda.
export function hacerLasCopiasViejas(motor, ops) {
  const ids = [];
  const pasadas = new Set();
  const errores = [];
  let borradorQueda = false;
  for (const o of Array.isArray(ops) ? ops : []) {
    let r = null;
    try {
      r = motor.hacer(o.nombre, o.args);
    } catch (e) {
      errores.push(`${o.nombre}: ${(e && e.message) || e}`);
    }
    const bien = !!r && (r.resultado === APLICADA || r.resultado === HECHA);
    if (bien && r.resultado === APLICADA) ids.push(r.id);
    if (o.nombre === "terminarSesion") {
      if (bien) pasadas.add(o.args.sesion.id);
    } else if (!bien) borradorQueda = true;
  }
  return { ids, pasadas, borradorQueda, errores };
}

// Lo que se queda en la cola vieja del aparato: las sesiones que no han pasado (`pasadas`, de `hacerLasCopiasViejas`), o
// null si no queda ninguna (entonces se borra la clave). Se le pasa la cola **tal como está al borrar**, no la que se leyó
// al pasarlas: una pestaña de antes de S3b la puede haber vuelto a escribir entretanto, y lo que haya añadido se pasa en la
// siguiente carga. Lo que no es una sesión con id no se queda: no se puede pasar ni contar (`copiasViejasDelEntreno`).
export function colaViejaQueQueda(cola, pasadas) {
  const resto = (Array.isArray(cola) ? cola : []).filter((s) => esObjeto(s) && esId(s.id) && !(pasadas && pasadas.has(s.id)));
  return resto.length ? resto : null;
}

// Lo que queda en las copias viejas del aparato sin estar en la cola del motor: `[{ op, sesion }]`, cada sesión de la cola
// vieja (con id) cuyo `terminarSesion` no está en `entradas` (las de la cola del motor, también las confirmadas), y el
// borrador viejo si lleva una sesión y su `ponerBorrador` no está. Cerrar sesión las borra sin que hayan llegado a la cuenta:
// la ventana las cuenta entre lo que no se puede guardar (ui/comun/cerrar-sesion.jsx) y «Descargar mis datos» las saca aparte,
// como cambios sin guardar con el motivo `copiaVieja` (ui/ajustes/exportar.js), que es lo que esa ventana aconseja hacer
// antes (revisión de S3b, C1). Lo que ya tiene su operación en la cola del motor no se cuenta: se contaría dos veces mientras
// esa operación esté solo en la memoria de la pestaña (la copia vieja no se borra hasta entonces), y al salir habría un
// momento en que ya no queda nada por enviar pero la copia aún no se ha borrado, y «Esperar» dejaría de esperar sin cerrar
// la sesión (revisión de S3b, C2).
export function copiasViejasSinPasar({ cola, borrador }, entradas = []) {
  const enElMotor = (nombre, id) => lista(entradas).some((e) => esObjeto(e) && e.op === nombre && esObjeto(e.args) && esObjeto(e.args.sesion) && e.args.sesion.id === id);
  const fuera = [];
  for (const s of lista(cola)) if (esObjeto(s) && esId(s.id) && !enElMotor("terminarSesion", s.id)) fuera.push({ op: "terminarSesion", sesion: s });
  if (esObjeto(borrador) && esObjeto(borrador.sesion) && !enElMotor("ponerBorrador", borrador.sesion.id)) fuera.push({ op: "ponerBorrador", sesion: borrador.sesion });
  return fuera;
}
