// ---------- ui/comun/tarjetas.jsx ----------
// Piezas de presentación reutilizadas en muchas pantallas: rejillas de tarjetas,
// enlaces de vuelta y distintivos de macros.
import React from "react";
import { ChevronRight } from "lucide-react";
import { FUENTE_TEXTO } from "../estilos.js";
import { Candado } from "../inicio/icono.jsx";

// Rejilla de tarjetas grandes: las de Menús, Informes y Perfil.
// `candado`: si la tarjeta lo lleva, lo que quiere decir («premium»), que es como se lee en voz alta.
export function BigCardGrid({ cards, onSelect }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <button
            key={c.key}
            onClick={() => onSelect(c.key)}
            aria-label={c.candado ? [c.label, c.candado, c.desc].join(", ") : undefined}
            style={{
              cursor: "pointer", background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12,
              padding: "18px 12px", textAlign: "center", fontFamily: FUENTE_TEXTO,
            }}
          >
            <span style={{ position: "relative", display: "inline-block", marginBottom: 6 }}>
              <Icon size={24} color={c.color} style={{ display: "block" }} />
              {c.candado && <Candado size={20} fuera={14} debajo={2} />}
            </span>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: c.color }}>{c.label}</div>
            {c.desc && <div style={{ fontSize: 10.5, color: "var(--ink-soft)", marginTop: 2 }}>{c.desc}</div>}
          </button>
        );
      })}
    </div>
  );
}

// Una fila que lleva a otra pantalla: su `icono` o, si no es uno de lucide, su `dibujo` (un emoji, o ya pintado), el nombre, una línea que dice qué hay y la flecha. Para una sola cosa suelta;
// varias juntas van en BigCardGrid.
export function TarjetaFila({ dibujo, icono: Icono, titulo, detalle, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: "flex", alignItems: "center", gap: 11, width: "100%", marginBottom: 14, padding: "11px 13px", textAlign: "left", cursor: "pointer",
        background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, fontFamily: FUENTE_TEXTO,
      }}
    >
      <span aria-hidden="true" style={{ display: "flex", fontSize: 19 }}>{Icono ? <Icono size={20} color="var(--green-dark)" /> : dibujo}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 13.5, fontWeight: 700, color: "var(--ink)" }}>{titulo}</span>
        <span style={{ display: "block", fontSize: 11.5, color: "var(--ink-soft)", marginTop: 1 }}>{detalle}</span>
      </span>
      <ChevronRight size={18} color="var(--ink-soft)" aria-hidden="true" />
    </button>
  );
}

export function BackLink({ label, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        background: "none", border: "none", cursor: "pointer", padding: 0, marginBottom: 14,
        fontFamily: FUENTE_TEXTO, fontSize: 12.5, fontWeight: 700, color: "var(--green-dark)",
        display: "flex", alignItems: "center", gap: 4,
      }}
    >
      ← {label}
    </button>
  );
}

export function MacroPill({ label, value, color, bg }) {
  return (
    <span
      style={{
        fontFamily: FUENTE_TEXTO,
        fontSize: 11, fontWeight: 700, color, background: bg,
        padding: "3px 9px", borderRadius: 20, whiteSpace: "nowrap",
      }}
    >
      {label} {value}
    </span>
  );
}
