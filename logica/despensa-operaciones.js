// ---------- La despensa como operaciones del motor de sincronización (R4, subtarea S4b) ----------
// Módulo de lógica pura (sin JSX, sin React, sin Firebase). Diseño: local/auditoria-2026-11/16-r4-s4-menus-despensa.md (§4
// la despensa, §5 lo que toca dos claves; versión 3.1, aprobado por Pablo el 28-nov); el motor y cómo se pasa una clave a
// él: documentacion/sincronizacion.md.
//
// Hasta S4b, `useDespensa` guardaba `rueda-de-platos:despensa-v1` **entera desde la memoria** medio segundo después de cada
// cambio: con dos aparatos, el último en guardar borraba lo que había apuntado el otro (lo comprado en el súper, lo
// descontado al marcar una comida, lo recontado). Y marcar una comida eran dos escrituras sueltas (la marca por el motor
// desde S2, el descuento por el camino de antes), así que podía quedar la comida marcada y la despensa sin descontar.
//
// **Las cantidades: recuentos y movimientos** (diseño, §4.2; D2 de Pablo). Para una sola persona el orden de las horas (el
// reloj del motor) es el orden real de lo que pasó, y de ahí sale la regla de fondo: **un recuento ya incluye todo lo que
// pasó antes que él**. Hay dos clases de cambios de los gramos:
// - **recuento** («tengo 300 g», lo que se escribe en el campo de la cantidad): absoluto. Sella `items.<id>.gramos` (el
//   recuento de la entrada) y `recuento.<foodId>` (el del alimento, que no se pierde aunque la entrada se quite o se junte);
// - **movimiento** (añadir algo que ya había, comprar, destachar, descontar y devolver una comida, juntar al cambiar de zona,
//   los botones ±50/±100 de la ficha): relativo. Cada uno se apunta en `_aplicadas` con lo movido de verdad y su hora.
// Reglas (los números son los del diseño):
// 1. descontar y devolver una comida se deciden **por alimento**: más viejo que el recuento del alimento, no se toca ese
//    alimento (el reparto salta las entradas a 0, y por entrada se descontaría dos veces);
// 2. los demás movimientos, **por la entrada** que tocan, sin pasar a otra: más viejo que su recuento, no se aplica;
// 3. un movimiento que se aplica se suma sin bajar de 0 y se apunta lo movido de verdad;
// 4. un recuento que gana pone su valor **más los movimientos de esa entrada más nuevos que él** (así contar 300 g sin red a
//    las 10:00 y descontar 80 g a las 10:30 en el otro aparato da 220 g, llegue antes lo que llegue);
// 5. un recuento que no gana se pierde en silencio;
// 6. crear una entrada no es un recuento (si no, dos «añadir arroz» sin verse perderían uno);
// 7. lo que deshace un movimiento (devolver una comida, destachar) se compara con **la hora de lo que deshace** (`_t` del
//    consumo o de la compra) y su fila lleva esa hora; «Cambié algo» descuenta lo nuevo a la hora de la comida (`desde`);
// 8. es exacto mientras haya existencias (lo movido de verdad, tras el tope de 0, es lo que cuenta).
// Todas las comparaciones usan el sello **efectivo** (el tope de 24 h del motor): una fila «del futuro» cuenta como hora 0.
//
// Lo guardado (sin subir la versión: todo son campos técnicos opcionales, que la exportación no saca):
// - `_sellos`: `menuConfirmadoId`, `compras` y `compras.<clave de fila>`, `items.<id>` (existe), `items.<id>.gramos`,
//   `items.<id>.tengo`, `items.<id>.zona`, `recuento.<foodId>`, `limpieza.<id>` y `limpieza.<id>.comprado`. `consumos` no
//   lleva sello propio: lo decide la marca de la comida en data-v1 (`comidas.<fecha>.<tipo>`);
// - `_aplicadas`: los últimos 300 movimientos, en el orden en que se aplicaron, `[opId, sello, itemId | null, gramos]`
//   (`sello` es la pareja `[ms, id]` con que cuenta: la de la operación o, si deshace algo, la de lo que deshace). Recortada
//   por número y no por edad: un movimiento que llega con días de retraso tiene una hora vieja, y una poda por edad lo
//   quitaría al escribirlo, con lo que su repetición tras una respuesta perdida volvería a sumar;
// - `_t` dentro de cada `consumos[fecha][tipo]` y de cada `compras[clave]`: el sello de lo que hizo ese descuento o esa compra.
import {
  gana, conSello, selloDe, selloDeOperacion, compararSellos, selloEfectivo, normalizarSello, podarSellos, selloMaximo,
  iguales, SELLO_CERO, TOPE_FUTURO_MS,
} from "sincro-sellos";
import { APLICADA, HECHA, DESCARTADA } from "sincro-operaciones";
import { VERSIONES, exigirVersionConocida } from "versiones";
import { ZONAS, despensaVacia, zonaPorDefecto, zonaAlComprar, usaCantidad, menuEstaConfirmado, sellarCambios } from "despensa";
import { getFood, platoSinAlimento } from "macros";
import { necesidadesComida } from "lista-compra-neta";
import { necesidadesComidaReal, estaHecha, tieneCambios } from "comida-real";
import { CLAVE_DATOS, OPERACIONES_DATOS } from "datos-operaciones";
import { clavesDeComida, marcarEnSuSitio, quitarEnSuSitio, esSuMarcaComida, claveMesComidas, mesDeFechaComida } from "comidas-meses";

export const CLAVE_DESPENSA = "rueda-de-platos:despensa-v1";
export const MAX_APLICADAS = 300;
// Orden en el que se gasta lo que hay al cocinar (el de logica/despensa.js): lo fresco primero, lo congelado al final.
const ORDEN_CONSUMO = ["nevera", "despensa", "congelador"];

const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const esTexto = (x) => typeof x === "string" && x.length > 0;
const esNumero = (x) => typeof x === "number" && Number.isFinite(x);
const esFecha = (f) => typeof f === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f);
const lista = (x) => (Array.isArray(x) ? x : []);
const tieneGramos = (i) => typeof i.gramos === "number";
const redondear = (n) => Math.round(Number(n) || 0);
function exigir(condicion, texto) {
  if (!condicion) throw new Error(texto);
}
const hecha = () => ({ resultado: HECHA });
const descartada = () => ({ resultado: DESCARTADA });
const dato = (ruta) => `${CLAVE_DESPENSA}|${ruta}`;

// Las rutas de los sellos (solo son etiquetas: no se parten por los puntos en ningún sitio).
const R_CONFIRMADO = "menuConfirmadoId";
const R_COMPRAS = "compras";
const rCompra = (clave) => `compras.${clave}`;
const rItem = (id) => `items.${id}`;
const rCampo = (id, campo) => `items.${id}.${campo}`;
const rRecuento = (foodId) => `recuento.${foodId}`;
const rLimpieza = (id) => `limpieza.${id}`;
const rComprado = (id) => `limpieza.${id}.comprado`;

// ---------- La migración, para el motor ----------

// FNV-1a de 32 bits, para los ids que falten (como en datos-operaciones.js): siempre el mismo con el mismo contenido.
function resumen(texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}
// Lo de `migrarDespensa` (logica/despensa.js), pero **determinista**: los ids que falten, derivados del contenido y la
// posición (nunca `uid()`: la pantalla y la transacción tienen que dar lo mismo), y **sin `hoy`** (no pone `actualizado` a
// lo que no lo tiene: no lo usa nada todavía y el día cambiaría entre la pantalla y la transacción). Conserva lo que no
// conoce (`_sellos`, `_aplicadas`, campos de una versión más nueva). Una versión mayor lanza (R12).
export function migrarDespensaMotor(guardado) {
  if (!esObjeto(guardado)) return despensaVacia();
  exigirVersionConocida(guardado, VERSIONES.despensa, CLAVE_DESPENSA);
  const items = lista(guardado.items)
    .filter((i) => esObjeto(i) && i.foodId)
    .map((i, n) => {
      const item = { ...i };
      if (!esTexto(item.id)) item.id = `i_${resumen(JSON.stringify([n, i.foodId, i.zona || null]))}`;
      if (!ZONAS.includes(item.zona)) item.zona = "despensa";
      if (!tieneGramos(item) && typeof item.tengo !== "boolean") item.gramos = redondear(item.gramos);
      return item;
    });
  const limpieza = lista(guardado.limpieza)
    .filter((c) => esObjeto(c) && typeof c.nombre === "string" && c.nombre.trim())
    .map((c, n) => ({ ...c, id: esTexto(c.id) ? c.id : `l_${resumen(JSON.stringify([n, c.nombre]))}`, comprado: !!c.comprado }));
  return {
    ...guardado,
    version: VERSIONES.despensa,
    items,
    menuConfirmadoId: guardado.menuConfirmadoId || null,
    consumos: esObjeto(guardado.consumos) ? guardado.consumos : {},
    compras: esObjeto(guardado.compras) ? guardado.compras : {},
    limpieza,
  };
}

// La poda: los sellos de más de 400 días (como siempre) y `_aplicadas` recortada a las 300 últimas (por número: arriba).
export function podarDespensa(doc, ahora) {
  let d = podarSellos(doc, ahora);
  if (esObjeto(d) && Array.isArray(d._aplicadas) && d._aplicadas.length > MAX_APLICADAS) d = { ...d, _aplicadas: d._aplicadas.slice(-MAX_APLICADAS) };
  return d;
}
// La hora más alta para el reloj del motor: la de `_sellos` y también la de los movimientos de `_aplicadas` (si no, un
// aparato que ve un movimiento hecho con el reloj adelantado podría recontar con una hora menor, y el recuento le volvería a
// sumar ese movimiento; diseño, §2). Sin las que van más de 24 h por delante.
export function selloMaximoDespensa(doc, ahora) {
  let max = selloMaximo(doc, ahora);
  for (const f of lista(doc && doc._aplicadas)) {
    const n = normalizarSello(Array.isArray(f) ? f[1] : null);
    if (n[0] > max && n[0] <= ahora + TOPE_FUTURO_MS) max = n[0];
  }
  return max;
}

export const CLAVES_DESPENSA = Object.freeze({
  [CLAVE_DESPENSA]: Object.freeze({ migrar: migrarDespensaMotor, podar: podarDespensa, selloMaximo: selloMaximoDespensa }),
});

// ---------- Recuentos y movimientos ----------

// La despensa que hay (la de la transacción o la de la pantalla), o una vacía: es un objeto único de la cuenta (§5.1,
// regla 3 del diseño general), así que una operación la crea si falta.
const despensaDe = (estados) => (esObjeto(estados[CLAVE_DESPENSA]) ? estados[CLAVE_DESPENSA] : despensaVacia());

// ¿Un movimiento con hora `sello` es posterior a `recuento`? (Estrictamente; el recuento, efectivo.)
// Sin ningún recuento (hora 0 efectiva), nada lo incluye: se aplica, también lo de antes de S4b (sin `_t`, hora 0), que se
// devuelve o se resta como antes (regla 7, última frase). Con un recuento hecho con S4b, lo de antes se salta. Con `>` a
// secas, hora 0 contra hora 0 no era «posterior» y lo de antes de S4b no se devolvía ni se restaba nunca (revisión del código
// de S4b, I1).
const posterior = (sello, recuento, ahora) => {
  const r = selloEfectivo(recuento, ahora);
  return r[0] === 0 || compararSellos(sello, r) > 0;
};
const yaAplicada = (P, opId) => lista(P._aplicadas).some((f) => Array.isArray(f) && f[0] === opId);
const conFilas = (P, filas) => (filas.length ? { ...P, _aplicadas: [...lista(P._aplicadas), ...filas] } : P);

// Mueve `delta` gramos de una entrada (sin bajar de 0). Devuelve la despensa nueva y lo movido de verdad.
function mover(P, itemId, delta) {
  let movido = 0;
  const items = P.items.map((i) => {
    if (i.id !== itemId || !tieneGramos(i)) return i;
    const nuevo = Math.max(0, i.gramos + delta);
    movido = nuevo - i.gramos;
    return movido ? { ...i, gramos: nuevo } : i;
  });
  return { P: movido ? { ...P, items } : P, movido };
}
// Un movimiento por entrada (regla 2): se salta si es anterior al recuento de esa entrada. Devuelve también su fila.
function moverEntrada(P, itemId, delta, sello, opId, ahora) {
  if (!posterior(sello, selloDe(P, rCampo(itemId, "gramos")), ahora)) return { P, fila: [opId, sello, itemId, 0], movido: 0 };
  const r = mover(P, itemId, delta);
  return { P: r.P, fila: [opId, sello, itemId, r.movido], movido: r.movido };
}

// Descuenta las necesidades de una comida (regla 1, por alimento) y apunta el consumo con lo movido de verdad y su `_t`.
function descontar(P, { fecha, tipo, slotId, necesidades }, sello, opId, ahora) {
  const porAlimento = {};
  lista(necesidades).forEach((n) => {
    if (n && n.foodId && esNumero(n.gramos) && n.gramos > 0) porAlimento[n.foodId] = (porAlimento[n.foodId] || 0) + n.gramos;
  });
  let d = P;
  const filas = [];
  const descontado = [];
  for (const [foodId, gramos] of Object.entries(porAlimento)) {
    if (!posterior(sello, selloDe(d, rRecuento(foodId)), ahora)) {
      filas.push([opId, sello, null, 0]);
      continue;
    }
    let resta = redondear(gramos);
    for (const zona of ORDEN_CONSUMO) {
      for (const i of d.items.filter((x) => x.foodId === foodId && x.zona === zona && tieneGramos(x) && x.gramos > 0)) {
        if (resta <= 0) break;
        const r = mover(d, i.id, -Math.min(i.gramos, resta));
        d = r.P;
        resta += r.movido;
        descontado.push({ itemId: i.id, foodId, zona, gramos: -r.movido });
        filas.push([opId, sello, i.id, r.movido]);
      }
    }
  }
  if (!filas.length) filas.push([opId, sello, null, 0]);
  const consumos = esObjeto(d.consumos) ? d.consumos : {};
  const delDia = { ...(esObjeto(consumos[fecha]) ? consumos[fecha] : {}), [tipo]: { slotId: slotId || null, items: descontado, _t: sello } };
  return conFilas({ ...d, consumos: { ...consumos, [fecha]: delDia } }, filas);
}
// Devuelve el consumo de una comida (regla 7: por alimento, con la hora del descuento que deshace; la fila, con esa hora). Una
// entrada que ya no está se suma a otra del alimento o se vuelve a crear con id `<opId>:<n>`. Quita el consumo.
function devolver(P, { fecha, tipo }, ctx) {
  const opId = ctx.id;
  const ahora = ctx.ahora;
  const consumos = esObjeto(P.consumos) ? P.consumos : {};
  const consumo = esObjeto(consumos[fecha]) ? consumos[fecha][tipo] : null;
  if (!esObjeto(consumo)) return P;
  const sello = consumo._t ? normalizarSello(consumo._t) : SELLO_CERO;
  let d = P;
  const filas = [];
  let n = 0;
  for (const x of lista(consumo.items)) {
    if (!x || !x.foodId || !esNumero(x.gramos) || x.gramos <= 0) continue;
    if (!posterior(sello, selloDe(d, rRecuento(x.foodId)), ahora)) {
      filas.push([opId, sello, null, 0]);
      continue;
    }
    let destino = d.items.find((i) => i.id === x.itemId && tieneGramos(i)) || d.items.find((i) => i.foodId === x.foodId && tieneGramos(i));
    if (!destino) {
      destino = { id: `${opId}:${n++}`, foodId: x.foodId, zona: ZONAS.includes(x.zona) ? x.zona : "despensa", gramos: 0 };
      d = { ...conSello(d, rItem(destino.id), ctx), items: [...d.items, destino] };
    }
    const r = mover(d, destino.id, x.gramos);
    d = r.P;
    filas.push([opId, sello, destino.id, r.movido]);
  }
  if (!filas.length) filas.push([opId, sello, null, 0]);
  const delDia = { ...consumos[fecha] };
  delete delDia[tipo];
  const nuevos = { ...consumos };
  if (Object.keys(delDia).length) nuevos[fecha] = delDia;
  else delete nuevos[fecha];
  return conFilas({ ...d, consumos: nuevos }, filas);
}

// El resultado de una operación de la despensa: `actualizado` (la hora real, un dato) puesto con la fecha de la operación a lo
// que ha cambiado (`sellarCambios`, logica/despensa.js), y aplicada si cambia algo.
function resultado(antes, despues, fecha, extra = {}) {
  if (despues === antes && !Object.keys(extra).length) return hecha();
  const P = despues === antes ? antes : sellarCambios(antes, despues, fecha);
  return { resultado: APLICADA, estados: { ...extra, ...(despues === antes ? {} : { [CLAVE_DESPENSA]: P }) } };
}
const claves = () => [CLAVE_DESPENSA];
const conFecha = (a, nombre) => exigir(a && esFecha(a.fecha), `${nombre}: fecha no válida`);

// ---------- Las operaciones de la despensa ----------

const OPERACIONES = {
  // { foodId, zona, conCantidad, gramos | tengo, idNuevo, fecha }: añadir (pantalla «Añadir»). Lo que depende del catálogo
  // (la zona por defecto, si va con cantidad) lo decide la pantalla. Si al aplicarse hay ya una entrada de ese alimento en esa
  // zona y del mismo tipo, se le suma (movimiento, regla 2) o se pone `tengo`; si no, se crea `idNuevo` (crear no es un
  // recuento, regla 6). Dos aparatos que añaden lo mismo sin verse acaban en una entrada con la suma. Repetida (su id en
  // `_aplicadas`, o `idNuevo` ya creado o quitado) → hecha. Nunca descartada.
  anadirArticulo: {
    claves,
    aplicar(estados, a, ctx) {
      conFecha(a, "anadirArticulo");
      exigir(esTexto(a.foodId) && ZONAS.includes(a.zona) && esTexto(a.idNuevo), "anadirArticulo: datos no válidos");
      exigir(a.conCantidad ? esNumero(a.gramos) && a.gramos >= 0 : true, "anadirArticulo: gramos no válidos");
      const P = despensaDe(estados);
      if (yaAplicada(P, ctx.id) || P.items.some((i) => i.id === a.idNuevo) || selloDe(P, rItem(a.idNuevo)) !== SELLO_CERO) return hecha();
      const sello = selloDeOperacion(ctx);
      const existente = P.items.find((i) => i.foodId === a.foodId && i.zona === a.zona && tieneGramos(i) === !!a.conCantidad);
      let d;
      if (existente && a.conCantidad) {
        const r = moverEntrada(P, existente.id, redondear(a.gramos), sello, ctx.id, ctx.ahora);
        d = conFilas(r.P, [r.fila]);
      } else if (existente) {
        d = gana(ctx, P, rCampo(existente.id, "tengo"))
          ? conSello({ ...P, items: P.items.map((i) => (i.id === existente.id ? { ...i, tengo: true } : i)) }, rCampo(existente.id, "tengo"), ctx)
          : P;
        d = conFilas(d, [[ctx.id, sello, existente.id, 0]]);
      } else {
        const item = a.conCantidad
          ? { id: a.idNuevo, foodId: a.foodId, zona: a.zona, gramos: Math.max(0, redondear(a.gramos)) }
          : { id: a.idNuevo, foodId: a.foodId, zona: a.zona, tengo: true };
        d = conFilas(conSello({ ...P, items: [...P.items, item] }, rItem(item.id), ctx), [[ctx.id, sello, item.id, item.gramos || 0]]);
      }
      return resultado(P, d, a.fecha);
    },
  },
  // { id, cambios: { gramos?, tengo?, zona? }, fecha }: lo cambiado de una entrada (la lista o la ficha, con la copia de cuando
  // se abrió). `gramos` es un **recuento** (regla 4): pone el valor más los movimientos de esa entrada más nuevos que él, y
  // sella la entrada y el alimento. `tengo` y `zona`, «pon» con su sello. Al cambiar de zona a una donde ya hay ese alimento,
  // se juntan como siempre: la movida se quita y sus gramos son un movimiento sobre la otra (regla 2). Entrada que no está:
  // hecha si la quitó esta misma operación (al juntar, con la respuesta perdida); si no, descartada (D-R4-2).
  editarArticulo: {
    claves,
    datos: (a) => (a && esTexto(a.id) && esObjeto(a.cambios) ? Object.keys(a.cambios).map((c) => dato(rCampo(a.id, c))) : null),
    aplicar(estados, a, ctx) {
      conFecha(a, "editarArticulo");
      exigir(esTexto(a.id) && esObjeto(a.cambios), "editarArticulo: datos no válidos");
      const { gramos, tengo, zona } = a.cambios;
      exigir(gramos === undefined || (esNumero(gramos) && gramos >= 0), "editarArticulo: gramos no válidos");
      exigir(tengo === undefined || typeof tengo === "boolean", "editarArticulo: tengo no válido");
      exigir(zona === undefined || ZONAS.includes(zona), "editarArticulo: zona no válida");
      const P = despensaDe(estados);
      const item = P.items.find((i) => i.id === a.id);
      if (!item) return compararSellos(selloDe(P, rItem(a.id)), selloDeOperacion(ctx)) === 0 ? hecha() : descartada();
      const sello = selloDeOperacion(ctx);
      let d = P;
      let actual = item;
      const poner = (cambio) => {
        actual = { ...actual, ...cambio };
        d = { ...d, items: d.items.map((i) => (i.id === a.id ? actual : i)) };
      };
      if (gramos !== undefined && tieneGramos(item) && gana(ctx, P, rCampo(a.id, "gramos"))) {
        const despues = lista(P._aplicadas).reduce((s, f) => (Array.isArray(f) && f[2] === a.id && compararSellos(selloEfectivo(f[1], ctx.ahora), sello) > 0 && esNumero(f[3]) ? s + f[3] : s), 0);
        poner({ gramos: Math.max(0, redondear(gramos) + despues) });
        d = conSello(d, rCampo(a.id, "gramos"), ctx);
        if (gana(ctx, d, rRecuento(item.foodId))) d = conSello(d, rRecuento(item.foodId), ctx);
      }
      if (tengo !== undefined && !tieneGramos(item) && gana(ctx, P, rCampo(a.id, "tengo"))) {
        poner({ tengo });
        d = conSello(d, rCampo(a.id, "tengo"), ctx);
      }
      if (zona !== undefined && gana(ctx, P, rCampo(a.id, "zona"))) {
        d = conSello(d, rCampo(a.id, "zona"), ctx);
        const companero = zona !== item.zona ? d.items.find((i) => i.id !== a.id && i.foodId === item.foodId && i.zona === zona && tieneGramos(i) === tieneGramos(item)) : null;
        if (companero) {
          d = conSello({ ...d, items: d.items.filter((i) => i.id !== a.id) }, rItem(a.id), ctx);
          if (tieneGramos(actual)) {
            const r = moverEntrada(d, companero.id, actual.gramos, sello, ctx.id, ctx.ahora);
            d = conFilas(r.P, [r.fila]);
          } else if (actual.tengo && !companero.tengo && gana(ctx, d, rCampo(companero.id, "tengo"))) {
            // `tengo` es un dato «pon» con su sello: solo si gana al del compañero (revisión del código de S4b, M1).
            d = conSello({ ...d, items: d.items.map((i) => (i.id === companero.id ? { ...i, tengo: true } : i)) }, rCampo(companero.id, "tengo"), ctx);
          }
        } else if (zona !== actual.zona) {
          poner({ zona });
        }
      }
      return resultado(P, d, a.fecha);
    },
  },
  // { id, gramos, fecha }: los botones −100/−50/+50/+100 de la ficha («para cuando has gastado algo sin pasar por el menú»):
  // un **movimiento** sobre esa entrada (regla 2), no un recuento. Repetida (su id en `_aplicadas`) → hecha. Entrada que no
  // está → descartada. Nunca se compacta (suma).
  moverArticulo: {
    claves,
    aplicar(estados, a, ctx) {
      conFecha(a, "moverArticulo");
      exigir(esTexto(a.id) && esNumero(a.gramos), "moverArticulo: datos no válidos");
      const P = despensaDe(estados);
      if (yaAplicada(P, ctx.id)) return hecha();
      const item = P.items.find((i) => i.id === a.id);
      if (!item || !tieneGramos(item)) return descartada();
      const r = moverEntrada(P, a.id, redondear(a.gramos), selloDeOperacion(ctx), ctx.id, ctx.ahora);
      return resultado(P, conFilas(r.P, [r.fila]), a.fecha);
    },
  },
  // { id, fecha }: quitar una entrada. Deja su sello aunque ya no estuviera. Si tenía gramos, sella también el recuento del
  // alimento: quitarla es contar que ahí ya no queda nada (protege como recontarla a 0; R2-M4 de la revisión del diseño).
  quitarArticulo: {
    claves,
    aplicar(estados, a, ctx) {
      conFecha(a, "quitarArticulo");
      exigir(esTexto(a.id), "quitarArticulo: id no válido");
      const P = despensaDe(estados);
      if (!gana(ctx, P, rItem(a.id))) return hecha();
      const item = P.items.find((i) => i.id === a.id);
      let d = conSello({ ...P, items: P.items.filter((i) => i.id !== a.id) }, rItem(a.id), ctx);
      if (item && tieneGramos(item) && gana(ctx, d, rRecuento(item.foodId))) d = conSello(d, rRecuento(item.foodId), ctx);
      return resultado(P, d, a.fecha);
    },
  },
  // { menuId, slotIds, hoy, fecha }: confirmar el menú (`menuId` = el id de su primer hueco). Si no gana a la confirmación
  // → hecha. Si ya es ese menú, solo sella (hoy, confirmar el confirmado no hacía nada; el sello hace falta para que una
  // «quitar confirmación» más vieja no gane después). Si no: como `confirmarMenu` (logica/despensa.js), con `hoy` y
  // `slotIds` de la operación: recorta los consumos y vacía las compras (sello `compras`).
  confirmarMenu: {
    claves,
    aplicar(estados, a, ctx) {
      conFecha(a, "confirmarMenu");
      exigir(esTexto(a.menuId) && Array.isArray(a.slotIds) && esFecha(a.hoy), "confirmarMenu: datos no válidos");
      const P = despensaDe(estados);
      if (!gana(ctx, P, R_CONFIRMADO)) return hecha();
      if (P.menuConfirmadoId === a.menuId) return resultado(P, conSello(P, R_CONFIRMADO, ctx), a.fecha);
      const huecos = new Set(a.slotIds);
      const consumos = {};
      Object.entries(esObjeto(P.consumos) ? P.consumos : {}).forEach(([f, delDia]) => {
        const quedan = Object.entries(esObjeto(delDia) ? delDia : {}).filter(([, c]) => f === a.hoy || (c && huecos.has(c.slotId)));
        if (quedan.length) consumos[f] = Object.fromEntries(quedan);
      });
      const d = conSello(conSello({ ...P, menuConfirmadoId: a.menuId, consumos, compras: {} }, R_CONFIRMADO, ctx), R_COMPRAS, ctx);
      return resultado(P, d, a.fecha);
    },
  },
  // { fecha }: el menú vuelve a ser borrador. Vacía las compras, como hoy (lo comprado sigue en casa).
  quitarConfirmacion: {
    claves,
    aplicar(estados, a, ctx) {
      conFecha(a, "quitarConfirmacion");
      const P = despensaDe(estados);
      if (!gana(ctx, P, R_CONFIRMADO)) return hecha();
      return resultado(P, conSello(conSello({ ...P, menuConfirmadoId: null, compras: {} }, R_CONFIRMADO, ctx), R_COMPRAS, ctx), a.fecha);
    },
  },
  // { fila: { key, foodId, sinCantidad, comprar }, zona, confirmado, fecha }: tachar una fila de la lista neta. Si se destachó
  // después (sello de la fila), si ya está aplicada o si la fila ya está tachada (aquí o en el otro aparato: una compra), hecha.
  // El orden de estas comprobaciones es a propósito: primero la fila, luego la lista (diseño, §4.5). El **stock** se pone como
  // `marcarComprado` (verdura: `tengo`; con gramos: movimiento sobre la entrada que toque, regla 2, o una nueva `<opId>:0`).
  // La **fila** solo se apunta si la lista sigue siendo esa (`menuConfirmadoId` = `confirmado` y la operación gana al sello
  // `compras`); si no, lo comprado entra en casa sin tachar nada (D3: la compra pasó de verdad, y la lista nueva ya la cuenta).
  comprar: {
    claves,
    aplicar(estados, a, ctx) {
      conFecha(a, "comprar");
      const f = a.fila;
      exigir(esObjeto(f) && esTexto(f.key), "comprar: fila no válida");
      exigir(!f.foodId || ZONAS.includes(a.zona), "comprar: zona no válida");
      const P = despensaDe(estados);
      if (!gana(ctx, P, rCompra(f.key)) || yaAplicada(P, ctx.id) || (esObjeto(P.compras) && P.compras[f.key])) return hecha();
      const sello = selloDeOperacion(ctx);
      let d = P;
      let compra;
      let fila = [ctx.id, sello, null, 0];
      if (!f.foodId) {
        compra = { sinStock: true };
      } else if (f.sinCantidad) {
        const apagado = d.items.find((i) => i.foodId === f.foodId && !tieneGramos(i) && !i.tengo);
        if (apagado) {
          // `tengo` es «pon» con su sello: un «se acabó» más nuevo del otro aparato no lo deshace una compra más vieja (M1).
          if (gana(ctx, d, rCampo(apagado.id, "tengo"))) d = conSello({ ...d, items: d.items.map((i) => (i.id === apagado.id ? { ...i, tengo: true } : i)) }, rCampo(apagado.id, "tengo"), ctx);
          compra = { itemId: apagado.id, creado: false };
          fila = [ctx.id, sello, apagado.id, 0];
        } else {
          const item = { id: `${ctx.id}:0`, foodId: f.foodId, zona: a.zona, tengo: true };
          d = conSello({ ...d, items: [...d.items, item] }, rItem(item.id), ctx);
          compra = { itemId: item.id, creado: true };
          fila = [ctx.id, sello, item.id, 0];
        }
      } else {
        const delta = Math.max(0, redondear(f.comprar));
        const propios = d.items.filter((i) => i.foodId === f.foodId && tieneGramos(i));
        const destino = propios.find((i) => i.zona === a.zona) || propios[0];
        if (destino) {
          const r = moverEntrada(d, destino.id, delta, sello, ctx.id, ctx.ahora);
          d = r.P;
          fila = r.fila;
          compra = { itemId: destino.id, delta: r.movido, creado: false };
        } else {
          const item = { id: `${ctx.id}:0`, foodId: f.foodId, zona: a.zona, gramos: delta };
          d = conSello({ ...d, items: [...d.items, item] }, rItem(item.id), ctx);
          compra = { itemId: item.id, delta, creado: true };
          fila = [ctx.id, sello, item.id, delta];
        }
      }
      d = conFilas(d, [fila]);
      if (d.menuConfirmadoId === a.confirmado && gana(ctx, P, R_COMPRAS)) {
        d = conSello({ ...d, compras: { ...(esObjeto(d.compras) ? d.compras : {}), [f.key]: { ...compra, _t: sello } } }, rCompra(f.key), ctx);
      }
      return resultado(P, d, a.fecha);
    },
  },
  // { key, confirmado, fecha }: destachar. Si no gana a la fila → hecha. Si la lista ya no es esa → hecha, **sin sellar y sin
  // tocar el stock** (la clave de la fila es el alimento, la misma en todas las listas: sellarla bloquearía un tachado de la
  // lista nueva que llegara después, y deshacerla desharía la compra de la lista nueva; M7 y R2-M3 de la revisión del
  // diseño). Con la misma lista y sin la fila: solo deja su sello. Si no: lo deshace como `desmarcarComprado` (movimiento −delta
  // comparado con la hora de la compra y apuntado con ella, regla 7; o `tengo: false`; o quita la entrada que creó la compra si
  // se queda en 0) y quita la fila.
  desComprar: {
    claves,
    aplicar(estados, a, ctx) {
      conFecha(a, "desComprar");
      exigir(esTexto(a.key), "desComprar: fila no válida");
      const P = despensaDe(estados);
      if (!gana(ctx, P, rCompra(a.key))) return hecha();
      if (P.menuConfirmadoId !== a.confirmado || !gana(ctx, P, R_COMPRAS)) return hecha();
      const compras = esObjeto(P.compras) ? P.compras : {};
      const compra = compras[a.key];
      const sinFila = { ...compras };
      delete sinFila[a.key];
      if (!esObjeto(compra)) return resultado(P, conSello(P, rCompra(a.key), ctx), a.fecha);
      let d = { ...P, compras: sinFila };
      const item = d.items.find((i) => i.id === compra.itemId);
      if (!compra.sinStock && item) {
        const sello = compra._t ? normalizarSello(compra._t) : SELLO_CERO;
        if (!tieneGramos(item)) {
          // Quitar la entrada que creó la compra, o `tengo: false`, solo si gana a su sello (M1).
          if (compra.creado && gana(ctx, d, rItem(item.id))) d = conSello({ ...d, items: d.items.filter((i) => i.id !== item.id) }, rItem(item.id), ctx);
          else if (!compra.creado && gana(ctx, d, rCampo(item.id, "tengo"))) d = conSello({ ...d, items: d.items.map((i) => (i.id === item.id ? { ...i, tengo: false } : i)) }, rCampo(item.id, "tengo"), ctx);
          d = conFilas(d, [[ctx.id, sello, item.id, 0]]);
        } else {
          const r = moverEntrada(d, item.id, -(esNumero(compra.delta) ? compra.delta : 0), sello, ctx.id, ctx.ahora);
          d = conFilas(r.P, [r.fila]);
          const queda = d.items.find((i) => i.id === item.id);
          if (compra.creado && queda && queda.gramos === 0 && gana(ctx, d, rItem(item.id))) d = conSello({ ...d, items: d.items.filter((i) => i.id !== item.id) }, rItem(item.id), ctx);
        }
      } else {
        d = conFilas(d, [[ctx.id, selloDeOperacion(ctx), null, 0]]);
      }
      return resultado(P, conSello(d, rCompra(a.key), ctx), a.fecha);
    },
  },
  // { id, nombre, fecha }: una línea de limpieza. Repetir un nombre lo evita la pantalla (`opLimpieza`); dos aparatos que
  // añaden el mismo nombre sin verse dejan dos líneas (límite). Hecha si el id ya está o se quitó.
  anadirLimpieza: {
    claves,
    aplicar(estados, a, ctx) {
      conFecha(a, "anadirLimpieza");
      const nombre = String((a && a.nombre) || "").replace(/\s+/g, " ").trim();
      exigir(esTexto(a.id) && nombre, "anadirLimpieza: datos no válidos");
      const P = despensaDe(estados);
      const lim = lista(P.limpieza);
      if (lim.some((c) => c.id === a.id) || !gana(ctx, P, rLimpieza(a.id))) return hecha();
      return resultado(P, conSello({ ...P, limpieza: [...lim, { id: a.id, nombre, comprado: false }] }, rLimpieza(a.id), ctx), a.fecha);
    },
  },
  // { id, comprado, fecha }: tachar o destachar una línea («pon», ya no «alterna»). Línea que no está → descartada.
  ponerLimpieza: {
    claves,
    datos: (a) => (a && esTexto(a.id) ? [dato(rComprado(a.id))] : null),
    aplicar(estados, a, ctx) {
      conFecha(a, "ponerLimpieza");
      exigir(esTexto(a.id) && typeof a.comprado === "boolean", "ponerLimpieza: datos no válidos");
      const P = despensaDe(estados);
      const lim = lista(P.limpieza);
      if (!lim.some((c) => c.id === a.id)) return descartada();
      if (!gana(ctx, P, rComprado(a.id))) return hecha();
      return resultado(P, conSello({ ...P, limpieza: lim.map((c) => (c.id === a.id ? { ...c, comprado: a.comprado } : c)) }, rComprado(a.id), ctx), a.fecha);
    },
  },
  // { id, fecha }: quitar una línea; deja su sello aunque ya no estuviera.
  quitarLimpieza: {
    claves,
    aplicar(estados, a, ctx) {
      conFecha(a, "quitarLimpieza");
      exigir(esTexto(a.id), "quitarLimpieza: id no válido");
      const P = despensaDe(estados);
      if (!gana(ctx, P, rLimpieza(a.id))) return hecha();
      return resultado(P, conSello({ ...P, limpieza: lista(P.limpieza).filter((c) => c.id !== a.id) }, rLimpieza(a.id), ctx), a.fecha);
    },
  },
  // { ids, fecha }: «vaciar lo comprado»: las líneas que **se veían** compradas al pulsar, no las que lo estén al aplicarse.
  // Una que el otro aparato volvió a dejar pendiente después (su sello `comprado` es más nuevo) se queda.
  quitarLimpiezaComprada: {
    claves,
    aplicar(estados, a, ctx) {
      conFecha(a, "quitarLimpiezaComprada");
      exigir(Array.isArray(a.ids) && a.ids.every(esTexto), "quitarLimpiezaComprada: ids no válidos");
      const P = despensaDe(estados);
      let d = P;
      for (const id of a.ids) {
        if (!gana(ctx, d, rLimpieza(id)) || !gana(ctx, d, rComprado(id))) continue;
        d = conSello({ ...d, limpieza: lista(d.limpieza).filter((c) => c.id !== id) }, rLimpieza(id), ctx);
      }
      return resultado(P, d, a.fecha);
    },
  },
};

// ---------- Lo que toca data-v1 y la despensa a la vez (diseño, §5) ----------
// Operaciones nuevas, con otro nombre: `ponerComida`, `quitarComida` y `quitarAlimento` de data-v1 no cambian de
// significado (§5.1, regla 7: pueden quedar en colas de antes); estas aplican su misma lógica y, **solo si se aplica**, lo de la
// despensa. Van en el mismo grupo de envío que todo lo de data-v1.
// Desde R4 · S5b, marcar y desmarcar una comida tocan **data-v1, el mes de la fecha y la despensa** (diseño de S5, §4.2): la marca
// va a data-v1 mientras esté en la versión 1 y a su mes desde la 2 (`marcarEnSuSitio`, `quitarEnSuSitio`, logica/comidas-meses.js),
// ganando a los dos sitios, y la despensa solo se toca si la marca se aplica. `sinCargar` por el mes: el día 1 sin conexión, con la
// app abierta desde el mes anterior, se puede marcar igualmente. Una entrada de la cola de antes de S5 (con la pista `[data-v1,
// despensa]`) se envía con las claves de ahora (el motor las vuelve a calcular) y escribe donde toque.
const tresClaves = (a) => [...clavesDeComida(a), CLAVE_DESPENSA];
// Las que solo tocan data-v1 y la despensa (borrar un alimento).
const dosClaves = () => [CLAVE_DATOS, CLAVE_DESPENSA];
// ¿La marca de esa comida es de esta misma operación? (Repetida: tras una respuesta perdida en el servidor, o en lo que se ve, al
// volver a aplicar una confirmada sobre una foto nueva.) Si lo es y la despensa aún no tiene sus movimientos (`_aplicadas`), se
// vuelve a hacer la parte de la despensa: es la misma operación (idempotente por su id en `_aplicadas`). En el servidor no pasa
// (las claves se escriben en la misma transacción); en lo que se ve, sí: las fotos de cada clave llegan por separado, y sin esto,
// con la de la marca ya llegada, la despensa que se ve volvería un instante a la de antes (revisión del código de S4b, S1; como
// `terminarSesion` con el índice en S3). Desde S5b la marca puede estar en data-v1 o en el mes (`esSuMarcaComida` mira los dos).
// Solo dentro de la hora siguiente a hacerla (revisión del código de S4b, R2-I1). Que la despensa «no tenga sus movimientos»
// se mira en `_aplicadas`, que se poda a las 300 últimas filas (unos diez días de uso), mientras que la marca se queda con su
// sello para siempre: una entrada que se reenvía días después (confirmada en un móvil que se congeló antes de ver sus fotos) se
// tomaría por «repetida y sin aplicar» y, si el consumo ya no está (se confirmó otro menú), volvería a descontar la comida. El
// caso que arregla esto (las fotos de una misma transacción, que llegan con milisegundos de diferencia) cabe de sobra en una
// hora; en una hora no caben 300 movimientos de una persona.
export const VENTANA_REPETIDA_MS = 60 * 60 * 1000;
const repetidaReciente = (r, estados, a, ctx, P) =>
  r.resultado === HECHA && ctx.ahora - ctx.creada < VENTANA_REPETIDA_MS && esSuMarcaComida(estados, a, ctx) && !yaAplicada(P, ctx.id);
// Lo que pone, para compactar: la marca en su mes (como `ponerComida`) y el consumo en la despensa.
const datosDosClaves = (a) => {
  const mes = a && typeof a.tipo === "string" && a.tipo ? mesDeFechaComida(a.fecha) : null;
  return mes ? [`${claveMesComidas(mes)}|comidas.${a.fecha}.${a.tipo}`, dato(`consumos.${a.fecha}.${a.tipo}`)] : null;
};
const OPERACIONES_DOS_CLAVES = {
  // { fecha, tipo, registro, descuento: { slotId, necesidades } | null, desde: sello | null }: marcar una comida («Hecha»,
  // «Cambié algo» o «No la hice», esta con las necesidades vacías: solo devuelve). Si la marca no se aplica (superada por
  // un «quitar» más nuevo, o repetida: salvo lo de `repetidaReciente`, arriba), no se toca la despensa: nunca queda descontada
  // una comida no marcada. Con `descuento` (el menú confirmado, lo decide la pantalla): devuelve el consumo
  // de antes si lo había (regla 7) y descuenta lo nuevo (regla 1) a la hora `desde` (la de la comida que corrige, el `_t` del
  // consumo que se veía; hora 0 si era de antes de S4; null → la de esta operación). Sin `descuento`, la despensa no se toca.
  ponerComidaConDespensa: {
    sinCargar: true,
    claves: tresClaves,
    datos: datosDosClaves,
    aplicar(estados, a, ctx) {
      const r = marcarEnSuSitio(estados, a, ctx);
      const P = despensaDe(estados);
      const repetida = repetidaReciente(r, estados, a, ctx, P);
      if ((r.resultado !== APLICADA && !repetida) || !a.descuento) return r;
      exigir(esObjeto(a.descuento) && Array.isArray(a.descuento.necesidades), "ponerComidaConDespensa: descuento no válido");
      const sello = a.desde ? normalizarSello(a.desde) : selloDeOperacion(ctx);
      const d = descontar(devolver(P, a, ctx), { fecha: a.fecha, tipo: a.tipo, slotId: a.descuento.slotId, necesidades: a.descuento.necesidades }, sello, ctx.id, ctx.ahora);
      return resultado(P, d, a.fecha, r.estados || {});
    },
  },
  // { fecha, tipo }: desmarcar. Solo si se aplica la marca, devuelve el consumo de esa comida si lo hay (regla 7). Se manda
  // siempre esta (no `quitarComida`), aunque la pantalla no vea consumo: la foto de la despensa puede llegar después que la de
  // la marca, y quedaría descontada una comida desmarcada.
  quitarComidaConDespensa: {
    sinCargar: true,
    claves: tresClaves,
    datos: datosDosClaves,
    aplicar(estados, a, ctx) {
      const r = quitarEnSuSitio(estados, a, ctx);
      const P = despensaDe(estados);
      const repetida = repetidaReciente(r, estados, a, ctx, P);
      if (r.resultado !== APLICADA && !repetida) return r;
      const d = devolver(P, a, ctx);
      return resultado(P, d, a.fecha, r.estados || {});
    },
  },
  // { id }: borrar un alimento del catálogo. Solo si se aplica en data-v1, lo quita también de la despensa: sus entradas (con
  // su sello), su fila de compras y sus líneas de consumos (como `quitarAlimento` de logica/despensa.js). Sin despensa
  // guardada, no se escribe ninguna.
  quitarAlimentoConDespensa: {
    claves: dosClaves,
    aplicar(estados, a, ctx) {
      const r = OPERACIONES_DATOS.quitarAlimento.aplicar(estados, a, ctx);
      if (r.resultado !== APLICADA || !esObjeto(estados[CLAVE_DESPENSA])) return r;
      const P = estados[CLAVE_DESPENSA];
      const fuera = P.items.filter((i) => i.foodId === a.id);
      const compras = { ...(esObjeto(P.compras) ? P.compras : {}) };
      const habiaCompra = a.id in compras;
      delete compras[a.id];
      let cambiaConsumos = false;
      const consumos = {};
      Object.entries(esObjeto(P.consumos) ? P.consumos : {}).forEach(([f, delDia]) => {
        consumos[f] = {};
        Object.entries(esObjeto(delDia) ? delDia : {}).forEach(([tipo, c]) => {
          const items = lista(c && c.items).filter((x) => !(x && x.foodId === a.id));
          if (items.length !== lista(c && c.items).length) cambiaConsumos = true;
          consumos[f][tipo] = { ...c, items };
        });
      });
      if (!fuera.length && !habiaCompra && !cambiaConsumos) return r;
      let d = { ...P, items: P.items.filter((i) => i.foodId !== a.id), compras, consumos };
      for (const i of fuera) d = conSello(d, rItem(i.id), ctx);
      return resultado(P, d, null, r.estados);
    },
  },
  // { id, por, kcal? }: borrar un alimento que está en la composición de algún plato. Lo mismo que la anterior y además lo quita de esos platos
  // (`por` null) o lo cambia por otro (`por`, su id) con las mismas kcal. Es otra operación, y no un argumento más, porque una nunca cambia de
  // significado (la composición, la anterior no la toca). Se aplica a los platos que lo llevan **en ese momento**, sin sello: es una consecuencia
  // de borrar el alimento, como desvincularlo de los ingredientes (`desvincularAlimento`), y así un cambio del plato hecho en otro aparato no
  // se pierde. Si el otro alimento ya no existe (lo borró otro aparato), descartada: no se borra nada, y sale el aviso.
  // Si a este ya lo había borrado otro aparato, los platos siguen llevándolo y se arreglan igual: por eso van aquí sus `kcal` por 100 g, las
  // que se veían al aceptar los gramos (del catálogo ya no se pueden leer).
  quitarAlimentoDePlatos: {
    claves: dosClaves,
    aplicar(estados, a, ctx) {
      exigir(a && (a.por === null || (esTexto(a.por) && a.por !== a.id)), "quitarAlimentoDePlatos: `por` no válido");
      exigir(a.por === null || Number.isFinite(a.kcal), "quitarAlimentoDePlatos: faltan las kcal del que se quita");
      const r = OPERACIONES_DOS_CLAVES.quitarAlimentoConDespensa.aplicar(estados, a, ctx);
      const antes = estados[CLAVE_DATOS];
      const seBorra = r.resultado === APLICADA;
      if (!seBorra && getFood(antes, a.id)) return r;
      if (a.por && !getFood(antes, a.por)) return seBorra ? descartada() : r;
      const doc = seBorra ? r.estados[CLAVE_DATOS] : antes;
      const ingredients = lista(doc.ingredients).map((i) => platoSinAlimento(antes, i, a.id, a.por, { kcal: a.kcal }));
      if (!seBorra && ingredients.every((i, n) => i === doc.ingredients[n])) return r;
      return { resultado: APLICADA, estados: { ...r.estados, [CLAVE_DATOS]: { ...doc, ingredients } } };
    },
  },
};

export const OPERACIONES_DESPENSA = Object.freeze({ ...OPERACIONES, ...OPERACIONES_DOS_CLAVES });

// ---------- Lo que manda cada pantalla ----------
// Con lo que se ve **en ese momento**; el hook solo la hace. Devuelven `{ nombre, args }` (o una lista, `opFicha`) o null si
// no hay nada que mandar.
const op = (nombre, args) => ({ nombre, args });
const vista = (P) => (esObjeto(P) ? P : despensaVacia());

// Añadir: lo que depende del catálogo (zona por defecto, si va con cantidad) se decide aquí, con el alimento que se ve.
export function opAnadir(food, { zona, gramos, tengo } = {}, { idNuevo, fecha }) {
  if (!food || !food.id) return null;
  const conCantidad = usaCantidad(food);
  const destino = ZONAS.includes(zona) ? zona : zonaPorDefecto(food);
  return op("anadirArticulo", { foodId: food.id, zona: destino, conCantidad, ...(conCantidad ? { gramos: Math.max(0, redondear(gramos)) } : { tengo: tengo !== false }), idNuevo, fecha });
}
// Un cambio de una entrada desde la lista (lo tocado) o con la copia de cuando se abrió (`antes`): solo lo que ha cambiado
// desde ella y no es ya lo que se ve. Los gramos son un recuento.
export function opEditar(actual, id, cambios, antes, { fecha }) {
  const item = vista(actual).items.find((i) => i.id === id);
  const base = antes || item;
  if (!base) return null;
  const c = {};
  for (const campo of ["gramos", "tengo", "zona"]) {
    if (cambios[campo] === undefined) continue;
    const v = campo === "gramos" ? Math.max(0, redondear(cambios[campo])) : cambios[campo];
    // Cambiado desde la copia y no es ya lo que se ve (si se ve: si el otro aparato la quitó, se manda igual y la operación
    // se descarta con el aviso).
    if (v !== base[campo] && (!item || v !== item[campo])) c[campo] = v;
  }
  return Object.keys(c).length ? op("editarArticulo", { id, cambios: c, fecha }) : null;
}
// La ficha (ui/despensa/editar.jsx): si solo se han usado los botones (nada escrito), los gramos son un **movimiento**: la
// diferencia entre lo que enseña el campo y lo que había al abrirla (no la suma de lo pulsado: los botones no bajan de 0);
// si se ha escrito, un recuento. Con botones y cambio de zona, primero el movimiento y después la zona (en el otro orden,
// juntar quitaría la entrada y el movimiento saldría descartado). La zona y `tengo`, con la copia de cuando se abrió.
export function opFicha(actual, antes, { gramos, escrito, tengo, zona }, { fecha }) {
  if (!antes) return [];
  const ops = [];
  const resto = {};
  if (tieneGramos(antes) && gramos !== undefined) {
    const g = Math.max(0, redondear(gramos));
    if (escrito) resto.gramos = g;
    else if (g !== antes.gramos) ops.push(op("moverArticulo", { id: antes.id, gramos: g - antes.gramos, fecha }));
  }
  if (!tieneGramos(antes) && tengo !== undefined && tengo !== antes.tengo) resto.tengo = tengo;
  if (zona !== undefined && zona !== antes.zona) resto.zona = zona;
  const e = Object.keys(resto).length ? opEditar(actual, antes.id, resto, antes, { fecha }) : null;
  if (e) ops.push(e);
  return ops;
}
export const opQuitar = (id, { fecha }) => op("quitarArticulo", { id, fecha });
// Confirmar el menú que se ve (nada si ya lo está).
export function opConfirmar(actual, menu, { hoy, fecha }) {
  if (!Array.isArray(menu) || !menu.length || menuEstaConfirmado(vista(actual), menu)) return null;
  return op("confirmarMenu", { menuId: menu[0].id, slotIds: menu.map((s) => s.id), hoy, fecha });
}
export function opQuitarConfirmacion(actual, { fecha }) {
  const P = vista(actual);
  return P.menuConfirmadoId || Object.keys(esObjeto(P.compras) ? P.compras : {}).length ? op("quitarConfirmacion", { fecha }) : null;
}
// Tachar una fila: con la zona donde cae al comprarlo su alimento (el que se ve) y la lista que se ve (`confirmado`).
export function opComprar(actual, fila, food, { fecha }) {
  const P = vista(actual);
  if (!fila || !fila.key || (esObjeto(P.compras) && P.compras[fila.key])) return null;
  return op("comprar", { fila: { key: fila.key, foodId: fila.foodId || null, sinCantidad: !!fila.sinCantidad, comprar: fila.comprar || 0 }, zona: zonaAlComprar(food), confirmado: P.menuConfirmadoId || null, fecha });
}
export function opDesComprar(actual, fila, { fecha }) {
  const P = vista(actual);
  if (!fila || !fila.key || !(esObjeto(P.compras) && P.compras[fila.key])) return null;
  return op("desComprar", { key: fila.key, confirmado: P.menuConfirmadoId || null, fecha });
}
// Apuntar algo de limpieza: si ya está pendiente (sin distinguir mayúsculas), nada; si estaba comprado, vuelve a pendiente.
export function opLimpieza(actual, nombre, { idNuevo, fecha }) {
  const limpio = String(nombre || "").replace(/\s+/g, " ").trim();
  if (!limpio) return null;
  const ya = lista(vista(actual).limpieza).find((c) => c.nombre.toLowerCase() === limpio.toLowerCase());
  if (ya) return ya.comprado ? op("ponerLimpieza", { id: ya.id, comprado: false, fecha }) : null;
  return op("anadirLimpieza", { id: idNuevo, nombre: limpio, fecha });
}
// Tachar o destachar una línea: lo contrario de lo que se ve.
export function opAlternarLimpieza(actual, id, { fecha }) {
  const c = lista(vista(actual).limpieza).find((x) => x.id === id);
  return c ? op("ponerLimpieza", { id, comprado: !c.comprado, fecha }) : null;
}
export const opQuitarLimpieza = (id, { fecha }) => op("quitarLimpieza", { id, fecha });
export function opVaciarLimpiezaComprada(actual, { fecha }) {
  const ids = lista(vista(actual).limpieza).filter((c) => c.comprado).map((c) => c.id);
  return ids.length ? op("quitarLimpiezaComprada", { ids, fecha }) : null;
}
// Lo que descuenta de la despensa una marca, o null si no la toca. «Hecha» y «Cambié algo», lo de la comida, con el menú
// confirmado. «No la hice» no descuenta nada, pero tiene que **devolver** lo que descontara la «Hecha» a la que sustituye: va con
// la lista vacía, que en la operación devuelve lo anterior y no resta nada (sin `descuento` no se devolvería). También sin ver
// ningún consumo, si el menú está confirmado: puede estar en otro aparato y no haber llegado. Su `slotId` es el del registro,
// null si no se sabe qué comida era (el consumo es el que saca una comida de la lista de la compra).
function descuentoDe(datos, P, menu, { registro, meal, cambios, consumo }) {
  if (!meal) return null;
  const confirmado = menuEstaConfirmado(P, menu);
  if (!estaHecha(registro)) return confirmado || consumo ? { slotId: registro.slotId ?? null, necesidades: [] } : null;
  if (!confirmado) return null;
  // Lo de «+ Comí algo más» va en el registro. Se mira aparte de `cambios`: puede ser lo único distinto.
  const deVerdad = cambios || tieneCambios(registro);
  return { slotId: meal.id, necesidades: deVerdad ? necesidadesComidaReal(datos, meal, cambios, registro.extras) : necesidadesComida(datos, meal) };
}
// Marcar («Hecha», «Cambié algo», «No la hice») o desmarcar (`registro` null) una comida de `fecha`. El descuento
// (`descuentoDe`) sale de lo que se ve: el menú confirmado, el catálogo y el consumo; `desde`, el `_t` del consumo que se ve (hora 0 si es de antes de S4), o null si no hay, y también si lo que se
// sustituye es una «No la hice»: su consumo está vacío y su hora no es la de ningún descuento. Con ella, un recuento hecho entre
// «No la hice» y «Hecha» haría que esta no descontara nada. Nada si ya está así.
export function opComidaConDespensa(datos, despensa, menu, { fecha, tipo, registro, meal, cambios }) {
  const cc = esObjeto(datos && datos.comidasCompletadas) ? datos.comidasCompletadas : {};
  const ya = esObjeto(cc[fecha]) ? cc[fecha][tipo] : undefined;
  if (registro === null) return ya ? op("quitarComidaConDespensa", { fecha, tipo }) : null;
  if (!esObjeto(registro) || iguales(ya, registro)) return null;
  const P = vista(despensa);
  const guardado = esObjeto(P.consumos) && esObjeto(P.consumos[fecha]) ? P.consumos[fecha][tipo] : null;
  const consumo = esObjeto(guardado) ? guardado : null;
  const descuento = descuentoDe(datos, P, menu, { registro, meal, cambios, consumo });
  const deUnaHecha = consumo && (!ya || estaHecha(ya));
  const desde = deUnaHecha ? (consumo._t ? normalizarSello(consumo._t) : [...SELLO_CERO]) : null;
  return op("ponerComidaConDespensa", { fecha, tipo, registro, descuento, desde });
}
export const opQuitarAlimentoConDespensa = (id) => op("quitarAlimentoConDespensa", { id });
// `food`: el alimento que se borra, tal como se ve.
export const opQuitarAlimentoDePlatos = (food, por) => op("quitarAlimentoDePlatos", { id: food.id, por, ...(por ? { kcal: Number(food.kcal) || 0 } : {}) });
