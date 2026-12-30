// ---------- ui/ajustes/eliminar-cuenta.jsx ----------
// La ventana de «Eliminar cuenta»: la de Ajustes › Mi cuenta y la de «Antes de empezar» (ui/onboarding/antes-de-empezar.jsx).
import React, { useState } from "react";
import { t } from "i18n";
import { ModalShell, inputStyle, ModalBtn } from "../comun/modal.jsx";
import { FUENTE_TEXTO } from "../estilos.js";

// Requiere reautenticación (contraseña, o pop-up de Google si la cuenta usa ese login) antes de
// borrar nada — así window.deleteAccount (auth-bootstrap.jsx) nunca se encuentra a mitad de
// camino con una sesión caducada. Escribir "ELIMINAR" es una segunda confirmación deliberadamente
// más lenta que un simple clic, dado que la acción es irreversible.
export function DeleteAccountModal({ onClose, idioma }) {
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const esGoogle = window.authProvider === "google";
  // La palabra de confirmación también se traduce (ELIMINAR/DELETE) — si el aviso le pide a un
  // usuario en inglés que escriba "DELETE", la comprobación tiene que aceptar esa palabra, no la
  // española a la fuerza.
  const palabraConfirmacion = t(idioma, "deleteAccount.palabraConfirmacion");
  const listo = confirmText.trim().toUpperCase() === palabraConfirmacion.toUpperCase() && (esGoogle || password);

  function traducirError(code) {
    const map = {
      "needs-password": "deleteAccount.needsPassword",
      "auth/wrong-password": "deleteAccount.wrongPassword",
      "auth/invalid-credential": "deleteAccount.wrongPassword",
      "auth/popup-closed-by-user": "deleteAccount.popupCerrado",
      // Errores de la Cloud Function deleteAccount (functions/deleteAccount.js), que hace el borrado de verdad.
      "functions/failed-precondition": "deleteAccount.sesionCaducada",
      "functions/unavailable": "deleteAccount.noSeHaBorrado",
      "functions/deadline-exceeded": "deleteAccount.noSeHaBorrado",
    };
    return map[code] ? t(idioma, map[code]) : t(idioma, "deleteAccount.errorGenerico");
  }

  async function handleDelete() {
    if (!listo || loading) return;
    setError("");
    setLoading(true);
    try {
      await window.deleteAccount(password);
      // Tras borrar la cuenta, el listener de sesión de auth-bootstrap.jsx detecta el cierre
      // de sesión solo y vuelve a la pantalla de bienvenida — no hace falta hacer nada más aquí.
    } catch (err) {
      setLoading(false);
      setError(traducirError(err.code));
    }
  }

  return (
    // Lo que se escribe aquí (la contraseña, la palabra) no hace falta guardarlo.
    <ModalShell onClose={onClose} hayCambios={false} title={t(idioma, "perfilView.eliminarCuenta.titulo")}>
      <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, color: "var(--ink)", margin: "0 0 14px" }}>
        {t(idioma, "deleteAccount.desc")}
      </p>

      {!esGoogle && (
        <input
          type="password"
          placeholder={t(idioma, "deleteAccount.tuContrasena")}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ ...inputStyle, marginBottom: 10 }}
        />
      )}

      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11.5, color: "var(--ink-soft)", marginBottom: 5 }}>
        {t(idioma, "deleteAccount.escribePara", { palabra: palabraConfirmacion })}
      </div>
      <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} style={inputStyle} />

      {error && (
        <div style={{ fontFamily: FUENTE_TEXTO, color: "var(--rust)", fontSize: 12, marginTop: 8 }}>
          {error}
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
        <ModalBtn onClick={onClose} variant="ghost">{t(idioma, "deleteAccount.cancelar")}</ModalBtn>
        <ModalBtn onClick={handleDelete} variant="danger" disabled={!listo || loading}>
          {loading ? t(idioma, "deleteAccount.eliminando") : t(idioma, "perfilView.eliminarCuenta.titulo")}
        </ModalBtn>
      </div>
    </ModalShell>
  );
}
