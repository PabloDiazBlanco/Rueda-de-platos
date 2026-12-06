// ---------- ui/catalogo/alimentos.jsx ----------
// Base de datos de alimentos: lista con buscador, edición (también desde foto de etiqueta),
// borrado y compartir el catálogo como texto o imagen.
import React, { useState, useRef } from "react";
import { Plus, Trash2, Pencil, AlertCircle, Search, Link2, Camera, ChevronDown } from "lucide-react";
import { fmt } from "macros";
import { uid, primerEmoji } from "comun";
import { fechaISO, formatFechaCorta } from "peso";
import { t } from "i18n";
import { mensajeErrorFuncion } from "../comun/errores.js";
import { reducirFoto } from "../comun/reducir-foto.js";
import { CATEGORIAS_ALIMENTOS } from "datos-iniciales";
import { ModalShell, Field, inputStyle, ModalBtn, IconBtn } from "../comun/modal.jsx";
import { SectionIntro, MacroPill } from "../comun/tarjetas.jsx";
import { emojiCarpeta } from "../despensa/piezas.jsx";
import { BotonCompartir } from "../comun/compartir.jsx";
import { FUENTE_TEXTO } from "../estilos.js";

export function FoodsView({ foods, ingredients, onEdit, onNew, onDelete, onNewFromPhoto, idioma }) {
  const [query, setQuery] = useState("");
  // Igual que el menú lateral: cada categoría se expande de forma independiente, varias pueden
  // estar abiertas a la vez (no es un acordeón de "una sola a la vez").
  const [expandido, setExpandido] = useState({});
  const fileInputRef = useRef(null);

  const usageCount = (foodId) => ingredients.filter((i) => i.foodId === foodId).length;
  // Alimentos creados antes de la categorización (Tanda 1) o con una categoria que ya no existe
  // caen en "sin categoría" — nunca desaparecen de la lista por una categoria vacía o inválida.
  const bucketKeyFor = (f) => (CATEGORIAS_ALIMENTOS.some((c) => c.key === f.categoria) ? f.categoria : "__sin_categoria");
  const hayAlimentosSinCategoria = foods.some((f) => bucketKeyFor(f) === "__sin_categoria");
  const categorias = [
    ...CATEGORIAS_ALIMENTOS,
    ...(hayAlimentosSinCategoria ? [{ key: "__sin_categoria", labelKey: "categoriaAlimento.sinCategoria", emoji: "🗂️" }] : []),
  ];

  // El buscador filtra a la vez por nombre de categoría (si coincide, se enseña entera) y por
  // nombre de alimento suelto dentro de cada categoría (si no, solo los que coincidan). Sin
  // buscador, se listan las 12/13 categorías completas, colapsadas hasta que se toquen.
  const q = query.trim().toLowerCase();
  const grupos = categorias
    .map((cat) => {
      const todos = foods.filter((f) => bucketKeyFor(f) === cat.key);
      if (!q) return { cat, items: todos, coincide: true };
      const labelCoincide = t(idioma, cat.labelKey).toLowerCase().includes(q);
      const items = labelCoincide ? todos : todos.filter((f) => f.name.toLowerCase().includes(q));
      return { cat, items, coincide: labelCoincide || items.length > 0 };
    })
    .filter((g) => g.coincide);
  const totalVisible = grupos.reduce((s, g) => s + g.items.length, 0);
  // Mientras se busca, las categorías con alguna coincidencia se muestran ya desplegadas, sin
  // depender de lo que el usuario tuviera plegado/desplegado a mano — al borrar el buscador, se
  // vuelve a respetar ese estado manual tal cual estaba.
  const estaAbierta = (key) => (q ? true : !!expandido[key]);
  function alternar(key) {
    setExpandido((e) => ({ ...e, [key]: !e[key] }));
  }

  // La foto se reduce y pierde sus datos ocultos (la ubicación, el móvil, la hora) antes de llegar al lector, que la
  // manda a Gemini (ui/comun/reducir-foto.js). Si el navegador no puede abrirla, se dice aquí y no se manda nada.
  const [errorFoto, setErrorFoto] = useState(false);
  async function handleFileChange(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = ""; // permite volver a elegir la misma foto si hace falta repetir
    if (!file) return;
    setErrorFoto(false);
    try {
      onNewFromPhoto(await reducirFoto(file));
    } catch (err) {
      setErrorFoto(true);
    }
  }

  return (
    <>
      <SectionIntro text={t(idioma, "foodsView.intro")} />

      <div style={{ position: "relative", marginBottom: 12 }}>
        <Search size={14} style={{ position: "absolute", left: 10, top: 11, color: "var(--ink-soft)" }} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(idioma, "foodsView.buscar")}
          style={{ ...inputStyle, paddingLeft: 32, width: "100%" }}
        />
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        <button
          onClick={() => fileInputRef.current && fileInputRef.current.click()}
          style={{
            fontFamily: FUENTE_TEXTO,
            fontSize: 13, fontWeight: 700, color: "var(--green-dark)", background: "var(--green-soft)",
            border: "none", borderRadius: 8, padding: "9px 14px",
            display: "flex", alignItems: "center", gap: 6, flexShrink: 0,
          }}
        >
          <Camera size={14} /> {t(idioma, "foodsView.anadirConFoto")}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          style={{ display: "none" }}
        />
        <button
          onClick={onNew}
          style={{
            fontFamily: FUENTE_TEXTO,
            fontSize: 13, fontWeight: 700, color: "#fff", background: "var(--green)",
            border: "none", borderRadius: 8, padding: "9px 14px",
            display: "flex", alignItems: "center", gap: 6, flexShrink: 0,
          }}
        >
          <Plus size={14} /> {t(idioma, "foodsView.nuevoAlimento")}
        </button>
        {/* Compartir el catálogo como texto o imagen (antes, un PDF con window.print). */}
        {foods.length > 0 && (
          <BotonCompartir
            construirDocumento={(formato) => documentoCatalogo(foods, categorias, bucketKeyFor, idioma, formato)}
            nombreArchivo="catalogo-alimentos.png"
            idioma={idioma}
          />
        )}
      </div>
      {errorFoto && (
        <div role="alert" style={{ fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--rust)", margin: "-8px 0 14px" }}>
          {t(idioma, "foto.errorPreparar")}
        </div>
      )}

      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11.5, color: "var(--ink-soft)", marginBottom: 8 }}>
        {t(idioma, "foodsView.deTotal", { n: totalVisible, total: foods.length })}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {grupos.map(({ cat, items }) => {
          const abierta = estaAbierta(cat.key);
          return (
            <div key={cat.key}>
              <button
                onClick={() => alternar(cat.key)}
                style={{
                  display: "flex", alignItems: "center", gap: 9, width: "100%", textAlign: "left",
                  fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: 700,
                  padding: "10px 10px", borderRadius: 8, border: "none", cursor: "pointer",
                  background: abierta ? "var(--green-soft)" : "transparent",
                  color: abierta ? "var(--green-dark)" : "var(--ink)",
                }}
              >
                <span style={{ fontSize: 17, flexShrink: 0 }}>{cat.emoji}</span>
                <span style={{ flex: 1 }}>{t(idioma, cat.labelKey)}</span>
                <span style={{ fontSize: 11.5, fontWeight: 500, color: "var(--ink-soft)" }}>({items.length})</span>
                <ChevronDown size={15} color="var(--ink-soft)" style={{ flexShrink: 0, transform: abierta ? "rotate(180deg)" : "none", transition: "transform 0.15s" }} />
              </button>

              {abierta && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginLeft: 15, borderLeft: "1.5px solid var(--line)", paddingLeft: 10, marginTop: 6, marginBottom: 6 }}>
                  {items.length === 0 && (
                    <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 12.5, color: "var(--ink-soft)", padding: "4px 2px" }}>
                      {t(idioma, "foodsView.categoriaVacia")}
                    </div>
                  )}
                  {items.map((f) => {
                    const uses = usageCount(f.id);
                    return (
                      <div
                        key={f.id}
                        style={{
                          background: "var(--card)", border: "1px solid var(--line)", borderRadius: 10,
                          padding: "11px 13px",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 14.5, lineHeight: 1.3 }}>{f.emoji ? `${f.emoji} ` : ""}{f.name}</div>
                            <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 10.5, color: "var(--ink-soft)", marginTop: 3 }}>
                              {f.fuente}
                              {uses > 0 && (
                                <span style={{ color: "var(--green)", fontWeight: 700 }}>
                                  {" · "}<Link2 size={9} style={{ verticalAlign: "middle" }} /> {t(idioma, "foodsView.usadoEn", { n: uses })}
                                </span>
                              )}
                            </div>
                          </div>
                          <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                            <IconBtn onClick={() => onEdit(f)}><Pencil size={13} /></IconBtn>
                            <IconBtn onClick={() => onDelete(f)}><Trash2 size={13} /></IconBtn>
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: 6, marginTop: 9, flexWrap: "wrap" }}>
                          <MacroPill label="kcal" value={f.kcal} color="var(--rust)" bg="var(--rust-soft)" />
                          <MacroPill label={t(idioma, "macro.letra.prot")} value={`${f.prot} g`} color="var(--macro-prot-texto)" bg="var(--macro-prot-suave)" />
                          <MacroPill label={t(idioma, "macro.letra.grasa")} value={`${f.fat} g`} color="var(--macro-grasa-texto)" bg="var(--macro-grasa-suave)" />
                          <MacroPill label={t(idioma, "macro.letra.carb")} value={`${f.carb} g`} color="var(--macro-carb-texto)" bg="var(--macro-carb-suave)" />
                          <span style={{ fontFamily: FUENTE_TEXTO, fontSize: 10, color: "var(--ink-soft)", alignSelf: "center" }}>
                            {t(idioma, "foodsView.por100g")}
                          </span>
                        </div>
                        {(f.grasaSaturada !== undefined || f.azucares !== undefined || f.fibra !== undefined || f.sal !== undefined) && (
                          <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 10, color: "var(--ink-soft)", marginTop: 6 }}>
                            {[
                              f.grasaSaturada !== undefined && t(idioma, "foodsView.saturada", { n: f.grasaSaturada }),
                              f.azucares !== undefined && t(idioma, "foodsView.azucares", { n: f.azucares }),
                              f.fibra !== undefined && t(idioma, "foodsView.fibra", { n: f.fibra }),
                              f.sal !== undefined && t(idioma, "foodsView.sal", { n: f.sal }),
                            ].filter(Boolean).join(" · ")}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        {grupos.length === 0 && (
          <div style={{
            border: "1.5px dashed var(--line)", borderRadius: 10, padding: "26px 16px",
            textAlign: "center", color: "var(--ink-soft)",
            fontFamily: FUENTE_TEXTO, fontSize: 13,
          }}>
            {t(idioma, "foodsView.sinCoincidencias", { query })}
          </div>
        )}
      </div>
    </>
  );
}

// El catálogo de alimentos como «documento» para compartirlo como texto o como imagen (BotonCompartir,
// ui/comun/compartir.jsx). Sustituye a la ficha imprimible (window.print), que salía con mal formato y en
// iPhone no se podía usar (Pablo, noviembre de 2026). Va por carpetas, en el mismo orden que la lista de la
// pantalla (las mismas `categorias` y `bucketKeyFor`, para que un alimento sin carpeta válida no se pierda), y
// por orden alfabético dentro de cada una, como iba el PDF.
// - Texto: todos los valores por 100 g que llevaba el PDF (kcal, proteína, grasa, carbohidratos, sal, azúcares,
//   fibra y saturadas) y el origen, para pegarlo donde se quiera.
// - Imagen: las kcal y los tres macros, con las mismas iniciales que las pastillas de la lista (macro.letra.*, en el
//   idioma de la cuenta: P, G y C en español; F de «fat» en inglés, K de «karbohidratoa» en euskera): con los
//   ocho valores la línea no cabría en el ancho de un móvil y el nombre del alimento se quedaría sin sitio.
function documentoCatalogo(foods, categorias, bucketKeyFor, idioma, formato) {
  const valoresTexto = (f) => [
    `${fmt(f.kcal)} kcal`,
    `${t(idioma, "printFoods.prot")} ${fmt(f.prot)}`,
    `${t(idioma, "printFoods.grasa")} ${fmt(f.fat)}`,
    `${t(idioma, "printFoods.carb")} ${fmt(f.carb)}`,
    `${t(idioma, "printFoods.sal")} ${fmt(f.sal)}`,
    `${t(idioma, "printFoods.azuc")} ${fmt(f.azucares)}`,
    `${t(idioma, "printFoods.fibra")} ${fmt(f.fibra)}`,
    `${t(idioma, "printFoods.sat")} ${fmt(f.grasaSaturada)}`,
    f.fuente ? `${t(idioma, "printFoods.origen")} ${f.fuente}` : null,
  ].filter(Boolean).join(" · ");
  const valoresImagen = (f) => `${fmt(f.kcal)} kcal · ${t(idioma, "macro.letra.prot")} ${fmt(f.prot)} · ${t(idioma, "macro.letra.grasa")} ${fmt(f.fat)} · ${t(idioma, "macro.letra.carb")} ${fmt(f.carb)}`;
  return {
    titulo: t(idioma, "printFoods.titulo"),
    subtitulo: t(idioma, "printFoods.resumen", { n: foods.length, fecha: formatFechaCorta(fechaISO(new Date()), idioma) }),
    secciones: categorias.map((cat) => ({
      titulo: t(idioma, cat.labelKey),
      lineas: foods
        .filter((f) => bucketKeyFor(f) === cat.key)
        .sort((a, b) => a.name.localeCompare(b.name, "es"))
        .map((f) => ({ texto: f.name, detalle: formato === "imagen" ? valoresImagen(f) : valoresTexto(f) })),
    })),
  };
}

export function FoodEditModal({ state, onClose, onSave, idioma }) {
  const existing = state.food;
  const [name, setName] = useState(existing ? existing.name : "");
  const [categoria, setCategoria] = useState(existing?.categoria || CATEGORIAS_ALIMENTOS[0].key);
  const [kcal, setKcal] = useState(existing ? existing.kcal : "");
  const [prot, setProt] = useState(existing ? existing.prot : "");
  const [fat, setFat] = useState(existing ? existing.fat : "");
  const [carb, setCarb] = useState(existing ? existing.carb : "");
  const [grasaSaturada, setGrasaSaturada] = useState(existing?.grasaSaturada ?? "");
  const [azucares, setAzucares] = useState(existing?.azucares ?? "");
  const [fibra, setFibra] = useState(existing?.fibra ?? "");
  const [sal, setSal] = useState(existing?.sal ?? "");
  const [fuente, setFuente] = useState(existing ? existing.fuente || "" : "");
  // Emoji propio (F3): se escribe o se pega lo que se quiera y al guardar se queda solo el primero
  // (primerEmoji). Vacío = el de la carpeta.
  const [emoji, setEmoji] = useState(existing ? existing.emoji || "" : "");
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState("");
  const [analyzed, setAnalyzed] = useState(false);

  // window.analyzeFoodPhoto solo existe en la versión web (conectada a Firebase AI Logic).
  // Dentro de Claude, esta función no está disponible y se mantiene el aviso de "rellena a mano".
  const canAnalyze = state.photo && typeof window !== "undefined" && typeof window.analyzeFoodPhoto === "function";

  async function handleAnalyze() {
    setAnalyzing(true);
    setAnalyzeError("");
    try {
      const result = await window.analyzeFoodPhoto(state.photo);
      if (result.kcal !== null && result.kcal !== undefined) setKcal(result.kcal);
      if (result.prot !== null && result.prot !== undefined) setProt(result.prot);
      if (result.fat !== null && result.fat !== undefined) setFat(result.fat);
      if (result.carb !== null && result.carb !== undefined) setCarb(result.carb);
      if (result.grasaSaturada !== null && result.grasaSaturada !== undefined) setGrasaSaturada(result.grasaSaturada);
      if (result.azucares !== null && result.azucares !== undefined) setAzucares(result.azucares);
      if (result.fibra !== null && result.fibra !== undefined) setFibra(result.fibra);
      if (result.sal !== null && result.sal !== undefined) setSal(result.sal);
      if (!fuente) setFuente("Foto (IA) — revisar");
      setAnalyzed(true);
    } catch (err) {
      setAnalyzeError(mensajeErrorFuncion(err, idioma, "fotos"));
    } finally {
      setAnalyzing(false);
    }
  }

  function toNumOrUndefined(v) {
    return v === "" || v === null || v === undefined ? undefined : Number(v);
  }

  // Se parte del alimento que se editaba (`...existing`): los campos de este formulario van todos, también los que se
  // dejan vacíos (`undefined`, que es «quitarlo»), y lo que el formulario no conoce (un campo de una versión más nueva de
  // la app) se queda como estaba en vez de borrarse (R4, S2b: se manda solo lo cambiado, ui/estado/catalogo.js).
  function handleSave() {
    if (!name.trim()) return;
    onSave({
      ...(existing || {}),
      id: existing ? existing.id : "f_" + uid(),
      name: name.trim(),
      categoria,
      emoji: primerEmoji(emoji),
      kcal: Number(kcal) || 0,
      prot: Number(prot) || 0,
      fat: Number(fat) || 0,
      carb: Number(carb) || 0,
      grasaSaturada: toNumOrUndefined(grasaSaturada),
      azucares: toNumOrUndefined(azucares),
      fibra: toNumOrUndefined(fibra),
      sal: toNumOrUndefined(sal),
      fuente: fuente.trim() || "Manual",
    });
  }

  return (
    <ModalShell onClose={onClose} title={state.mode === "new" ? t(idioma, "foodEditModal.nuevoAlimento") : t(idioma, "foodEditModal.editarAlimento")}>
      {state.photo && (
        <div style={{ marginBottom: 14 }}>
          <img
            src={state.photo}
            alt={t(idioma, "foodEditModal.fotoAlt")}
            style={{ width: "100%", maxHeight: 180, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line)" }}
          />

          {canAnalyze ? (
            <>
              <button
                onClick={handleAnalyze}
                disabled={analyzing}
                style={{
                  width: "100%", marginTop: 8, padding: "9px 12px", borderRadius: 8, border: "none",
                  background: "var(--green)", color: "#fff", fontWeight: 700, fontSize: 13,
                  fontFamily: FUENTE_TEXTO, display: "flex",
                  alignItems: "center", justifyContent: "center", gap: 6, cursor: analyzing ? "default" : "pointer",
                  opacity: analyzing ? 0.7 : 1,
                }}
              >
                {analyzing ? t(idioma, "foodEditModal.leyendoEtiqueta") : analyzed ? t(idioma, "foodEditModal.volverALeer") : t(idioma, "foodEditModal.leerDeFoto")}
              </button>
              {analyzeError && (
                <div style={{
                  fontFamily: FUENTE_TEXTO, fontSize: 11, color: "var(--rust)",
                  background: "var(--rust-soft)", borderRadius: 6, padding: "7px 10px", marginTop: 8,
                }}>
                  {analyzeError}
                </div>
              )}
              {analyzed && !analyzeError && (
                <div style={{
                  fontFamily: FUENTE_TEXTO, fontSize: 11, color: "var(--green-dark)",
                  background: "var(--green-soft)", borderRadius: 6, padding: "7px 10px", marginTop: 8,
                }}>
                  {t(idioma, "foodEditModal.datosRellenados")}
                </div>
              )}
            </>
          ) : (
            <div
              style={{
                fontFamily: FUENTE_TEXTO, fontSize: 11, color: "var(--mustard-dark)",
                background: "var(--mustard-soft)", borderRadius: 6, padding: "7px 10px", marginTop: 8,
                display: "flex", alignItems: "center", gap: 6,
              }}
            >
              <AlertCircle size={12} style={{ flexShrink: 0 }} />
              {t(idioma, "foodEditModal.lecturaNoDisponible")}
            </div>
          )}
        </div>
      )}

      <Field label={t(idioma, "foodEditModal.nombre")}>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} style={inputStyle} placeholder={t(idioma, "foodEditModal.nombrePlaceholder")} />
      </Field>

      <Field label={t(idioma, "foodEditModal.categoria")}>
        <select value={categoria} onChange={(e) => setCategoria(e.target.value)} style={inputStyle}>
          {CATEGORIAS_ALIMENTOS.map((c) => (
            <option key={c.key} value={c.key}>{c.emoji} {t(idioma, c.labelKey)}</option>
          ))}
        </select>
      </Field>

      <Field label={t(idioma, "foodEditModal.emoji")}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <input
            value={emoji}
            onChange={(e) => setEmoji(e.target.value)}
            onBlur={() => setEmoji((v) => primerEmoji(v))}
            aria-label={t(idioma, "foodEditModal.emoji")}
            placeholder={emojiCarpeta(categoria)}
            style={{ ...inputStyle, width: 64, textAlign: "center", fontSize: 22, padding: "4px 6px" }}
          />
          <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, color: "var(--ink-soft)", lineHeight: 1.4 }}>
            {t(idioma, "foodEditModal.emojiAyuda", { emoji: emojiCarpeta(categoria) })}
          </div>
        </div>
      </Field>

      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, color: "var(--ink-soft)", marginBottom: 8 }}>
        {t(idioma, "foodEditModal.valoresPor100g")}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <Field label={t(idioma, "foodEditModal.calorias")}>
          <input type="number" value={kcal} onChange={(e) => setKcal(e.target.value)} style={inputStyle} />
        </Field>
        <Field label={t(idioma, "foodEditModal.proteina")}>
          <input type="number" step="0.1" value={prot} onChange={(e) => setProt(e.target.value)} style={inputStyle} />
        </Field>
        <Field label={t(idioma, "foodEditModal.grasa")}>
          <input type="number" step="0.1" value={fat} onChange={(e) => setFat(e.target.value)} style={inputStyle} />
        </Field>
        <Field label={t(idioma, "foodEditModal.carbohidratos")}>
          <input type="number" step="0.1" value={carb} onChange={(e) => setCarb(e.target.value)} style={inputStyle} />
        </Field>
      </div>

      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.5, margin: "14px 0 8px" }}>
        {t(idioma, "foodEditModal.detalleAdicional")}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <Field label={t(idioma, "foodEditModal.saturadas")}>
          <input type="number" step="0.1" value={grasaSaturada} onChange={(e) => setGrasaSaturada(e.target.value)} style={inputStyle} placeholder="—" />
        </Field>
        <Field label={t(idioma, "foodEditModal.azucares")}>
          <input type="number" step="0.1" value={azucares} onChange={(e) => setAzucares(e.target.value)} style={inputStyle} placeholder="—" />
        </Field>
        <Field label={t(idioma, "foodEditModal.fibra")}>
          <input type="number" step="0.1" value={fibra} onChange={(e) => setFibra(e.target.value)} style={inputStyle} placeholder="—" />
        </Field>
        <Field label={t(idioma, "foodEditModal.sal")}>
          <input type="number" step="0.01" value={sal} onChange={(e) => setSal(e.target.value)} style={inputStyle} placeholder="—" />
        </Field>
      </div>

      <Field label={t(idioma, "foodEditModal.fuente")}>
        <input value={fuente} onChange={(e) => setFuente(e.target.value)} style={inputStyle} placeholder={t(idioma, "foodEditModal.fuentePlaceholder")} />
      </Field>

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
        <ModalBtn onClick={onClose} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
        <ModalBtn onClick={handleSave} variant="solid">{t(idioma, "common.guardar")}</ModalBtn>
      </div>
    </ModalShell>
  );
}

export function ConfirmFoodDeleteModal({ food, usedBy, onCancel, onConfirm, idioma }) {
  return (
    <ModalShell onClose={onCancel} title={t(idioma, "confirmFoodDelete.titulo")}>
      <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, color: "var(--ink)", margin: 0 }}>
        {t(idioma, "confirmFoodDelete.textoPre")}<strong>{food.name}</strong>{t(idioma, "confirmFoodDelete.textoPost")}
      </p>
      {usedBy.length > 0 && (
        <div
          style={{
            background: "var(--rust-soft)", borderLeft: "3px solid var(--rust)", borderRadius: 4,
            padding: "10px 12px", marginTop: 12,
            fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--rust)",
          }}
        >
          {t(idioma, "confirmFoodDelete.enlazado", { n: usedBy.length, plural: usedBy.length > 1 ? "s" : "", lista: usedBy.map((i) => i.name).join(", ") })}
        </div>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
        <ModalBtn onClick={onCancel} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
        <ModalBtn onClick={onConfirm} variant="danger">{t(idioma, "confirmFoodDelete.titulo")}</ModalBtn>
      </div>
    </ModalShell>
  );
}
