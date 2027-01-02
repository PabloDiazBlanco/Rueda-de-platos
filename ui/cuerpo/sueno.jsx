// ---------- ui/cuerpo/sueno.jsx ----------
// «Sueño» (destino `cuerpo-sueno`, área Cuerpo; gratis). Arriba, el cielo: un arco de 0 a 14 horas de cuarto en cuarto (el 14 es «14 h o más»; lo guardado
// admite de 0 a 24: logica/cuerpo-diario.js) y, debajo, cinco caras para la calidad (se guardan como 2, 4, 6, 8 y 10). Una entrada por noche, con la fecha
// del día en que uno se despierta: lo de «anoche» es la entrada de hoy, y sale ya puesto lo de la última vez, así que si fue igual se apunta de un toque.
// Con la noche ya apuntada, el arco se queda quieto y debajo están la semana en barras y los últimos 30 días; tocar cualquiera de ellos abre la hoja de esa
// noche, para corregirla o borrarla. Al final, el enlace al constructor (premium) para cruzarlo con lo demás. Sin hambre ni energía (descartados). Los datos,
// en el diario del cuerpo (logica/cuerpo-diario.js, ui/estado/cuerpo.js).
import React, { useState, useEffect, useRef } from "react";
import { t } from "i18n";
import { DESLIZADOR_SUENO_MIN as MIN, DESLIZADOR_SUENO_MAX as MAX, CALIDADES, calidadDeCara, caraDeCalidad, altoDeBarra, mediaSinHuecos, tramoDeSueno } from "cuerpo-diario";
import { FUENTE_TEXTO, FUENTE_TITULOS, SOLO_LECTOR } from "../estilos.js";
import { useDiaElegido } from "../comun/hoy.js";
import { useAMedias } from "../comun/a-medias.js";
import { BotonPrincipal, BotonTexto } from "../comun/botones.jsx";
import { Calendario30 } from "../comun/calendario-30.jsx";
import { HojaInferior, CabeceraHoja } from "../comun/hoja.jsx";
import { LineaArrastrable } from "../comun/linea.jsx";
import { TextoSuave, fechaDia, diaYMes, DIAS_CORTOS } from "../entreno/comun.jsx";
import { BotonRedondo, Columna, ConDato, Escena, HUECO, Juntar, Semana, Tarjeta, centrado, cuantas } from "./piezas.jsx";
import { Arco, Cara, Luna } from "./sueno-dibujos.jsx";
import { CIELO } from "./tema.js";

// Recomendación de consenso para adultos: 7 horas o más por noche (Academia Americana de Medicina del
// Sueño y Sociedad de Investigación del Sueño, Watson et al., 2015, J Clin Sleep Med 11:591). Es la raya
// mostaza de referencia del arco y de las barras, y el tono más fuerte de los 30 días; no se usa para nada más.
const SUENO_RECOMENDADO = 7;
const PASO = 0.25;
const SIN_NADA_APUNTADO = { horas: 7, calidad: 6 }; // lo que sale la primera vez

// «7 h», «6 h 45».
export function horasTexto(h, idioma) {
  if (h === null || h === undefined) return "—";
  const e = Math.floor(h), m = Math.round((h - e) * 60);
  return m ? t(idioma, "cuerpo.sueno.horasMin", { h: e, m: String(m).padStart(2, "0") }) : t(idioma, "cuerpo.sueno.horas", { h: e });
}
// Las de una noche: el tope del arco es «14 h o más». Sin decirlo, una noche de 15 h quedaría como una de 14 justas.
const horasDeNoche = (h, idioma) => (h === MAX ? t(idioma, "cuerpo.sueno.horasOMas", { h }) : horasTexto(h, idioma));
// Las de debajo de una barra, donde no caben las letras: «7:30».
const horasCortas = (h) => (h === MAX ? `${h}+` : `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`);
const nombreDeCara = (k, idioma) => t(idioma, "cuerpo.sueno.cara." + ["fatal", "mal", "normal", "bien", "genial"][k]);
const diaDeLaSemana = (fecha) => (new Date(fecha + "T12:00:00").getDay() + 6) % 7; // 0, lunes
const caraDe = (sueno) => caraDeCalidad(sueno.calidad) ?? 2;
const textosDelArco = (idioma) => ({ min: horasTexto(MIN, idioma), max: t(idioma, "cuerpo.sueno.oMas", { h: MAX }), recomendado: horasTexto(SUENO_RECOMENDADO, idioma) });

// ---------- Apuntar o corregir una noche ----------
// Lo que comparten el cielo de arriba y la hoja de una noche. `tocado`: un ref que dice si hay algo a medio cambiar (useDiaElegido lo mira a medianoche).
//
// Desde R4 el diario se escucha en vivo: si otro aparato apunta o corrige esa noche, el formulario también se pone al día (si no, al guardar, lo viejo
// ganaría con una hora más nueva). Salvo que la persona ya haya movido algo: entonces se respeta lo suyo, que es lo que apuntará (revisión de S1b, M4). Con
// solo la cara tocada, las horas sí se ponen al día: si no, guardaría unas que nadie ha elegido aquí encima de las que acaba de corregir el otro aparato.
function useNoche(cuerpo, fecha, tocado) {
  const horasTocadas = useRef(false); // y en concreto las horas: cambiar solo la cara no confirma unas de antes (opNoche)
  const deEsaNoche = (cuerpo.diario && cuerpo.diario.dias[fecha] && cuerpo.diario.dias[fecha].sueno) || null;
  const base = deEsaNoche || cuerpo.ultimoSueno(fecha) || SIN_NADA_APUNTADO;
  const [horas, setHoras] = useState(base.horas);
  const [cara, setCara] = useState(caraDe(base));
  const [empezada, setEmpezada] = useState(false); // como `tocado`, para decidir qué se pinta
  const hayCambios = empezada && (horas !== base.horas || cara !== caraDe(base));

  const nocheDelFormulario = useRef(fecha);
  // Lo que sale puesto: esa noche o, sin apuntar, la última. Así, al corregir la de ayer, el cielo de hoy también cambia.
  const clavePuesta = `${base.horas}|${base.calidad}`;
  useEffect(() => {
    if (nocheDelFormulario.current !== fecha) {
      nocheDelFormulario.current = fecha;
      tocado.current = false;
      horasTocadas.current = false;
      setEmpezada(false);
    }
    if (horasTocadas.current) return;
    setHoras(base.horas);
    if (!tocado.current) setCara(caraDe(base));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a propósito: el formulario se pone al día con la noche y lo guardado, no mientras se toca
  }, [fecha, !!cuerpo.diario, clavePuesta]);

  // Se guarda como una operación del motor de sincronización (ui/estado/cuerpo.js): dice si de verdad se ha hecho (o ya estaba así). Si no, no se dice nada,
  // a propósito: con la app bloqueada (versión más nueva, cuenta eliminada) la pantalla entera cambia sola, y «error» es un fallo del código que ya queda en la consola.
  function apuntar() {
    const r = cuerpo.apuntarSueno(horas, calidadDeCara(cara), fecha, horasTocadas.current);
    const hecho = r === "aplicada" || r === "hecha";
    if (hecho) {
      tocado.current = false;
      horasTocadas.current = false;
      setEmpezada(false);
    }
    return hecho;
  }
  return {
    deEsaNoche, horas, cara, empezada, hayCambios, apuntar,
    ponerHoras: (h) => { tocado.current = true; horasTocadas.current = true; setEmpezada(true); setHoras(Math.min(MAX, Math.max(MIN, h))); },
    ponerCara: (k) => { tocado.current = true; setEmpezada(true); setCara(k); },
  };
}

function Caras({ cara, onCara, idioma }) {
  return (
    <div role="radiogroup" aria-label={t(idioma, "cuerpo.sueno.calidad")} style={{ display: "flex", justifyContent: "space-between", gap: 4 }}>
      {CALIDADES.map((_, k) => (
        <button key={k} type="button" role="radio" aria-checked={cara === k} onClick={() => onCara(k)}
          style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, flex: "1 1 0", minWidth: 0, maxWidth: 72, padding: "8px 0", border: "none", borderRadius: 16, background: cara === k ? "var(--card)" : "none", boxShadow: cara === k ? "0 0 0 2.5px var(--green)" : undefined, color: "var(--ink)", fontFamily: FUENTE_TEXTO, fontSize: 12.5, fontWeight: 700 }}>
          <span style={{ opacity: cara === k ? 1 : 0.78 }}><Cara k={k} /></span>
          <span style={{ color: cara === k ? undefined : "var(--ink-soft)" }}>{nombreDeCara(k, idioma)}</span>
        </button>
      ))}
    </div>
  );
}

// El − y el +, de cuarto en cuarto. `oscuro`: encima del cielo.
function CuartoDeHora({ noche, mas, oscuro, idioma }) {
  const colores = oscuro ? { fondo: CIELO.boton, color: "#fff" } : {};
  return (
    <BotonRedondo
      mas={mas} nombre={t(idioma, mas ? "cuerpo.sueno.cuartoMas" : "cuerpo.sueno.cuartoMenos")} tope={mas ? noche.horas >= MAX : noche.horas <= MIN}
      onClick={() => noche.ponerHoras(noche.horas + (mas ? PASO : -PASO))} {...colores}
    />
  );
}

// ---------- El cielo ----------
const EN_EL_CENTRO = { position: "absolute", left: 0, right: 0, textAlign: "center", color: "#fff", fontFamily: FUENTE_TEXTO };
const HORAS_GRANDES = { fontFamily: FUENTE_TITULOS, fontSize: 45, lineHeight: 1.15 };
const ESTILOS = ".arco-horas:focus-visible + .arco-dibujo .arco-foco { opacity: 1; } .arco-horas { outline: none !important; }";

// El `range` es lo que se usa con el teclado y con un lector de pantalla; con el dedo, el arco. Por eso está encima, del mismo tamaño, sin verse y sin coger
// el dedo: así quien explora la pantalla tocándola lo encuentra donde está el dibujo.
function CieloParaApuntar({ noche, titulo, idioma }) {
  return (
    <Escena alto={370} fondo={CIELO.fondo}>
      <style>{ESTILOS}</style>
      <input
        className="arco-horas" type="range" min={MIN} max={MAX} step={PASO} value={Math.min(MAX, noche.horas)} onChange={(e) => noche.ponerHoras(Number(e.target.value))}
        aria-label={t(idioma, "cuerpo.sueno.horasDormidas")} aria-valuetext={horasDeNoche(noche.horas, idioma)}
        style={{ ...centrado(330), top: 80, height: 180, margin: 0, opacity: 0, pointerEvents: "none" }}
      />
      <div className="arco-dibujo" style={{ ...centrado(), top: 44 }}><Arco horas={noche.horas} recomendado={SUENO_RECOMENDADO} textos={textosDelArco(idioma)} onHoras={noche.ponerHoras} /></div>
      <div style={{ ...EN_EL_CENTRO, top: 136, pointerEvents: "none" }}>
        <h2 style={{ width: 160, margin: "0 auto", fontSize: 14, fontWeight: 400, lineHeight: 1.25, color: CIELO.texto }}>{titulo}</h2>
        <div aria-live="polite" style={{ ...HORAS_GRANDES, fontSize: noche.horas === MAX ? 30 : 45, marginTop: 4 }}>{horasDeNoche(noche.horas, idioma)}</div>
      </div>
      <div style={{ ...EN_EL_CENTRO, top: 296, display: "flex", justifyContent: "center", alignItems: "center", gap: 18 }}>
        <CuartoDeHora noche={noche} oscuro idioma={idioma} />
        <span style={{ fontSize: 13, color: CIELO.texto }}>{t(idioma, "cuerpo.sueno.deCuarto")}</span>
        <CuartoDeHora noche={noche} mas oscuro idioma={idioma} />
      </div>
    </Escena>
  );
}

// La noche ya apuntada. `cambiar`: el ref del botón, que recoge el foco al apuntarla (el botón que se ha tocado ya no está).
function CieloApuntado({ sueno, cambiar, onCambiar, idioma }) {
  const cara = caraDe(sueno);
  return (
    <Escena alto={334} fondo={CIELO.fondo}>
      <div style={{ ...centrado(), top: 44 }}><Arco horas={sueno.horas} recomendado={SUENO_RECOMENDADO} textos={textosDelArco(idioma)} /></div>
      <div style={{ ...EN_EL_CENTRO, top: 126 }}>
        <h2 style={{ margin: 0, fontSize: 14, fontWeight: 400, color: CIELO.texto }}>{t(idioma, "cuerpo.sueno.anoche")}</h2>
        <div style={{ ...HORAS_GRANDES, fontSize: sueno.horas === MAX ? 30 : 45, marginTop: 2 }}>{horasDeNoche(sueno.horas, idioma)}</div>
        {sueno.calidad && <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 8, marginTop: 8, fontSize: 15, fontWeight: 700 }}><Cara k={cara} lado={28} /> {nombreDeCara(cara, idioma)}</div>}
      </div>
      <div style={{ ...EN_EL_CENTRO, bottom: 9 }}>
        <button ref={cambiar} type="button" onClick={onCambiar} style={{ minHeight: 44, padding: "0 26px", border: "none", borderRadius: 22, background: CIELO.boton, color: "#fff", fontFamily: FUENTE_TEXTO, fontSize: 14.5, fontWeight: 700 }}>{t(idioma, "cuerpo.sueno.cambiar")}</button>
      </div>
    </Escena>
  );
}

// ---------- La hoja de una noche ----------
// La línea común es verde; aquí va del azul del sueño, con la marca de las 7 h como en el arco.
function LineaDeHoras({ noche, idioma }) {
  const textos = textosDelArco(idioma);
  const letra = { fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--ink-soft)" };
  return (
    <div style={{ position: "relative", margin: "12px 4px 16px", "--green": CIELO.azul }}>
      <LineaArrastrable valor={Math.min(MAX, noche.horas)} onCambio={noche.ponerHoras} min={MIN} max={MAX} paso={PASO} etiqueta={t(idioma, "cuerpo.sueno.horasDormidas")} decir={(h) => horasDeNoche(h, idioma)} idioma={idioma} />
      <span aria-hidden="true" style={{ position: "absolute", left: "calc(50% - 1.5px)", top: 12, width: 3, height: 20, borderRadius: 2, background: CIELO.marca, pointerEvents: "none", display: noche.horas === SUENO_RECOMENDADO ? "none" : undefined }} />
      <div aria-hidden="true" style={{ ...letra, position: "relative", display: "flex", justifyContent: "space-between" }}>
        <span>{textos.min}</span>
        <b style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", color: "var(--mustard-dark)" }}>{textos.recomendado}</b>
        <span>{textos.max}</span>
      </div>
    </div>
  );
}

function HojaNoche({ cuerpo, fecha, onBorrada, onCerrar, idioma }) {
  const tocado = useRef(false);
  const noche = useNoche(cuerpo, fecha, tocado);
  const titulo = t(idioma, "cuerpo.sueno.noche." + diaDeLaSemana(fecha));
  return (
    <HojaInferior
      titulo={titulo} onCerrar={onCerrar} hayCambios={noche.hayCambios} idioma={idioma}
      cabecera={<CabeceraHoja titulo={titulo}>{t(idioma, "cuerpo.sueno.despertaste", { fecha: diaYMes(new Date(fecha + "T12:00:00"), idioma) })}</CabeceraHoja>}
    >
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 20 }}>
        <CuartoDeHora noche={noche} idioma={idioma} />
        <span aria-live="polite" style={{ minWidth: 130, textAlign: "center", fontFamily: FUENTE_TITULOS, fontSize: noche.horas === MAX ? 26 : 38, lineHeight: 1.2, color: "var(--green-dark)" }}>{horasDeNoche(noche.horas, idioma)}</span>
        <CuartoDeHora noche={noche} mas idioma={idioma} />
      </div>
      <LineaDeHoras noche={noche} idioma={idioma} />
      <Caras cara={noche.cara} onCara={noche.ponerCara} idioma={idioma} />
      <BotonPrincipal onClick={() => { if (noche.apuntar()) onCerrar(); }} style={{ marginTop: 18, borderRadius: 14 }}>{t(idioma, "common.guardar")}</BotonPrincipal>
      {noche.deEsaNoche && (
        <div style={{ textAlign: "center", marginTop: 4 }}>
          <BotonTexto holgado color="var(--rust)" onClick={() => { cuerpo.quitarSueno(fecha); onBorrada(); onCerrar(); }}>{t(idioma, "cuerpo.sueno.borrar")}</BotonTexto>
        </div>
      )}
    </HojaInferior>
  );
}

// ---------- La semana y los 30 días ----------
const ALTO_BARRAS = 124, ALTO_SEMANA = 154; // arriba, sitio para la cara
const nochesDe = (dias) => dias.filter((d) => d.sueno);
const mediaDeHoras = (noches) => Math.round(mediaSinHuecos(noches.map((d) => d.sueno.horas)) * 4) / 4;

function TuSemana({ dias, hoy, onDia, idioma }) {
  const noches = nochesDe(dias);
  // Una barra de 10 h casi llena la gráfica; con una noche más larga, se encogen todas para que quepa.
  const lleno = Math.max(10, ...noches.map((d) => d.sueno.horas));
  const llegan = noches.filter((d) => d.sueno.horas >= SUENO_RECOMENDADO).length;
  const calidad = caraDeCalidad(mediaSinHuecos(noches.map((d) => d.sueno.calidad)));
  const frase = noches.length === 0 ? t(idioma, "cuerpo.sueno.sinNoches") : (
    <>
      <ConDato texto={t(idioma, "cuerpo.sueno.deMedia", { dato: HUECO })} dato={horasTexto(mediaDeHoras(noches), idioma)} /> {t(idioma, "cuerpo.sueno.llegaste." + cuantas(llegan), { n: llegan, h: SUENO_RECOMENDADO })}
      {calidad !== null && <> <ConDato texto={t(idioma, "cuerpo.sueno.caraMedia", { dato: HUECO })} dato={nombreDeCara(calidad, idioma).toLowerCase()} /></>}
    </>
  );
  return (
    <Tarjeta titulo={t(idioma, "cuerpo.tuSemana")} frase={frase}>
      <Semana
        hoy={hoy} onDia={onDia} etiqueta={t(idioma, "cuerpo.tuSemana")} alto={ALTO_SEMANA} color={CIELO.azul} idioma={idioma}
        raya={{ alto: altoDeBarra(SUENO_RECOMENDADO, lleno, ALTO_BARRAS), color: CIELO.marca, texto: t(idioma, "cuerpo.sueno.recomendado") }}
        dias={dias.map(({ fecha, sueno }) => ({
          fecha, alto: sueno ? altoDeBarra(sueno.horas, lleno, ALTO_BARRAS) : null, debajo: sueno ? horasCortas(sueno.horas) : "—",
          encima: sueno && sueno.calidad ? <Cara k={caraDe(sueno)} lado={24} /> : null,
          nombre: `${fechaDia(fecha + "T12:00:00", idioma)}: ${sueno ? horasDeNoche(sueno.horas, idioma) : t(idioma, "cuerpo.sueno.sinApuntar")}. ${t(idioma, "cuerpo.sueno.tocaCorregir")}`,
        }))}
      />
    </Tarjeta>
  );
}

function TreintaDias({ dias, hoy, onDia, idioma }) {
  const noches = nochesDe(dias);
  const llegan = noches.filter((d) => d.sueno.horas >= SUENO_RECOMENDADO).length;
  const frase = noches.length === 0 ? t(idioma, "cuerpo.sueno.sinNoches") : (
    <><ConDato texto={t(idioma, "cuerpo.sueno.deMedia", { dato: HUECO })} dato={horasTexto(mediaDeHoras(noches), idioma)} /> {t(idioma, "cuerpo.sueno.masDe." + cuantas(llegan), { n: llegan, h: SUENO_RECOMENDADO })}</>
  );
  return (
    <Tarjeta titulo={t(idioma, "cuerpo.sueno.ultimos30")} frase={frase}>
      <Calendario30
        hoy={hoy} onDia={onDia} etiqueta={t(idioma, "cuerpo.sueno.ultimos30")} idioma={idioma}
        leyenda={CIELO.tonos.map(([color], i) => ({ color, texto: t(idioma, "cuerpo.sueno.tono." + ["menos", "casi", "llega"][i], { h: 6, r: SUENO_RECOMENDADO }) }))}
        dias={dias.map(({ fecha, sueno }) => {
          const [fondo, color] = sueno ? CIELO.tonos[tramoDeSueno(sueno.horas)] : [];
          return { fecha, fondo, color, nombre: `${fechaDia(fecha + "T12:00:00", idioma)}: ${sueno ? horasDeNoche(sueno.horas, idioma) : t(idioma, "cuerpo.sueno.sinApuntar")}` };
        })}
      />
    </Tarjeta>
  );
}

// Lo que sale debajo la primera vez: la semana que vendrá, vacía.
function LaPrimeraVez({ dias, idioma }) {
  const iniciales = DIAS_CORTOS[idioma] || DIAS_CORTOS.es;
  return (
    <Tarjeta>
      <div aria-hidden="true" style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
        {dias.map((d) => (
          <span key={d.fecha} style={{ display: "grid", justifyItems: "center", gap: 5, fontSize: 12, color: "var(--ink-soft)" }}>
            {iniciales[diaDeLaSemana(d.fecha)]}<span style={{ width: 34, height: 34, borderRadius: "50%", background: CIELO.tonos[0][0] }} />
          </span>
        ))}
      </div>
      <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.45, textAlign: "center", color: "var(--ink-soft)" }}>{t(idioma, "cuerpo.sueno.aquiVeras")}</p>
    </Tarjeta>
  );
}

// ---------- La pantalla ----------
// Al apuntar, el botón desaparece y las barras suben a su sitio: durante este rato (ms), un doble toque no abre la hoja de la noche que cae debajo del dedo.
const DOBLE_TOQUE = 400;
const ESPEC = { pregunta: "suenoEsfuerzo", forma: "relacion", huecos: { v1: "sueno", v2: "esfuerzo" }, periodo: "dia", vista: "a", tiempo: false };

export function SuenoView({ cuerpo, idioma, entrar }) {
  const tocado = useRef(false); // se han movido las horas o elegido una cara, y aún no se ha apuntado
  // La noche que se apunta arriba (la del día en que uno se despierta). A medianoche pasa a la nueva si no hay nada a medio cambiar; si lo hay, se queda, y
  // el título deja de decir «anoche».
  const [hoy, fecha, setFecha] = useDiaElegido(tocado);
  const noche = useNoche(cuerpo, fecha, tocado);
  const [hoja, setHoja] = useState(null); // la noche que se corrige en la hoja
  const [apuntada, setApuntada] = useState(null); // la última apuntada arriba, para decirlo en voz alta
  const apuntadaA = useRef(-DOBLE_TOQUE);
  const cambiar = useRef(null), paraApuntar = useRef(null);
  const [borrada, setBorrada] = useState(false); // se acaba de borrar en la hoja la noche de arriba
  useAMedias(noche.hayCambios);
  // Si otro aparato la apunta con algo a medio cambiar aquí, se sigue pudiendo apuntar lo de aquí.
  const yaEsta = !!noche.deEsaNoche && !noche.empezada;
  // Al apuntar, el botón desaparece: el foco pasa a «Cambiar», y se sube para que se vea lo apuntado.
  useEffect(() => {
    if (!apuntada || !yaEsta || !cambiar.current) return;
    window.scrollTo(0, 0);
    cambiar.current.focus({ preventScroll: true });
  }, [apuntada, yaEsta]);
  // Al borrarla pasa lo contrario: «Cambiar» ya no está para devolverle el foco, y va a «Apuntar anoche».
  useEffect(() => {
    if (!borrada || yaEsta || !paraApuntar.current) return;
    setBorrada(false);
    paraApuntar.current.querySelector("button").focus({ preventScroll: true });
  }, [borrada, yaEsta]);

  if (!cuerpo.diario) return <TextoSuave>{t(idioma, "loading.cargando")}</TextoSuave>;

  const semana = cuerpo.ultimosDias(7, hoy), mes = cuerpo.ultimosDias(30, hoy);
  const primera = !cuerpo.ultimoSueno(hoy);
  const titulo = t(idioma, fecha === hoy ? "cuerpo.sueno.anocheDormi" : "cuerpo.sueno.noche." + diaDeLaSemana(fecha));
  function abrir(f) {
    if (performance.now() - apuntadaA.current < DOBLE_TOQUE) return;
    setApuntada(null);
    setHoja(f);
  }
  function apuntar() {
    if (!noche.apuntar()) return;
    apuntadaA.current = performance.now();
    setApuntada(fecha === hoy ? { fecha } : null);
    setFecha(hoy); // una empezada antes de medianoche ya está; queda la nueva
  }

  return (
    <Columna>
      {yaEsta ? <CieloApuntado sueno={noche.deEsaNoche} cambiar={cambiar} onCambiar={() => abrir(fecha)} idioma={idioma} /> : (
        <>
          <CieloParaApuntar noche={noche} titulo={titulo} idioma={idioma} />
          <h2 style={{ margin: "22px 0 13px", fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 21, textAlign: "center", color: "var(--green-dark)" }}>{t(idioma, "cuerpo.sueno.queTal")}</h2>
          <Caras cara={noche.cara} onCara={noche.ponerCara} idioma={idioma} />
          <div ref={paraApuntar}><BotonPrincipal onClick={apuntar} style={{ margin: "20px 0 16px", borderRadius: 14 }}>{t(idioma, primera ? "cuerpo.sueno.apuntarPrimera" : fecha === hoy ? "cuerpo.sueno.apuntarAnoche" : "cuerpo.sueno.apuntarNoche")}</BotonPrincipal></div>
          {fecha !== hoy && <div style={{ margin: "-10px 0 10px", textAlign: "center" }}><BotonTexto holgado onClick={() => setFecha(hoy)}>{t(idioma, "cuerpo.sueno.volverAnoche")}</BotonTexto></div>}
        </>
      )}
      <span role="status" style={SOLO_LECTOR}>{yaEsta && apuntada && apuntada.fecha === fecha ? t(idioma, "cuerpo.sueno.apuntado", { noche: t(idioma, "cuerpo.sueno.anoche").toLowerCase() }) : ""}</span>

      {primera ? <LaPrimeraVez dias={semana} idioma={idioma} /> : (
        <>
          <TuSemana dias={semana} hoy={hoy} onDia={abrir} idioma={idioma} />
          <TreintaDias dias={mes} hoy={hoy} onDia={abrir} idioma={idioma} />
          <Juntar texto={t(idioma, "cuerpo.sueno.juntar")} dibujo={<Luna />} fondo={CIELO.tarjeta} color={CIELO.azul} onClick={() => entrar("cuerpo-constructor", { spec: ESPEC })} idioma={idioma} />
        </>
      )}
      {hoja && <HojaNoche key={hoja} cuerpo={cuerpo} fecha={hoja} onBorrada={() => setBorrada(hoja === fecha)} onCerrar={() => setHoja(null)} idioma={idioma} />}
    </Columna>
  );
}
