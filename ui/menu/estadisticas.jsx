// ---------- ui/menu/estadisticas.jsx ----------
// Los números del Menú completo: la tarjeta del día (las kcal, los macros y, debajo, la fibra, los azúcares y la sal), las medias de la semana de esos tres
// frente a la OMS, que salen en la hoja de los días, y la hoja de los objetivos.
import React from "react";
import { fmt } from "macros";
import { nutrientesDelDia, resumenNutrientesSemana } from "salud-publica";
import { t } from "i18n";
import { formatoNumero } from "../comun/numeros.js";
import { HojaInferior } from "../comun/hoja.jsx";
import { NivelBadge } from "../peso/seguimiento.jsx";
import { CifraDelDia, TusObjetivos } from "../perfil/objetivos.jsx";
import { conMiles } from "./cifras.js";
import { FUENTE_TEXTO } from "../estilos.js";

// Una cantidad contra su objetivo o su tope: la barra se llena al llegar. Si se pasa de donde no debe, en óxido, ella y la cifra (el criterio de las gráficas).
function Barra({ nombre, valor, tope, color, fuera, decimales = 0, fina, pie, idioma }) {
  const cifra = (n) => formatoNumero(n, idioma, decimales);
  return (
    <div style={{ flex: "1 1 88px", minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0 4px", fontSize: 11.5 }}>
        <span style={{ color: "var(--ink-soft)" }}>{nombre}</span>
        <b style={{ color: fuera ? "var(--rust)" : "var(--ink)" }}>{cifra(valor)}{tope ? `/${cifra(tope)}` : " g"}</b>
      </div>
      {!!tope && (
        <div aria-hidden="true" style={{ height: fina ? 5 : 7, marginTop: 5, borderRadius: 9, background: "var(--paper)", overflow: "hidden" }}>
          <div style={{ width: `${Math.min(100, (valor / tope) * 100)}%`, height: "100%", borderRadius: 9, background: fuera ? "var(--rust)" : color }} />
        </div>
      )}
      {pie && <div style={{ marginTop: 3, fontSize: 11.5, color: "var(--ink-soft)" }}>{pie}</div>}
    </div>
  );
}
const TRES = { display: "flex", flexWrap: "wrap", gap: "12px 10px" };

// El color del % de kcal. Con lo que se lleva comido, quedarse corto es lo normal a media mañana; con el día entero del menú, no.
function colorDelPorcentaje(pct, loComido) {
  if (pct > 110) return "var(--rust)";
  return pct < 90 && !loComido ? "var(--mustard-dark)" : "var(--green)";
}

// Lo que hay que saber de esas cifras, debajo.
function notasDelDia({ totales, plan, esHoy, loComido, objetivos, faltan, idioma }) {
  const cuantas = (n, una, varias) => n > 0 && t(idioma, n === 1 ? una : varias, { n });
  return [
    loComido && totales.sinSaber > 0 && t(idioma, "menuDia.sinSaber"),
    loComido && t(idioma, "menuDia.todoElMenu", { n: conMiles(plan.kcal, idioma) }),
    !loComido && esHoy && t(idioma, "menuDia.alMarcar"),
    !loComido && cuantas(totales.cambiadas, "dayStats.conCambiosUna", "dayStats.conCambios"),
    !loComido && cuantas(totales.noComidas, "dayStats.noComidasUna", "dayStats.noComidas"),
    !(objetivos && objetivos.kcal) && t(idioma, "dayStats.fijaObjetivo"),
    faltan.length > 0 && t(idioma, "menuDia.faltaDato", { lista: faltan.map((que) => t(idioma, `saludPublica.${que}.nombre`)).join(", ") }),
  ].filter(Boolean);
}

// La tarjeta del día. `totales`: lo que se enseña, con sus macros, fibra, azúcares y sal. Hoy, en cuanto se marca una comida, es lo que se lleva comido
// (`loComido`) y el menú entero (`plan`) pasa a una línea; sin nada marcado, y en los demás días, el menú entero, con lo comido de verdad donde se sabe. `faltan`: de qué
// nutrientes falta el dato en algún alimento (`datosQueFaltan`, logica/menu-dia.js).
export function DayStatsPanel({ totales, plan, esHoy, loComido, faltan, objetivos, idioma }) {
  const objetivo = (objetivos && objetivos.kcal) || null;
  const pct = objetivo && Math.round((totales.kcal / objetivo) * 100);
  const macro = (clave, nombre, color) => ({ clave, nombre: t(idioma, "objetivosModal." + nombre), valor: totales[clave], tope: objetivos && objetivos[clave], color: `var(--macro-${color})` });
  const macros = [macro("prot", "proteina", "prot"), macro("fat", "grasa", "grasa"), macro("carb", "carbos", "carb")];
  return (
    <section aria-label={t(idioma, "menuDia.numeros")} style={{ marginBottom: 16, padding: "18px 15px 15px", borderRadius: 20, background: "var(--card)", boxShadow: "0 2px 10px var(--borde-flotante)", fontFamily: FUENTE_TEXTO }}>
      <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: "0 6px" }}>
        <b style={{ fontSize: 32, lineHeight: 1.1 }}>{conMiles(totales.kcal, idioma)}</b>
        <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>{objetivo ? t(idioma, "menuDia.deKcal", { total: conMiles(objetivo, idioma) }) : "kcal"}</span>
        {pct !== null && <b style={{ marginLeft: "auto", fontSize: 16, color: colorDelPorcentaje(pct, loComido) }}>{pct} %</b>}
      </div>
      {objetivo && (
        <div aria-hidden="true" style={{ height: 9, margin: "9px 0 15px", borderRadius: 9, background: "var(--paper)", overflow: "hidden" }}>
          <div style={{ width: `${Math.min(100, pct)}%`, height: "100%", borderRadius: 9, background: pct > 110 ? "var(--rust)" : "var(--mustard)" }} />
        </div>
      )}
      <div style={{ ...TRES, marginTop: objetivo ? 0 : 12 }}>
        {macros.map(({ clave, ...m }) => <Barra key={clave} {...m} fuera={!!m.tope && m.valor > m.tope * 1.1} idioma={idioma} />)}
      </div>
      <div style={{ ...TRES, marginTop: 14, paddingTop: 13, borderTop: "1px solid var(--line)" }}>
        {nutrientesDelDia(totales, objetivo).map((n) => (
          <Barra key={n.clave} nombre={t(idioma, "menuDia." + n.clave)} valor={n.valor} tope={n.tope} color="var(--ink-soft)" fuera={n.fuera} decimales={n.clave === "sal" ? 1 : 0} fina pie={t(idioma, "menuDia." + n.tipo)} idioma={idioma} />
        ))}
      </div>
      {notasDelDia({ totales, plan, esHoy, loComido, objetivos, faltan, idioma }).map((nota) => (
        <p key={nota} style={{ margin: "11px 0 0", fontSize: 12, lineHeight: 1.4, color: "var(--ink-soft)" }}>{nota}</p>
      ))}
    </section>
  );
}

// Media diaria de sal, azúcares y fibra de la semana del menú actual, comparada contra los
// umbrales de la OMS (ver logica/salud-publica.js). El umbral de azúcar se ajusta a tu objetivo de
// kcal si lo tienes calculado; si no, usa la dieta de referencia de 2000 kcal del propio estudio.
export function ResumenSaludPublica({ data, menu, week, objetivos, idioma }) {
  const resumen = resumenNutrientesSemana(data, menu, week, objetivos?.kcal);
  if (!resumen) return null;

  const filas = [
    { key: "sal", label: t(idioma, "saludPublica.sal"), unidad: "g", info: resumen.sal, detalle: t(idioma, "saludPublica.detalleSal", { n: resumen.sal.umbral }) },
    { key: "azucares", label: t(idioma, "saludPublica.azucares"), unidad: "g", info: resumen.azucares, detalle: t(idioma, "saludPublica.detalleAzucares", { optimo: fmt(resumen.azucares.umbralOptimo), maximo: fmt(resumen.azucares.umbralMaximo) }) },
    { key: "fibra", label: t(idioma, "saludPublica.fibra"), unidad: "g", info: resumen.fibra, detalle: t(idioma, "saludPublica.detalleFibra", { n: resumen.fibra.umbral }) },
  ];

  const avisos = ["sal", "azucares", "fibra"].filter((k) => resumen.faltanDatos[k].length > 0);

  return (
    <div style={{ background: "var(--paper)", borderRadius: 14, padding: "14px 16px" }}>
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 12.5, fontWeight: 700, color: "var(--ink)", marginBottom: 2 }}>
        {t(idioma, "saludPublica.titulo")}
      </div>
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 10.5, color: "var(--ink-soft)", marginBottom: 12 }}>
        {t(idioma, "saludPublica.sobreDias", { dias: resumen.dias, plural: resumen.dias === 1 ? "" : "s" })}
        {resumen.azucares.kcalPersonalizada ? t(idioma, "saludPublica.azucarAjustado") : ""}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {filas.map((f) => (
          <div key={f.key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div>
              <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 12.5, color: "var(--ink)" }}>
                {f.label}: <strong>{t(idioma, "saludPublica.porDia", { valor: fmt(f.info.media), unidad: f.unidad })}</strong>
              </div>
              <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 10.5, color: "var(--ink-soft)" }}>{f.detalle}</div>
            </div>
            <NivelBadge nivel={f.info.nivel} idioma={idioma} />
          </div>
        ))}
      </div>

      {avisos.length > 0 && (
        <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 10.5, color: "var(--mustard-dark)", marginTop: 12, lineHeight: 1.5 }}>
          {t(idioma, "saludPublica.calculoIncompleto", { lista: avisos.map((k) => t(idioma, "saludPublica." + k + ".nombre")).join(", ") })}
        </div>
      )}
    </div>
  );
}

// «Tus objetivos», en «⋯»: lo mismo que Perfil › Tus objetivos, con las kcal del día arriba. `platos`: los de las comidas que se están viendo, para reconocerlas.
export function HojaDeObjetivos({ perfil, platos, onCerrar, idioma }) {
  return (
    <HojaInferior titulo={t(idioma, "menuDia.objetivos")} cabecera={<CifraDelDia perfil={perfil} idioma={idioma} />} onCerrar={onCerrar} idioma={idioma}>
      <TusObjetivos perfil={perfil} platos={platos} idioma={idioma} />
    </HojaInferior>
  );
}
