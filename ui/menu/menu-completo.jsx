// ---------- ui/menu/menu-completo.jsx ----------
// Pantalla de Menú completo: el ciclo de dos semanas con kcal, macros, raciones y comparación con
// los objetivos del día. Desde la Fase A de la despensa, un menú recién generado es un borrador
// hasta que se confirma: solo entonces su lista de la compra se puede tachar (y llena la despensa) y
// las comidas completadas descuentan de la despensa (ver useDespensa, ui/estado/despensa.js).
import React, { useState, useEffect } from "react";
import { Shuffle, Undo2, Check } from "lucide-react";
import { registroComida, registroNoHecha, huecoDeNoHecha, motivoSinHueco, fechaDeNoHecha, estaHecha, indiceRegistros, totalesComidaReal, totalesDiaReal } from "comida-real";
import { fechaISO } from "peso";
import { t } from "i18n";
import { entradaActual } from "menu-operaciones";
import { mesDeFechaComida, mesesDelMenu } from "comidas-meses";
import { useMesesDeComidas } from "../comun/meses-comidas.js";
import { SectionIntro } from "../comun/tarjetas.jsx";
import { useRecordado } from "../comun/recordado.js";
import { MealDetailModal } from "./detalle-comida.jsx";
import { DayStatsPanel, ResumenSaludPublica, ObjetivosModal } from "./estadisticas.jsx";
import { ListaCompraNetaModal } from "./lista-compra.jsx";
import { documentoMenu } from "./exportar.js";
import { BotonCompartir } from "../comun/compartir.jsx";
import { HistoryPanel } from "./historial.jsx";
import { GenerandoMenu } from "./generando.jsx";
import { SelectorDia, TarjetaDia, diaDeHoy } from "./selector-dia.jsx";
import { FechaDelMenu, useDiaDelMenu } from "./fecha-menu.jsx";
import { FUENTE_TEXTO } from "../estilos.js";

export function MenuView({ menu, onGenerate, generando, onUndo, puedeDeshacer, menuWeek: semanaGuardada, setMenuWeek: guardarSemana, fecha, diaPedido, onInicio, onRepetir, history, data, datos, onUpdateMeal, objetivos, onUpsertRule, despensa, idioma }) {
  // La semana y el día que se enseñan (uno solo a la vez); al abrir la pantalla, hoy.
  const { hoy: hoyISO, semana: menuWeek, dia, fechaDe, esHoy, elegirSemana, elegirDia } = useDiaDelMenu({ fecha, semana: semanaGuardada, setSemana: guardarSemana, diaPedido });
  // Las comidas van por meses desde R4 · S5b: lo marcado de cada hueco del menú puede estar en cualquier mes desde que se generó
  // (con «Deshacer» vuelve un menú más viejo). Se usan esos meses mientras se ve el menú (el actual y el anterior ya los tiene
  // useDatos). El mes de `generatedAt` (UTC) se saca en hora local, como las fechas de las comidas: si no, un menú generado en
  // América la última tarde de un mes empezaría un mes tarde (ronda 1 de la revisión del diseño de S5, S4).
  const idEntrada = entradaActual(menu, history);
  const entrada = (history || []).find((e) => e && e.id === idEntrada);
  const generadoEn = entrada && typeof entrada.generatedAt === "string" ? new Date(entrada.generatedAt) : null;
  const mesGenerado = generadoEn && !Number.isNaN(generadoEn.getTime()) ? mesDeFechaComida(fechaISO(generadoEn)) : null;
  useMesesDeComidas(datos, mesesDelMenu(mesGenerado, hoyISO));
  const [selectedMealId, setSelectedMealId] = useState(null);
  const [editingObjetivos, setEditingObjetivos] = useState(false);
  const [showStats, setShowStats] = useRecordado("showStats", true);
  const [showListaCompra, setShowListaCompra] = useState(false);
  // Se busca la comida por id en cada render en vez de guardar una copia en el estado:
  // así, al cambiar las raciones, el modal refleja el valor nuevo inmediatamente.
  const selectedMeal = selectedMealId && menu ? menu.find((s) => s.id === selectedMealId) : null;
  // Desde R4 (S4a) el menú se escucha en vivo: si otro aparato genera otro menú (o deshace) con el detalle de una comida
  // abierto aquí, su hueco deja de existir y el detalle se cierra solo. Se olvida también el id: si después se deshiciera
  // hasta ese menú, el detalle se volvería a abrir sin que nadie lo pidiera.
  useEffect(() => {
    if (selectedMealId && !selectedMeal) setSelectedMealId(null);
  }, [selectedMealId, selectedMeal]);
  // Lo marcado hoy para ese tipo de comida (como siempre, la comida se marca para HOY, no para el día del
  // menú) y lo guardado de cada comida del menú, por su id (B1+B3: para enseñar las kcal de verdad).
  const marcadaEl = (fecha) => (selectedMeal && fecha ? ((data.comidasCompletadas || {})[fecha] || {})[selectedMeal.mealType] || null : null);
  const registroHoy = marcadaEl(hoyISO);
  const completadaHoy = estaHecha(registroHoy);
  // «No la hice»: el día (hoy o ayer) sale de la comida abierta (fechaDeNoHecha); null en las demás, y el enlace no sale. Se
  // guarda para el día que dice el texto en pantalla, aunque entre pintarlo y tocarlo haya pasado la medianoche.
  const fechaNoHecha = selectedMeal ? fechaDeNoHecha(selectedMeal, hoyISO, (f) => diaDeHoy(new Date(f + "T12:00:00")), fecha.inicio) : null;
  // Con qué se decide de qué comida es la respuesta, igual para lo que dice el recuadro y para lo que se guarda.
  const opcionesNoHecha = { historial: history, fecha: fechaNoHecha, hoy: hoyISO, anterior: marcadaEl(fechaNoHecha) };
  const registros = indiceRegistros(data.comidasCompletadas);

  // La línea que explica, en el detalle de la comida, qué pasa con la despensa al marcarla.
  function avisoDespensa() {
    if (!selectedMeal) return null;
    if (completadaHoy) {
      const consumo = despensa.consumoDeHoy(selectedMeal.mealType);
      if (!consumo) return null;
      return t(idioma, consumo.items.length ? "mealDetail.despensa.descontado" : "mealDetail.despensa.nadaQueDescontar");
    }
    return t(idioma, despensa.confirmado ? "mealDetail.despensa.seDescontara" : "mealDetail.despensa.sinConfirmar");
  }

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12, marginBottom: 6 }}>
        <SectionIntro text={t(idioma, "menu.intro")} />
        <button
          onClick={() => setEditingObjetivos(true)}
          style={{
            fontFamily: FUENTE_TEXTO, fontSize: 12, fontWeight: 700,
            color: "var(--green-dark)", background: "var(--green-soft)", border: "none",
            borderRadius: 8, padding: "7px 12px", display: "flex", alignItems: "center", gap: 6,
            flexShrink: 0, whiteSpace: "nowrap",
          }}
        >
          {t(idioma, "menu.verObjetivos")}
        </button>
      </div>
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
          <AvisoConfirmacion despensa={despensa} idioma={idioma} />
          <FechaDelMenu nombre="completo" menu={menu} fecha={fecha} hoy={hoyISO} data={data} onInicio={onInicio} onRepetir={onRepetir} idioma={idioma} />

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
              construirDocumento={(formato) => documentoMenu(data, menu, menuWeek, idioma, { conCantidades: true, formato, inicio: fecha.inicio })}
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
            <button
              onClick={() => setShowStats((s) => !s)}
              style={{
                fontFamily: FUENTE_TEXTO, fontSize: 12, fontWeight: 600,
                color: "var(--ink-soft)", background: "transparent", border: "none",
                padding: "7px 4px", marginLeft: "auto",
              }}
            >
              {showStats ? t(idioma, "menu.ocultarEstadisticas") : t(idioma, "menu.verEstadisticas")}
            </button>
          </div>

          {/* Un solo día a la vez (parte estética, 26-oct-2026): los botones de día cambian a la vez la
              tarjeta de macros y las comidas de debajo. Sal, azúcares y fibra siguen siendo de la semana. */}
          <SelectorDia dia={dia} onCambiar={elegirDia} esHoy={esHoy} idioma={idioma} />
          {showStats && <DayStatsPanel data={data} menu={menu} week={menuWeek} day={dia} objetivos={objetivos} idioma={idioma} />}

          {/* D3: en los días de entreno, la tarjeta del día lleva la recomendación de preentreno en una línea. */}
          <TarjetaDia key={dia} dia={dia} fecha={fechaDe(dia)} esHoy={esHoy(dia)} perfil={data.perfil} total={totalesDiaReal(data, menu, menuWeek, dia).kcal} idioma={idioma}>
            {menu.filter((s) => s.week === menuWeek && s.day === dia).map((m) => {
              // Las kcal de verdad si la comida se marcó con cambios (B1+B3), 0 con «No comí»; si no, las del menú (0 si se bajó todo a 0).
              const totales = totalesComidaReal(data, m, registros);
              const ajustada = m.raciones && Object.values(m.raciones).some((v) => Number(v) !== 1);
              return (
              <div
                key={m.id}
                onClick={() => setSelectedMealId(m.id)}
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  gap: 10,
                  fontFamily: FUENTE_TEXTO,
                  cursor: "pointer",
                  padding: "4px 6px",
                  marginLeft: -6,
                  marginRight: -6,
                  borderRadius: 7,
                }}
              >
                <span style={{ fontSize: 11, fontWeight: 700, color: "var(--mustard-dark)", width: 68, flexShrink: 0 }}>{t(idioma, "mealType." + m.mealType)}</span>
                {m.closedDish ? (
                  <span style={{ fontSize: 13, color: "var(--rust)", fontWeight: 600 }}>{m.closedDish}</span>
                ) : m.item ? (
                  <span style={{ fontSize: 13, color: "var(--ink)" }}>{m.item}</span>
                ) : (
                  <span style={{ fontSize: 13, color: "var(--ink)", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    {m.protein} + {m.carbo} + {m.verdura}
                    {m.garbanzos && (
                      <span
                        style={{
                          fontFamily: FUENTE_TEXTO,
                          fontSize: 10.5,
                          fontWeight: 700,
                          color: "var(--mustard-dark)",
                          background: "var(--mustard-soft)",
                          padding: "2px 7px",
                          borderRadius: 20,
                        }}
                      >
                        {t(idioma, "menu.garbanzos5050")}
                      </span>
                    )}
                  </span>
                )}
                <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
                  {ajustada && (
                    <span style={{ fontSize: 9.5, fontWeight: 700, color: "var(--green-dark)", background: "var(--green-soft)", padding: "2px 6px", borderRadius: 20 }}>
                      {t(idioma, "menu.ajustada")}
                    </span>
                  )}
                  {totales.cambiada && (
                    <span style={{ fontSize: 9.5, fontWeight: 700, color: "var(--mustard-dark)", background: "var(--mustard-soft)", padding: "2px 6px", borderRadius: 20 }}>
                      {t(idioma, "menu.cambiada")}
                    </span>
                  )}
                  {(totales.noComida || totales.otraCosa) && (
                    <span style={{ fontSize: 9.5, fontWeight: 700, color: "var(--ink-soft)", background: "var(--paper)", padding: "2px 6px", borderRadius: 20 }}>
                      {t(idioma, totales.noComida ? "menu.noComida" : "menu.otraCosa")}
                    </span>
                  )}
                  {totales.conCifra && (
                    <span style={{ fontSize: 11, color: "var(--ink-soft)", fontWeight: 700 }}>
                      {t(idioma, "menu.kcal", { n: Math.round(totales.kcal) })}
                    </span>
                  )}
                </span>
              </div>
              );
            })}
          </TarjetaDia>

          {showStats && <ResumenSaludPublica data={data} menu={menu} week={menuWeek} objetivos={objetivos} idioma={idioma} />}
        </>
      )}

      <HistoryPanel history={history} idioma={idioma} />

      {selectedMeal && (
        <MealDetailModal
          meal={selectedMeal}
          data={data}
          onUpdateMeal={onUpdateMeal}
          onUpsertRule={onUpsertRule}
          onClose={() => setSelectedMealId(null)}
          completadaHoy={completadaHoy}
          registro={registros.get(selectedMeal.id) || null}
          cambiosHoy={registroHoy && registroHoy.slotId === selectedMeal.id && registroHoy.cambios ? registroHoy.cambios : null}
          onToggleCompletada={() => {
            // «Hecha»: guarda qué comida era y sus macros (lo del menú, tal cual); quitarla la borra. Desde R4 (S4b), la marca
            // y lo que descuenta (o devuelve) la despensa son una sola operación (despensa.marcarComida).
            despensa.marcarComida(selectedMeal, completadaHoy ? null : registroComida(data, selectedMeal, null, history));
          }}
          onGuardarCambios={(cambios) => {
            // «Cambié algo»: la comida queda hecha con lo comido de verdad, y la despensa devuelve lo que
            // hubiera descontado y descuenta eso (sin tocar el menú ni el ciclo).
            despensa.marcarComida(selectedMeal, registroComida(data, selectedMeal, cambios, history));
          }}
          noHecha={fechaNoHecha && {
            dia: selectedMeal.day,
            esHoy: fechaNoHecha === hoyISO,
            semana: huecoDeNoHecha(data, selectedMeal, opcionesNoHecha)?.semana ?? null,
            motivo: motivoSinHueco(data, selectedMeal, opcionesNoHecha),
            registro: marcadaEl(fechaNoHecha),
            // `respuesta` null la quita. Si ese día estaba «Hecha», la sustituye y la despensa devuelve lo descontado.
            onResponder: (respuesta) => despensa.marcarComida(
              selectedMeal,
              respuesta ? registroNoHecha(data, selectedMeal, respuesta, opcionesNoHecha) : null,
              fechaNoHecha,
            ),
          }}
          avisoDespensa={avisoDespensa()}
          idioma={idioma}
        />
      )}

      {editingObjetivos && (
        <ObjetivosModal
          objetivos={objetivos}
          perfil={data.perfil}
          onClose={() => setEditingObjetivos(false)}
          idioma={idioma}
        />
      )}

      {showListaCompra && (
        <ListaCompraNetaModal
          menu={menu}
          menuWeek={menuWeek}
          fecha={fecha}
          despensa={despensa}
          onClose={() => setShowListaCompra(false)}
          idioma={idioma}
        />
      )}
    </>
  );
}

// Encima del menú: si es un borrador, el aviso con el botón para confirmarlo; si ya está confirmado,
// una línea discreta que lo recuerda, con la opción de volver a dejarlo como borrador.
function AvisoConfirmacion({ despensa, idioma }) {
  if (!despensa.confirmado) {
    return (
      <div
        style={{
          display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 14,
          background: "var(--mustard-soft)", borderRadius: 10, padding: "10px 12px", fontFamily: FUENTE_TEXTO,
        }}
      >
        <span style={{ flex: "1 1 200px", fontSize: 12.5, color: "var(--ink)", lineHeight: 1.45 }}>{t(idioma, "menu.confirmar.borrador")}</span>
        <button
          onClick={despensa.confirmar}
          style={{
            fontFamily: FUENTE_TEXTO, fontSize: 12.5, fontWeight: 700, color: "#fff", background: "var(--green)",
            border: "none", borderRadius: 8, padding: "8px 13px", display: "flex", alignItems: "center", gap: 6, cursor: "pointer",
          }}
        >
          <Check size={14} /> {t(idioma, "menu.confirmar.boton")}
        </button>
      </div>
    );
  }
  return (
    <div
      style={{
        display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap", marginBottom: 14,
        background: "var(--green-soft)", borderRadius: 10, padding: "8px 12px", fontFamily: FUENTE_TEXTO,
      }}
    >
      <span style={{ flex: "1 1 200px", fontSize: 12, color: "var(--green-dark)", lineHeight: 1.45 }}>
        <Check size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />
        {t(idioma, "menu.confirmar.confirmado")}
      </span>
      <button
        onClick={despensa.quitarConfirmacion}
        style={{
          background: "none", border: "none", padding: 0, cursor: "pointer",
          fontFamily: FUENTE_TEXTO, fontSize: 11.5, fontWeight: 600, color: "var(--ink-soft)", textDecoration: "underline",
        }}
      >
        {t(idioma, "menu.confirmar.quitar")}
      </button>
    </div>
  );
}
