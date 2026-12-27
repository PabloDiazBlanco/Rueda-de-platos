// ---------- ui/estado/catalogo.js ----------
// Hook de la configuración de comidas: crear, editar y borrar ingredientes, alimentos, reglas de
// combinación y bloques, más el estado de los modales que lo hacen (qué se está editando o a punto
// de borrarse). Los modales en sí están en ui/catalogo/modales.jsx.
// Borrar un alimento lo quita también de la despensa: desde R4 (subtarea S4b) es una sola operación que toca data-v1 y la
// despensa a la vez (`quitarAlimentoConDespensa`, logica/despensa-operaciones.js), en vez del aviso `alBorrarAlimento` que
// app.jsx conectaba con la despensa (que iba por el camino de antes).
//
// Desde R4 (subtarea S2b) cada cambio es una operación del motor de sincronización (logica/datos-operaciones.js; `datos`,
// lo que da useDatos: `hacer` y `actual`), en vez de un `setData` que reescribía los datos enteros:
// - **crear y editar son distintas** (diseño de R4, §5.1, regla 3). Guardar un editor que se abrió para crear crea el
//   objeto entero; uno que se abrió con un objeto (`antes`, el que tenía el editor al abrirse) manda **solo lo cambiado
//   desde entonces**, así que un cambio del mismo plato hecho entretanto en otro aparato se queda en los campos que aquí
//   no se han tocado. Si el otro aparato lo ha borrado, lo editado no lo vuelve a crear: se descarta y sale el aviso de
//   D-R4-2;
// - borrar es «quitar» con su hora: si otro aparato lo había editado antes, no vuelve.
// Los grupos (diseño 14, grupos del catálogo; logica/grupos.js): crear uno de proteína, guardar su editor (solo lo cambiado
// desde que se abrió) y borrarlo con sus platos. Un plato nuevo de un grupo, o uno cerrado, se guarda como los demás
// ingredientes (upsertIngredient): opGuardarEnCatalogo decide crearMiembro o crearPlatoCerrado.
// Cada función devuelve el resultado del motor (lo que no cambia nada no hace nada: «hecha»; crear algo mal formado,
// «error»: ver `guardar`).
import { useState } from "react";
import { uid } from "comun";
import { opGuardarEnCatalogo, opQuitarDelCatalogo, opBloque, opCrearGrupo, opGrupo, opQuitarGrupo } from "datos-operaciones";
import { opQuitarAlimentoConDespensa, opQuitarAlimentoDePlatos } from "despensa-operaciones";

export function useCatalogo(datos) {
  const [editing, setEditing] = useState(null); // { mode: 'new'|'edit', category, ingredient }
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [editingFrequency, setEditingFrequency] = useState(null);
  const [editingFood, setEditingFood] = useState(null);
  const [confirmDeleteFood, setConfirmDeleteFood] = useState(null);
  const [editingRule, setEditingRule] = useState(null);
  const [confirmDeleteRule, setConfirmDeleteRule] = useState(null);
  const [editingGroup, setEditingGroup] = useState(null); // { mode: 'new' } o { mode: 'edit', block }
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState(null); // el grupo que se va a borrar
  const hacer = (o) => (o ? datos.hacer(o.nombre, o.args) : "hecha");

  // `antes`: el objeto con que se abrió el editor, `null` si se abrió para crear uno nuevo; sin él (undefined), se decide
  // con lo que se ve (editar si ya hay uno con ese id), para lo que se aplica al momento (la afinidad de un combo desde el
  // detalle de una comida).
  //
  // Sin operación, editar es «no ha cambiado nada»; crear, en cambio, siempre la da, salvo con un objeto mal formado
  // (sin id, por ejemplo). Eso es un fallo del editor que lo ha preparado, no un cambio vacío: se dice en la consola y
  // vuelve como «error», para que no pase en silencio como si se hubiera guardado (así se escondió que «Guardar como plato
  // cerrado» llegaba sin id).
  function guardar(campoLista, objeto, antes) {
    const o = opGuardarEnCatalogo(datos.actual(), campoLista, objeto, antes);
    if (!o && antes === null) {
      console.warn("No se ha podido crear en " + campoLista + ": falta su id o no es un objeto.", objeto);
      return "error";
    }
    return hacer(o);
  }

  function upsertIngredient(ingredient, antes) {
    return guardar("ingredients", ingredient, antes);
  }

  function deleteIngredient(id) {
    const r = hacer(opQuitarDelCatalogo("ingredients", id));
    setConfirmDelete(null);
    return r;
  }

  function upsertFood(food, antes) {
    return guardar("foods", food, antes);
  }

  // Al borrar un alimento, la operación lo desvincula de cualquier ingrediente que lo usara, para no dejar referencias
  // rotas que darían macros incorrectos silenciosamente; y lo quita de la despensa (sus entradas, su fila de la compra y sus
  // líneas de lo descontado), en la misma operación (desde S4b). `platos`, si está en la composición de alguno: `{ por: null }` lo quita de
  // ellos y `{ por: <id> }` lo cambia por otro alimento.
  function deleteFood(food, platos) {
    const r = hacer(platos ? opQuitarAlimentoDePlatos(food, platos.por) : opQuitarAlimentoConDespensa(food.id));
    setConfirmDeleteFood(null);
    return r;
  }

  function upsertRule(rule, antes) {
    return guardar("rules", rule, antes);
  }

  function deleteRule(id) {
    const r = hacer(opQuitarDelCatalogo("rules", id));
    setConfirmDeleteRule(null);
    return r;
  }

  // Cambia campos de un bloque (`patch`: `{ campo: valor }`), solo los que no son ya así.
  function updateBlock(blockId, patch) {
    return hacer(opBloque(datos.actual(), blockId, patch));
  }

  // «Crear grupo»: el id nuevo se decide aquí, al crearlo (las operaciones son deterministas).
  function createGroup({ name, cicloFrecuencia, semanal }) {
    return hacer(opCrearGrupo({ id: uid(), name, cicloFrecuencia, semanal }));
  }

  // Guardar el editor de un grupo: `antes`, lo que enseñaba al abrirse; `despues`, lo que tiene al guardar (con la forma
  // de estadoEditorGrupo, logica/grupos.js). Se manda solo lo cambiado desde `antes` que no sea ya lo que se ve.
  function saveGroup(id, antes, despues) {
    return hacer(opGrupo(datos.actual(), id, antes, despues));
  }

  // Borrar un grupo con todos sus platos (tras el aviso que los nombra).
  function deleteGroup(id) {
    const r = hacer(opQuitarGrupo(id));
    setConfirmDeleteGroup(null);
    return r;
  }

  return {
    editing, setEditing, confirmDelete, setConfirmDelete, editingFrequency, setEditingFrequency,
    editingFood, setEditingFood, confirmDeleteFood, setConfirmDeleteFood, editingRule, setEditingRule,
    confirmDeleteRule, setConfirmDeleteRule, editingGroup, setEditingGroup, confirmDeleteGroup, setConfirmDeleteGroup,
    upsertIngredient, deleteIngredient, upsertFood, deleteFood, upsertRule, deleteRule, updateBlock,
    createGroup, saveGroup, deleteGroup,
  };
}
