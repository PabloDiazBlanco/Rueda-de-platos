// ---------- ui/premium/que-cocino.jsx ----------
// «¿Qué cocino?» (premium, Gemini vía Cloud Function). Desde E2 (25-oct-2026) tiene dos modos:
// - «Con lo que tengo»: con lo que hay en casa —la despensa entera, si se quiere, además de la foto y del
//   texto de siempre—, Gemini propone recetas con sentido gastronómico (una combinación coherente, no todo
//   mezclado), con especias y básicos.
// - «Tipo restaurante»: parte de lo que hay y sugiere comprar una a tres cosas más elaboradas (una especia
//   concreta, una salsa...) para un plato de restaurante; lo que hay que comprar sale marcado.
// Devuelve **recetas con ingredientes y pasos, sin macros** (la regla de antes —solo alimentos del catálogo y
// macros con composedMacros— cambió con E2: ver CLAUDE.md, «Servicios de IA»). Si una receta usa alimentos
// del catálogo con gramos, se puede guardar como plato cerrado, y entonces sus macros las calcula la app, como
// siempre. Los dos modos comparten la cuota mensual (10, premium). La función es functions/suggestRecipes.js,
// a través de window.suggestRecipes (auth-bootstrap.jsx).
//
// Son tres momentos en el mismo sitio (bocetos 53 y 54): elegir qué se usa, con la cocina y la tabla (escena-cocina.jsx); mientras piensa (cocinando.jsx); y las
// ideas (recetas.jsx). «Cambiar lo que uso» vuelve a lo primero sin perderlas, porque pedirlas otra vez gasta cuota.
import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Camera, Check, Plus } from "lucide-react";
import { getFood } from "macros";
import { resumenDespensaParaIA } from "despensa";
import { t } from "i18n";
import { useAMedias } from "../comun/a-medias.js";
import { useAtras } from "../comun/atras.js";
import { BotonPrincipal, BotonSecundario, BotonTexto } from "../comun/botones.jsx";
import { mensajeErrorFuncion } from "../comun/errores.js";
import { FilaInterruptor, Grupo } from "../comun/filas.jsx";
import { inputStyle } from "../comun/modal.jsx";
import { reducirFoto } from "../comun/reducir-foto.js";
import { nombreCorto } from "../despensa/piezas.jsx";
import { PensandoCocina, esperaMinimaPensando } from "./cocinando.jsx";
import { CABEN_EN_LA_TABLA, EscenaCocina } from "./escena-cocina.jsx";
import { Recetas } from "./recetas.jsx";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";

const PAGINA = { width: "100%", maxWidth: 480, margin: "0 auto", fontFamily: FUENTE_TEXTO };
const SUAVE = { fontSize: 13, lineHeight: 1.45, color: "var(--ink-soft)" };
const MODOS = { conLoQueTengo: "queCocino.modo.conLoQueTengo", restaurante: "queCocino.modo.restaurante" };

export function SuggestMealsView({ data, despensa, onGuardarComoCerrado, idioma }) {
  const [modo, setModo] = useState("conLoQueTengo");
  const [usarDespensa, setUsarDespensa] = useState(true);
  const [photo, setPhoto] = useState(null);
  const [otrosIngredientes, setOtrosIngredientes] = useState("");
  const [especias, setEspecias] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [ideas, setIdeas] = useState(null); // `{ recetas, modo }`, las últimas que llegaron
  const [viendo, setViendo] = useState(false); // las ideas, o lo que se usa
  // Las recetas solo viven aquí, y pedirlas otra vez gasta cuota.
  useAMedias(loading || !!ideas || !!photo || !!otrosIngredientes.trim() || !!especias.trim());
  useAtras(() => setViendo(false), { activo: viendo });

  // Lo que hay en casa, en una línea por alimento («Arroz · 800 g», «Tomate · sí»).
  const enCasa = resumenDespensaParaIA(despensa && despensa.despensa, data.foods);
  const mandaDespensa = usarDespensa && enCasa.length > 0;
  const puedePedir = !!photo || !!otrosIngredientes.trim() || mandaDespensa;

  // La foto se reduce y pierde sus datos ocultos (la ubicación, el móvil, la hora) antes de mandarla a Gemini
  // (ui/comun/reducir-foto.js). Si el navegador no puede abrirla, se dice y no se manda nada.
  async function elegirFoto(file) {
    setError("");
    try {
      setPhoto(await reducirFoto(file));
    } catch (err) {
      setError(t(idioma, "foto.errorPreparar"));
    }
  }

  async function pedir() {
    if (!puedePedir || loading) return;
    setLoading(true);
    setError("");
    // Mientras piensa se ve la escena de la cocina (PensandoCocina), con una espera mínima para que no
    // aparezca y desaparezca de golpe si Gemini contesta muy rápido; si tarda más, no se añade nada.
    const hasta = Date.now() + esperaMinimaPensando();
    const esperarMinimo = () => new Promise((listo) => setTimeout(listo, Math.max(0, hasta - Date.now())));
    try {
      const catalogo = (data.foods || []).map((f) => ({ id: f.id, name: f.name }));
      const recetas = await window.suggestRecipes({
        modo, photoDataUrl: photo, especias, otrosIngredientes, catalogo, idioma,
        despensa: mandaDespensa ? enCasa : [],
      });
      await esperarMinimo();
      // Sin ninguna, se queda en lo que se usa, que es lo que hay que cambiar.
      if (recetas.length) { setIdeas({ recetas, modo }); setViendo(true); } else setError(t(idioma, "queCocino.sinResultados"));
    } catch (err) {
      await esperarMinimo();
      setError(mensajeErrorFuncion(err, idioma, "cocinar"));
    } finally {
      setLoading(false);
    }
  }

  if (loading) return <div style={PAGINA}><PensandoCocina idioma={idioma} /></div>;
  if (viendo) return <LasIdeas ideas={ideas} data={data} onVolver={() => setViendo(false)} onGuardar={onGuardarComoCerrado} idioma={idioma} />;

  return (
    <div style={PAGINA}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0 10px", marginBottom: 8 }}>
        {ideas && <BotonTexto holgado onClick={() => setViendo(true)}>{t(idioma, "queCocino.verIdeas")}</BotonTexto>}
        <span style={{ ...SUAVE, marginLeft: "auto" }}>{t(idioma, "queCocino.cuota")}</span>
      </div>
      <LaCocina data={data} enCasa={mandaDespensa ? enCasa : []} idioma={idioma} />
      <ElegirModo modo={modo} onElegir={setModo} idioma={idioma} />
      <Grupo>
        <FilaInterruptor
          destacada titulo={t(idioma, "queCocino.usarDespensa")} activo={mandaDespensa} ocupada={!enCasa.length} onCambio={setUsarDespensa}
          ayuda={enCasa.length ? t(idioma, enCasa.length === 1 ? "queCocino.enCasa.una" : "queCocino.enCasa", { n: enCasa.length }) : t(idioma, "queCocino.despensaVacia")}
        />
      </Grupo>
      <LoQueSeAnade
        foto={photo} onFoto={elegirFoto} onQuitarFoto={() => setPhoto(null)} otros={otrosIngredientes} onOtros={setOtrosIngredientes}
        especias={especias} onEspecias={setEspecias} idioma={idioma}
      />
      {error && <Fallo>{error}</Fallo>}
      <BotonPrincipal onClick={pedir} disabled={!puedePedir} style={{ minHeight: 52, borderRadius: 14, fontSize: 16 }}>{t(idioma, "suggestMeals.queCocino")}</BotonPrincipal>
      <p style={{ ...SUAVE, margin: "10px 0 0", fontSize: 12, textAlign: "center" }}>{t(idioma, "queCocino.privacidad")}</p>
    </div>
  );
}

// Lo de casa, encima de la tabla: hasta donde cabe. Quien no la ve oye qué hay.
function LaCocina({ data, enCasa, idioma }) {
  const foods = enCasa.map((x) => getFood(data, x.id));
  const nombres = foods.slice(0, CABEN_EN_LA_TABLA).map((f) => nombreCorto(f.name)).join(", ");
  return <EscenaCocina foods={foods} etiqueta={nombres ? t(idioma, "queCocino.tabla", { que: nombres + (foods.length > CABEN_EN_LA_TABLA ? "…" : "") }) : t(idioma, "queCocino.tablaVacia")} />;
}

function ElegirModo({ modo, onElegir, idioma }) {
  return (
    <>
      <div role="group" aria-label={t(idioma, "queCocino.modo")} style={{ display: "flex", margin: "14px 0 8px", padding: 4, borderRadius: 14, background: "var(--line)" }}>
        {Object.keys(MODOS).map((clave) => {
          const puesto = clave === modo;
          return (
            <button
              key={clave} type="button" aria-pressed={puesto} onClick={() => onElegir(clave)}
              style={{
                flex: "1 1 0", minWidth: 0, minHeight: 44, padding: "4px 6px", border: "none", borderRadius: 11, background: puesto ? "var(--card)" : "none",
                color: puesto ? "var(--green-dark)" : "var(--ink-soft)", boxShadow: puesto ? "0 1px 3px var(--borde-flotante)" : "none",
                fontFamily: FUENTE_TEXTO, fontSize: 14, fontWeight: 700, cursor: "pointer",
              }}
            >
              {t(idioma, MODOS[clave])}
            </button>
          );
        })}
      </div>
      <p style={{ ...SUAVE, margin: "0 0 14px", textAlign: "center" }}>{t(idioma, MODOS[modo] + "Ayuda")}</p>
    </>
  );
}

// Tres botones para añadir algo a lo de casa: una foto, algo escrito o las especias. Cada uno abre lo suyo debajo. Lo que ya lleva algo se marca con un ✓,
// también cerrado, porque se manda igual.
function LoQueSeAnade({ foto, onFoto, onQuitarFoto, otros, onOtros, especias, onEspecias, idioma }) {
  const [abierto, setAbierto] = useState(null); // "foto" | "otros" | "especias" | null
  const archivo = useRef(null), botones = useRef(null);
  // «Quitar» se va con la foto: el foco, al botón que la ponía.
  const quitar = () => { botones.current.querySelector("button").focus(); onQuitarFoto(); setAbierto(null); };
  const alternar = (cual) => setAbierto((v) => (v === cual ? null : cual));
  const elegirArchivo = () => archivo.current.click();
  function alElegir(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setAbierto("foto");
    onFoto(file);
  }
  return (
    <div style={{ marginBottom: 14 }}>
      <div ref={botones} style={{ display: "flex", gap: 9 }}>
        {/* Sin foto, abre la cámara directamente: no hay nada que enseñar debajo. */}
        <BotonDeAnadir icono={<Camera size={22} />} texto={t(idioma, "queCocino.foto")} lleno={!!foto} abierto={foto ? abierto === "foto" : undefined} onClick={foto ? () => alternar("foto") : elegirArchivo} idioma={idioma} />
        <BotonDeAnadir icono={<Plus size={22} />} texto={t(idioma, "queCocino.algoMas")} lleno={!!otros.trim()} abierto={abierto === "otros"} onClick={() => alternar("otros")} idioma={idioma} />
        <BotonDeAnadir icono={<Salero />} texto={t(idioma, "queCocino.especias")} lleno={!!especias.trim()} abierto={abierto === "especias"} onClick={() => alternar("especias")} idioma={idioma} />
      </div>
      <input ref={archivo} type="file" accept="image/*" capture="environment" onChange={alElegir} style={{ display: "none" }} />
      {abierto === "foto" && foto && (
        <div style={{ marginTop: 10 }}>
          <img src={foto} alt={t(idioma, "queCocino.fotoPuesta")} style={{ display: "block", width: "100%", maxHeight: 260, objectFit: "cover", borderRadius: 14 }} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 9, marginTop: 9 }}>
            <BotonSecundario onClick={elegirArchivo} style={{ flex: "1 1 auto" }}>{t(idioma, "suggestMeals.cambiarFoto")}</BotonSecundario>
            <BotonSecundario peligro onClick={quitar} style={{ flex: "1 1 auto" }}>{t(idioma, "queCocino.quitarFoto")}</BotonSecundario>
          </div>
        </div>
      )}
      {abierto === "otros" && <Campo etiqueta={t(idioma, "queCocino.otros")} ejemplo={t(idioma, "suggestMeals.placeholderIngredientes")} valor={otros} onCambio={onOtros} />}
      {abierto === "especias" && <Campo etiqueta={t(idioma, "suggestMeals.especias")} ejemplo={t(idioma, "suggestMeals.placeholderEspecias")} valor={especias} onCambio={onEspecias} />}
    </div>
  );
}

function BotonDeAnadir({ icono, texto, lleno, abierto, onClick, idioma }) {
  return (
    <button
      type="button" aria-expanded={abierto} onClick={onClick}
      style={{
        position: "relative", flex: "1 1 0", minWidth: 0, minHeight: 66, padding: "11px 4px 10px", border: "none", borderRadius: 16, overflowWrap: "anywhere",
        background: abierto || lleno ? "var(--green-soft)" : "var(--card)", color: "var(--green-dark)", fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: 700, cursor: "pointer",
      }}
    >
      <span aria-hidden="true" style={{ display: "flex", justifyContent: "center", marginBottom: 5 }}>{icono}</span>
      {texto}
      {lleno && <Check size={15} strokeWidth={3} role="img" aria-label={t(idioma, "queCocino.puesto")} style={{ position: "absolute", top: 8, right: 9 }} />}
    </button>
  );
}

const Salero = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 9h8l1 11H7zM9 9V5h6v4M11 5V3M13 5V3" /></svg>
);

function Campo({ etiqueta, ejemplo, valor, onCambio }) {
  return (
    <label style={{ ...SUAVE, display: "block", marginTop: 11 }}>
      {etiqueta}
      <input autoFocus value={valor} onChange={(e) => onCambio(e.target.value)} placeholder={ejemplo} style={{ ...inputStyle, minHeight: 44, marginTop: 5, fontSize: 16 }} />
    </label>
  );
}

// Al volver de pensar, a la vista y dicho en voz alta: el formulario acaba de aparecer otra vez, por arriba.
function Fallo({ children }) {
  const caja = useRef(null);
  useEffect(() => { caja.current.scrollIntoView({ block: "center" }); }, [children]);
  return <p ref={caja} role="alert" style={{ margin: "0 0 12px", padding: "10px 13px", borderRadius: 12, background: "var(--rust-soft)", fontSize: 13, lineHeight: 1.45, color: "var(--rust)" }}>{children}</p>;
}

function LasIdeas({ ideas: { recetas, modo }, data, onVolver, onGuardar, idioma }) {
  const titulo = useRef(null);
  // Se empieza por arriba, y el foco, en cuántas hay: lo que se ha tocado para llegar aquí ya no está.
  useEffect(() => { window.scrollTo(0, 0); titulo.current.focus({ preventScroll: true }); }, []);
  return (
    <div style={PAGINA}>
      <BotonTexto holgado onClick={onVolver}><ArrowLeft size={16} aria-hidden="true" /> {t(idioma, "queCocino.cambiar")}</BotonTexto>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: "2px 10px", margin: "2px 0 14px" }}>
        <h2 ref={titulo} tabIndex={-1} style={{ margin: 0, outline: "none", fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 25, lineHeight: 1.2, color: "var(--green-dark)" }}>
          {recetas.length === 1 ? t(idioma, "queCocino.ideas.una") : t(idioma, "queCocino.ideas", { n: recetas.length })}
        </h2>
        <span style={SUAVE}>{t(idioma, MODOS[modo])}</span>
      </div>
      <Recetas recetas={recetas} data={data} onGuardar={onGuardar} idioma={idioma} />
    </div>
  );
}
