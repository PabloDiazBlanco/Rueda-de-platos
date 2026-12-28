// ---------- ui/menu/compra.jsx ----------
// Compra: la lista de la compra como pantalla, la del último menú que se ha usado (logica/menu-en-uso.js), con un botón para ver la del otro si
// existe y, encima, el acceso a «Limpieza y casa», lo que no es comida. Se llega desde su pestaña y desde el botón de cada menú, que dice cuál
// (`params: { menu: "completo" | "simple", semana: 1 | 2 }`) para que salga justo la lista de lo que se estaba mirando.
import React from "react";
import { menuEnUso } from "menu-en-uso";
import { semanaAlAbrir } from "menu-fechas";
import { t } from "i18n";
import { leerMenuEnUso, useApuntarMenuEnUso } from "../estado/menu-en-uso.js";
import { useHoy } from "../comun/hoy.js";
import { useRecordado } from "../comun/recordado.js";
import { TarjetaFila, SectionIntro } from "../comun/tarjetas.jsx";
import { ListaLimpieza } from "../despensa/fregadero.jsx";
import { ListaCompraNeta } from "./lista-compra-neta.jsx";
import { ListaCompraSimple } from "./lista-compra-simple.jsx";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";

const NOMBRE = { completo: "pantalla.menuCompleto", simple: "pantalla.menuSimple" };
const tarjeta = { background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, padding: 14 };
const boton = {
  fontFamily: FUENTE_TEXTO, fontSize: 12, fontWeight: 700, color: "var(--coffee)", background: "var(--coffee-soft)",
  border: "none", borderRadius: 8, padding: "7px 12px", cursor: "pointer",
};

export function CompraView({ data, menuCompleto, menuSimple, despensa, params, entrar, idioma }) {
  const [elegido, setElegido] = useRecordado("menu", () => (params && params.menu) || leerMenuEnUso());
  const { enUso, otro } = menuEnUso({ apuntado: elegido, completo: menuCompleto, simple: menuSimple });
  useApuntarMenuEnUso(enUso);
  const semanaPedida = params && params.menu === enUso ? params.semana : null;

  return (
    <>
      <TarjetaFila emoji="🧽" titulo={t(idioma, "listaCompra.limpieza")} detalle={t(idioma, "compra.limpieza.desc")} onClick={() => entrar("compra-limpieza")} />
      {!enUso && <SinMenu onIr={() => entrar("menus-root")} idioma={idioma} />}
      {enUso && (
        <section style={tarjeta}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
            <h2 style={{ margin: 0, fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 19, color: "var(--green-dark)" }}>{t(idioma, NOMBRE[enUso])}</h2>
            {otro && <button onClick={() => setElegido(otro)} style={boton}>{t(idioma, "compra.verLaDe", { menu: t(idioma, NOMBRE[otro]) })}</button>}
          </div>
          {/* La `key`: cada menú tiene su semana elegida, y al cambiar de uno a otro no se arrastra. */}
          <ListaDe key={enUso} nombre={enUso} ciclo={enUso === "simple" ? menuSimple : menuCompleto} semanaPedida={semanaPedida} data={data} despensa={despensa} idioma={idioma} />
        </section>
      )}
    </>
  );
}

// La lista de un menú (`ciclo`, lo que da su useMenu). Empieza en la semana que se estaba viendo en él o, si no se viene de ahí, en la que toca hoy.
function ListaDe({ nombre, ciclo, semanaPedida, data, despensa, idioma }) {
  const hoy = useHoy();
  const [alcance, setAlcance] = useRecordado("alcance-" + nombre, () => semanaPedida || semanaAlAbrir(ciclo.fecha.inicio, hoy, ciclo.semana));
  const comun = { fecha: ciclo.fecha, alcance, setAlcance, idioma };
  return nombre === "simple"
    ? <ListaCompraSimple {...comun} data={data} menu={ciclo.menu} onAlternar={ciclo.toggleMarcadoCompra} />
    : <ListaCompraNeta {...comun} despensa={despensa} />;
}

function SinMenu({ onIr, idioma }) {
  return (
    <div style={{ ...tarjeta, border: "1.5px dashed var(--line)", background: "transparent", textAlign: "center", padding: "32px 20px", fontFamily: FUENTE_TEXTO, fontSize: 13, color: "var(--ink-soft)" }}>
      <p style={{ margin: "0 0 14px", lineHeight: 1.5 }}>{t(idioma, "listaCompra.sinMenu")}</p>
      <button onClick={onIr} style={boton}>{t(idioma, "compra.irAMenus")}</button>
    </div>
  );
}

// Lo que no es comida: la misma lista que está debajo del fregadero de «¿Qué tengo?», a mano también desde la compra.
export function CompraLimpiezaView({ despensa, idioma }) {
  return (
    <>
      <SectionIntro text={t(idioma, "despensa.limpieza.intro")} />
      <section style={tarjeta}><ListaLimpieza despensa={despensa} idioma={idioma} /></section>
    </>
  );
}
