// ---------- ui/estado/despensa.js ----------
// Hook de la despensa (Fase A de la idea F1, ver logica/despensa.js): lo que hay en casa, guardado
// en su propia clave, y las acciones que lo cambian. Lo usan la pantalla «¿Qué tengo?»
// (ui/despensa/despensa.jsx) y el Menú completo (confirmar el menú, lista de la compra neta y
// descontar al marcar una comida como hecha). La nevera dibujada de la Fase B (ui/despensa/cocina.jsx
// y panel.jsx) se apoya solo en lo que devuelve este hook, sin tocar la lógica.
// Como el resto de hooks de ui/estado/, no importa ningún otro: los datos, el menú y `datos` (lo que da useDatos) le
// llegan desde app.jsx, que es quien los combina.
//
// **Desde R4 (subtarea S4b), la despensa va por el motor de sincronización** (`window.motor`,
// documentacion/sincronizacion.md), como los menús desde S4a. Antes se guardaba **entera** medio segundo después de cada
// cambio: con dos aparatos, el último en guardar borraba lo que había apuntado el otro (lo comprado en el súper, lo
// descontado al marcar una comida, lo recontado). Ahora:
// - **se escucha en vivo** (`motor.suscribir`) y **se guarda lo que se hace**: añadir, recontar, mover con los botones de la
//   ficha, quitar, confirmar, tachar la compra, la lista de limpieza… son operaciones con nombre
//   (logica/despensa-operaciones.js), con las reglas de los recuentos y los movimientos (diseño de S4, §4.2). Qué operación
//   se manda lo decide la lógica (las op…) con lo que se ve en ese momento;
// - **marcar una comida y descontarla son una sola operación** (`marcarComida` → `ponerComidaConDespensa` o
//   `quitarComidaConDespensa`, que tocan data-v1 y la despensa a la vez): el descuento solo se aplica si se aplica la marca;
// - `actualizado` lo ponen las operaciones, con el día de cada una (`sellarCambios` ya no vive aquí);
// - lo que se ve llega **congelado** del motor. Las entradas de un alimento que ya no está en el catálogo (lo borró otro
//   aparato mientras este lo añadía sin conexión) no se enseñan; recibir nunca escribe, así que se quedan en el documento.
import { useState, useEffect, useRef } from "react";
import { uid } from "comun";
import { getFood } from "macros";
import { fechaISO } from "peso";
import { ZONAS, despensaVacia, menuEstaConfirmado, consumoDe, alertasStock } from "despensa";
import { calcularListaNeta } from "lista-compra-neta";
import { huecosDeLaCompra } from "menu-fechas";
import { repartirEnHuecos, frutasDelFrutero } from "nevera";
import { FOODS_SEED } from "datos-iniciales";
import { congelar } from "sincro-sellos";
import {
  CLAVE_DESPENSA as CLAVE, opAnadir, opEditar, opFicha, opQuitar, opConfirmar, opQuitarConfirmacion, opComprar, opDesComprar,
  opLimpieza, opAlternarLimpieza, opQuitarLimpieza, opVaciarLimpiezaComprada, opComidaConDespensa,
} from "despensa-operaciones";
import { motorDeLaSesion, hacerConMotor } from "./motor.js";

export const CLAVE_DESPENSA = CLAVE;

// Lo que se ve de una cuenta que aún no tiene despensa (nunca ha apuntado nada): una vacía, una sola y congelada.
let vacia = null;
const despensaDePartida = () => vacia || (vacia = congelar(despensaVacia()));

// `menu` es el del Menú completo: el único que se confirma y descuenta (el Menú simple queda fuera
// de la despensa, decisión del usuario). `datos`: lo que da useDatos (`actual` y `hacer`), para marcar las comidas.
// `fecha`: la de ese menú (lo que da useMenu), para que la compra no cuente los días de antes de generarlo.
export function useDespensa(data, menu, datos, fecha) {
  const [despensa, setDespensa] = useState(null);
  const motorRef = useRef(null);
  const quitarEscucha = useRef(null);
  const hoy = () => fechaISO(new Date());

  // Carga: espera la primera foto del servidor (como el getDoc de antes). Sin despensa guardada todavía, se ve una vacía (el
  // motor da null: la primera operación la crea). Si la lectura falla (sin conexión, ilegible, una versión más nueva),
  // `motor.cargar` lanza y useCargaInicial enseña la pantalla de reintento: empezar vacía escribiría encima de la de verdad
  // (riesgo D2 del diagnóstico de octubre de 2026). Lo que se pone es lo que se ve justo después de suscribirse.
  const poner = (v) => { if (v !== undefined) setDespensa(v || despensaDePartida()); };
  async function cargar() {
    const motor = await motorDeLaSesion();
    await motor.cargar(CLAVE);
    if (quitarEscucha.current) quitarEscucha.current();
    quitarEscucha.current = motor.suscribir(CLAVE, poner);
    motorRef.current = motor;
    poner(motor.valor(CLAVE));
  }
  useEffect(() => () => { if (quitarEscucha.current) quitarEscucha.current(); }, []);

  // Lo que se ve **ahora mismo** (no lo del pintado en que empezó una función).
  function actual() {
    const v = motorRef.current ? motorRef.current.valor(CLAVE) : undefined;
    return v === undefined ? despensa : v || despensaDePartida();
  }
  // Hace una operación (o varias, en orden). Sin la carga hecha, «bloqueado».
  function hacer(o) {
    if (!o) return "hecha";
    if (!motorRef.current || motorRef.current.valor(CLAVE) === undefined) return "bloqueado";
    const lista = Array.isArray(o) ? o : [o];
    let r = "hecha";
    for (const x of lista) r = hacerConMotor(motorRef.current, x.nombre, x.args);
    return r;
  }

  const confirmado = menuEstaConfirmado(despensa, menu);
  const foods = (data && data.foods) || [];
  const existe = (foodId) => foods.some((f) => f.id === foodId);
  // Sin las entradas de un alimento que ya no está en el catálogo (arriba).
  const items = ((despensa && despensa.items) || []).filter((i) => existe(i.foodId));
  const visible = despensa ? { ...despensa, items } : despensa;
  const porZona = Object.fromEntries(ZONAS.map((z) => [z, items.filter((i) => i.zona === z)]));
  // Lo que se ha acabado o del que queda menos de una ración (alertasStock, logica/despensa.js).
  const alertas = alertasStock(visible, data);
  const alertaPorAlimento = Object.fromEntries(alertas.map((a) => [a.foodId, a.estado]));

  // Marcar («Hecha», «Cambié algo», «No la hice») o desmarcar (`registro` null) una comida del Menú completo: una sola operación
  // con la marca de data-v1 y lo que descuenta o devuelve la despensa (opComidaConDespensa, con lo que se ve ahora). Solo se
  // descuenta con el menú confirmado; con «Cambié algo», lo comido de verdad (`registro.cambios`). `fecha`: hoy, salvo «No la
  // hice», que también vale para ayer.
  function marcarComida(meal, registro, fecha = hoy()) {
    if (!meal) return "hecha";
    const o = opComidaConDespensa(datos.actual(), actual(), menu, { fecha, tipo: meal.mealType, registro, meal, cambios: (registro && registro.cambios) || null });
    return o ? datos.hacer(o.nombre, o.args) : "hecha";
  }

  return {
    despensa: visible, cargar, porZona, confirmado, alertas,
    // "poco", "acabado" o null: para pintar en rojo la cantidad de lo que se está acabando.
    alertaDe: (foodId) => alertaPorAlimento[foodId] || null,
    confirmar: () => hacer(opConfirmar(actual(), menu, { hoy: hoy(), fecha: hoy() })),
    quitarConfirmacion: () => hacer(opQuitarConfirmacion(actual(), { fecha: hoy() })),
    anadir: (foodId, opciones) => hacer(opAnadir(getFood(data, foodId), opciones, { idNuevo: uid(), fecha: hoy() })),
    // Un cambio desde la lista (lo tocado: los gramos escritos son un recuento; `tengo`, la zona).
    editar: (itemId, cambios) => hacer(opEditar(actual(), itemId, cambios, undefined, { fecha: hoy() })),
    // La ficha: `antes` es la entrada como estaba al abrirla; `valores`, lo del formulario (`escrito`: si se escribió en el
    // campo de los gramos; si no, lo de los botones es un movimiento: opFicha).
    guardarFicha: (antes, valores) => hacer(opFicha(actual(), antes, valores, { fecha: hoy() })),
    quitar: (itemId) => hacer(opQuitar(itemId, { fecha: hoy() })),
    // Lo de una zona repartido en sus huecos (baldas, puerta, cajón...), con el dibujo de cada cosa ya
    // decidido: ver repartirEnHuecos (logica/nevera.js). Es lo que pinta la nevera dibujada.
    huecos: (zona) => repartirEnHuecos(items, data && data.foods, zona, FOODS_SEED),
    // La fruta que se ve en el frutero de la repisa (frutasDelFrutero, logica/nevera.js): solo decorado.
    frutero: () => frutasDelFrutero(items, data && data.foods, FOODS_SEED),
    // Lista de la compra neta de una semana (1, 2) o del ciclo entero ("todo"): ver calcularListaNeta.
    // Sin los días anteriores a generar el menú (huecosDeLaCompra, logica/menu-fechas.js). Se filtra **solo aquí**: lo demás
    // necesita el menú entero, porque «confirmado» mira su primer hueco y sin el lunes dejaría de estarlo.
    listaNeta: (alcance, idioma) => calcularListaNeta(data, huecosDeLaCompra(menu, fecha), alcance, despensa, { idioma }),
    comprar: (fila) => hacer(opComprar(actual(), fila, getFood(data, fila.foodId), { fecha: hoy() })),
    desComprar: (fila) => hacer(opDesComprar(actual(), fila, { fecha: hoy() })),
    marcarComida,
    consumoDeHoy: (mealType) => consumoDe(despensa, hoy(), mealType),
    // Limpieza y cosas de casa (el mueble de debajo del fregadero).
    limpieza: (despensa && despensa.limpieza) || [],
    anadirLimpieza: (nombre) => hacer(opLimpieza(actual(), nombre, { idNuevo: uid(), fecha: hoy() })),
    alternarLimpieza: (id) => hacer(opAlternarLimpieza(actual(), id, { fecha: hoy() })),
    quitarLimpieza: (id) => hacer(opQuitarLimpieza(id, { fecha: hoy() })),
    vaciarLimpiezaComprada: () => hacer(opVaciarLimpiezaComprada(actual(), { fecha: hoy() })),
  };
}
