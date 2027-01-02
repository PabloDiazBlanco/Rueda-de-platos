// ---------- ui/menu/lista-compra-piezas.jsx ----------
// Lo que rodea a la nevera de la compra (nevera-compra.jsx), igual para los dos menús: de qué semana es, cuánto queda, el aviso del menú sin confirmar, lo que
// ya está en casa y lo que se comparte, que es lo pendiente como texto o como imagen (BotonCompartir, ui/comun/compartir.jsx).
import React from "react";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { diasDeLaCompra } from "menu-fechas";
import { t } from "i18n";
import { BotonPrincipal } from "../comun/botones.jsx";
import { useRecordado } from "../comun/recordado.js";
import { fechaDelMenuCorta } from "./fecha-menu.jsx";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";

// Las fechas de la lista, o null si el menú no las tiene. Empiezan en el primer día que cuenta: por eso no vale `semanaConFechas` (fecha-menu.jsx), que dice
// la semana entera al compartir el menú.
export function fechasDeLaCompra(fecha, alcance, idioma) {
  const dias = diasDeLaCompra(fecha, alcance);
  return dias && `${fechaDelMenuCorta(dias.desde, idioma)} – ${fechaDelMenuCorta(dias.hasta, idioma)}`;
}

// Lo que se dice cuando no hay nada que comprar: que ya se tiene todo o que esa semana ya había pasado al hacer el menú, que es otra cosa
// («no hace falta comprar nada» parecería que está todo en casa).
export function textoSinCompra(fecha, alcance, idioma) {
  const dias = diasDeLaCompra(fecha, alcance);
  return dias && dias.pasada ? t(idioma, "listaCompra.semanaPasada", { n: alcance }) : t(idioma, "listaCompra.todoEnCasa");
}

// Lo que se comparte: lo que queda, con lo que hay que comprar de cada cosa. De lo tachado que no llega, lo que falta.
export function documentoDeLaCompra({ notas, fecha, alcance, idioma }) {
  const nombre = alcance === "todo" ? t(idioma, "listaCompra.cicloCompleto") : t(idioma, "menu.semana", { n: alcance });
  const fechas = fechasDeLaCompra(fecha, alcance, idioma);
  return {
    titulo: t(idioma, "listaCompra.titulo"),
    subtitulo: fechas ? `${nombre} · ${fechas}` : nombre,
    casillas: true,
    vacio: textoSinCompra(fecha, alcance, idioma),
    secciones: notas.map((n) => ({ titulo: n.titulo, lineas: n.filas.filter((f) => !f.tachada || f.falta).map((f) => ({ texto: f.nombre, detalle: f.falta || f.cantidad || null })) })),
  };
}

// Una semana del ciclo o las dos. Debajo, solo si se ha quitado algún día, que no se cuentan los de antes del menú: sin decirlo parecería que falta comida.
export function SelectorAlcance({ alcance, setAlcance, fecha, idioma }) {
  const dias = diasDeLaCompra(fecha, alcance);
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", padding: 4, borderRadius: 14, background: "var(--line)" }}>
        {[1, 2, "todo"].map((w) => {
          const puesta = alcance === w;
          return (
            <button
              key={w} type="button" aria-pressed={puesta} onClick={() => setAlcance(w)}
              style={{
                flex: "1 1 0", minWidth: 0, minHeight: 44, padding: "4px 6px", border: "none", borderRadius: 11, background: puesta ? "var(--card)" : "none",
                boxShadow: puesta ? "0 1px 3px var(--borde-flotante)" : "none", color: puesta ? "var(--green-dark)" : "var(--ink-soft)",
                fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: 700, cursor: "pointer",
              }}
            >
              {w === "todo" ? t(idioma, "compra.todo") : t(idioma, "menu.semana", { n: w })}
            </button>
          );
        })}
      </div>
      {dias && dias.recortada && <p style={{ margin: "8px 2px 0", fontFamily: FUENTE_TEXTO, fontSize: 12.5, lineHeight: 1.45, color: "var(--ink-soft)" }}>{t(idioma, "listaCompra.sinDiasAnteriores")}</p>}
    </div>
  );
}

// «Quedan 24 · 8 de 32» y su barra. Sin confirmar, solo cuántas quedan: lo del menú aún no se tacha.
export function CuantoQueda({ cuenta: { quedan, hechas, total }, confirmado, idioma }) {
  const letra = { fontFamily: FUENTE_TEXTO, fontSize: 13, color: "var(--ink)" };
  if (!confirmado) return <p style={{ ...letra, margin: "0 0 10px", fontWeight: 700 }}>{t(idioma, "listaCompra.resumenProvisional", { total: quedan })}</p>;
  return (
    <div style={{ ...letra, marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginBottom: 7 }}>
        <span style={{ fontWeight: 700 }}>{quedan ? t(idioma, quedan === 1 ? "compra.quedan.una" : "compra.quedan", { n: quedan }) : t(idioma, "compra.todoListo")}</span>
        <span style={{ color: "var(--ink-soft)" }}>{t(idioma, "compra.llevas", { hechas, total })}</span>
      </div>
      <div aria-hidden="true" style={{ height: 7, borderRadius: 4, background: "var(--line)", overflow: "hidden" }}>
        <div style={{ width: `${(100 * hechas) / total}%`, height: "100%", borderRadius: 4, background: "var(--green)" }} />
      </div>
    </div>
  );
}

export function AvisoSinConfirmar({ onConfirmar, idioma }) {
  return (
    <div style={{ marginBottom: 16, padding: "14px 15px 15px", borderRadius: 18, background: "var(--mustard-soft)", fontFamily: FUENTE_TEXTO }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>{t(idioma, "compra.sinConfirmar.titulo")}</div>
      <p style={{ margin: "4px 0 12px", fontSize: 13, lineHeight: 1.45, color: "var(--ink)" }}>{t(idioma, "compra.sinConfirmar.texto")}</p>
      <BotonPrincipal onClick={onConfirmar} style={{ borderRadius: 14, fontSize: 14 }}>{t(idioma, "menu.confirmar.boton")}</BotonPrincipal>
    </div>
  );
}

// Lo que ya está en casa, plegado: solo interesa a quien quiera comprobarlo.
export function YaEnCasa({ filas, idioma }) {
  const [abierto, setAbierto] = useRecordado("verEnCasa", false);
  const Flecha = abierto ? ChevronUp : ChevronDown;
  return (
    <section style={{ marginTop: 14, padding: "0 16px", borderRadius: 20, background: "var(--card)", fontFamily: FUENTE_TEXTO }}>
      <button type="button" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)} style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", minHeight: 54, padding: "8px 0", border: "none", background: "none", textAlign: "left", cursor: "pointer" }}>
        <span style={{ display: "flex", flex: 1, minWidth: 0, flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: "2px 10px" }}>
          <span style={{ fontFamily: FUENTE_TITULOS, fontSize: 18, color: "var(--green-dark)" }}>{t(idioma, "compra.enCasa")}</span>{" "}
          <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>{t(idioma, "compra.enCasa.cuantos", { n: filas.length })}</span>
        </span>
        <Flecha size={16} color="var(--ink-soft)" aria-hidden="true" style={{ flexShrink: 0 }} />
      </button>
      {abierto && (
        <ul style={{ margin: 0, padding: "0 0 8px", listStyle: "none" }}>
          {filas.map((f, i) => (
            <li key={f.clave} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2px 10px", minHeight: 40, padding: "6px 0", borderTop: i ? "1px solid var(--line)" : "none" }}>
              <Check size={15} strokeWidth={2.6} color="var(--green)" aria-hidden="true" style={{ flexShrink: 0 }} />
              <span style={{ flex: "1 1 8em", minWidth: 0, fontSize: 14, color: "var(--ink)", overflowWrap: "anywhere" }}>{f.nombre}</span>
              <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--ink-soft)" }}>{f.detalle}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
