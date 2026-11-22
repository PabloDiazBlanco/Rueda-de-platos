// ---------- ui/catalogo/modales.jsx ----------
// Los modales de la configuración de comidas que se abren desde varias pantallas (editar o borrar
// un ingrediente, cambiar la frecuencia de un bloque, editar o borrar un alimento o una regla). Su
// estado (qué se está editando) vive en el hook useCatalogo (ui/estado/catalogo.js).
// Al guardar, cada editor pasa también el objeto con que se abrió (`antes`, null si se abrió para crear uno): desde R4
// (S2b) se manda solo lo cambiado desde entonces, y un objeto que otro aparato ha borrado mientras se editaba no vuelve
// a crearse (ui/estado/catalogo.js). Los dos de los grupos de proteína (crear o editar, y borrar con sus platos) están en
// ui/catalogo/grupo.jsx.
import React from "react";
import { FoodEditModal, ConfirmFoodDeleteModal } from "./alimentos.jsx";
import { RuleEditModal, ConfirmRuleDeleteModal } from "./reglas.jsx";
import { EditModal, ConfirmModal, FrequencyModal } from "./platos.jsx";
import { GroupEditModal, ConfirmGroupDeleteModal } from "./grupo.jsx";

export function ModalesCatalogo({ catalogo, data, idioma }) {
  const {
    editing, setEditing, confirmDelete, setConfirmDelete, editingFrequency, setEditingFrequency,
    editingFood, setEditingFood, confirmDeleteFood, setConfirmDeleteFood, editingRule, setEditingRule,
    confirmDeleteRule, setConfirmDeleteRule, editingGroup, setEditingGroup, confirmDeleteGroup, setConfirmDeleteGroup,
    upsertIngredient, deleteIngredient, upsertFood, deleteFood, upsertRule, deleteRule, updateBlock,
    createGroup, saveGroup, deleteGroup,
  } = catalogo;

  return (
    <>
      {editing && (
        <EditModal
          state={editing}
          foods={data.foods || []}
          blocks={data.blocks || []}
          ingredients={data.ingredients || []}
          onClose={() => setEditing(null)}
          onSave={(ing) => {
            upsertIngredient(ing, editing.mode === "edit" && editing.ingredient ? editing.ingredient : null);
            setEditing(null);
          }}
          idioma={idioma}
        />
      )}

      {confirmDelete && (
        <ConfirmModal
          ingredient={confirmDelete}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => deleteIngredient(confirmDelete.id)}
          idioma={idioma}
        />
      )}

      {editingFrequency && (
        <FrequencyModal
          block={editingFrequency}
          onClose={() => setEditingFrequency(null)}
          idioma={idioma}
          onSave={(n) => {
            updateBlock(editingFrequency.id, { cicloFrecuencia: n });
            setEditingFrequency(null);
          }}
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
          usedBy={data.ingredients.filter((i) => i.foodId === confirmDeleteFood.id)}
          onCancel={() => setConfirmDeleteFood(null)}
          onConfirm={() => deleteFood(confirmDeleteFood.id)}
          idioma={idioma}
        />
      )}

      {editingRule && (
        <RuleEditModal
          state={editingRule}
          ingredients={data.ingredients}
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
          data={data}
          onClose={() => setEditingGroup(null)}
          onSave={(r) => {
            if (r.nuevo) createGroup(r);
            else saveGroup(editingGroup.block.id, r.antes, r.despues);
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
          onConfirm={() => deleteRule(confirmDeleteRule.id)}
          idioma={idioma}
        />
      )}
    </>
  );
}
