// ---------- ui/ajustes/cuenta.jsx ----------
// Ajustes › Mi cuenta: repetir el cuestionario, cerrar sesión y eliminar la cuenta. Lo que se nota de verdad, junto y al final, y cada cosa con su
// confirmación.
import React from "react";
import { t } from "i18n";
import { ConfirmarCerrarSesion } from "../comun/cerrar-sesion.jsx";
import { ModalShell, ModalBtn } from "../comun/modal.jsx";
import { useRecordado } from "../comun/recordado.js";
import { FUENTE_TEXTO } from "../estilos.js";
import { DeleteAccountModal } from "./eliminar-cuenta.jsx";
import { Apartado, FilaAccion, Grupo } from "./filas.jsx";

// `params.eliminar`: se viene de «Retirar el consentimiento de salud» (ui/ajustes/privacidad.jsx), que supone eliminar la cuenta: la ventana sale
// ya abierta. Cuál hay abierta se recuerda en el paso, para que la de entonces no vuelva a salir sola si la pantalla se monta otra vez.
export function CuentaView({ onRepetirCuestionario, params, idioma }) {
  const [ventana, setVentana] = useRecordado("ventana", params && params.eliminar ? "eliminar" : null); // null | "repetir" | "salir" | "eliminar"
  const cerrar = () => setVentana(null);
  return (
    <Apartado params={params}>
      <Grupo titulo={t(idioma, "ajustes.cuenta.empezarDeNuevo")} pie={t(idioma, "ajustes.repetirCuestionario.desc")}>
        <FilaAccion ajuste="cuestionario" titulo={t(idioma, "ajustes.repetirCuestionario.titulo")} onClick={() => setVentana("repetir")} />
      </Grupo>
      <Grupo titulo={t(idioma, "ajustes.cuenta.sesion")} pie={t(idioma, "cerrarSesion.desc")}>
        <FilaAccion ajuste="cerrar-sesion" titulo={t(idioma, "cerrarSesion.boton")} onClick={() => setVentana("salir")} />
      </Grupo>
      <Grupo pie={t(idioma, "perfilView.eliminarCuenta.desc")}>
        <FilaAccion ajuste="eliminar-cuenta" titulo={t(idioma, "perfilView.eliminarCuenta.boton")} color="var(--rust)" onClick={() => setVentana("eliminar")} />
      </Grupo>

      {ventana === "repetir" && (
        <ConfirmRepetirCuestionarioModal
          onCancel={cerrar}
          onConfirm={() => {
            cerrar();
            onRepetirCuestionario();
          }}
          idioma={idioma}
        />
      )}
      {ventana === "salir" && <ConfirmarCerrarSesion onCancel={cerrar} idioma={idioma} />}
      {ventana === "eliminar" && <DeleteAccountModal onClose={cerrar} idioma={idioma} />}
    </Apartado>
  );
}

// Confirmación simple (sin reautenticación, a diferencia de eliminar cuenta): repetir el
// cuestionario reemplaza los ingredientes/bloques actuales, pero no es una acción destructiva de
// verdad — no borra cuenta ni datos de peso/menús, y siempre se puede volver a editar a mano desde
// Platos después. Por eso un solo paso de confirmación es suficiente.
function ConfirmRepetirCuestionarioModal({ onCancel, onConfirm, idioma }) {
  return (
    <ModalShell onClose={onCancel} title={t(idioma, "ajustes.repetirCuestionario.titulo")}>
      <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, color: "var(--ink)", margin: 0 }}>
        {t(idioma, "ajustes.repetirCuestionario.confirmTexto")}
      </p>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
        <ModalBtn onClick={onCancel} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
        <ModalBtn onClick={onConfirm} variant="danger">{t(idioma, "ajustes.repetirCuestionario.confirmar")}</ModalBtn>
      </div>
    </ModalShell>
  );
}
