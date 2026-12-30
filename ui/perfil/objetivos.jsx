// ---------- ui/perfil/objetivos.jsx ----------
// Los objetivos diarios que salen del perfil: las kcal con su desglose, los macros y lo que toca en cada comida. El mismo contenido se ve en
// Perfil › Tus objetivos y en la ventana del botón «Objetivos» del Menú completo (ObjetivosModal, ui/menu/estadisticas.jsx).
import React from "react";
import { AlertCircle } from "lucide-react";
import { calcularObjetivosPerfil, objetivosPorComida } from "objetivos";
import { t } from "i18n";
import { MacroPill } from "../comun/tarjetas.jsx";
import { FUENTE_TEXTO } from "../estilos.js";

export function ObjetivosView({ perfil, idioma }) {
  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, padding: "18px 18px 20px", maxWidth: 480 }}>
      <TusObjetivos perfil={perfil} idioma={idioma} />
    </div>
  );
}

export function TusObjetivos({ perfil, idioma }) {
  const objetivos = calcularObjetivosPerfil(perfil);
  // Quien se saltó el alta y rellena después el perfil puede no tener reparto hasta que se vuelve a abrir la app (logica/migraciones.js).
  const comidas = Object.keys((perfil && perfil.repartoComidas) || {});
  if (!objetivos) return <Aviso tam={13}>{t(idioma, "objetivosModal.perfilIncompleto")}</Aviso>;
  return (
    <>
      <div style={{ textAlign: "center", marginBottom: 16 }}>
        <div style={{ fontSize: 32, fontWeight: 700, color: "var(--green-dark)" }}>{objetivos.kcal}</div>
        <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11.5, color: "var(--ink-soft)" }}>{t(idioma, "objetivosModal.kcalDia")}</div>
        {objetivos.kcalEntrenamiento > 0 && (
          <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, color: "var(--ink-soft)", marginTop: 4 }}>
            {t(idioma, "objetivosModal.desglose", { base: objetivos.kcalBase, entrenamiento: objetivos.kcalEntrenamiento })}
          </div>
        )}
        {objetivos.objetivo !== "mantenimiento" && (
          <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, color: "var(--ink-soft)", marginTop: 2 }}>
            {t(idioma, "objetivosModal.tdee", {
              kcal: objetivos.kcalMantenimiento,
              etapa: t(idioma, "objetivoEtapa." + objetivos.objetivo),
              signo: objetivos.ajustePct > 0 ? "+" : "",
              pct: objetivos.ajustePct,
            })}
          </div>
        )}
      </div>
      <div style={{ display: "flex", justifyContent: "center", gap: 6, marginBottom: 16 }}>
        <MacroPill label={t(idioma, "objetivosModal.proteina")} value={`${objetivos.prot}g`} color="var(--macro-prot-texto)" bg="var(--macro-prot-suave)" />
        <MacroPill label={t(idioma, "objetivosModal.grasa")} value={`${objetivos.fat}g`} color="var(--macro-grasa-texto)" bg="var(--macro-grasa-suave)" />
        <MacroPill label={t(idioma, "objetivosModal.carbos")} value={`${objetivos.carb}g`} color="var(--macro-carb-texto)" bg="var(--macro-carb-suave)" />
      </div>

      {objetivos.carbMinNotMet && (
        <div style={{ marginBottom: 16 }}>
          <Aviso tam={12}>{t(idioma, "objetivosModal.carbMinAviso", { carbMin: objetivos.carbMin, fatFloor: objetivos.fatFloor })}</Aviso>
        </div>
      )}

      {comidas.length > 0 && <PorComida objetivos={objetivos} reparto={perfil.repartoComidas} comidas={comidas} idioma={idioma} />}

      <div
        style={{
          fontFamily: FUENTE_TEXTO, fontSize: 11.5, color: "var(--ink-soft)",
          background: "var(--paper)", borderRadius: 8, padding: "10px 12px", lineHeight: 1.5,
        }}
      >
        {t(idioma, "objetivosModal.formula")}
      </div>
    </>
  );
}

function PorComida({ objetivos, reparto, comidas, idioma }) {
  return (
    <>
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
        {t(idioma, "objetivosModal.repartoPorComida")}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 16 }}>
        {comidas.map((mealType) => {
          const sub = objetivosPorComida(objetivos, mealType, reparto);
          return (
            <div
              key={mealType}
              style={{
                display: "flex", justifyContent: "space-between", alignItems: "center",
                fontFamily: FUENTE_TEXTO, fontSize: 12.5,
                background: "var(--card)", border: "1px solid var(--line)", borderRadius: 7, padding: "7px 11px",
              }}
            >
              <span>{t(idioma, "mealType." + mealType)} <span style={{ color: "var(--ink-soft)", fontSize: 10.5 }}>({Math.round(reparto[mealType] * 100)}%)</span></span>
              <span style={{ color: "var(--ink-soft)" }}>
                {sub.kcal} kcal · {t(idioma, "macro.letra.prot")}{sub.prot} · {t(idioma, "macro.letra.grasa")}{sub.fat} · {t(idioma, "macro.letra.carb")}{sub.carb}
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}

function Aviso({ children, tam }) {
  return (
    <div
      style={{
        fontFamily: FUENTE_TEXTO, fontSize: tam, color: "var(--mustard-dark)",
        background: "var(--mustard-soft)", borderRadius: 8, padding: "11px 13px",
        display: "flex", alignItems: "flex-start", gap: 8, lineHeight: 1.5,
      }}
    >
      <AlertCircle size={tam + 2} style={{ flexShrink: 0, marginTop: 1 }} />
      <span>{children}</span>
    </div>
  );
}
