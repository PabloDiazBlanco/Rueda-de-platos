// ---------- ui/menu/nevera-compra.jsx ----------
// La compra pegada en la nevera: una nota por carpeta, sujeta con un imán, en dos columnas (bocetos 29, 47 y 48 de
// local/ideas/menu-estetica/elegidos/). Cada cosa se marca tocando su línea entera, que es lo que se acierta andando por el súper con una mano: se tacha y
// baja al final de su nota; otra vez, vuelve. La carpeta acabada pasa a «Listas», abajo, que se abre para desmarcar algo.
//
// Con la letra grande, o en una pantalla muy estrecha, las notas van rectas y en una sola columna: en media nevera los nombres se partirían letra a letra.
// La nevera es un dibujo, así que sus colores son los de la cocina (ui/despensa/tema.js) y no los de la app.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown, ChevronRight, Plus } from "lucide-react";
import { partirNombre, repartirNotas, separarAcabadas } from "compra-notas";
import { t } from "i18n";
import { useRecordado } from "../comun/recordado.js";
import { IconoAlimento } from "../despensa/dibujos.jsx";
import { temaNevera } from "../despensa/tema.js";
import { FUENTE_TEXTO, FUENTE_TITULOS, SOLO_LECTOR } from "../estilos.js";

// La fruta que sujeta cada nota y lo torcida que está. Van con su carpeta y no con su sitio: al irse una a «Listas», las demás no cambian de cara.
const IMANES = ["f_tomate", "f_fresas", "f_platano", "f_naranja", "f_pera", "f_manzana", "f_uvas", "f_pimiento", "f_cebolla"];
const GIROS = [-1.1, 1, 0.8, -0.9];
const ANCHO_DOS_COLUMNAS = 290;

// Cuántas columnas caben, contando lo grande que tenga puesta la letra el móvil: la misma nevera con la letra al doble es como una de la mitad. `testigo` es
// un texto que no se ve, de 100 px de alto con la letra normal.
function useColumnas() {
  const caja = useRef(null), testigo = useRef(null);
  const [columnas, setColumnas] = useState(2);
  useLayoutEffect(() => {
    const medir = () => setColumnas(caja.current.offsetWidth / (testigo.current.offsetHeight / 100 || 1) < ANCHO_DOS_COLUMNAS ? 1 : 2);
    medir();
    const vigia = new ResizeObserver(medir);
    vigia.observe(caja.current);
    vigia.observe(testigo.current);
    return () => vigia.disconnect();
  }, []);
  return { caja, testigo, columnas };
}

// Al marcar una línea, baja, y el navegador le quita el foco: quien va con el teclado volvería a empezar por arriba. Se le devuelve a la misma línea o, si su
// nota se ha ido a «Listas» y está cerrada, a «Listas».
function useFocoEnLaLinea(caja, notas) {
  const tocada = useRef(null);
  const comoEstan = notas.flatMap((n) => n.filas).map((f) => f.clave + (f.tachada ? "+" : "-")).join("|");
  useEffect(() => {
    const clave = tocada.current;
    tocada.current = null;
    if (!clave || (document.activeElement && document.activeElement !== document.body)) return;
    const linea = [...caja.current.querySelectorAll("[data-linea]")].find((e) => e.dataset.linea === clave);
    (linea || caja.current.querySelector("[data-listas]"))?.focus({ preventScroll: true });
  }, [caja, comoEstan]);
  return (fila) => { tocada.current = fila.clave; fila.alternar(); };
}

// `notas`: `[{ clave, titulo, filas: [{ clave, nombre, debajo, cantidad, tachada, falta, alternar }], fija }]` (notas-compra.js). Sin `alternar`, la línea no se
// toca. `onApuntar`: va a «Limpieza y casa», desde la nota `fija`.
export function NeveraCompra({ notas, onApuntar, idioma }) {
  const { caja, testigo, columnas } = useColumnas();
  const marcar = useFocoEnLaLinea(caja, notas);
  const tema = temaNevera();
  const vestidas = notas.map((n, i) => ({
    ...n, iman: IMANES[i % IMANES.length], papel: n.fija ? tema.notaCasa : tema.notas[i % tema.notas.length], giro: columnas === 1 ? 0 : GIROS[i % GIROS.length],
  }));
  const { enLaNevera, acabadas } = separarAcabadas(vestidas);
  return (
    <div ref={caja} style={{ position: "relative", boxSizing: "border-box", padding: "28px 7px 9px", border: `5px solid ${tema.cuerpoOscuro}`, borderRadius: "26px 26px 10px 10px", background: `linear-gradient(100deg, ${tema.cuerpoClaro}, ${tema.cuerpo})`, overflow: "hidden" }}>
      <span ref={testigo} aria-hidden="true" style={{ position: "absolute", visibility: "hidden", fontSize: 100, lineHeight: 1 }}>{"\u00a0"}</span>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 11 }}>
        {repartirNotas(enLaNevera, columnas).map((columna, i) => (
          <div key={i} style={{ flex: "1 1 0", minWidth: 0, paddingTop: i ? 14 : 0 }}>
            {columna.map((nota) => <Nota key={nota.clave} nota={nota} marcar={marcar} onApuntar={onApuntar} tema={tema} idioma={idioma} />)}
          </div>
        ))}
      </div>
      {acabadas.length > 0 && <Listas notas={acabadas} marcar={marcar} tema={tema} idioma={idioma} />}
    </div>
  );
}

function Nota({ nota, marcar, onApuntar, tema, idioma }) {
  return (
    <section style={{ position: "relative", marginBottom: 23, padding: "19px 10px 8px", borderRadius: 3, background: nota.papel, boxShadow: `0 5px 10px ${tema.sombraNota}`, transform: nota.giro ? `rotate(${nota.giro}deg)` : undefined }}>
      <span aria-hidden="true" style={{ position: "absolute", top: -14, left: "50%", transform: "translateX(-50%)" }}>
        {nota.fija ? <Esponja tema={tema} /> : <IconoAlimento dibujo={nota.iman} tamano={32} />}
      </span>
      <TituloDeNota>{nota.titulo}</TituloDeNota>
      {nota.filas.map((fila, i) => <Linea key={fila.clave} fila={fila} raya={i > 0} marcar={marcar} tema={tema} idioma={idioma} />)}
      {nota.fija && (
        <button type="button" onClick={onApuntar} style={{ ...LINEA, width: "100%", justifyContent: "flex-start", columnGap: 5, border: "none", background: "none", fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: 700, color: "var(--green-dark)", borderTop: nota.filas.length ? `1px solid ${tema.rayaNota}` : "none" }}>
          <Plus size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>{t(idioma, "compra.apuntar")}<span style={SOLO_LECTOR}> · {nota.titulo}</span></span>
        </button>
      )}
    </section>
  );
}

const TituloDeNota = ({ children }) => (
  <h3 style={{ margin: "0 0 2px", fontFamily: FUENTE_TITULOS, fontStyle: "italic", fontWeight: 400, fontSize: 18, lineHeight: 1.2, color: "var(--green-dark)", overflowWrap: "anywhere" }}>{children}</h3>
);

const LINEA = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0 8px", minHeight: 44, padding: "4px 0", textAlign: "left" };

// Si el nombre y su cantidad no caben en media nevera sin partir una palabra («Hamburguesa»), la cantidad baja al renglón siguiente.
function Linea({ fila, raya, marcar, tema, idioma }) {
  const { nombre, debajo, cantidad, tachada, falta, alternar } = fila;
  const { principal, resto } = partirNombre(nombre);
  const estilo = { ...LINEA, flexWrap: "wrap", borderTop: raya ? `1px solid ${tema.rayaNota}` : "none", color: tachada ? "var(--ink-soft)" : "var(--ink)" };
  const dentro = (
    <>
      <span style={{ flex: "1 1 0", minWidth: "min-content", maxWidth: "100%", overflowWrap: "break-word", fontFamily: FUENTE_TITULOS, fontSize: 15, lineHeight: 1.25 }}>
        <span style={tachada ? { textDecoration: "line-through", textDecorationThickness: 2, textDecorationColor: "var(--green)" } : undefined}>{principal}</span>
        {resto && <span style={{ display: "block", ...PEQUENO }}> {resto}</span>}
        {debajo && <span style={{ display: "block", ...PEQUENO }}> {debajo}</span>}
        {falta && <span style={{ display: "block", ...PEQUENO, fontSize: 12, fontWeight: 700, color: tema.tintaNota }}> {t(idioma, "compra.aunFaltan", { n: falta })}</span>}
      </span>
      {cantidad && <span style={{ marginLeft: "auto", fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: 700 }}>{cantidad}</span>}
    </>
  );
  if (!alternar) return <div style={estilo}>{dentro}</div>;
  return (
    <button type="button" role="checkbox" aria-checked={tachada} data-linea={fila.clave} onClick={() => marcar(fila)} style={{ ...estilo, width: "100%", borderWidth: raya ? "1px 0 0" : 0, background: "none", cursor: "pointer" }}>
      {dentro}
    </button>
  );
}
const PEQUENO = { fontFamily: FUENTE_TEXTO, fontSize: 11, lineHeight: 1.3, color: "var(--ink-soft)" };

// Las carpetas acabadas, en una sola tarjeta: cerrada, solo sus nombres; abierta, lo comprado de cada una, que se puede desmarcar.
function Listas({ notas, marcar, tema, idioma }) {
  const [abierta, setAbierta] = useRecordado("verListas", false);
  const Flecha = abierta ? ChevronDown : ChevronRight;
  return (
    <div style={{ borderRadius: 4, background: "var(--card)", boxShadow: `0 5px 10px ${tema.sombraNota}` }}>
      <button type="button" data-listas="" aria-expanded={abierta} onClick={() => setAbierta((v) => !v)} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 54, padding: "9px 12px", border: "none", background: "none", textAlign: "left", fontFamily: FUENTE_TEXTO, cursor: "pointer" }}>
        <span aria-hidden="true" style={{ display: "grid", placeItems: "center", flexShrink: 0, width: 26, height: 26, borderRadius: "50%", background: "var(--green)", color: "var(--card)" }}><Check size={15} strokeWidth={3} /></span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 13, fontWeight: 700, color: "var(--ink)" }}>{t(idioma, "compra.listas")}</span>{" "}
          <span style={{ display: "block", fontSize: 13, lineHeight: 1.35, color: "var(--ink-soft)" }}>{notas.map((n) => n.titulo).join(" · ")}</span>
        </span>
        <Flecha size={16} color="var(--ink-soft)" aria-hidden="true" style={{ flexShrink: 0 }} />
      </button>
      {abierta && (
        <div style={{ padding: "0 12px 8px" }}>
          {notas.map((nota) => (
            <section key={nota.clave} style={{ paddingTop: 8 }}>
              <TituloDeNota>{nota.titulo}</TituloDeNota>
              {nota.filas.map((fila, i) => <Linea key={fila.clave} fila={fila} raya={i > 0} marcar={marcar} tema={tema} idioma={idioma} />)}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

// El imán de «Limpieza y casa».
function Esponja({ tema }) {
  return (
    <svg width="34" height="26" viewBox="0 0 34 26" style={{ display: "block" }}>
      <rect x="2" y="8" width="30" height="15" rx="3" fill={tema.esponja} />
      <rect x="2" y="3" width="30" height="9" rx="3" fill={tema.estropajo} />
      <circle cx="9" cy="17" r="1.6" fill={tema.esponjaPoro} /><circle cx="17" cy="19" r="1.4" fill={tema.esponjaPoro} /><circle cx="25" cy="16" r="1.7" fill={tema.esponjaPoro} />
    </svg>
  );
}
