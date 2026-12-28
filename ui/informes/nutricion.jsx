// ---------- ui/informes/nutricion.jsx ----------
// El informe de nutrición de un mes (Informes › Nutrición): las comidas hechas, el **cumplimiento de macros** (en cuántos días con todas las
// comidas marcadas se llegó al objetivo de proteína, carbohidratos y grasa: cumplimientoMacrosMes) y el peso (premium).
// Cada día se juzga con los objetivos y el reparto que tenía (logica/resumen-mensual.js), y un mes pasado enseña la etapa con la
// que acabó, no la de ahora.
//
// Desde octubre de 2026 es gratis (decisión del 23-oct, local/ideas/gimnasio/03-diseno-modulo-entreno.md,
// §9): los resúmenes por separado son información del propio usuario que se calcula en el móvil, sin coste
// de servidor. Solo el apartado de Peso sigue necesitando premium, porque sus datos salen del seguimiento
// de peso, que lo es. Lo que de verdad aporta valor extra — juntar entreno, comida y peso para
// interpretarlos — son los informes cruzados (ui/cuerpo/informes.jsx), y esos son premium.
import React, { useState } from "react";
import { fmt } from "macros";
import { OBJETIVO_ETAPAS, calcularObjetivosPerfil } from "objetivos";
import { calcularTendenciaPeso, fechaISO } from "peso";
import { calcularResumenMensual, pesoEnMes, cumplimientoMacrosMes, etapaAlAcabarElMes, comidasPorDiaDelMes } from "resumen-mensual";
import { t } from "i18n";
import { SectionIntro } from "../comun/tarjetas.jsx";
import { useRecordado } from "../comun/recordado.js";
import { useMesesDeComidas } from "../comun/meses-comidas.js";
import { aDatos } from "../cuerpo/graficas.jsx";
import { nombreMes } from "../entreno/comun.jsx";
import { PesoLineChart } from "../peso/grafica.jsx";
import { PremiumRequiredNotice } from "../premium/premium.jsx";
import { SelectorMes, Apartado, Fila, Resumido, Nota, HojaGrafica } from "./mes.jsx";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";

export function InformeNutricionView({ data, datos, premium, onGoPremium, idioma }) {
  const hoy = new Date();
  const actual = fechaISO(hoy).slice(0, 7);
  const [mes, setMes] = useRecordado("mes", actual);

  // Las comidas, por meses (R4, S5b): el mes que se enseña se usa mientras se ve (el actual y el anterior ya los tiene
  // useDatos). Sus cifras no se enseñan hasta tener el mes (`estadoMeses`): mientras, «Cargando…»; si no se ha podido leer (sin
  // conexión), un aviso, nunca «0 comidas» de un mes sin leer (un hueco no es un 0: cuerpo.md). Pasa a las cifras en cuanto el
  // mes tiene foto del servidor. Sin `datos` (pruebas de la interfaz), como antes.
  useMesesDeComidas(datos, [mes]);
  const estadoComidas = datos && datos.estadoMeses ? datos.estadoMeses[mes] || "cargando" : "listo";
  const comidasListas = estadoComidas === "listo";
  const avisoComidas = (
    <Nota role="status" color={estadoComidas === "error" ? "var(--rust)" : undefined}>
      {t(idioma, estadoComidas === "error" ? "cuerpo.resumen.mesSinLeer" : "loading.cargando")}
    </Nota>
  );

  const resumen = calcularResumenMensual(data, mes, hoy);
  const objetivos = calcularObjetivosPerfil(data.perfil);
  const comun = { data, mes, hoy, resumen, objetivos, comidasListas, avisoComidas, idioma };
  return (
    <>
      <SelectorMes mes={mes} setMes={setMes} actual={actual} idioma={idioma} />
      <Comidas {...comun} />
      <Macros {...comun} />
      {premium.active ? <Peso {...comun} /> : (
        <div style={{ maxWidth: 480 }}>
          <PremiumRequiredNotice
            titulo={t(idioma, "premiumNotice.resumen.titulo")}
            texto={t(idioma, "premiumNotice.resumen.texto")}
            onGoPremium={onGoPremium}
            idioma={idioma}
          />
        </div>
      )}
    </>
  );
}

// ---------- Las comidas hechas ----------
function Comidas({ data, mes, hoy, resumen, objetivos, comidasListas, avisoComidas, idioma }) {
  const [grafica, setGrafica] = useState(false);
  return (
    <Apartado titulo={t(idioma, "cuerpo.resumen.nutricion")} onGrafica={comidasListas ? () => setGrafica(true) : null} idioma={idioma}>
      <SectionIntro text={t(idioma, "resumenMensual.intro")} />
      {comidasListas ? (
        <>
          <div style={{ fontFamily: FUENTE_TITULOS, fontSize: 40, color: "var(--green-dark)", lineHeight: 1 }}>{resumen.porcentaje}%</div>
          <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 13, color: "var(--ink-soft)", margin: "4px 0 10px" }}>
            {t(idioma, "resumenMensual.completadas", { completadas: resumen.completadas, esperadas: resumen.esperadas })}
          </div>
        </>
      ) : <div style={{ margin: "4px 0 10px" }}>{avisoComidas}</div>}
      <EtapaDelMes data={data} mes={mes} hoy={hoy} objetivos={objetivos} idioma={idioma} />
      <div style={{ marginTop: 8 }}><Nota tam={11}>{t(idioma, resumen.otroReparto ? "resumenMensual.basadoEnCadaDia" : "resumenMensual.basadoEn", { n: resumen.comidasPorDia })}</Nota></div>
      {grafica && comidasListas && (
        <HojaGrafica
          titulo={t(idioma, "cuerpo.resumen.nutricion")} idioma={idioma} onCerrar={() => setGrafica(false)} unidad="%" dec={0} barras minimo={0} maximo={100}
          datos={aDatos(comidasPorDiaDelMes(data, mes, hoy), "dia", idioma)}
        />
      )}
    </Apartado>
  );
}

// La etapa con la que acabó un mes pasado, o la de ahora. Nada si no se sabe ninguna.
function EtapaDelMes({ data, mes, hoy, objetivos, idioma }) {
  const pasada = etapaAlAcabarElMes(data.decisiones, mes, hoy);
  const ahora = objetivos && OBJETIVO_ETAPAS[objetivos.objetivo] ? { etapa: objetivos.objetivo, kcal: objetivos.kcal } : null;
  const etapa = pasada || ahora;
  if (!etapa) return null;
  return (
    <Fila
      etiqueta={t(idioma, pasada ? "resumenMensual.etapaAlAcabar" : "resumenMensual.objetivoActual")}
      valor={<>{t(idioma, "objetivoEtapa." + etapa.etapa)}<br />{t(idioma, "resumenMensual.kcalDia", { n: etapa.kcal })}</>}
    />
  );
}

// ---------- El cumplimiento de macros ----------
function Macros({ data, mes, objetivos, comidasListas, avisoComidas, idioma }) {
  const cumplimiento = cumplimientoMacrosMes(data.comidasCompletadas, mes, objetivos, Object.keys((data.perfil && data.perfil.repartoComidas) || {}), data.decisiones);
  let contenido = avisoComidas;
  if (!objetivos) contenido = <Nota>{t(idioma, "cuerpo.resumen.sinObjetivos")}</Nota>;
  else if (comidasListas) contenido = <CifrasMacros cumplimiento={cumplimiento} idioma={idioma} />;
  return <Apartado titulo={t(idioma, "cuerpo.resumen.macrosTitulo")}>{contenido}</Apartado>;
}

function CifrasMacros({ cumplimiento, idioma }) {
  const { dias, incompletos, sinDetalle } = cumplimiento;
  return (
    <>
      {dias ? (
        <>
          <div style={{ marginBottom: 6 }}><Nota tam={12.5}>{t(idioma, dias === 1 ? "cuerpo.resumen.macrosIntroUno" : "cuerpo.resumen.macrosIntro", { n: dias })}</Nota></div>
          <BarraCumplimiento etiqueta={t(idioma, "objetivosModal.proteina")} dato={cumplimiento.prot} color="var(--macro-prot)" idioma={idioma} />
          <BarraCumplimiento etiqueta={t(idioma, "objetivosModal.carbos")} dato={cumplimiento.carb} color="var(--macro-carb)" idioma={idioma} />
          <BarraCumplimiento etiqueta={t(idioma, "objetivosModal.grasa")} dato={cumplimiento.fat} color="var(--macro-grasa)" idioma={idioma} />
        </>
      ) : <Nota>{t(idioma, "cuerpo.resumen.macrosSinDias")}</Nota>}
      {(sinDetalle > 0 || incompletos > 0) && (
        <div style={{ marginTop: 8 }}><Nota tam={11}>{t(idioma, "cuerpo.resumen.macrosNoCuentan", { incompletos, sinDetalle })}</Nota></div>
      )}
    </>
  );
}

// Barra de un macro: el porcentaje de días en que se llegó al objetivo.
function BarraCumplimiento({ etiqueta, dato, color, idioma }) {
  return (
    <div style={{ padding: "6px 0" }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: FUENTE_TEXTO, fontSize: 13 }}>
        <span>{etiqueta}</span>
        <b>{t(idioma, "cuerpo.resumen.diasLlega", { pct: dato.pct, n: dato.llega })}</b>
      </div>
      <div style={{ height: 8, borderRadius: 4, background: "var(--paper)", marginTop: 4, overflow: "hidden" }}>
        <div style={{ height: 8, width: `${dato.pct}%`, background: color, borderRadius: 4 }} />
      </div>
    </div>
  );
}

// ---------- El peso (premium) ----------
function Peso({ data, mes, resumen, comidasListas, idioma }) {
  const [grafica, setGrafica] = useState(false);
  const peso = pesoEnMes(data.pesoTracking, mes);
  return (
    <Apartado titulo={t(idioma, "cuerpo.resumen.peso")} onGrafica={peso ? () => setGrafica(true) : null} idioma={idioma}>
      <Fila
        etiqueta={t(idioma, "resumenMensual.pesoEsteMes")}
        valor={peso ? (
          <>
            {fmt(peso.inicio)} → {fmt(peso.fin)} kg{" "}
            <span style={{ color: "var(--green)" }}>({peso.delta > 0 ? "+" : ""}{fmt(peso.delta)} kg)</span>
          </>
        ) : t(idioma, "resumenMensual.sinPesadas")}
      />
      {peso && (
        <div style={{ marginTop: 12 }}>
          <div style={{ marginBottom: 6 }}><Nota tam={11.5}>{t(idioma, "resumenMensual.tendenciaDe", { mes: nombreMes(mes, idioma) })}</Nota></div>
          <PesoLineChart entradas={peso.entradas} tendencia={calcularTendenciaPeso(peso.entradas)} idioma={idioma} />
        </div>
      )}
      {comidasListas && (
        <Resumido arriba={14}>
          {t(idioma, "resumenMensual.hasCompletado", { pct: resumen.porcentaje })}
          {peso ? <CambioDePeso delta={peso.delta} idioma={idioma} /> : t(idioma, "resumenMensual.esteMes")}
        </Resumido>
      )}
      {grafica && peso && (
        <HojaGrafica
          titulo={t(idioma, "cuerpo.resumen.peso")} idioma={idioma} onCerrar={() => setGrafica(false)} unidad="kg" dec={1}
          datos={aDatos(peso.entradas.map((e) => ({ fecha: e.fecha, valor: e.peso })), "dia", idioma)}
        />
      )}
    </Apartado>
  );
}

function CambioDePeso({ delta, idioma }) {
  let cambio = "resumenMensual.pesoMantenido";
  if (delta !== 0) cambio = delta < 0 ? "resumenMensual.pesoBajado" : "resumenMensual.pesoSubido";
  return (
    <>
      {t(idioma, "resumenMensual.yTuPeso")} {t(idioma, cambio)}
      {delta === 0 ? t(idioma, "resumenMensual.esteMes") : t(idioma, "resumenMensual.esteMesKg", { kg: fmt(Math.abs(delta)) })}
    </>
  );
}
