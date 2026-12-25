// ---------- ui/comun/aviso-motor.jsx ----------
// El aviso discreto de D-R4-2 (R4, subtarea S1b; diseño en local/auditoria-2026-11/13-r4-diseno-sincronizacion.md, §5.1
// y §8): un cambio que se ha descartado porque lo que editaba **ya no existe** (un plato que el otro aparato ha borrado,
// un hueco de un menú que el otro ha regenerado). Pablo eligió la opción b: se descarta (como editar un mensaje borrado
// en WhatsApp) y sale un aviso pequeño que se va solo, para que no parezca que la app ha perdido el cambio sin más.
//
// Lo manda el motor de sincronización (logica/sincro-motor.js, `alAviso`) como el evento `fooddraft:motor` con
// `tipo: "descartada"` (auth-bootstrap.jsx lo reenvía), tanto si lo descarta el servidor como si lo descarta este
// aparato al hacerlo. Una respuesta perdida que se repite **no** llega aquí: sale «hecha», en silencio (R3-M4). Los
// días del período se descartan por otro motivo, y lo dicen con su propio texto (`textoDe`, abajo).
//
// Va abajo, encima de la barra, y no tapa nada que se pueda tocar (`pointer-events: none`). Sin animación: aparece y se
// va, así que no necesita versión para «reducir movimiento». `z-index` 60: por encima de los modales y de las capas a
// pantalla completa (la sesión de entreno), porque puede llegar con cualquiera abierta (documentacion/navegacion.md).
import React, { useState, useEffect } from "react";
import { Info } from "lucide-react";
import { t } from "i18n";
import { OPERACIONES_PERIODO } from "periodo";
import { FUENTE_TEXTO } from "../estilos.js";

const DURACION_MS = 6000;

// Un día del período se descarta por otra cosa: el permiso se ha retirado en otro aparato (logica/periodo.js). Decir que «se había
// borrado lo que editabas» no explicaría nada.
const textoDe = (op) => (Object.hasOwn(OPERACIONES_PERIODO, op) ? "avisoMotor.periodoDescartado" : "avisoMotor.descartada");

export function AvisoMotor({ idioma }) {
  const [texto, setTexto] = useState(null); // la clave de lo que se dice, o null
  useEffect(() => {
    let temporizador = null;
    const alAviso = (e) => {
      if (!e || !e.detail || e.detail.tipo !== "descartada") return;
      setTexto(textoDe(e.detail.op));
      clearTimeout(temporizador);
      temporizador = setTimeout(() => setTexto(null), DURACION_MS);
    };
    window.addEventListener("fooddraft:motor", alAviso);
    return () => {
      window.removeEventListener("fooddraft:motor", alAviso);
      clearTimeout(temporizador);
    };
  }, []);
  if (!texto) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "fixed", left: 16, right: 16, bottom: 96, zIndex: 60, pointerEvents: "none",
        display: "flex", justifyContent: "center",
      }}
    >
      <div
        style={{
          display: "flex", alignItems: "flex-start", gap: 8, maxWidth: 440,
          background: "var(--ink)", color: "var(--card)", borderRadius: 12, padding: "10px 14px",
          fontFamily: FUENTE_TEXTO, fontSize: 13, lineHeight: 1.4, boxShadow: "0 4px 14px rgba(0,0,0,0.22)",
        }}
      >
        <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
        <span>{t(idioma, texto)}</span>
      </div>
    </div>
  );
}
