// ---------- ui/ajustes/compartir.jsx ----------
// Ayuda (escribirnos un correo) y, desde ella, Compartir la app.
import React, { useState } from "react";
import { Sparkles, AlertCircle, Link2, Share2, Mail, Lightbulb, Globe, Lock, Dumbbell, Search } from "lucide-react";
import { t } from "i18n";
import { TarjetaFila } from "../comun/tarjetas.jsx";
import { FUENTE_TEXTO, FUENTE_MONO } from "../estilos.js";

// ---------- Compartir ----------
// FoodDraft no está en ninguna tienda de apps todavía (y aunque lo esté, tampoco se puede buscar
// por marca como Instagram) — la única forma de que alguien llegue es que le pasen el enlace.
// El botón de compartir usa la Web Share API nativa del navegador (navigator.share) — nada de
// librerías: abre el panel del propio sistema (WhatsApp, Telegram, correo...). No está disponible
// en todos los navegadores de escritorio, así que se detecta y, si no existe, sencillamente no se
// muestra el botón — el enlace copiable de arriba siempre funciona como alternativa universal.
export function CompartirView({ idioma }) {
  const [copiado, setCopiado] = useState(false);
  const url = typeof window !== "undefined" ? window.location.origin + window.location.pathname : "";
  const soportaCompartir = typeof navigator !== "undefined" && typeof navigator.share === "function";

  async function copiarEnlace() {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch (e) {
      // Sin permiso de portapapeles (poco común) — no pasa nada, el enlace sigue visible para copiarlo a mano.
    }
  }

  async function compartir() {
    try {
      await navigator.share({ title: "FoodDraft", text: t(idioma, "compartir.mensaje"), url });
    } catch (e) {
      // El usuario cerró el panel de compartir sin elegir nada, o el navegador lo canceló — no es un error que avisar.
    }
  }

  return (
    <>
      <div style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, padding: "18px 18px 20px", maxWidth: 480 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--paper)", border: "1px solid var(--line)", borderRadius: 8, padding: "10px 12px" }}>
          <Link2 size={15} color="var(--ink-soft)" style={{ flexShrink: 0 }} />
          <span style={{ flex: 1, fontFamily: FUENTE_MONO, fontSize: 12, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {url}
          </span>
          <button
            onClick={copiarEnlace}
            style={{ flexShrink: 0, background: "none", border: "none", cursor: "pointer", fontFamily: FUENTE_TEXTO, fontSize: 12, fontWeight: 700, color: "var(--green-dark)" }}
          >
            {copiado ? t(idioma, "compartir.copiado") : t(idioma, "compartir.copiar")}
          </button>
        </div>

        {soportaCompartir && (
          <button
            onClick={compartir}
            style={{
              width: "100%", marginTop: 14, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: 700,
              color: "#fff", background: "var(--green)", border: "none", borderRadius: 9, padding: "11px 18px", cursor: "pointer",
            }}
          >
            <Share2 size={16} /> {t(idioma, "compartir.compartirApps")}
          </button>
        )}
      </div>
    </>
  );
}

// ---------- Ayuda ----------
// Cada categoría abre el cliente de correo del propio dispositivo (mailto:) con el asunto ya
// puesto — deliberadamente así de simple: nada de backend, ni Cloud Function, ni servicio de envío
// de correo de terceros, coherente con que functions/ hoy solo tiene lo justo (Stripe y Gemini).
// El correo también se deja visible en texto plano por si el dispositivo no tiene cliente de correo
// configurado (raro en móvil, no tan raro en escritorio) y el enlace mailto: no hace nada.
const FEEDBACK_CATEGORIAS = [
  { key: "bug", icon: AlertCircle, color: "var(--rust)" },
  { key: "idea", icon: Lightbulb, color: "var(--mustard-dark)" },
  { key: "traduccion", icon: Globe, color: "var(--olive)" },
  { key: "premium", icon: Sparkles, color: "var(--coffee)" },
  { key: "privacidad", icon: Lock, color: "var(--green)" },
  { key: "ejercicio", icon: Dumbbell, color: "var(--green-dark)", cuerpo: "feedback.ejercicio.cuerpoGeneral" },
  { key: "otro", icon: Mail, color: "var(--ink-soft)" },
];

// `ejercicio` (opcional): { id, nombre } cuando se llega desde la ficha de un ejercicio («¿Datos erróneos
// o que faltan?»). Entonces sale arriba una tarjeta destacada que abre el correo con el ejercicio, su id y
// el idioma ya escritos, para no tener que preguntar «¿cuál?». No abre el correo sola: lo decide el usuario.
//
// `onBuscar(clic)`: abre el buscador de apps. Este es el único sitio donde se cuenta que existe, y desde donde lo abre quien no puede deslizar el dedo.
export function FeedbackView({ idioma, ejercicio, onBuscar, onCompartir }) {
  function abrirCorreo(key, claveCuerpo, vars) {
    const asunto = encodeURIComponent(t(idioma, `feedback.${key}.asunto`));
    const cuerpo = encodeURIComponent(t(idioma, claveCuerpo || `feedback.${key}.cuerpo`, vars));
    window.location.href = `mailto:draftedfood@gmail.com?subject=${asunto}&body=${cuerpo}`;
  }

  return (
    <>
      {ejercicio && (
        <button
          onClick={() => abrirCorreo("ejercicio", "feedback.ejercicio.cuerpo", { nombre: ejercicio.nombre, id: ejercicio.id, idioma })}
          style={{
            display: "flex", alignItems: "center", gap: 12, textAlign: "left", width: "100%", maxWidth: 480, marginBottom: 14,
            background: "var(--green-soft)", border: "1.5px solid var(--green)", borderRadius: 10, padding: "14px", cursor: "pointer",
          }}
        >
          <Dumbbell size={20} color="var(--green-dark)" style={{ flexShrink: 0 }} />
          <span>
            <span style={{ display: "block", fontFamily: FUENTE_TEXTO, fontSize: 14, fontWeight: 700, color: "var(--green-dark)" }}>
              {t(idioma, "feedback.ejercicioSobre", { nombre: ejercicio.nombre })}
            </span>
            <span style={{ display: "block", fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--ink-soft)", marginTop: 2 }}>
              {t(idioma, "feedback.ejercicioSobre.desc")}
            </span>
          </span>
        </button>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 480 }}>
        {FEEDBACK_CATEGORIAS.map((cat) => {
          const Icon = cat.icon;
          return (
            <button
              key={cat.key}
              onClick={() => abrirCorreo(cat.key, cat.cuerpo)}
              style={{
                display: "flex", alignItems: "center", gap: 12, textAlign: "left", width: "100%",
                background: "var(--card)", border: "1px solid var(--line)", borderRadius: 10, padding: "13px 14px", cursor: "pointer",
              }}
            >
              <Icon size={19} color={cat.color} style={{ flexShrink: 0 }} />
              <span style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>
                {t(idioma, `feedback.${cat.key}`)}
              </span>
            </button>
          );
        })}
      </div>
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11.5, color: "var(--ink-soft)", margin: "14px 0 20px", maxWidth: 480 }}>
        {t(idioma, "feedback.correoVisible", { correo: "draftedfood@gmail.com" })}
      </div>
      <div style={{ maxWidth: 480 }}>
        <TarjetaFila icono={Search} titulo={t(idioma, "buscador.nombre")} detalle={t(idioma, "buscador.ayuda")} onClick={onBuscar} />
        <TarjetaFila icono={Share2} titulo={t(idioma, "pantalla.compartir")} detalle={t(idioma, "pantalla.compartir.desc")} onClick={onCompartir} />
      </div>
    </>
  );
}
