// ---------- ui/ajustes/filas.jsx ----------
// Lo que Ajustes les añade a las filas de toda la app (ui/comun/filas.jsx), que se reexportan aquí para sus apartados: el buscador.
//
// `ajuste`: la clave con la que el buscador encuentra esa fila (`AJUSTES`, ui/ajustes/indice.js). La fila que se ha buscado se trae a la vista,
// con el foco puesto, y se resalta un momento.
import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { CajaDeFila } from "../comun/filas.jsx";
import { useRecordado } from "../comun/recordado.js";
import { FUENTE_TEXTO } from "../estilos.js";

export {
  Circulo, Fila, FilaAccion, FilaDato, FilaElegible, FilaEntra, FilaInterruptor, FilaLista, FilaOpciones, FilaTexto, Grupo, Nota,
} from "../comun/filas.jsx";

const DURA_EL_RESALTADO = 2200;

// ---------- El apartado y la fila que se ha buscado ----------
const AjusteBuscado = createContext(null);

// Lo que envuelve a la portada y a cada apartado. `params.ajuste`: el que se ha tocado en el buscador. Solo se trae a la vista una vez: al volver
// atrás desde otra pantalla, esta queda por donde iba.
export function Apartado({ params, children }) {
  const [llevado, setLlevado] = useRecordado("ajusteLlevado", false);
  const [buscado] = useState(() => (!llevado && params && params.ajuste) || null);
  useEffect(() => { setLlevado(true); }, [setLlevado]);
  return (
    <AjusteBuscado.Provider value={buscado}>
      {/* El resalte de la fila buscada, que con «reducir movimiento» se apaga de golpe. */}
      <style>{`
        .fila-ajuste.buscada { background: var(--mustard-soft); }
        @media (prefers-reduced-motion: no-preference) {
          .fila-ajuste { transition: background-color 500ms; }
        }
      `}</style>
      <div style={{ maxWidth: 480, fontFamily: FUENTE_TEXTO, fontSize: 14.5, lineHeight: 1.35, color: "var(--ink)" }}>
        <CajaDeFila.Provider value={FilaBuscable}>{children}</CajaDeFila.Provider>
      </div>
    </AjusteBuscado.Provider>
  );
}

// Dónde se pone el foco: en lo que se toca de esa fila y, si hay varias opciones, en la elegida. En un campo de escribir no, porque en un móvil
// saldría el teclado encima: ahí, en la fila.
const quienRecibeElFoco = (fila) =>
  fila.querySelector('[aria-pressed="true"], [aria-checked="true"]') || fila.querySelector("button, a, select") || fila;

// La caja de cada fila dentro de Ajustes.
function FilaBuscable({ ajuste, children, style }) {
  const caja = useRef(null);
  const esLaBuscada = useContext(AjusteBuscado) === ajuste && !!ajuste;
  const [resaltada, setResaltada] = useState(esLaBuscada);
  useEffect(() => {
    if (!esLaBuscada) return undefined;
    // Después de que la pantalla nueva se coloque arriba del todo y su título coja el foco (useNavegacion y Header).
    const llevar = setTimeout(() => {
      caja.current.scrollIntoView({ block: "center" });
      quienRecibeElFoco(caja.current).focus({ preventScroll: true });
    });
    const apagar = setTimeout(() => setResaltada(false), DURA_EL_RESALTADO);
    return () => {
      clearTimeout(llevar);
      clearTimeout(apagar);
    };
  }, [esLaBuscada]);
  return (
    <div ref={caja} data-ajuste={ajuste} tabIndex={esLaBuscada ? -1 : undefined} className={resaltada ? "fila-ajuste buscada" : "fila-ajuste"} style={style}>
      {children}
    </div>
  );
}
