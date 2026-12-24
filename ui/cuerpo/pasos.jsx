// ---------- ui/cuerpo/pasos.jsx ----------
// Los pasos (26-oct-2026), dentro de Actividad diaria (destino `actividad-diaria`; gratis). Es la opción A
// de la maqueta local/ideas/esteticas/v3-06-sueno-pasos.html **sin el interruptor «Apuntar pasos»**: el campo
// está siempre a la vista, con −1000 y +1000 a los lados, y vacío quiere decir «sin dato» (no «0 pasos»).
// Debajo, las barras de los últimos 7 días (tocar una corrige ese día, como en Sueño; el título dice siempre qué día es) y
// el enlace al constructor (premium) para cruzarlos con lo demás. A mano;
// más adelante podrían leerse del reloj o de Health Connect. Se guardan en el diario del cuerpo
// (logica/cuerpo-diario.js). Son solo un dato para los informes: no cambian el gasto de Actividad diaria.
import React, { useState, useEffect, useRef } from "react";
import { Link2, ChevronRight } from "lucide-react";
import { t } from "i18n";
import { PASOS_MAX, altoDeBarra } from "cuerpo-diario";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";
import { useDiaElegido } from "../comun/hoy.js";
import { fechaDia, DIAS_CORTOS, formatoNumero } from "../entreno/comun.jsx";
import { FONDO } from "./graficas.jsx";

const ESCALA_BARRAS = 14000; // una barra llena = 14.000 pasos (los días con más se cortan arriba)

export function Pasos({ cuerpo, idioma, navegar }) {
  const editado = useRef(false); // hay algo escrito en el campo que aún no se ha guardado
  // El día que se corrige. Con algo a medio escribir se queda fijo aunque llegue la medianoche: es de ese día.
  const [hoy, fecha, setFecha] = useDiaElegido(editado);
  const guardados = cuerpo.diario && cuerpo.diario.dias[fecha] ? cuerpo.diario.dias[fecha].pasos ?? null : null;
  const [texto, setTexto] = useState(guardados === null ? "" : formatoNumero(guardados, idioma, 0));
  // Desde R4 los pasos se escuchan en vivo (ui/estado/cuerpo.js): si otro aparato los cambia, el campo se pone al día,
  // salvo que se haya escrito algo en él (no se le cambia el número a nadie a medio teclear). Tener el cursor dentro no
  // cuenta: en un iPhone se queda ahí al tocar un botón, y +1000 sumaría al número viejo. Al salir del campo se
  // guarda lo escrito, que es el cambio hecho más tarde, **solo si se ha escrito algo**: entrar y salir sin tocarlo no
  // vuelve a mandar el número viejo que enseñaba el campo encima del que acaba de llegar del otro aparato.
  const fechaDelCampo = useRef(fecha);
  const textoGuardado = (g) => (g === null ? "" : formatoNumero(g, idioma, 0));
  // Al cambiar de día se pone siempre el número del nuevo, aunque los dos días tengan el mismo o el cursor siga en el campo
  // (en un iPhone, tocar una barra no lo quita de ahí).
  useEffect(() => {
    const otroDia = fechaDelCampo.current !== fecha;
    fechaDelCampo.current = fecha;
    if (otroDia || !editado.current) setTexto(textoGuardado(guardados));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- textoGuardado solo depende de idioma, que ya está
  }, [guardados, idioma, fecha]);
  if (!cuerpo.diario) return null;

  const leer = (s) => { const d = String(s).replace(/\D/g, ""); return d === "" ? null : Math.min(PASOS_MAX, Number(d)); };
  // Guarda en el día que se corrige y deja en el campo lo que queda guardado. Si no se ha podido (la app bloqueada, un fallo
  // del código), el campo vuelve a lo de antes: no se queda un número que no está en ninguna parte (revisión de S1b, S4).
  const guardar = (n) => {
    editado.current = false;
    const r = cuerpo.apuntarPasos(n, fecha);
    setTexto(textoGuardado(r === "aplicada" || r === "hecha" ? n : guardados));
  };
  const guardarLoEscrito = () => { if (editado.current) guardar(leer(texto)); };
  const sumar = (k) => {
    const actual = leer(texto);
    if (actual === null && k < 0) return; // vacío sigue vacío: no se inventa un 0
    guardar(Math.min(PASOS_MAX, Math.max(0, (actual || 0) + k)));
  };
  // Lo que estuviera a medio escribir es del día que se corregía, y se guarda en ese antes de pasar al otro.
  const elegirDia = (f) => {
    if (f === fecha) return;
    guardarLoEscrito();
    setFecha(f);
  };
  const deEseDia = (f) => fechaDia(f + "T12:00:00", idioma);
  const titulo = fecha === hoy ? t(idioma, "cuerpo.pasos.titulo") : t(idioma, "cuerpo.pasos.delDia", { fecha: deEseDia(fecha) });
  const semana = cuerpo.ultimosDias(7, hoy);
  const dias = DIAS_CORTOS[idioma] || DIAS_CORTOS.es;
  const boton = { border: "none", background: "var(--paper)", borderRadius: 10, minWidth: 64, height: 44, fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: 700, color: "var(--green-dark)" };

  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, padding: "14px 16px", maxWidth: 480, marginTop: 14 }}>
      <h3 style={{ margin: "0 0 2px", fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 18, color: "var(--green-dark)" }}>{titulo}</h3>
      {fecha !== hoy && (
        <button onClick={() => elegirDia(hoy)} style={{ background: "none", border: "none", padding: 0, fontFamily: FUENTE_TEXTO, fontSize: 12, fontWeight: 700, color: "var(--green-dark)", minHeight: 32 }}>
          {t(idioma, "cuerpo.pasos.volverHoy")}
        </button>
      )}
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--ink-soft)", lineHeight: 1.45 }}>{t(idioma, "cuerpo.pasos.ayuda")}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 10 }}>
        <button onClick={() => sumar(-1000)} aria-label={t(idioma, "cuerpo.pasos.menos")} style={boton}>−1000</button>
        <input
          inputMode="numeric" value={texto} placeholder={t(idioma, "cuerpo.pasos.vacio")}
          onChange={(e) => { editado.current = true; setTexto(e.target.value); }}
          onFocus={() => { editado.current = false; }}
          onBlur={() => {
            if (editado.current) guardarLoEscrito();
            else setTexto(textoGuardado(guardados));
          }}
          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
          aria-label={titulo}
          style={{ flex: 1, minWidth: 0, textAlign: "center", fontFamily: FUENTE_TITULOS, fontSize: 24, border: "1px solid var(--line)", borderRadius: 10, padding: "5px", background: "var(--card)", color: "var(--ink)", height: 44 }}
        />
        <button onClick={() => sumar(1000)} aria-label={t(idioma, "cuerpo.pasos.mas")} style={boton}>+1000</button>
      </div>
      <div role="group" aria-label={t(idioma, "cuerpo.pasos.semana")}
        style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, alignItems: "end", height: 84, marginTop: 10 }}>
        {semana.map((d) => {
          const dow = (new Date(d.fecha + "T12:00:00").getDay() + 6) % 7;
          const barra = altoDeBarra(d.pasos, ESCALA_BARRAS, 56);
          const activa = d.fecha === fecha;
          return (
            <button key={d.fecha} onClick={() => elegirDia(d.fecha)} aria-pressed={activa}
              aria-label={`${deEseDia(d.fecha)}: ${d.pasos === null ? t(idioma, "cuerpo.pasos.vacio") : formatoNumero(d.pasos, idioma, 0)}. ${t(idioma, "cuerpo.pasos.tocaCorregir")}`}
              style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: 3, height: "100%", background: activa ? "var(--green-soft)" : "none", border: "none", borderRadius: 8, padding: "2px 0", fontFamily: FUENTE_TEXTO, fontSize: 10, color: d.fecha === hoy ? "var(--ink)" : "var(--ink-soft)", fontWeight: d.fecha === hoy ? 700 : 400 }}>
              <div style={{ width: "70%", maxWidth: 26, height: barra ?? 4, borderRadius: "6px 6px 3px 3px", background: barra === null ? FONDO : "var(--green)" }} />
              <span>{dias[dow]}</span>
            </button>
          );
        })}
      </div>
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11, color: "var(--ink-soft)", marginTop: 6 }}>{t(idioma, "cuerpo.pasos.tocaBarra")}</div>
      <button
        onClick={() => navegar("cuerpo-constructor", { spec: { pregunta: "pesoPasos", forma: "relacion", huecos: { v1: "pasos", v2: "dPeso" }, periodo: "semana", vista: "a", tiempo: false } })}
        style={{ width: "100%", display: "flex", alignItems: "center", gap: 8, background: "var(--green-soft)", border: "none", borderRadius: 12, padding: "11px 12px", marginTop: 10, fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: 700, color: "var(--green-dark)", textAlign: "left", minHeight: 44 }}
      >
        <Link2 size={15} /> <span style={{ flex: 1 }}>{t(idioma, "cuerpo.pasos.cruzar")}</span> <ChevronRight size={15} />
      </button>
    </div>
  );
}
