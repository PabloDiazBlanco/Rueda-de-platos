// ---------- ui/ajustes/cuenta.jsx ----------
// Ajustes › Mi cuenta: repetir el cuestionario, cerrar sesión y eliminar la cuenta. Lo que se nota de verdad, junto y al final, y cada cosa con su
// confirmación.
import React from "react";
import { t } from "i18n";
import { ConfirmarCerrarSesion } from "../comun/cerrar-sesion.jsx";
import { Confirmar } from "../comun/confirmar.jsx";
import { useRecordado } from "../comun/recordado.js";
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

      {/* Un solo paso, sin volver a pedir la contraseña: cambia los alimentos y los bloques, pero no borra la cuenta, el peso ni los menús, y desde
          Platos se puede volver a editar todo a mano. */}
      {ventana === "repetir" && (
        <Confirmar
          titulo={t(idioma, "ajustes.repetirCuestionario.titulo")} si={t(idioma, "ajustes.repetirCuestionario.confirmar")} variante="danger"
          onSi={() => {
            cerrar();
            onRepetirCuestionario();
          }}
          onNo={cerrar} idioma={idioma}
        >
          {t(idioma, "ajustes.repetirCuestionario.confirmTexto")}
        </Confirmar>
      )}
      {ventana === "salir" && <ConfirmarCerrarSesion onCancel={cerrar} idioma={idioma} />}
      {ventana === "eliminar" && <DeleteAccountModal onClose={cerrar} idioma={idioma} />}
    </Apartado>
  );
}
