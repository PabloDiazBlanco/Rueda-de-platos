// ---------- ui/comun/elegir-alimento.jsx ----------
// Elegir en el catálogo propio un alimento, casi siempre el que sustituye a otro, con buscador: primero los de su misma carpeta y después el resto
// (opcionesCambio, logica/comida-real.js). Lo usan «Cambié algo» (ui/menu/cambie-algo.jsx) y el aviso de borrar un alimento que está en
// algún plato (ui/catalogo/borrar-alimento.jsx).
import React, { useState } from "react";
import { Search } from "lucide-react";
import { t } from "i18n";
import { opcionesCambio } from "comida-real";
import { inputStyle, ModalBtn } from "./modal.jsx";
import { useAtras } from "./atras.js";
import { emojiDe } from "../despensa/piezas.jsx";
import { FUENTE_TEXTO } from "../estilos.js";

const normalizar = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function Grupo({ titulo, alimentos, onElegir, idioma }) {
  if (!alimentos.length) return null;
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase", color: "var(--ink-soft)", margin: "4px 0 6px" }}>{titulo}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {alimentos.map((f) => (
          <button
            key={f.id}
            onClick={() => onElegir(f)}
            style={{
              display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left", minHeight: 40,
              padding: "6px 8px", borderRadius: 8, border: "1px solid var(--line)", background: "var(--card)", cursor: "pointer",
              fontFamily: FUENTE_TEXTO, fontSize: 13, color: "var(--ink)",
            }}
          >
            <span style={{ fontSize: 17, flexShrink: 0 }}>{emojiDe(f)}</span>
            <span style={{ flex: 1, minWidth: 0 }}>{f.name}</span>
            <span style={{ fontSize: 11, color: "var(--ink-soft)", flexShrink: 0 }}>{t(idioma, "cambieAlgo.kcal100", { n: Math.round(f.kcal) })}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// `foodId` y `nombre`, los del que se cambia. Si no se cambia ninguno («+ Comí algo más»), `titulo` y `tituloLista` en su lugar: la lista es una
// sola, con todo el catálogo. `onElegir` recibe el alimento elegido.
export function ElegirAlimento({ data, foodId, nombre, titulo, tituloLista, onElegir, onVolver, idioma }) {
  const [busqueda, setBusqueda] = useState("");
  useAtras(onVolver);
  const { mismaCarpeta, resto } = opcionesCambio(data, { foodId });
  const q = normalizar(busqueda.trim());
  const filtrar = (lista) => (q ? lista.filter((f) => normalizar(f.name).includes(q)) : lista);
  return (
    <div>
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: 700, color: "var(--green-dark)", marginBottom: 8 }}>
        {titulo || t(idioma, "cambieAlgo.elegirTitulo", { nombre })}
      </div>
      <div style={{ position: "relative", marginBottom: 10 }}>
        <Search size={14} color="var(--ink-soft)" style={{ position: "absolute", left: 9, top: 11 }} />
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder={t(idioma, "cambieAlgo.buscar")}
          aria-label={t(idioma, "cambieAlgo.buscar")}
          style={{ ...inputStyle, paddingLeft: 28, fontSize: 16 }}
        />
      </div>
      <Grupo titulo={t(idioma, "cambieAlgo.mismaCarpeta")} alimentos={filtrar(mismaCarpeta)} onElegir={onElegir} idioma={idioma} />
      <Grupo titulo={tituloLista || t(idioma, "cambieAlgo.resto")} alimentos={filtrar(resto)} onElegir={onElegir} idioma={idioma} />
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
        <ModalBtn onClick={onVolver} variant="ghost">{t(idioma, "cambieAlgo.volver")}</ModalBtn>
      </div>
    </div>
  );
}
