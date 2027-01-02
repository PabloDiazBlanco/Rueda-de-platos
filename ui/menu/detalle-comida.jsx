// ---------- ui/menu/detalle-comida.jsx ----------
// La hoja de una comida del Menú completo, que sube al tocar su lista: cada alimento con sus gramos, que se cambian con − y + (por debajo siguen siendo
// raciones; logica/menu-dia.js, `lineasDeLaHoja`), sus kcal y sus macros; «¿Te gusta esta combinación?», que crea o cambia reglas; y abajo «Listo» y «No la hice».
// Marcarla se hace en la tarjeta del menú; aquí solo está «Cambié algo» si ya está marcada, para volver a abrirlo con lo que se guardó.
import React, { useState } from "react";
import { ThumbsUp, ThumbsDown } from "lucide-react";
import { getFood } from "macros";
import { RULE_LEVELS } from "seleccion";
import { mealTotals, ingredientePorNombre } from "comida-calculo";
import { respuestaDe, tieneCambios } from "comida-real";
import { alimentosDeLaComida, kcalDeAntes, lineasDeLaHoja, racionesParaGramos } from "menu-dia";
import { uid } from "comun";
import { t } from "i18n";
import { BotonPrincipal, BotonSecundario, BotonTexto } from "../comun/botones.jsx";
import { CabeceraHoja, HojaInferior } from "../comun/hoja.jsx";
import { MasMenos } from "../comun/mas-menos.jsx";
import { formatoNumero } from "../comun/numeros.js";
import { ruleItemLabel } from "../catalogo/reglas.jsx";
import { CambieAlgo } from "./cambie-algo.jsx";
import { MarcaAlimento } from "../despensa/piezas.jsx";
import { conMiles, FONDO_SUAVE } from "./cifras.js";
import { FilaAlimento, PastillasDeMacros, enfocarFila } from "./fila-alimento.jsx";
import { EnlaceNoLaHice, NoLaHice } from "./no-la-hice.jsx";
import { PlatoDeComida } from "./plato.jsx";
import { FUENTE_TEXTO, SOLO_LECTOR } from "../estilos.js";

// Ids de los alimentos que forman la combinación "de sabor" de una comida (proteína, carbo,
// verdura y garbanzos si los lleva) — los mismos que ya evalúa el motor de reglas. La grasa de
// ajuste fino se deja fuera a propósito: no es una elección, es un relleno calórico automático.
function comboItemIds(data, meal) {
  // Por nombre y carpeta, como el motor (ingredientePorNombre): dos ingredientes de carpetas distintas
  // pueden llamarse igual.
  const proteinIng = ingredientePorNombre(data, meal.protein, "proteina");
  const carboIng = ingredientePorNombre(data, meal.carbo, "carbo");
  const verduraIng = ingredientePorNombre(data, meal.verdura, "verdura");
  const garbanzosIng = meal.garbanzos ? data.ingredients.find((i) => i.category === "especial") : null;
  const ids = [proteinIng, carboIng, verduraIng, garbanzosIng].filter(Boolean).map((i) => i.id);
  return [...new Set(ids)];
}

// Busca, entre las reglas existentes, una que vincule exactamente este mismo conjunto de
// alimentos (sin importar el orden) — para actualizarla en vez de crear una duplicada.
function findMatchingRule(rules, itemIds) {
  const set = new Set(itemIds);
  return (rules || []).find((r) => r.itemIds.length === set.size && r.itemIds.every((id) => set.has(id))) || null;
}

const NIVELES_GUSTA = [
  { level: "alta", labelKey: "comboAfinidad.bastante" },
  { level: "maxima", labelKey: "comboAfinidad.siempreQueSePueda" },
];

const NIVELES_NOGUSTA = [
  { level: "baja", labelKey: "comboAfinidad.menos" },
  { level: "nula", labelKey: "comboAfinidad.nunca" },
];

function Pulgar({ icono: Icono, nombre, abierto, puesto, tono, onClick }) {
  const activo = abierto || puesto;
  return (
    <button
      type="button" aria-label={nombre} aria-expanded={abierto} aria-pressed={puesto} onClick={onClick}
      style={{
        display: "grid", placeItems: "center", flexShrink: 0, width: 44, height: 44, padding: 0, border: abierto ? `1.5px solid var(--${tono})` : "none", borderRadius: "50%",
        background: activo ? `var(--${tono}-soft)` : FONDO_SUAVE, color: activo ? `var(--${tono})` : "var(--ink-soft)",
      }}
    >
      <Icono size={19} fill={puesto ? "currentColor" : "none"} aria-hidden="true" />
    </button>
  );
}

// Cada pulgar abre sus dos niveles; el que tiene la regla guardada sale relleno.
function ComboAfinidad({ meal, data, onUpsertRule, idioma }) {
  const [abierto, setAbierto] = useState(null); // null | "gusta" | "nogusta"
  const itemIds = comboItemIds(data, meal);
  if (itemIds.length < 2) return null;

  const existente = findMatchingRule(data.rules, itemIds);
  const nombres = itemIds.map((id) => ruleItemLabel(data.ingredients, id, idioma)).join(" + ");
  const tiene = (niveles) => !!existente && niveles.some((n) => n.level === existente.level);

  // Con la regla que se ve (`existente`) como copia de partida: se manda solo el nivel (R4, S2b; ui/estado/catalogo.js).
  function elegir(level) {
    if (existente) onUpsertRule({ ...existente, level }, existente);
    else onUpsertRule({ id: uid(), itemIds, level }, null);
  }
  const alternar = (cual) => setAbierto(abierto === cual ? null : cual);
  const opciones = { gusta: NIVELES_GUSTA, nogusta: NIVELES_NOGUSTA }[abierto];

  return (
    <div style={{ padding: "13px 0", borderTop: "1px solid var(--line)", fontFamily: FUENTE_TEXTO }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14.5, lineHeight: 1.3, color: "var(--ink)" }}>{t(idioma, "comboAfinidad.pregunta")}</div>
          <div style={{ marginTop: 2, fontSize: 12, lineHeight: 1.35, color: "var(--ink-soft)", overflowWrap: "anywhere" }}>{nombres}</div>
        </div>
        <Pulgar icono={ThumbsUp} nombre={t(idioma, "comboAfinidad.meGusta")} abierto={abierto === "gusta"} puesto={tiene(NIVELES_GUSTA)} tono="green" onClick={() => alternar("gusta")} />
        <Pulgar icono={ThumbsDown} nombre={t(idioma, "comboAfinidad.noMeGusta")} abierto={abierto === "nogusta"} puesto={tiene(NIVELES_NOGUSTA)} tono="rust" onClick={() => alternar("nogusta")} />
      </div>

      {opciones && (
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, marginTop: 8 }}>
          {opciones.map((o) => {
            const puesta = !!existente && existente.level === o.level;
            return (
              <button
                key={o.level} type="button" aria-pressed={puesta} onClick={() => elegir(o.level)}
                style={{ minHeight: 44, padding: "6px 15px", border: "none", borderRadius: 22, background: puesta ? "var(--green-dark)" : FONDO_SUAVE, color: puesta ? "#fff" : "var(--green-dark)", fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: 700 }}
              >
                {t(idioma, o.labelKey)}
              </button>
            );
          })}
        </div>
      )}

      {existente && (
        <div style={{ marginTop: 6, fontSize: 12, lineHeight: 1.4, color: "var(--ink-soft)" }}>
          {t(idioma, "comboAfinidad.guardado", { nivel: RULE_LEVELS[existente.level] ? t(idioma, "ruleLevel." + existente.level) : existente.level })}
        </div>
      )}
    </div>
  );
}

// ---------- Los alimentos ----------
// Más no se apunta: es un plato de tres kilos.
const MAXIMO_DE_GRAMOS = 3000;

// «176 kcal · P 37 · G 2 · C 0». Si no cabe, se parte entre dos cifras y nunca entre la letra y su número.
function enUnaLinea(macros, idioma) {
  const letra = (cual, clave) => `${t(idioma, "macro.letra." + cual)} ${Math.round(macros[clave])}`;
  return [t(idioma, "menu.kcal", { n: conMiles(macros.kcal, idioma) }), letra("prot", "prot"), letra("grasa", "fat"), letra("carb", "carb")].map((x) => x.replaceAll(" ", "\u00a0")).join(" · ");
}

// Lo que dice cada línea debajo de su nombre.
function DebajoDelNombre({ linea, onVolver, idioma }) {
  const { antes, macros, sinCuenta } = linea;
  const nota = linea.nota && !sinCuenta && <span style={{ display: "block", color: "var(--mustard-dark)" }}>{t(idioma, "menu.nota." + linea.nota)}</span>;
  const falta = linea.faltan > 0 && !linea.dentro.length; // en un plato de varios lo dice su fila, debajo
  if (antes) {
    return (
      <>
        {t(idioma, "hojaComida.antes", { gramos: formatoNumero(antes.gramos, idioma, 0) })} ·{" "}
        <BotonTexto holgado onClick={onVolver} aria-label={`${t(idioma, "hojaComida.volver")}: ${linea.nombre}`} style={{ margin: "-14px 0", fontSize: 12.5 }}>{t(idioma, "hojaComida.volver")}</BotonTexto>
        {nota}
      </>
    );
  }
  const cifras = macros ? enUnaLinea(macros, idioma) : t(idioma, sinCuenta ? "hojaComida.sinCuenta" : "mealDetail.sinDatos");
  return (
    <>
      {cifras}
      {nota}
      {falta && <span style={{ display: "block", fontWeight: 700, color: "var(--rust)" }}>{t(idioma, "plato.faltaAlimento")}</span>}
    </>
  );
}

// Lo que lleva un plato de varios alimentos: sin − ni +, porque su ración es la del plato entero.
function Dentro({ alimentos, data, idioma }) {
  return (
    <ul style={{ margin: "4px 0 2px", padding: 0, listStyle: "none" }}>
      {alimentos.map((a) => (
        <li key={a.clave} style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 34, padding: "3px 0", fontSize: 13.5, lineHeight: 1.25 }}>
          <MarcaPequena food={getFood(data, a.foodId)} />
          <span style={{ flex: 1, minWidth: 0, color: a.nombre ? "var(--ink)" : "var(--rust)", overflowWrap: "anywhere" }}>{a.nombre || t(idioma, "plato.faltaAlimento")}</span>
          <span style={{ flexShrink: 0, fontSize: 12.5, color: "var(--ink-soft)", textAlign: "right" }}>
            {[a.nombre && a.gramos !== null && `${formatoNumero(a.gramos, idioma, 0)} g`, a.kcal !== null && t(idioma, "menu.kcal", { n: conMiles(a.kcal, idioma) })].filter(Boolean).join(" · ")}
          </span>
        </li>
      ))}
    </ul>
  );
}
const MarcaPequena = ({ food }) => <span aria-hidden="true" style={{ display: "grid", placeItems: "center", flexShrink: 0, width: 28 }}>{food && <MarcaAlimento food={food} tamano={18} />}</span>;

function Alimentos({ data, meal, lineas, onUpdateMeal, idioma }) {
  const ponerRaciones = (clave, raciones) => onUpdateMeal(meal.id, { raciones: { ...(meal.raciones || {}), [clave]: raciones } });
  const derechaDe = (l) => {
    if (l.porRacion) {
      return (
        <MasMenos
          valor={l.gramos} onCambio={(gramos) => ponerRaciones(l.clave, racionesParaGramos(l, gramos))} max={MAXIMO_DE_GRAMOS} paso={l.paso}
          etiqueta={t(idioma, "cambieAlgo.gramosDe", { nombre: l.nombre })} unidad="g" fondo={l.antes ? "var(--card)" : FONDO_SUAVE} idioma={idioma}
        />
      );
    }
    return l.gramos !== null && <b style={{ paddingRight: 8, fontSize: 15 }}>{formatoNumero(l.gramos, idioma, 0)} g</b>;
  };
  return (
    <ul style={{ margin: 0, padding: "0 0 8px", listStyle: "none" }}>
      {lineas.map((l, i) => (
        <FilaAlimento
          key={l.clave} clave={l.clave} food={getFood(data, l.foodId)} sinDibujo={l.dentro.length > 0} titulo={l.nombre} tono={l.antes && "mostaza"} primera={i === 0}
          sub={<DebajoDelNombre linea={l} onVolver={(e) => { const lista = e.currentTarget.closest("ul"); ponerRaciones(l.clave, l.antes.raciones); enfocarFila(lista, l.clave); }} idioma={idioma} />}
          derecha={derechaDe(l)} debajo={l.dentro.length > 0 && <Dentro alimentos={l.dentro} data={data} idioma={idioma} />}
        />
      ))}
    </ul>
  );
}

// ---------- La cabecera y lo que se avisa ----------
function Cabecera({ data, meal, lineas, idioma }) {
  const totales = mealTotals(data, meal);
  const deAntes = kcalDeAntes(data, meal, lineas);
  const antes = deAntes === null || conMiles(deAntes, idioma) === conMiles(totales.kcal, idioma) ? null : deAntes; // un gramo arriba o abajo no siempre las mueve
  return (
    <CabeceraHoja dibujo={<PlatoDeComida data={data} alimentos={alimentosDeLaComida(data, meal)} nombre={meal.closedDish || meal.item} lado={110} />} titulo={t(idioma, "mealType." + meal.mealType)}>
      <div style={{ marginBottom: 7, color: "var(--ink)" }}>
        <b style={{ fontSize: 18 }}>{conMiles(totales.kcal, idioma)}</b> <span style={{ color: "var(--ink-soft)" }}>kcal</span>
        {antes !== null && (
          <span style={{ color: "var(--ink-soft)" }}>
            {" · "}<s aria-hidden="true">{conMiles(antes, idioma)}</s>
            <span style={SOLO_LECTOR}>{t(idioma, "hojaComida.antesKcal", { n: conMiles(antes, idioma) })}</span>
          </span>
        )}
      </div>
      <PastillasDeMacros macros={totales} idioma={idioma} />
      {meal.garbanzos && <div style={{ marginTop: 6, fontSize: 12.5, fontWeight: 700, color: "var(--mustard-dark)" }}>{t(idioma, "menu.garbanzos5050")}</div>}
    </CabeceraHoja>
  );
}

// Las reglas que han contado en esta comida y qué pasa con la despensa: pequeño y al final, porque se lee una vez.
function Avisos({ data, meal, avisoDespensa, idioma }) {
  const reglas = (meal.rulesApplied || []).map((r) => {
    const nombres = r.itemIds.map((id) => ruleItemLabel(data.ingredients, id, idioma)).join(" + ");
    const evitada = r.level === "nula";
    const nivel = RULE_LEVELS[r.level] ? t(idioma, "ruleLevel." + r.level) : r.level;
    return { clave: r.id, color: evitada ? "var(--rust)" : undefined, texto: t(idioma, evitada ? "mealDetail.reglaEvitada" : "mealDetail.reglaAplicada", { nombres, nivel }) };
  });
  const todos = [...reglas, avisoDespensa && { clave: "despensa", texto: avisoDespensa }].filter(Boolean);
  return todos.map((a) => <p key={a.clave} style={{ margin: "0 0 8px", fontFamily: FUENTE_TEXTO, fontSize: 12, lineHeight: 1.45, color: a.color || "var(--ink-soft)" }}>{a.texto}</p>);
}

// - `avisoDespensa` (opcional): qué pasa con la despensa al marcarla (se descuenta, ya se descontó, o no se toca porque el menú no está confirmado). Lo decide quien
//   abre la hoja (MenuView), que es quien conoce la despensa.
// - `hoy`: la fecha de hoy si esta comida es la de hoy, o null. `marcada`: si ya tiene respuesta hoy («Hecha» o «No la hice»).
// - `registro`: lo guardado de esta comida si se marcó (logica/comida-real.js). `marcaHoy`: lo guardado hoy de ella si se marcó con cambios, para volver a abrir
//   «Cambié algo» con ellos.
// - `historial`: el de los menús, para saber qué propuso la app antes de tocar los gramos.
// - `directoACambiar`: se abre ya en «Cambié algo» (desde la tarjeta del menú), y al cancelar o guardar se cierra en vez de enseñar la hoja.
// - `onGuardarCambios(cambios, extras, fecha)`: la marca como hecha con esos cambios y lo comido de más; la fecha es la de cuando se abrió «Cambié algo», para que la
//   cena que se empezó a apuntar antes de medianoche no se guarde en el día siguiente.
// - `noHecha`: lo de «No la hice» para el día de esta comida ({ dia, semana, motivo, esHoy, registro, onResponder }), o null si no es la de hoy ni la de ayer.
export function MealDetailModal({ meal, data, historial, onUpdateMeal, onUpsertRule, onClose, onGuardarCambios, hoy, marcada, registro, marcaHoy, avisoDespensa, noHecha, directoACambiar, idioma }) {
  const [cambiando, setCambiando] = useState(directoACambiar ? hoy : null); // la fecha en que se abrió «Cambié algo», o null
  const [contestando, setContestando] = useState(null); // «No la hice»: null (sin abrir), true (abierto) o false (se abrió y se ha cerrado)

  if (cambiando) {
    const salir = () => (directoACambiar ? onClose() : setCambiando(null));
    return (
      <CambieAlgo
        data={data} meal={meal} marca={marcaHoy} onCancelar={salir}
        onGuardar={(cambios, extras) => { onGuardarCambios(cambios, extras, cambiando); salir(); }} idioma={idioma}
      />
    );
  }

  const lineas = lineasDeLaHoja(data, meal, historial);
  // Con una respuesta puesta, el recuadro sale ya abierto y arriba, que es lo primero que hay que saber de esa comida. Al preguntar, abajo, donde estaba el enlace.
  const respuesta = noHecha && respuestaDe(noHecha.registro);
  // Al contestar se cierra: la tarjeta ya lo dice, y ahí está «Deshacer». Al quitarla se queda, con el enlace otra vez.
  function responder(valor) {
    noHecha.onResponder(valor);
    setContestando(false);
    if (valor) onClose();
  }

  const recuadro = noHecha && (
    <NoLaHice mealType={meal.mealType} {...noHecha} onResponder={responder} onCerrar={respuesta ? null : () => setContestando(false)} enfocar={!!contestando} conCambieAlgo={!!hoy} idioma={idioma} />
  );
  // Mientras se contesta, no está «Listo»: el recuadro ocupa su sitio.
  const pie = (!contestando || !!respuesta) && (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {hoy && marcada && <BotonSecundario relleno onClick={() => setCambiando(hoy)} style={{ flex: "1 1 9em", borderRadius: 14 }}>{t(idioma, "cambieAlgo.boton")}</BotonSecundario>}
        <BotonPrincipal onClick={onClose} style={{ flex: "1 1 9em", width: "auto", borderRadius: 14 }}>{t(idioma, "hojaComida.listo")}</BotonPrincipal>
      </div>
      {noHecha && !respuesta && <EnlaceNoLaHice alAbrir={() => setContestando(true)} enfocar={contestando === false} idioma={idioma} />}
    </>
  );

  return (
    <HojaInferior titulo={`${t(idioma, "dia." + meal.day)} · ${t(idioma, "mealType." + meal.mealType)}`} cabecera={<Cabecera data={data} meal={meal} lineas={lineas} idioma={idioma} />} pie={pie} onCerrar={onClose} idioma={idioma}>
      {/* Si se comió con cambios, lo de verdad: las cifras de arriba son las del menú, que no se toca. */}
      {tieneCambios(registro) && (
        <p style={{ margin: "0 0 10px", padding: "9px 12px", borderRadius: 12, background: "var(--green-soft)", fontFamily: FUENTE_TEXTO, fontSize: 12.5, lineHeight: 1.4, color: "var(--green-dark)" }}>
          {t(idioma, "mealDetail.comidoReal", { kcal: conMiles(registro.macros.kcal, idioma), prot: Math.round(registro.macros.prot), fat: Math.round(registro.macros.fat), carb: Math.round(registro.macros.carb) })}
        </p>
      )}
      {respuesta && recuadro}
      <Alimentos data={data} meal={meal} lineas={lineas} onUpdateMeal={onUpdateMeal} idioma={idioma} />
      <ComboAfinidad meal={meal} data={data} onUpsertRule={onUpsertRule} idioma={idioma} />
      <Avisos data={data} meal={meal} avisoDespensa={avisoDespensa} idioma={idioma} />
      {contestando && !respuesta && recuadro}
    </HojaInferior>
  );
}
