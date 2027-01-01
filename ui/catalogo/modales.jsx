// ---------- ui/catalogo/modales.jsx ----------
// Las hojas y los avisos de la configuración de comidas que se abren desde varias pantallas (editar o borrar un plato, un alimento, una combinación o un
// grupo). Su estado (qué se está editando) vive en el hook useCatalogo (ui/estado/catalogo.js).
// Al guardar, cada editor pasa también el objeto con que se abrió (`antes`, null si se abrió para crear uno): desde R4
// (S2b) se manda solo lo cambiado desde entonces, y un objeto que otro aparato ha borrado mientras se editaba no vuelve
// a crearse (ui/estado/catalogo.js). Los dos de los grupos de proteína (crear o editar, y borrar con sus platos) están en
// ui/catalogo/grupo.jsx.
//
// «Quitar» está dentro de la hoja, y pregunta encima de ella: si se dice que no, se sigue donde se estaba; si se dice que sí, se cierran las dos.
import React from "react";
import { ajusteDeLosDemas } from "platos";
import { FoodEditModal } from "./alimentos.jsx";
import { ConfirmFoodDeleteModal } from "./borrar-alimento.jsx";
import { RuleEditModal, ConfirmRuleDeleteModal } from "./reglas.jsx";
import { EditModal, ConfirmModal } from "./platos.jsx";
import { GroupEditModal, ConfirmGroupDeleteModal } from "./grupo.jsx";

// Guardar la hoja de un plato. En una carpeta que va en %, los demás se ajustan para que siga sumando 100: son cambios aparte, uno por plato, que se
// calculan con lo que hay antes de guardar el suyo.
function guardarPlato({ editing, setEditing, upsertIngredient }, data, plato, ficha) {
  const { mode, ingredient } = editing;
  const demas = ajusteDeLosDemas(ficha, editing, data);
  upsertIngredient(plato, mode === "edit" && ingredient ? ingredient : null);
  demas.forEach(({ id, campos }) => {
    const otro = data.ingredients.find((i) => i.id === id);
    upsertIngredient({ ...otro, ...campos }, otro);
  });
  setEditing(null);
}

export function ModalesCatalogo({ catalogo, data, idioma }) {
  const {
    editing, setEditing, confirmDelete, setConfirmDelete,
    editingFood, setEditingFood, confirmDeleteFood, setConfirmDeleteFood, editingRule, setEditingRule,
    confirmDeleteRule, setConfirmDeleteRule, editingGroup, setEditingGroup, confirmDeleteGroup, setConfirmDeleteGroup,
    deleteIngredient, upsertFood, deleteFood, upsertRule, deleteRule,
    createGroup, updateBlock, deleteGroup,
  } = catalogo;

  return (
    <>
      {editing && (
        <EditModal
          state={editing}
          data={data}
          onClose={() => setEditing(null)}
          onSave={(ing, ficha) => guardarPlato(catalogo, data, ing, ficha)}
          onQuitar={editing.mode === "edit" ? () => setConfirmDelete(editing.ingredient) : undefined}
          idioma={idioma}
        />
      )}

      {confirmDelete && (
        <ConfirmModal
          ingredient={confirmDelete}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => { deleteIngredient(confirmDelete.id); setEditing(null); }}
          idioma={idioma}
        />
      )}

      {editingFood && (
        <FoodEditModal
          state={editingFood}
          onClose={() => setEditingFood(null)}
          onSave={(food) => {
            upsertFood(food, editingFood.mode === "edit" && editingFood.food ? editingFood.food : null);
            setEditingFood(null);
          }}
          idioma={idioma}
        />
      )}

      {confirmDeleteFood && (
        <ConfirmFoodDeleteModal
          food={confirmDeleteFood}
          data={data}
          onCancel={() => setConfirmDeleteFood(null)}
          onConfirm={(platos) => deleteFood(confirmDeleteFood, platos)}
          idioma={idioma}
        />
      )}

      {editingRule && (
        <RuleEditModal
          state={editingRule}
          data={data}
          onQuitar={editingRule.mode === "edit" ? () => setConfirmDeleteRule(editingRule.rule) : undefined}
          onClose={() => setEditingRule(null)}
          onSave={(rule) => {
            upsertRule(rule, editingRule.mode === "edit" && editingRule.rule ? editingRule.rule : null);
            setEditingRule(null);
          }}
          idioma={idioma}
        />
      )}

      {editingGroup && (
        <GroupEditModal
          state={editingGroup}
          onClose={() => setEditingGroup(null)}
          onSave={(r) => {
            if (r.nuevo) createGroup(r);
            else updateBlock(editingGroup.block.id, r);
            setEditingGroup(null);
          }}
          idioma={idioma}
        />
      )}

      {confirmDeleteGroup && (
        <ConfirmGroupDeleteModal
          block={confirmDeleteGroup}
          platos={(data.ingredients || []).filter((i) => i.blockId === confirmDeleteGroup.id)}
          onCancel={() => setConfirmDeleteGroup(null)}
          onConfirm={() => deleteGroup(confirmDeleteGroup.id)}
          idioma={idioma}
        />
      )}

      {confirmDeleteRule && (
        <ConfirmRuleDeleteModal
          rule={confirmDeleteRule}
          ingredients={data.ingredients}
          onCancel={() => setConfirmDeleteRule(null)}
          onConfirm={() => { deleteRule(confirmDeleteRule.id); setEditingRule(null); }}
          idioma={idioma}
        />
      )}
    </>
  );
}
