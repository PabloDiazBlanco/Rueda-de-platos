// ---------- ui/menu/compra.jsx ----------
// Compra: la lista de la compra, pegada en la nevera (nevera-compra.jsx). Sale la del último menú que se ha usado (logica/menu-en-uso.js) y, si existe el otro,
// se cambia tocando su nombre. Se llega desde su pestaña, desde la nota de la nevera de «¿Qué tengo?» y desde cada menú, que dice cuál
// (`params: { menu: "completo" | "simple", semana: 1 | 2 }`) para que salga justo la lista de lo que se estaba mirando.
//
// «Limpieza y casa», lo que no es comida, es una nota más, también sin ningún menú; se apunta en su pantalla.
import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cuentaDeLaCompra } from "compra-notas";
import { menuEnUso } from "menu-en-uso";
import { semanaAlAbrir } from "menu-fechas";
import { t } from "i18n";
import { leerMenuEnUso, useApuntarMenuEnUso } from "../estado/menu-en-uso.js";
import { BotonSecundario } from "../comun/botones.jsx";
import { BotonCompartir } from "../comun/compartir.jsx";
import { FilaElegible, Grupo } from "../comun/filas.jsx";
import { HojaInferior } from "../comun/hoja.jsx";
import { useHoy } from "../comun/hoy.js";
import { useRecordado } from "../comun/recordado.js";
import { ListaLimpieza } from "../despensa/fregadero.jsx";
import { AvisoSinConfirmar, CuantoQueda, SelectorAlcance, YaEnCasa, documentoDeLaCompra, fechasDeLaCompra, textoSinCompra } from "./lista-compra-piezas.jsx";
import { NeveraCompra } from "./nevera-compra.jsx";
import { comidaDe, notaDeLimpieza } from "./notas-compra.js";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";

const NOMBRE = { completo: "pantalla.menuCompleto", simple: "pantalla.menuSimple" };
const PANTALLA = { completo: "menu", simple: "menu-simple" };
const tarjeta = { background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, padding: 14 };
// En un ordenador, centrada: una nevera de lado a lado dejaría las notas vacías por la derecha.
const ANCHO = { width: "100%", maxWidth: 520, margin: "0 auto" };

export function CompraView({ data, menuCompleto, menuSimple, despensa, params, entrar, idioma }) {
  const [elegido, setElegido] = useRecordado("menu", () => (params && params.menu) || leerMenuEnUso());
  const { enUso, otro } = menuEnUso({ apuntado: elegido, completo: menuCompleto, simple: menuSimple });
  useApuntarMenuEnUso(enUso);
  const semanaPedida = params && params.menu === enUso ? params.semana : null;
  // La hoja devuelve el foco al botón que la abrió, pero al cambiar de menú ese botón es otro: lo coge el nuevo.
  const [cambiado, setCambiado] = useState(false);
  const elegirMenu = (cual) => { setCambiado(true); setElegido(cual); };
  const onApuntar = () => entrar("compra-limpieza");

  return (
    <div style={ANCHO}>
      {enUso ? (
        // La `key`: cada menú tiene su semana elegida, y al cambiar de uno a otro no se arrastra.
        <ListaDe
          key={enUso} nombre={enUso} ciclo={enUso === "simple" ? menuSimple : menuCompleto} semanaPedida={semanaPedida} data={data} despensa={despensa}
          onApuntar={onApuntar} elegirMenu={otro && elegirMenu} conFoco={cambiado} idioma={idioma}
        />
      ) : (
        <>
          <SinMenu onIr={() => entrar(PANTALLA[elegido] || PANTALLA.completo)} idioma={idioma} />
          <NeveraCompra notas={[notaDeLimpieza(despensa, idioma)]} onApuntar={onApuntar} idioma={idioma} />
        </>
      )}
    </div>
  );
}

// La lista de un menú (`ciclo`, lo que da su useMenu). Empieza en la semana que se estaba viendo en él o, si no se viene de ahí, en la que toca hoy.
function ListaDe({ nombre, ciclo, semanaPedida, data, despensa, onApuntar, elegirMenu, conFoco, idioma }) {
  const hoy = useHoy();
  const { fecha } = ciclo;
  const [alcance, setAlcance] = useRecordado("alcance-" + nombre, () => semanaPedida || semanaAlAbrir(fecha.inicio, hoy, ciclo.semana));
  const { notas: comida, enCasa } = comidaDe(nombre, ciclo, { data, despensa, alcance, idioma });
  const notas = [...comida, notaDeLimpieza(despensa, idioma)];
  const cuenta = cuentaDeLaCompra(notas);
  const confirmado = nombre === "simple" || despensa.confirmado; // el simple no se confirma: no toca la despensa

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "4px 10px", marginBottom: 12 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0 8px", fontFamily: FUENTE_TEXTO, fontSize: 13.5, color: "var(--ink-soft)" }}>
          <CualMenu nombre={nombre} elegir={elegirMenu} conFoco={conFoco} idioma={idioma} />
          <span>{fechasDeLaCompra(fecha, alcance, idioma)}</span>
        </div>
        <BotonCompartir aspecto="redondo" construirDocumento={() => documentoDeLaCompra({ notas, fecha, alcance, idioma })} nombreArchivo="lista-compra.png" idioma={idioma} />
      </div>
      <SelectorAlcance alcance={alcance} setAlcance={setAlcance} fecha={fecha} idioma={idioma} />
      {!confirmado && <AvisoSinConfirmar onConfirmar={despensa.confirmar} idioma={idioma} />}
      {!comida.length && <p style={{ margin: "0 2px 14px", fontFamily: FUENTE_TEXTO, fontSize: 14, lineHeight: 1.5, color: "var(--ink)" }}>{textoSinCompra(fecha, alcance, idioma)}</p>}
      {cuenta.total > 0 && <CuantoQueda cuenta={cuenta} confirmado={confirmado} idioma={idioma} />}
      <NeveraCompra notas={notas} onApuntar={onApuntar} idioma={idioma} />
      {enCasa.length > 0 && <YaEnCasa filas={enCasa} idioma={idioma} />}
    </>
  );
}

// De qué menú es la lista. Con los dos, se toca para pasar al otro (`elegir`).
function CualMenu({ nombre, elegir, conFoco, idioma }) {
  const [abierta, setAbierta] = useState(false);
  const titulo = t(idioma, NOMBRE[nombre]);
  return (
    <>
      <h2 style={{ margin: 0, fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 18, color: "var(--green-dark)" }}>
        {elegir ? (
          <button type="button" autoFocus={conFoco} aria-haspopup="dialog" onClick={() => setAbierta(true)} style={{ display: "flex", alignItems: "center", gap: 4, minHeight: 44, padding: 0, border: "none", background: "none", font: "inherit", color: "inherit", textAlign: "left", cursor: "pointer" }}>
            {titulo} <ChevronDown size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
          </button>
        ) : titulo}
      </h2>
      {abierta && (
        <HojaInferior titulo={t(idioma, "compra.cualMenu")} onCerrar={() => setAbierta(false)} idioma={idioma}>
          <Grupo sinCaja>
            {Object.keys(NOMBRE).map((cual) => (
              <FilaElegible key={cual} titulo={t(idioma, NOMBRE[cual])} elegida={cual === nombre} onClick={() => { setAbierta(false); elegir(cual); }} />
            ))}
          </Grupo>
        </HojaInferior>
      )}
    </>
  );
}

function SinMenu({ onIr, idioma }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, marginBottom: 16, padding: "22px 20px", borderRadius: 20, background: "var(--card)", textAlign: "center", fontFamily: FUENTE_TEXTO, fontSize: 14, lineHeight: 1.5, color: "var(--ink-soft)" }}>
      <p style={{ margin: 0 }}>{t(idioma, "listaCompra.sinMenu")}</p>
      <BotonSecundario onClick={onIr}>{t(idioma, "compra.irAMenus")}</BotonSecundario>
    </div>
  );
}

// Lo que no es comida: la misma lista que está debajo del fregadero de «¿Qué tengo?», a mano también desde la compra.
export function CompraLimpiezaView({ despensa, idioma }) {
  return (
    <section style={tarjeta}><ListaLimpieza despensa={despensa} idioma={idioma} /></section>
  );
}
