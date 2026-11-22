// ---------- ui/estado/catalogo.js ----------
// Hook de la configuración de comidas: crear, editar y borrar ingredientes, alimentos, reglas de
// combinación y bloques, más el estado de los modales que lo hacen (qué se está editando o a punto
// de borrarse). Los modales en sí están en ui/catalogo/modales.jsx.
// `alBorrarAlimento` (opcional) avisa de que un alimento ha salido del catálogo, para que otras
// partes de la app que lo guardan por su cuenta lo quiten también (hoy, la despensa, que sigue por el camino de antes
// hasta la subtarea S4 de R4). Se recibe como aviso en vez de importar el otro hook: los hooks de ui/estado/ no se
// importan entre sí, los conecta app.jsx.
//
// Desde R4 (subtarea S2b) cada cambio es una operación del motor de sincronización (logica/datos-operaciones.js; `datos`,
// lo que da useDatos: `hacer` y `actual`), en vez de un `setData` que reescribía los datos enteros:
// - **crear y editar son distintas** (diseño de R4, §5.1, regla 3). Guardar un editor que se abrió para crear crea el
//   objeto entero; uno que se abrió con un objeto (`antes`, el que tenía el editor al abrirse) manda **solo lo cambiado
//   desde entonces**, así que un cambio del mismo plato hecho entretanto en otro aparato se queda en los campos que aquí
//   no se han tocado. Si el otro aparato lo ha borrado, lo editado no lo vuelve a crear: se descarta y sale el aviso de
//   D-R4-2;
// - borrar es «quitar» con su hora: si otro aparato lo había editado antes, no vuelve.
// Cada función devuelve el resultado del motor (lo que no cambia nada no hace nada: «hecha»; crear algo mal formado,
// «error»: ver `guardar`).
import { useState } from "react";
import { opGuardarEnCatalogo, opQuitarDelCatalogo, opBloque } from "datos-operaciones";

export function useCatalogo(datos, { alBorrarAlimento } = {}) {
  const [editing, setEditing] = useState(null); // { mode: 'new'|'edit', category, ingredient }
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [editingFrequency, setEditingFrequency] = useState(null);
  const [editingFood, setEditingFood] = useState(null);
  const [confirmDeleteFood, setConfirmDeleteFood] = useState(null);
  const [editingRule, setEditingRule] = useState(null);
  const [confirmDeleteRule, setConfirmDeleteRule] = useState(null);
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
  // rotas que darían macros incorrectos silenciosamente. La despensa, por el camino de antes (alBorrarAlimento).
  function deleteFood(id) {
    const r = hacer(opQuitarDelCatalogo("foods", id));
    if (alBorrarAlimento) alBorrarAlimento(id);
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

  return {
    editing, setEditing, confirmDelete, setConfirmDelete, editingFrequency, setEditingFrequency,
    editingFood, setEditingFood, confirmDeleteFood, setConfirmDeleteFood, editingRule, setEditingRule,
    confirmDeleteRule, setConfirmDeleteRule,
    upsertIngredient, deleteIngredient, upsertFood, deleteFood, upsertRule, deleteRule, updateBlock,
  };
}
