// ---------- Los menús como operaciones del motor de sincronización (R4, subtarea S4a) ----------
// Módulo de lógica pura (sin JSX, sin React, sin Firebase). Diseño: local/auditoria-2026-11/16-r4-s4-menus-despensa.md (§2
// lo que cambia respecto al diseño general de R4, §3 los menús); el motor y cómo se pasa una clave a él:
// documentacion/sincronizacion.md.
//
// Hasta S4, `useMenu` (ui/estado/menu.js) guardaba el menú y su historial **enteros desde la memoria** (`window.storage.set`)
// y no los escuchaba: un menú generado en el móvil no se veía en el portátil hasta recargar, el último en guardar ganaba y el
// historial de un aparato pisaba el del otro. Ahora son cuatro claves del motor, dos por menú (completo y simple, que nunca
// se tocan entre sí), y tres operaciones con nombre: generar, deshacer y cambiar las raciones de un hueco.
//
// **Los menús siguen siendo listas sueltas** (de huecos; el historial, de `{ id, generatedAt, slots }`, la más reciente
// primero): no se escribe el sobre con `version` de R13 (logica/versiones.js), que las copias de antes no guardarían. Una
// lista no puede llevar `_sellos`, así que las marcas van **dentro de cada hueco**, que las copias de antes conservan
// (`updateMeal` copia el hueco entero):
// - `_g`: el sello `[creada, id]` de la operación que **puso** ese menú (generar o deshacer), igual en todos los huecos. El
//   sello del menú es el mayor `_g` de sus huecos; sin ninguno (lo guardado antes de S4, o por una copia de antes), «hora 0»;
// - `_t`: `{ "<clave de ración>": sello, "*": sello }`, un sello por ración que se ha cambiado («*» es «restablecer»: todas
//   las del hueco). Uno por ración y no uno por hueco: cambiar el arroz en un aparato y el pollo en el otro se quedan los dos.
// Los huecos del historial no llevan marcas: se guardan como se generaron (sin `_g` ni `_t`), igual que antes. Cada entrada puede
// llevar la fecha del menú, `inicio` (logica/menu-fechas.js), y `_i`, el sello del último cambio de esa fecha.
//
// Las reglas que lo hacen funcionar (diseño de S4, §2 y §3.3):
// - **una `generarMenu` que no es más nueva que el menú actual no hace nada** (ni historial ni lista). Si añadiera igualmente
//   su entrada al historial (lo que decía el diseño general), una `generarMenu` ya confirmada que se aplica sobre una foto en
//   la que ese menú ya se deshizo lo volvería a meter: «cambiaría algo», no saldría nunca de la cola y a los 3 minutos lo
//   volvería a escribir en el servidor. Un historial que es una lista no puede guardar «esta entrada se quitó». Lo que se
//   pierde: un menú generado que pierde contra otro más nuevo no queda en el historial (D1, aprobada por Pablo);
// - **el menú actual es la entrada del historial cuyo primer hueco tiene el mismo id** (`entradaActual`), la regla que ya
//   usa la despensa (`menuEstaConfirmado`): los ids de los huecos son únicos por generación y deshacer restaura los huecos de
//   la entrada con sus ids. Si ninguna cuadra (un menú escrito por una copia de antes cuyo historial no se guardó), la
//   primera del historial, que es lo que suponía «Deshacer» antes de S4;
// - generar y deshacer **reinician la lista de la compra de data-v1 en la misma transacción** (`reiniciarListaEnDatos`,
//   logica/datos-operaciones.js), así que el menú y su lista salen juntos o no salen.
import { compararSellos, normalizarSello, selloEfectivo, selloDeOperacion, SELLO_CERO, TOPE_FUTURO_MS } from "sincro-sellos";
import { APLICADA, HECHA, DESCARTADA } from "sincro-operaciones";
import { VERSIONES, exigirVersionConocida } from "versiones";
import { CLAVE_DATOS, reiniciarListaEnDatos } from "datos-operaciones";
import { inicioValido, inicioDeEntrada, entradaDelMenu, inicioDeLoHecho, esOtraVuelta } from "menu-fechas";
import { platosEnElCatalogo } from "comida-calculo";

// Como mucho, los 8 últimos ciclos en el historial (antes vivía en ui/estado/menu.js: ahora lo necesita la operación).
export const HISTORY_MAX = 8;

// Las claves de cada menú y su lista de la compra en data-v1. Generar o deshacer en uno nunca toca al otro.
export const MENUS = Object.freeze({
  completo: Object.freeze({ menu: "rueda-de-platos:menu-v1", historial: "rueda-de-platos:history-v1", lista: "listaCompra" }),
  simple: Object.freeze({ menu: "rueda-de-platos:menu-simple-v1", historial: "rueda-de-platos:history-simple-v1", lista: "listaCompraSimple" }),
});
const menuDe = (nombre) => (Object.prototype.hasOwnProperty.call(MENUS, nombre) ? MENUS[nombre] : null);

const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const esTexto = (x) => typeof x === "string" && x.length > 0;
const esNumero = (x) => typeof x === "number" && Number.isFinite(x);
// Una clave de ración (`protein`, `carbo`…): un nombre de campo normal (no se parte por los puntos en ningún sitio, pero así
// tampoco puede chocar con «*» ni con `__proto__`).
const esClaveRacion = (c) => typeof c === "string" && /^[A-Za-z_$][\w$]*$/.test(c) && c !== "__proto__";
function exigir(condicion, texto) {
  if (!condicion) throw new Error(texto);
}
const lista = (x) => (Array.isArray(x) ? x : []);
const hecha = () => ({ resultado: HECHA });
const descartada = () => ({ resultado: DESCARTADA });

// ---------- Las marcas ----------

// El sello del menú: el mayor `_g` de sus huecos, tal cual (para saber si es esta misma operación) y efectivo (con el tope
// de 24 h del motor, para saber si gana: uno de un aparato con la hora disparatada cuenta como «hora 0»).
function selloDelMenu(menu) {
  let max = SELLO_CERO;
  for (const s of lista(menu)) if (esObjeto(s) && compararSellos(s._g, max) > 0) max = normalizarSello(s._g);
  return max;
}
const ganaAl = (ctx, sello) => compararSellos(selloDeOperacion(ctx), selloEfectivo(sello, ctx.ahora)) > 0;
const esLaMisma = (ctx, sello) => compararSellos(normalizarSello(sello), selloDeOperacion(ctx)) === 0;

// Un hueco sin las marcas del motor (lo que se guarda en el historial: cómo se generó).
function sinMarcas(hueco) {
  const { _g, _t, _e, ...resto } = hueco;
  return resto;
}
// Los huecos de un menú que se pone (al generar o al deshacer): sin las marcas de antes y con el `_g` de la operación.
const conMarca = (huecos, ctx) => huecos.map((h) => ({ ...sinMarcas(h), _g: selloDeOperacion(ctx) }));

// La hora más alta de las marcas de un menú, para el reloj del motor (`selloMaximo` del registro): los `_g` y los `_t` de
// sus huecos, sin las que van más de 24 h por delante (como `selloMaximo` de sincro-sellos.js con `_sellos`).
const horaMaxima = (sellos, ahora) =>
  sellos.map((s) => normalizarSello(s)[0]).reduce((max, ms) => (ms > max && ms <= ahora + TOPE_FUTURO_MS ? ms : max), 0);
export const selloMaximoMenu = (menu, ahora) =>
  horaMaxima(lista(menu).filter(esObjeto).flatMap((h) => [h._g, ...(esObjeto(h._t) ? Object.values(h._t) : [])]), ahora);
// La del historial: los cambios de fecha (`_i`). Sin ella, un aparato con el reloj atrasado no podría corregir la que puso otro.
export const selloMaximoHistorial = (historial, ahora) => horaMaxima(lista(historial).filter(esObjeto).map((e) => e._i), ahora);

// ---------- La migración, para el motor ----------
// Determinista y sin `uid()` (la pantalla y la transacción tienen que dar lo mismo). Conserva lo que no conoce de cada hueco
// y de cada entrada (también las marcas).

// FNV-1a de 32 bits, para el id que le falte a un hueco (en el código, huecos y entradas llevan id desde la primera versión:
// no debería usarse nunca). Sale de su posición y de los campos que pone el generador, **nunca de `raciones` ni de las
// marcas**, para que no cambie al tocarle las raciones.
function resumen(texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}
const CAMPOS_DEL_GENERADOR = ["week", "day", "mealType", "protein", "closedDish", "carbo", "verdura", "garbanzos", "item"];
function huecosLimpios(huecos, prefijo) {
  return lista(huecos)
    .filter(esObjeto)
    .map((h, i) => {
      if (esTexto(h.id)) return h;
      const base = JSON.stringify([i, ...CAMPOS_DEL_GENERADOR.map((c) => (h[c] === undefined ? null : h[c]))]);
      return { ...h, id: `${prefijo}${resumen(base)}` };
    });
}
// La lista de huecos de lo guardado: la lista suelta de siempre o el sobre de R13 (`{ version, slots }`, que nadie escribe
// todavía). Una versión mayor lanza (R12; protegerVersiones ya la para antes), con la clave de verdad en el error (el motor
// le pasa la clave a `migrar`; revisión del código de S4a, S2), como las demás migraciones. Cualquier otra forma, un menú
// vacío (antes se ignoraba igual: no hay nada que proteger en él).
export function migrarMenu(guardado, clave = MENUS.completo.menu) {
  if (Array.isArray(guardado)) return huecosLimpios(guardado, "h_");
  if (esObjeto(guardado)) {
    exigirVersionConocida(guardado, VERSIONES.menu, clave);
    if (Array.isArray(guardado.slots)) return huecosLimpios(guardado.slots, "h_");
  }
  return [];
}
// El historial igual (`lista` en el sobre). Se quedan solo las entradas que son objetos con `id` y que, con sus huecos
// limpios como los del menú, **tienen al menos un hueco**: una entrada sin `slots` rompía `HistoryPanel`, y una sin huecos no
// se puede volver a poner (dejaría «Deshacer» a la vista para acabar en un aviso de D-R4-2 falso; revisión del código de S4a,
// S1). La app nunca escribe una así (`generateMenu` siempre da huecos): solo puede venir de datos dañados.
export function migrarHistorial(guardado, clave = MENUS.completo.historial) {
  let entradas = null;
  if (Array.isArray(guardado)) entradas = guardado;
  else if (esObjeto(guardado)) {
    exigirVersionConocida(guardado, VERSIONES.historial, clave);
    if (Array.isArray(guardado.lista)) entradas = guardado.lista;
  }
  return lista(entradas)
    .filter((e) => esObjeto(e) && esTexto(e.id) && Array.isArray(e.slots))
    .map((e) => {
      const huecos = huecosLimpios(e.slots, `h_${e.id}_`);
      return huecos.every((h, i) => h === e.slots[i]) && huecos.length === e.slots.length ? e : { ...e, slots: huecos };
    })
    .filter((e) => e.slots.length > 0);
}

// Las claves, para el registro del motor (logica/sincro-registro.js). `siIlegible`: un menú o un historial con el JSON roto
// no bloquea la app (logica/sincro-operaciones.js, `leerDocumento`), como antes.
const DEF_MENU = Object.freeze({ migrar: migrarMenu, selloMaximo: selloMaximoMenu, siIlegible: () => [] });
const DEF_HISTORIAL = Object.freeze({ migrar: migrarHistorial, selloMaximo: selloMaximoHistorial, siIlegible: () => [] });
export const CLAVES_MENUS = Object.freeze({
  [MENUS.completo.menu]: DEF_MENU,
  [MENUS.completo.historial]: DEF_HISTORIAL,
  [MENUS.simple.menu]: DEF_MENU,
  [MENUS.simple.historial]: DEF_HISTORIAL,
});

// ---------- El menú actual ----------

// La entrada del historial de la que sale el menú que se ve (su id), o null si no hay menú. Ver la cabecera.
export function entradaActual(menu, historial) {
  const m = lista(menu);
  const h = lista(historial);
  if (!m.length || !esObjeto(m[0])) return null;
  const e = h.find((x) => esObjeto(x) && Array.isArray(x.slots) && esObjeto(x.slots[0]) && x.slots[0].id === m[0].id);
  if (e) return e.id;
  return h.length && esObjeto(h[0]) ? h[0].id : null;
}

// ---------- Las operaciones ----------

const generadoEnDe = (e) => (e && typeof e.generatedAt === "string" ? e.generatedAt : null);

// Lo de data-v1 de una operación de menú: reiniciar su lista (si gana al sello de la lista).
function conLista(estados, m, generadoEn, ctx) {
  const r = reiniciarListaEnDatos(estados, m.lista, generadoEn, ctx);
  return r ? r.estados : {};
}
// Una operación de menú repetida (el menú ya es el suyo): vuelve a poner lo suyo de data-v1, la lista, si aún no lo tiene.
// En el servidor no cambia nada (data-v1 ya lleva su sello, escrito en la misma transacción que el menú). Pero en lo que se
// ve, una confirmada se vuelve a aplicar sobre cada foto, y las fotos del menú y de data-v1 llegan por separado: sin esto,
// con la del menú ya llegada y la de data-v1 aún no, la lista que se ve volvería un instante a la de antes. Lo que se ve no va
// nunca hacia atrás (como `terminarSesion` con el índice en S3; revisión del código de S4b, S1).
function repetida(estados, m, generadoEn, ctx) {
  return reiniciarListaEnDatos(estados, m.lista, generadoEn, ctx) || hecha();
}

const OPERACIONES = {
  // { menu, entrada: { id, generatedAt, slots } }: el menú recién generado (lo genera la pantalla: `generateMenu` es
  // aleatorio y tiene que ir decidido en la operación) y su entrada del historial, con la hora real en `generatedAt` (se
  // enseña en el historial). En orden: si el menú ya es el de esta operación (repetida tras una respuesta perdida), hecha
  // (salvo la lista, si lo que se ve aún no la tiene: `repetida`);
  // si no gana al menú actual (otro aparato generó o deshizo **después**), hecha, sin entrar en el historial (D1); si gana,
  // pone el menú con su `_g`, la entrada la primera del historial (si no estaba), recorta a 8 y reinicia la lista.
  generarMenu: {
    claves: (a) => {
      const m = menuDe(a && a.menu);
      return m ? [m.menu, m.historial, CLAVE_DATOS] : [];
    },
    aplicar(estados, a, ctx) {
      const m = menuDe(a && a.menu);
      exigir(m, "generarMenu: menú no válido");
      const e = a.entrada;
      exigir(esObjeto(e) && esTexto(e.id) && Array.isArray(e.slots) && e.slots.length > 0, "generarMenu: entrada no válida");
      exigir(e.slots.every((h) => esObjeto(h) && esTexto(h.id)), "generarMenu: huecos no válidos");
      const menu = lista(estados[m.menu]);
      const historial = lista(estados[m.historial]);
      const sello = selloDelMenu(menu);
      if (esLaMisma(ctx, sello)) return repetida(estados, m, generadoEnDe(e), ctx);
      if (!ganaAl(ctx, sello)) return hecha();
      const huecos = e.slots.map(sinMarcas);
      const nuevoHistorial = historial.some((x) => esObjeto(x) && x.id === e.id)
        ? historial
        : [{ ...e, slots: huecos }, ...historial].slice(0, HISTORY_MAX);
      return {
        resultado: APLICADA,
        estados: {
          [m.menu]: conMarca(huecos, ctx),
          ...(nuevoHistorial !== historial ? { [m.historial]: nuevoHistorial } : {}),
          ...conLista(estados, m, generadoEnDe(e), ctx),
        },
      };
    },
  },
  // { menu, idEntrada, idAnterior }: vuelve al menú de antes. En orden: (1) el menú ya es el de esta operación → hecha
  // (salvo la lista, como en generarMenu);
  // (2) no gana al menú actual (otro aparato generó o deshizo **después**) → hecha; (3) `idEntrada` ya no está en el
  // historial (ya deshecho, también si lo deshizo el otro aparato: repetida no es lo mismo que superada) → hecha, sin
  // aviso; (4) el menú actual ya no es `idEntrada` (otro aparato generó **antes** otro sin que este lo viera) → descartada,
  // con el aviso de D-R4-2; (5) `idAnterior` ya no está → descartada. (6) Si no: quita `idEntrada` del historial, pone los
  // huecos de `idAnterior` con el `_g` de esta operación (sin `_t`: como antes, deshacer vuelve a las raciones con que se
  // generó) y reinicia la lista con el `generatedAt` de `idAnterior`.
  deshacerMenu: {
    claves: (a) => {
      const m = menuDe(a && a.menu);
      return m ? [m.menu, m.historial, CLAVE_DATOS] : [];
    },
    aplicar(estados, a, ctx) {
      const m = menuDe(a && a.menu);
      exigir(m && esTexto(a.idEntrada) && esTexto(a.idAnterior), "deshacerMenu: datos no válidos");
      const menu = lista(estados[m.menu]);
      const historial = lista(estados[m.historial]);
      const sello = selloDelMenu(menu);
      if (esLaMisma(ctx, sello)) {
        const puesta = historial.find((x) => esObjeto(x) && x.id === a.idAnterior);
        return puesta ? repetida(estados, m, generadoEnDe(puesta), ctx) : hecha();
      }
      if (!ganaAl(ctx, sello)) return hecha();
      if (!historial.some((x) => esObjeto(x) && x.id === a.idEntrada)) return hecha();
      if (entradaActual(menu, historial) !== a.idEntrada) return descartada();
      const anterior = historial.find((x) => esObjeto(x) && x.id === a.idAnterior);
      if (!anterior || !Array.isArray(anterior.slots) || !anterior.slots.length) return descartada();
      return {
        resultado: APLICADA,
        estados: {
          [m.menu]: conMarca(anterior.slots.filter(esObjeto), ctx),
          [m.historial]: historial.filter((x) => !(esObjeto(x) && x.id === a.idEntrada)),
          ...conLista(estados, m, generadoEnDe(anterior), ctx),
        },
      };
    },
  },
  // { menu, slotId, raciones: { <clave>: valor | null }, todas? }: cambia las raciones de un hueco (el detalle de una
  // comida). En el mismo orden que deshacer: si no gana al menú actual (se volvió a poner **después**, exista o no el
  // hueco; también tras una respuesta perdida), hecha; si el hueco no está (el menú se cambió antes en otro aparato y este
  // no lo había visto), descartada (D-R4-2). `todas` («restablecer»): quita cada ración del hueco cuyo sello no sea más
  // nuevo y sella «*». Cada ración se pone (o se quita, con null) si gana a su sello y al de «*». Se compacta por ración.
  editarHueco: {
    claves: (a) => {
      const m = menuDe(a && a.menu);
      return m ? [m.menu] : [];
    },
    datos: (a) => {
      const m = menuDe(a && a.menu);
      if (!m || !esTexto(a.slotId) || !esObjeto(a.raciones)) return null;
      const d = Object.keys(a.raciones).map((k) => `${m.menu}|${a.slotId}.${k}`);
      if (a.todas) d.push(`${m.menu}|${a.slotId}.*`);
      return d;
    },
    aplicar(estados, a, ctx) {
      const m = menuDe(a && a.menu);
      exigir(m && esTexto(a.slotId) && esObjeto(a.raciones), "editarHueco: datos no válidos");
      exigir(Object.entries(a.raciones).every(([k, v]) => esClaveRacion(k) && (v === null || esNumero(v))), "editarHueco: raciones no válidas");
      const menu = lista(estados[m.menu]);
      if (!ganaAl(ctx, selloDelMenu(menu))) return hecha();
      const i = menu.findIndex((h) => esObjeto(h) && h.id === a.slotId);
      if (i < 0) return descartada();
      const hueco = menu[i];
      const raciones = { ...(esObjeto(hueco.raciones) ? hueco.raciones : {}) };
      const t = { ...(esObjeto(hueco._t) ? hueco._t : {}) };
      const propio = selloDeOperacion(ctx);
      let cambia = false;
      if (a.todas && ganaAl(ctx, t["*"])) {
        for (const k of Object.keys(raciones)) {
          if (ganaAl(ctx, t[k])) delete raciones[k];
        }
        t["*"] = propio;
        cambia = true;
      }
      for (const [k, v] of Object.entries(a.raciones)) {
        if (!ganaAl(ctx, t[k]) || !ganaAl(ctx, t["*"])) continue;
        if (v === null) delete raciones[k];
        else raciones[k] = v;
        t[k] = propio;
        cambia = true;
      }
      if (!cambia) return hecha();
      const nuevo = { ...hueco, raciones, _t: t };
      return { resultado: APLICADA, estados: { [m.menu]: menu.map((h, j) => (j === i ? nuevo : h)) } };
    },
  },
  // { menu, idEntrada, inicio }: qué lunes empieza la semana 1 de un menú. Se guarda en su entrada del historial, con su sello
  // (`_i`): gana el cambio hecho más tarde. Si la entrada ya no está, hay que mirar el menú para saber por qué: si se puso después de
  // esta operación (se deshizo, o es una confirmada que se vuelve a aplicar), hecha y sin aviso; si no, otro aparato lo había
  // deshecho antes sin que este lo viera, y se descarta con el aviso de D-R4-2.
  ponerInicioMenu: {
    claves: (a) => {
      const m = menuDe(a && a.menu);
      return m ? [m.menu, m.historial] : [];
    },
    // Con las dos claves: la compactación pide que lo que pone cubra todas las de la operación.
    datos: (a) => {
      const m = menuDe(a && a.menu);
      return m && esTexto(a.idEntrada) ? [m.menu, m.historial].map((clave) => `${clave}|${a.idEntrada}.inicio`) : null;
    },
    aplicar(estados, a, ctx) {
      const m = menuDe(a && a.menu);
      exigir(m && esTexto(a.idEntrada) && inicioValido(a.inicio), "ponerInicioMenu: datos no válidos");
      const historial = lista(estados[m.historial]);
      const entrada = historial.find((e) => esObjeto(e) && e.id === a.idEntrada);
      if (!entrada) return ganaAl(ctx, selloDelMenu(estados[m.menu])) ? descartada() : hecha();
      if (!ganaAl(ctx, entrada._i)) return hecha();
      const nueva = { ...entrada, inicio: a.inicio, _i: selloDeOperacion(ctx) };
      return { resultado: APLICADA, estados: { [m.historial]: historial.map((e) => (e === entrada ? nueva : e)) } };
    },
  },
};
// Todas, por nombre, para el registro del motor. Una operación nunca se quita ni cambia de significado.
export const OPERACIONES_MENUS = Object.freeze(OPERACIONES);

// ---------- Lo que manda cada pantalla ----------
// Lo decide la lógica (con sus casos en validacion/), con lo que se ve **en ese momento**; el hook solo la hace. Devuelven
// `{ nombre, args }` o null si no hay nada que mandar.
const op = (nombre, args) => ({ nombre, args });

// Generar: el menú ya generado (`generateMenu`, con los datos y el historial que se ven), con el id de su entrada (`uid()`)
// y la hora real (`generatedAt`), decididos al generarlo. `inicio`: qué lunes empieza (logica/menu-fechas.js); sin él, no se sabe.
export function opGenerar(menu, slots, { id, generatedAt, inicio }) {
  if (!menuDe(menu) || !Array.isArray(slots) || !slots.length) return null;
  return op("generarMenu", { menu, entrada: { id, generatedAt, ...(inicioValido(inicio) ? { inicio } : {}), slots: slots.map(sinMarcas) } });
}
// ¿Se puede repetir el menú que se ve? Solo si sus platos siguen en el catálogo: con uno que falte, el menú «nuevo» nacería con
// comidas sin kcal y sin nada que comprar.
export const sePuedeRepetir = (menuVisto, datos) => lista(menuVisto).length > 0 && platosEnElCatalogo(datos, menuVisto);
// Otra vuelta del mismo menú: uno **nuevo** (`generarMenu`), con los mismos platos y las raciones que se ven, pero con huecos de id nuevo
// (`idHueco()`). Moviendo solo la fecha, las comidas de la primera vuelta seguirían como hechas y no se compraría nada para ellas.
export function opRepetir(menu, menuVisto, datos, { id, generatedAt, inicio, idHueco }) {
  if (!sePuedeRepetir(menuVisto, datos)) return null;
  return opGenerar(menu, menuVisto.map((h) => ({ ...h, id: idHueco() })), { id, generatedAt, inicio });
}
// Desde cuándo se cuenta si una fecha nueva es otra vuelta (`esOtraVuelta`): lo que se ha hecho de verdad. En el Menú simple no se marcan
// comidas, así que no se puede saber: vale la fecha que tiene puesta (si solo se moviera, la lista de la compra seguiría tachada).
export const hechoDesde = (menu, menuVisto, inicio, datos) =>
  (menu === "completo" ? inicioDeLoHecho(menuVisto, datos && datos.comidasCompletadas, inicio) : inicio);
// La respuesta a «¿En qué semana estás?»: corregir la fecha del menú que se ve o, si es otra vuelta (`esOtraVuelta`), repetirlo con esa
// fecha. `nuevo`: lo que necesita un menú nuevo (`id`, `generatedAt`, `idHueco`). null si no cambia nada, si el menú no está en el
// historial (no hay dónde guardarla) o si tocaría repetirlo y no se puede.
export function opInicio(menu, menuVisto, historialVisto, inicio, datos, nuevo) {
  const entrada = entradaDelMenu(menuVisto, historialVisto);
  if (!menuDe(menu) || !entrada || !inicioValido(inicio)) return null;
  const actual = inicioDeEntrada(entrada);
  if (actual === inicio) return null;
  if (esOtraVuelta(actual, inicio, hechoDesde(menu, menuVisto, actual, datos))) return opRepetir(menu, menuVisto, datos, { ...nuevo, inicio });
  return op("ponerInicioMenu", { menu, idEntrada: entrada.id, inicio });
}
// Deshacer: del menú actual (`entradaActual`) a la entrada siguiente del historial. null si no hay a dónde volver (es lo
// que dice si se puede pulsar «Deshacer»).
export function opDeshacer(menu, menuVisto, historialVisto) {
  if (!menuDe(menu)) return null;
  const h = lista(historialVisto);
  const actual = entradaActual(menuVisto, h);
  if (!actual) return null;
  const i = h.findIndex((x) => esObjeto(x) && x.id === actual);
  const anterior = i >= 0 ? h[i + 1] : null;
  if (!esObjeto(anterior) || !esTexto(anterior.id)) return null;
  return op("deshacerMenu", { menu, idEntrada: actual, idAnterior: anterior.id });
}
// Las raciones de un hueco (`updateMeal(mealId, { raciones })`, el detalle de una comida, que manda el objeto entero): lo que
// cambia respecto a lo que se ve. `{}` es «restablecer» (todas). null si no cambia nada o el hueco no se ve.
export function opHueco(menu, menuVisto, slotId, patch) {
  if (!menuDe(menu) || !esObjeto(patch) || !esObjeto(patch.raciones)) return null;
  const hueco = lista(menuVisto).find((h) => esObjeto(h) && h.id === slotId);
  if (!hueco) return null;
  const ahora = esObjeto(hueco.raciones) ? hueco.raciones : {};
  const nuevas = patch.raciones;
  if (!Object.keys(nuevas).length) return Object.keys(ahora).length ? op("editarHueco", { menu, slotId, raciones: {}, todas: true }) : null;
  const raciones = {};
  for (const [k, v] of Object.entries(nuevas)) if (esNumero(v) && ahora[k] !== v) raciones[k] = v;
  for (const k of Object.keys(ahora)) if (!(k in nuevas)) raciones[k] = null;
  return Object.keys(raciones).length ? op("editarHueco", { menu, slotId, raciones }) : null;
}
