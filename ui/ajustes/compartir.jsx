// ---------- ui/ajustes/compartir.jsx ----------
// Ayuda (escribirnos un correo) y, desde ella, Compartir la app.
import React, { useState } from "react";
import { AlertCircle, Link2, Share2, Mail, Lightbulb, Globe, Lock, Dumbbell, Search, Star } from "lucide-react";
import { t } from "i18n";
import { Circulo, FilaEntra, Grupo } from "../comun/filas.jsx";
import { FUENTE_TEXTO, FUENTE_MONO } from "../estilos.js";
import { CIRCULO } from "./tema.js";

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
const CORREO = "draftedfood@gmail.com";
const VERDE = { fondo: "var(--green-soft)", color: "var(--green-dark)" };
const MOSTAZA = { fondo: "var(--mustard-soft)", color: "var(--mustard-dark)" };
// En una función: así lo de tema.js no se usa al cargarse este archivo.
const categorias = () => [
  { key: "bug", icono: AlertCircle, fondo: "var(--rust-soft)", color: "var(--rust)" },
  { key: "idea", icono: Lightbulb, ...MOSTAZA },
  { key: "traduccion", icono: Globe, fondo: "var(--olive-soft)", color: "var(--olive)" },
  { key: "ejercicio", icono: Dumbbell, ...VERDE, cuerpo: "feedback.ejercicio.cuerpoGeneral" },
  { key: "premium", icono: Star, ...MOSTAZA },
  { key: "privacidad", icono: Lock, ...CIRCULO.candado },
  { key: "otro", icono: Mail, ...CIRCULO.neutro },
];

const ConIcono = ({ de: Icono, fondo, color }) => <Circulo fondo={fondo} color={color}><Icono size={21} /></Circulo>;

// `ejercicio` (opcional): { id, nombre } cuando se llega desde la ficha de un ejercicio («¿Datos erróneos
// o que faltan?»). Entonces sale arriba del todo una fila que abre el correo con el ejercicio, su id y
// el idioma ya escritos, para no tener que preguntar «¿cuál?». No abre el correo sola: lo decide el usuario.
//
// `onBuscar(clic)`: abre el buscador de apps, para quien no puede deslizar el dedo o no sabe que se puede. El gesto lo cuenta la explicación de esta
// pantalla (`explicacion.ayudaBuscar`), y en ningún otro sitio.
export function FeedbackView({ idioma, ejercicio, onBuscar, onCompartir }) {
  function abrirCorreo(key, claveCuerpo, vars) {
    const asunto = encodeURIComponent(t(idioma, `feedback.${key}.asunto`));
    const cuerpo = encodeURIComponent(t(idioma, claveCuerpo || `feedback.${key}.cuerpo`, vars));
    window.location.href = `mailto:${CORREO}?subject=${asunto}&body=${cuerpo}`;
  }

  return (
    <div style={{ maxWidth: 480 }}>
      {ejercicio && (
        <Grupo>
          <FilaEntra
            destacada icono={<ConIcono de={Dumbbell} {...VERDE} />} titulo={t(idioma, "feedback.ejercicioSobre", { nombre: ejercicio.nombre })} ayuda={t(idioma, "feedback.ejercicioSobre.desc")}
            onClick={() => abrirCorreo("ejercicio", "feedback.ejercicio.cuerpo", { nombre: ejercicio.nombre, id: ejercicio.id, idioma })}
          />
        </Grupo>
      )}
      <Grupo>
        <FilaEntra destacada icono={<ConIcono de={Search} {...VERDE} />} titulo={t(idioma, "feedback.buscar")} ayuda={t(idioma, "feedback.buscar.desc")} onClick={onBuscar} />
      </Grupo>
      <Grupo rotulo={t(idioma, "feedback.escribenos")}>
        {categorias().map(({ key, icono, fondo, color, cuerpo }) => (
          <FilaEntra key={key} destacada icono={<ConIcono de={icono} fondo={fondo} color={color} />} titulo={t(idioma, `feedback.${key}`)} onClick={() => abrirCorreo(key, cuerpo)} />
        ))}
      </Grupo>
      <p style={{ margin: "-4px 0 18px", textAlign: "center", fontFamily: FUENTE_TEXTO, fontSize: 13, lineHeight: 1.45, color: "var(--ink-soft)" }}>
        {t(idioma, "feedback.correoVisible")} <b style={{ display: "block", color: "var(--ink)", overflowWrap: "anywhere" }}>{CORREO}</b>
      </p>
      <Grupo>
        <FilaEntra destacada icono={<ConIcono de={Share2} {...VERDE} />} titulo={t(idioma, "pantalla.compartir")} ayuda={t(idioma, "pantalla.compartir.desc")} onClick={onCompartir} />
      </Grupo>
    </div>
  );
}
