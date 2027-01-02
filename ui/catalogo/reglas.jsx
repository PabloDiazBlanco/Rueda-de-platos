// ---------- ui/catalogo/reglas.jsx ----------
// Combinaciones (boceto 45): qué platos salen juntos siempre, bastante, menos o nunca. El nivel se cambia en la propia tarjeta y se guarda al momento; qué
// platos la forman, en una hoja. Lo que hace cada nivel: `RULE_LEVELS` y `ruleModifier` (logica/seleccion.js).
import React, { useState } from "react";
import { Plus, X } from "lucide-react";
import { RULE_LEVELS } from "seleccion";
import { uid } from "comun";
import { t } from "i18n";
import { ModalShell, ModalBtn } from "../comun/modal.jsx";
import { HojaInferior } from "../comun/hoja.jsx";
import { FilaElegible, Grupo } from "../comun/filas.jsx";
import { BotonPrincipal, BotonSecundario } from "../comun/botones.jsx";
import { CATEGORY_META } from "../comun/categorias.js";
import { useHaCambiado } from "../comun/a-medias.js";
import { localeDe } from "../comun/numeros.js";
import { FUENTE_TEXTO } from "../estilos.js";
import { DibujoPlato } from "./dibujos.jsx";
import { BASTANTE } from "./tema.js";
import { Arriba, Guardado, Opciones, Pagina, Tarjeta } from "./piezas.jsx";

// Lo que puede ir en una combinación: proteínas (también las de un grupo), hidratos, verduras, grasas y los especiales. Los platos cerrados, los
// desayunos y las meriendas quedan fuera porque no se combinan con nada.
const CARPETAS = ["proteina", "carbo", "verdura", "grasa", "especial"];
const MINIMO = 2;
const MAXIMO = 4;
const NIVELES = Object.keys(RULE_LEVELS); // de «nula» a «maxima»

// Un verde más claro para «Bastante» que para «Siempre», mostaza para «Menos» y óxido para «Nunca».
const COLORES = {
  nula: { fondo: "var(--rust)", letra: "#fff" }, baja: { fondo: "var(--mustard)", letra: "var(--ink)" },
  alta: { fondo: BASTANTE, letra: "var(--ink)" }, maxima: { fondo: "var(--green)", letra: "#fff" },
};
const QUE_HACE = { nula: "ruleEditModal.explicacionNula", baja: "ruleEditModal.explicacionBaja", alta: "ruleEditModal.explicacionAlta", maxima: "ruleEditModal.explicacionMaxima" };
const colorDe = (nivel) => COLORES[nivel] || COLORES.alta;
const opcionesDeNivel = (idioma) => NIVELES.map((nivel) => [nivel, t(idioma, "ruleLevel." + nivel)]);

const platoDe = (ingredients, id) => ingredients.find((i) => i.id === id) || null;
// También lo usa el detalle de una comida (ui/menu/detalle-comida.jsx), para nombrar la combinación.
export const ruleItemLabel = (ingredients, id, idioma) => { const plato = platoDe(ingredients, id); return plato ? plato.name : t(idioma, "rulesView.alimentoEliminado"); };
// «Pollo, arroz y ensalada», con la «y» de cada idioma («e» delante de una i). Donde el navegador no sepa hacerlo, con comas.
export function enLista(nombres, idioma) {
  try {
    return new Intl.ListFormat(localeDe(idioma), { type: "conjunction" }).format(nombres);
  } catch (e) {
    return nombres.join(", ");
  }
}
const nombresDe = (ingredients, ids, idioma) => enLista(ids.map((id) => ruleItemLabel(ingredients, id, idioma)), idioma);

// Los platos en círculos, unidos por un + o, si no van nunca juntos, por una ×.
function Unidos({ ids, data, nivel }) {
  const color = colorDe(nivel);
  const Signo = nivel === "nula" ? X : Plus;
  return (
    <span aria-hidden="true" style={{ display: "flex", justifyContent: "center", padding: "4px 0 8px" }}>
      {ids.map((id, i) => (
        <span key={id + i} style={{ position: "relative", marginLeft: i ? -2 : 0 }}>
          <span style={{ display: "grid", placeItems: "center", width: 62, height: 62, borderRadius: "50%", background: "var(--paper)", border: "4px solid #fff", boxShadow: "0 1px 5px rgba(0,0,0,0.13)" }}>
            <DibujoPlato data={data} plato={platoDe(data.ingredients, id) || {}} tamano={40} />
          </span>
          {i > 0 && (
            <span style={{ position: "absolute", left: -12, top: 19, zIndex: 1, display: "grid", placeItems: "center", width: 24, height: 24, borderRadius: "50%", background: color.fondo, color: color.letra }}>
              <Signo size={13} strokeWidth={3.5} />
            </span>
          )}
        </span>
      ))}
    </span>
  );
}

export function RulesView({ data, catalogo, idioma }) {
  const rules = data.rules || [];
  const [ultima, setUltima] = useState(null); // `{ id, antes }`: la última que se ha cambiado aquí, para poder deshacerlo
  function ponerNivel(rule, level) {
    catalogo.upsertRule({ ...rule, level });
    setUltima({ id: rule.id, antes: rule.level });
  }
  const guardadoDe = (rule) => ({
    cambios: 1,
    deshacer: () => { catalogo.upsertRule({ ...rule, level: ultima.antes }); setUltima(null); },
  });
  return (
    <Pagina>
      <Arriba texto={t(idioma, "platos.sub.combos")} boton={t(idioma, "platos.nueva")} onAnadir={() => catalogo.setEditingRule({ mode: "new" })} />
      {rules.length === 0 && <Tarjeta><p style={{ margin: "14px 0", fontSize: 13.5, lineHeight: 1.5, color: "var(--ink-soft)" }}>{t(idioma, "rulesView.sinReglas")}</p></Tarjeta>}
      {rules.map((rule) => {
        const nombres = nombresDe(data.ingredients, rule.itemIds, idioma);
        return (
          <Tarjeta key={rule.id} style={{ padding: "12px 14px 14px" }}>
            <button type="button" onClick={() => catalogo.setEditingRule({ mode: "edit", rule })} style={{ display: "block", width: "100%", padding: "0 0 10px", border: "none", background: "none", font: "inherit", color: "inherit", textAlign: "center" }}>
              <Unidos ids={rule.itemIds} data={data} nivel={rule.level} />
              <span style={{ fontSize: 15.5, lineHeight: 1.35, overflowWrap: "anywhere" }}>{nombres}</span>
              <span style={{ marginLeft: 7, fontSize: 13, fontWeight: 700, color: "var(--green)" }}>{t(idioma, "platos.cambiar")}</span>
            </button>
            <Opciones etiqueta={nombres} opciones={opcionesDeNivel(idioma)} valor={rule.level} onCambio={(level) => ponerNivel(rule, level)} colorDe={colorDe} />
            {ultima && ultima.id === rule.id && <div style={{ marginBottom: -12 }}><Guardado guardado={guardadoDe(rule)} idioma={idioma} /></div>}
          </Tarjeta>
        );
      })}
      {rules.length > 0 && <p style={{ margin: "6px 10px 14px", fontSize: 13.5, lineHeight: 1.5, textAlign: "center", color: "var(--ink-soft)" }}>{t(idioma, "platos.combos.libre")}</p>}
    </Pagina>
  );
}

// Crear una combinación o cambiar qué platos la forman. Se marcan en la lista, de dos a cuatro, y arriba se ve cómo queda. Un plato que ya no existe sale el
// primero, para poder quitarlo.
export function RuleEditModal({ state, data, onClose, onSave, onQuitar, idioma }) {
  const { ingredients } = data;
  const existing = state.rule;
  const [ids, setIds] = useState(existing ? existing.itemIds : []);
  const [level, setLevel] = useState(existing ? existing.level : "alta");
  const hayCambios = useHaCambiado([ids, level]);
  const vale = ids.length >= MINIMO && ids.length <= MAXIMO;
  const lleno = ids.length >= MAXIMO;
  const tocar = (id) => setIds((antes) => (antes.includes(id) ? antes.filter((x) => x !== id) : lleno ? antes : [...antes, id]));
  const perdidos = (existing ? existing.itemIds : []).filter((id) => !platoDe(ingredients, id));
  const fila = (id, icono) => <FilaElegible key={id} icono={icono} titulo={ruleItemLabel(ingredients, id, idioma)} elegida={ids.includes(id)} onClick={() => tocar(id)} />;
  // Lo que la hoja no conoce (un campo de una versión más nueva de la app) se queda como estaba.
  const guardar = () => onSave({ ...(existing || {}), id: existing ? existing.id : uid(), itemIds: ids, level });
  return (
    <HojaInferior
      titulo={t(idioma, existing ? "ruleEditModal.editarTitulo" : "ruleEditModal.nuevaTitulo")} onCerrar={onClose} hayCambios={hayCambios} idioma={idioma}
      pie={
        <>
          <Opciones etiqueta={t(idioma, "ruleEditModal.nivelAfinidad")} opciones={opcionesDeNivel(idioma)} valor={level} onCambio={setLevel} colorDe={colorDe} />
          <p style={{ margin: "7px 2px 10px", fontFamily: FUENTE_TEXTO, fontSize: 12.5, lineHeight: 1.4, color: "var(--ink-soft)" }}>{t(idioma, QUE_HACE[level])}</p>
          <div style={{ display: "flex", gap: 10 }}>
            {onQuitar
              ? <BotonSecundario relleno peligro onClick={onQuitar} style={{ flex: "1 1 30%" }}>{t(idioma, "platos.quitar")}</BotonSecundario>
              : <BotonSecundario relleno onClick={onClose} style={{ flex: "1 1 30%" }}>{t(idioma, "common.cancelar")}</BotonSecundario>}
            <BotonPrincipal onClick={guardar} disabled={!vale} style={{ flex: "2 1 60%" }}>{t(idioma, "platos.listo")}</BotonPrincipal>
          </div>
        </>
      }
    >
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, lineHeight: 1.45, textAlign: "center" }}>
        {ids.length > 0 && <Unidos ids={ids} data={data} nivel={level} />}
        <p role="status" style={{ margin: "0 0 12px", color: "var(--ink-soft)" }}>{t(idioma, lleno ? "platos.combos.lleno" : "platos.combos.elige")}</p>
      </div>
      {perdidos.length > 0 && <Grupo>{perdidos.map((id) => fila(id))}</Grupo>}
      {CARPETAS.map((categoria) => {
        const platos = ingredients.filter((i) => i.category === categoria);
        return platos.length > 0 && (
          <Grupo key={categoria} rotulo={t(idioma, CATEGORY_META[categoria].labelKey)}>{platos.map((plato) => fila(plato.id, <DibujoPlato data={data} plato={plato} tamano={30} />))}</Grupo>
        );
      })}
    </HojaInferior>
  );
}

export function ConfirmRuleDeleteModal({ rule, ingredients, onCancel, onConfirm, idioma }) {
  return (
    <ModalShell onClose={onCancel} title={t(idioma, "confirmRuleDelete.titulo")}>
      <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, color: "var(--ink)", margin: 0 }}>
        {t(idioma, "confirmRuleDelete.textoPre")}<strong>{nombresDe(ingredients, rule.itemIds, idioma)}</strong>{t(idioma, "confirmRuleDelete.textoPost")}
      </p>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
        <ModalBtn onClick={onCancel} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
        <ModalBtn onClick={onConfirm} variant="danger">{t(idioma, "confirmRuleDelete.titulo")}</ModalBtn>
      </div>
    </ModalShell>
  );
}
