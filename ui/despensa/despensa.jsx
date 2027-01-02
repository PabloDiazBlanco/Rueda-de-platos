// ---------- ui/despensa/despensa.jsx ----------
// Pantalla «¿Qué tengo?»: lo que hay en casa, por zonas (despensa, nevera y congelador), con gramos
// aproximados o, para verdura y fruta, solo "tengo / se acabó". Tiene dos vistas del mismo contenido,
// y las dos leen el mismo hook, useDespensa:
// - Dibujo (Fase B): la nevera retro y el estante, que se abren al tocarlos (ui/despensa/cocina.jsx).
// - Lista (Fase A): las tres zonas con cada cosa editable en su fila (ui/despensa/lista.jsx), más
//   rápida para cambiar muchas cosas seguidas.
// En la puerta de la nevera hay una nota con lo que queda por comprar, que lleva a la compra.
// Se añade buscando en el propio catálogo de alimentos (ui/despensa/anadir.jsx), porque la despensa
// solo puede compararse con el menú por alimento. Arriba, un aviso de lo que se está acabando
// (alertasStock, logica/despensa.js), que se puede cerrar hasta el día siguiente.
import React, { useState } from "react";
import { Plus, ChevronDown, AlertTriangle, X } from "lucide-react";
import { t } from "i18n";
import { ZONAS } from "despensa";
import { fechaISO } from "peso";
import { FUENTE_TEXTO } from "../estilos.js";
import { FilaElegible, Grupo } from "../comun/filas.jsx";
import { HojaInferior } from "../comun/hoja.jsx";
import { useFaltanPorComprar } from "../menu/notas-compra.js";
import { VistaDibujo } from "./cocina.jsx";
import { VistaLista } from "./lista.jsx";
import { AnadirAlimentoModal } from "./anadir.jsx";
import { temaNevera, TEMA_NEVERA_POR_DEFECTO } from "./tema.js";
import { nombreCorto } from "./piezas.jsx";

// La vista elegida se recuerda en este dispositivo (como el idioma antes de iniciar sesión): es una
// comodidad de cada pantalla, no un dato de la cuenta. Si el navegador no deja guardar, se empieza
// siempre por el dibujo.
const CLAVE_VISTA = "fooddraft:vista-despensa";
function leerVista() {
  try {
    return localStorage.getItem(CLAVE_VISTA) === "lista" ? "lista" : "dibujo";
  } catch (e) {
    return "dibujo";
  }
}
function guardarVista(vista) {
  try {
    localStorage.setItem(CLAVE_VISTA, vista);
  } catch (e) {
    // sin almacenamiento local: la elección solo dura mientras la pantalla está abierta
  }
}

// El aviso de «queda poco» se cierra hasta el día siguiente (mismo criterio que el recordatorio de
// pesaje): sale cada vez que se entra, pero si ya lo has visto hoy y lo cierras, no insiste más. Se
// recuerda en este dispositivo, como la vista elegida.
const CLAVE_AVISO_CERRADO = "fooddraft:aviso-stock-cerrado";
function avisoCerradoHoy() {
  try {
    return localStorage.getItem(CLAVE_AVISO_CERRADO) === fechaISO(new Date());
  } catch (e) {
    return false;
  }
}

function AvisoStock({ alertas, idioma }) {
  const [cerrado, setCerrado] = useState(avisoCerradoHoy);
  if (!alertas.length || cerrado) return null;
  const MAX = 4;
  const nombres = alertas.slice(0, MAX).map((a) => nombreCorto(a.nombre)).join(", ");
  const resto = alertas.length > MAX ? t(idioma, "despensa.stock.yMas", { n: alertas.length - MAX }) : "";
  function cerrar() {
    setCerrado(true);
    try {
      localStorage.setItem(CLAVE_AVISO_CERRADO, fechaISO(new Date()));
    } catch (e) {
      // sin almacenamiento local: solo se cierra mientras la pantalla está abierta
    }
  }
  return (
    <div
      role="status"
      style={{
        display: "flex", alignItems: "flex-start", gap: 9, marginBottom: 14, padding: "10px 10px 10px 12px",
        background: "var(--rust-soft)", borderRadius: 10, fontFamily: FUENTE_TEXTO,
      }}
    >
      <AlertTriangle size={16} color="var(--rust)" style={{ flexShrink: 0, marginTop: 1 }} />
      <span style={{ flex: 1, fontSize: 12.5, color: "var(--ink)", lineHeight: 1.45 }}>
        <strong style={{ color: "var(--rust)" }}>{t(idioma, "despensa.stock.titulo")}</strong> {nombres}{resto}
      </span>
      <button
        onClick={cerrar}
        aria-label={t(idioma, "common.cerrar")}
        style={{ background: "none", border: "none", padding: 2, cursor: "pointer", display: "flex", flexShrink: 0 }}
      >
        <X size={15} color="var(--ink-soft)" />
      </button>
    </div>
  );
}

const PASTILLA = {
  display: "flex", alignItems: "center", gap: 6, minHeight: 44, padding: "0 15px", border: "none", borderRadius: 22, fontFamily: FUENTE_TEXTO, fontSize: 13.5,
  fontWeight: 700, cursor: "pointer",
};
const VISTAS = { dibujo: "despensa.vista.dibujo", lista: "despensa.vista.lista" };

// Cómo se ve: el botón dice la vista puesta y abre las dos. Se cambia poco, así que no ocupa más.
function ElegirVista({ vista, onElegir, idioma }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setAbierta(true)} style={{ ...PASTILLA, background: "var(--card)", color: "var(--green-dark)" }}>
        {t(idioma, VISTAS[vista])} <ChevronDown size={16} aria-hidden="true" />
      </button>
      {abierta && (
        <HojaInferior titulo={t(idioma, "despensa.vista.cual")} onCerrar={() => setAbierta(false)} idioma={idioma}>
          <Grupo sinCaja>
            {Object.keys(VISTAS).map((v) => (
              <FilaElegible key={v} titulo={t(idioma, VISTAS[v])} elegida={v === vista} onClick={() => { setAbierta(false); onElegir(v); }} />
            ))}
          </Grupo>
        </HojaInferior>
      )}
    </>
  );
}

// `menus`: lo que dan los dos useMenu, `{ menuCompleto, menuSimple }`, para la nota de la nevera: cuánto queda por comprar.
export function DespensaView({ data, despensa, menus, idioma, onIrACocinar, onIrALaCompra }) {
  const faltan = useFaltanPorComprar({ data, despensa, ...menus, idioma });
  const [vista, setVista] = useState(leerVista);
  const [anadiendo, setAnadiendo] = useState(false);
  const total = ZONAS.reduce((s, z) => s + despensa.porZona[z].length, 0);
  // Un solo estilo por ahora (el retro); el día que haya selector, la clave elegida vendría del perfil.
  const tema = temaNevera(TEMA_NEVERA_POR_DEFECTO);

  function cambiarVista(v) {
    setVista(v);
    guardarVista(v);
  }

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        <ElegirVista vista={vista} onElegir={cambiarVista} idioma={idioma} />
        <button type="button" onClick={() => setAnadiendo(true)} aria-label={t(idioma, "despensa.anadir")} style={{ ...PASTILLA, background: "var(--green)", color: "#fff" }}>
          <Plus size={16} aria-hidden="true" /> {t(idioma, "despensa.anadirBoton")}
        </button>
      </div>

      <AvisoStock alertas={despensa.alertas} idioma={idioma} />

      {total === 0 && (
        <div
          style={{
            border: "1.5px dashed var(--line)", borderRadius: 12, padding: vista === "lista" ? "28px 20px" : "14px 16px", textAlign: "center",
            color: "var(--ink-soft)", fontFamily: FUENTE_TEXTO, fontSize: 13, lineHeight: 1.5, marginBottom: 14,
          }}
        >
          {t(idioma, "despensa.vacia")}
        </div>
      )}

      {vista === "dibujo" ? (
        <VistaDibujo data={data} despensa={despensa} tema={tema} idioma={idioma} faltan={faltan} onIrACocinar={onIrACocinar} onIrALaCompra={onIrALaCompra} />
      ) : (
        <VistaLista data={data} despensa={despensa} idioma={idioma} />
      )}

      {anadiendo && <AnadirAlimentoModal data={data} despensa={despensa} onClose={() => setAnadiendo(false)} idioma={idioma} />}
    </>
  );
}
