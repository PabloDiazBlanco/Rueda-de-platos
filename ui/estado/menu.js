// ---------- ui/estado/menu.js ----------
// Hook de un ciclo de menú: el menú actual, su semana visible, su historial (para "Deshacer" y para
// no repetir lo último), generar, deshacer, ajustar una comida y marcar la lista de la compra.
// Menú completo y Menú simple usan el mismo hook con su propia configuración (claves de
// almacenamiento y campo de la lista de la compra), así que generar o deshacer en uno nunca toca
// al otro (ver documentacion/menu.md, «Reglas de esta área»). Antes eran dos copias casi idénticas del
// mismo código dentro del componente principal de app.jsx.
//
// **Desde R4 (subtarea S4a), los menús y sus historiales van por el motor de sincronización** (`window.motor`,
// documentacion/sincronizacion.md), como data-v1 desde S2b. Antes se leían una vez al abrir y se guardaban **enteros**
// desde la memoria: un menú generado en el móvil no se veía en el portátil hasta recargar, el último en guardar ganaba y
// el historial de un aparato pisaba el del otro. Ahora:
// - **se escuchan en vivo** (`motor.suscribir`): un menú generado, deshecho o con las raciones cambiadas en otro aparato
//   aparece aquí solo;
// - **se guarda lo que se hace**: generar, deshacer y cambiar raciones son operaciones con nombre (`generarMenu`,
//   `deshacerMenu`, `editarHueco`, logica/menu-operaciones.js), que se ven al momento, esperan en la cola del aparato
//   (aunque se cierre la app o no haya conexión) y salen solas. Generar y deshacer reinician la lista de la compra de
//   data-v1 **en la misma operación**: el menú y su lista salen juntos (se acabó el límite de S2b). Qué operación se manda
//   lo decide la lógica (`opGenerar`, `opDeshacer`, `opHueco`) con lo que se ve en ese momento;
// - ya no hay `window.storage.set`, ni guardado con retardo de las raciones, ni `leidoBien` (el motor nunca escribe
//   encima de algo que no ha leído);
// - lo que se ve llega **congelado** del motor.
// Tachar la lista de la compra del simple (`marcarFila`) sigue yendo por las operaciones de data-v1 desde S2b (`datos`, lo
// que da useDatos: `hacer` y `actual`). Marcar las comidas hechas está en la despensa desde S4b (abajo).
import { useState, useRef, useEffect } from "react";
import { uid } from "comun";
import { generateMenu, lastPicksFromHistory } from "menu-generador";
import { opFila } from "datos-operaciones";
import { MENUS, HISTORY_MAX as MAX_HISTORIAL, opGenerar, opDeshacer, opHueco, opInicio, opRepetir } from "menu-operaciones";
import { fechaConocida, inicioAlGenerar, inicioPorDefecto } from "menu-fechas";
import { fechaISO } from "peso";
import { motorDeLaSesion, hacerConMotor } from "./motor.js";
import { apuntarMenuEnUso } from "./menu-en-uso.js";

// Vive en logica/menu-operaciones.js (lo necesita la operación); se sigue exportando aquí por quien lo importe.
export const HISTORY_MAX = MAX_HISTORIAL;

// C11 (25-oct-2026): generar deja de ser instantáneo. El menú se calcula igual que siempre, pero se
// enseña tras una espera al azar de entre 3 y 6 segundos con una animación (ui/menu/generando.jsx), la
// misma en los dos menús. Con «reducir movimiento» en el sistema no hay espera ni animación.
export const ESPERA_GENERAR_MIN_MS = 3000;
export const ESPERA_GENERAR_MAX_MS = 6000;
function prefiereMenosMovimiento() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {
    return false;
  }
}
// `menu` es el nombre del menú en las operaciones (logica/menu-operaciones.js, MENUS), que decide sus claves y su lista.
export const MENU_COMPLETO = {
  menu: "completo",
  claveMenu: MENUS.completo.menu,
  claveHistorial: MENUS.completo.historial,
  campoLista: MENUS.completo.lista,
};
// Menú simple (Tanda 3 del rediseño): ciclo y ciclos anteriores independientes de los de arriba —
// las dos pantallas conviven, cada una con su propio "Generar"/"Deshacer", sin pisarse.
export const MENU_SIMPLE = {
  menu: "simple",
  claveMenu: MENUS.simple.menu,
  claveHistorial: MENUS.simple.historial,
  campoLista: MENUS.simple.lista,
};

// Lo que da el motor: el menú es una lista (vacía si no hay nada que enseñar, o si lo guardado no se podía leer: se
// ignora, como antes) y se enseña como null si no tiene huecos; el historial, una lista. null del motor es «no existe»;
// `undefined`, «aún sin cargar».
const comoMenu = (v) => (Array.isArray(v) && v.length ? v : null);
const comoHistorial = (v) => (Array.isArray(v) ? v : []);

export function useMenu({ menu: nombreMenu, claveMenu, claveHistorial, campoLista }, data, datos) {
  const [menu, setMenu] = useState(null);
  // La semana que se enseña cuando no la decide la fecha del menú (sin fecha, o ya acabado: useDiaDelMenu, ui/menu/fecha-menu.jsx).
  const [semana, setSemana] = useState(1);
  const [historial, setHistorial] = useState([]);
  // La fecha del menú que se ve (`{ hueco, hayEntrada, inicio, generatedAt }`, logica/menu-fechas.js), recordando la última: el menú y su historial
  // son dos documentos y sus fotos pueden llegar por separado. Se guarda al pintar (lo que React permite para lo que sale de lo de antes).
  const [fechaAntes, setFechaAntes] = useState(null);
  const fecha = fechaConocida(fechaAntes, menu, historial);
  if (fecha !== fechaAntes) setFechaAntes(fecha);
  // null | { inicio, duracion } (ms) mientras dura la espera de C11.
  const [generando, setGenerando] = useState(null);
  const temporizadorGenerar = useRef(null);
  const motorRef = useRef(null);
  const quitarEscuchas = useRef([]);

  // Carga: espera la primera foto del servidor del menú y de su historial (como el getDoc de antes). Que no haya menú o
  // historial todavía no es un error (el motor da null: se ve «sin menú»). Una lectura que falla sí: `motor.cargar` lanza,
  // useCargaInicial lo recoge y app.jsx enseña la pantalla de reintento (como antes, para no generar con el historial vacío
  // por error). Un menú o un historial dañados no bloquean la app: el motor los da vacíos (`siIlegible`), como antes. Lo
  // que se pone al terminar es lo que se ve justo después de suscribirse (`motor.valor`), como en useDatos.
  async function cargar() {
    const motor = await motorDeLaSesion();
    await Promise.all([motor.cargar(claveMenu), motor.cargar(claveHistorial)]);
    quitarEscuchas.current.forEach((q) => q());
    quitarEscuchas.current = [
      motor.suscribir(claveMenu, (v) => { if (v !== undefined) setMenu(comoMenu(v)); }),
      motor.suscribir(claveHistorial, (v) => { if (v !== undefined) setHistorial(comoHistorial(v)); }),
    ];
    motorRef.current = motor;
    setMenu(comoMenu(motor.valor(claveMenu)));
    setHistorial(comoHistorial(motor.valor(claveHistorial)));
  }
  useEffect(() => () => quitarEscuchas.current.forEach((q) => q()), []);

  // Lo que se ve **ahora mismo** del motor (no lo del pintado en que empezó una función que espera algo).
  const menuAhora = () => (motorRef.current ? motorRef.current.valor(claveMenu) : undefined);
  const historialAhora = () => (motorRef.current ? motorRef.current.valor(claveHistorial) : undefined);
  function hacer(o) {
    if (!o) return "hecha";
    if (!motorRef.current || menuAhora() === undefined || historialAhora() === undefined) return "bloqueado";
    return hacerConMotor(motorRef.current, o.nombre, o.args);
  }

  // Pide un menú nuevo: con la espera de C11 o, con «reducir movimiento», al momento. Mientras se espera,
  // un segundo toque no hace nada. El temporizador vive en este hook (en app.jsx), así que si se cambia de
  // pantalla durante la espera el menú se genera igual.
  function generar() {
    if (temporizadorGenerar.current) return;
    apuntarMenuEnUso(nombreMenu);
    if (prefiereMenosMovimiento()) {
      generarYa();
      return;
    }
    const duracion = ESPERA_GENERAR_MIN_MS + Math.random() * (ESPERA_GENERAR_MAX_MS - ESPERA_GENERAR_MIN_MS);
    setGenerando({ inicio: Date.now(), duracion });
    temporizadorGenerar.current = setTimeout(() => {
      temporizadorGenerar.current = null;
      generarYa();
    }, duracion);
  }

  // Con lo que se ve ahora (`datos.actual()` y el historial del motor), no con lo del pintado en que se pidió: entre medias
  // han pasado los segundos de la espera, y puede haber llegado un cambio del catálogo o un menú desde otro aparato. El
  // menú es aleatorio: se genera aquí y viaja entero en la operación, con el id de su entrada, la hora real y qué lunes empieza
  // (sin preguntar: inicioAlGenerar; se cambia después).
  function generarYa() {
    const actuales = datos.actual() || data;
    const avoid = lastPicksFromHistory(comoHistorial(historialAhora()), actuales);
    const result = generateMenu(actuales, avoid);
    setSemana(1);
    setGenerando(null);
    const ahora = new Date();
    hacer(opGenerar(nombreMenu, result, { id: uid(), generatedAt: ahora.toISOString(), inicio: inicioAlGenerar(menuAhora(), historialAhora(), fechaISO(ahora)) }));
  }

  // Lo que necesita un menú que se repite: es uno nuevo, con los mismos platos (opRepetir).
  const menuNuevo = () => ({ id: uid(), generatedAt: new Date().toISOString(), idHueco: uid });
  // La respuesta a «¿En qué semana estás?»: corrige la fecha o, si es otra vuelta, repite el menú (lo decide la lógica).
  const ponerInicio = (inicio) => hacer(opInicio(nombreMenu, menuAhora(), historialAhora(), inicio, datos.actual() || data, menuNuevo()));
  function repetir() {
    setSemana(1);
    return hacer(opRepetir(nombreMenu, menuAhora(), datos.actual() || data, { ...menuNuevo(), inicio: inicioPorDefecto(fechaISO(new Date())) }));
  }

  // Deshacer: vuelve al ciclo que había antes del menú que se ve (`opDeshacer`: del menú actual a la entrada siguiente del
  // historial). Repetir "Deshacer" sigue retrocediendo un paso más, hasta donde llegue el historial guardado (hasta
  // HISTORY_MAX ciclos). Si no hay a dónde volver, no hace nada.
  function deshacer() {
    const o = opDeshacer(nombreMenu, menuAhora(), historialAhora());
    if (!o) return;
    setSemana(1);
    hacer(o);
  }
  // Si se puede pulsar «Deshacer» (lo que se ve tiene una entrada anterior en el historial).
  const puedeDeshacer = !!opDeshacer(nombreMenu, menu || [], historial);

  // Tacha o destacha una fila: lo contrario de lo que se ve («pon» o «quita» con la fila, no «alterna»: repetido tras
  // una respuesta perdida no deshace lo hecho), con el `generadoEn` de la lista que se ve. Si el otro aparato genera otro
  // menú antes de que la marca llegue al servidor (esta, sin conexión), era de la lista de antes y se descarta, con el
  // aviso de D-R4-2. Se usa el `generadoEn` de la lista y no el del historial de esta pantalla para no descartar nunca por
  // error (en una cuenta antigua pueden no coincidir aunque no haya otro aparato).
  function toggleMarcadoCompra(key) {
    const o = opFila(datos.actual(), campoLista, key);
    return o ? datos.hacer(o.nombre, o.args) : "hecha";
  }

  // Las raciones de una comida concreta del menú (el detalle de la comida): solo lo que cambia respecto a lo que se ve, una
  // ración cada vez (`editarHueco`, que se compacta en la cola: tocar «+» diez veces deja una). El historial no se toca:
  // guarda cómo se generó originalmente.
  function updateMeal(mealId, patch) {
    return hacer(opHueco(nombreMenu, menuAhora(), mealId, patch));
  }

  return { menu, semana, setSemana, historial, fecha, ponerInicio, repetir, cargar, generar, generando, deshacer, puedeDeshacer, toggleMarcadoCompra, updateMeal };
}

// Marcar o desmarcar una comida como hecha **hoy** (no para el día abstracto «semana 1, lunes» del menú, que no tiene fecha
// real) vivió aquí (`useComidasCompletadas`) hasta R4 · S4b. Desde entonces lo hace la despensa (`marcarComida`,
// ui/estado/despensa.js): la marca de data-v1 y lo que descuenta la despensa son una sola operación
// (`ponerComidaConDespensa`, logica/despensa-operaciones.js), y solo se descuenta si se aplica la marca.
