// ---------- ui/perfil/objetivos.jsx ----------
// Los objetivos diarios que salen del perfil: las kcal con su desglose, los macros y lo que toca en cada comida. Lo mismo se ve en Perfil › Tus objetivos y en
// la hoja «Tus objetivos» del Menú completo (HojaDeObjetivos, ui/menu/estadisticas.jsx).
import React, { useState } from "react";
import { AlertCircle, Moon, Utensils } from "lucide-react";
import { calcularObjetivosPerfil, objetivosPorComida } from "objetivos";
import { t } from "i18n";
import { CATEGORY_META } from "../comun/categorias.js";
import { Circulo, FilaAccion, FilaDato, Grupo } from "../comun/filas.jsx";
import { conMiles } from "../menu/cifras.js";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";

export function ObjetivosView({ perfil, idioma }) {
  return (
    <div style={{ maxWidth: 520, margin: "0 auto", padding: "18px 18px 6px", borderRadius: 20, background: "var(--card)", boxShadow: "0 2px 10px var(--borde-flotante)" }}>
      <CifraDelDia perfil={perfil} idioma={idioma} />
      <TusObjetivos perfil={perfil} idioma={idioma} />
    </div>
  );
}

// Las kcal de cada día, en grande, y de qué salen. Nada si el perfil está a medias: lo dice `TusObjetivos`.
export function CifraDelDia({ perfil, idioma }) {
  const objetivos = calcularObjetivosPerfil(perfil);
  if (!objetivos) return null;
  return (
    <div style={{ marginBottom: 16, textAlign: "center", fontFamily: FUENTE_TEXTO, fontSize: 13.5, color: "var(--ink-soft)" }}>
      <div>{t(idioma, "menuDia.objetivosDia")}</div>
      <div style={{ fontFamily: FUENTE_TITULOS, fontSize: 50, lineHeight: 1.15, color: "var(--green-dark)" }}>{conMiles(objetivos.kcal, idioma)}</div>
      <div>
        {objetivos.kcalEntrenamiento > 0
          ? t(idioma, "menuDia.desglose", { base: conMiles(objetivos.kcalBase, idioma), entrenamiento: conMiles(objetivos.kcalEntrenamiento, idioma) })
          : t(idioma, "objetivosModal.kcalDia")}
      </div>
    </div>
  );
}

const MACROS = [["prot", "proteina", "prot"], ["fat", "grasa", "grasa"], ["carb", "carbos", "carb"]];

// `platos`: el dibujo de cada comida, por su tipo (`{ Comida: <PlatoDeComida /> }`), para quien los tenga a mano; sin ellos, su icono.
export function TusObjetivos({ perfil, platos = {}, idioma }) {
  const [verDeDonde, setVerDeDonde] = useState(false);
  const objetivos = calcularObjetivosPerfil(perfil);
  // Quien se saltó el alta y rellena después el perfil puede no tener reparto hasta que se vuelve a abrir la app (logica/migraciones.js).
  const comidas = Object.keys((perfil && perfil.repartoComidas) || {});
  if (!objetivos) return <Aviso tam={13}>{t(idioma, "objetivosModal.perfilIncompleto")}</Aviso>;
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14, fontFamily: FUENTE_TEXTO }}>
        {MACROS.map(([clave, nombre, color]) => (
          <div key={clave} style={{ flex: "1 1 84px", padding: "10px 6px", borderRadius: 16, textAlign: "center", background: `var(--macro-${color}-suave)`, color: `var(--macro-${color}-texto)` }}>
            <b style={{ display: "block", fontSize: 18 }}>{objetivos[clave]} g</b>
            <span style={{ fontSize: 12.5 }}>{t(idioma, "objetivosModal." + nombre)}</span>
          </div>
        ))}
      </div>

      {objetivos.carbMinNotMet && (
        <div style={{ marginBottom: 14 }}>
          <Aviso tam={12}>{t(idioma, "objetivosModal.carbMinAviso", { carbMin: objetivos.carbMin, fatFloor: objetivos.fatFloor })}</Aviso>
        </div>
      )}

      {comidas.length > 0 && <PorComida objetivos={objetivos} reparto={perfil.repartoComidas} comidas={comidas} platos={platos} idioma={idioma} />}

      <div style={{ marginBottom: 12, padding: "0 14px", borderRadius: 16, background: "var(--paper)" }}>
        <Grupo sinCaja>
          <FilaAccion titulo={t(idioma, "menuDia.deDonde")} color="var(--ink)" desplegada={verDeDonde} onClick={() => setVerDeDonde(!verDeDonde)}>
            {verDeDonde && <DeDondeSalen objetivos={objetivos} idioma={idioma} />}
          </FilaAccion>
        </Grupo>
      </div>
    </>
  );
}

function DeDondeSalen({ objetivos, idioma }) {
  return (
    <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 12.5, lineHeight: 1.5, color: "var(--ink-soft)" }}>
      {objetivos.objetivo !== "mantenimiento" && (
        <p style={{ margin: "0 0 8px" }}>
          {t(idioma, "objetivosModal.tdee", {
            kcal: conMiles(objetivos.kcalMantenimiento, idioma),
            etapa: t(idioma, "objetivoEtapa." + objetivos.objetivo),
            signo: objetivos.ajustePct > 0 ? "+" : "",
            pct: objetivos.ajustePct,
          })}
        </p>
      )}
      <p style={{ margin: 0 }}>{t(idioma, "objetivosModal.formula")}</p>
    </div>
  );
}

// El icono de cada comida, si no hay un plato que enseñar: los de las carpetas de comidas ligeras, y uno para la comida y otro para la cena.
const ICONO_COMIDA = { "Desayuno": () => CATEGORY_META.desayuno.icon, "Media mañana": () => CATEGORY_META.media_manana.icon, "Merienda": () => CATEGORY_META.merienda.icon, "Cena": () => Moon };
function IconoDeComida({ tipo }) {
  const Icono = (ICONO_COMIDA[tipo] || (() => Utensils))();
  return <Circulo lado={46}><Icono size={20} /></Circulo>;
}

function PorComida({ objetivos, reparto, comidas, platos, idioma }) {
  return (
    <Grupo sinCaja>
      {comidas.map((mealType) => {
        const sub = objetivosPorComida(objetivos, mealType, reparto);
        return (
          <FilaDato
            key={mealType} destacada icono={platos[mealType] || <IconoDeComida tipo={mealType} />}
            titulo={<>{t(idioma, "mealType." + mealType)} <span style={{ fontWeight: 400, fontSize: 13, color: "var(--ink-soft)" }}>{Math.round(reparto[mealType] * 100)} %</span></>}
            ayuda={`${t(idioma, "macro.letra.prot")} ${sub.prot} · ${t(idioma, "macro.letra.grasa")} ${sub.fat} · ${t(idioma, "macro.letra.carb")} ${sub.carb}`}
            valor={conMiles(sub.kcal, idioma)} unidad="kcal"
          />
        );
      })}
    </Grupo>
  );
}

function Aviso({ children, tam }) {
  return (
    <div
      style={{
        fontFamily: FUENTE_TEXTO, fontSize: tam, color: "var(--mustard-dark)",
        background: "var(--mustard-soft)", borderRadius: 14, padding: "11px 13px",
        display: "flex", alignItems: "flex-start", gap: 8, lineHeight: 1.5,
      }}
    >
      <AlertCircle size={tam + 2} style={{ flexShrink: 0, marginTop: 1 }} />
      <span>{children}</span>
    </div>
  );
}
