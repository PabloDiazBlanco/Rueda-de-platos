// ---------- ui/catalogo/platos.jsx ----------
// Configuración de comidas: tarjetas de ingredientes y bloques, y los modales para crearlos,
// editarlos, borrarlos o cambiar su frecuencia. El editor de un grupo de proteína y su aviso de borrar están en
// ui/catalogo/grupo.jsx (diseño 14, grupos del catálogo).
import React, { useState, useRef } from "react";
import { Plus, Trash2, Pencil, AlertCircle, Link2 } from "lucide-react";
import { composedMacros, filasSinAlimento, fmt } from "macros";
import { uid } from "comun";
import { t } from "i18n";
import { CATEGORY_META } from "../comun/categorias.js";
import { ModalShell, Field, inputStyle, ModalBtn, IconBtn } from "../comun/modal.jsx";
import { useHaCambiado } from "../comun/a-medias.js";
import { MacroPill } from "../comun/tarjetas.jsx";
import { FUENTE_TEXTO } from "../estilos.js";
import { tienePatron, lineaDelGrupo, numeroDelPlato, platosDelGrupo, totalesDeLaSemana, esNumeroDeVeces, TOPE_SEMANA } from "grupos";
import { nombreDeGrupo, lineaDeVeces } from "./grupo.jsx";

function ruleSummary(ing, idioma) {
  if (ing.ruleType === "base") return t(idioma, "catalogo.baseDelMenu");
  if (ing.ruleType === "frecuencia") {
    const periodo = ing.freqPeriodo === "ciclo" ? t(idioma, "catalogo.cada2Semanas") : t(idioma, "catalogo.porSemana");
    return t(idioma, "catalogo.vecesXPeriodo", { n: ing.freqCantidad, periodo });
  }
  if (ing.ruleType === "probabilidad") return t(idioma, "catalogo.probabilidadPct", { n: ing.probabilidad });
  return "";
}

// Un plato que lleva un alimento que ya no está en el catálogo: sus calorías son solo las del resto.
function FaltaAlimento({ data, plato, idioma }) {
  if (!data || !filasSinAlimento(data, plato)) return null;
  return (
    <span style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, fontWeight: 700, color: "var(--rust)", display: "inline-flex", alignItems: "center", gap: 4 }}>
      <AlertCircle size={11} /> {t(idioma, "plato.faltaAlimento")}
    </span>
  );
}

export function IngredientCard({ ingredient, data, onEdit, onDelete, extraNote, idioma }) {
  const meta = CATEGORY_META[ingredient.category];
  const m = data ? composedMacros(data, ingredient, 1) : null;
  return (
    <div
      style={{
        background: "var(--card)",
        border: "1px solid var(--line)",
        borderRadius: 10,
        padding: "14px 14px 12px",
        position: "relative",
        boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <div style={{ fontSize: 15, lineHeight: 1.3 }}>
          {ingredient.name}
          {ingredient.cantidad && (
            <span style={{ fontFamily: FUENTE_TEXTO, fontSize: 11.5, color: "var(--ink-soft)", display: "block", marginTop: 2 }}>
              {ingredient.cantidad}
            </span>
          )}
        </div>
        <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
          <IconBtn onClick={onEdit}><Pencil size={13} /></IconBtn>
          <IconBtn onClick={onDelete}><Trash2 size={13} /></IconBtn>
        </div>
      </div>
      <div
        style={{
          fontFamily: FUENTE_TEXTO,
          fontSize: 11.5,
          fontWeight: 700,
          color: meta.color,
          background: meta.bg,
          display: "inline-block",
          padding: "3px 9px",
          borderRadius: 20,
          marginTop: 10,
        }}
      >
        {ruleSummary(ingredient, idioma)}
      </div>

      {m ? (
        <div style={{ marginTop: 9 }}>
          <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 10, color: "var(--ink-soft)", marginBottom: 4 }}>
            {t(idioma, "catalogo.unaRacion", { g: m.gramos })}
          </div>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            <MacroPill label="kcal" value={fmt(m.kcal)} color="var(--rust)" bg="var(--rust-soft)" />
            <MacroPill label={t(idioma, "macro.letra.prot")} value={fmt(m.prot)} color="var(--macro-prot-texto)" bg="var(--macro-prot-suave)" />
            <MacroPill label={t(idioma, "macro.letra.grasa")} value={fmt(m.fat)} color="var(--macro-grasa-texto)" bg="var(--macro-grasa-suave)" />
            <MacroPill label={t(idioma, "macro.letra.carb")} value={fmt(m.carb)} color="var(--macro-carb-texto)" bg="var(--macro-carb-suave)" />
          </div>
        </div>
      ) : (
        <div style={{
          fontFamily: FUENTE_TEXTO, fontSize: 10.5,
          color: "var(--ink-soft)", marginTop: 9, display: "flex", alignItems: "center", gap: 4,
        }}>
          <AlertCircle size={11} /> {t(idioma, "catalogo.sinEnlazar")}
        </div>
      )}

      <FaltaAlimento data={data} plato={ingredient} idioma={idioma} />

      {extraNote && (
        <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, color: "var(--ink-soft)", marginTop: 8 }}>
          {extraNote}
        </div>
      )}
    </div>
  );
}

// La tarjeta de un grupo. De proteína: lápiz (su editor, `onEditGroup`) y papelera (`onDeleteGroup`), la etiqueta de su
// frecuencia, una línea de explicación que dice lo que hace el menú (lineaDelGrupo, logica/grupos.js; ningún grupo enseña ya
// su `distribucion`, decisión de Pablo D4) y en cada plato su número (D3: «peso 3» o, con patrón, «2 y 1»; «—» si le
// faltan). El de platos cerrados: el lápiz de sus veces (`onEditFrequency`), sin papelera (no se borra, D7) ni línea (la de la
// pantalla ya lo explica), cada plato con su %, y sin su botón «Añadir al grupo» (la pantalla tiene «Añadir plato cerrado»,
// D2): el botón solo sale con `onAddMember`.
export function BlockCard({ block, data, members, onEditMember, onDeleteMember, onAddMember, onEditFrequency, onEditGroup, onDeleteGroup, showProbabilities, idioma }) {
  const esCerrado = block.category === "cerrado";
  const semanal = !esCerrado && tienePatron(block);
  const linea = esCerrado ? null : lineaDelGrupo(block, data ? data.ingredients : members);
  const numeroDe = (m) => {
    const n = numeroDelPlato(block, m);
    if (!("semanas" in n)) return t(idioma, "catalogo.grupo.peso", { n: n.peso });
    return n.semanas ? t(idioma, "catalogo.grupo.semanas", { a: n.semanas[0], b: n.semanas[1] }) : "—";
  };
  const editar = onEditGroup || onEditFrequency;
  return (
    <div
      style={{
        gridColumn: "1 / -1",
        background: "var(--card)",
        border: "1.5px dashed var(--line)",
        borderRadius: 10,
        padding: "14px 16px",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <div style={{ fontSize: 15 }}>{nombreDeGrupo(block, idioma)}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div
            style={{
              fontFamily: FUENTE_TEXTO,
              fontSize: 11.5,
              fontWeight: 700,
              color: "var(--mustard-dark)",
              background: "var(--mustard-soft)",
              padding: "3px 9px",
              borderRadius: 20,
            }}
          >
            {semanal ? t(idioma, "catalogo.grupoSemanal") : t(idioma, "catalogo.grupoFrecuencia", { n: block.cicloFrecuencia })}
          </div>
          {editar && <IconBtn onClick={() => editar(block)}><Pencil size={11} /></IconBtn>}
          {onDeleteGroup && <IconBtn onClick={() => onDeleteGroup(block)}><Trash2 size={11} /></IconBtn>}
        </div>
      </div>
      {linea ? (
        <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--ink-soft)", margin: "8px 0 12px 0" }}>
          {t(idioma, `catalogo.grupo.linea.${linea}`, { n: block.cicloFrecuencia })}
        </div>
      ) : (
        <div style={{ height: 12 }} />
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {members.map((m) => (
          <div
            key={m.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: "var(--paper)",
              border: "1px solid var(--line)",
              borderRadius: 8,
              padding: "7px 10px",
              fontSize: 13,
            }}
          >
            <span>{m.name}</span>
            {(() => {
              const mm = data ? composedMacros(data, m, 1) : null;
              return mm ? (
                <span style={{ fontFamily: FUENTE_TEXTO, fontSize: 10.5, color: "var(--ink-soft)" }}>
                  {mm.gramos} g · {fmt(mm.kcal)} kcal
                </span>
              ) : null;
            })()}
            <FaltaAlimento data={data} plato={m} idioma={idioma} />
            {(showProbabilities || !esCerrado) && (
              <span style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, color: "var(--mustard-dark)", fontWeight: 700 }}>
                {showProbabilities ? `${m.probabilidad}%` : numeroDe(m)}
              </span>
            )}
            <IconBtn onClick={() => onEditMember(m)}><Pencil size={11} /></IconBtn>
            <IconBtn onClick={() => onDeleteMember(m)}><Trash2 size={11} /></IconBtn>
          </div>
        ))}
        {onAddMember && <button
          onClick={onAddMember}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            border: "1px dashed var(--line)",
            background: "transparent",
            borderRadius: 8,
            padding: "7px 10px",
            fontSize: 12.5,
            color: "var(--ink-soft)",
            fontFamily: FUENTE_TEXTO,
          }}
        >
          <Plus size={12} /> {t(idioma, "catalogo.anadirAlGrupo")}
        </button>}
      </div>
    </div>
  );
}

const CAMPOS_EDITOR_INGREDIENTE = [
  "id", "name", "category", "ruleType", "active", "cantidad", "composicion", "foodId", "gramos", "peso", "blockId",
  "freqCantidad", "freqPeriodo", "probabilidad", "vecesSemanas",
];

// Un número escrito en un campo del editor: entero ≥ 0 (las veces de cada semana) o número ≥ 0 (un peso); null si no lo es.
const enteroDe = (texto) => (String(texto).trim() === "" || !esNumeroDeVeces(Number(texto)) ? null : Number(texto));
const pesoDe = (texto) => {
  if (String(texto).trim() === "") return null;
  const n = Number(texto);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const textoDe = (x) => (x === undefined || x === null ? "" : String(x));

export function EditModal({ state, foods = [], blocks = [], ingredients = [], onClose, onSave, idioma }) {
  const { mode, category, blockId } = state;
  const existing = state.ingredient;
  const [name, setName] = useState(existing ? existing.name : "");
  const [ruleType, setRuleType] = useState(existing ? existing.ruleType : (blockId ? "bloque_miembro" : ["carbo", "verdura", "grasa", "desayuno", "media_manana", "merienda"].includes(category) ? "probabilidad" : "frecuencia"));
  const [freqCantidad, setFreqCantidad] = useState(existing?.freqCantidad ?? 1);
  const [freqPeriodo, setFreqPeriodo] = useState(existing?.freqPeriodo ?? "semana");
  const [probabilidad, setProbabilidad] = useState(existing?.probabilidad ?? 25);
  const [cantidad, setCantidad] = useState(existing?.cantidad ?? "");
  const [foodId, setFoodId] = useState(existing?.foodId ?? "");
  const [gramos, setGramos] = useState(existing?.gramos ?? "");
  // Cada fila de la composición se cambia y se quita por su id, así que la que llega sin él (las de «¿Qué cocino?» →
  // «Guardar como plato cerrado», ui/premium/que-cocino.jsx, y las que se guardaron así antes) recibe uno al abrir: sin
  // él, cambiar los gramos de una fila los cambiaba en todas, y quitar una las quitaba todas. Los ids inventados aquí se
  // apuntan (`idsInventados`) para que guardar sin cambiar nada un plato que se guardó así no mande nada (ver
  // `composicionAGuardar`).
  const idsInventados = useRef(null);
  if (!idsInventados.current) idsInventados.current = new Set();
  const [composicion, setComposicion] = useState(() => {
    if (!existing?.composicion) return [];
    return existing.composicion.map((c) => {
      if (c.id) return { ...c };
      const id = uid();
      idsInventados.current.add(id);
      return { ...c, id };
    });
  });

  const isBlockMember = category === "cerrado" || !!blockId;
  // Un plato de un grupo de proteína (diseño 14): su peso (grupo «X veces») o sus dos números (grupo «Distinto cada
  // semana»). Lleva siempre las dos cosas, se vean o no (un plato nuevo, peso 1 y 1 y 1, decisión de Pablo D6): así, si
  // otro aparato cambia la frecuencia del grupo a la vez, el plato sale igualmente; y uno que ya las tenía las conserva
  // (si no, se borrarían al guardar y no se recuperarían al cambiar de frecuencia).
  const grupo = blocks.find((b) => b.id === (blockId || (existing && existing.blockId))) || null;
  const esPlatoDeProteina = isBlockMember && category !== "cerrado" && !!grupo;
  const semanalGrupo = esPlatoDeProteina && tienePatron(grupo);
  const [pesoGrupo, setPesoGrupo] = useState(existing ? textoDe(existing.peso) : "1");
  const [vecesA, setVecesA] = useState(existing ? textoDe(existing.vecesSemanas && existing.vecesSemanas[0]) : "1");
  const [vecesB, setVecesB] = useState(existing ? textoDe(existing.vecesSemanas && existing.vecesSemanas[1]) : "1");
  // Con patrón, los dos números son obligatorios y el total de cada semana del grupo (con los demás platos) no pasa de 14,
  // como en el editor del grupo. Un peso vacío se puede dejar (cuenta 0); uno escrito tiene que valer.
  const numerosPlato = [enteroDe(vecesA), enteroDe(vecesB)];
  const otros = esPlatoDeProteina ? platosDelGrupo(ingredients, grupo.id).filter((p) => !existing || p.id !== existing.id).map((p) => p.vecesSemanas) : [];
  const totalesGrupo = totalesDeLaSemana([...otros, numerosPlato]);
  const avisoGrupo = !esPlatoDeProteina ? null
    : semanalGrupo && numerosPlato.some((n) => n === null) ? "grupoModal.faltanNumerosPlato"
      : semanalGrupo && (totalesGrupo[0] > TOPE_SEMANA || totalesGrupo[1] > TOPE_SEMANA) ? "grupoModal.tope"
        : !semanalGrupo && String(pesoGrupo).trim() !== "" && pesoDe(pesoGrupo) === null ? "grupoModal.pesoMal" : null;
  // Desayuno, media mañana, merienda y platos cerrados son "platos completos": se componen
  // sumando varios alimentos de la base de datos, en vez de enlazar uno solo directamente.
  const usesComposition = category === "desayuno" || category === "media_manana" || category === "merienda" || (isBlockMember && category === "cerrado");
  const selectedFood = foods.find((f) => f.id === foodId) || null;

  function addComposRow() {
    setComposicion((rows) => [...rows, { id: uid(), foodId: "", gramos: "" }]);
  }
  function updateComposRow(id, patch) {
    setComposicion((rows) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }
  function removeComposRow(id) {
    setComposicion((rows) => rows.filter((r) => r.id !== id));
  }
  const composTotal = composicion.reduce((acc, row) => {
    const f = foods.find((ff) => ff.id === row.foodId);
    if (!f || !row.gramos) return acc;
    const factor = Number(row.gramos) / 100;
    return { kcal: acc.kcal + f.kcal * factor, prot: acc.prot + f.prot * factor, fat: acc.fat + f.fat * factor, carb: acc.carb + f.carb * factor };
  }, { kcal: 0, prot: 0, fat: 0, carb: 0 });

  // Vista previa en vivo de los macros de una ración, para comprobar que los gramos cuadran
  // antes de guardar, sin tener que ir al menú a verificarlo.
  const preview = selectedFood && gramos
    ? {
        kcal: (selectedFood.kcal * Number(gramos)) / 100,
        prot: (selectedFood.prot * Number(gramos)) / 100,
        fat: (selectedFood.fat * Number(gramos)) / 100,
        carb: (selectedFood.carb * Number(gramos)) / 100,
      }
    : null;

  // Los campos que maneja este editor: los pone o los deja fuera según el tipo de ingrediente (una composición o un
  // alimento con sus gramos, una frecuencia o una probabilidad), así que el ingrediente se rehace con ellos. Lo que no
  // conoce (un campo de una versión más nueva de la app) se copia tal cual: desde R4 (S2b) se manda solo lo cambiado
  // (ui/estado/catalogo.js), y un campo que faltara aquí se borraría.
  //
  // El id: el del ingrediente que se edita o, si no lo tiene, uno nuevo. Que haya `existing` no basta: «Guardar como
  // plato cerrado» abre este editor para crear (modo "new") con el nombre y la composición ya puestos, pero sin id, y
  // sin id la operación de crearlo no se puede hacer (logica/datos-operaciones.js, opGuardarEnCatalogo).
  //
  // La composición: las filas completas, cada una con su id. Al editar, si solo se distingue de la que se abrió en los
  // ids que ha inventado este editor (mismos alimentos y gramos, en el mismo orden), se guarda la de antes tal cual:
  // guardar sin cambiar nada no crea ninguna operación (R4) y un cambio de esa composición hecho en otro aparato no se
  // pisa. Si se cambia algo, las filas se guardan ya con su id.
  function composicionAGuardar() {
    const filas = composicion.filter((c) => c.foodId && c.gramos).map((c) => ({ id: c.id, foodId: c.foodId, gramos: Number(c.gramos) }));
    const previa = mode === "edit" && Array.isArray(existing?.composicion) ? existing.composicion : null;
    const igual = (fila, antes) =>
      (idsInventados.current.has(fila.id) ? !antes.id : fila.id === antes.id) &&
      fila.foodId === antes.foodId && fila.gramos === Number(antes.gramos);
    if (previa && previa.length === filas.length && filas.every((f, i) => igual(f, previa[i] || {}))) return previa;
    return filas;
  }

  function handleSave() {
    if (!name.trim() || avisoGrupo) return;
    const ajenos = {};
    Object.keys(existing || {}).forEach((k) => {
      if (!CAMPOS_EDITOR_INGREDIENTE.includes(k)) ajenos[k] = existing[k];
    });
    const ing = {
      ...ajenos,
      id: existing && existing.id ? existing.id : uid(),
      name: name.trim(),
      category,
      ruleType: isBlockMember ? "bloque_miembro" : ruleType,
      active: true,
      cantidad: cantidad.trim() || undefined,
      ...(usesComposition
        ? { composicion: composicionAGuardar() }
        : { foodId: foodId || undefined, gramos: gramos ? Number(gramos) : undefined }),
      ...(existing?.peso !== undefined ? { peso: existing.peso } : {}),
      ...(existing?.vecesSemanas !== undefined ? { vecesSemanas: existing.vecesSemanas } : {}),
      ...(blockId ? { blockId } : existing?.blockId ? { blockId: existing.blockId } : {}),
    };
    if (esPlatoDeProteina) {
      // Lo escrito si vale; si no (un campo que no se ve), lo que tenía, y en uno nuevo, peso 1 y 1 y 1. Un peso que se ve
      // y se deja vacío es 0, lo que enseña la tarjeta («peso 0»), salvo en un plato que ya venía sin peso, que se queda sin
      // él (también cuenta 0, y así guardar sin tocar nada no manda nada). Ronda 1 de la revisión del código, S1.
      const pe = pesoDe(pesoGrupo);
      const vacioQueSeVe = !semanalGrupo && String(pesoGrupo).trim() === "";
      if (pe !== null) ing.peso = pe;
      else if (vacioQueSeVe && (!existing || existing.peso !== undefined)) ing.peso = 0;
      else if (!existing) ing.peso = 1;
      if (numerosPlato[0] !== null && numerosPlato[1] !== null) ing.vecesSemanas = numerosPlato;
      else if (!existing) ing.vecesSemanas = [1, 1];
    }
    if (!isBlockMember && ruleType === "frecuencia") {
      ing.freqCantidad = Number(freqCantidad);
      ing.freqPeriodo = freqPeriodo;
    }
    if ((!isBlockMember && ruleType === "probabilidad") || (isBlockMember && category === "cerrado")) {
      ing.probabilidad = Number(probabilidad);
    }
    onSave(ing);
  }

  const hayCambios = useHaCambiado([
    name, ruleType, freqCantidad, freqPeriodo, probabilidad, cantidad, foodId, gramos, composicion, pesoGrupo, vecesA, vecesB,
  ]);
  return (
    <ModalShell onClose={onClose} hayCambios={hayCambios} title={mode === "new" ? t(idioma, "editModal.tituloNuevo") : t(idioma, "editModal.tituloEditar")}>
      <Field label={t(idioma, "editModal.nombre")}>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          style={inputStyle}
          placeholder={t(idioma, "editModal.nombrePlaceholder")}
        />
      </Field>

      {usesComposition ? (
        <div
          style={{
            background: "var(--paper)", border: "1px solid var(--line)", borderRadius: 8,
            padding: "11px 12px", marginBottom: 12,
          }}
        >
          <div style={{
            fontFamily: FUENTE_TEXTO, fontSize: 11, fontWeight: 700,
            color: "var(--green-dark)", textTransform: "uppercase", letterSpacing: 0.5,
            marginBottom: 9, display: "flex", alignItems: "center", gap: 5,
          }}>
            <Link2 size={12} /> {t(idioma, "editModal.ingredientesDelPlato")}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 10 }}>
            {composicion.map((row) => {
              const f = foods.find((ff) => ff.id === row.foodId);
              const rowKcal = f && row.gramos ? fmt((f.kcal * Number(row.gramos)) / 100) : null;
              return (
                <div key={row.id} style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 7, padding: "8px 9px" }}>
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <select
                      value={row.foodId}
                      onChange={(e) => updateComposRow(row.id, { foodId: e.target.value })}
                      style={{ ...inputStyle, flex: 1, minWidth: 0 }}
                    >
                      <option value="">{t(idioma, "editModal.elegirAlimento")}</option>
                      {foods.map((ff) => (
                        <option key={ff.id} value={ff.id}>{ff.name}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={row.gramos}
                      onChange={(e) => updateComposRow(row.id, { gramos: e.target.value })}
                      placeholder="g"
                      style={{ ...inputStyle, width: 62, flexShrink: 0 }}
                    />
                    <IconBtn onClick={() => removeComposRow(row.id)}><Trash2 size={12} /></IconBtn>
                  </div>
                  {row.foodId && !f && (
                    <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, color: "var(--rust)", marginTop: 5 }}>
                      {t(idioma, "plato.faltaAlimentoAyuda")}
                    </div>
                  )}
                  {rowKcal !== null && (
                    <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 10.5, color: "var(--ink-soft)", marginTop: 5 }}>
                      {rowKcal} kcal
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <button
            onClick={addComposRow}
            style={{
              display: "flex", alignItems: "center", gap: 6, border: "1px dashed var(--line)",
              background: "transparent", borderRadius: 7, padding: "7px 10px", fontSize: 12.5,
              color: "var(--ink-soft)", fontFamily: FUENTE_TEXTO, marginBottom: 10,
            }}
          >
            <Plus size={12} /> {t(idioma, "editModal.anadirIngrediente")}
          </button>

          {composicion.length > 0 ? (
            <div style={{ display: "flex", gap: 5, flexWrap: "wrap", borderTop: "1px solid var(--line)", paddingTop: 9 }}>
              <span style={{ fontFamily: FUENTE_TEXTO, fontSize: 10.5, color: "var(--ink-soft)", alignSelf: "center", marginRight: 2 }}>
                {t(idioma, "editModal.totalDelPlato")}
              </span>
              <MacroPill label="kcal" value={fmt(composTotal.kcal)} color="var(--rust)" bg="var(--rust-soft)" />
              <MacroPill label={t(idioma, "macro.letra.prot")} value={`${fmt(composTotal.prot)} g`} color="var(--macro-prot-texto)" bg="var(--macro-prot-suave)" />
              <MacroPill label={t(idioma, "macro.letra.grasa")} value={`${fmt(composTotal.fat)} g`} color="var(--macro-grasa-texto)" bg="var(--macro-grasa-suave)" />
              <MacroPill label={t(idioma, "macro.letra.carb")} value={`${fmt(composTotal.carb)} g`} color="var(--macro-carb-texto)" bg="var(--macro-carb-suave)" />
            </div>
          ) : (
            <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, color: "var(--ink-soft)" }}>
              {t(idioma, "editModal.anadeIngrediente")}
            </div>
          )}
        </div>
      ) : (
        <div
          style={{
            background: "var(--paper)", border: "1px solid var(--line)", borderRadius: 8,
            padding: "11px 12px", marginBottom: 12,
          }}
        >
          <div style={{
            fontFamily: FUENTE_TEXTO, fontSize: 11, fontWeight: 700,
            color: "var(--green-dark)", textTransform: "uppercase", letterSpacing: 0.5,
            marginBottom: 8, display: "flex", alignItems: "center", gap: 5,
          }}>
            <Link2 size={12} /> {t(idioma, "editModal.datosNutricionales")}
          </div>

          <Field label={t(idioma, "editModal.alimentoBaseDatos")}>
            <select value={foodId} onChange={(e) => setFoodId(e.target.value)} style={inputStyle}>
              <option value="">{t(idioma, "editModal.sinEnlazar")}</option>
              {foods.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </Field>

          <Field label={t(idioma, "editModal.gramosPorRacion")}>
            <input
              type="number"
              min={0}
              value={gramos}
              onChange={(e) => setGramos(e.target.value)}
              style={inputStyle}
              placeholder={t(idioma, "editModal.gramosPlaceholder")}
            />
          </Field>

          {preview ? (
            <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 2 }}>
              <MacroPill label="kcal" value={fmt(preview.kcal)} color="var(--rust)" bg="var(--rust-soft)" />
              <MacroPill label={t(idioma, "macro.letra.prot")} value={`${fmt(preview.prot)} g`} color="var(--macro-prot-texto)" bg="var(--macro-prot-suave)" />
              <MacroPill label={t(idioma, "macro.letra.grasa")} value={`${fmt(preview.fat)} g`} color="var(--macro-grasa-texto)" bg="var(--macro-grasa-suave)" />
              <MacroPill label={t(idioma, "macro.letra.carb")} value={`${fmt(preview.carb)} g`} color="var(--macro-carb-texto)" bg="var(--macro-carb-suave)" />
            </div>
          ) : (
            <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, color: "var(--ink-soft)" }}>
              {t(idioma, "editModal.enlazaAlimento")}
            </div>
          )}
        </div>
      )}

      <Field label={t(idioma, "editModal.notaCantidad")}>
        <input
          value={cantidad}
          onChange={(e) => setCantidad(e.target.value)}
          style={inputStyle}
          placeholder={t(idioma, "editModal.notaCantidadPlaceholder")}
        />
      </Field>

      {!isBlockMember && category === "proteina" && (
        <Field label={t(idioma, "editModal.tipoDeRegla")}>
          <select value={ruleType} onChange={(e) => setRuleType(e.target.value)} style={inputStyle}>
            <option value="frecuencia">{t(idioma, "editModal.frecuenciaFija")}</option>
            <option value="base">{t(idioma, "editModal.baseDelMenuOpcion")}</option>
          </select>
        </Field>
      )}

      {!isBlockMember && ruleType === "frecuencia" && (
        <Field label={t(idioma, "editModal.frecuencia")}>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              type="number"
              min={1}
              value={freqCantidad}
              onChange={(e) => setFreqCantidad(e.target.value)}
              style={{ ...inputStyle, width: 70 }}
            />
            <select value={freqPeriodo} onChange={(e) => setFreqPeriodo(e.target.value)} style={{ ...inputStyle, flex: 1 }}>
              <option value="semana">{t(idioma, "catalogo.porSemana")}</option>
              <option value="ciclo">{t(idioma, "catalogo.cada2Semanas")}</option>
            </select>
          </div>
        </Field>
      )}

      {!isBlockMember && ruleType === "probabilidad" && (
        <Field label={t(idioma, "editModal.probabilidadPct")}>
          <input
            type="number"
            min={0}
            max={100}
            value={probabilidad}
            onChange={(e) => setProbabilidad(e.target.value)}
            style={inputStyle}
          />
        </Field>
      )}

      {esPlatoDeProteina && !semanalGrupo && (
        <Field label={t(idioma, "editModal.pesoEnGrupo")}>
          <input type="number" min={0} value={pesoGrupo} onChange={(e) => setPesoGrupo(e.target.value)} style={inputStyle} />
          <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, color: "var(--ink-soft)", marginTop: 5 }}>
            {lineaDeVeces(grupo.cicloFrecuencia, idioma)}
          </div>
        </Field>
      )}

      {semanalGrupo && (
        <div style={{ display: "flex", gap: 10 }}>
          <div style={{ flex: 1 }}>
            <Field label={t(idioma, "editModal.vecesUnaSemana")}>
              <input type="number" min={0} max={TOPE_SEMANA} value={vecesA} onChange={(e) => setVecesA(e.target.value)} style={inputStyle} />
            </Field>
          </div>
          <div style={{ flex: 1 }}>
            <Field label={t(idioma, "editModal.vecesLaOtra")}>
              <input type="number" min={0} max={TOPE_SEMANA} value={vecesB} onChange={(e) => setVecesB(e.target.value)} style={inputStyle} />
            </Field>
          </div>
        </div>
      )}
      {semanalGrupo && (
        <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, color: "var(--ink-soft)", margin: "-4px 0 8px" }}>{t(idioma, "catalogo.grupo.linea.semanal")}</p>
      )}
      {avisoGrupo && (
        <p role="alert" style={{ fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--rust)", margin: "0 0 8px" }}>
          {t(idioma, avisoGrupo, { n: TOPE_SEMANA })}
        </p>
      )}

      {isBlockMember && category === "cerrado" && (
        <Field label={t(idioma, "editModal.probabilidadDentroGrupo")}>
          <input
            type="number"
            min={0}
            max={100}
            value={probabilidad}
            onChange={(e) => setProbabilidad(e.target.value)}
            style={inputStyle}
          />
        </Field>
      )}

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20 }}>
        <ModalBtn onClick={onClose} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
        <ModalBtn onClick={handleSave} variant="solid" disabled={!!avisoGrupo}>{t(idioma, "common.guardar")}</ModalBtn>
      </div>
    </ModalShell>
  );
}

export function ConfirmModal({ ingredient, onCancel, onConfirm, idioma }) {
  return (
    <ModalShell onClose={onCancel} title={t(idioma, "confirmModal.titulo")}>
      <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, color: "var(--ink)" }}>
        {t(idioma, "confirmModal.textoPre")}<strong>{ingredient.name}</strong>{t(idioma, "confirmModal.textoPost")}
      </p>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20 }}>
        <ModalBtn onClick={onCancel} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
        <ModalBtn onClick={onConfirm} variant="danger">{t(idioma, "confirmModal.titulo")}</ModalBtn>
      </div>
    </ModalShell>
  );
}

export function FrequencyModal({ block, onClose, onSave, idioma }) {
  const [value, setValue] = useState(block.cicloFrecuencia);
  return (
    <ModalShell onClose={onClose} hayCambios={String(value) !== String(block.cicloFrecuencia)} title={t(idioma, "frequencyModal.titulo", { nombre: nombreDeGrupo(block, idioma) })}>
      <Field label={t(idioma, "frequencyModal.vecesCada2Semanas")}>
        <input
          type="number"
          min={1}
          max={28}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          style={inputStyle}
        />
      </Field>
      <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--ink-soft)", marginTop: -4 }}>
        {t(idioma, "frequencyModal.ejemplo")}
      </p>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20 }}>
        <ModalBtn onClick={onClose} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
        <ModalBtn onClick={() => onSave(Number(value) || 1)} variant="solid">{t(idioma, "common.guardar")}</ModalBtn>
      </div>
    </ModalShell>
  );
}
