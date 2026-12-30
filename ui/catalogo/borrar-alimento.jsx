// ---------- ui/catalogo/borrar-alimento.jsx ----------
// El aviso de borrar un alimento del catálogo. Si está en la composición de algún plato (un desayuno, una media mañana, una merienda o un
// plato cerrado), pregunta qué se hace con ellos (decisión de Pablo, dic-2026): quitarlo, o cambiarlo por otro con los gramos que dan las
// mismas calorías. Sin preguntar, el plato se quedaba sin esa parte y nadie lo decía (platosConAlimento, logica/macros.js).
import React, { useState } from "react";
import { platosConAlimento, platoSinAlimento } from "macros";
import { t } from "i18n";
import { ModalShell, ModalBtn } from "../comun/modal.jsx";
import { ElegirAlimento } from "../comun/elegir-alimento.jsx";
import { useAtras } from "../comun/atras.js";
import { FUENTE_TEXTO } from "../estilos.js";

const parrafo = { fontFamily: FUENTE_TEXTO, fontSize: 13.5, color: "var(--ink)", margin: 0, lineHeight: 1.45 };
const botones = { display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18, flexWrap: "wrap" };
const nombres = (lista) => lista.map((x) => x.name).join(", ");

function Aviso({ children }) {
  return (
    <div
      style={{
        background: "var(--rust-soft)", borderLeft: "3px solid var(--rust)", borderRadius: 4,
        padding: "10px 12px", marginTop: 12, fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--rust)",
      }}
    >
      {children}
    </div>
  );
}

// Lo que queda al cambiarlo por `nuevo`: los gramos de antes y los de ahora, en cada plato que lo lleva.
function ResumenCambio({ data, food, nuevo, platos, idioma }) {
  const cambios = platos.flatMap(({ plato }) => {
    const despues = platoSinAlimento(data, plato, food.id, nuevo.id).composicion;
    return plato.composicion
      .map((fila, i) => ({ clave: `${plato.id}:${i}`, foodId: fila.foodId, plato: plato.name, antes: fila.gramos, despues: despues[i].gramos }))
      .filter((c) => c.foodId === food.id);
  });
  const conKcal = [food, nuevo].every((f) => Number(f.kcal) > 0);
  return (
    <>
      <p style={parrafo}>{t(idioma, conKcal ? "confirmFoodDelete.cambio" : "confirmFoodDelete.cambioSinKcal", { antes: food.name, despues: nuevo.name })}</p>
      <ul style={{ ...parrafo, fontSize: 13, margin: "10px 0 0", paddingLeft: 18 }}>
        {cambios.map((c) => <li key={c.clave}>{t(idioma, "confirmFoodDelete.cambioPlato", { plato: c.plato, antes: c.antes, despues: c.despues })}</li>)}
      </ul>
    </>
  );
}

// Está en algún plato: qué se hace con ellos. Donde es lo único que hay no se puede quitar (el plato se quedaría vacío).
function EnPlatos({ data, food, platos, avisoEnlazados, onCancel, onQuitar, onCambiar, idioma }) {
  const [eligiendo, setEligiendo] = useState(false);
  const [nuevo, setNuevo] = useState(null);
  const elegirOtro = () => { setNuevo(null); setEligiendo(true); };
  useAtras(elegirOtro, { activo: !!nuevo });
  const unicos = platos.filter((p) => p.unico).map((p) => p.plato);
  if (eligiendo) {
    return (
      <ElegirAlimento
        data={data} foodId={food.id} nombre={food.name} idioma={idioma}
        onElegir={(f) => { setNuevo(f); setEligiendo(false); }} onVolver={() => setEligiendo(false)}
      />
    );
  }
  if (nuevo) {
    return (
      <>
        <ResumenCambio data={data} food={food} nuevo={nuevo} platos={platos} idioma={idioma} />
        {avisoEnlazados}
        <div style={botones}>
          <ModalBtn onClick={elegirOtro} variant="ghost">{t(idioma, "cambieAlgo.volver")}</ModalBtn>
          <ModalBtn onClick={() => onCambiar(nuevo.id)} variant="danger">{t(idioma, "confirmFoodDelete.cambioConfirmar")}</ModalBtn>
        </div>
      </>
    );
  }
  return (
    <>
      <p style={{ ...parrafo, marginBottom: 6 }}><strong>{food.name}</strong></p>
      <p style={parrafo}>{t(idioma, "confirmFoodDelete.enPlatos", { lista: nombres(platos.map((p) => p.plato)) })}</p>
      {unicos.length > 0 && <Aviso>{t(idioma, "confirmFoodDelete.unico", { lista: nombres(unicos) })}</Aviso>}
      {avisoEnlazados}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 18 }}>
        {unicos.length === 0 && <ModalBtn onClick={onQuitar} variant="danger">{t(idioma, "confirmFoodDelete.quitarDePlatos")}</ModalBtn>}
        <ModalBtn onClick={() => setEligiendo(true)} variant="solid">{t(idioma, "confirmFoodDelete.cambiarPorOtro")}</ModalBtn>
        <ModalBtn onClick={onCancel} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
      </div>
    </>
  );
}

// `onConfirm(platos)`: sin nada, borrarlo sin más; con `{ por }`, lo que se hace con los platos que lo llevan (ui/estado/catalogo.js).
export function ConfirmFoodDeleteModal({ data, food, onCancel, onConfirm, idioma }) {
  const platos = platosConAlimento(data, food.id);
  // Los ingredientes de un solo alimento enlazado («Pollo» → pechuga de pollo): se quedan sin enlazar, como siempre.
  const enlazados = data.ingredients.filter((i) => i.foodId === food.id);
  const avisoEnlazados = enlazados.length > 0 && (
    <Aviso>{t(idioma, "confirmFoodDelete.enlazado", { n: enlazados.length, plural: enlazados.length > 1 ? "s" : "", lista: nombres(enlazados) })}</Aviso>
  );
  return (
    <ModalShell onClose={onCancel} hayCambios={false} title={t(idioma, "confirmFoodDelete.titulo")}>
      {platos.length === 0 && (
        <p style={{ ...parrafo, lineHeight: undefined }}>
          {t(idioma, "confirmFoodDelete.textoPre")}<strong>{food.name}</strong>{t(idioma, "confirmFoodDelete.textoPost")}
        </p>
      )}
      {platos.length > 0 && (
        <EnPlatos
          data={data} food={food} platos={platos} avisoEnlazados={avisoEnlazados} idioma={idioma}
          onCancel={onCancel} onQuitar={() => onConfirm({ por: null })} onCambiar={(por) => onConfirm({ por })}
        />
      )}
      {platos.length === 0 && avisoEnlazados}
      {platos.length === 0 && (
        <div style={botones}>
          <ModalBtn onClick={onCancel} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
          <ModalBtn onClick={() => onConfirm()} variant="danger">{t(idioma, "confirmFoodDelete.titulo")}</ModalBtn>
        </div>
      )}
    </ModalShell>
  );
}
