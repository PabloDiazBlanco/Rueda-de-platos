// ---------- ui/cuerpo/pasos.jsx ----------
// Cuerpo › Pasos (destino `cuerpo-pasos`, gratis). Arriba, el paseo: el muñeco avanza hacia su bandera, que es lo que suele andar esa persona (nunca una meta
// que ponga la app), y el campo de los pasos de hoy, con −1000 y +1000 a los lados. Vacío quiere decir «sin dato», no «0 pasos». Debajo, la semana en barras
// y los últimos 30 días: tocar uno abre la hoja de ese día, para corregirlo o borrarlo. Al final, el enlace al constructor (premium) para cruzarlos con lo
// demás. A mano; más adelante podrían leerse del reloj o de Health Connect. Se guardan en el diario del cuerpo (logica/cuerpo-diario.js). Son solo un dato
// para los informes: no cambian el gasto que sale de Perfil › Objetivo y actividad, y la pantalla lo dice.
import React, { useState, useEffect, useRef } from "react";
import { t } from "i18n";
import { PASOS_MAX, altoDeBarra, comoSiempre, loQueSuelesAndar, mediaSinHuecos } from "cuerpo-diario";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";
import { useDiaElegido } from "../comun/hoy.js";
import { BotonPrincipal, BotonTexto } from "../comun/botones.jsx";
import { Calendario30 } from "../comun/calendario-30.jsx";
import { HojaInferior, CabeceraHoja } from "../comun/hoja.jsx";
import { TextoSuave, fechaDia, formatoNumero } from "../entreno/comun.jsx";
import { Columna, ConDato, HUECO, Juntar, Semana, Tarjeta, cuantas } from "./piezas.jsx";
import { Paseo, Zapatilla } from "./pasos-dibujos.jsx";
import { PASEO } from "./tema.js";

const pasosDe = (cuerpo, fecha) => (cuerpo.diario && cuerpo.diario.dias[fecha] ? cuerpo.diario.dias[fecha].pasos ?? null : null);
const enTexto = (pasos, idioma) => (pasos === null ? "" : formatoNumero(pasos, idioma, 0));
const leer = (s) => { const d = String(s).replace(/\D/g, ""); return d === "" ? null : Math.min(PASOS_MAX, Number(d)); };
const diaEntero = (fecha, idioma) => fechaDia(fecha + "T12:00:00", idioma);
const enMiles = (pasos, idioma) => formatoNumero(pasos / 1000, idioma, 1);
// Vacío sigue vacío al quitarle mil: no se inventa un 0.
const sumados = (texto, k) => (leer(texto) === null && k < 0 ? null : Math.min(PASOS_MAX, Math.max(0, (leer(texto) || 0) + k)));

// ---------- El campo con sus dos botones ----------
function Campo({ texto, nombre, onEscribir, onSumar, idioma, ...resto }) {
  const boton = (k) => (
    <button type="button" onClick={() => onSumar(k)} aria-label={t(idioma, k < 0 ? "cuerpo.pasos.menos" : "cuerpo.pasos.mas")}
      style={{ flexShrink: 0, minWidth: 72, height: 52, padding: "0 10px", border: "none", borderRadius: 18, background: PASEO.tarjeta, color: PASEO.naranjaTexto, fontFamily: FUENTE_TEXTO, fontSize: 15, fontWeight: 700 }}>
      {k < 0 ? "−1000" : "+1000"}
    </button>
  );
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      {boton(-1000)}
      <input
        {...resto} inputMode="numeric" autoComplete="off" enterKeyHint="done" value={texto} placeholder={t(idioma, "cuerpo.pasos.escribelos")} aria-label={nombre} onChange={(e) => onEscribir(e.target.value)}
        style={{ flex: 1, minWidth: 0, height: 60, padding: "0 4px", border: "1.5px solid var(--line)", borderRadius: 18, background: "var(--card)", color: "var(--green-dark)", textAlign: "center", fontFamily: FUENTE_TITULOS, fontSize: texto === "" ? 21 : 34 }}
      />
      {boton(1000)}
    </div>
  );
}

// ---------- Los pasos del día de arriba ----------
// Se guardan solos, al salir del campo y con cada botón. `editado`: un ref que dice si hay algo escrito que aún no se ha guardado.
//
// Desde R4 los pasos se escuchan en vivo (ui/estado/cuerpo.js): si otro aparato los cambia, el campo se pone al día,
// salvo que se haya escrito algo en él (no se le cambia el número a nadie a medio teclear). Tener el cursor dentro no
// cuenta: en un iPhone se queda ahí al tocar un botón, y +1000 sumaría al número viejo. Al salir del campo se
// guarda lo escrito, que es el cambio hecho más tarde, **solo si se ha escrito algo**: entrar y salir sin tocarlo no
// vuelve a mandar el número viejo que enseñaba el campo encima del que acaba de llegar del otro aparato.
function usePasosDelDia(cuerpo, fecha, editado, idioma) {
  const guardados = pasosDe(cuerpo, fecha);
  const [texto, setTexto] = useState(enTexto(guardados, idioma));
  const fechaDelCampo = useRef(fecha);
  // Al cambiar de día se pone siempre el número del nuevo, aunque los dos días tengan el mismo o el cursor siga en el campo.
  useEffect(() => {
    const otroDia = fechaDelCampo.current !== fecha;
    fechaDelCampo.current = fecha;
    if (otroDia || !editado.current) setTexto(enTexto(guardados, idioma));
  }, [guardados, idioma, fecha, editado]);
  // Guarda y deja en el campo lo que queda guardado. Si no se ha podido (la app bloqueada, un fallo del código), el campo vuelve a lo de antes: no se queda
  // un número que no está en ninguna parte (revisión de S1b, S4).
  const guardar = (n) => {
    editado.current = false;
    const r = cuerpo.apuntarPasos(n, fecha);
    setTexto(enTexto(r === "aplicada" || r === "hecha" ? n : guardados, idioma));
  };
  const guardarLoEscrito = () => { if (editado.current) guardar(leer(texto)); };
  return {
    guardados, guardarLoEscrito,
    campo: {
      texto,
      onEscribir: (s) => { editado.current = true; setTexto(s); },
      onSumar: (k) => { const n = sumados(texto, k); if (n !== null) guardar(n); },
      onFocus: () => { editado.current = false; },
      onBlur: () => { if (editado.current) guardarLoEscrito(); else setTexto(enTexto(guardados, idioma)); },
      onKeyDown: (e) => { if (e.key === "Enter") e.currentTarget.blur(); },
    },
  };
}

// Lo que dice debajo del campo: cuánto se suele andar y cómo va el día. Sin días para saberlo, nada.
function ComoVa({ pasos, sueles, idioma }) {
  if (!sueles) return null;
  const tramo = comoSiempre(pasos ?? 0, sueles);
  return (
    <p style={{ margin: "12px 8px 20px", fontFamily: FUENTE_TEXTO, fontSize: 13.5, lineHeight: 1.45, textAlign: "center", color: "var(--ink-soft)" }}>
      <ConDato texto={t(idioma, "cuerpo.pasos.sueles", { dato: HUECO })} dato={enTexto(sueles, idioma)} />
      {pasos !== null && " "}
      {pasos !== null && (pasos < sueles ? t(idioma, "cuerpo.pasos.teQuedan", { n: enTexto(sueles - pasos, idioma) }) : t(idioma, tramo === 2 ? "cuerpo.pasos.hoyMas" : "cuerpo.pasos.hoyComoSiempre"))}
    </p>
  );
}

// ---------- La hoja de un día ----------
function HojaPasos({ cuerpo, fecha, onCerrar, idioma }) {
  const guardados = pasosDe(cuerpo, fecha);
  const [escrito, setEscrito] = useState(null); // lo cambiado aquí; `null`, nada todavía: sale lo guardado, también si llega de otro aparato
  const texto = escrito ?? enTexto(guardados, idioma);
  const titulo = diaEntero(fecha, idioma).replace(/^./, (l) => l.toUpperCase());
  function guardar(n) {
    const r = cuerpo.apuntarPasos(n, fecha);
    if (r === "aplicada" || r === "hecha") onCerrar();
  }
  return (
    <HojaInferior titulo={titulo} onCerrar={onCerrar} hayCambios={escrito !== null && leer(escrito) !== guardados} cabecera={<CabeceraHoja titulo={titulo} />} idioma={idioma}>
      <Campo
        texto={texto} nombre={t(idioma, "cuerpo.pasos.delDia", { fecha: diaEntero(fecha, idioma) })} onEscribir={setEscrito} idioma={idioma}
        onSumar={(k) => { const n = sumados(texto, k); if (n !== null) setEscrito(enTexto(n, idioma)); }}
        // Sin el `preventDefault`, la misma pulsación «tocaría» la barra, que recupera el foco al cerrarse la hoja, y la abriría otra vez.
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); guardar(leer(texto)); } }}
      />
      <p style={{ margin: "12px 0 20px", fontFamily: FUENTE_TEXTO, fontSize: 13, textAlign: "center", color: "var(--ink-soft)" }}>{t(idioma, "cuerpo.pasos.tocaNumero")}</p>
      <BotonPrincipal onClick={() => guardar(leer(texto))} style={{ borderRadius: 14 }}>{t(idioma, "common.guardar")}</BotonPrincipal>
      {guardados !== null && (
        <div style={{ textAlign: "center", marginTop: 4 }}><BotonTexto holgado color="var(--rust)" onClick={() => guardar(null)}>{t(idioma, "cuerpo.pasos.borrar")}</BotonTexto></div>
      )}
    </HojaInferior>
  );
}

// ---------- La semana y los 30 días ----------
const ALTO_BARRAS = 120, LLENA = 11000; // una barra llena son 11.000 pasos; con un día de más, se encogen todas para que quepa
const nombreDelDia = (d, idioma) => `${diaEntero(d.fecha, idioma)}: ${d.pasos === null ? t(idioma, "cuerpo.pasos.vacio") : enTexto(d.pasos, idioma)}`;

function TuSemana({ dias, hoy, sueles, onDia, idioma }) {
  const media = mediaSinHuecos(dias.map((d) => d.pasos));
  const llena = Math.max(LLENA, sueles || 0, ...dias.map((d) => d.pasos || 0));
  return (
    <Tarjeta
      titulo={t(idioma, "cuerpo.tuSemana")}
      frase={media === null ? t(idioma, "cuerpo.pasos.sinDias") : <ConDato texto={t(idioma, "cuerpo.pasos.deMedia", { dato: HUECO })} dato={enTexto(Math.round(media / 100) * 100, idioma)} />}
    >
      <Semana
        hoy={hoy} onDia={onDia} etiqueta={t(idioma, "cuerpo.pasos.semana")} alto={ALTO_BARRAS} color={PASEO.naranja} colorHoy={PASEO.naranjaTexto} idioma={idioma} medida={t(idioma, "cuerpo.pasos.enMiles")}
        raya={sueles ? { alto: altoDeBarra(sueles, llena, ALTO_BARRAS - 5), color: PASEO.raya, encima: true, texto: t(idioma, "cuerpo.pasos.loQueSueles") } : null}
        dias={dias.map((d) => ({
          fecha: d.fecha, alto: altoDeBarra(d.pasos, llena, ALTO_BARRAS - 5), debajo: d.pasos === null ? "—" : enMiles(d.pasos, idioma), nombre: `${nombreDelDia(d, idioma)}. ${t(idioma, "cuerpo.pasos.tocaCorregir")}`,
        }))}
      />
    </Tarjeta>
  );
}

function TreintaDias({ dias, hoy, sueles, onDia, idioma }) {
  const apuntados = dias.filter((d) => d.pasos !== null);
  const mas = apuntados.filter((d) => comoSiempre(d.pasos, sueles) === 2).length;
  const frase = sueles ? t(idioma, "cuerpo.pasos.masQueSiempre." + cuantas(mas), { n: mas }) : t(idioma, "cuerpo.pasos.pocosDias");
  return (
    <Tarjeta titulo={t(idioma, "cuerpo.sueno.ultimos30")} frase={frase}>
      <Calendario30
        hoy={hoy} onDia={onDia} etiqueta={t(idioma, "cuerpo.sueno.ultimos30")} idioma={idioma}
        leyenda={sueles ? PASEO.tonos.map(([color], i) => ({ color, texto: t(idioma, "cuerpo.pasos.tono." + ["menos", "siempre", "mas"][i]) })) : null}
        dias={dias.map((d) => {
          const [fondo, color] = d.pasos === null ? [] : PASEO.tonos[comoSiempre(d.pasos, sueles)];
          return { fecha: d.fecha, fondo, color, nombre: nombreDelDia(d, idioma) };
        })}
      />
    </Tarjeta>
  );
}

// ---------- La primera vez ----------
function LaPrimeraVez({ idioma }) {
  return (
    <>
      <Tarjeta>
        <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
          {[1, 2, 3].map((n) => (
            <li key={n} style={{ display: "flex", alignItems: "center", gap: 13, padding: "8px 0", fontSize: 14.5, lineHeight: 1.4 }}>
              <b aria-hidden="true" style={{ display: "grid", placeItems: "center", flexShrink: 0, width: 28, height: 28, borderRadius: "50%", background: PASEO.tarjeta, color: PASEO.naranjaTexto, fontSize: 14 }}>{n}</b>
              {t(idioma, "cuerpo.pasos.primera." + n)}
            </li>
          ))}
        </ol>
      </Tarjeta>
      <AlPie>{t(idioma, "cuerpo.pasos.siNoApuntas")}</AlPie>
    </>
  );
}
const AlPie = ({ children }) => <p style={{ margin: "14px 8px 0", fontFamily: FUENTE_TEXTO, fontSize: 13, lineHeight: 1.45, textAlign: "center", color: "var(--ink-soft)" }}>{children}</p>;

// ---------- La pantalla ----------
const ESPEC = { pregunta: "pesoPasos", forma: "relacion", huecos: { v1: "pasos", v2: "dPeso" }, periodo: "semana", vista: "a", tiempo: false };

export function Pasos({ cuerpo, aspecto, idioma, entrar }) {
  const editado = useRef(false);
  // El día que se apunta arriba. Con algo a medio escribir se queda fijo aunque llegue la medianoche: es de ese día, y el título lo dice.
  const [hoy, fecha, setFecha] = useDiaElegido(editado);
  const delDia = usePasosDelDia(cuerpo, fecha, editado, idioma);
  const [hoja, setHoja] = useState(null); // el día que se corrige en la hoja
  if (!cuerpo.diario) return <TextoSuave>{t(idioma, "loading.cargando")}</TextoSuave>;

  const mes = cuerpo.ultimosDias(30, hoy);
  const sueles = loQueSuelesAndar(mes, hoy);
  const primera = !Object.values(cuerpo.diario.dias).some((d) => typeof d.pasos === "number");
  // Lo que estuviera a medio escribir arriba se guarda en su día antes de abrir la hoja: en un iPhone, tocar una barra no lo quita del campo.
  const abrir = (f) => { delDia.guardarLoEscrito(); setHoja(f); };
  const deHoy = fecha === hoy, elDia = { fecha: diaEntero(fecha, idioma) };
  return (
    <Columna>
      <Paseo pasos={delDia.guardados ?? 0} sueles={sueles} aspecto={aspecto} numero={(n) => enTexto(n, idioma)} />
      <h2 style={{ margin: "17px 0 12px", fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 25, lineHeight: 1.2, textAlign: "center", color: "var(--green-dark)" }}>{deHoy ? t(idioma, "cuerpo.pasos.losDeHoy") : t(idioma, "cuerpo.pasos.delDia", elDia)}</h2>
      <Campo {...delDia.campo} nombre={deHoy ? t(idioma, "cuerpo.pasos.titulo") : t(idioma, "cuerpo.pasos.delDia", elDia)} idioma={idioma} />
      {!deHoy && <div style={{ textAlign: "center" }}><BotonTexto holgado onClick={() => { delDia.guardarLoEscrito(); setFecha(hoy); }}>{t(idioma, "cuerpo.pasos.volverHoy")}</BotonTexto></div>}
      <ComoVa pasos={delDia.guardados} sueles={deHoy ? sueles : null} idioma={idioma} />
      {(!sueles || !deHoy) && <div style={{ height: 18 }} />}

      {primera ? <LaPrimeraVez idioma={idioma} /> : (
        <>
          <TuSemana dias={mes.slice(-7)} hoy={hoy} sueles={sueles} onDia={abrir} idioma={idioma} />
          <TreintaDias dias={mes} hoy={hoy} sueles={sueles} onDia={abrir} idioma={idioma} />
          <Juntar texto={t(idioma, "cuerpo.pasos.juntar")} dibujo={<Zapatilla />} fondo={PASEO.tarjeta} color={PASEO.naranja} onClick={() => entrar("cuerpo-constructor", { spec: ESPEC })} idioma={idioma} />
        </>
      )}
      <AlPie>{t(idioma, "cuerpo.pasos.ayuda")}</AlPie>
      {hoja && <HojaPasos key={hoja} cuerpo={cuerpo} fecha={hoja} onCerrar={() => setHoja(null)} idioma={idioma} />}
    </Columna>
  );
}
