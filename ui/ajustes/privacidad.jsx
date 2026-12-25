// ---------- ui/ajustes/privacidad.jsx ----------
// «Privacidad» en Ajustes (auditoría de noviembre de 2026, etapa 2: L2): lo que se firmó en «Antes de empezar»
// (ui/onboarding/antes-de-empezar.jsx), cuándo y qué versión, y la forma de retirar el consentimiento de los datos de
// salud. El RGPD (art. 7.3) pide que retirarlo sea tan fácil como darlo, y que se diga antes qué pasa al hacerlo.
//
// Retirarlo equivale a eliminar la cuenta (D13): casi todo lo que guarda la app son datos de salud y sin ellos no
// puede calcular objetivos, preparar menús ni llevar el peso o el entreno. Por eso el botón no borra nada por sí
// mismo: explica eso, ofrece descargar antes una copia de los datos y lleva a la ventana de siempre de «Eliminar
// cuenta» (con su contraseña y su palabra de confirmación), que hace el borrado de verdad (functions/deleteAccount.js,
// que se lleva también las firmas). Sin un camino propio de borrado, no hay dos formas de borrar que mantener.
//
// Las firmas llegan de auth-bootstrap.jsx (`window.consentimientos`, leídas al entrar, con la hora del servidor).
//
// «Descargar mis datos» vive aquí y en ningún otro sitio de la app (etapa 4 de la auditoría, punto 12b): un ZIP con
// todo lo de la cuenta (ui/ajustes/exportar.js). El mismo botón sale también dentro de la ventana de retirar el
// consentimiento, que ofrece guardar una copia antes de borrarlo todo: es el mismo sitio y la misma descarga.
//
// El permiso del período también se retira aquí (`PermisoPeriodo`), y ese no cuesta la cuenta: borra los días y ya está. Los
// fallos de esa parte se quedan en la consola, sin registro de errores (logica/registro-errores.js).
import React, { useState, useEffect, useRef } from "react";
import { ShieldCheck, Download } from "lucide-react";
import { t } from "i18n";
import { resumenFirmas, fechaDeFirma } from "consentimientos";
import { queHacerConLaCopia } from "periodo";
import { leerCopiaPeriodo, quitarCopiaPeriodo } from "../cuerpo/periodo.jsx";
import { ModalShell, ModalBtn } from "../comun/modal.jsx";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";
import { descargarTodosMisDatos } from "./exportar.js";

const estiloLinea = { fontFamily: FUENTE_TEXTO, fontSize: 12.5, lineHeight: 1.5, color: "var(--ink)", margin: "0 0 6px" };
const estiloEnlace = { fontFamily: FUENTE_TEXTO, fontSize: 12.5, color: "var(--green-dark)", fontWeight: 700 };

// El botón de la descarga, con su estado: preparando (no se puede pulsar otra vez), descargado o el error. Desde R4 · S4b todo
// se lee del servidor (ver descargarTodosMisDatos): ya no recibe los hooks.
function DescargarMisDatos({ idioma }) {
  const [estado, setEstado] = useState(null); // null | "preparando" | { ok: nombre } | { error: "lectura" | "otro" }
  const preparando = estado === "preparando";

  async function descargar() {
    if (preparando) return;
    setEstado("preparando");
    try {
      const { nombre } = await descargarTodosMisDatos(idioma);
      setEstado({ ok: nombre });
    } catch (e) {
      if (!(e && e.lectura)) console.warn("Descargar mis datos:", (e && e.message) || e);
      setEstado({ error: e && e.lectura ? "lectura" : "otro" });
    }
  }

  return (
    <div>
      <button
        onClick={descargar}
        disabled={preparando}
        style={{
          display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", padding: 0,
          cursor: preparando ? "default" : "pointer", opacity: preparando ? 0.6 : 1,
          fontFamily: FUENTE_TEXTO, fontSize: 12.5, fontWeight: 700, color: "var(--green-dark)",
        }}
      >
        <Download size={14} aria-hidden="true" /> {t(idioma, "perfilRoot.descargarDatos")}
      </button>
      {estado && (
        <div role="status" style={{ fontFamily: FUENTE_TEXTO, fontSize: 12, lineHeight: 1.45, marginTop: 6, color: estado.error ? "var(--rust)" : "var(--ink-soft)" }}>
          {preparando && t(idioma, "ajustes.privacidad.preparando")}
          {estado.ok && t(idioma, "ajustes.privacidad.descargado", { archivo: estado.ok })}
          {estado.error === "lectura" && t(idioma, "ajustes.privacidad.errorLectura")}
          {estado.error === "otro" && t(idioma, "ajustes.privacidad.errorDescarga")}
        </div>
      )}
    </div>
  );
}

const estiloBotonRojo = {
  fontFamily: FUENTE_TEXTO, fontSize: 12.5, fontWeight: 700, color: "var(--rust)", background: "var(--rust-soft)",
  border: "none", borderRadius: 7, padding: "8px 12px", cursor: "pointer",
};
const estiloVentana = { fontFamily: FUENTE_TEXTO, fontSize: 13.5, lineHeight: 1.5, color: "var(--ink)", margin: "0 0 10px" };
const estiloBotones = { display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 };

// La ventana de retirar el permiso del período. `visto` es el permiso que había al abrirla: si entretanto otro aparato lo ha vuelto a
// dar, no se borra lo nuevo sin decirlo, y solo al pulsar otra vez se retira el de ahora. «Borrado» sale solo cuando ha contestado
// el servidor.
//
// Mientras espera, la ventana no se cierra, pero **no para siempre**: con una red que ni contesta ni falla, el SDK puede esperar
// minutos. Pasado `ESPERA_BORRADO` se dice que no se ha podido confirmar, que es la verdad, y se deja cerrar o repetir (repetirlo no
// hace daño, aunque si lo que no contesta es una escritura, la nueva espera a que esa termine). Aquel intento sigue: si acaba bien,
// sale «borrado», también con la ventana cerrada; si acaba mal, solo se dice si no hay otro después. Por eso mientras quede uno en
// marcha el botón dice «Cerrar» y no «Cancelar»: ya no se puede parar, y el período se borrará cuando conteste la red.
const ESPERA_BORRADO = 20 * 1000;
function VentanaRetirarPeriodo({ periodo, idioma, onCerrar, onHecho }) {
  const [visto, setVisto] = useState(periodo.permiso); // null: el de ahora
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState(null); // la clave del texto, o null
  const [enMarcha, setEnMarcha] = useState(0); // intentos que aún no han terminado, también los que ya no se esperan
  const intento = useRef(0);
  const reloj = useRef(null);
  useEffect(() => () => clearTimeout(reloj.current), []);

  function acabar(claveError) {
    clearTimeout(reloj.current);
    setError(claveError);
    setBorrando(false);
  }
  async function borrar() {
    if (borrando) return;
    const este = ++intento.current;
    setError(null);
    setBorrando(true);
    setEnMarcha((n) => n + 1);
    reloj.current = setTimeout(() => acabar("ajustes.privacidad.periodoSinRespuesta"), ESPERA_BORRADO);
    try {
      if (await periodo.retirar(visto || periodo.permiso)) {
        onHecho();
        return;
      }
      if (este !== intento.current) return;
      setVisto(null);
      acabar("ajustes.privacidad.periodoOtroPermiso");
    } catch (e) {
      console.warn("No se ha podido confirmar el borrado:", (e && (e.code || e.message)) || e);
      if (este === intento.current) acabar("ajustes.privacidad.periodoSinRespuesta");
    } finally {
      setEnMarcha((n) => n - 1);
    }
  }

  const cerrar = () => { if (!borrando) onCerrar(); };
  return (
    <ModalShell onClose={cerrar} title={t(idioma, "ajustes.privacidad.periodoTitulo")}>
      <p style={estiloVentana}>{t(idioma, "ajustes.privacidad.periodoTexto")}</p>
      <p style={{ ...estiloVentana, fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 8px" }}>{t(idioma, "ajustes.privacidad.retirarCopia")}</p>
      <DescargarMisDatos idioma={idioma} />
      {error && <p role="alert" style={{ ...estiloVentana, fontSize: 12.5, color: "var(--rust)", margin: "12px 0 0" }}>{t(idioma, error)}</p>}
      <div style={estiloBotones}>
        <ModalBtn onClick={cerrar} variant="ghost" disabled={borrando}>{t(idioma, enMarcha && !borrando ? "common.cerrar" : "common.cancelar")}</ModalBtn>
        <ModalBtn onClick={borrar} variant="danger" disabled={borrando}>
          {t(idioma, borrando ? "ajustes.privacidad.periodoBorrando" : "ajustes.privacidad.periodoBorrar")}
        </ModalBtn>
      </div>
    </ModalShell>
  );
}

// Cuándo se dio el permiso: la fecha de su firma, con la hora del servidor. `undefined` mientras se lee; null si no se ha podido
// (sale «—», sin inventarla).
function useFechaDelPermiso({ activo, firma }) {
  const [fecha, setFecha] = useState(undefined);
  useEffect(() => {
    if (!activo) return undefined;
    let vigente = true;
    window.leerFirmaPeriodo(firma)
      .then((f) => (f && f.fecha && typeof f.fecha.toDate === "function" ? f.fecha.toDate() : null))
      .catch((e) => {
        console.warn("No se ha podido leer la fecha de una firma:", (e && (e.code || e.message)) || e);
        return null;
      })
      .then((f) => { if (vigente) setFecha(f); });
    return () => { vigente = false; };
  }, [activo, firma]);
  return fecha;
}

// El permiso del período: cuándo se dio y retirarlo. Sale siempre que esté activo, **también si el perfil ya no es de mujer**: la
// pestaña ya no se ve, y si no saliera aquí no habría forma de borrarlo. Si nunca se ha dado y en este aparato queda una copia de
// antes, deja borrarla: va aquí y no en Período por lo mismo. Con el permiso dado, si esa copia no ha podido subir, solo lo dice.
function PermisoPeriodo({ periodo, idioma }) {
  const { permiso, doc } = periodo;
  const fecha = useFechaDelPermiso(permiso);
  const [ventana, setVentana] = useState(null); // null | "retirar" | "copia"
  const [hecho, setHecho] = useState(false);
  const copia = queHacerConLaCopia(doc) === "esperar" ? leerCopiaPeriodo() : null;
  const hayCopia = !!copia && copia.regla.length + copia.relaciones.length > 0;

  // Un borrado que se cortó antes de firmar la retirada: se firma al abrir Ajustes.
  useEffect(() => {
    periodo.completarRetirada().catch((e) => console.warn("Queda una firma por completar:", (e && (e.code || e.message)) || e));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- una vez, al abrir Ajustes; lo que se retira desde aquí ya se firma
  }, []);

  if (!permiso.activo && !hayCopia && !hecho && !ventana) return null;
  return (
    <div style={{ borderTop: "1px solid var(--line)", padding: "12px 0 14px" }}>
      {permiso.activo && (
        <>
          {fecha !== undefined && (
            <p style={estiloLinea}>{t(idioma, "ajustes.privacidad.periodo", { fecha: fechaDeFirma(fecha, idioma) || "—", version: permiso.version || "—" })}</p>
          )}
          {periodo.copiaSinSubir && <p style={estiloLinea}>{t(idioma, "ajustes.privacidad.periodoCopia")}</p>}
          <button onClick={() => { setHecho(false); setVentana("retirar"); }} style={estiloBotonRojo}>{t(idioma, "ajustes.privacidad.periodoRetirar")}</button>
        </>
      )}
      {hecho && !permiso.activo && <p role="status" style={{ ...estiloLinea, margin: 0 }}>{t(idioma, "ajustes.privacidad.periodoHecho")}</p>}
      {hayCopia && (
        <>
          <p style={estiloLinea}>{t(idioma, "ajustes.privacidad.periodoCopia")}</p>
          <button onClick={() => setVentana("copia")} style={estiloBotonRojo}>{t(idioma, "ajustes.privacidad.periodoCopiaBorrar")}</button>
        </>
      )}
      {ventana === "retirar" && (
        <VentanaRetirarPeriodo
          periodo={periodo}
          idioma={idioma}
          onCerrar={() => setVentana(null)}
          onHecho={() => {
            setVentana(null);
            setHecho(true);
          }}
        />
      )}
      {ventana === "copia" && (
        <ModalShell onClose={() => setVentana(null)} title={t(idioma, "ajustes.privacidad.periodoCopiaBorrar")}>
          <p style={estiloVentana}>{t(idioma, "ajustes.privacidad.periodoCopiaTexto")}</p>
          <div style={estiloBotones}>
            <ModalBtn onClick={() => setVentana(null)} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
            <ModalBtn
              onClick={() => {
                if (copia) quitarCopiaPeriodo(copia.texto);
                setVentana(null);
              }}
              variant="danger"
            >
              {t(idioma, "ajustes.privacidad.periodoBorrar")}
            </ModalBtn>
          </div>
        </ModalShell>
      )}
    </div>
  );
}

// `onEliminarCuenta`: abre la ventana de «Eliminar cuenta» de Ajustes. `periodo`: `cuerpo.periodo`.
export function SeccionPrivacidad({ idioma, periodo, onEliminarCuenta }) {
  const [retirando, setRetirando] = useState(false);
  const firmas = resumenFirmas(window.consentimientos);
  // Una fecha que faltara (no debería: las firmas se releen del servidor al entrar) sale como «—», sin inventarla.
  const fecha = (f) => fechaDeFirma(f && f.fecha, idioma) || "—";

  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, padding: "16px 18px 18px", marginTop: 16, maxWidth: 480 }}>
      <h2 style={{ display: "flex", alignItems: "center", gap: 8, margin: "0 0 4px", fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 19, color: "var(--green-dark)" }}>
        <ShieldCheck size={18} aria-hidden="true" /> {t(idioma, "ajustes.privacidad.titulo")}
      </h2>
      <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--ink-soft)", margin: "0 0 12px" }}>{t(idioma, "ajustes.privacidad.intro")}</p>

      {firmas.edad && (
        <p style={estiloLinea}>{t(idioma, "ajustes.privacidad.edad", { anio: firmas.edad.anio ?? "—", fecha: fecha(firmas.edad) })}</p>
      )}
      {firmas.terminos && (
        <p style={estiloLinea}>{t(idioma, "ajustes.privacidad.terminos", { fecha: fecha(firmas.terminos), version: firmas.terminos.version || "—" })}</p>
      )}
      {firmas.salud && (
        <p style={estiloLinea}>{t(idioma, "ajustes.privacidad.salud", { fecha: fecha(firmas.salud), version: firmas.salud.version || "—" })}</p>
      )}
      {!firmas.edad && !firmas.terminos && !firmas.salud && (
        <p style={{ ...estiloLinea, color: "var(--ink-soft)" }}>{t(idioma, "ajustes.privacidad.sinDato")}</p>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", margin: "8px 0 12px" }}>
        <a href="terminos.html" target="_blank" rel="noopener" style={estiloEnlace}>{t(idioma, "login.terminos")}</a>
        <a href="privacidad.html" target="_blank" rel="noopener" style={estiloEnlace}>{t(idioma, "login.privacidad")}</a>
      </div>

      <div style={{ borderTop: "1px solid var(--line)", padding: "12px 0 14px" }}>
        <DescargarMisDatos idioma={idioma} />
        <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 12, lineHeight: 1.45, color: "var(--ink-soft)", margin: "6px 0 0" }}>
          {t(idioma, "ajustes.privacidad.descargarAyuda", { donde: t(idioma, "premiumView.gestionarSuscripcion") })}
        </p>
      </div>

      <PermisoPeriodo periodo={periodo} idioma={idioma} />

      <button onClick={() => setRetirando(true)} style={estiloBotonRojo}>
        {t(idioma, "ajustes.privacidad.retirar")}
      </button>

      {retirando && (
        <ModalShell onClose={() => setRetirando(false)} title={t(idioma, "ajustes.privacidad.retirar")}>
          <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, lineHeight: 1.5, color: "var(--ink)", margin: "0 0 10px" }}>
            {t(idioma, "ajustes.privacidad.retirarTexto")}
          </p>
          <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 12.5, lineHeight: 1.5, color: "var(--ink-soft)", margin: "0 0 8px" }}>
            {t(idioma, "ajustes.privacidad.retirarCopia")}
          </p>
          <DescargarMisDatos idioma={idioma} />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
            <ModalBtn onClick={() => setRetirando(false)} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
            <ModalBtn
              onClick={() => {
                setRetirando(false);
                onEliminarCuenta();
              }}
              variant="danger"
            >
              {t(idioma, "ajustes.privacidad.retirarSeguir")}
            </ModalBtn>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
