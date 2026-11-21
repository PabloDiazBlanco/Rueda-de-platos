// ---------- ui/estado/menu.js ----------
// Hook de un ciclo de menú: el menú actual, su semana visible, su historial (para "Deshacer" y para
// no repetir lo último), generar, deshacer, ajustar una comida y marcar la lista de la compra.
// Menú completo y Menú simple usan el mismo hook con su propia configuración (claves de
// almacenamiento y campo de la lista de la compra), así que generar o deshacer en uno nunca toca
// al otro (ver CLAUDE.md, "Menú completo y Menú simple"). Antes eran dos copias casi idénticas del
// mismo código dentro del componente principal de app.jsx.
//
// Desde R4 (subtarea S2b), lo que este hook cambia de los datos principales (data-v1) va por el motor de sincronización,
// como operaciones (logica/datos-operaciones.js; `datos`, lo que da useDatos: `hacer` y `actual`): tachar una fila de la
// lista de la compra (`marcarFila`), reiniciar la lista al generar o deshacer un menú (`reiniciarLista`) y marcar las
// comidas hechas (`ponerComida`, `quitarComida`). **Los menús y su historial siguen por el camino de antes**
// (`window.storage.set` de sus cuatro claves) hasta la subtarea S4, que los pasa al motor; mientras tanto, si dos aparatos
// generan a la vez, el menú es el del que llega último y la lista la del reinicio hecho más tarde (límite conocido,
// documentacion/sincronizacion.md).
import { useState, useRef } from "react";
import { uid } from "comun";
import { generateMenu, lastPicksFromHistory } from "menu-generador";
import { fechaISO } from "peso";
import { leerMenuGuardado, leerHistorialGuardado } from "versiones";
import { opFila, opReiniciarLista, opComida } from "datos-operaciones";

export const HISTORY_MAX = 8;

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
export const MENU_COMPLETO = {
  claveMenu: "rueda-de-platos:menu-v1",
  claveHistorial: "rueda-de-platos:history-v1",
  campoLista: "listaCompra",
};
// Menú simple (Tanda 3 del rediseño): ciclo y ciclos anteriores independientes de los de arriba —
// las dos pantallas conviven, cada una con su propio "Generar"/"Deshacer", sin pisarse.
export const MENU_SIMPLE = {
  claveMenu: "rueda-de-platos:menu-simple-v1",
  claveHistorial: "rueda-de-platos:history-simple-v1",
  campoLista: "listaCompraSimple",
};

export function useMenu({ claveMenu, claveHistorial, campoLista }, data, datos) {
  const [menu, setMenu] = useState(null);
  const [semana, setSemana] = useState(1);
  const [historial, setHistorial] = useState([]);
  const menuSaveTimer = useRef(null);
  // null | { inicio, duracion } (ms) mientras dura la espera de C11.
  const [generando, setGenerando] = useState(null);
  const temporizadorGenerar = useRef(null);
  const leidoBien = useRef(false);

  // Que no haya menú o historial todavía no es un error (`get` devuelve null). Una lectura que falla sí: se
  // lanza para que app.jsx enseñe la pantalla de reintento, porque generar con el historial vacío por error
  // escribiría un historial de un solo ciclo encima del de verdad (riesgo D2 del diagnóstico de octubre de
  // 2026). Mientras no se haya leído bien, el historial no se escribe (`leidoBien`). Un documento ilegible
  // (JSON roto) no bloquea la app, que sería desproporcionado para un menú: se ignora como antes. Un historial
  // ilegible cuenta como leído (y vacío): no hay nada que proteger en él, y si no se pudiera volver a escribir
  // el motor dejaría de evitar repeticiones entre ciclos para siempre, sin que nadie se enterase.
  // Se leen las dos formas (R13, primer paso: logica/versiones.js): la lista suelta de siempre y el sobre con
  // `version` que se guardará más adelante; se sigue guardando la lista suelta. Uno con otra forma se ignora,
  // como uno ilegible (antes llegaba tal cual a las pantallas, que esperan una lista). Unos de una versión más nueva
  // de la app no llegan aquí: window.storage hace fallar la lectura, y entonces no se escribe nada.
  async function cargar() {
    const [menuRes, historyRes] = await Promise.all([window.storage.get(claveMenu, false), window.storage.get(claveHistorial, false)]);
    try {
      if (menuRes && menuRes.value) {
        const huecos = leerMenuGuardado(JSON.parse(menuRes.value));
        if (huecos) setMenu(huecos);
        else console.warn("Menú guardado con una forma desconocida (" + claveMenu + "), se ignora");
      }
    } catch (e) {
      console.warn("Menú guardado ilegible (" + claveMenu + "):", e.message);
    }
    try {
      if (historyRes && historyRes.value) {
        const lista = leerHistorialGuardado(JSON.parse(historyRes.value));
        if (lista) setHistorial(lista);
        else console.warn("Historial guardado con una forma desconocida (" + claveHistorial + "), se empieza de nuevo");
      }
    } catch (e) {
      console.warn("Historial guardado ilegible (" + claveHistorial + "), se empieza de nuevo:", e.message);
    }
    leidoBien.current = true;
  }

  // Pide un menú nuevo: con la espera de C11 o, con «reducir movimiento», al momento. Mientras se espera,
  // un segundo toque no hace nada. El temporizador vive en este hook (en app.jsx), así que si se cambia de
  // pantalla durante la espera el menú se genera igual.
  function generar() {
    if (temporizadorGenerar.current) return;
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

  // Con lo que se ve ahora (`datos.actual()`), no con el `data` del pintado en que se pidió: entre medias han pasado los
  // segundos de la espera, y puede haber llegado un cambio del catálogo desde otro aparato.
  async function generarYa() {
    const actuales = datos.actual() || data;
    const avoid = lastPicksFromHistory(historial, actuales);
    const result = generateMenu(actuales, avoid);
    setMenu(result);
    setSemana(1);
    setGenerando(null);
    try {
      await window.storage.set(claveMenu, JSON.stringify(result), false);
    } catch (e) {
      // si falla el guardado, el menú sigue visible en pantalla igualmente
    }
    const entry = { id: uid(), generatedAt: new Date().toISOString(), slots: result };
    const newHistory = [entry, ...historial].slice(0, HISTORY_MAX);
    setHistorial(newHistory);
    try {
      if (leidoBien.current) await window.storage.set(claveHistorial, JSON.stringify(newHistory), false);
    } catch (e) {
      // el historial no es crítico: si falla el guardado, seguimos igualmente
    }
    // Un menú nuevo es una lista de la compra nueva: se olvidan las marcas de la anterior.
    reiniciarLista(entry.generatedAt);
  }
  function reiniciarLista(generadoEn) {
    const o = opReiniciarLista(datos.actual(), campoLista, generadoEn);
    if (o) datos.hacer(o.nombre, o.args);
  }

  // Deshacer: vuelve al ciclo que había antes del último generado. historial[0] es siempre el más
  // reciente (el que se está deshaciendo), así que el destino es historial[1] — y como se quita
  // historial[0] de la lista, repetir "Deshacer" sigue retrocediendo un paso más, hasta donde llegue
  // el historial guardado (hasta HISTORY_MAX ciclos).
  async function deshacer() {
    if (historial.length < 2) return;
    const previous = historial[1];
    setMenu(previous.slots);
    setSemana(1);
    const newHistory = historial.slice(1);
    setHistorial(newHistory);
    try {
      await window.storage.set(claveMenu, JSON.stringify(previous.slots), false);
    } catch (e) {
      // si falla el guardado, el menú sigue visible en pantalla igualmente
    }
    try {
      if (leidoBien.current) await window.storage.set(claveHistorial, JSON.stringify(newHistory), false);
    } catch (e) {
      // el historial no es crítico: si falla el guardado, seguimos igualmente
    }
    // Mismo motivo que al generar: la lista de la compra marcada corresponde al menú que se acaba
    // de abandonar, no al que se restaura.
    reiniciarLista(previous.generatedAt);
  }

  // Tacha o destacha una fila: lo contrario de lo que se ve («pon» o «quita» con la fila, no «alterna»: repetido tras
  // una respuesta perdida no deshace lo hecho), con el `generadoEn` de la lista que se ve. Si el otro aparato genera otro
  // menú antes de que la marca llegue al servidor (esta, sin conexión), era de la lista de antes y se descarta, con el
  // aviso de D-R4-2. Si el reinicio ya ha llegado aquí, la marca va a la lista nueva aunque esta pantalla aún enseñe el
  // menú de antes (los menús no se escuchan hasta S4): límite conocido, documentacion/sincronizacion.md. Se usa el
  // `generadoEn` de la lista y no el del historial de esta pantalla para no descartar nunca por error (en una cuenta
  // antigua pueden no coincidir aunque no haya otro aparato).
  function toggleMarcadoCompra(key) {
    const o = opFila(datos.actual(), campoLista, key);
    return o ? datos.hacer(o.nombre, o.args) : "hecha";
  }

  // Actualiza una comida concreta del menú (por ejemplo, al cambiar las raciones de un componente)
  // y persiste el menú completo. El historial no se toca: guarda cómo se generó originalmente.
  function updateMeal(mealId, patch) {
    setMenu((prev) => {
      if (!prev) return prev;
      const next = prev.map((s) => (s.id === mealId ? { ...s, ...patch } : s));
      if (menuSaveTimer.current) clearTimeout(menuSaveTimer.current);
      menuSaveTimer.current = setTimeout(() => {
        window.storage.set(claveMenu, JSON.stringify(next), false).catch(() => {});
      }, 400);
      return next;
    });
  }

  return { menu, semana, setSemana, historial, cargar, generar, generando, deshacer, toggleMarcadoCompra, updateMeal };
}

// Marca (o desmarca) el tipo de comida indicado como completado HOY — no para el día abstracto
// "semana 1, lunes" del menú generado, que no tiene fecha real. La idea es que se marque en el
// momento en que de verdad comes, no que quede ligado a una casilla del menú que puede cambiar
// si regeneras. Vive en data.comidasCompletadas (persistente, como cualquier otro dato de la
// app), completamente aparte de "menu" — regenerar el menú nunca borra este historial.
// `registro` (B1+B3, 25-oct-2026): lo que se guarda (registroComida en logica/comida-real.js: qué
// comida del menú era, sus macros y lo cambiado); `null` la desmarca. Sin registro, alterna como antes
// (marca `{ hecha: true }` o desmarca).
// Desde R4 (S2b), `ponerComida` o `quitarComida` del motor, con el día decidido aquí, al marcarla (si la operación sale
// pasada la medianoche, sigue siendo la comida de ese día). Lo que descuenta la despensa sigue por el camino de antes
// (despensa.alMarcarComida, que llama la pantalla) hasta S4. Si ya está así, no hace nada.
export function useComidasCompletadas(datos) {
  return function toggleComidaCompletada(mealType, registro) {
    const o = opComida(datos.actual(), { fecha: fechaISO(new Date()), tipo: mealType, registro });
    return o ? datos.hacer(o.nombre, o.args) : "hecha";
  };
}
