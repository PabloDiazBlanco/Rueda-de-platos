// ---------- ui/peso/hojas.jsx ----------
// Las dos hojas de Peso: cada cuánto te pesas (las veces por semana y las semanas hasta verlo) y pausar unos días.
import React, { useState } from "react";
import { DIAS_SUGERIDOS_PESO, PESO_DURACIONES, PESO_FRECUENCIAS } from "peso";
import { t } from "i18n";
import { FUENTE_TEXTO } from "../estilos.js";
import { BotonPrincipal } from "../comun/botones.jsx";
import { CabeceraHoja, HojaInferior } from "../comun/hoja.jsx";
import { inputStyle } from "../comun/modal.jsx";

const LETRA = { fontFamily: FUENTE_TEXTO, lineHeight: 1.45, color: "var(--ink-soft)" };
const Frase = ({ children }) => <p style={{ ...LETRA, margin: "0 0 18px", fontSize: 13, textAlign: "center" }}>{children}</p>;
const ESTILOS = `
  .opcion-peso:has(:focus-visible) { outline: 2px solid var(--mustard); outline-offset: 2px; }
  .opcion-peso input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; }
`;

// Una elección en casillas grandes. Son botones de opción del navegador, sin dibujo: así funcionan las flechas del teclado.
function Casillas({ rotulo, nombre, opciones, valor, onElegir, quieta }) {
  return (
    <fieldset disabled={quieta} style={{ ...LETRA, margin: "0 0 20px", padding: 0, border: "none", minWidth: 0 }}>
      <legend style={{ padding: 0, margin: "0 0 9px 4px", fontSize: 13.5, fontWeight: 700 }}>{rotulo}</legend>
      <div style={{ display: "flex", gap: 9 }}>
        {opciones.map((o) => (
          <label key={o.valor} className="opcion-peso" style={{
            position: "relative", flex: "1 1 0", minWidth: 0, padding: "13px 5px", borderRadius: 16, textAlign: "center", fontSize: 12.5, opacity: quieta && o.valor !== valor ? 0.55 : 1,
            boxShadow: o.valor === valor ? "inset 0 0 0 2.5px var(--green)" : "inset 0 0 0 1.5px var(--line)", background: o.valor === valor ? "var(--green-soft)" : undefined,
          }}>
            <input type="radio" name={nombre} checked={o.valor === valor} onChange={() => onElegir(o.valor)} />
            <b style={{ display: "block", marginBottom: 3, fontSize: 17, color: "var(--ink)" }}>{o.titulo}</b>{o.detalle}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// «Lunes, miércoles y viernes». Los números, como los da Date.getDay().
const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
function diasDe(veces, idioma) {
  const nombres = DIAS_SUGERIDOS_PESO[veces].map((d, i) => { const n = t(idioma, "dia." + DIAS[d]); return i && idioma !== "en" ? n.toLowerCase() : n; });
  return t(idioma, "pesoView.listaDeDias", { dias: nombres.slice(0, -1).join(", "), ultimo: nombres[nombres.length - 1] });
}

// `empezado`: ya hay pesadas. Entonces no se cambia, porque movería el plazo de las que ya están: se ve lo que hay y se dice cuándo se podrá.
export function HojaCadaCuanto({ vecesSemana, duracionSemanas, empezado, onGuardar, onCerrar, idioma }) {
  const [veces, setVeces] = useState(vecesSemana);
  const [semanas, setSemanas] = useState(duracionSemanas);
  const titulo = t(idioma, "pesoView.cadaCuanto"), hayCambios = veces !== vecesSemana || semanas !== duracionSemanas;
  function guardar() {
    if (hayCambios) onGuardar({ vecesSemana: veces, duracionSemanas: semanas });
    onCerrar();
  }
  return (
    <HojaInferior titulo={titulo} cabecera={<CabeceraHoja titulo={titulo} />} hayCambios={hayCambios} onCerrar={onCerrar} idioma={idioma}>
      <style>{ESTILOS}</style>
      <Casillas rotulo={t(idioma, "pesoView.vecesPorSemana")} nombre="veces-peso" quieta={empezado} valor={veces} onElegir={setVeces}
        opciones={PESO_FRECUENCIAS.map((v) => ({ valor: v, titulo: t(idioma, "pesoView.nVeces", { n: v }), detalle: diasDe(v, idioma) }))} />
      <Casillas rotulo={t(idioma, "pesoView.cuandoLoMiramos")} nombre="semanas-peso" quieta={empezado} valor={semanas} onElegir={setSemanas}
        opciones={PESO_DURACIONES.map((v) => ({ valor: v, titulo: v, detalle: t(idioma, "pesoView.semanas") }))} />
      <Frase>{t(idioma, empezado ? "pesoView.yaHasEmpezado" : "pesoView.diasSugeridos")}</Frase>
      {empezado ? <BotonPrincipal onClick={onCerrar} style={{ borderRadius: 14 }}>{t(idioma, "common.cerrar")}</BotonPrincipal> : <BotonPrincipal onClick={guardar} style={{ borderRadius: 14 }}>{t(idioma, "common.guardar")}</BotonPrincipal>}
    </HojaInferior>
  );
}

export function HojaPausa({ onPausar, onCerrar, idioma }) {
  const [motivo, setMotivo] = useState("");
  const titulo = t(idioma, "pesoView.pausar");
  return (
    // El motivo es opcional: con el hueco vacío no hay nada que perder al salir.
    <HojaInferior titulo={titulo} cabecera={<CabeceraHoja titulo={titulo} />} hayCambios={!!motivo.trim()} onCerrar={onCerrar} idioma={idioma}>
      <Frase>{t(idioma, "pesoView.pausarAyuda")}</Frase>
      <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder={t(idioma, "pesoView.motivoPlaceholder")} aria-label={t(idioma, "pesoView.motivoPlaceholder")} style={{ ...inputStyle, minHeight: 48, marginBottom: 14, borderRadius: 14 }} />
      <BotonPrincipal onClick={() => { onPausar(motivo.trim()); onCerrar(); }} style={{ borderRadius: 14 }}>{t(idioma, "pesoView.pausarBoton")}</BotonPrincipal>
    </HojaInferior>
  );
}
