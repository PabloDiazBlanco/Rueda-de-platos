// ---------- ui/ajustes/privacidad.jsx ----------
// Ajustes › Privacidad (auditoría de noviembre de 2026, etapa 2: L2): los textos legales, lo que se firmó en «Antes de empezar»
// (ui/onboarding/antes-de-empezar.jsx), cuándo y qué versión, y la forma de retirar el consentimiento de los datos de salud. El RGPD (art. 7.3)
// pide que retirarlo sea tan fácil como darlo, y que se diga antes qué pasa al hacerlo.
//
// Retirarlo equivale a eliminar la cuenta (D13): casi todo lo que guarda la app son datos de salud y sin ellos no puede calcular objetivos,
// preparar menús ni llevar el peso o el entreno. Por eso el botón no borra nada por sí mismo: explica eso, ofrece descargar antes una copia de los
// datos y lleva a la ventana de siempre de «Eliminar cuenta» (ui/ajustes/cuenta.jsx), con su contraseña y su palabra de confirmación, que hace el
// borrado de verdad (functions/deleteAccount.js, que se lleva también las firmas). Sin un camino propio de borrado, no hay dos que mantener.
//
// Las firmas llegan de auth-bootstrap.jsx (`window.consentimientos`, leídas al entrar, con la hora del servidor).
import React, { useState } from "react";
import { t } from "i18n";
import { resumenFirmas, fechaDeFirma } from "consentimientos";
import { ModalShell, ModalBtn } from "../comun/modal.jsx";
import { FUENTE_TEXTO } from "../estilos.js";
import { DescargarAntes, FilaDescargar } from "./descargar.jsx";
import { Apartado, FilaAccion, FilaEntra, FilaTexto, Grupo } from "./filas.jsx";
import { PermisoPeriodo, useCompletarRetirada } from "./permiso-periodo.jsx";

// `periodo`: `cuerpo.periodo` (ui/estado/cuerpo.js).
export function PrivacidadView({ periodo, entrar, params, idioma }) {
  const [retirando, setRetirando] = useState(false);
  useCompletarRetirada(periodo);
  const { edad, terminos, salud } = resumenFirmas(window.consentimientos);
  // Una fecha que faltara (no debería: las firmas se releen del servidor al entrar) sale como «—», sin inventarla.
  const fecha = (f) => fechaDeFirma(f && f.fecha, idioma) || "—";

  return (
    <Apartado params={params}>
      <Grupo titulo={t(idioma, "ajustes.privacidad.politicas")}>
        <FilaEntra ajuste="politica" titulo={t(idioma, "login.privacidad")} href="privacidad.html" />
        <FilaEntra ajuste="terminos" titulo={t(idioma, "login.terminos")} href="terminos.html" />
      </Grupo>

      <Grupo titulo={t(idioma, "ajustes.privacidad.permisos")} pie={t(idioma, "ajustes.privacidad.intro")}>
        {edad && <FilaTexto>{t(idioma, "ajustes.privacidad.edad", { anio: edad.anio ?? "—", fecha: fecha(edad) })}</FilaTexto>}
        {terminos && <FilaTexto>{t(idioma, "ajustes.privacidad.terminos", { fecha: fecha(terminos), version: terminos.version || "—" })}</FilaTexto>}
        {salud && <FilaTexto>{t(idioma, "ajustes.privacidad.salud", { fecha: fecha(salud), version: salud.version || "—" })}</FilaTexto>}
        {!edad && !terminos && !salud && <FilaTexto>{t(idioma, "ajustes.privacidad.sinDato")}</FilaTexto>}
        <FilaAccion ajuste="salud" titulo={t(idioma, "ajustes.privacidad.retirar")} color="var(--rust)" onClick={() => setRetirando(true)} />
      </Grupo>

      <PermisoPeriodo periodo={periodo} idioma={idioma} />

      <Grupo titulo={t(idioma, "ajustes.privacidad.tusDatos")} pie={t(idioma, "ajustes.privacidad.descargarAyuda", { donde: t(idioma, "premiumView.gestionarSuscripcion") })}>
        <FilaDescargar idioma={idioma} />
      </Grupo>

      {retirando && (
        <ModalShell onClose={() => setRetirando(false)} title={t(idioma, "ajustes.privacidad.retirar")}>
          <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, lineHeight: 1.5, color: "var(--ink)", margin: "0 0 10px" }}>
            {t(idioma, "ajustes.privacidad.retirarTexto")}
          </p>
          <DescargarAntes idioma={idioma} />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
            <ModalBtn onClick={() => setRetirando(false)} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
            <ModalBtn
              onClick={() => {
                setRetirando(false);
                entrar("ajustes-cuenta", { eliminar: true });
              }}
              variant="danger"
            >
              {t(idioma, "ajustes.privacidad.retirarSeguir")}
            </ModalBtn>
          </div>
        </ModalShell>
      )}
    </Apartado>
  );
}
