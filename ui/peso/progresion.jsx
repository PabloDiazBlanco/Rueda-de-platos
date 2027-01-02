// ---------- ui/peso/progresion.jsx ----------
// Tu progresión (destino `perfil-peso-progresion`, premium): la gráfica de las pesadas ya vistas, por meses o entera. Las de ahora no están: entran cuando
// se acaba su plazo, que es cuando se enseñan (ui/peso/seguimiento.jsx).
import React, { useState } from "react";
import { RANGOS_PROGRESION, comoVaElCiclo } from "peso";
import { t } from "i18n";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";
import { BotonCompartir } from "../comun/compartir.jsx";
import { diaYMes, formatoNumero } from "../entreno/comun.jsx";
import { Columna, Tarjeta } from "../cuerpo/piezas.jsx";
import { PesoLineChart, documentoSeguimiento } from "./grafica.jsx";

const SUAVE = { fontFamily: FUENTE_TEXTO, fontSize: 13, lineHeight: 1.5, color: "var(--ink-soft)" };
// El botón de compartir trae su aspecto escrito en línea: aquí va de lado a lado, como los de una pantalla.
const ESTILOS = `
  .compartir-ancho { display: flex; flex-direction: column; }
  .compartir-ancho button { justify-content: center; min-height: 48px; flex: 1; }
  .compartir-ancho > button { border: 1.5px solid var(--green) !important; border-radius: 14px !important; background: var(--card) !important; color: var(--green-dark) !important; font-size: 15px !important; font-weight: 700 !important; }
`;
export const CompartirAncho = (props) => <div className="compartir-ancho"><style>{ESTILOS}</style><BotonCompartir {...props} /></div>;

function Rangos({ rango, onElegir, idioma }) {
  return (
    <div role="group" aria-label={t(idioma, "pesoView.desdeCuando")} style={{ display: "flex", gap: 8, marginBottom: 14 }}>
      {RANGOS_PROGRESION.map(({ key }) => (
        <button key={key} type="button" aria-pressed={rango === key} onClick={() => onElegir(key)}
          style={{
            flex: "1 1 0", minWidth: 0, minHeight: 44, padding: "6px 4px", borderRadius: 14, border: `1px solid ${rango === key ? "var(--green-dark)" : "var(--line)"}`,
            background: rango === key ? "var(--green-dark)" : "var(--card)", color: rango === key ? "#fff" : "var(--ink)", fontFamily: FUENTE_TEXTO, fontSize: 14, fontWeight: 700,
          }}>
          {key === "todo" ? t(idioma, "pesoView.todo") : t(idioma, "rango." + key)}
        </button>
      ))}
    </div>
  );
}

// La primera pesada y la última del rango. Una fuera de lo normal no cuenta, salvo que no haya otra.
function PrimeraYUltima({ entradas, idioma }) {
  const normales = entradas.filter((e) => !e.atipico), lista = normales.length >= 2 ? normales : entradas;
  const extremos = [lista[0], lista[lista.length - 1]];
  const conAno = extremos[0].fecha.slice(0, 4) !== extremos[1].fecha.slice(0, 4);
  return (
    <div style={{ display: "flex", margin: "4px 0 18px", textAlign: "center" }}>
      {extremos.map((e, i) => (
        <div key={i} style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: FUENTE_TITULOS, fontSize: 25, color: "var(--green-dark)" }}>{formatoNumero(e.peso, idioma, 1)} kg</div>
          <div style={{ ...SUAVE, fontSize: 12.5 }}>{diaYMes(new Date(e.fecha + "T12:00:00"), idioma, false)}{conAno && ` · ${e.fecha.slice(0, 4)}`}</div>
        </div>
      ))}
    </div>
  );
}

// Cuándo entran las de ahora. En pausa, o ya con el plazo cumplido, no hay un día que decir.
function CuandoEntran({ pesoTracking, ahora, idioma }) {
  const { empezado, quedan, pausa } = comoVaElCiclo(pesoTracking, ahora);
  if (!empezado) return null;
  const dia = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + quedan);
  return <p style={{ ...SUAVE, margin: "16px 8px 0", textAlign: "center" }}>{pausa || quedan === 0 ? t(idioma, "pesoView.entranLuego") : t(idioma, "pesoView.entranEl", { fecha: diaYMes(dia, idioma, false) })}</p>;
}

export function ProgresionPeso({ pesoTracking, idioma }) {
  const [rango, setRango] = useState("3m");
  const ahora = new Date(), historial = pesoTracking.historial || [];
  const { dias } = RANGOS_PROGRESION.find((r) => r.key === rango);
  const entradas = historial
    .filter((e) => dias === Infinity || (ahora - new Date(e.fecha + "T00:00:00")) / 86400000 <= dias)
    .sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  return (
    <Columna>
      <Rangos rango={rango} onElegir={setRango} idioma={idioma} />
      {entradas.length >= 2 ? (
        <>
          <Tarjeta><PrimeraYUltima entradas={entradas} idioma={idioma} /><PesoLineChart entradas={entradas} tendencia={null} idioma={idioma} /></Tarjeta>
          <CompartirAncho construirDocumento={(formato) => documentoSeguimiento(entradas, null, t(idioma, "rango." + rango), idioma, formato)} nombreArchivo="seguimiento-peso.png" idioma={idioma} />
        </>
      ) : (
        <Tarjeta><p style={{ ...SUAVE, margin: 0 }}>{t(idioma, historial.length === 0 ? "pesoView.sinCiclosCerrados" : "pesoView.sinPesadasEnRango")}</p></Tarjeta>
      )}
      <CuandoEntran pesoTracking={pesoTracking} ahora={ahora} idioma={idioma} />
    </Columna>
  );
}
