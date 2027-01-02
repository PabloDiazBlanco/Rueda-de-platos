// ---------- ui/entreno/editor-rutina.jsx ----------
// Editor de una rutina (destino `entreno-rutina`, con `params: { id }`; id null = nueva). Cada ejercicio es una fila plegada (ui/entreno/ejercicio-rutina.jsx):
// se toca para ver sus series y su descanso, y lo demás (subir, bajar, la nota, la superserie, quitarlo) está en su ⋮. El nombre y la carpeta, que casi nunca
// se tocan, en el ⋮ de la rutina; en una nueva, el nombre sale a la vista, porque hay que ponerlo. «Ejercicio» y «Guardar» no se mueven de abajo.
// Se edita una copia y solo se guarda al pulsar «Guardar», para poder salir sin tocar nada.
// El descanso es de cada ejercicio (G3, 25-oct-2026): al añadirlo entra con el de su ficha o el de los ajustes.
// Superseries (G11): «Superserie con…» elige el otro, esté donde esté, y «Sacar de la superserie» lo deshace.
// Añadir ejercicios abre el gimnasio dibujado (bloque FitDraft, 26-oct-2026; ui/entreno/mapa-rutina.jsx): la
// rutina se ve como una ruta con sus paradas; desde ahí, «Buscar» abre el selector de siempre.
import React, { useRef, useState } from "react";
import { Plus, ArrowUp, ArrowDown, Link2, Link2Off, MoreVertical, StickyNote, Trash2 } from "lucide-react";
import { t } from "i18n";
import { conIdsDePantalla, grupoDe, separarSuperserie, sinIdsDePantalla, superserieCon } from "entreno-sesion";
import { inputStyle } from "../comun/modal.jsx";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";
import { useSinGuardar } from "../comun/a-medias.js";
import { ALTO_BARRA, useEscribiendo } from "../marco/barra-inferior.jsx";
import { BotonPrincipal, BotonSecundario, TextoSuave, nombreDe, HojaInferior, OpcionHoja } from "./comun.jsx";
import { EjercicioRutina } from "./ejercicio-rutina.jsx";
import { HojaSuperserieCon } from "./superserie.jsx";
import { SelectorEjercicio } from "./selector-ejercicio.jsx";
import { HojaTipoSerie } from "./fila-serie.jsx";
import { HojaDescanso } from "./descanso.jsx";
import { CapaMapaRutina } from "./mapa-rutina.jsx";
import { ALTO_PASTILLA } from "./pastilla.jsx";

const copiar = (x) => JSON.parse(JSON.stringify(x));
const rutinasDe = (entreno) => (entreno.catalogo && entreno.catalogo.rutinas) || [];
const TRES_SERIES = [{ tipo: "normal" }, { tipo: "normal" }, { tipo: "normal" }];

// Cada ejercicio nuevo empieza con lo de la última vez (si lo hay) o con tres series normales.
function nuevoEjercicio(entreno, ejercicioId) {
  const anterior = entreno.anteriorDe(ejercicioId);
  const series = anterior.length
    ? anterior.map((a) => ({ tipo: a.tipo || "normal", kg: a.kg ?? null, reps: a.reps ?? null, seg: a.seg ?? null, km: a.km ?? null }))
    : copiar(TRES_SERIES);
  return { ejercicioId, descansoSeg: entreno.descansoInicial(ejercicioId), nota: "", series };
}

// La rutina que se edita y todo lo que se le puede hacer. Por dentro, cada ejercicio y cada serie llevan un `idPantalla` (logica/entreno-sesion.js):
// dice cuál está abierto y a cuál pertenece cada casilla aunque se muevan o se quiten otros. No se guarda: `limpia` es la rutina sin ellos.
function useRutina(existente) {
  const [rutina, setRutina] = useState(() => conIdsDePantalla(existente ? copiar(existente) : { id: null, nombre: "", ejercicios: [] }));
  const conEjercicios = (fn) => setRutina((r) => conIdsDePantalla({ ...r, ejercicios: fn(r.ejercicios) }));
  const cambiar = (id, fn) => conEjercicios((lista) => lista.map((re) => (re.idPantalla === id ? { ...re, ...fn(re) } : re)));
  const cambiarSeries = (id, fn) => cambiar(id, (re) => ({ series: fn(re.series) }));
  return {
    rutina, limpia: sinIdsDePantalla(rutina), conEjercicios, cambiar,
    poner: (cambios) => setRutina((r) => ({ ...r, ...cambios })),
    quitar: (id) => conEjercicios((lista) => lista.filter((re) => re.idPantalla !== id)),
    mover: (i, delta) => conEjercicios((lista) => {
      const otra = [...lista];
      [otra[i], otra[i + delta]] = [otra[i + delta], otra[i]];
      return otra;
    }),
    // Una serie más, como la última; sin su `idPantalla`, para que se le ponga el suyo.
    anadirSerie: (id) => cambiarSeries(id, (series) => [...series, { ...(series[series.length - 1] || {}), tipo: "normal", idPantalla: undefined }]),
    quitarSerie: (id, serie) => cambiarSeries(id, (series) => series.filter((s) => s.idPantalla !== serie)),
    cambiarSerie: (id, serie, cambios) => cambiarSeries(id, (series) => series.map((s) => (s.idPantalla === serie ? { ...s, ...cambios } : s))),
  };
}

const ROTULO = { display: "block", marginBottom: 5, fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: 700, color: "var(--ink-soft)" };
const CASILLA = { ...inputStyle, minHeight: 48, borderRadius: 12, fontSize: 16, scrollMarginBottom: 100 };

function CampoNombre({ caja, nombre, error, onCambio, idioma }) {
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <label>
        <span style={ROTULO}>{t(idioma, "entreno.rutinas.nombre")}</span>
        <input ref={caja} value={nombre} onChange={(e) => onCambio(e.target.value)} aria-invalid={error || undefined} placeholder={t(idioma, "entreno.rutinas.nombrePlaceholder")} style={CASILLA} />
      </label>
      {error && <div role="alert"><TextoSuave style={{ color: "var(--rust)", marginTop: 4 }}>{t(idioma, "entreno.rutinas.nombreObligatorio")}</TextoSuave></div>}
    </div>
  );
}

// La carpeta (opcional C11) solo agrupa las rutinas en su lista; se elige entre las que ya hay o se escribe una nueva.
function CampoCarpeta({ carpeta, entreno, onCambio, idioma }) {
  const carpetas = [...new Set(rutinasDe(entreno).map((r) => (r.carpeta || "").trim()).filter(Boolean))];
  return (
    <label style={{ display: "block", margin: "14px 0 4px" }}>
      <span style={ROTULO}>{t(idioma, "entreno.rutinas.carpeta")}</span>
      <input value={carpeta || ""} onChange={(e) => onCambio(e.target.value)} list="carpetas-rutinas" placeholder={t(idioma, "entreno.rutinas.carpetaPlaceholder")} style={CASILLA} />
      <datalist id="carpetas-rutinas">{carpetas.map((c) => <option key={c} value={c} />)}</datalist>
    </label>
  );
}

// Arriba, el nombre de la rutina y su ⋮. En una nueva, el nombre es la casilla donde se escribe.
function Arriba({ existente, rutina, campoNombre, onMenu, idioma }) {
  return (
    <div style={{ display: "flex", alignItems: existente ? "center" : "flex-start", gap: 6, marginBottom: 14 }}>
      {existente
        ? <h2 style={{ flex: 1, minWidth: 0, margin: 0, fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 24, lineHeight: 1.2, color: "var(--green-dark)", overflowWrap: "anywhere" }}>{rutina.nombre.trim() || t(idioma, "entreno.rutinas.nombre")}</h2>
        : campoNombre}
      <button
        type="button" onClick={onMenu} aria-label={t(idioma, "entreno.rutinas.opciones")}
        style={{ display: "grid", placeItems: "center", flexShrink: 0, width: 44, height: 44, marginTop: existente ? 0 : 24, padding: 0, border: "none", background: "none", color: "var(--green-dark)" }}
      >
        <MoreVertical size={22} aria-hidden="true" />
      </button>
    </div>
  );
}

// «Ejercicio» y «Guardar», quietos abajo: la barra (y la pastilla de un entreno a medias) flotan encima de su franja. Mientras se escribe se
// esconden ellas, y la franja se encoge. El hueco de la página, para que el último ejercicio no quede debajo.
function Pie({ entreno, onAnadir, onGuardar, idioma }) {
  const escribiendo = useEscribiendo();
  const debajo = escribiendo ? 10 : ALTO_BARRA + (entreno.borrador ? ALTO_PASTILLA : 0);
  return (
    <>
      <div style={{ height: 70 }} />
      <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 19, padding: `10px var(--margen) calc(${debajo}px + env(safe-area-inset-bottom))`, borderTop: "1px solid var(--line)", background: "var(--card)" }}>
        <div style={{ display: "flex", gap: 10, maxWidth: 720, margin: "0 auto" }}>
          <BotonSecundario onClick={onAnadir} aria-label={t(idioma, "entreno.sesion.anadirEjercicio")} style={{ flex: 1, minHeight: 48, borderColor: "var(--green)", borderRadius: 14, fontSize: 15 }}>
            <Plus size={16} strokeWidth={3} aria-hidden="true" /> {t(idioma, "entreno.rutinas.ejercicio")}
          </BotonSecundario>
          <BotonPrincipal onClick={onGuardar} style={{ flex: 1, borderRadius: 14 }}>{t(idioma, "common.guardar")}</BotonPrincipal>
        </div>
      </div>
    </>
  );
}

// El ⋮ de un ejercicio: lo que se hace de vez en cuando. `onHoja(tipo)` pasa a otra hoja.
function MenuEjercicio({ edicion, re, i, titulo, onHoja, onCerrar, idioma }) {
  const { rutina, mover, quitar, conEjercicios } = edicion;
  const y = (fn) => () => { fn(); onCerrar(); };
  return (
    <HojaInferior titulo={titulo} onCerrar={onCerrar} idioma={idioma}>
      {i > 0 && <OpcionHoja icono={ArrowUp} onClick={y(() => mover(i, -1))}>{t(idioma, "entreno.rutinas.subir")}</OpcionHoja>}
      {i < rutina.ejercicios.length - 1 && <OpcionHoja icono={ArrowDown} onClick={y(() => mover(i, 1))}>{t(idioma, "entreno.rutinas.bajar")}</OpcionHoja>}
      <OpcionHoja icono={StickyNote} onClick={() => onHoja("nota")} detalle={re.nota || null}>{t(idioma, "entreno.rutinas.nota")}</OpcionHoja>
      {rutina.ejercicios.length > 1 && <OpcionHoja icono={Link2} onClick={() => onHoja("superserie")}>{t(idioma, "entreno.superserie.con")}</OpcionHoja>}
      {grupoDe(rutina.ejercicios, i) && <OpcionHoja icono={Link2Off} onClick={y(() => conEjercicios((lista) => separarSuperserie(lista, i)))}>{t(idioma, "entreno.superserie.separar")}</OpcionHoja>}
      <OpcionHoja icono={Trash2} peligro onClick={y(() => quitar(re.idPantalla))}>{t(idioma, "entreno.rutinas.quitar")}</OpcionHoja>
    </HojaInferior>
  );
}

// La hoja abierta de un ejercicio, si hay una. Lo que se cambia en ellas va a la copia que se edita, así que cerrarlas no pierde nada.
function HojaDelEjercicio({ hoja, setHoja, edicion, entreno, idioma }) {
  const { rutina, cambiar, cambiarSerie, quitarSerie, conEjercicios } = edicion;
  const i = rutina.ejercicios.findIndex((re) => re.idPantalla === hoja.id);
  const re = rutina.ejercicios[i];
  if (!re) return null;
  const onCerrar = () => setHoja(null);
  const comun = { titulo: nombreDe(entreno, re.ejercicioId, idioma), onCerrar, idioma };
  if (hoja.tipo === "menu") return <MenuEjercicio {...comun} edicion={edicion} re={re} i={i} onHoja={(tipo) => setHoja({ tipo, id: hoja.id })} />;
  if (hoja.tipo === "nota") {
    return (
      <HojaInferior {...comun} pie={<BotonPrincipal onClick={onCerrar}>{t(idioma, "entreno.descanso.listo")}</BotonPrincipal>}>
        <label>
          <span style={ROTULO}>{t(idioma, "entreno.rutinas.nota")}</span>
          <input value={re.nota || ""} onChange={(e) => cambiar(hoja.id, () => ({ nota: e.target.value }))} placeholder={t(idioma, "entreno.rutinas.notaPlaceholder")} style={CASILLA} />
        </label>
      </HojaInferior>
    );
  }
  if (hoja.tipo === "descanso") {
    return (
      <HojaDescanso
        {...comun} segundos={re.descansoSeg ?? entreno.descansoInicial(re.ejercicioId)} ayuda={t(idioma, "entreno.descanso.ayudaRutina")}
        onElegir={(descansoSeg) => cambiar(hoja.id, () => ({ descansoSeg }))}
      />
    );
  }
  if (hoja.tipo === "superserie") {
    return (
      <HojaSuperserieCon
        lista={rutina.ejercicios} indice={i} nombre={(otro) => nombreDe(entreno, otro.ejercicioId, idioma)} onCerrar={onCerrar} idioma={idioma}
        onElegir={(k) => { conEjercicios((lista) => superserieCon(lista, i, k)); onCerrar(); }}
      />
    );
  }
  const serie = re.series.find((s) => s.idPantalla === hoja.serie);
  return serie ? (
    <HojaTipoSerie
      serie={serie} onCerrar={onCerrar} idioma={idioma}
      onElegir={(tipo) => { cambiarSerie(hoja.id, hoja.serie, { tipo }); onCerrar(); }}
      onQuitar={() => { quitarSerie(hoja.id, hoja.serie); onCerrar(); }}
    />
  ) : null;
}

// Añadir ejercicios: el gimnasio dibujado y, desde él, el selector con buscador.
function Anadir({ que, setQue, edicion, entreno, idioma }) {
  const { rutina, conEjercicios } = edicion;
  const anadir = (ids) => conEjercicios((lista) => [...lista, ...ids.map((id) => nuevoEjercicio(entreno, id))]);
  if (que === "selector") return <SelectorEjercicio entreno={entreno} idioma={idioma} onCerrar={() => setQue("mapa")} onElegir={(ids) => { anadir(ids); setQue("mapa"); }} />;
  return (
    <CapaMapaRutina
      entreno={entreno} idioma={idioma} ejercicioIds={rutina.ejercicios.map((e) => e.ejercicioId)}
      onAnadir={(id) => anadir([id])}
      // Desde el mapa, «✓» quita la última vez que sale ese ejercicio en la rutina.
      onQuitar={(id) => conEjercicios((lista) => {
        const ultimo = lista.map((e) => e.ejercicioId).lastIndexOf(id);
        return lista.filter((_, k) => k !== ultimo);
      })}
      onBuscar={() => setQue("selector")}
      onCerrar={() => setQue(null)}
    />
  );
}

export function EditorRutinaView({ entreno, idioma, volverA, params }) {
  // La rutina tal como estaba al abrir el editor (R4, S3b): al guardar se manda solo lo cambiado desde ella, aunque entretanto
  // otro aparato la haya cambiado en otras cosas. Null si se abrió para crear.
  const [antes] = useState(() => {
    const r = params && params.id && rutinasDe(entreno).find((x) => x.id === params.id);
    return r ? copiar(r) : null;
  });
  const edicion = useRutina(antes);
  const { rutina, limpia, poner } = edicion;
  const [abiertos, setAbiertos] = useState({}); // por idPantalla; al entrar, todo plegado
  const [hoja, setHoja] = useState(null); // { tipo: "menu" | "nota" | "descanso" | "superserie" | "serie", id, serie? } | { tipo: "rutina" }
  const [anadiendo, setAnadiendo] = useState(null); // "mapa" | "selector"
  const [sinNombre, setSinNombre] = useState(false);
  const cajaNombre = useRef(null);
  useSinGuardar(limpia); // al guardar se sale de aquí

  function guardar() {
    const nombre = rutina.nombre.trim();
    if (!nombre) {
      setSinNombre(true);
      if (antes) setHoja({ tipo: "rutina" });
      else cajaNombre.current.focus();
      return;
    }
    entreno.guardarRutina({ ...limpia, nombre, carpeta: (rutina.carpeta || "").trim() || null }, antes);
    volverA("entreno-rutinas");
  }

  const campoNombre = <CampoNombre caja={cajaNombre} nombre={rutina.nombre} error={sinNombre} onCambio={(nombre) => { poner({ nombre }); setSinNombre(false); }} idioma={idioma} />;
  return (
    // El mismo ancho máximo que el pie: en el ordenador, las filas irían de lado a lado.
    <div style={{ maxWidth: 720, margin: "0 auto" }}>
      <Arriba existente={!!antes} rutina={rutina} campoNombre={campoNombre} onMenu={() => setHoja({ tipo: "rutina" })} idioma={idioma} />
      {!rutina.ejercicios.length && <TextoSuave style={{ margin: "8px 0 12px" }}>{t(idioma, "entreno.rutinas.anadeEjercicios")}</TextoSuave>}
      {rutina.ejercicios.map((re, i) => {
        const id = re.idPantalla;
        const abrirHoja = (tipo, serie) => setHoja({ tipo, id, serie });
        return (
          <EjercicioRutina
            key={id} re={re} grupo={grupoDe(rutina.ejercicios, i)} posicion={i} abierto={!!abiertos[id]} entreno={entreno} idioma={idioma}
            onAbrir={() => setAbiertos((a) => ({ ...a, [id]: !a[id] }))}
            onMenu={() => abrirHoja("menu")} onDescanso={() => abrirHoja("descanso")} onTipo={(serie) => abrirHoja("serie", serie.idPantalla)}
            onCambiarSerie={(serie, cambios) => edicion.cambiarSerie(id, serie.idPantalla, cambios)}
            onAnadirSerie={() => edicion.anadirSerie(id)}
          />
        );
      })}
      <Pie entreno={entreno} onAnadir={() => setAnadiendo("mapa")} onGuardar={guardar} idioma={idioma} />

      {anadiendo && <Anadir que={anadiendo} setQue={setAnadiendo} edicion={edicion} entreno={entreno} idioma={idioma} />}
      {hoja && hoja.tipo === "rutina" && (
        <HojaInferior
          titulo={t(idioma, antes ? "entreno.rutinas.nombreYCarpeta" : "entreno.rutinas.opciones")} onCerrar={() => setHoja(null)} idioma={idioma}
          pie={<BotonPrincipal onClick={() => setHoja(null)}>{t(idioma, "entreno.descanso.listo")}</BotonPrincipal>}
        >
          {antes && campoNombre}
          <CampoCarpeta carpeta={rutina.carpeta} entreno={entreno} onCambio={(carpeta) => poner({ carpeta })} idioma={idioma} />
        </HojaInferior>
      )}
      {hoja && hoja.id && <HojaDelEjercicio hoja={hoja} setHoja={setHoja} edicion={edicion} entreno={entreno} idioma={idioma} />}
    </div>
  );
}
