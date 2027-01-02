// ---------- ui/catalogo/platos.jsx ----------
// La hoja de un plato (boceto 44): crearlo o cambiarlo. Qué enseña y qué se guarda, sin React, en logica/platos.js («La ficha de un plato»); quién la abre y
// quién lo guarda, ui/catalogo/modales.jsx. Aquí están también el aviso de quitarlo.
//
// A diferencia de lo que se toca en la lista, la hoja se guarda con «Listo»: se cambian varias cosas a la vez, y cerrarla sin más deja todo como estaba.
import React, { useEffect, useRef, useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { composedMacros, filasSinAlimento, getFood } from "macros";
import { uid } from "comun";
import { VECES_MIN } from "grupos";
import { abrirFicha, comidasAproximadas, comoSeCuenta, conVecesDeSemana, deCadaCuantas, grupoDeLaFicha, platoDeLaFicha, platosDelReparto, seCompone, topesDeSemana, HUECOS } from "platos";
import { t } from "i18n";
import { HojaInferior, CabeceraHoja } from "../comun/hoja.jsx";
import { Fila, FilaDato, FilaOpciones, Grupo } from "../comun/filas.jsx";
import { MasMenos } from "../comun/mas-menos.jsx";
import { BotonPrincipal, BotonSecundario, BotonTexto } from "../comun/botones.jsx";
import { ElegirAlimento } from "../comun/elegir-alimento.jsx";
import { ModalShell, ModalBtn, inputStyle } from "../comun/modal.jsx";
import { MacroPill } from "../comun/tarjetas.jsx";
import { useHaCambiado } from "../comun/a-medias.js";
import { FUENTE_TEXTO } from "../estilos.js";
import { nombreCorto } from "../despensa/piezas.jsx";
import { DibujoAlimento, alimentosDe } from "./dibujos.jsx";

const GRAMOS_MAX = 2000;
// El margen en negativo agranda lo que se toca sin separar las líneas.
const enlace = { padding: "12px 6px", margin: "-12px -4px", border: "none", background: "none", font: "inherit", fontWeight: 700, color: "var(--green)" };

// ---------- Lo de arriba: el dibujo, el nombre y las kcal ----------
// Las kcal y los macros de lo que hay puesto ahora mismo, aún sin guardar.
function Macros({ macros, idioma }) {
  const de = (clave, valor, macro) => <MacroPill label={t(idioma, "macro.letra." + clave)} value={Math.round(valor)} color={`var(--macro-${macro}-texto)`} bg={`var(--macro-${macro}-suave)`} />;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 7 }}>
      <MacroPill label={Math.round(macros.kcal)} value="kcal" color="var(--ink)" bg="var(--paper)" />
      {de("prot", macros.prot, "prot")}{de("grasa", macros.fat, "grasa")}{de("carb", macros.carb, "carb")}
    </div>
  );
}

function Cabecera({ ficha, compuesto, data, onElegir, idioma }) {
  const borrador = compuesto ? { composicion: ficha.composicion } : { foodId: ficha.foodId, gramos: ficha.gramos };
  const food = compuesto ? null : getFood(data, ficha.foodId);
  const macros = composedMacros(data, borrador, 1);
  // El nombre del alimento, solo si no es el del plato: «Pollo» lleva «Pechuga de pollo (cruda)».
  const deDonde = food && food.name === ficha.nombre ? t(idioma, "platos.ficha.delCatalogo") : food && food.name;
  return (
    <CabeceraHoja
      titulo={ficha.nombre.trim() || t(idioma, "platos.ficha.nuevo")}
      dibujo={<div style={{ display: "grid", placeItems: "center", width: 88, height: 88, borderRadius: "50%", background: "var(--paper)" }}><DibujoAlimento food={alimentosDe(data, borrador)[0] || null} tamano={60} /></div>}
    >
      {!compuesto && (
        <span style={{ fontSize: 13.5 }}>
          {deDonde || t(idioma, "platos.ficha.sinAlimento")} ·{" "}
          <button type="button" onClick={onElegir} style={enlace}>{t(idioma, food ? "platos.cambiar" : "platos.ficha.elegir")}</button>
        </span>
      )}
      {macros && <Macros macros={macros} idioma={idioma} />}
    </CabeceraHoja>
  );
}

// ---------- Las filas ----------
// Un texto que casi nunca se cambia (el nombre, la nota): una fila que, al tocarla, se vuelve una casilla.
function FilaEscrita({ titulo, ayuda, valor, onCambio, placeholder, abierta, idioma }) {
  const [escribiendo, setEscribiendo] = useState(!!abierta);
  if (escribiendo) {
    return (
      <Fila style={{ padding: "10px 0" }}>
        <label style={{ display: "block", fontWeight: 700 }}>
          {titulo}
          <input
            autoFocus value={valor} onChange={(e) => onCambio(e.target.value)} placeholder={placeholder} enterKeyHint="done"
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} style={{ ...inputStyle, minHeight: 44, marginTop: 6, fontSize: 16 }}
          />
        </label>
      </Fila>
    );
  }
  return (
    <Fila>
      <button type="button" onClick={() => setEscribiendo(true)} style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 58, padding: "8px 0", border: "none", background: "none", font: "inherit", color: "inherit", textAlign: "left" }}>
        <span style={{ flex: "0 1 auto", minWidth: "4em" }}>
          <span style={{ fontWeight: 700 }}>{titulo}</span>
          {ayuda && <span style={{ display: "block", marginTop: 2, fontSize: 12.5, color: "var(--ink-soft)" }}>{ayuda}</span>}
        </span>
        <span style={{ flex: "1 1 0", minWidth: 0, textAlign: "right", fontSize: 14, color: "var(--ink-soft)", overflowWrap: "anywhere" }}>{valor || t(idioma, "platos.anadir")}</span>
        <ChevronRight size={17} color="var(--ink-soft)" aria-hidden="true" style={{ flexShrink: 0 }} />
      </button>
    </Fila>
  );
}

const Numero = ({ titulo, ayuda, ...resto }) => <FilaDato destacada titulo={titulo} ayuda={ayuda}><MasMenos etiqueta={titulo} {...resto} /></FilaDato>;

// Lo que lleva un plato completo (un desayuno, un plato cerrado): sus alimentos con sus gramos.
function Composicion({ ficha, data, poner, onElegir, idioma }) {
  const cambiarFila = (id, gramos) => poner({ composicion: ficha.composicion.map((f) => (f.id === id ? { ...f, gramos } : f)) });
  const quitarFila = (id) => poner({ composicion: ficha.composicion.filter((f) => f.id !== id) });
  return (
    <Grupo sinCaja rotulo={t(idioma, "platos.ficha.loQueLleva")} pie={filasSinAlimento(data, ficha) ? t(idioma, "plato.faltaAlimentoAyuda") : null}>
      {ficha.composicion.map((fila) => {
        const food = getFood(data, fila.foodId);
        const nombre = food ? nombreCorto(food.name) : t(idioma, "plato.faltaAlimento");
        const gramos = Number(fila.gramos) || null;
        return (
          <FilaDato
            key={fila.id} icono={<DibujoAlimento food={food} tamano={34} />} titulo={nombre}
            ayuda={
              <>
                {food && gramos ? `${Math.round((food.kcal * gramos) / 100)} kcal` : ""}
                <span style={{ display: "flex", gap: 20, marginTop: 7, paddingBottom: 3 }}>
                  <button type="button" onClick={() => onElegir(fila.id)} aria-label={t(idioma, "platos.ficha.cambiarDe", { nombre })} style={enlace}>{t(idioma, "platos.cambiar")}</button>
                  <button type="button" onClick={() => quitarFila(fila.id)} aria-label={t(idioma, "platos.ficha.quitarDe", { nombre })} style={{ ...enlace, color: "var(--rust)" }}>{t(idioma, "platos.ficha.quitar")}</button>
                </span>
              </>
            }
          >
            <MasMenos valor={gramos} onCambio={(n) => cambiarFila(fila.id, n)} min={1} max={GRAMOS_MAX} paso={5} decimales={1} empiezaEn={100} unidad="g" etiqueta={t(idioma, "platos.ficha.gramosDe", { nombre })} idioma={idioma} />
          </FilaDato>
        );
      })}
      <Fila style={{ padding: "4px 0" }}>
        <BotonTexto holgado onClick={() => onElegir(uid())}><Plus size={14} strokeWidth={3} aria-hidden="true" /> {t(idioma, "platos.ficha.anadirAlimento")}</BotonTexto>
      </Fila>
    </Grupo>
  );
}

const enComidas = (n, idioma) => (n > 1 ? t(idioma, "platos.ficha.comidas.varias", { n }) : t(idioma, n ? "platos.ficha.comidas.una" : "platos.ficha.comidas.ninguna"));

// Cuánto sale: en %, por veces, o dentro de su grupo. Cada uno, con las mismas piezas que la lista.
function EnReparto({ ficha, abierta, data, poner, idioma }) {
  const comidas = comidasAproximadas(data, abierta.category, ficha.parte);
  const otros = platosDelReparto(data, abierta.category).filter((p) => !abierta.ingredient || p.id !== abierta.ingredient.id);
  return (
    <Numero
      titulo={t(idioma, "platos.ficha.cuantoSale")} ayuda={comidas === null ? t(idioma, "platos.ficha.losDemas") : enComidas(comidas, idioma)}
      valor={ficha.parte} onCambio={(parte) => poner({ parte })} min={otros.length ? 0 : 100} max={100} paso={5} unidad="%" idioma={idioma}
    />
  );
}
// Las comidas y cenas de una semana, o de las dos. Al pasar a «por semana», unas veces que no caben se quedan en el tope.
const topeDeVeces = (periodo) => (periodo === "semana" ? HUECOS / 2 : HUECOS);
function PorVeces({ ficha, abierta, poner, idioma }) {
  const esBase = ficha.regla === "base";
  return (
    <>
      {abierta.category === "proteina" && (
        <FilaOpciones
          titulo={<b>{t(idioma, "platos.ficha.comoSale")}</b>} valor={ficha.regla} onCambio={(regla) => poner({ regla })}
          opciones={[["frecuencia", t(idioma, "platos.ficha.unasVeces")], ["base", t(idioma, "platos.base")]]}
        />
      )}
      {esBase && <Fila style={{ padding: "0 0 12px", fontSize: 12.5, lineHeight: 1.45, color: "var(--ink-soft)" }}>{t(idioma, "platos.ficha.baseAyuda")}</Fila>}
      {!esBase && (
        <Numero
          titulo={t(idioma, "platos.ficha.cuantasVeces")} valor={ficha.cantidad} onCambio={(cantidad) => poner({ cantidad })} min={VECES_MIN}
          max={topeDeVeces(ficha.periodo)} idioma={idioma}
        />
      )}
      {!esBase && (
        <FilaOpciones
          titulo={<b>{t(idioma, "platos.ficha.cadaCuanto")}</b>} valor={ficha.periodo} onCambio={(periodo) => poner({ periodo, cantidad: Math.min(ficha.cantidad, topeDeVeces(periodo)) })}
          opciones={[["semana", t(idioma, "catalogo.porSemana")], ["ciclo", t(idioma, "catalogo.cada2Semanas")]]}
        />
      )}
    </>
  );
}
function EnSuGrupo({ ficha, abierta, data, poner, semanal, idioma }) {
  const grupo = grupoDeLaFicha(abierta, data, ficha);
  if (semanal) {
    const topes = topesDeSemana(grupo, data.ingredients, { id: abierta.ingredient && abierta.ingredient.id, vecesSemanas: ficha.veces });
    return ["editModal.vecesUnaSemana", "editModal.vecesLaOtra"].map((titulo, s) => (
      <Numero
        key={titulo} titulo={t(idioma, titulo)} valor={ficha.veces ? ficha.veces[s] : null} onCambio={(n) => poner({ veces: conVecesDeSemana(ficha.veces, s, n) })}
        min={0} max={topes[s]} empiezaEn={Math.min(1, topes[s])} idioma={idioma}
      />
    ));
  }
  const cuantas = deCadaCuantas(grupo, data.ingredients);
  return (
    <Numero
      titulo={t(idioma, "platos.ficha.enElGrupo")} ayuda={cuantas ? t(idioma, "platos.ficha.masSale") : t(idioma, `catalogo.grupo.linea.${grupo.cicloFrecuencia === 1 ? "unaVez" : "veces"}`)}
      valor={ficha.peso} onCambio={(peso) => poner({ peso })} min={0} max={99} decimales={2} empiezaEn={1} idioma={idioma}
    />
  );
}

// ---------- La hoja ----------
// Al pasar de la ficha a elegir un alimento, y al volver, lo que tenía el foco ya no está: se lleva a lo que se ve ahora.
function ConFoco({ children }) {
  const caja = useRef(null);
  useEffect(() => { if (!caja.current.contains(document.activeElement)) caja.current.focus({ preventScroll: true }); }, []);
  return <div ref={caja} tabIndex={-1} style={{ outline: "none" }}>{children}</div>;
}

// Qué alimento se está eligiendo: el del plato, o el de una fila de la composición (`fila`, también una que aún no está).
function Eligiendo({ fila, ficha, data, poner, onVolver, idioma }) {
  const deLaFila = fila && ficha.composicion.find((f) => f.id === fila);
  const foodId = fila ? deLaFila && deLaFila.foodId : ficha.foodId;
  const food = getFood(data, foodId);
  function elegir(f) {
    if (!fila) poner({ foodId: f.id, nombre: ficha.nombre || nombreCorto(f.name), gramos: ficha.gramos ?? 100 });
    else if (deLaFila) poner({ composicion: ficha.composicion.map((x) => (x.id === fila ? { ...x, foodId: f.id } : x)) });
    else poner({ composicion: [...ficha.composicion, { id: fila, foodId: f.id, gramos: 100 }] });
    onVolver();
  }
  return (
    <ConFoco>
      <ElegirAlimento
        data={data} foodId={food ? food.id : undefined} nombre={food && food.name} onElegir={elegir} onVolver={onVolver} idioma={idioma}
        titulo={food ? undefined : t(idioma, "platos.ficha.eligeAlimento")} tituloLista={food ? undefined : t(idioma, "platos.ficha.tuCatalogo")}
      />
      {!fila && ficha.foodId && <BotonTexto holgado color="var(--rust)" onClick={() => { poner({ foodId: "" }); onVolver(); }}>{t(idioma, "platos.ficha.dejarSin")}</BotonTexto>}
    </ConFoco>
  );
}

// `state`: lo que se abre (`editing`, ui/estado/catalogo.js). `onSave(plato, ficha)`. `onQuitar`, solo en uno que ya existe.
export function EditModal({ state: abierta, data, onClose, onSave, onQuitar, idioma }) {
  const [ficha, setFicha] = useState(() => abrirFicha(abierta, data, uid));
  const [eligiendo, setEligiendo] = useState(null); // null, o `{ fila }`
  const hayCambios = useHaCambiado(ficha);
  const poner = (cambios) => setFicha((antes) => ({ ...antes, ...cambios }));
  const nuevo = abierta.mode === "new";
  const compuesto = seCompone(abierta.category);
  const cuenta = comoSeCuenta(abierta, data, ficha);
  const puede = !!ficha.nombre.trim();
  const comunes = { ficha, abierta, data, poner, idioma };
  const titulo = ficha.nombre.trim() || t(idioma, "platos.ficha.nuevo");
  if (eligiendo) {
    return (
      <HojaInferior key="elegir" titulo={titulo} onCerrar={onClose} hayCambios={hayCambios} idioma={idioma}>
        <Eligiendo fila={eligiendo.fila} onVolver={() => setEligiendo(null)} {...comunes} />
      </HojaInferior>
    );
  }
  return (
    <HojaInferior
      key="ficha" titulo={titulo} onCerrar={onClose} hayCambios={hayCambios} idioma={idioma}
      cabecera={<Cabecera compuesto={compuesto} onElegir={() => setEligiendo({})} {...comunes} />}
      pie={
        <div style={{ display: "flex", gap: 10 }}>
          {onQuitar
            ? <BotonSecundario relleno peligro onClick={onQuitar} style={{ flex: "1 1 30%" }}>{t(idioma, "platos.quitar")}</BotonSecundario>
            : <BotonSecundario relleno onClick={onClose} style={{ flex: "1 1 30%" }}>{t(idioma, "common.cancelar")}</BotonSecundario>}
          <BotonPrincipal disabled={!puede} onClick={() => onSave(platoDeLaFicha(ficha, abierta, data, uid), ficha)} style={{ flex: "2 1 60%" }}>{t(idioma, "platos.listo")}</BotonPrincipal>
        </div>
      }
    >
      <Grupo sinCaja>
        <FilaEscrita titulo={t(idioma, "editModal.nombre")} valor={ficha.nombre} onCambio={(nombre) => poner({ nombre })} placeholder={t(idioma, "editModal.nombrePlaceholder")} abierta={nuevo && !ficha.nombre} idioma={idioma} />
        {!compuesto && (
          <Numero
            titulo={t(idioma, "platos.ficha.cantidad")} ayuda={t(idioma, "platos.ficha.unaRacion")} valor={ficha.gramos} onCambio={(gramos) => poner({ gramos })}
            min={0} max={GRAMOS_MAX} paso={5} decimales={1} empiezaEn={100} unidad="g" idioma={idioma}
          />
        )}
        {cuenta === "reparto" && <EnReparto {...comunes} />}
        {cuenta === "veces" && <PorVeces {...comunes} />}
        {(cuenta === "peso" || cuenta === "semanal") && <EnSuGrupo semanal={cuenta === "semanal"} {...comunes} />}
        <FilaEscrita titulo={t(idioma, "platos.ficha.nota")} ayuda={t(idioma, "platos.ficha.notaAyuda")} valor={ficha.nota} onCambio={(nota) => poner({ nota })} placeholder={t(idioma, "editModal.notaCantidadPlaceholder")} idioma={idioma} />
      </Grupo>
      {compuesto && <Composicion onElegir={(fila) => setEligiendo({ fila })} {...comunes} />}
    </HojaInferior>
  );
}

export function ConfirmModal({ ingredient, onCancel, onConfirm, idioma }) {
  return (
    <ModalShell onClose={onCancel} title={t(idioma, "confirmModal.titulo")}>
      <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, color: "var(--ink)" }}>
        {t(idioma, "confirmModal.textoPre")}<strong>{ingredient.name}</strong>{t(idioma, "confirmModal.textoPost")}
      </p>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20 }}>
        <ModalBtn onClick={onCancel} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
        <ModalBtn onClick={onConfirm} variant="danger">{t(idioma, "confirmModal.titulo")}</ModalBtn>
      </div>
    </ModalShell>
  );
}
