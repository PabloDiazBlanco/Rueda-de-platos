// ---------- ui/perfil/etapas.jsx ----------
// «Tus etapas», en Perfil: cada etapa (volumen, definición, mantenimiento) con sus fechas, sus calorías y su peso de referencia
// y, al tocar una, qué más cambió mientras duró. Es gratis: son decisiones de la propia persona. Sale del historial de decisiones
// (logica/decisiones.js), que se guarda solo; aquí no se cambia nada.
// Cuando no se sabe desde cuándo (lo de antes de que la app lo apuntara), se dice: no se inventa una fecha.
// En los textos es «etapa» y no «fase»: los informes de Cuerpo ya llaman «fase» a la del ciclo menstrual.
import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { t } from "i18n";
import { etapasDe } from "decisiones";
import { formatFechaCorta } from "peso";
import { formatoNumero } from "../entreno/comun.jsx";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";

// En euskera el año va delante, como en el resto de la app.
const fechaConAnio = (f, idioma) => (idioma === "eu" ? `${f.slice(0, 4)} ${formatFechaCorta(f, idioma)}` : `${formatFechaCorta(f, idioma)} ${f.slice(0, 4)}`);

function textoFechas({ desde, hasta }, idioma) {
  const v = { desde: desde && fechaConAnio(desde, idioma), hasta: hasta && fechaConAnio(hasta, idioma) };
  if (desde) return t(idioma, hasta ? "etapas.desdeHasta" : "etapas.desde", v);
  return t(idioma, hasta ? "etapas.hasta" : "etapas.sinFechas", v);
}

// «80 → 77»: el primer y el último valor de la etapa, o uno solo si no cambió. null si no se sabe.
function deA({ de, a }, idioma, decimales) {
  if (de === null || a === null) return null;
  const n = (x) => formatoNumero(x, idioma, decimales);
  return n(de) === n(a) ? n(a) : `${n(de)} → ${n(a)}`;
}

const listaO = (textos, idioma, entre = ", ") => (textos.length ? textos.join(entre) : t(idioma, "etapas.ninguno"));

// Cómo se escribe el valor de cada dato, con las palabras que ya usa la pantalla donde se cambia.
const TEXTOS = {
  calibracionKcal: (v, idioma) => `${v > 0 ? "+" : ""}${formatoNumero(v || 0, idioma, 0)} kcal`,
  palBase: (v, idioma) => t(idioma, "pal." + v),
  // Cada entrenamiento ya lleva comas dentro: entre uno y otro, punto y coma.
  entrenamientos: (v, idioma) => listaO(v.map((e) => t(idioma, "etapas.entrenamiento", {
    tipo: t(idioma, "entrenamiento." + e.tipo), n: e.frecuenciaSemanal, h: formatoNumero(e.horas, idioma),
  })), idioma, "; "),
  diasEntreno: (v, idioma) => listaO(v.map((d) => t(idioma, "menu.diaCorto." + d)), idioma),
  horaEntreno: (v, idioma) => t(idioma, "preentreno.franja." + (v || "varia")),
  entrenoComida: (v, idioma) => (v ? t(idioma, v.momento === "antes" ? "preentreno.antesDe" : "preentreno.despuesDe", { comida: t(idioma, "mealType." + v.comida) }) : t(idioma, "preentreno.noSe")),
  repartoComidas: (v, idioma) => Object.keys(v).map((m) => `${t(idioma, "mealType." + m)} ${formatoNumero(v[m] * 100, idioma, 0)} %`).join(", "),
  peso: (v, idioma) => `${formatoNumero(v, idioma)} kg`,
  altura: (v, idioma) => `${formatoNumero(v, idioma)} cm`,
  objetivos: (v, idioma) => t(idioma, "resumenMensual.kcalDia", { n: formatoNumero(v, idioma, 0) }),
};
// Sin valor puede ser una respuesta («no lo sé»), pero en lo demás es que no estaba puesto.
const SIN_VALOR_VALE = ["calibracionKcal", "horaEntreno", "entrenoComida"];
function textoValor(dato, valor, idioma) {
  if (valor === null && !SIN_VALOR_VALE.includes(dato)) return t(idioma, "etapas.sinPoner");
  try {
    return TEXTOS[dato](valor, idioma);
  } catch (e) {
    return "—"; // un valor de otra forma (dañado, o de una versión más nueva) no puede dejar Perfil en blanco
  }
}

function Cambio({ cambio, idioma }) {
  const { fecha, dato, antes, valor } = cambio;
  return (
    <li style={{ padding: "6px 0", borderTop: "1px solid var(--line)", lineHeight: 1.45 }}>
      <span style={{ color: "var(--ink-soft)" }}>{fechaConAnio(fecha, idioma)} · {t(idioma, "etapas.dato." + dato)}: </span>
      <b>{textoValor(dato, valor, idioma)}</b>
      {antes !== undefined && <span style={{ color: "var(--ink-soft)" }}> {t(idioma, "etapas.antes", { valor: textoValor(dato, antes, idioma) })}</span>}
    </li>
  );
}

function Etapa({ etapa, idioma }) {
  const [abierta, setAbierta] = useState(false);
  const kcal = deA(etapa.kcal, idioma, 0);
  const peso = deA(etapa.peso, idioma, 1);
  const cifras = [kcal && t(idioma, "resumenMensual.kcalDia", { n: kcal }), peso && t(idioma, "etapas.peso", { n: peso })].filter(Boolean).join(" · ");
  const suave = { fontSize: 12, color: "var(--ink-soft)", marginTop: 2, lineHeight: 1.4 };
  return (
    <li style={{ borderTop: "1px solid var(--line)" }}>
      <button
        type="button"
        onClick={() => setAbierta(!abierta)}
        aria-expanded={abierta}
        style={{ width: "100%", minHeight: 44, display: "flex", alignItems: "center", gap: 10, padding: "10px 0", border: "none", background: "none", textAlign: "left", fontFamily: FUENTE_TEXTO, color: "var(--ink)", cursor: "pointer" }}
      >
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 13.5, fontWeight: 700, color: etapa.hasta ? "var(--ink)" : "var(--green-dark)" }}>{t(idioma, "objetivoEtapa." + etapa.etapa)}</span>
          <span style={{ display: "block", ...suave }}>{textoFechas(etapa, idioma)}</span>
          {cifras && <span style={{ display: "block", ...suave }}>{cifras}</span>}
        </span>
        <ChevronDown size={16} aria-hidden="true" style={{ flexShrink: 0, color: "var(--ink-soft)", transform: abierta ? "rotate(180deg)" : "none" }} />
      </button>
      {abierta && (
        <ul style={{ listStyle: "none", margin: 0, padding: "0 0 10px", fontFamily: FUENTE_TEXTO, fontSize: 12.5 }}>
          {etapa.cambios.length
            ? etapa.cambios.map((c) => <Cambio key={c.fecha + c.dato} cambio={c} idioma={idioma} />)
            : <li style={{ color: "var(--ink-soft)" }}>{t(idioma, "etapas.sinCambios")}</li>}
        </ul>
      )}
    </li>
  );
}

export function TusEtapas({ decisiones, idioma }) {
  const etapas = etapasDe(decisiones);
  if (!etapas.length) return null;
  return (
    <section aria-labelledby="tus-etapas" style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, padding: "16px 18px 6px", maxWidth: 480, marginTop: 22, boxSizing: "border-box" }}>
      <h3 id="tus-etapas" style={{ margin: 0, fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 18, color: "var(--green-dark)" }}>{t(idioma, "etapas.titulo")}</h3>
      <p style={{ margin: "4px 0 10px", fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--ink-soft)", lineHeight: 1.45 }}>{t(idioma, "etapas.intro")}</p>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {etapas.map((e) => <Etapa key={(e.desde || "inicio") + e.etapa} etapa={e} idioma={idioma} />)}
      </ul>
    </section>
  );
}
