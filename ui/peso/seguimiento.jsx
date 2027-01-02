// ---------- ui/peso/seguimiento.jsx ----------
// Peso (destino `perfil-peso`, premium): la báscula donde se escribe el peso de hoy, «Tus pesadas» y las filas que llevan a la progresión, a cada cuánto te
// pesas y a pausar unos días. Mientras no acaba el plazo (las semanas elegidas) solo se enseña cuántas pesadas van, sin cifras ni gráfica, para no
// fomentar la obsesión con el número del día. Al acabar, en el sitio de la báscula sale cómo ha ido el peso y un ajuste opcional.
// En el código, ese plazo con sus pesadas es un «ciclo»; en la pantalla no se dice, para que nadie lo confunda con el del período.
import React, { useState } from "react";
import { CalendarDays, LineChart, Pause } from "lucide-react";
import { MOTIVOS_CAMBIO_PESO, fechaISO, formatFechaCorta, esDiaSugeridoPeso, esCambioRadical, calcularTendenciaPeso, evaluarTendencia, comoVaElCiclo } from "peso";
import { t } from "i18n";
import { ModalShell, ModalBtn } from "../comun/modal.jsx";
import { MacroPill } from "../comun/tarjetas.jsx";
import { BotonPrincipal, BotonSecundario } from "../comun/botones.jsx";
import { Circulo, FilaEntra, Grupo } from "../comun/filas.jsx";
import { formatoNumero } from "../comun/numeros.js";
import { useAMedias } from "../comun/a-medias.js";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";
import { Columna, Tarjeta } from "../cuerpo/piezas.jsx";
import { BANO } from "../cuerpo/tema.js";
import { PesoLineChart, documentoSeguimiento } from "./grafica.jsx";
import { Bascula } from "./bascula.jsx";
import { HojaCadaCuanto, HojaPausa } from "./hojas.jsx";
import { TusPesadas } from "./pesadas.jsx";
import { CompartirAncho } from "./progresion.jsx";

const LETRA = { fontFamily: FUENTE_TEXTO, fontSize: 13, lineHeight: 1.5, color: "var(--ink-soft)" };

function RecordatorioPesoModal({ onClose, idioma }) {
  return (
    <ModalShell soloVer onClose={onClose} title={t(idioma, "recordatorioPeso.titulo")}>
      <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 13, color: "var(--ink-soft)", lineHeight: 1.5, marginTop: 0 }}>
        {t(idioma, "recordatorioPeso.texto")}
      </p>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <ModalBtn variant="ghost" onClick={onClose}>{t(idioma, "recordatorioPeso.saltar")}</ModalBtn>
        <ModalBtn variant="solid" onClick={onClose}>{t(idioma, "recordatorioPeso.vale")}</ModalBtn>
      </div>
    </ModalShell>
  );
}

function PesoAnomaliaModal({ peso, onCancel, onConfirm, idioma }) {
  const [motivo, setMotivo] = useState("");
  return (
    <ModalShell onClose={onCancel} hayCambios={!!motivo} title={t(idioma, "anomaliaPeso.titulo")}>
      <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 13, color: "var(--ink-soft)", lineHeight: 1.5, marginTop: 0 }}>
        {t(idioma, "anomaliaPeso.texto", { peso })}
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 16 }}>
        {MOTIVOS_CAMBIO_PESO.map((op) => (
          <button
            key={op}
            type="button"
            aria-pressed={motivo === op}
            onClick={() => setMotivo(op)}
            style={{
              textAlign: "left", minHeight: 44, padding: "9px 12px", borderRadius: 12, border: "1px solid var(--line)",
              background: motivo === op ? "var(--green-soft)" : "var(--card)",
              color: motivo === op ? "var(--green-dark)" : "var(--ink)",
              fontSize: 13.5, fontFamily: FUENTE_TEXTO, cursor: "pointer",
            }}
          >
            {t(idioma, "motivo." + op)}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <ModalBtn variant="ghost" onClick={() => onConfirm(false, "")}>{t(idioma, "anomaliaPeso.esNormal")}</ModalBtn>
        <ModalBtn variant="solid" onClick={() => onConfirm(true, motivo || "Sin especificar")}>{t(idioma, "anomaliaPeso.guardarAtipico")}</ModalBtn>
      </div>
    </ModalShell>
  );
}

export function NivelBadge({ nivel, idioma }) {
  const meta = {
    optimo: { labelKey: "nivel.optimo", color: "var(--green-dark)", bg: "var(--green-soft)" },
    ineficaz: { labelKey: "nivel.ineficaz", color: "var(--coffee)", bg: "var(--coffee-soft)" },
    aviso: { labelKey: "nivel.aviso", color: "var(--mustard-dark)", bg: "var(--mustard-soft)" },
    accion: { labelKey: "nivel.accion", color: "var(--rust)", bg: "var(--rust-soft)" },
    "direccion-contraria": { labelKey: "nivel.direccionContraria", color: "var(--rust)", bg: "var(--rust-soft)" },
    insuficiente: { labelKey: "nivel.insuficiente", color: "var(--coffee)", bg: "var(--coffee-soft)" },
    aceptable: { labelKey: "nivel.aceptable", color: "var(--mustard-dark)", bg: "var(--mustard-soft)" },
    demasiado: { labelKey: "nivel.demasiado", color: "var(--rust)", bg: "var(--rust-soft)" },
  }[nivel];
  if (!meta) return null;
  return <MacroPill label="" value={t(idioma, meta.labelKey)} color={meta.color} bg={meta.bg} />;
}

// ---------- Las pausas ----------
const CAJA_PAUSA = { ...LETRA, margin: "0 0 12px", padding: "11px 14px", borderRadius: 14, background: "var(--mustard-soft)", color: "var(--mustard-dark)" };
const detalleDe = (pausa) => (pausa.motivo ? ` — "${pausa.motivo}"` : "");

function EnPausa({ pausa, onReanudar, idioma }) {
  return (
    <div style={{ ...CAJA_PAUSA, display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 12px" }}>
      <span style={{ flex: "1 1 170px" }}>{t(idioma, "pesoView.cicloPausadoDesde", { fecha: formatFechaCorta(pausa.inicio, idioma), detalle: detalleDe(pausa) })}</span>
      <BotonSecundario onClick={onReanudar} style={{ borderRadius: 12, background: "var(--card)", borderColor: "var(--mustard)", color: "var(--mustard-dark)" }}>{t(idioma, "pesoView.reanudar")}</BotonSecundario>
    </div>
  );
}

// ---------- Al acabar el plazo ----------
function Casilla({ marcada, onCambio, titulo, ayuda, tono }) {
  return (
    <label style={{ display: "flex", alignItems: "flex-start", gap: 11, marginTop: 10, padding: "12px 14px", borderRadius: 14, border: `1px solid var(--${tono})`, background: `var(--${tono}-soft)`, color: `var(--${tono}-dark)`, fontFamily: FUENTE_TEXTO }}>
      <input type="checkbox" checked={marcada} onChange={(e) => onCambio(e.target.checked)} style={{ flexShrink: 0, width: 20, height: 20, margin: 0, accentColor: `var(--${tono}-dark)` }} />
      <span><b style={{ display: "block", fontSize: 13.5, lineHeight: 1.4 }}>{titulo}</b><span style={{ display: "block", marginTop: 3, fontSize: 12.5, lineHeight: 1.45 }}>{ayuda}</span></span>
    </label>
  );
}

// Lo que cambia el cierre en el perfil, cada cosa con su casilla: el peso viene marcado, y las calorías no, que es un consejo.
function ComoHaIdo({ entradas, tendencia, perfil, onCerrarCiclo, idioma }) {
  const [aplicarKcal, setAplicarKcal] = useState(false);
  const [actualizarPeso, setActualizarPeso] = useState(true);
  const evaluacion = evaluarTendencia(tendencia.pctSemana, perfil?.objetivo, idioma);
  const ultimaNormal = [...entradas].reverse().find((e) => !e.atipico);
  const hayCambios = evaluacion && evaluacion.sugerenciaKcal !== 0 && perfil?.objetivo && perfil.objetivo !== "mantenimiento";
  return (
    <>
      <PesoLineChart entradas={entradas} tendencia={tendencia} idioma={idioma} />
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12, flexWrap: "wrap" }}>
        <span style={{ fontFamily: FUENTE_TITULOS, fontSize: 25, color: "var(--green-dark)" }}>{t(idioma, "pesoView.pctSemana", { signo: tendencia.pctSemana > 0 ? "+" : "", pct: tendencia.pctSemana.toFixed(2) })}</span>
        {evaluacion && <NivelBadge nivel={evaluacion.nivel} idioma={idioma} />}
      </div>
      {/* La valoración nunca va sin decir que es orientativa: aquí se juzga el ritmo y, debajo, se ofrece cambiar las calorías. */}
      {evaluacion && (
        <div style={{ ...LETRA, marginTop: 10 }}>
          <p style={{ margin: 0 }}>{evaluacion.mensaje}</p>
          <p style={{ margin: "6px 0 0" }}>{t(idioma, "pesoView.valoracionOrientativa")}</p>
        </div>
      )}
      {ultimaNormal && (
        <Casilla tono="green" marcada={actualizarPeso} onCambio={setActualizarPeso} titulo={t(idioma, "pesoView.actualizarPesoPerfil", { kg: formatoNumero(ultimaNormal.peso, idioma) })} ayuda={t(idioma, "pesoView.actualizarPesoExplicacion", { kg: formatoNumero(perfil?.peso, idioma) })} />
      )}
      {hayCambios && (
        <Casilla tono="mustard" marcada={aplicarKcal} onCambio={setAplicarKcal} titulo={t(idioma, "pesoView.aplicarAjuste", { signo: evaluacion.sugerenciaKcal > 0 ? "+" : "", kcal: evaluacion.sugerenciaKcal })} ayuda={t(idioma, "pesoView.noCambiaEtapa", { etapa: t(idioma, "objetivoEtapa." + perfil.objetivo) })} />
      )}
      <BotonPrincipal onClick={() => onCerrarCiclo({ aplicarKcal, actualizarPeso })} style={{ margin: "16px 0 10px", borderRadius: 14 }}>{t(idioma, "pesoView.cerrarCiclo")}</BotonPrincipal>
      <CompartirAncho construirDocumento={(formato) => documentoSeguimiento(entradas, tendencia, t(idioma, "pesoView.cicloCerradoHoyTitulo"), idioma, formato)} nombreArchivo="seguimiento-peso.png" idioma={idioma} />
    </>
  );
}

function Cierre({ entradas, pausas, hoy, perfil, onCerrarCiclo, idioma }) {
  const tendencia = calcularTendenciaPeso(entradas);
  return (
    <Tarjeta titulo={t(idioma, "pesoView.cicloCerradoHoyTitulo")} frase={t(idioma, "pesoView.cicloTerminado", { n: entradas.length })}>
      {pausas.length > 0 && (
        <div style={CAJA_PAUSA}>
          {pausas.map((p, i) => <div key={i}>{t(idioma, "pesoView.pausadoDelAl", { inicio: formatFechaCorta(p.inicio, idioma), fin: formatFechaCorta(p.fin || hoy, idioma), detalle: detalleDe(p) })}</div>)}
        </div>
      )}
      {tendencia ? <ComoHaIdo entradas={entradas} tendencia={tendencia} perfil={perfil} onCerrarCiclo={onCerrarCiclo} idioma={idioma} /> : (
        <>
          <p style={{ ...LETRA, margin: "0 0 14px" }}>{t(idioma, "pesoView.sinPesadasSuficientes")}</p>
          <BotonPrincipal onClick={() => onCerrarCiclo({ aplicarKcal: false, actualizarPeso: false })} style={{ borderRadius: 14 }}>{t(idioma, "pesoView.empezarSiguienteCiclo")}</BotonPrincipal>
        </>
      )}
    </Tarjeta>
  );
}

// ---------- El peso de hoy ----------
function PesoDeHoy({ entradas, hoy, pesoPerfil, onAddPeso, idioma }) {
  const [texto, setTexto] = useState("");
  const [raro, setRaro] = useState(null); // el peso que se aleja mucho del último, mientras se pregunta por qué
  useAMedias(!!texto.trim());
  const yaApuntado = entradas.some((e) => e.fecha === hoy);
  function guardar() {
    const peso = Number(texto.replace(",", "."));
    if (!peso || peso <= 0) return;
    if (esCambioRadical(peso, entradas, hoy)) { setRaro(peso); return; }
    onAddPeso(peso, false, "");
    setTexto("");
  }
  return (
    <>
      <Bascula valor={texto} onCambiar={setTexto} onEnter={guardar} pesoPerfil={pesoPerfil} idioma={idioma} etiqueta={t(idioma, yaApuntado ? "pesoView.corregirPesoHoy" : "pesoView.pesoDeHoy")} />
      <h2 style={{ margin: "17px 0 5px", fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 25, lineHeight: 1.2, textAlign: "center", color: "var(--green-dark)" }}>{t(idioma, "pesoView.tuPesoDeHoy")}</h2>
      <p style={{ ...LETRA, margin: "0 8px 14px", textAlign: "center" }}>{t(idioma, yaApuntado ? "pesoView.yaApuntado" : "pesoView.tocaElCirculo")}</p>
      <BotonPrincipal onClick={guardar} style={{ marginBottom: 16, borderRadius: 14 }}>{t(idioma, "pesoView.guardar")}</BotonPrincipal>
      {raro !== null && (
        <PesoAnomaliaModal peso={raro} idioma={idioma} onCancel={() => setRaro(null)}
          onConfirm={(atipico, motivo) => { onAddPeso(raro, atipico, motivo); setRaro(null); setTexto(""); }} />
      )}
    </>
  );
}

// ---------- La pantalla ----------
const Icono = ({ de: Dibujo }) => <Circulo fondo={BANO.claro} color={BANO.verde}><Dibujo size={21} /></Circulo>;

export function PesoView({ perfil, pesoTracking, onAddPeso, onUpdateConfig, onDismissReminder, onCerrarCiclo, onPausarCiclo, onReanudarCiclo, entrar, idioma }) {
  const ahora = new Date(), hoy = fechaISO(ahora);
  const { vecesSemana, duracionSemanas } = pesoTracking;
  const entradas = pesoTracking.entradas || [];
  const ciclo = comoVaElCiclo(pesoTracking, ahora);
  const [hoja, setHoja] = useState(null); // "cuanto" o "pausa"
  const [recordatorio, setRecordatorio] = useState(
    !ciclo.pausa && esDiaSugeridoPeso(vecesSemana, ahora) && !entradas.some((e) => e.fecha === hoy) && pesoTracking.recordatorioDescartadoFecha !== hoy
  );
  return (
    <Columna>
      {ciclo.listo ? <Cierre entradas={entradas} pausas={pesoTracking.pausas || []} hoy={hoy} perfil={perfil} onCerrarCiclo={onCerrarCiclo} idioma={idioma} /> : (
        <>
          <PesoDeHoy entradas={entradas} hoy={hoy} pesoPerfil={perfil?.peso} onAddPeso={onAddPeso} idioma={idioma} />
          {ciclo.empezado && ciclo.pausa && <EnPausa pausa={ciclo.pausa} onReanudar={onReanudarCiclo} idioma={idioma} />}
          <TusPesadas entradas={entradas} ciclo={ciclo} semanas={duracionSemanas} hoy={hoy} idioma={idioma} />
        </>
      )}
      <Grupo>
        <FilaEntra destacada icono={<Icono de={LineChart} />} titulo={t(idioma, "pesoView.progresion")} ayuda={t(idioma, "pesoView.progresionAyuda")} onClick={() => entrar("perfil-peso-progresion")} />
        <FilaEntra destacada icono={<Icono de={CalendarDays} />} titulo={t(idioma, "pesoView.cadaCuanto")} ayuda={t(idioma, "pesoView.cadaCuantoAyuda", { n: vecesSemana, semanas: duracionSemanas })} onClick={() => setHoja("cuanto")} />
        {ciclo.empezado && !ciclo.listo && !ciclo.pausa && (
          <FilaEntra destacada icono={<Icono de={Pause} />} titulo={t(idioma, "pesoView.pausar")} ayuda={t(idioma, "pesoView.pausarFila")} onClick={() => setHoja("pausa")} />
        )}
      </Grupo>
      {/* Es salud y no una explicación más: va siempre escrito, y no en la nota que se quita con la × (documentacion/navegacion.md, «Las explicaciones»). Con el
          plazo cumplido no se pinta: ahí mismo se está enseñando si sube o baja. */}
      {!ciclo.listo && <p style={{ ...LETRA, margin: "0 8px", textAlign: "center" }}>{t(idioma, "pesoView.hastaElCierre")}</p>}

      {recordatorio && <RecordatorioPesoModal onClose={() => { setRecordatorio(false); onDismissReminder(); }} idioma={idioma} />}
      {hoja === "cuanto" && <HojaCadaCuanto vecesSemana={vecesSemana} duracionSemanas={duracionSemanas} empezado={ciclo.empezado} onGuardar={onUpdateConfig} onCerrar={() => setHoja(null)} idioma={idioma} />}
      {hoja === "pausa" && <HojaPausa onPausar={onPausarCiclo} onCerrar={() => setHoja(null)} idioma={idioma} />}
    </Columna>
  );
}
