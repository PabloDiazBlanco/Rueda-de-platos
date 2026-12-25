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
import { ChevronLeft, ChevronRight, Droplet, Heart, Lock, Info } from "lucide-react";
import { t } from "i18n";
import { migrarPeriodo, prediccionPeriodo, listasDelPeriodo, queHacerConLaCopia, VERSION_PERIODO } from "periodo";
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
function sumarMes(mes, n) {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(a, m - 1 + n, 15);
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}`;
}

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

const colorDelDia = (esRegla, futuro) => {
  if (esRegla) return "#fff";
  return futuro ? "var(--ink-soft)" : "var(--ink)";
};

function Calendario({ periodo, idioma, soloVer }) {
  const hoy = useHoy();
  const [mes, setMes] = useState(hoy.slice(0, 7));
  const [modo, setModo] = useState("regla"); // qué marca un toque: «regla» o «relaciones»
  const listas = listasDelPeriodo(periodo.doc);
  const prediccion = prediccionPeriodo(listas);

  // Calendario del mes, con la semana empezando en lunes.
  const [a, m] = mes.split("-").map(Number);
  const diasMes = new Date(a, m, 0).getDate();
  const huecos = (new Date(a, m - 1, 1).getDay() + 6) % 7;
  const celdas = [...Array(huecos).fill(null), ...Array.from({ length: diasMes }, (_, i) => `${mes}-${dos(i + 1)}`)];
  const regla = new Set(listas.regla);
  const relaciones = new Set(listas.relaciones);
  const marcados = modo === "regla" ? regla : relaciones;
  const flecha = { width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", background: "none", border: "none", cursor: "pointer", color: "var(--green-dark)" };
  const botonModo = (clave, Icono, texto) => (
    <button
      onClick={() => setModo(clave)}
      aria-pressed={modo === clave}
      style={{
        flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: 700,
        padding: "9px 10px", borderRadius: 20, border: "1px solid var(--line)", cursor: "pointer",
        background: modo === clave ? "var(--berry)" : "var(--card)", color: modo === clave ? "#fff" : "var(--ink)",
      }}
    >
      <Icono size={14} /> {texto}
    </button>
  );

  return (
    <div style={{ maxWidth: 480 }}>
      {/* Lo que había en el móvil aún no ha subido (se prueba solo otra vez, ui/estado/cuerpo.js): sin decirlo, parecería perdido. */}
      {periodo.copiaSinSubir && <p role="status" style={{ ...estiloTexto, color: "var(--rust)" }}>{t(idioma, "ajustes.privacidad.periodoCopia")}</p>}
      <div style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, padding: "14px 16px", marginBottom: 12, fontFamily: FUENTE_TEXTO }}>
        <div style={{ fontSize: 12, color: "var(--ink-soft)" }}>{t(idioma, "periodo.siguiente")}</div>
        {prediccion ? (
          <>
            <div style={{ fontFamily: FUENTE_TITULOS, fontSize: 22, color: "var(--berry)", margin: "2px 0" }}>{fechaDia(prediccion.fecha + "T12:00:00", idioma)}</div>
            <div style={{ fontSize: 12, color: "var(--ink-soft)", lineHeight: 1.45 }}>
              {t(idioma, prediccion.base === "dos" ? "periodo.basadoDos" : "periodo.basadoUno", { n: prediccion.ciclo })}
            </div>
          </>
        ) : (
          <div style={{ fontSize: 13.5, color: "var(--ink)", marginTop: 2 }}>{t(idioma, "periodo.sinDatos")}</div>
        )}
      </div>

      <div role="group" style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        {botonModo("regla", Droplet, t(idioma, "periodo.modoRegla"))}
        {botonModo("relaciones", Heart, t(idioma, "periodo.modoRelaciones"))}
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
        <button onClick={() => setMes(sumarMes(mes, -1))} aria-label={t(idioma, "entreno.historial.mesAnterior")} style={flecha}><ChevronLeft size={20} /></button>
        <h2 style={{ margin: 0, fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 19, color: "var(--green-dark)" }}>{nombreMes(mes, idioma)}</h2>
        <button onClick={() => setMes(sumarMes(mes, 1))} aria-label={t(idioma, "entreno.historial.mesSiguiente")} style={flecha}><ChevronRight size={20} /></button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, fontFamily: FUENTE_TEXTO }}>
        {(DIAS_CORTOS[idioma] || DIAS_CORTOS.es).map((d, i) => (
          <div key={i} style={{ textAlign: "center", fontSize: 11, fontWeight: 700, color: "var(--ink-soft)", padding: "2px 0" }}>{d}</div>
        ))}
        {celdas.map((f, i) => {
          if (!f) return <div key={"h" + i} />;
          const esRegla = regla.has(f);
          const esPrevisto = prediccion && prediccion.fecha === f;
          // Un día que no ha llegado no se marca (estropearía la previsión); si ya lo estaba, de cuando se podía, sí se quita.
          const cerrado = soloVer || (f > hoy && !marcados.has(f));
          return (
            <button
              key={f}
              onClick={() => periodo.tocar(f, modo, hoy)}
              disabled={cerrado}
              aria-label={[fechaDia(f + "T12:00:00", idioma), esRegla && t(idioma, "periodo.modoRegla"), relaciones.has(f) && t(idioma, "periodo.modoRelaciones"), esPrevisto && t(idioma, "periodo.previsto")].filter(Boolean).join(", ")}
              aria-pressed={esRegla || relaciones.has(f)}
              style={{
                position: "relative", aspectRatio: "1 / 1", minHeight: 40, borderRadius: 10, cursor: cerrado ? "default" : "pointer",
                border: esPrevisto ? "2px dashed var(--berry)" : f === hoy ? "2px solid var(--green)" : "1px solid var(--line)",
                background: esRegla ? "var(--berry)" : "var(--card)", color: colorDelDia(esRegla, f > hoy),
                fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: f === hoy ? 700 : 500,
              }}
            >
              {Number(f.slice(8))}
              {relaciones.has(f) && (
                <Heart size={10} fill={esRegla ? "#fff" : "var(--berry)"} color={esRegla ? "#fff" : "var(--berry)"} style={{ position: "absolute", right: 3, bottom: 3 }} />
              )}
            </button>
          );
        })}
      </div>

      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontFamily: FUENTE_TEXTO, fontSize: 11.5, color: "var(--ink-soft)", margin: "10px 2px 14px" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><span style={{ width: 12, height: 12, borderRadius: 3, background: "var(--berry)" }} /> {t(idioma, "periodo.modoRegla")}</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><Heart size={11} fill="var(--berry)" color="var(--berry)" /> {t(idioma, "periodo.modoRelaciones")}</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><span style={{ width: 12, height: 12, borderRadius: 3, border: "2px dashed var(--berry)" }} /> {t(idioma, "periodo.previsto")}</span>
      </div>

      <div style={{ display: "flex", gap: 8, alignItems: "flex-start", fontFamily: FUENTE_TEXTO, fontSize: 12, lineHeight: 1.5, color: "var(--ink)", background: "var(--berry-soft)", borderRadius: 10, padding: "10px 12px", marginBottom: 8 }}>
        <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
        <span>{t(idioma, "periodo.aviso")}</span>
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-start", fontFamily: FUENTE_TEXTO, fontSize: 12, lineHeight: 1.5, color: "var(--ink-soft)", padding: "4px 12px" }}>
        <Lock size={14} style={{ flexShrink: 0, marginTop: 2 }} />
        <span>{t(idioma, "periodo.privacidad")}</span>
      </div>
    </div>
  );
}
