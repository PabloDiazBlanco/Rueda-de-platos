// ---------- ui/menu/menu-simple.jsx ----------
// Pantalla de Menú simple: el mismo generador, sin calorías ni cantidades.
import React, { useState } from "react";
import { Shuffle, Undo2 } from "lucide-react";
import { t } from "i18n";
import { SectionIntro } from "../comun/tarjetas.jsx";
import { ListaCompraModal } from "./lista-compra.jsx";
import { documentoMenu } from "./exportar.js";
import { BotonCompartir } from "../comun/compartir.jsx";
import { HistoryPanel } from "./historial.jsx";
import { GenerandoMenu } from "./generando.jsx";
import { SelectorDia, TarjetaDia } from "./selector-dia.jsx";
import { FechaDelMenu, useDiaDelMenu } from "./fecha-menu.jsx";
import { FUENTE_TEXTO } from "../estilos.js";

// Menú simple (Tanda 3 del rediseño): la misma idea de "organizar la semana" que Menú completo,
// pero deliberadamente sin nada de calorías, macros ni gramos — solo el borrador de combinaciones.
// Reutiliza el mismo generateMenu de siempre (la selección de qué toca cada día ya es independiente
// del ajuste de raciones a objetivos, ver logica/menu-generador.js), así que no hace falta ningún
// motor nuevo: aquí sencillamente no se pide ni se muestra la parte de cantidades. Lleva su propio
// ciclo, su propio historial y su propia lista de la compra, separados de Menú completo — las dos
// pantallas conviven sin pisarse.
export function MenuSimpleView({ menu, onGenerate, generando, onUndo, puedeDeshacer, menuWeek: semanaGuardada, setMenuWeek: guardarSemana, fecha, diaPedido, onInicio, onRepetir, history, data, onToggleMarcadoCompra, idioma }) {
  const [showListaCompra, setShowListaCompra] = useState(false);
  // La semana y el día que se enseñan (uno solo a la vez); al abrir la pantalla, hoy.
  const { hoy, semana: menuWeek, dia, fechaDe, esHoy, elegirSemana, elegirDia } = useDiaDelMenu({ fecha, semana: semanaGuardada, setSemana: guardarSemana, diaPedido });

  return (
    <>
      <SectionIntro text={t(idioma, "menuSimple.intro")} />

      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
        <button
          onClick={onGenerate}
          disabled={!!generando}
          style={{
            fontFamily: FUENTE_TEXTO,
            fontSize: 13.5,
            fontWeight: 700,
            color: "#fff",
            background: "var(--green)",
            border: "none",
            borderRadius: 9,
            padding: "11px 18px",
            display: "flex",
            alignItems: "center",
            gap: 8,
            opacity: generando ? 0.6 : 1,
          }}
        >
          <Shuffle size={15} />
          {menu ? t(idioma, "menu.generarOtro") : t(idioma, "menu.generarPrimero")}
        </button>
        {puedeDeshacer && !generando && (
          <button
            onClick={onUndo}
            style={{
              fontFamily: FUENTE_TEXTO,
              fontSize: 12.5,
              fontWeight: 700,
              color: "var(--ink-soft)",
              background: "transparent",
              border: "1px solid var(--line)",
              borderRadius: 9,
              padding: "10px 14px",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Undo2 size={14} />
            {t(idioma, "menu.deshacer")}
          </button>
        )}
      </div>

      {/* Mientras «se genera» (C11), la animación ocupa el sitio del menú. */}
      {generando && <GenerandoMenu generando={generando} idioma={idioma} />}

      {!menu && !generando && (
        <div
          style={{
            border: "1.5px dashed var(--line)",
            borderRadius: 12,
            padding: "40px 20px",
            textAlign: "center",
            color: "var(--ink-soft)",
            fontFamily: FUENTE_TEXTO,
            fontSize: 13,
          }}
        >
          {t(idioma, "menu.sinMenuTodavia")}
        </div>
      )}

      {menu && !generando && (
        <>
          <FechaDelMenu nombre="simple" menu={menu} fecha={fecha} hoy={hoy} data={data} onInicio={onInicio} onRepetir={onRepetir} idioma={idioma} />
          <div style={{ display: "flex", gap: 8, marginBottom: 16, alignItems: "center", flexWrap: "wrap" }}>
            {[1, 2].map((w) => (
              <button
                key={w}
                onClick={() => elegirSemana(w)}
                style={{
                  fontFamily: FUENTE_TEXTO,
                  fontSize: 12.5,
                  fontWeight: 700,
                  padding: "7px 14px",
                  borderRadius: 20,
                  border: "1px solid var(--line)",
                  background: menuWeek === w ? "var(--green-dark)" : "var(--card)",
                  color: menuWeek === w ? "#fff" : "var(--ink)",
                }}
              >
                {t(idioma, "menu.semana", { n: w })}
              </button>
            ))}
            <BotonCompartir
              aspecto="pastilla"
              construirDocumento={(formato) => documentoMenu(data, menu, menuWeek, idioma, { conCantidades: false, formato, inicio: fecha.inicio })}
              nombreArchivo={`menu-semana-${menuWeek}.png`}
              idioma={idioma}
            />
            <button
              onClick={() => setShowListaCompra(true)}
              style={{
                fontFamily: FUENTE_TEXTO, fontSize: 12, fontWeight: 700,
                color: "var(--coffee)", background: "var(--coffee-soft)", border: "none",
                borderRadius: 8, padding: "7px 12px", display: "flex", alignItems: "center", gap: 6,
              }}
            >
              {t(idioma, "menu.listaCompra")}
            </button>
          </div>

          {/* Un solo día a la vez, como en el Menú completo (parte estética, 26-oct-2026), sin kcal. */}
          <SelectorDia dia={dia} onCambiar={elegirDia} esHoy={esHoy} idioma={idioma} />
          <TarjetaDia key={dia} dia={dia} fecha={fechaDe(dia)} esHoy={esHoy(dia)} perfil={data.perfil} idioma={idioma}>
            {menu.filter((s) => s.week === menuWeek && s.day === dia).map((m) => {
              const combinacion = m.closedDish
                ? m.closedDish
                : m.item
                ? m.item
                : [m.protein, m.carbo, m.verdura, m.garbanzos ? t(idioma, "menuSimple.garbanzos") : null].filter(Boolean).join(" + ") || "—";
              return (
                <div
                  key={m.id}
                  style={{
                    display: "flex", alignItems: "baseline", gap: 10,
                    fontFamily: FUENTE_TEXTO, padding: "4px 6px", marginLeft: -6, marginRight: -6,
                  }}
                >
                  <span style={{ fontSize: 11, fontWeight: 700, color: "var(--mustard-dark)", width: 68, flexShrink: 0 }}>
                    {t(idioma, "mealType." + m.mealType)}
                  </span>
                  <span style={{ fontSize: 13, color: m.closedDish ? "var(--rust)" : "var(--ink)", fontWeight: m.closedDish ? 600 : 400 }}>
                    {combinacion}
                  </span>
                </div>
              );
            })}
          </TarjetaDia>
        </>
      )}

      <HistoryPanel history={history} idioma={idioma} />

      {showListaCompra && (
        <ListaCompraModal
          data={data}
          menu={menu}
          menuWeek={menuWeek}
          inicio={fecha.inicio}
          listaCompra={data.listaCompraSimple || { marcados: {}, generadoEn: null }}
          onToggle={onToggleMarcadoCompra}
          onClose={() => setShowListaCompra(false)}
          idioma={idioma}
          conCantidades={false}
        />
      )}
    </>
  );
}
