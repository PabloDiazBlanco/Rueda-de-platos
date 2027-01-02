// ---------- ui/entreno/terminar.jsx ----------
// «Terminar entreno» (diseño, §4.3): el resumen antes de guardar. A la vista, lo justo: los cuatro datos, los récords batidos en una línea discreta, sin
// confeti, el mapa y «¿cómo de duro fue?» (del 1 al 10, de cuarto en cuarto, opcional); y, si venía de una rutina y hoy cambió su estructura, la opción de
// pasar esos cambios a la rutina. Lo que casi nunca se toca (nombre, nota privada, gimnasio y fecha, por si se apunta después) está en «Añadir más», que
// dice lo que ya hay puesto; compartir y descartar, en el ⋮. Sin foto, ni descripción pública, ni visibilidad: lo que se quitó de las apps de las capturas.
// Compartir reutiliza BotonCompartir (texto o imagen), que una reseña de Strong pedía justo para «copiar el resumen a Strava».
import React, { useState, useRef } from "react";
import { MoreVertical, Trash2 } from "lucide-react";
import { t } from "i18n";
import { camposDeTipo, GIMNASIOS_HABITUALES } from "entreno-ejercicios";
import {
  resumenSesion, mejoresDeEjercicioEnSesion, recordsBatidos, seriesPorMusculo, anioEntrenoValido, ANIO_MIN_ENTRENO, ANIO_MAX_ENTRENO,
} from "entreno-calculo";
import { terminarSesion, cambiosEstructurales, esfuerzoDe, esfuerzoAGuardar, ESFUERZO_MIN, ESFUERZO_MAX, ESFUERZO_PASO } from "entreno-sesion";
import { Field, inputStyle, ModalShell, ModalBtn } from "../comun/modal.jsx";
import { FilaAccion, FilaInterruptor, Grupo } from "../comun/filas.jsx";
import { useHaCambiado } from "../comun/a-medias.js";
import { BotonCompartir } from "../comun/compartir.jsx";
import { MapaCorporal } from "../comun/mapa-corporal.jsx";
import { LineaArrastrable } from "../comun/linea.jsx";
import { MasMenos } from "../comun/mas-menos.jsx";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";
import {
  CapaCompleta, BotonPrincipal, BotonTexto, HojaInferior, OpcionHoja, TextoSuave, duracionTexto, textoPeso, textoVolumen, textoDistancia, nombreDe,
  formatoNumero, pesoAPantalla, reloj, fechaCorta, fechaLarga,
} from "./comun.jsx";
import { etiquetasSeries } from "./fila-serie.jsx";

const CAJA = { background: "var(--card)", border: "1px solid var(--line)", borderRadius: 16, marginBottom: 12 };

// Los músculos trabajados en un entreno (27-oct-2026, petición del usuario): el mapa corporal grande con las
// series por músculo de esa sesión (principal 1, cada secundario 0,5, como en Progreso). Sale al terminar y en
// el detalle de cada entreno del historial. Si solo hubo cardio (no cuenta), no se enseña. `breve`: más pequeño y sin título ni escala, al terminar.
export function MapaSesion({ sesion, entreno, idioma, breve }) {
  const valores = seriesPorMusculo([sesion], entreno.ejercicioDe, null, null);
  if (!Object.values(valores).some((n) => n > 0)) return null;
  if (breve) {
    return (
      <div style={{ ...CAJA, padding: "10px 14px" }}>
        <MapaCorporal tamano="mediano" leyenda={null} valores={valores} perfil={entreno.perfil} idioma={idioma} etiqueta={t(idioma, "entreno.detalle.mapa")} />
      </div>
    );
  }
  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 10, padding: "10px 12px", margin: "10px 0 14px" }}>
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase", color: "var(--ink-soft)", marginBottom: 4 }}>
        {t(idioma, "entreno.detalle.mapa")}
      </div>
      <MapaCorporal valores={valores} perfil={entreno.perfil} idioma={idioma} etiqueta={t(idioma, "entreno.detalle.mapa")} />
    </div>
  );
}

// «AAAA-MM-DDTHH:MM» en hora local (lo que entiende <input type="datetime-local">) y vuelta a ISO.
function aLocal(iso) {
  const d = new Date(iso);
  const dos = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

// Una serie en texto corto, según el tipo de ejercicio: «62,5 kg × 8», «× 12», «45 s», «3 km · 20 min».
export function textoSerie(sr, tipo, ajustes, idioma) {
  const partes = [];
  camposDeTipo(tipo).forEach((c) => {
    const v = sr[c];
    if (v === null || v === undefined) return;
    if (c === "kg") partes.push(`${tipo === "lastre_reps" ? "+" : tipo === "asistido_reps" ? "−" : ""}${formatoNumero(pesoAPantalla(v, ajustes.unidadPeso), idioma)} ${ajustes.unidadPeso}`);
    // Unilateral (27-oct-2026): «× 10/8», izquierda/derecha.
    else if (c === "reps") partes.push(sr.lados && (sr.repsIzq != null || sr.repsDer != null) ? `× ${sr.repsIzq ?? v}/${sr.repsDer ?? v}` : `× ${v}`);
    else if (c === "km") partes.push(textoDistancia(v, ajustes, idioma));
    else if (c === "seg") partes.push(tipo === "duracion" ? `${v} s` : reloj(v));
  });
  return partes.join(" ") + (sr.rir !== null && sr.rir !== undefined ? ` · RIR ${sr.rir}` : "");
}

// Texto de un récord: «1RM estimado 84,6 kg», «Mejor serie 62,5 kg × 8»...
export function textoRecord(clave, valor, ajustes, idioma) {
  const v = valor && typeof valor === "object" && clave !== "mejorSerie" ? valor.valor : valor;
  let cifra;
  if (clave === "mejorSerie") cifra = `${formatoNumero(pesoAPantalla(valor.kg, ajustes.unidadPeso), idioma)} ${ajustes.unidadPeso} × ${valor.reps}`;
  else if (clave === "pesoMax" || clave === "e1rm" || clave === "volumenSesion") cifra = textoPeso(v, ajustes, idioma);
  else if (clave === "segMax") cifra = reloj(v);
  else if (clave === "kmMax") cifra = textoDistancia(v, ajustes, idioma);
  else cifra = String(v);
  return `${t(idioma, "entreno.record." + clave)} ${cifra}`;
}

// Récords que bate una sesión (contra los del índice, antes de guardarla).
export function recordsDeSesion(sesion, entreno) {
  const lista = [];
  sesion.ejercicios.forEach((ej) => {
    const e = entreno.ejercicioDe(ej.ejercicioId);
    const mejores = mejoresDeEjercicioEnSesion(ej, e || "peso_reps", entreno.pesoCorporal);
    recordsBatidos(entreno.recordsDe(ej.ejercicioId), mejores).forEach((r) => lista.push({ ...r, ejercicioId: ej.ejercicioId }));
  });
  return lista;
}

// El «documento» para compartir una sesión (ver ui/comun/compartir.jsx): título, fecha y totales, y un
// apartado por ejercicio con sus series.
export function documentoSesion(sesion, entreno, idioma) {
  const r = resumenSesion(sesion, entreno.ejercicioDe, entreno.pesoCorporal);
  const ajustes = entreno.ajustes;
  return {
    titulo: sesion.nombre || t(idioma, "entreno.comun.sinNombre"),
    subtitulo: [fechaLarga(sesion.inicio, idioma), duracionTexto(r.duracionSeg, idioma), r.volumen > 0 ? textoVolumen(r.volumen, ajustes, idioma) : null].filter(Boolean).join(" · "),
    secciones: sesion.ejercicios.map((ej) => {
      const tipo = (entreno.ejercicioDe(ej.ejercicioId) || {}).tipo || "peso_reps";
      const hechas = ej.series.filter((sr) => sr.hecha);
      const etiquetas = etiquetasSeries(hechas);
      return {
        titulo: nombreDe(entreno, ej.ejercicioId, idioma),
        lineas: hechas.map((sr, i) => ({ etiqueta: etiquetas[i], texto: textoSerie(sr, tipo, ajustes, idioma) })),
      };
    }),
  };
}

// «¿Cómo de duro fue?», del 1 al 10: la línea para acercarse y − y + para acertar el cuarto. Es opcional: mientras no se toca enseña «—» y no se
// guarda nada, y «Dejar sin contestar» vuelve ahí. El número y lo de debajo ocupan lo mismo contestado o no: si no, la línea se movería bajo el dedo.
function CampoEsfuerzo({ valor, onCambiar, idioma }) {
  const pregunta = t(idioma, "entreno.terminar.duro");
  const comun = { valor, onCambio: onCambiar, min: ESFUERZO_MIN, max: ESFUERZO_MAX, paso: ESFUERZO_PASO, etiqueta: pregunta, idioma };
  const linea = useRef(null);
  // El botón de quitar desaparece al pulsarlo: el foco pasa a la línea, que un lector de pantalla lee entonces como «Sin contestar».
  function quitar() {
    onCambiar(null);
    const control = linea.current && linea.current.querySelector("input");
    if (control) control.focus({ preventScroll: true });
  }
  return (
    <div style={{ ...CAJA, padding: "10px 14px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
        <span aria-hidden="true" style={{ fontFamily: FUENTE_TEXTO, fontSize: 14, fontWeight: 700, minWidth: 0 }}>{pregunta}</span>
        <span style={{ flexShrink: 0, minWidth: 152, textAlign: "right" }}><MasMenos {...comun} soloPasos grande fondo="var(--green-soft)" /></span>
      </div>
      <div ref={linea}>
        <LineaArrastrable {...comun} extremos={[t(idioma, "entreno.terminar.duroMin"), t(idioma, "entreno.terminar.duroMax")]} />
      </div>
      <div style={{ display: "flex", alignItems: "center", minHeight: 44 }}>
        {valor === null
          ? <TextoSuave style={{ fontSize: 12 }}>{t(idioma, "entreno.terminar.duroAyuda")}</TextoSuave>
          : <BotonTexto onClick={quitar} style={{ minHeight: 44 }}>{t(idioma, "entreno.terminar.duroQuitar")}</BotonTexto>}
      </div>
    </div>
  );
}

// Los cuatro datos del entreno, en una línea. Con la letra muy grande bajan a dos.
function Datos({ resumen, entreno, idioma }) {
  const { ajustes } = entreno;
  const min = Math.round((resumen.duracionSeg || 0) / 60);
  const datos = [
    ["datoTiempo", min < 60 ? t(idioma, "entreno.comun.minutos", { n: min }) : t(idioma, "entreno.terminar.horas", { h: Math.floor(min / 60), m: String(min % 60).padStart(2, "0") })],
    [ajustes.unidadPeso === "lb" ? "datoLibras" : "datoKilos", formatoNumero(pesoAPantalla(resumen.volumen, ajustes.unidadPeso), idioma, 0)],
    [resumen.series === 1 ? "datoSerie1" : "datoSeries", resumen.series],
    [resumen.ejercicios === 1 ? "datoEjercicio1" : "datoEjercicios", resumen.ejercicios],
  ];
  return (
    <dl style={{ ...CAJA, display: "flex", flexWrap: "wrap", justifyContent: "space-around", gap: "8px 4px", margin: "0 0 12px", padding: "13px 8px 12px", textAlign: "center" }}>
      {datos.map(([clave, valor]) => (
        <div key={clave} style={{ display: "flex", flexDirection: "column-reverse", minWidth: "4em" }}>
          <dt style={{ fontFamily: FUENTE_TEXTO, fontSize: 12.5, color: "var(--ink-soft)" }}>{t(idioma, "entreno.terminar." + clave)}</dt>
          <dd style={{ margin: 0, fontFamily: FUENTE_TITULOS, fontSize: 19, lineHeight: 1.3, color: "var(--green-dark)" }}>{valor}</dd>
        </div>
      ))}
    </dl>
  );
}

// Los récords batidos, una línea por ejercicio con todos los suyos: uno solo puede batir cuatro a la vez.
function Records({ records, entreno, idioma }) {
  if (!records.length) return null;
  const porEjercicio = new Map();
  records.forEach((r) => porEjercicio.set(r.ejercicioId, [...(porEjercicio.get(r.ejercicioId) || []), textoRecord(r.clave, r.valor, entreno.ajustes, idioma)]));
  return (
    <div style={{ background: "var(--mustard-soft)", borderRadius: 16, marginBottom: 12, padding: "10px 15px", fontFamily: FUENTE_TEXTO, fontSize: 13.5, lineHeight: 1.45 }}>
      {[...porEjercicio].map(([id, textos]) => (
        <div key={id} style={{ padding: "1px 0" }}>
          <b>{t(idioma, "entreno.detalle.record")}</b> {t(idioma, "entreno.terminar.recordEn", { nombre: nombreDe(entreno, id, idioma), texto: textos.join(" · ") })}
        </div>
      ))}
    </div>
  );
}

// «Añadir más»: lo que casi nunca se toca. Plegado dice lo que ya hay puesto (el gimnasio de siempre, una nota escrita antes) o, si no hay nada, qué hay dentro.
function AnadirMas({ valores, poner, sesion, entreno, idioma }) {
  const [abierto, setAbierto] = useState(false);
  const { nota, gimnasio, inicio } = valores;
  const campo = (clave) => ({ value: valores[clave], onChange: (e) => poner({ [clave]: e.target.value }) });
  const casilla = { ...inputStyle, minHeight: 44, borderRadius: 12, fontSize: 16 };
  const puesto = [nota.trim(), gimnasio.trim(), inicio !== aLocal(sesion.inicio) && fechaCorta(inicioDe(inicio, sesion), idioma)].filter(Boolean).join(" · ");
  return (
    <Grupo>
      <FilaAccion titulo={t(idioma, "entreno.terminar.anadirMas")} ayuda={(!abierto && puesto) || t(idioma, "entreno.terminar.anadirMasAyuda")} color="var(--ink)" desplegada={abierto} onClick={() => setAbierto(!abierto)}>
        {abierto && (
          <>
            <Field label={t(idioma, "entreno.terminar.nombre")}>
              <input {...campo("nombre")} aria-label={t(idioma, "entreno.terminar.nombre")} placeholder={t(idioma, "entreno.comun.sinNombre")} style={casilla} />
            </Field>
            <Field label={t(idioma, "entreno.terminar.nota")}>
              <textarea {...campo("nota")} aria-label={t(idioma, "entreno.terminar.nota")} rows={3} placeholder={t(idioma, "entreno.terminar.notaPlaceholder")} style={{ ...casilla, resize: "vertical", fontFamily: FUENTE_TEXTO }} />
            </Field>
            <Field label={t(idioma, "entreno.gimnasio.campo")}>
              <input {...campo("gimnasio")} aria-label={t(idioma, "entreno.gimnasio.campo")} list="gimnasios-terminar" placeholder={t(idioma, "entreno.gimnasio.placeholder")} style={casilla} />
              <datalist id="gimnasios-terminar">
                {[...new Set([entreno.ajustes.gimnasio, ...GIMNASIOS_HABITUALES].filter(Boolean))].map((g) => <option key={g} value={g} />)}
              </datalist>
            </Field>
            <Field label={t(idioma, "entreno.terminar.fecha")}>
              <input type="datetime-local" {...campo("inicio")} aria-label={t(idioma, "entreno.terminar.fecha")} min={`${ANIO_MIN_ENTRENO}-01-01T00:00`} max={`${ANIO_MAX_ENTRENO}-12-31T23:59`} style={casilla} />
            </Field>
          </>
        )}
      </FilaAccion>
    </Grupo>
  );
}

// La hora a la que empezó, de lo que dice su casilla. Solo se cambia si se toca: el campo no tiene segundos, y redondear sin que
// nadie lo pida movería la sesión hasta un minuto. Una fecha que no se entiende, o con un año fuera del
// rango que admiten las reglas de Firestore (un «0202» tecleado a medias), se ignora y queda la que había:
// con ella, la sesión no se podría subir a su mes.
function inicioDe(escrito, sesion) {
  if (escrito === aLocal(sesion.inicio)) return sesion.inicio;
  const d = new Date(escrito);
  return Number.isNaN(d.getTime()) || !anioEntrenoValido(d.getTime()) ? sesion.inicio : d.toISOString();
}

export function TerminarEntreno({ entreno, idioma, onVolver, onGuardado }) {
  const s = entreno.borrador;
  const [valores, setValores] = useState({
    nombre: s.nombre || "",
    esfuerzo10: esfuerzoAGuardar(esfuerzoDe(s)), // null = sin contestar: no se guarda nada
    nota: s.nota || "",
    inicio: aLocal(s.inicio),
    gimnasio: s.gimnasio || entreno.ajustes.gimnasio || "", // G2: dónde se entrenó; sale ya puesto el habitual de los ajustes
  });
  const poner = (cambios) => setValores((v) => ({ ...v, ...cambios }));
  const [hoja, setHoja] = useState(null); // null | "opciones" | "descartar"
  const [guardando, setGuardando] = useState(false);
  const rutina = s.rutinaId ? ((entreno.catalogo && entreno.catalogo.rutinas) || []).find((r) => r.id === s.rutinaId) : null;

  const aGuardar = { ...valores, inicio: inicioDe(valores.inicio, s) };
  // Cómo quedaría guardada: sin las series sin hacer ni los ejercicios vacíos.
  const final = terminarSesion(s, Date.now(), aGuardar);
  const resumen = resumenSesion(final, entreno.ejercicioDe, entreno.pesoCorporal);
  const rutinaCambiada = !!rutina && cambiosEstructurales(final, rutina);
  const [actualizarRutina, setActualizarRutina] = useState(false);
  const vacia = !final.ejercicios.length;
  const hayCambios = useHaCambiado([valores, actualizarRutina]);

  async function guardar() {
    setGuardando(true);
    const guardada = await entreno.terminar(aGuardar, { actualizarRutina: rutinaCambiada && actualizarRutina });
    // Si no se ha podido terminar (app bloqueada, un fallo del código; R4, S3b), la sesión sigue en curso: no se sale como si
    // se hubiera guardado y el botón vuelve a funcionar.
    if (!guardada) {
      setGuardando(false);
      return;
    }
    if (onGuardado) onGuardado(guardada);
  }

  return (
    <CapaCompleta
      // Sin ninguna serie hecha no hay nada «hecho».
      titulo={vacia ? t(idioma, "entreno.terminar.titulo") : t(idioma, "entreno.terminar.hecho", { nombre: valores.nombre.trim() || t(idioma, "entreno.comun.sinNombre") })}
      onCerrar={onVolver}
      hayCambios={hayCambios}
      icono="volver"
      verde
      idioma={idioma}
      accionesTitulo={(
        <button type="button" onClick={() => setHoja("opciones")} aria-label={t(idioma, "entreno.terminar.opciones")} style={{ display: "grid", placeItems: "center", flexShrink: 0, width: 44, height: 44, padding: 0, border: "none", background: "none", color: "#fff" }}>
          <MoreVertical size={22} aria-hidden="true" />
        </button>
      )}
      pie={<BotonPrincipal onClick={guardar} disabled={vacia || guardando} style={{ borderRadius: 14 }}>{t(idioma, "entreno.terminar.guardar")}</BotonPrincipal>}
    >
      <Datos resumen={resumen} entreno={entreno} idioma={idioma} />
      {vacia && <TextoSuave style={{ color: "var(--rust)", marginBottom: 12 }}>{t(idioma, "entreno.terminar.vacio")}</TextoSuave>}
      <Records records={recordsDeSesion(final, entreno)} entreno={entreno} idioma={idioma} />
      {/* Antes del mapa, para que no haya que bajar a buscarlo: solo sale si hoy se ha cambiado algo. */}
      {rutinaCambiada && (
        <Grupo>
          <FilaInterruptor
            destacada titulo={t(idioma, "entreno.terminar.actualizarRutina", { nombre: rutina.nombre })} ayuda={t(idioma, "entreno.terminar.actualizarRutinaAyuda")}
            activo={actualizarRutina} onCambio={setActualizarRutina}
          />
        </Grupo>
      )}
      <MapaSesion breve sesion={final} entreno={entreno} idioma={idioma} />
      <CampoEsfuerzo valor={valores.esfuerzo10} onCambiar={(esfuerzo10) => poner({ esfuerzo10 })} idioma={idioma} />
      <AnadirMas valores={valores} poner={poner} sesion={s} entreno={entreno} idioma={idioma} />

      {hoja === "opciones" && (
        <HojaInferior titulo={t(idioma, "entreno.terminar.opciones")} onCerrar={() => setHoja(null)} idioma={idioma}>
          {!vacia && <div style={{ padding: "4px 8px 8px" }}><BotonCompartir construirDocumento={() => documentoSesion(final, entreno, idioma)} nombreArchivo="entreno.png" idioma={idioma} /></div>}
          <OpcionHoja icono={Trash2} peligro onClick={() => setHoja("descartar")}>{t(idioma, "entreno.terminar.descartar")}</OpcionHoja>
        </HojaInferior>
      )}
      {hoja === "descartar" && (
        <ModalShell title={t(idioma, "entreno.inicio.descartarTitulo")} onClose={() => setHoja(null)}>
          <TextoSuave style={{ marginBottom: 16 }}>{t(idioma, "entreno.inicio.descartarTexto")}</TextoSuave>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <ModalBtn variant="ghost" onClick={() => setHoja(null)}>{t(idioma, "common.cancelar")}</ModalBtn>
            <ModalBtn variant="danger" onClick={() => { setHoja(null); entreno.descartar(); }}>{t(idioma, "entreno.inicio.descartar")}</ModalBtn>
          </div>
        </ModalShell>
      )}
    </CapaCompleta>
  );
}
