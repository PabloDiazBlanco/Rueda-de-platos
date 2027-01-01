// ---------- ui/menu/cambie-algo.jsx ----------
// «Cambié algo» (B1 + B3, 25-oct-2026): dentro del detalle de una comida del Menú completo, la lista de lo
// que lleva (cada alimento con sus gramos) para decir qué se comió de verdad. Cada línea tiene «Cambiar»
// (abre el catálogo propio, primero la misma carpeta y después el resto) y «No lo comí». Al cambiar se
// propone la cantidad con las mismas kcal, editable. Abajo, las kcal del menú frente a las comidas, y
// «Guardar como hecha», que marca la comida como hecha con esos cambios (y la despensa descuenta lo
// comido de verdad). Debajo de la lista, «+ Comí algo más» apunta lo que no estaba en la comida, con sus gramos: suma siempre y no
// ajusta nada (logica/comida-real.js, «Lo comido de más»). Toda la lógica está en logica/comida-real.js; aquí solo se pinta y se elige.
import React, { useState } from "react";
import { ArrowRight, Plus, Undo2 } from "lucide-react";
import { getFood, filasSinAlimento, fmt } from "macros";
import { t } from "i18n";
import { mealComponents } from "comida-calculo";
import { comidaReal, cambiosEnSuSitio, propuestaGramos } from "comida-real";
import { inputStyle, ModalBtn } from "../comun/modal.jsx";
import { useHaCambiado } from "../comun/a-medias.js";
import { useAtras } from "../comun/atras.js";
import { ElegirAlimento } from "../comun/elegir-alimento.jsx";
import { emojiDe } from "../despensa/piezas.jsx";
import { FUENTE_TEXTO } from "../estilos.js";

const botonLinea = {
  fontFamily: FUENTE_TEXTO, fontSize: 12, fontWeight: 700, padding: "6px 10px", minHeight: 32, borderRadius: 7,
  border: "1px solid var(--line)", background: "var(--card)", color: "var(--green-dark)", cursor: "pointer",
  display: "inline-flex", alignItems: "center", gap: 4,
};

// Lo que se elige cuando no es el sustituto de una línea. Ninguna clave de línea es así.
const ALGO_MAS = "+";

// Un alimento de más: «Plátano», sus gramos y «Quitar». Si ya no está en el catálogo no se sabe cuánto suma: se dice, y al guardar se va.
function ComidoDeMas({ food, gramos, onGramos, onQuitar, idioma }) {
  const nombre = food ? food.name : t(idioma, "cambieAlgo.masBorrado");
  return (
    <div style={{ paddingBottom: 10, borderBottom: "1px solid var(--line)", fontFamily: FUENTE_TEXTO }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: 17, flexShrink: 0 }}>{food ? emojiDe(food) : "❔"}</span>
        <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, color: food ? "var(--ink)" : "var(--rust)" }}>
          {nombre}
          {food && <span style={{ fontSize: 11, fontWeight: 700, color: "var(--green-dark)" }}> · {t(idioma, "cambieAlgo.masDeMas")}</span>}
        </span>
        {food && (
          <>
            <input
              type="number"
              inputMode="numeric"
              min="0"
              value={gramos}
              onChange={(e) => onGramos(e.target.value === "" ? "" : Math.max(0, Number(e.target.value)))}
              aria-label={t(idioma, "cambieAlgo.gramosDe", { nombre })}
              style={{ ...inputStyle, width: 72, textAlign: "center", padding: "6px 4px", fontSize: 16, flexShrink: 0 }}
            />
            <span style={{ fontSize: 12, color: "var(--ink-soft)", flexShrink: 0 }}>g</span>
          </>
        )}
      </div>
      <button onClick={onQuitar} aria-label={food && t(idioma, "cambieAlgo.masQuitarNombre", { nombre })} style={{ ...botonLinea, color: "var(--rust)", marginTop: 8 }}>
        {t(idioma, "cambieAlgo.masQuitar")}
      </button>
    </div>
  );
}

// `marca`: lo ya guardado de esta comida hoy (o null), para volver a abrirla como se dejó. `onGuardar(cambios, extras)`.
export function CambieAlgo({ data, meal, marca, onGuardar, onCancelar, idioma }) {
  const [cambios, setCambios] = useState(() => cambiosEnSuSitio(data, meal, marca && marca.cambios).cambios);
  const [extras, setExtras] = useState(() => (marca && marca.extras) || []);
  const [eligiendo, setEligiendo] = useState(null); // clave de la línea que se está cambiando, o ALGO_MAS
  // «Atrás» vuelve al detalle de la comida, como «Cancelar»; mientras se elige un alimento, a esta lista (lo hace `ElegirAlimento`).
  useAtras(onCancelar, { hayCambios: useHaCambiado([cambios, extras]) });
  const real = comidaReal(data, meal, cambios, extras);
  const falta = mealComponents(data, meal).some((c) => filasSinAlimento(data, c.ingredient) > 0);

  function poner(clave, valor) {
    setCambios((c) => {
      const nuevo = { ...c };
      if (valor) nuevo[clave] = valor;
      else delete nuevo[clave];
      return nuevo;
    });
  }

  // ---------- Elegir lo comido de más ----------
  // No sustituye a nada, así que no hay kcal que igualar: `propuestaGramos` da la cantidad de partida de su carpeta.
  if (eligiendo === ALGO_MAS) {
    return (
      <ElegirAlimento
        data={data}
        titulo={t(idioma, "cambieAlgo.masTitulo")}
        tituloLista={t(idioma, "cambieAlgo.masLista")}
        onElegir={(f) => { setExtras((e) => [...e, { foodId: f.id, gramos: propuestaGramos(data, {}, f.id) }]); setEligiendo(null); }}
        onVolver={() => setEligiendo(null)}
        idioma={idioma}
      />
    );
  }

  // ---------- Elegir el sustituto ----------
  if (eligiendo) {
    const linea = real.lineas.find((l) => l.clave === eligiendo);
    return (
      <ElegirAlimento
        data={data}
        foodId={linea.foodId}
        nombre={linea.nombre}
        onElegir={(f) => { poner(eligiendo, { foodId: f.id, gramos: propuestaGramos(data, linea, f.id) }); setEligiendo(null); }}
        onVolver={() => setEligiendo(null)}
        idioma={idioma}
      />
    );
  }

  // ---------- Las líneas de la comida ----------
  return (
    <div>
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: 700, color: "var(--green-dark)", marginBottom: 2 }}>{t(idioma, "cambieAlgo.titulo")}</div>
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11.5, color: "var(--ink-soft)", marginBottom: 12, lineHeight: 1.45 }}>{t(idioma, "cambieAlgo.ayuda")}</div>

      {!real.lineas.length && (
        <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 12.5, color: "var(--ink-soft)", marginBottom: 12 }}>{t(idioma, "cambieAlgo.sinLineas")}</div>
      )}

      {falta && (
        <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--rust)", marginBottom: 10 }}>{t(idioma, "plato.faltaAlimento")}</div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {real.lineas.map((l) => {
          const original = getFood(data, l.foodId);
          const nuevo = l.cambio && l.cambio.foodId ? getFood(data, l.cambio.foodId) : null;
          const omitido = !!(l.cambio && l.cambio.omitido);
          return (
            <div key={l.clave} style={{ paddingBottom: 10, borderBottom: "1px solid var(--line)", fontFamily: FUENTE_TEXTO }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 17, flexShrink: 0, opacity: omitido || nuevo ? 0.5 : 1 }}>{original ? emojiDe(original) : "🥗"}</span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, color: "var(--ink)", textDecoration: omitido || nuevo ? "line-through" : "none", opacity: omitido || nuevo ? 0.6 : 1 }}>
                  {l.nombre}
                  {l.gramos > 0 && <span style={{ fontSize: 11, color: "var(--ink-soft)" }}> · {Math.round(l.gramos)} g</span>}
                </span>
              </div>

              {nuevo && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6, paddingLeft: 4 }}>
                  <ArrowRight size={14} color="var(--green)" style={{ flexShrink: 0 }} />
                  <span style={{ fontSize: 17, flexShrink: 0 }}>{emojiDe(nuevo)}</span>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, color: "var(--ink)" }}>{nuevo.name}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={l.cambio.gramos}
                    onChange={(e) => poner(l.clave, { foodId: l.cambio.foodId, gramos: e.target.value === "" ? "" : Math.max(0, Number(e.target.value)) })}
                    aria-label={t(idioma, "cambieAlgo.gramosDe", { nombre: nuevo.name })}
                    style={{ ...inputStyle, width: 72, textAlign: "center", padding: "6px 4px", fontSize: 16, flexShrink: 0 }}
                  />
                  <span style={{ fontSize: 12, color: "var(--ink-soft)", flexShrink: 0 }}>g</span>
                </div>
              )}

              <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                {!omitido && (
                  <button onClick={() => setEligiendo(l.clave)} style={botonLinea}>
                    {t(idioma, nuevo ? "cambieAlgo.cambiarOtro" : "cambieAlgo.cambiar")}
                  </button>
                )}
                {!nuevo && (
                  <button onClick={() => poner(l.clave, omitido ? null : { omitido: true })} style={{ ...botonLinea, color: omitido ? "var(--green-dark)" : "var(--rust)" }}>
                    {t(idioma, omitido ? "cambieAlgo.siLoComi" : "cambieAlgo.noLoComi")}
                  </button>
                )}
                {nuevo && (
                  <button onClick={() => poner(l.clave, null)} style={{ ...botonLinea, color: "var(--ink-soft)" }}>
                    <Undo2 size={13} /> {t(idioma, "cambieAlgo.deshacer")}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {/* Por su puesto: el mismo alimento puede estar dos veces. */}
        {extras.map((e, i) => (
          <ComidoDeMas
            key={i}
            food={getFood(data, e.foodId)}
            gramos={e.gramos}
            onGramos={(gramos) => setExtras((lista) => lista.map((x, k) => (k === i ? { ...x, gramos } : x)))}
            onQuitar={() => setExtras((lista) => lista.filter((_, k) => k !== i))}
            idioma={idioma}
          />
        ))}
      </div>
      <button onClick={() => setEligiendo(ALGO_MAS)} style={{ ...botonLinea, width: "100%", justifyContent: "center", minHeight: 40, marginTop: 10, border: "1px dashed var(--line)" }}>
        <Plus size={14} /> {t(idioma, "cambieAlgo.masBoton")}
      </button>

      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginTop: 12, padding: "10px 12px", borderRadius: 10, background: "var(--paper)", fontFamily: FUENTE_TEXTO, fontSize: 12.5 }}>
        <span style={{ color: "var(--ink-soft)" }}>{t(idioma, "cambieAlgo.menu", { kcal: Math.round(real.planificadas.kcal) })}</span>
        <span style={{ fontWeight: 700, color: "var(--green-dark)" }}>
          {t(idioma, "cambieAlgo.comido", { kcal: Math.round(real.macros.kcal) })} · {t(idioma, "macro.letra.prot")} {fmt(real.macros.prot)} · {t(idioma, "macro.letra.grasa")} {fmt(real.macros.fat)} · {t(idioma, "macro.letra.carb")} {fmt(real.macros.carb)}
        </span>
      </div>
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 10.5, color: "var(--ink-soft)", marginTop: 6, lineHeight: 1.4 }}>{t(idioma, "cambieAlgo.sinReajustes")}</div>

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14 }}>
        <ModalBtn onClick={onCancelar} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
        <ModalBtn onClick={() => onGuardar(cambios, extras)} variant="solid">{t(idioma, "cambieAlgo.guardar")}</ModalBtn>
      </div>
    </div>
  );
}
