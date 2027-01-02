// ---------- ui/entreno/inicio.jsx ----------
// «Entrenar»: la pantalla de inicio del área de entreno (diseño, §4.1). Sin avisos de pago ni «novedades»: nada se interpone entre abrir la app y
// empezar a entrenar (principio 3). Tiene dos vistas: «Dibujo», el gimnasio dibujado (ui/entreno/gimnasio-vista.jsx), y «Lista», esta. La primera vez sale
// el dibujo y luego se recuerda la última en el dispositivo (`fooddraft:vista-gimnasio`). Los avisos de actividad y de grupos sin entrenar solo salen en
// la Lista: en el dibujo lo dicen las zonas teñidas y el monitor.
// En la Lista, el botón grande es la rutina que toca hoy, con la misma cuenta que el del Dibujo (`rutinaDeHoy`); debajo, las demás, el entreno vacío y los
// últimos entrenos. Sin rutinas, el grande es crear una.
import React, { useEffect, useState } from "react";
import { Plus, ChevronRight, CloudOff, Play, Settings } from "lucide-react";
import { t } from "i18n";
import { mesesDeLosUltimos, resumenSesion } from "entreno-calculo";
import { rutinaDeHoy } from "gimnasio";
import { ModalShell, ModalBtn } from "../comun/modal.jsx";
import { FilaEntra, Grupo } from "../comun/filas.jsx";
import { VistaGimnasio, SelectorVista, leerVista, CLAVE_VISTA } from "./gimnasio-vista.jsx";
import { FUENTE_TEXTO } from "../estilos.js";
import {
  Tarjeta, BotonPrincipal, BotonSecundario, BotonTexto, TextoSuave, duracionTexto, fechaCorta, textoVolumen, useMesesDelEntreno,
} from "./comun.jsx";
import { AvisoMesesSinLeer } from "./ficha.jsx";

// Cuántos entrenos salen abajo, y cuántas rutinas además de la de hoy: con más, la última fila lleva a todas, que están en su pestaña.
const ULTIMOS = 6;
const OTRAS = 5;

// «25 dic · 1 h 02 min · 6688 kg», o las series si no se han movido kilos.
function datosDeSesion(sesion, entreno, idioma) {
  const r = resumenSesion(sesion, entreno.ejercicioDe, entreno.pesoCorporal);
  const cuanto = r.volumen > 0 ? textoVolumen(r.volumen, entreno.ajustes, idioma) : t(idioma, "entreno.comun.nSeries", { n: r.series });
  return [fechaCorta(sesion.inicio, idioma), duracionTexto(r.duracionSeg, idioma), cuanto].join(" · ");
}
const sinSubir = (sesion, entreno) => entreno.cola.some((s) => s.id === sesion.id);
const Pendiente = ({ idioma }) => <span title={t(idioma, "entreno.comun.pendiente")}> · <CloudOff size={11} style={{ verticalAlign: "-1px" }} /></span>;
const nEjercicios = (r, idioma) => t(idioma, r.ejercicios.length === 1 ? "entreno.comun.ejercicio1" : "entreno.comun.ejercicios", { n: r.ejercicios.length });

// Los últimos entrenos, aunque sean del mes pasado. El mes actual ya se escucha; los de antes que hagan falta se leen una vez, y otra si cambia cuántos
// hay en ellos (uno importado o borrado, aquí o en otro aparato). Mientras no llegan, o si no se pueden leer, `leyendo` y `faltan` lo dicen: nunca se da
// por vacío lo que no se ha leído.
function useUltimos(entreno) {
  const porMes = (entreno.indice && entreno.indice.meses) || {};
  const meses = mesesDeLosUltimos(porMes, entreno.mesActual(), ULTIMOS);
  const clave = meses.map((m) => `${m}:${porMes[m] || 0}`).join(" ");
  const [leido, setLeido] = useState({ clave: null, faltan: 0 });
  useEffect(() => {
    let vivo = true;
    const acabar = (faltan) => { if (vivo) setLeido({ clave, faltan }); };
    entreno.leerMeses(meses).then(({ faltan }) => acabar(faltan)).catch(() => acabar(meses.length));
    return () => { vivo = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- la clave resume los meses y cuántos entrenos hay en cada uno
  }, [clave]);
  return { sesiones: meses.flatMap((m) => entreno.sesionesDeMes(m)).slice(0, ULTIMOS), leyendo: leido.clave !== clave, faltan: leido.faltan > 0 };
}

function UltimosEntrenos({ entreno, idioma, entrar }) {
  const { sesiones, leyendo, faltan } = useUltimos(entreno);
  return (
    <>
      {entreno.cola.length > 0 && (
        <TextoSuave style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
          <CloudOff size={14} /> {t(idioma, "entreno.inicio.pendientes", { n: entreno.cola.length })}
        </TextoSuave>
      )}
      {faltan && sesiones.length < ULTIMOS && <AvisoMesesSinLeer idioma={idioma} />}
      {sesiones.length > 0 && (
        <Grupo rotulo={t(idioma, "entreno.inicio.ultimos")}>
          {sesiones.map((s) => (
            <FilaEntra
              key={s.id} destacada titulo={s.nombre || t(idioma, "entreno.comun.sinNombre")} onClick={() => entrar("entreno-sesion", { id: s.id, inicio: s.inicio })}
              ayuda={<>{datosDeSesion(s, entreno, idioma)}{sinSubir(s, entreno) && <Pendiente idioma={idioma} />}</>}
            />
          ))}
        </Grupo>
      )}
      {!sesiones.length && !faltan && <TextoSuave style={{ textAlign: "center" }}>{t(idioma, leyendo ? "loading.cargando" : "entreno.inicio.sinEntrenos")}</TextoSuave>}
    </>
  );
}

const ESTILO_BOTON = { display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", fontFamily: FUENTE_TEXTO };
// En una sola línea, dos rutinas que solo se distinguen por el final («... día 1» y «... día 2») se verían iguales.
const DOS_LINEAS = { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflow: "hidden", overflowWrap: "anywhere" };
// El círculo con el triángulo de empezar.
const Empezar = ({ lado, fondo, children }) => (
  <span aria-hidden="true" style={{ display: "grid", placeItems: "center", flexShrink: 0, width: lado, height: lado, borderRadius: "50%", background: fondo, color: "var(--green-dark)" }}>{children}</span>
);

// El botón grande: lo que toca hoy, en un toque. `icono` y textos, los de quien lo usa.
function BotonGrande({ icono, titulo, ayuda, onClick }) {
  return (
    <button type="button" onClick={onClick} style={{ ...ESTILO_BOTON, minHeight: 56, marginBottom: 18, padding: "9px 14px 9px 13px", border: "none", borderRadius: 16, background: "var(--green)", color: "#fff" }}>
      <Empezar lado={36} fondo="var(--mustard)">{icono}</Empezar>
      <span style={{ flex: 1, minWidth: 0, lineHeight: 1.3 }}>
        <b style={{ ...DOS_LINEAS, fontSize: 15.5 }}>{titulo}</b>
        <span style={{ display: "block", fontSize: 13 }}>{ayuda}</span>
      </span>
    </button>
  );
}

function OtraRutina({ rutina, onClick, idioma }) {
  return (
    <button
      type="button" onClick={onClick} aria-label={t(idioma, "entreno.inicio.empezarRutina", { nombre: rutina.nombre })}
      style={{ ...ESTILO_BOTON, minHeight: 64, marginBottom: 8, padding: "10px 14px", border: "1px solid var(--line)", borderRadius: 16, background: "var(--card)", color: "var(--ink)" }}
    >
      <span style={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}>
        <b style={{ ...DOS_LINEAS, fontSize: 15 }}>{rutina.nombre}</b>
        <span style={{ display: "block", fontSize: 13, color: "var(--ink-soft)" }}>{nEjercicios(rutina, idioma)}</span>
      </span>
      <Empezar lado={42} fondo="var(--green-soft)"><Play size={15} fill="currentColor" /></Empezar>
    </button>
  );
}

// Las rutinas: la de hoy en grande y las demás debajo. Con un entreno a medias no hay botón grande, que es «Continuar entreno»: la de hoy va con las otras.
function Rutinas({ entreno, empezar, entrar, idioma }) {
  const rutinas = (entreno.catalogo && entreno.catalogo.rutinas) || [];
  const deHoy = rutinaDeHoy(rutinas, entreno.indice);
  if (!deHoy) {
    return <BotonGrande icono={<Plus size={18} strokeWidth={3} />} titulo={t(idioma, "entreno.inicio.crearRutina")} ayuda={t(idioma, "entreno.inicio.sinRutinas")} onClick={() => entrar("entreno-rutina", { id: null })} />;
  }
  const otras = entreno.borrador ? [deHoy, ...rutinas.filter((r) => r !== deHoy)] : rutinas.filter((r) => r !== deHoy);
  return (
    <>
      {!entreno.borrador && (
        <BotonGrande icono={<Play size={15} fill="currentColor" />} titulo={t(idioma, "fitdraft.empezar.rutina", { nombre: deHoy.nombre })} ayuda={t(idioma, "fitdraft.empezar.teToca")} onClick={() => empezar(deHoy)} />
      )}
      {otras.length > 0 && <h2 style={{ margin: "2px 0 8px 5px", fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: 700, color: "var(--ink-soft)" }}>{t(idioma, entreno.borrador ? "entreno.inicio.rutinas" : "entreno.inicio.otrasRutinas")}</h2>}
      {otras.slice(0, OTRAS).map((r) => <OtraRutina key={r.id} rutina={r} onClick={() => empezar(r)} idioma={idioma} />)}
      {otras.length > OTRAS && (
        <BotonTexto holgado onClick={() => entrar("entreno-rutinas")} style={{ padding: "6px 5px" }}>{t(idioma, "entreno.inicio.verRutinas", { n: rutinas.length })} <ChevronRight size={15} aria-hidden="true" /></BotonTexto>
      )}
    </>
  );
}

// El entreno que quedó a medias: seguirlo o descartarlo.
function EnCurso({ entreno, onDescartar, idioma }) {
  const { borrador } = entreno;
  const minutos = Math.max(0, Math.round((Date.now() - new Date(borrador.inicio)) / 60000));
  return (
    <Tarjeta style={{ background: "var(--mustard-soft)", borderColor: "var(--mustard)", borderRadius: 16, marginBottom: 18 }}>
      <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 2 }}>{t(idioma, "entreno.inicio.enCurso")}</div>
      <TextoSuave>{[borrador.nombre, t(idioma, "entreno.inicio.haceMin", { n: minutos })].filter(Boolean).join(" · ")}</TextoSuave>
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <BotonPrincipal onClick={entreno.mostrarSesion} style={{ flex: 1, minHeight: 44, fontSize: 14 }}>
          <Play size={16} /> {t(idioma, "entreno.inicio.continuar")}
        </BotonPrincipal>
        <BotonSecundario peligro onClick={onDescartar}>{t(idioma, "entreno.inicio.descartar")}</BotonSecundario>
      </div>
    </Tarjeta>
  );
}

export function EntrenarView({ entreno, idioma, entrar, aviso }) {
  const [confirmar, setConfirmar] = useState(null); // null | { tipo: "descartar" } | { tipo: "reemplazar", rutina }
  const [vista, setVista] = useState(leerVista);
  function cambiarVista(v) {
    setVista(v);
    try { localStorage.setItem(CLAVE_VISTA, v); } catch (e) { /* solo dura esta visita */ }
  }
  // El mes actual se escucha mientras se ve Inicio (R4, S3b): si cambia el mes con la pantalla abierta (a medianoche, en el
  // gimnasio), los últimos entrenos siguen al día sin tener que salir de la app.
  useMesesDelEntreno(entreno, [entreno.mesActual()]);

  function empezar(rutina = null) {
    if (entreno.borrador) setConfirmar({ tipo: "reemplazar", rutina });
    else entreno.empezar(rutina);
  }

  const modal = confirmar && (
    <ModalShell
      title={t(idioma, confirmar.tipo === "descartar" ? "entreno.inicio.descartarTitulo" : "entreno.inicio.reemplazarTitulo")}
      onClose={() => setConfirmar(null)}
    >
      <TextoSuave style={{ marginBottom: 16 }}>
        {t(idioma, confirmar.tipo === "descartar" ? "entreno.inicio.descartarTexto" : "entreno.inicio.reemplazarTexto")}
      </TextoSuave>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <ModalBtn variant="ghost" onClick={() => setConfirmar(null)}>{t(idioma, "common.cancelar")}</ModalBtn>
        <ModalBtn
          variant="danger"
          onClick={() => {
            entreno.descartar();
            if (confirmar.tipo === "reemplazar") entreno.empezar(confirmar.rutina);
            setConfirmar(null);
          }}
        >
          {t(idioma, confirmar.tipo === "descartar" ? "entreno.inicio.descartar" : "entreno.inicio.reemplazar")}
        </ModalBtn>
      </div>
    </ModalShell>
  );

  if (vista === "dibujo") {
    return (
      <>
        <VistaGimnasio entreno={entreno} idioma={idioma} entrar={entrar} empezar={empezar} onVista={cambiarVista} />
        {modal}
      </>
    );
  }

  return (
    <div style={{ maxWidth: 720, margin: "0 auto" }}>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
        <SelectorVista vista="lista" onCambiar={cambiarVista} idioma={idioma} />
      </div>
      {aviso}

      {entreno.borrador && <EnCurso entreno={entreno} onDescartar={() => setConfirmar({ tipo: "descartar" })} idioma={idioma} />}
      <Rutinas entreno={entreno} empezar={empezar} entrar={entrar} idioma={idioma} />
      <div style={{ display: "flex", justifyContent: "center", margin: "2px 0 12px" }}>
        <BotonTexto holgado onClick={() => empezar(null)} aria-label={t(idioma, "entreno.inicio.empezarVacio")} style={{ padding: "6px 14px", fontSize: 14.5 }}>
          <Plus size={15} strokeWidth={3} aria-hidden="true" /> {t(idioma, "entreno.inicio.vacio")}
        </BotonTexto>
      </div>
      <UltimosEntrenos entreno={entreno} idioma={idioma} entrar={entrar} />

      <BotonTexto holgado onClick={() => entrar("ajustes-fitdraft")} color="var(--ink-soft)" style={{ marginTop: 6 }}>
        <Settings size={14} /> {t(idioma, "entreno.ajustes.titulo")}
      </BotonTexto>

      {modal}
    </div>
  );
}

// Una sesión en una lista: «Torso · hoy · 52 min · 6.420 kg ›».
export function FilaSesion({ sesion, entreno, idioma, onClick, extra }) {
  return (
    <Tarjeta onClick={onClick} style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 12px" }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {sesion.nombre || t(idioma, "entreno.comun.sinNombre")}
          {extra}
        </div>
        <div style={{ fontSize: 12, color: "var(--ink-soft)", marginTop: 2 }}>
          {datosDeSesion(sesion, entreno, idioma)}
          {sinSubir(sesion, entreno) && <Pendiente idioma={idioma} />}
        </div>
      </div>
      {onClick && <ChevronRight size={16} color="var(--ink-soft)" />}
    </Tarjeta>
  );
}
