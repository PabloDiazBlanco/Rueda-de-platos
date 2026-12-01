// ---------- ui/comun/cerrar-sesion.jsx ----------
// Cerrar sesión, con una confirmación breve. Hasta octubre de 2026 era un botón que auth-bootstrap.jsx
// pegaba fuera de React, flotando arriba a la derecha (z-index 9999) en todas las pantallas: obligaba a
// que toda barra a pantalla completa dejase ~110 px libres a ese lado y se tocaba sin querer. Ahora vive
// en Ajustes (la tarjeta de abajo) y, en pequeño, en la pantalla de alta, por si alguien ha entrado con
// otra cuenta y quiere salir antes de rellenar nada (`BotonCerrarSesionAlta`).
//
// El cierre en sí lo hace window.signOutUser (auth-bootstrap.jsx, el puente con Firebase): al cerrarse
// la sesión, su escucha de onAuthStateChanged vuelve sola a la bienvenida, así que aquí no hay que hacer
// nada más. El guardado automático de los datos principales (ui/estado/datos.js) espera solo medio segundo, de modo
// que lo último que se tocó ya está en la nube cuando se llega a confirmar.
//
// **Cambios sin enviar** (R4, subtarea S1b, decisión D-R4-4 de Pablo): lo que va por el motor de sincronización (el
// sueño, los pasos y las estrellas, y más adelante el resto) espera en la cola del aparato hasta que sale. Cerrar sesión
// borra esa cola (en un aparato compartido no se pueden quedar datos de salud de la cuenta), así que, si queda algo, la
// confirmación lo dice y deja elegir:
// - **esperar** a que se guarde: se envía ya y la sesión se cierra sola en cuanto todo ha llegado a la cuenta (sin
//   conexión, cuando vuelva);
// - **cerrar igualmente**, que siempre se puede (también desde «Actualiza FoodDraft», donde esos cambios no saldrían
//   nunca: allí no se ofrece esperar).
// Los cambios que no van a salir solos (apartados, o de una versión más nueva de la app) no se arreglan esperando: el
// texto lo dice y recuerda que «Descargar mis datos» los saca aparte.
import React, { useState, useEffect } from "react";
import { LogOut } from "lucide-react";
import { t } from "i18n";
import { leerCola } from "sincro-cola";
import { leerCopiasViejasEntreno } from "entreno-almacen";
import { copiasViejasSinPasar } from "entreno-operaciones";
import { ModalShell, ModalBtn } from "./modal.jsx";
import { FUENTE_TEXTO } from "../estilos.js";

// Lo que queda en el motor de esta sesión: `porEnviar` (saldrá solo), `noSaldran` (apartados o de una versión más
// nueva: esperar no los arregla), si se puede esperar y si no hay conexión. No se ofrece esperar con la app bloqueada:
// tampoco cuando la versión más nueva la ha encontrado una clave que no va por el motor (`window.storage.versionMayor`),
// porque entonces el motor aún no lo sabe y la espera no acabaría nunca (revisión de S1b, S2).
function pendientesDelMotor() {
  const motor = window.motor;
  if (!motor || typeof motor.estado !== "function") return { porEnviar: 0, noSaldran: colaSinMotor() + copiasViejasDelEntreno(null), puedeEsperar: false, sinConexion: false, sinMotor: true };
  const e = motor.estado();
  const porEnviar = typeof motor.porEnviar === "function" ? motor.porEnviar() : 0;
  const noSaldran = (e.apartadas || 0) + Math.max(0, (e.pendientes || 0) - porEnviar) + copiasViejasDelEntreno(motor);
  const versionMayor = !!(window.storage && typeof window.storage.versionMayor === "function" && window.storage.versionMayor());
  const bloqueado = e.bloqueado || e.cuentaEliminada || e.parado || e.cerrado || versionMayor;
  return { porEnviar, noSaldran, puedeEsperar: porEnviar > 0 && !bloqueado, sinConexion: !!e.sinConexion };
}

// Sin motor (no ha podido arrancar en esta visita), lo que dejó otra visita en la cola del aparato no saldrá desde aquí, y
// cerrar sesión lo borra igualmente (window.signOutUser): se avisa igual (revisión de S1b, M1). Las confirmadas ya están en
// la cuenta y no cuentan. Son las claves de logica/sincro-cola.js de esta cuenta (`fooddraft:pendientes…:<uid>`); una cola
// ilegible o de una versión más nueva no se cuenta (no se sabe qué lleva).
function colaSinMotor() {
  const uid = window.cuentaId;
  if (!uid) return 0;
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith("fooddraft:pendientes") && k.endsWith(":" + uid))
      .reduce((n, k) => {
        const c = leerCola(localStorage.getItem(k)).cola;
        return n + (c ? c.ops.filter((x) => x.estado !== "confirmada").length : 0);
      }, 0);
  } catch (e) {
    return 0;
  }
}

// Las copias del entreno de antes de R4 · S3b (`fooddraft:entreno-pendientes:<uid>`, `fooddraft:entreno-borrador:<uid>`) que
// no están en la cola del motor (la carga con S3b no llegó a pasarlas, no se han podido pasar —una sesión con fecha
// imposible— o una pestaña de antes las volvió a escribir): esperar no las envía y cerrar sesión las borra
// (window.signOutUser), así que cuentan entre las que no van a salir. Una por cada entreno terminado de la cola vieja, y el
// borrador viejo solo si lleva una sesión (tras cualquier entreno queda «no hay entreno», que no es nada sin guardar). Lo que
// ya tiene su operación en la cola del motor no cuenta (`copiasViejasSinPasar`, logica/entreno-operaciones.js; revisión de
// S3b, C2).
function copiasViejasDelEntreno(motor) {
  const uid = window.cuentaId;
  if (!uid) return 0;
  let entradas = [];
  try {
    const e = motor ? motor.entradas() : null;
    if (e) entradas = [...e.guardadas, ...e.soloEnMemoria];
  } catch (e) {
    entradas = [];
  }
  try {
    return copiasViejasSinPasar(leerCopiasViejasEntreno(localStorage, uid), entradas).length;
  } catch (e) {
    return 0; // sin localStorage no hay copias
  }
}

// Los pendientes del motor, al día mientras la ventana está abierta.
function usePendientesDelMotor() {
  const [p, setP] = useState(pendientesDelMotor);
  useEffect(() => {
    const motor = window.motor;
    if (!motor || typeof motor.suscribirEstado !== "function") return undefined;
    const quitar = motor.suscribirEstado(() => setP(pendientesDelMotor()));
    setP(pendientesDelMotor());
    return quitar;
  }, []);
  return p;
}

// `fueraDeLaApp`: se abre desde una pantalla sin Ajustes (alta, error de carga, «Actualiza FoodDraft»), así que no se
// puede recomendar descargar antes los datos (revisión de S1b, S3). Tampoco sin motor: «Descargar mis datos» lo necesita
// para saber qué hay sin guardar.
function ConfirmarCerrarSesion({ onCancel, idioma, fueraDeLaApp = false }) {
  const [saliendo, setSaliendo] = useState(false);
  const [esperando, setEsperando] = useState(false);
  const [error, setError] = useState("");
  const pend = usePendientesDelMotor();
  const hayPendientes = pend.porEnviar > 0 || pend.noSaldran > 0;

  async function salir() {
    if (saliendo) return;
    setError("");
    setSaliendo(true);
    try {
      await window.signOutUser();
    } catch (e) {
      setSaliendo(false);
      setEsperando(false);
      setError(t(idioma, "cerrarSesion.error"));
    }
  }

  function esperar() {
    setEsperando(true);
    try {
      if (window.motor) window.motor.enviarYa();
    } catch (e) {
      // si el motor ya no está, el efecto de abajo lo ve
    }
  }

  // Esperando: en cuanto no queda nada que pueda salir, se cierra la sesión sola. Si quedan cambios que no van a salir,
  // se deja de esperar y la ventana solo ofrece cerrar igualmente. Si deja de poder esperarse (la app se bloquea), igual.
  useEffect(() => {
    if (!esperando || saliendo) return;
    if (pend.porEnviar === 0 && pend.noSaldran === 0) salir();
    else if (!pend.puedeEsperar) setEsperando(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo reacciona a lo pendiente; salir y saliendo son los de la pintada en curso
  }, [esperando, pend.porEnviar, pend.noSaldran, pend.puedeEsperar]);

  const texto = { fontFamily: FUENTE_TEXTO, fontSize: 13.5, color: "var(--ink)", margin: 0, lineHeight: 1.45 };
  return (
    <ModalShell onClose={onCancel} title={t(idioma, hayPendientes ? "cerrarSesion.pendientesTitulo" : "cerrarSesion.confirmTitulo")}>
      {!hayPendientes && <p style={texto}>{t(idioma, "cerrarSesion.confirmTexto")}</p>}
      {pend.porEnviar > 0 && <p style={texto}>{t(idioma, "cerrarSesion.pendientesTexto", { n: pend.porEnviar })}</p>}
      {pend.noSaldran > 0 && <p style={{ ...texto, marginTop: pend.porEnviar > 0 ? 8 : 0 }}>{t(idioma, fueraDeLaApp || pend.sinMotor ? "cerrarSesion.noSaldranTextoFuera" : "cerrarSesion.noSaldranTexto", { n: pend.noSaldran })}</p>}
      {esperando && (
        <p role="status" style={{ ...texto, marginTop: 10, color: "var(--green-dark)", fontWeight: 700 }}>
          {t(idioma, pend.sinConexion ? "cerrarSesion.esperandoSinConexion" : "cerrarSesion.esperando")}
        </p>
      )}
      {error && <div style={{ fontFamily: FUENTE_TEXTO, color: "var(--rust)", fontSize: 12, marginTop: 8 }}>{error}</div>}
      <div style={{ display: "flex", justifyContent: "flex-end", flexWrap: "wrap", gap: 8, marginTop: 18 }}>
        <ModalBtn onClick={onCancel} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
        {hayPendientes && pend.puedeEsperar && (
          <ModalBtn onClick={esperar} variant="solid" disabled={esperando || saliendo}>{t(idioma, "cerrarSesion.esperar")}</ModalBtn>
        )}
        <ModalBtn onClick={salir} variant={hayPendientes ? "danger" : "solid"} disabled={saliendo}>
          {t(idioma, hayPendientes ? "cerrarSesion.igualmente" : "cerrarSesion.boton")}
        </ModalBtn>
      </div>
    </ModalShell>
  );
}

// Tarjeta de Ajustes: el mismo formato que «Repetir el cuestionario» y «Eliminar cuenta», pero en verde,
// porque salir no borra nada.
export function TarjetaCerrarSesion({ idioma }) {
  const [confirmando, setConfirmando] = useState(false);
  return (
    <div style={{ border: "1px solid var(--line)", borderRadius: 12, padding: "16px 18px", marginTop: 16, maxWidth: 480 }}>
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: 700, color: "var(--green-dark)", marginBottom: 4 }}>
        {t(idioma, "cerrarSesion.titulo")}
      </div>
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--ink-soft)", marginBottom: 10 }}>
        {t(idioma, "cerrarSesion.desc")}
      </div>
      <button
        onClick={() => setConfirmando(true)}
        style={{
          display: "inline-flex", alignItems: "center", gap: 6,
          fontFamily: FUENTE_TEXTO, fontSize: 12.5, fontWeight: 700,
          color: "var(--green-dark)", background: "var(--green-soft)", border: "none", borderRadius: 7,
          padding: "8px 12px", cursor: "pointer",
        }}
      >
        <LogOut size={14} /> {t(idioma, "cerrarSesion.boton")}
      </button>
      {confirmando && <ConfirmarCerrarSesion onCancel={() => setConfirmando(false)} idioma={idioma} />}
    </div>
  );
}

// En la pantalla de alta (asistente de perfil y cuestionario de alimentos): un botón pequeño arriba a
// la derecha, donde estaba el flotante de antes. Ahí no hay barra superior ni menú lateral con los que
// chocar, y es la única salida mientras no se ha llegado a Ajustes.
export function BotonCerrarSesionAlta({ idioma }) {
  const [confirmando, setConfirmando] = useState(false);
  return (
    <>
      <button
        onClick={() => setConfirmando(true)}
        style={{
          position: "fixed", top: 10, right: 10, zIndex: 30,
          display: "flex", alignItems: "center", gap: 5,
          fontFamily: FUENTE_TEXTO, fontSize: 12, fontWeight: 700, color: "var(--green-dark)",
          background: "var(--green-soft)", border: "none", borderRadius: 20, padding: "7px 12px",
          boxShadow: "0 1px 4px rgba(0,0,0,0.15)", cursor: "pointer",
        }}
      >
        <LogOut size={13} /> {t(idioma, "cerrarSesion.boton")}
      </button>
      {confirmando && <ConfirmarCerrarSesion onCancel={() => setConfirmando(false)} idioma={idioma} fueraDeLaApp />}
    </>
  );
}
