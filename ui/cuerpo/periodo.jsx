// ---------- ui/cuerpo/periodo.jsx ----------
// «Período» (I1, 25-oct-2026): pestaña del área Cuerpo que solo sale si el perfil tiene sexo femenino. Un
// calendario sencillo del mes donde se marcan los días de regla y los días con relaciones, y la fecha prevista
// del siguiente inicio (logica/periodo.js, con sus casos en validacion/). Gratis. Es informativo, no un método anticonceptivo.
//
// **Los datos van a la cuenta, con un permiso propio** (decisión de Pablo del 25-dic-2026: entero, relaciones incluidas). La
// primera vez, en lugar del calendario sale la pantalla que lo pide (`PedirPermiso`); sin permiso no se puede usar Período y
// el resto de la app sigue igual. Se retira en Ajustes → Privacidad. El documento y lo que se hace con él llegan de
// `cuerpo.periodo` (ui/estado/cuerpo.js).
//
// Hasta entonces se guardaban solo en el dispositivo (localStorage, con el identificador de la cuenta en la clave para que otra
// cuenta del mismo móvil no los viera). Lo que quede de entonces, **la copia**, se sube al dar permiso y se quita
// (`atenderCopiaPeriodo`); aquí solo están leerla y quitarla. La app ya no escribe nada ahí.
import React, { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight, Droplet, Heart, Lock } from "lucide-react";
import { t } from "i18n";
import { sumarMeses } from "entreno-calculo";
import { migrarPeriodo, prediccionPeriodo, listasDelPeriodo, diasHastaLaPrevista, queHacerConLaCopia, VERSION_PERIODO } from "periodo";
import { pidePermisoPeriodo } from "consentimientos";
import { esVersionMayor, versionGuardada, errorVersionMayor, EVENTO_VERSION_MAYOR } from "versiones";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";
import { nombreMes, DIAS_CORTOS, fechaDia } from "../entreno/comun.jsx";
import { useHoy } from "../comun/hoy.js";
import { useAMedias } from "../comun/a-medias.js";

// ---------- La copia del móvil ----------
const claveLocal = () => `fooddraft:periodo-v1:${window.cuentaId || "sin-cuenta"}`;

// Una copia guardada por una versión más nueva de la app (R12, logica/versiones.js): no se toca y la
// app entera pasa a «Actualiza FoodDraft», como con las claves de la nube. No pasa por window.storage,
// así que el bloqueo se pide a mano (`bloquearPorVersion`, que corta también todo lo que se guarda en la nube).
// Con un setTimeout porque se puede leer mientras React pinta, y cambiar ahí el estado de la app entera sería cambiar otro
// componente a mitad de pintar. En la clave del aviso no va el uid: no hace falta para nada.
function avisarVersionMayor(guardado) {
  const info = { clave: "fooddraft:periodo-v1", guardada: versionGuardada(guardado), conocida: VERSION_PERIODO };
  setTimeout(() => {
    if (window.storage && typeof window.storage.bloquearPorVersion === "function") window.storage.bloquearPorVersion(info);
    else window.dispatchEvent(new CustomEvent(EVENTO_VERSION_MAYOR, { detail: info }));
  }, 0);
  return info;
}

// `{ texto, regla, relaciones }`, o null si no hay copia o es de una versión más nueva. `texto` es lo guardado tal cual, para
// quitarla solo si no ha cambiado. Una que no se puede leer sale sin días: no hay nada que subir ni que conservar.
// `estricto` (la descarga de los datos) lanza con una versión más nueva: un archivo sin esos días presentado como completo
// sería peor que un error.
export function leerCopiaPeriodo({ estricto = false } = {}) {
  let texto = null;
  try { texto = localStorage.getItem(claveLocal()); } catch (e) { /* sin localStorage no hay copia */ }
  if (texto === null) return null;
  let guardado = null;
  try { guardado = JSON.parse(texto); } catch (e) { /* ilegible: sin días */ }
  if (esVersionMayor(guardado, VERSION_PERIODO)) {
    const info = avisarVersionMayor(guardado);
    if (estricto) throw errorVersionMayor(info);
    return null;
  }
  const { regla, relaciones } = migrarPeriodo(guardado);
  return { texto, regla, relaciones };
}
export function quitarCopiaPeriodo(texto) {
  try {
    if (localStorage.getItem(claveLocal()) === texto) localStorage.removeItem(claveLocal());
  } catch (e) { /* sin localStorage no hay nada que quitar */ }
}

// ---------- El permiso ----------
const estiloTexto = { fontFamily: FUENTE_TEXTO, fontSize: 13, lineHeight: 1.5, color: "var(--ink)", margin: "0 0 8px" };

// Pide el permiso para guardar el período (consentimiento explícito, RGPD art. 9.2.a): la casilla empieza vacía y sin ella el
// botón no funciona. Sale también con el permiso dado, encima del calendario, si el texto ha cambiado de fondo desde entonces.
// Tras aceptar **sigue en «Guardando…» hasta que el permiso se ve** en el documento, y entonces la quita quien la pinta: si el
// calendario saliera al contestar el servidor, los primeros días que se tocaran se perderían (logica/periodo.js, `darPermisoPeriodo`).
// Si pasa de `ESPERA_PERMISO`, se dice que está tardando y se sigue esperando. No se dice que ha fallado, porque el permiso puede estar
// ya guardado y faltar solo que se vea aquí; en cuanto vuelva la red, sale el calendario.
const ESPERA_PERMISO = 20 * 1000;
function PedirPermiso({ periodo, idioma }) {
  const [acepta, setAcepta] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [tarda, setTarda] = useState(false);
  const [error, setError] = useState(null); // la clave del texto, o null
  const [firmada, setFirmada] = useState(0); // la firma que se ha activado y se espera ver
  useAMedias(acepta);

  // El documento ya conoce esa firma y esta pantalla sigue aquí: otro aparato lo ha retirado justo después.
  const { firma } = periodo.permiso;
  useEffect(() => {
    if (!firmada || firma < firmada) return;
    setFirmada(0);
    setGuardando(false);
    setError("periodo.permiso.retiradoEnOtro");
  }, [firmada, firma]);

  useEffect(() => {
    if (!guardando) return undefined;
    const reloj = setTimeout(() => setTarda(true), ESPERA_PERMISO);
    return () => {
      clearTimeout(reloj);
      setTarda(false);
    };
  }, [guardando]);

  async function guardar() {
    if (!acepta || guardando) return;
    setError(null);
    setGuardando(true);
    try {
      const r = await periodo.dar();
      if (r.dado) {
        setFirmada(r.firma);
        return;
      }
      setError("periodo.permiso.retiradoEnOtro");
    } catch (e) {
      console.warn("No se ha podido guardar el permiso:", (e && (e.code || e.message)) || e);
      setError("periodo.permiso.error");
    }
    setGuardando(false);
  }

  const listo = acepta && !guardando;
  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, padding: "16px 18px", marginBottom: 14, maxWidth: 480 }}>
      <h2 style={{ margin: "0 0 8px", fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 20, color: "var(--green-dark)" }}>{t(idioma, "periodo.permiso.titulo")}</h2>
      <p style={estiloTexto}>{t(idioma, "periodo.permiso.entrada")}</p>
      <ul style={{ margin: "0 0 8px", paddingLeft: 18 }}>
        {["cuenta", "uso", "retirar"].map((punto) => (
          <li key={punto} style={{ ...estiloTexto, margin: "0 0 6px" }}>{t(idioma, "periodo.permiso." + punto)}</li>
        ))}
      </ul>
      {/* La primera vez, siempre, haya o no algo en este aparato: puede haberlo en otro. */}
      {queHacerConLaCopia(periodo.doc) === "esperar" && <p style={estiloTexto}>{t(idioma, "periodo.permiso.deAntes")}</p>}
      <p style={{ margin: "0 0 10px" }}>
        <a href="privacidad.html" target="_blank" rel="noopener" style={{ fontFamily: FUENTE_TEXTO, fontSize: 12.5, fontWeight: 700, color: "var(--green-dark)" }}>{t(idioma, "periodo.permiso.politica")}</a>
      </p>
      <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer", padding: "6px 0" }}>
        <input
          type="checkbox"
          checked={acepta}
          disabled={guardando}
          onChange={(e) => setAcepta(e.target.checked)}
          style={{ width: 18, height: 18, marginTop: 1, flexShrink: 0, accentColor: "var(--green)", cursor: "pointer" }}
        />
        <span style={{ fontFamily: FUENTE_TEXTO, fontSize: 13, lineHeight: 1.45, color: "var(--ink)", fontWeight: 600 }}>{t(idioma, "periodo.permiso.casilla")}</span>
      </label>
      {error && <p role="alert" style={{ ...estiloTexto, fontSize: 12.5, color: "var(--rust)", margin: "8px 0 0" }}>{t(idioma, error)}</p>}
      {tarda && <p role="status" style={{ ...estiloTexto, fontSize: 12.5, color: "var(--ink-soft)", margin: "8px 0 0" }}>{t(idioma, "queCocino.pensando.tarda")}</p>}
      <button
        onClick={guardar}
        disabled={!listo}
        style={{
          width: "100%", margin: "12px 0 10px", fontFamily: FUENTE_TEXTO, fontSize: 14, fontWeight: 700, color: "#fff",
          background: listo ? "var(--green)" : "var(--line)", border: "none", borderRadius: 9, padding: "12px", cursor: listo ? "pointer" : "default",
        }}
      >
        {t(idioma, guardando ? "periodo.permiso.guardando" : "periodo.permiso.boton")}
      </button>
      <p style={{ ...estiloTexto, fontSize: 12, color: "var(--ink-soft)", margin: 0 }}>{t(idioma, "periodo.permiso.noHaceFalta")}</p>
    </div>
  );
}

// El documento del período está dañado: el resto de la app sigue, y aquí se dice, con el correo de contacto (tampoco se podría
// retirar el permiso).
function PeriodoIlegible({ periodo, idioma }) {
  const [reintentando, setReintentando] = useState(false);
  async function reintentar() {
    setReintentando(true);
    try {
      await periodo.reintentar();
    } catch (e) {
      console.warn("Sigue sin poder leerse:", (e && (e.code || e.message)) || e);
    }
    setReintentando(false);
  }
  return (
    <div role="alert" style={{ maxWidth: 480 }}>
      <p style={{ ...estiloTexto, fontSize: 13.5 }}>{t(idioma, "periodo.errorLectura")}</p>
      <button
        onClick={reintentar}
        disabled={reintentando}
        style={{ fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: 700, color: "var(--green-dark)", background: "var(--green-soft)", border: "none", borderRadius: 8, padding: "9px 14px", cursor: reintentando ? "default" : "pointer" }}
      >
        {t(idioma, reintentando ? "loading.cargando" : "carga.error.reintentar")}
      </button>
    </div>
  );
}

// ---------- La pantalla ----------
const dos = (n) => String(n).padStart(2, "0");

export function PeriodoView({ perfil, periodo, idioma }) {
  if (!perfil || perfil.sexo !== "mujer") {
    return <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, color: "var(--ink-soft)", maxWidth: 480 }}>{t(idioma, "periodo.soloMujer")}</div>;
  }
  if (periodo.ilegible) return <PeriodoIlegible periodo={periodo} idioma={idioma} />;
  // Con el texto cambiado de fondo se pide otra vez **antes de seguir apuntando**; lo guardado se sigue viendo.
  const pide = pidePermisoPeriodo(periodo.permiso);
  return (
    <>
      {pide && <PedirPermiso periodo={periodo} idioma={idioma} />}
      {periodo.permiso.activo && <Calendario periodo={periodo} idioma={idioma} soloVer={pide} />}
    </>
  );
}

// ---------- La regla prevista ----------
// El aro se llena según pasa el ciclo, y en medio dice los días que faltan. Sin previsión, o con su día ya pasado, no hay aro.
const RADIO = 47, VUELTA = 2 * Math.PI * RADIO;
function Aro({ faltan, ciclo, idioma }) {
  const parte = Math.min(1, Math.max(0, (ciclo - faltan) / ciclo));
  return (
    <div style={{ position: "relative", flexShrink: 0, width: 116, height: 116 }}>
      <svg width="116" height="116" viewBox="0 0 116 116" fill="none" strokeWidth="12" aria-hidden="true">
        <circle cx="58" cy="58" r={RADIO} stroke="var(--card)" />
        {parte > 0 && <circle cx="58" cy="58" r={RADIO} stroke="var(--berry)" strokeLinecap="round" strokeDasharray={`${VUELTA * parte} ${VUELTA}`} transform="rotate(-90 58 58)" />}
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeContent: "center", textAlign: "center", fontSize: 12, color: "var(--ink-soft)" }}>
        <span style={{ fontFamily: FUENTE_TITULOS, fontSize: faltan === 0 ? 24 : 30, lineHeight: 1.1, color: "var(--berry)" }}>{faltan === 0 ? t(idioma, "periodo.hoy") : faltan}</span>
        {faltan > 0 && t(idioma, faltan === 1 ? "periodo.dia" : "periodo.dias")}
      </div>
    </div>
  );
}

function Prevista({ prediccion, hoy, idioma }) {
  const faltan = diasHastaLaPrevista(prediccion, hoy);
  return (
    <section style={{ display: "flex", alignItems: "center", gap: 16, background: "var(--berry-soft)", borderRadius: 20, padding: 16, marginBottom: 14, fontFamily: FUENTE_TEXTO }}>
      {faltan !== null && <Aro faltan={faltan} ciclo={prediccion.ciclo} idioma={idioma} />}
      <div style={{ flex: 1, minWidth: 0, fontSize: 12.5, lineHeight: 1.4, color: "var(--ink-soft)" }}>
        <div style={{ fontSize: 13 }}>{t(idioma, "periodo.siguiente")}</div>
        {prediccion ? (
          <>
            <div style={{ fontFamily: FUENTE_TITULOS, fontSize: 22, lineHeight: 1.25, color: "var(--berry)", margin: "4px 0 6px" }}>{fechaDia(prediccion.fecha + "T12:00:00", idioma).replace(/^./, (l) => l.toUpperCase())}</div>
            {t(idioma, prediccion.base === "dos" ? "periodo.basadoDos" : "periodo.basadoUno", { n: prediccion.ciclo })}
          </>
        ) : <div style={{ fontSize: 14, color: "var(--ink)", marginTop: 4 }}>{t(idioma, "periodo.sinDatos")}</div>}
      </div>
    </section>
  );
}

// ---------- Qué marca un toque ----------
const MODOS = [["regla", Droplet, "periodo.modoRegla"], ["relaciones", Heart, "periodo.modoRelaciones"]];
function Modos({ modo, onModo, idioma }) {
  return (
    <div role="group" aria-label={t(idioma, "periodo.queMarca")} style={{ display: "flex", background: "var(--card)", border: "1px solid var(--line)", borderRadius: 18, padding: 5, marginBottom: 8 }}>
      {MODOS.map(([clave, Icono, texto]) => (
        <button key={clave} type="button" onClick={() => onModo(clave)} aria-pressed={modo === clave}
          style={{
            flex: "1 1 0", minWidth: 0, minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, padding: "4px 6px", border: "none", borderRadius: 14,
            background: modo === clave ? "var(--berry)" : "none", color: modo === clave ? "#fff" : "var(--ink)", fontFamily: FUENTE_TEXTO, fontSize: 15, fontWeight: 700,
          }}>
          <Icono size={19} color={modo === clave ? "#fff" : "var(--berry)"} aria-hidden="true" /> {t(idioma, texto)}
        </button>
      ))}
    </div>
  );
}

// ---------- El mes ----------
const diaSiguiente = (fecha, k) => { const [a, m, d] = fecha.split("-").map(Number), f = new Date(a, m - 1, d + k); return `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`; };

// Los días que se ven: los del mes y, delante, los del anterior que completan su primera semana. Así una regla a caballo de dos meses se ve entera.
function diasALaVista(mes) {
  const [a, m] = mes.split("-").map(Number);
  const delAnterior = (new Date(a, m - 1, 1).getDay() + 6) % 7, suyos = new Date(a, m, 0).getDate();
  return Array.from({ length: delAnterior + suyos }, (_, i) => diaSiguiente(`${mes}-01`, i - delAnterior));
}

// Los días de regla seguidos van en una misma banda, redonda solo donde empieza y donde acaba: si sigue en la semana de debajo, llega hasta el borde.
function bandaDe(fecha, regla) {
  if (!regla.has(fecha)) return null;
  const izquierda = regla.has(diaSiguiente(fecha, -1)) ? 0 : 23, derecha = regla.has(diaSiguiente(fecha, 1)) ? 0 : 23;
  return { background: "var(--berry)", borderRadius: `${izquierda}px ${derecha}px ${derecha}px ${izquierda}px` };
}
function bordeDelDia({ esPrevisto, esHoy, esRegla }) {
  if (esPrevisto) return `2.5px dashed ${esRegla ? "#fff" : "var(--berry)"}`;
  return esHoy ? `2.5px solid ${esRegla ? "#fff" : "var(--green)"}` : undefined;
}
function colorDelDia({ esRegla, esPrevisto, apagado }) {
  if (esRegla) return "#fff";
  if (esPrevisto) return "var(--berry)";
  return apagado ? "var(--ink-soft)" : "var(--ink)";
}

// `cerrado`: no se puede tocar. `apagado`: no ha llegado, o es del mes de antes.
function Dia({ fecha, regla, conRelaciones, esPrevisto, esHoy, apagado, cerrado, onTocar, idioma }) {
  const esRegla = regla.has(fecha), como = { esRegla, esPrevisto, esHoy, apagado };
  return (
    <button type="button" onClick={onTocar} disabled={cerrado} aria-pressed={esRegla || conRelaciones} aria-current={esHoy ? "date" : undefined}
      aria-label={[fechaDia(fecha + "T12:00:00", idioma), esRegla && t(idioma, "periodo.modoRegla"), conRelaciones && t(idioma, "periodo.modoRelaciones"), esPrevisto && t(idioma, "periodo.previsto")].filter(Boolean).join(", ")}
      style={{ display: "grid", placeItems: "center", minWidth: 0, height: 46, padding: 0, border: "none", borderRadius: 23, background: "none", ...bandaDe(fecha, regla), cursor: cerrado ? "default" : "pointer" }}>
      <span style={{
        position: "relative", display: "grid", placeItems: "center", width: 42, maxWidth: "100%", height: 42, boxSizing: "border-box", borderRadius: "50%", border: bordeDelDia(como), color: colorDelDia(como),
        fontFamily: FUENTE_TEXTO, fontSize: 15.5, fontWeight: esRegla || esPrevisto || esHoy ? 700 : 400,
      }}>
        {Number(fecha.slice(8))}
        {conRelaciones && <Heart size={14} fill={esRegla ? "#fff" : "var(--berry)"} color={esRegla ? "#fff" : "var(--berry)"} aria-hidden="true" style={{ position: "absolute", right: 1, bottom: 1 }} />}
      </span>
    </button>
  );
}

const MUESTRA = { width: 14, height: 14, boxSizing: "border-box", borderRadius: "50%", flexShrink: 0 };
const Leyenda = ({ idioma }) => (
  <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "6px 14px", marginTop: 14, fontSize: 12.5, color: "var(--ink-soft)" }}>
    {[
      ["periodo.modoRegla", <span style={{ ...MUESTRA, background: "var(--berry)" }} />],
      ["periodo.modoRelaciones", <Heart size={15} fill="var(--berry)" color="var(--berry)" aria-hidden="true" />],
      ["periodo.previsto", <span style={{ ...MUESTRA, border: "2px dashed var(--berry)" }} />],
    ].map(([clave, muestra]) => <span key={clave} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>{muestra}{t(idioma, clave)}</span>)}
  </div>
);

const FLECHA = { display: "grid", placeItems: "center", width: 44, height: 44, padding: 0, border: "none", background: "none", color: "var(--ink-soft)" };
function Mes({ listas, previsto, modo, hoy, soloVer, onTocar, idioma }) {
  const [mes, setMes] = useState(hoy.slice(0, 7));
  const regla = new Set(listas.regla), relaciones = new Set(listas.relaciones), marcados = modo === "regla" ? regla : relaciones;
  return (
    <section style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 18, padding: "8px 12px 15px", marginBottom: 14, fontFamily: FUENTE_TEXTO }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <button type="button" onClick={() => setMes(sumarMeses(mes, -1))} aria-label={t(idioma, "entreno.historial.mesAnterior")} style={FLECHA}><ChevronLeft size={20} /></button>
        <h2 aria-live="polite" style={{ margin: 0, fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 20, color: "var(--green-dark)" }}>{nombreMes(mes, idioma)}</h2>
        <button type="button" onClick={() => setMes(sumarMeses(mes, 1))} aria-label={t(idioma, "entreno.historial.mesSiguiente")} style={FLECHA}><ChevronRight size={20} /></button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", rowGap: 4 }}>
        {(DIAS_CORTOS[idioma] || DIAS_CORTOS.es).map((d, i) => <div key={i} aria-hidden="true" style={{ paddingBottom: 5, textAlign: "center", fontSize: 12, color: "var(--ink-soft)" }}>{d}</div>)}
        {diasALaVista(mes).map((f) => (
          // Un día que no ha llegado no se marca (estropearía la previsión); si ya lo estaba, de cuando se podía, sí se quita.
          <Dia key={f} fecha={f} regla={regla} conRelaciones={relaciones.has(f)} esPrevisto={previsto === f} esHoy={f === hoy} apagado={f > hoy || f.slice(0, 7) !== mes}
            cerrado={soloVer || (f > hoy && !marcados.has(f))} onTocar={() => onTocar(f)} idioma={idioma} />
        ))}
      </div>
      <Leyenda idioma={idioma} />
    </section>
  );
}

// ---------- La pantalla ----------
function Calendario({ periodo, idioma, soloVer }) {
  const hoy = useHoy();
  const [modo, setModo] = useState("regla"); // qué marca un toque: «regla» o «relaciones»
  const listas = listasDelPeriodo(periodo.doc);
  const prediccion = prediccionPeriodo(listas);
  return (
    <div style={{ maxWidth: 480, margin: "0 auto" }}>
      {/* Lo que había en el móvil aún no ha subido (se prueba solo otra vez, ui/estado/cuerpo.js): sin decirlo, parecería perdido. */}
      {periodo.copiaSinSubir && <p role="status" style={{ ...estiloTexto, color: "var(--rust)" }}>{t(idioma, "ajustes.privacidad.periodoCopia")}</p>}
      <Prevista prediccion={prediccion} hoy={hoy} idioma={idioma} />
      <Modos modo={modo} onModo={setModo} idioma={idioma} />
      {!soloVer && <p style={{ margin: "0 8px 13px", fontFamily: FUENTE_TEXTO, fontSize: 13, lineHeight: 1.45, textAlign: "center", color: "var(--ink-soft)" }}>{t(idioma, modo === "regla" ? "periodo.tocaRegla" : "periodo.tocaRelaciones")}</p>}
      <Mes listas={listas} previsto={prediccion && prediccion.fecha} modo={modo} hoy={hoy} soloVer={soloVer} onTocar={(f) => periodo.tocar(f, modo, hoy)} idioma={idioma} />
      <p style={{ margin: "0 0 12px", padding: "13px 15px", borderRadius: 16, background: "var(--berry-soft)", fontFamily: FUENTE_TEXTO, fontSize: 13, lineHeight: 1.5, color: "var(--ink)" }}>{t(idioma, "periodo.aviso")}</p>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "0 8px", fontFamily: FUENTE_TEXTO, fontSize: 13, lineHeight: 1.45, color: "var(--ink-soft)" }}>
        <Lock size={19} aria-hidden="true" style={{ flexShrink: 0 }} />
        <span>{t(idioma, "periodo.privacidad")}</span>
      </div>
    </div>
  );
}
