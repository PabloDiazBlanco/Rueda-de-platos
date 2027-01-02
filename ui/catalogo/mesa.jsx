// ---------- ui/catalogo/mesa.jsx ----------
// La entrada de la pestaña Platos: la mesa puesta (boceto 46). El plato, en tres partes, con las grasas al lado, y los platitos de lo que no va en él. Tocar
// una parte entra en ella (ui/catalogo/categoria.jsx). Debajo, la lista de la última que se ha tocado, para verla o abrir uno sin entrar.
import React, { useState } from "react";
import { ChevronRight } from "lucide-react";
import { composedMacros } from "macros";
import { partesDe, platosDelReparto, repartoDeProteinas, tieneReparto, vecesDelPlato } from "platos";
import { t } from "i18n";
import { HojaInferior, OpcionHoja } from "../comun/hoja.jsx";
import { useRecordado } from "../comun/recordado.js";
import { CATEGORY_META } from "../comun/categorias.js";
import { Candado } from "../inicio/icono.jsx";
import { FUENTE_TEXTO } from "../estilos.js";
import { DibujoAlimento, DibujoPlato, DibujosJuntos, alimentosDe } from "./dibujos.jsx";
import { Arriba, FilaPlato, Pagina, Tarjeta, TituloDeTarjeta, avisoDelPlato, enPlatos, enVeces } from "./piezas.jsx";
import { nombreDeGrupo } from "./grupo.jsx";
import { MESA, PARTES } from "./tema.js";

// Lo que se añade desde aquí, en el orden de la mesa, con el texto de su opción.
const QUE_ANADIR = {
  proteina: "catalogo.anadirProteina", carbo: "catalogo.anadirCarbohidrato", verdura: "catalogo.anadirVerdura", grasa: "catalogo.anadirGrasa",
  desayuno: "catalogo.anadirDesayuno", media_manana: "catalogo.anadirMediaManana", merienda: "catalogo.anadirMerienda",
  cerrado: "catalogo.anadirPlatoCerrado", especial: "catalogo.anadirEspecial",
};
const PLATITOS = ["desayuno", "media_manana", "merienda", "cerrado", "especial"];

// ---------- Lo que hay en cada carpeta, para la lista y para los dibujos ----------
// Cada cosa: `{ id, plato }` o `{ id, bloque, platos }`, con su `parte` (%) o sus `veces`, y `base` en la que rellena lo demás. De más a menos.
function loDe(data, categoria) {
  if (categoria === "proteina") return repartoDeProteinas(data).filas;
  if (!tieneReparto(categoria)) return data.ingredients.filter((i) => i.category === categoria).map((plato) => ({ id: plato.id, plato, veces: vecesDelPlato(plato) }));
  const platos = platosDelReparto(data, categoria);
  const partes = partesDe(platos);
  return platos.map((plato, i) => ({ id: plato.id, plato, parte: partes[i] })).sort((a, b) => b.parte - a.parte);
}
const alimentosDeLaFila = (data, { plato, platos }) => (platos || [plato]).flatMap((p) => alimentosDe(data, p).slice(0, 1));

// ---------- El dibujo ----------
// Los tres sitios de cada parte, y el de su nombre (unidades del dibujo, 390 de ancho: las del boceto).
const SITIOS = {
  proteina: { trazo: "M195,149 L195,47 A102,102 0 0 1 283.3,200 Z", dibujos: [[215, 86], [253, 99], [231, 123]], nombre: [246, 151] },
  verdura: { trazo: "M195,149 L283.3,200 A102,102 0 0 1 106.7,200 Z", dibujos: [[163, 211], [201, 198], [229, 217]], nombre: [195, 242] },
  carbo: { trazo: "M195,149 L106.7,200 A102,102 0 0 1 195,47 Z", dibujos: [[173, 82], [135, 101], [160, 121]], nombre: [141, 151] },
};
const ESTILOS = `
  .mesa-puesta { margin: 0 calc(-1 * var(--margen)) 14px; }
  @media (min-width: 560px) { .mesa-puesta { margin: 0 0 14px; border-radius: 20px; overflow: hidden; } }
  .mesa-parte { cursor: pointer; outline: none; }
  .mesa-parte:focus-visible .mesa-borde { stroke: var(--green-dark); stroke-width: 4; }
`;
const Nombre = ({ x, y, children }) => <text x={x} y={y} textAnchor="middle" fontFamily={FUENTE_TEXTO} fontSize="11.5" fontWeight="700" fill="var(--green-dark)">{children}</text>;

// Una parte del dibujo que se toca: un botón, también con el teclado.
function Parte({ nombre, onTocar, children }) {
  return (
    <g
      className="mesa-parte" role="button" tabIndex={0} aria-label={nombre} onClick={onTocar}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onTocar(); } }}
    >
      {children}
    </g>
  );
}

function ParteDelPlato({ categoria, foods, nombre, elegida, onTocar }) {
  const { trazo, dibujos, nombre: [x, y] } = SITIOS[categoria];
  return (
    <Parte nombre={nombre} onTocar={onTocar}>
      <path className="mesa-borde" d={trazo} fill={PARTES[categoria]} stroke={elegida ? "var(--mustard)" : MESA.plato} strokeWidth="4.5" strokeLinejoin="round" />
      {foods.slice(0, 3).map((food, i) => <DibujoAlimento key={food.id + i} food={food} tamano={36} x={dibujos[i][0] - 18} y={dibujos[i][1] - 20} />)}
      <Nombre x={x} y={y}>{nombre}</Nombre>
    </Parte>
  );
}

function Mesa({ data, elegida, onTocar, idioma }) {
  const foodsDe = (categoria) => loDe(data, categoria).flatMap((fila) => alimentosDeLaFila(data, fila).slice(0, 1));
  const nombreDe = (categoria) => t(idioma, CATEGORY_META[categoria].labelKey);
  // La elegida, la última: su borde va por encima de los de al lado.
  const partes = ["proteina", "verdura", "carbo"].sort((a, b) => (a === elegida) - (b === elegida));
  const grasa = foodsDe("grasa")[0];
  return (
    <div className="mesa-puesta" style={{ background: `repeating-linear-gradient(90deg, ${MESA.madera} 0 58px, ${MESA.veta} 58px 60px)` }}>
      <style>{ESTILOS}</style>
      <svg viewBox="0 0 390 292" style={{ display: "block", width: "100%", height: "auto" }} role="group" aria-label={t(idioma, "platos.mesa")}>
        <g aria-hidden="true">
          <rect x="20" y="14" width="350" height="270" rx="15" fill={MESA.mantel} />
          <rect x="26" y="20" width="338" height="258" rx="11" fill="none" stroke={MESA.costura} strokeWidth="2" />
          <path d="M36,66 h5 v32 h3 v-32 h5 v32 h3 v-32 h5 v38 q0,9 -8,11 l2,107 q0,6 -4.5,6 t-4.5,-6 l2,-107 q-8,-2 -8,-11 Z" fill={MESA.cubierto} />
          <path d="M340,66 q12,16 12,40 v42 h-7 l1.5,74 q0,6 -4.5,6 t-4.5,-6 Z" fill={MESA.cubierto} />
          <circle cx="195" cy="149" r="124" fill={MESA.plato} stroke={MESA.borde} strokeWidth="1.5" />
        </g>
        {partes.map((categoria) => (
          <ParteDelPlato key={categoria} categoria={categoria} foods={foodsDe(categoria)} nombre={nombreDe(categoria)} elegida={categoria === elegida} onTocar={() => onTocar(categoria)} />
        ))}
        <Parte nombre={nombreDe("grasa")} onTocar={() => onTocar("grasa")}>
          <circle cx="323" cy="237" r="28" fill={MESA.plato} />
          <circle className="mesa-borde" cx="323" cy="237" r="23" fill={PARTES.grasa} stroke={elegida === "grasa" ? "var(--mustard)" : "none"} strokeWidth="4" />
          {grasa && <DibujoAlimento food={grasa} tamano={38} x={304} y={217} />}
          <Nombre x={323} y={278}>{nombreDe("grasa")}</Nombre>
        </Parte>
      </svg>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", padding: "4px 4px 12px" }}>
        {PLATITOS.map((categoria) => (
          <button
            key={categoria} type="button" onClick={() => onTocar(categoria)}
            style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5, flex: "1 1 19%", minWidth: "5em", padding: "4px 1px", border: "none", background: "none", fontFamily: FUENTE_TEXTO, fontSize: 11.5, fontWeight: 700, lineHeight: 1.2, color: "var(--green-dark)" }}
          >
            <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 56, height: 56, borderRadius: "50%", background: MESA.fondo, border: `5px solid ${MESA.plato}`, boxShadow: `0 2px 5px rgba(0,0,0,0.12)${categoria === elegida ? ", 0 0 0 3px var(--mustard)" : ""}` }}>
              {foodsDe(categoria)[0] && <DibujoAlimento food={foodsDe(categoria)[0]} tamano={36} />}
            </span>
            {t(idioma, "platos.parte." + categoria)}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- La lista de debajo ----------
// Lo que sale cada uno: con puntos las veces (seis caben; más, llenos los seis) y con una raya el %.
const Puntos = ({ veces }) => (
  <span aria-hidden="true" style={{ display: "flex", justifyContent: "flex-end", gap: 4, marginTop: 5 }}>
    {[1, 2, 3, 4, 5, 6].map((n) => <span key={n} style={{ width: 8, height: 8, borderRadius: "50%", background: n <= veces ? "var(--green)" : "var(--line)" }} />)}
  </span>
);
const Raya = ({ parte }) => (
  <span aria-hidden="true" style={{ display: "block", width: 68, height: 7, marginTop: 6, borderRadius: 4, background: "var(--line)", overflow: "hidden" }}>
    <span style={{ display: "block", width: `${parte}%`, height: "100%", background: "var(--green)" }} />
  </span>
);
export const Base = ({ idioma }) => (
  <span style={{ flexShrink: 0, padding: "5px 11px", borderRadius: 14, background: "var(--green-soft)", color: "var(--green-dark)", fontSize: 13, fontWeight: 700 }}>{t(idioma, "platos.base")}</span>
);
function CuantoSale({ fila, idioma }) {
  if (fila.base) return <Base idioma={idioma} />;
  const enParte = fila.parte !== undefined;
  return (
    <span style={{ flexShrink: 0, textAlign: "right", fontSize: 14, fontWeight: 700 }}>
      {enParte ? `${fila.parte} %` : enVeces(fila.veces, idioma)}
      {enParte ? <Raya parte={fila.parte} /> : <Puntos veces={fila.veces} />}
    </span>
  );
}

function Lista({ data, categoria, onEntrar, onAbrir, idioma }) {
  const filas = loDe(data, categoria);
  const detalleDe = (fila) => {
    if (fila.base) return t(idioma, "platos.baseMesa");
    if (fila.bloque) return enPlatos(fila.platos.length, idioma);
    const m = fila.plato.composicion && composedMacros(data, fila.plato, 1);
    return m ? `${Math.round(m.kcal)} kcal` : null;
  };
  return (
    <Tarjeta style={{ padding: "4px 16px 6px" }}>
      <button type="button" onClick={onEntrar} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0 10px", width: "100%", minHeight: 52, padding: 0, border: "none", background: "none", textAlign: "left" }}>
        <h2 style={TituloDeTarjeta}>{t(idioma, CATEGORY_META[categoria].labelKey)}</h2>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 3, fontFamily: FUENTE_TEXTO, fontSize: 13, color: "var(--ink-soft)" }}>
          {t(idioma, tieneReparto(categoria) ? "platos.abrir" : "catalogo.cada2Semanas")} <ChevronRight size={15} aria-hidden="true" />
        </span>
      </button>
      {!filas.length && <p style={{ margin: "0 0 12px", fontSize: 13.5, lineHeight: 1.45, color: "var(--ink-soft)" }}>{t(idioma, "platos.vacio")}</p>}
      {filas.map((fila, i) => (
        <FilaPlato
          key={fila.id} primera={i === 0} dentro onClick={() => onAbrir(fila)} nombre={fila.bloque ? nombreDeGrupo(fila.bloque, idioma) : fila.plato.name}
          dibujo={fila.bloque ? <DibujosJuntos foods={alimentosDeLaFila(data, fila)} tamano={34} max={2} /> : <DibujoPlato data={data} plato={fila.plato} tamano={40} />}
          detalle={detalleDe(fila)} aviso={fila.plato && avisoDelPlato(data, fila.plato, idioma)}
        >
          <CuantoSale fila={fila} idioma={idioma} />
        </FilaPlato>
      ))}
    </Tarjeta>
  );
}

// ---------- Abajo, en pequeño ----------
function Pequena({ titulo, detalle, candado, onClick }) {
  return (
    <button
      type="button" onClick={onClick} aria-label={candado ? [titulo, candado, detalle].join(", ") : undefined}
      style={{ position: "relative", flex: "1 1 9em", minHeight: 62, padding: "11px 15px", border: "none", borderRadius: 18, background: "var(--card)", boxShadow: "0 1px 6px rgba(31,77,56,0.08)", fontFamily: FUENTE_TEXTO, textAlign: "left" }}
    >
      <span style={{ display: "block", fontSize: 14.5, fontWeight: 700, color: "var(--ink)" }}>{titulo}</span>
      <span style={{ display: "block", marginTop: 2, fontSize: 13, color: "var(--ink-soft)" }}>{detalle} ›</span>
      {candado && <Candado size={22} fuera={-12} debajo={-20} />}
    </button>
  );
}
const cuantasReglas = (n, idioma) => (n ? t(idioma, n === 1 ? "platos.reglas.una" : "platos.reglas.varias", { n }) : t(idioma, "platos.reglas.ninguna"));

// `candado`: lo que quiere decir el de «¿Qué cocino?» («premium»), para quien no lo tiene.
export function MesaDePlatos({ data, catalogo, entrar, candado, idioma }) {
  const [elegida, setElegida] = useRecordado("parte", "proteina");
  const [anadiendo, setAnadiendo] = useState(false);
  const entrarEn = (categoria, params) => { setElegida(categoria); entrar(categoria, params); };
  const abrir = ({ bloque, plato }) => (bloque
    ? entrarEn("proteina", { grupo: bloque.id })
    : catalogo.setEditing({ mode: "edit", category: elegida, ingredient: plato, blockId: plato.blockId }));
  return (
    <Pagina>
      <Arriba texto={t(idioma, "platos.sub.mesa")} boton={t(idioma, "platos.anadir")} onAnadir={() => setAnadiendo(true)} />
      <Mesa data={data} elegida={elegida} onTocar={entrarEn} idioma={idioma} />
      <Lista data={data} categoria={elegida} onEntrar={() => entrarEn(elegida)} onAbrir={abrir} idioma={idioma} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        <Pequena titulo={t(idioma, "nav.combinaciones")} detalle={cuantasReglas((data.rules || []).length, idioma)} onClick={() => entrar("combos")} />
        <Pequena titulo={t(idioma, "nav.queCocino")} detalle={t(idioma, "nav.queCocino.descTuyo")} candado={candado} onClick={() => entrar("cocinar")} />
      </div>
      {anadiendo && (
        <HojaInferior titulo={t(idioma, "platos.queAnadir")} onCerrar={() => setAnadiendo(false)} idioma={idioma}>
          {Object.entries(QUE_ANADIR).map(([categoria, texto]) => (
            <OpcionHoja
              key={categoria} icono={CATEGORY_META[categoria].icon}
              onClick={() => { setAnadiendo(false); setElegida(categoria); catalogo.setEditing({ mode: "new", category: categoria }); }}
            >
              {t(idioma, texto)}
            </OpcionHoja>
          ))}
        </HojaInferior>
      )}
    </Pagina>
  );
}
