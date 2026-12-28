// ---------- ui/entreno/ajustes.jsx ----------
// Los ajustes de entreno (diseño, §4.9): los grupos de Ajustes › FitDraft (ui/ajustes/fitdraft.jsx).
// Cada gusto, un interruptor (principio 6): las reseñas muestran preferencias opuestas (precargar valores,
// columna de esfuerzo...), así que nada es obligatorio. Los entrenos se descargan con todo lo demás desde
// Ajustes → Privacidad («Descargar mis datos», con su tabla de series en CSV), y en ningún otro sitio.
import React, { useState } from "react";
import { t } from "i18n";
import { GIMNASIOS_HABITUALES } from "entreno-ejercicios";
import { Fila, FilaAccion, FilaInterruptor, FilaLista, FilaOpciones, Grupo, Nota } from "../ajustes/filas.jsx";
import { inputStyle } from "../comun/modal.jsx";
import { reloj } from "./comun.jsx";
import { ImportarEntrenos } from "./importar.jsx";

const DESCANSOS = [30, 45, 60, 75, 90, 105, 120, 150, 180, 240, 300];

export function AjustesDeEntreno({ entreno, idioma }) {
  const a = entreno.ajustes;
  const cambiar = (cambios) => entreno.cambiarAjustes(cambios);
  const descansos = DESCANSOS.map((d) => [d, reloj(d)]);
  return (
    <>
      <Grupo titulo={t(idioma, "entreno.ajustes.unidades")} pie={t(idioma, "entreno.ajustes.unidadesAyuda")}>
        <FilaOpciones ajuste="peso" titulo={t(idioma, "entreno.ajustes.peso")} opciones={[["kg", "kg"], ["lb", "lb"]]} valor={a.unidadPeso} onCambio={(v) => cambiar({ unidadPeso: v })} />
        <FilaOpciones ajuste="distancia" titulo={t(idioma, "entreno.ajustes.distancia")} opciones={[["km", "km"], ["mi", "mi"]]} valor={a.unidadDistancia} onCambio={(v) => cambiar({ unidadDistancia: v })} />
        <FilaOpciones
          ajuste="semana" titulo={t(idioma, "entreno.ajustes.inicioSemana")} valor={a.inicioSemana} onCambio={(v) => cambiar({ inicioSemana: v })}
          opciones={[[1, t(idioma, "entreno.ajustes.lunes")], [0, t(idioma, "entreno.ajustes.domingo")]]}
        />
      </Grupo>

      <Grupo titulo={t(idioma, "entreno.ajustes.registro")}>
        <FilaInterruptor ajuste="rellenar" titulo={t(idioma, "entreno.ajustes.precargar")} ayuda={t(idioma, "entreno.ajustes.precargarAyuda")} activo={a.precargar} onCambio={(v) => cambiar({ precargar: v })} />
        <FilaInterruptor ajuste="esfuerzo" titulo={t(idioma, "entreno.ajustes.esfuerzo")} ayuda={t(idioma, "entreno.ajustes.esfuerzoAyuda")} activo={a.mostrarEsfuerzo} onCambio={(v) => cambiar({ mostrarEsfuerzo: v })} />
      </Grupo>

      <Grupo titulo={t(idioma, "entreno.sesion.descanso")} pie={t(idioma, "entreno.ajustes.avisoAbierta")}>
        <FilaLista ajuste="entre-series" titulo={t(idioma, "entreno.ajustes.descansoNormal")} opciones={descansos} valor={a.descansoSeg} onCambio={(v) => cambiar({ descansoSeg: Number(v) })} />
        <FilaLista ajuste="tras-calentar" titulo={t(idioma, "entreno.ajustes.descansoCalentamiento")} opciones={descansos} valor={a.descansoCalentamientoSeg} onCambio={(v) => cambiar({ descansoCalentamientoSeg: Number(v) })} />
        <FilaInterruptor ajuste="sonido" titulo={t(idioma, "entreno.ajustes.sonido")} activo={a.sonido} onCambio={(v) => cambiar({ sonido: v })} />
        <FilaInterruptor ajuste="vibracion" titulo={t(idioma, "entreno.ajustes.vibracion")} ayuda={t(idioma, "entreno.ajustes.vibracionAyuda")} activo={a.vibracion} onCambio={(v) => cambiar({ vibracion: v })} />
        {/* FitDraft (26-oct-2026): el mini-mapa del descanso al acabar un ejercicio (ui/entreno/mini-mapa.jsx). */}
        <FilaInterruptor ajuste="paseo" titulo={t(idioma, "fitdraft.ajustes.paseo")} ayuda={t(idioma, "fitdraft.ajustes.paseoAyuda")} activo={a.paseoDescanso !== false} onCambio={(v) => cambiar({ paseoDescanso: v })} />
      </Grupo>

      <Grupo titulo={t(idioma, "entreno.ajustes.tusDatos")}>
        <GimnasioHabitual valor={a.gimnasio || ""} onCambio={(v) => cambiar({ gimnasio: v })} idioma={idioma} />
        {/* Importar de otra app (G10; hoy, Hevy o Lyfta, pero la interfaz no las nombra desde el 27-oct-2026). */}
        <ImportarEntrenos entreno={entreno} idioma={idioma} />
        <Recalcular entreno={entreno} idioma={idioma} />
      </Grupo>
    </>
  );
}

// G2: el gimnasio habitual, que sale ya puesto al terminar cada entreno.
function GimnasioHabitual({ valor, onCambio, idioma }) {
  return (
    <Fila ajuste="gimnasio" style={{ padding: "10px 14px 12px" }}>
      <label>
        <span style={{ display: "block", marginBottom: 7 }}>{t(idioma, "entreno.gimnasio.habitual")}</span>
        <input
          value={valor}
          onChange={(e) => onCambio(e.target.value)}
          list="gimnasios-ajustes"
          placeholder={t(idioma, "entreno.gimnasio.placeholder")}
          style={{ ...inputStyle, minHeight: 44, fontSize: 16, marginBottom: 6 }}
        />
      </label>
      <datalist id="gimnasios-ajustes">
        {GIMNASIOS_HABITUALES.map((g) => <option key={g} value={g} />)}
      </datalist>
      <Nota>{t(idioma, "entreno.gimnasio.ayuda")}</Nota>
    </Fila>
  );
}

function Recalcular({ entreno, idioma }) {
  const [estado, setEstado] = useState(null); // null | { textoKey, haciendo, error }
  async function recalcular() {
    setEstado({ textoKey: "entreno.ajustes.reconstruyendo", haciendo: true });
    try {
      await entreno.reconstruir();
      setEstado({ textoKey: "entreno.ajustes.reconstruido" });
    } catch (e) {
      setEstado({ textoKey: "entreno.ajustes.errorConexion", error: true });
    }
  }
  return (
    <FilaAccion ajuste="recalcular" titulo={t(idioma, "entreno.ajustes.reconstruir")} ayuda={t(idioma, "entreno.ajustes.reconstruirAyuda")} ocupada={!!estado && estado.haciendo} onClick={recalcular}>
      {estado && <Nota estado error={estado.error}>{t(idioma, estado.textoKey)}</Nota>}
    </FilaAccion>
  );
}
