// ---------- ui/catalogo/guardado-solo.js ----------
// Lo que se cambia en la pestaña Platos sin abrir nada (repartir el plato, las veces de una proteína, el nivel de una combinación) se guarda solo y se
// puede deshacer. Mientras se toca se ve al momento, y se guarda cuando se para: cada toque en + cambia varios platos a la vez (los demás bajan), y
// mandarlos uno a uno con cada toque serían decenas de operaciones del motor de sincronización en unos segundos.
//
// Lo pendiente se guarda también al salir de la pantalla y al dejar la app en segundo plano: no hay nada que perder ni que preguntar. «Deshacer» vale
// mientras se está en la pantalla, y quita los cambios de uno en uno, el último primero.
import { useEffect, useRef, useState } from "react";

const ESPERA_MS = 600;
const NADA = { ingredients: {}, blocks: {} };
const LISTAS = Object.keys(NADA);
const estaVacio = (b) => LISTAS.every((campoLista) => !Object.keys(b[campoLista]).length);
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b); // los números de cada semana son una lista
const loDeAntes = (objeto, campos) => Object.fromEntries(Object.keys(campos).map((campo) => [campo, objeto[campo]]));

// `data` con lo que aún no se ha guardado encima: es lo que pinta la pantalla.
function conPendiente(data, pendiente) {
  if (estaVacio(pendiente)) return data;
  const poner = (campoLista) => (data[campoLista] || []).map((o) => (pendiente[campoLista][o.id] ? { ...o, ...pendiente[campoLista][o.id] } : o));
  return { ...data, ingredients: poner("ingredients"), blocks: poner("blocks") };
}

// Devuelve:
// - `data`: los datos con lo pendiente ya puesto;
// - `poner({ ingredients?, blocks? }, { sigue })`: cambios por campos, `[{ id, campos }]`, que se ven ya y se guardan al parar. Con `sigue` (el dedo no
//   se ha levantado del plato) no se guarda todavía: si no, un arrastre con una pausa serían dos cambios que deshacer;
// - `hacerYa(hacer, alReves)`: algo que se guarda en el momento (cambiar cómo sale un grupo). `alReves` es cómo se deshace;
// - `guardarYa()`: guarda lo pendiente sin esperar, antes de abrir una hoja que parte de lo guardado;
// - `deshacer`: la función, o null si no hay nada que deshacer. `cambios`: cuántos se han guardado, para saber cuándo se ha terminado uno.
export function useGuardadoSolo(data, catalogo) {
  const [pendiente, setPendiente] = useState(NADA);
  const [hechos, setHechos] = useState([]); // cómo se deshace cada cambio, el último al final
  const [cambios, setCambios] = useState(0);
  const ahora = useRef({ pendiente: NADA, temporizador: null }); // lo de verdad, sin esperar a que se pinte
  const ultimo = useRef(null); // los datos y el catálogo de este pintado, para lo que se hace más tarde
  ultimo.current = { data, catalogo };

  function cambiar(campoLista, id, campos) {
    const objeto = (ultimo.current.data[campoLista] || []).find((o) => o.id === id);
    if (!objeto) return; // otro aparato lo ha borrado
    if (campoLista === "blocks") ultimo.current.catalogo.updateBlock(id, campos);
    else ultimo.current.catalogo.upsertIngredient({ ...objeto, ...campos }, objeto);
  }
  const cadaUno = (cosa, hacer) => LISTAS.forEach((campoLista) => Object.entries(cosa[campoLista]).forEach(([id, campos]) => hacer(campoLista, id, campos)));

  function dejarVacio() {
    clearTimeout(ahora.current.temporizador);
    ahora.current = { pendiente: NADA, temporizador: null };
    setPendiente(NADA);
  }
  function guardarYa() {
    const { pendiente: porGuardar } = ahora.current;
    if (estaVacio(porGuardar)) return;
    // Solo lo que cambia algo: subir uno y volver a bajarlo no es un cambio que se pueda deshacer.
    const antes = { ingredients: {}, blocks: {} };
    const despues = { ingredients: {}, blocks: {} };
    cadaUno(porGuardar, (campoLista, id, campos) => {
      const objeto = (ultimo.current.data[campoLista] || []).find((o) => o.id === id);
      if (!objeto || Object.keys(campos).every((campo) => igual(objeto[campo], campos[campo]))) return;
      antes[campoLista][id] = loDeAntes(objeto, campos);
      despues[campoLista][id] = campos;
    });
    cadaUno(despues, cambiar);
    dejarVacio();
    if (estaVacio(antes)) return;
    setHechos((h) => [...h, () => cadaUno(antes, cambiar)]);
    setCambios((n) => n + 1);
  }
  function poner(nuevos, { sigue = false } = {}) {
    const junto = { ...ahora.current.pendiente };
    LISTAS.forEach((campoLista) => {
      junto[campoLista] = { ...junto[campoLista] };
      (nuevos[campoLista] || []).forEach(({ id, campos }) => { junto[campoLista][id] = { ...junto[campoLista][id], ...campos }; });
    });
    clearTimeout(ahora.current.temporizador);
    ahora.current = { pendiente: junto, temporizador: sigue ? null : setTimeout(() => guardar.current(), ESPERA_MS) };
    setPendiente(junto);
  }
  function hacerYa(hacer, alReves) {
    guardarYa();
    hacer();
    setHechos((h) => [...h, alReves]);
    setCambios((n) => n + 1);
  }
  function deshacer() {
    setCambios((n) => n + 1);
    // Aún sin guardar: basta con olvidarlo.
    if (!estaVacio(ahora.current.pendiente)) { dejarVacio(); return; }
    hechos[hechos.length - 1]();
    setHechos(hechos.slice(0, -1));
  }

  const guardar = useRef(guardarYa);
  guardar.current = guardarYa;
  useEffect(() => {
    const alIrse = () => { if (document.visibilityState === "hidden") guardar.current(); };
    const alCerrar = () => guardar.current();
    document.addEventListener("visibilitychange", alIrse);
    window.addEventListener("pagehide", alCerrar);
    return () => {
      document.removeEventListener("visibilitychange", alIrse);
      window.removeEventListener("pagehide", alCerrar);
      guardar.current();
    };
  }, []);

  return {
    data: conPendiente(data, pendiente), poner, hacerYa, guardarYa, cambios,
    deshacer: hechos.length || !estaVacio(pendiente) ? deshacer : null,
  };
}
