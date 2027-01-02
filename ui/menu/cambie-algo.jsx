// ---------- ui/menu/cambie-algo.jsx ----------
// «Cambié algo»: la hoja que dice qué se comió de verdad. Cada alimento lleva su ✓ (se quita si no se comió) y «Cambiar», que abre el catálogo propio, primero la misma
// carpeta y después el resto; al cambiar se propone la cantidad con las mismas kcal, que se afina con − y +. «+ Comí algo más» apunta lo que no estaba en la comida:
// suma siempre y no ajusta nada. El plato de arriba cambia a la vez que la lista. Debajo, las kcal del menú frente a las comidas, y «Guardar como hecha», que marca la
// comida con esos cambios (y la despensa descuenta lo comido de verdad). Toda la lógica está en logica/comida-real.js; aquí solo se pinta y se elige.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Plus } from "lucide-react";
import { getFood, filasSinAlimento } from "macros";
import { t } from "i18n";
import { mealComponents } from "comida-calculo";
import { comidaReal, cambiosEnSuSitio, propuestaGramos } from "comida-real";
import { pasoDeGramos } from "menu-dia";
import { alimentosDeComida } from "servido";
import { useHaCambiado } from "../comun/a-medias.js";
import { BotonPrincipal, BotonSecundario, BotonTexto } from "../comun/botones.jsx";
import { ElegirAlimento } from "../comun/elegir-alimento.jsx";
import { CabeceraHoja, HojaInferior } from "../comun/hoja.jsx";
import { MasMenos } from "../comun/mas-menos.jsx";
import { formatoNumero } from "../comun/numeros.js";
import { PlatoServido } from "../servido/plato-servido.jsx";
import { conMiles, FONDO_SUAVE } from "./cifras.js";
import { FilaAlimento, PastillasDeMacros, enfocarFila } from "./fila-alimento.jsx";
import { FUENTE_TEXTO, SOLO_LECTOR } from "../estilos.js";

// Lo que se elige cuando no es el sustituto de una línea. Ninguna clave de línea es así.
const ALGO_MAS = "+";
const claveDeMas = (i) => `${ALGO_MAS}${i}`;
const MAXIMO_DE_GRAMOS = 3000;

// El ✓ de un alimento: se toca en 44 px.
function Casilla({ puesta, nombre, onClick, idioma }) {
  return (
    <button
      type="button" role="checkbox" aria-checked={puesta} aria-label={t(idioma, "cambieAlgo.loComi", { nombre })} onClick={onClick}
      style={{ display: "grid", placeItems: "center", flexShrink: 0, width: 44, height: 44, marginRight: -7, padding: 0, border: "none", borderRadius: "50%", background: "none" }}
    >
      <span style={{ display: "grid", placeItems: "center", width: 30, height: 30, borderRadius: "50%", border: puesta ? "none" : "2px solid var(--line)", background: puesta ? "var(--green)" : "none", color: "#fff" }}>
        {puesta && <Check size={17} strokeWidth={3} aria-hidden="true" />}
      </span>
    </button>
  );
}

// Los gramos de lo que se ha puesto. El paso sale de la cantidad que se propuso, que no cambia al tocar.
function Gramos({ nombre, gramos, propuestos, onCambio, idioma }) {
  return (
    <MasMenos
      valor={Number(gramos) || 0} onCambio={onCambio} max={MAXIMO_DE_GRAMOS} paso={pasoDeGramos(propuestos)}
      etiqueta={t(idioma, "cambieAlgo.gramosDe", { nombre })} unidad="g" fondo="var(--card)" idioma={idioma}
    />
  );
}

const ENLACE = { fontSize: 12.5 };

// Una línea de la comida: tal cual, sin comer o cambiada por otra cosa. `poner(valor)` guarda su cambio; null, como estaba.
function Linea({ data, linea, primera, poner, elegir, idioma }) {
  const { clave, cambio } = linea;
  const original = getFood(data, linea.foodId);
  const nuevo = cambio && cambio.foodId ? getFood(data, cambio.foodId) : null;
  const gramos = linea.gramos > 0 ? `${formatoNumero(linea.gramos, idioma, 0)} g` : null;
  if (nuevo) {
    return (
      <FilaAlimento
        clave={clave} food={nuevo} titulo={nuevo.name} tono="mostaza" primera={primera} sub={<s>{linea.nombre}</s>}
        derecha={<Gramos nombre={nuevo.name} gramos={cambio.gramos} propuestos={propuestaGramos(data, linea, nuevo.id)} onCambio={(g) => poner({ foodId: cambio.foodId, gramos: g })} idioma={idioma} />}
        debajo={(
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0 18px", margin: "-4px 0 -8px 48px" }}>
            <BotonTexto holgado aria-label={`${t(idioma, "cambieAlgo.deshacer")}: ${linea.nombre}`} style={ENLACE} onClick={(e) => { const lista = e.currentTarget.closest("ul"); poner(null); enfocarFila(lista, clave); }}>{t(idioma, "cambieAlgo.deshacer")}</BotonTexto>
            <BotonTexto holgado aria-label={`${t(idioma, "cambieAlgo.cambiarOtro")}: ${nuevo.name}`} style={ENLACE} onClick={elegir}>{t(idioma, "cambieAlgo.cambiarOtro")}</BotonTexto>
          </div>
        )}
      />
    );
  }
  const omitido = !!(cambio && cambio.omitido);
  return (
    <FilaAlimento
      clave={clave} food={original} titulo={linea.nombre} apagado={omitido} primera={primera} sub={omitido ? t(idioma, "menuDia.noComido") : gramos}
      derecha={(
        <>
          {!omitido && (
            <BotonSecundario relleno onClick={elegir} aria-label={`${t(idioma, "cambieAlgo.cambiar")}: ${linea.nombre}`} style={{ minHeight: 44, padding: "5px 0", background: "none" }}>
              <span style={{ padding: "8px 13px", borderRadius: 17, background: FONDO_SUAVE, fontSize: 13 }}>{t(idioma, "cambieAlgo.cambiar")}</span>
            </BotonSecundario>
          )}
          <Casilla puesta={!omitido} nombre={linea.nombre} onClick={() => poner(omitido ? null : { omitido: true })} idioma={idioma} />
        </>
      )}
    />
  );
}

// Algo de más: «de más · quitar» y sus gramos. Si ya no está en el catálogo no se sabe cuánto suma: se dice, y al guardar se va.
function DeMas({ data, clave, foodId, gramos, primera, onGramos, onQuitar, idioma }) {
  const food = getFood(data, foodId);
  const nombre = food ? food.name : t(idioma, "cambieAlgo.masBorrado");
  return (
    <FilaAlimento
      clave={clave} food={food} sinDibujo={!food} titulo={nombre} tono="verde" primera={primera}
      sub={(
        <>
          {food && <>{t(idioma, "cambieAlgo.masDeMas")} · </>}
          <BotonTexto holgado color="var(--rust)" onClick={onQuitar} aria-label={food ? t(idioma, "cambieAlgo.masQuitarNombre", { nombre }) : undefined} style={{ ...ENLACE, margin: "-14px 0" }}>{t(idioma, "cambieAlgo.masQuitar")}</BotonTexto>
        </>
      )}
      derecha={food && <Gramos nombre={nombre} gramos={gramos} propuestos={propuestaGramos(data, {}, foodId)} onCambio={onGramos} idioma={idioma} />}
    />
  );
}

// Las kcal del menú, tachadas si son otras, y las de verdad.
function LoComido({ real, idioma }) {
  const menu = conMiles(real.planificadas.kcal, idioma);
  const comido = conMiles(real.macros.kcal, idioma);
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px 12px", marginTop: 14, padding: "11px 14px", borderRadius: 16, background: "var(--paper)", fontFamily: FUENTE_TEXTO }}>
      <div>
        <span style={SOLO_LECTOR}>{t(idioma, "cambieAlgo.menu", { kcal: menu })}. {t(idioma, "cambieAlgo.comido", { kcal: comido })}</span>
        <div aria-hidden="true">
          {menu !== comido && <s style={{ display: "block", fontSize: 13, color: "var(--ink-soft)" }}>{menu} kcal</s>}
          <b style={{ fontSize: 19 }}>{comido}</b> <b style={{ fontSize: 13.5, color: "var(--ink-soft)" }}>kcal</b>
        </div>
      </div>
      <PastillasDeMacros macros={real.macros} idioma={idioma} />
    </div>
  );
}

const PEQUENO = { margin: "8px 0 0", fontFamily: FUENTE_TEXTO, fontSize: 12, lineHeight: 1.45, color: "var(--ink-soft)" };

// `marca`: lo ya guardado de esta comida hoy (o null), para volver a abrirla como se dejó. `onGuardar(cambios, extras)`.
export function CambieAlgo({ data, meal, marca, onGuardar, onCancelar, idioma }) {
  const [cambios, setCambios] = useState(() => cambiosEnSuSitio(data, meal, marca && marca.cambios).cambios);
  const [extras, setExtras] = useState(() => (marca && marca.extras) || []);
  const [eligiendo, setEligiendo] = useState(null); // clave de la línea que se está cambiando, o ALGO_MAS
  const hayCambios = useHaCambiado([cambios, extras]);
  const servidos = useMemo(() => alimentosDeComida(data, meal, { cambios, extras }), [data, meal, cambios, extras]);
  const real = comidaReal(data, meal, cambios, extras);
  const falta = mealComponents(data, meal).some((c) => filasSinAlimento(data, c.ingredient) > 0);

  // Al elegir en el catálogo, el foco va a la fila de lo elegido: el botón que lo abrió ya no está (el «Cambiar» de esa línea) o queda lejos.
  const lista = useRef(null);
  const botonDeMas = useRef(null);
  const reciente = useRef(null);
  useEffect(() => {
    if (eligiendo || !reciente.current) return;
    enfocarFila(lista.current, reciente.current);
    reciente.current = null;
  }, [eligiendo]);

  function poner(clave, valor) {
    setCambios((c) => {
      const nuevo = { ...c };
      if (valor) nuevo[clave] = valor;
      else delete nuevo[clave];
      return nuevo;
    });
  }
  const linea = real.lineas.find((l) => l.clave === eligiendo);
  function elegido(food) {
    // Lo de más no sustituye a nada, así que no hay kcal que igualar: `propuestaGramos` da la cantidad de partida de su carpeta.
    const nuevo = { foodId: food.id, gramos: propuestaGramos(data, linea || {}, food.id) };
    if (linea) poner(linea.clave, nuevo);
    else setExtras((e) => [...e, nuevo]);
    reciente.current = linea ? linea.clave : claveDeMas(extras.length);
    setEligiendo(null);
  }
  const cambiarExtra = (i, gramos) => setExtras((todos) => todos.map((x, k) => (k === i ? { ...x, gramos } : x)));
  function quitarExtra(i) {
    setExtras((todos) => todos.filter((_, k) => k !== i));
    botonDeMas.current.focus({ preventScroll: true });
  }

  return (
    <>
      <HojaInferior
        titulo={t(idioma, "cambieAlgo.titulo")} onCerrar={onCancelar} hayCambios={hayCambios} idioma={idioma}
        cabecera={<CabeceraHoja dibujo={<PlatoServido alimentos={servidos} nombre={meal.closedDish || meal.item || ""} tamano={120} />} titulo={t(idioma, "cambieAlgo.titulo")}>{t(idioma, "cambieAlgo.ayuda")}</CabeceraHoja>}
        pie={(
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <BotonSecundario relleno onClick={onCancelar} style={{ flex: "1 1 6.5em", borderRadius: 14 }}>{t(idioma, "common.cancelar")}</BotonSecundario>
            <BotonPrincipal onClick={() => onGuardar(cambios, extras)} style={{ flex: "2 1 11em", width: "auto", borderRadius: 14 }}>{t(idioma, "cambieAlgo.guardar")}</BotonPrincipal>
          </div>
        )}
      >
        {!real.lineas.length && <p style={{ ...PEQUENO, margin: "0 0 10px", fontSize: 13 }}>{t(idioma, "cambieAlgo.sinLineas")}</p>}
        {falta && <p style={{ ...PEQUENO, margin: "0 0 8px", color: "var(--rust)" }}>{t(idioma, "plato.faltaAlimento")}</p>}

        <ul ref={lista} style={{ margin: 0, padding: 0, listStyle: "none" }}>
          {real.lineas.map((l, i) => <Linea key={l.clave} data={data} linea={l} primera={i === 0} poner={(valor) => poner(l.clave, valor)} elegir={() => setEligiendo(l.clave)} idioma={idioma} />)}
          {/* Por su puesto: el mismo alimento puede estar dos veces. */}
          {extras.map((e, i) => (
            <DeMas key={claveDeMas(i)} data={data} clave={claveDeMas(i)} foodId={e.foodId} gramos={e.gramos} primera={i === 0 && !real.lineas.length} onGramos={(g) => cambiarExtra(i, g)} onQuitar={() => quitarExtra(i)} idioma={idioma} />
          ))}
        </ul>
        <button
          ref={botonDeMas} type="button" onClick={() => setEligiendo(ALGO_MAS)}
          style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%", minHeight: 46, marginTop: 10, padding: "9px 14px", border: "2px dashed var(--line)", borderRadius: 14, background: "none", fontFamily: FUENTE_TEXTO, fontSize: 14, fontWeight: 700, color: "var(--green)" }}
        >
          <Plus size={15} strokeWidth={3} aria-hidden="true" /> {t(idioma, "cambieAlgo.masBoton")}
        </button>

        <LoComido real={real} idioma={idioma} />
        <p style={PEQUENO}>{t(idioma, "cambieAlgo.sinReajustes")}</p>
      </HojaInferior>

      {/* Encima y no en su lugar: al volver, la lista está donde se dejó. «Atrás» lo lleva `ElegirAlimento`. */}
      {eligiendo && (
        <HojaInferior titulo={linea ? t(idioma, "cambieAlgo.elegirTitulo", { nombre: linea.nombre }) : t(idioma, "cambieAlgo.masTitulo")} cabecera={<></>} onCerrar={() => setEligiendo(null)} idioma={idioma}>
          <ElegirAlimento
            data={data} onElegir={elegido} onVolver={() => setEligiendo(null)} idioma={idioma}
            {...(linea ? { foodId: linea.foodId, nombre: linea.nombre } : { titulo: t(idioma, "cambieAlgo.masTitulo"), tituloLista: t(idioma, "cambieAlgo.masLista") })}
          />
        </HojaInferior>
      )}
    </>
  );
}
