// ---------- ui/menu/no-la-hice.jsx ----------
// «No la hice», en el detalle de una comida del Menú completo: un enlace discreto debajo de «Hecha» y «Cambié algo» que, al
// tocarlo, pide una de dos respuestas. Son dos porque dicen cosas distintas de lo comido: «No comí» son 0 kcal y el día se puede
// sumar; con «Comí otra cosa» no se sabe cuánto fue y el día se queda sin juzgar (logica/comida-real.js, `macrosDe`). Una comida
// sin marcar, en cambio, no dice ni que se saltara: pudo olvidarse apuntarla.
//
// Vale para hoy y para ayer (que no se cenó se sabe al acabar el día), y el día sale de la comida abierta, sin elegirlo
// (`fechaDeNoHecha`): por eso el recuadro dice siempre qué se está marcando, «Cena del lunes (ayer) · Semana 1». Si no se sabe qué
// comida del menú era (`semana` null; huecoDeNoHecha), dice por qué (`motivo`) en vez de la semana. Con una respuesta puesta el
// recuadro sale ya abierto, y tocarla otra vez la quita. Aquí solo se pinta: qué se guarda lo decide MenuView.
import React, { useEffect, useRef, useState } from "react";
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

export function NoLaHice({ mealType, dia, semana: semanaAbierta, motivo, esHoy, conCambieAlgo, registro, onResponder, idioma }) {
  const [abierto, setAbierto] = useState(false);
  const respuesta = respuestaDe(registro);
  // Con una respuesta puesta, la semana es la que se guardó: puede estar abierta la misma comida de la otra semana.
  const semana = respuesta ? registro.semana : semanaAbierta;
  // El enlace es lo último del detalle: en un móvil bajo, al tocarlo, las respuestas quedarían por debajo de lo que se ve. Y como el
  // enlace desaparece, el foco pasa al recuadro: sin eso, con teclado o lector de pantalla se perdería al principio de la página.
  const recuadro = useRef(null);
  useEffect(() => {
    if (!abierto || !recuadro.current) return;
    recuadro.current.focus({ preventScroll: true });
    recuadro.current.scrollIntoView({ block: "nearest" });
  }, [abierto]);

  if (!abierto && !respuesta) {
    return (
      <div style={{ textAlign: "center", marginTop: 4 }}>
        <button
          onClick={() => setAbierto(true)}
          style={{
            background: "none", border: "none", padding: "10px 14px", cursor: "pointer",
            fontFamily: FUENTE_TEXTO, fontSize: 12, fontWeight: 600, color: "var(--ink-soft)", textDecoration: "underline",
          }}
        >
          {t(idioma, "noHecha.boton")}
        </button>
      </div>
    );
  }

  const nombre = titulo(idioma, { mealType, dia, semana, esHoy });
  const boton = (valor, texto) => {
    const puesta = respuesta === valor;
    return (
      <button
        key={valor}
        onClick={() => {
          onResponder(puesta ? null : valor);
          setAbierto(false);
        }}
        aria-pressed={puesta}
        style={{
          flex: "1 1 120px", fontFamily: FUENTE_TEXTO, fontSize: 12.5, fontWeight: 700, padding: "10px 12px", minHeight: 40,
          borderRadius: 9, cursor: "pointer", border: `1px solid ${puesta ? "var(--green-dark)" : "var(--line)"}`,
          background: puesta ? "var(--green-dark)" : "var(--card)", color: puesta ? "#fff" : "var(--ink)",
        }}
      >
        {texto}
      </button>
    );
  };

  return (
    <div ref={recuadro} tabIndex={-1} role="group" aria-label={nombre} style={{ marginTop: 12, padding: "11px 12px", borderRadius: 10, border: "1px solid var(--line)", fontFamily: FUENTE_TEXTO }}>
      <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink)", marginBottom: 8 }}>{nombre}</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {boton(NO_COMI, t(idioma, "noHecha.noComi"))}
        {boton(OTRA_COSA, t(idioma, "noHecha.otraCosa"))}
      </div>
      {ayudas(idioma, { registro, respuesta, motivo, conCambieAlgo }).map((texto) => (
        <div key={texto} style={{ fontSize: 11, color: "var(--ink-soft)", marginTop: 8, lineHeight: 1.45 }}>{texto}</div>
      ))}
    </div>
  );
}
