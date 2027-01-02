// ---------- ui/menu/no-la-hice.jsx ----------
// «No la hice», en la hoja de una comida del Menú completo: un enlace discreto debajo de «Listo» (`EnlaceNoLaHice`) que, al
// tocarlo, pide una de dos respuestas en un recuadro (`NoLaHice`). Son dos porque dicen cosas distintas de lo comido: «No comí» son 0 kcal y el día se puede
// sumar; con «Comí otra cosa» no se sabe cuánto fue y el día se queda sin juzgar (logica/comida-real.js, `macrosDe`). Una comida
// sin marcar, en cambio, no dice ni que se saltara: pudo olvidarse apuntarla.
//
// Vale para hoy y para ayer (que no se cenó se sabe al acabar el día), y el día sale de la comida abierta, sin elegirlo
// (`fechaDeNoHecha`): por eso el recuadro dice siempre qué se está marcando, «Cena del lunes (ayer) · Semana 1». Si no se sabe qué
// comida del menú era (`semana` null; huecoDeNoHecha), dice por qué (`motivo`) en vez de la semana. Con una respuesta puesta el
// recuadro sale ya abierto, y tocarla otra vez la quita. Aquí solo se pinta: qué se guarda lo decide MenuView, y cuándo se abre y se cierra, la hoja.
import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { estaHecha, respuestaDe, NO_COMI, OTRA_COSA, SIN_FECHA, OTRO_DIA, PUESTO_DESPUES, GUARDADA_SIN_COMIDA } from "comida-real";
import { t } from "i18n";
import { FUENTE_TEXTO } from "../estilos.js";

// El nombre de la comida y su día. Cada idioma usa las palabras que le hacen falta, en mayúscula o a media frase.
function titulo(idioma, { mealType, dia, semana, esHoy }) {
  const comida = t(idioma, "mealType." + mealType);
  const nombreDia = t(idioma, "dia." + dia);
  const nombre = t(idioma, "noHecha.titulo", {
    comida, comidaMinuscula: comida.toLowerCase(), dia: nombreDia, diaMinuscula: nombreDia.toLowerCase(),
    cuando: t(idioma, esHoy ? "menu.dia.hoy" : "noHecha.ayer"),
  });
  return semana ? `${nombre} · ${t(idioma, "menu.semana", { n: semana })}` : nombre;
}

const TEXTO_DEL_MOTIVO = {
  [SIN_FECHA]: "noHecha.sinComida", [OTRO_DIA]: "noHecha.otroDia", [PUESTO_DESPUES]: "noHecha.puestoDespues", [GUARDADA_SIN_COMIDA]: "noHecha.guardadaSinComida",
};

// Las líneas de debajo de las respuestas. Si no se sabe qué comida del menú era, que el menú y la compra no se tocan. Con una puesta, cómo quitarla; sin ninguna, que ese día está hecha (y se cambiaría) y qué
// pierde «Comí otra cosa». Lo de «Cambié algo» solo se dice si está en la pantalla (`conCambieAlgo`): no basta con
// que sea hoy, porque con un menú que ha acabado o aún no ha empezado ninguna comida es la de hoy.
function ayudas(idioma, { registro, respuesta, motivo, conCambieAlgo }) {
  const sinComida = motivo ? [t(idioma, TEXTO_DEL_MOTIVO[motivo])] : [];
  if (respuesta) return [...sinComida, t(idioma, "noHecha.quitar")];
  const hecha = estaHecha(registro) ? [t(idioma, "noHecha.estaHecha")] : [];
  return [...hecha, t(idioma, conCambieAlgo ? "noHecha.avisoHoy" : "noHecha.avisoAyer"), ...sinComida];
}

// `enfocar`: se acaba de cerrar el recuadro, que es lo que tenía el foco.
export function EnlaceNoLaHice({ alAbrir, enfocar, idioma }) {
  const boton = useRef(null);
  useEffect(() => {
    if (enfocar) boton.current.focus({ preventScroll: true });
  }, [enfocar]);
  return (
    <div style={{ marginBottom: -8, textAlign: "center" }}>
      <button
        ref={boton} type="button" onClick={alAbrir}
        style={{ minHeight: 44, padding: "8px 16px", border: "none", background: "none", fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: 700, color: "var(--ink-soft)", textDecoration: "underline" }}
      >
        {t(idioma, "noHecha.boton")}
      </button>
    </div>
  );
}

// `onCerrar`: la ×, para quien lo ha abierto y se arrepiente; null con una respuesta puesta. `enfocar`: se acaba de abrir.
export function NoLaHice({ mealType, dia, semana: semanaAbierta, motivo, esHoy, conCambieAlgo, registro, onResponder, onCerrar, enfocar, idioma }) {
  const respuesta = respuestaDe(registro);
  // Con una respuesta puesta, la semana es la que se guardó: puede estar abierta la misma comida de la otra semana.
  const semana = respuesta ? registro.semana : semanaAbierta;
  // Es lo último de la hoja: en un móvil bajo, las respuestas quedarían por debajo de lo que se ve. Y como el enlace desaparece, el foco pasa al recuadro: sin eso,
  // con teclado o lector de pantalla se perdería al principio de la página.
  const recuadro = useRef(null);
  useEffect(() => {
    if (!enfocar) return;
    recuadro.current.focus({ preventScroll: true });
    recuadro.current.scrollIntoView({ block: "nearest" });
  }, [enfocar]);

  const nombre = titulo(idioma, { mealType, dia, semana, esHoy });
  const boton = (valor, texto) => {
    const puesta = respuesta === valor;
    return (
      <button
        key={valor} type="button" aria-pressed={puesta} onClick={() => onResponder(puesta ? null : valor)}
        style={{
          flex: "1 1 8em", minHeight: 46, padding: "9px 12px", border: "none", borderRadius: 14, fontFamily: FUENTE_TEXTO, fontSize: 14, fontWeight: 700,
          background: puesta ? "var(--green-dark)" : "var(--card)", color: puesta ? "#fff" : "var(--ink)",
        }}
      >
        {texto}
      </button>
    );
  };

  return (
    <div ref={recuadro} tabIndex={-1} role="group" aria-label={nombre} style={{ margin: "4px 0 10px", padding: "12px 13px", borderRadius: 16, background: "var(--paper)", fontFamily: FUENTE_TEXTO }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 10 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14.5, fontWeight: 700, color: "var(--ink)" }}>{t(idioma, "hojaComida.quePaso")}</div>
          <div style={{ marginTop: 2, fontSize: 12.5, lineHeight: 1.35, color: "var(--ink-soft)" }}>{nombre}</div>
        </div>
        {onCerrar && (
          <button type="button" onClick={onCerrar} aria-label={t(idioma, "common.cerrar")} style={{ display: "grid", placeItems: "center", flexShrink: 0, width: 44, height: 44, margin: "-10px -11px 0 0", padding: 0, border: "none", background: "none", color: "var(--ink-soft)" }}>
            <X size={17} aria-hidden="true" />
          </button>
        )}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {boton(NO_COMI, t(idioma, "noHecha.noComi"))}
        {boton(OTRA_COSA, t(idioma, "noHecha.otraCosa"))}
      </div>
      {ayudas(idioma, { registro, respuesta, motivo, conCambieAlgo }).map((texto) => (
        <div key={texto} style={{ marginTop: 9, fontSize: 12, lineHeight: 1.45, color: "var(--ink-soft)" }}>{texto}</div>
      ))}
    </div>
  );
}
