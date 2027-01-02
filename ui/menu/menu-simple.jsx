// ---------- ui/menu/menu-simple.jsx ----------
// Pantalla de Menú simple: la misma que la del completo (un día cada vez y una comida en grande), sin calorías, gramos ni comidas que marcar: solo qué toca.
//
// Menú simple (Tanda 3 del rediseño): la misma idea de «organizar la semana», con el mismo generateMenu de siempre (la selección de qué toca cada día ya es
// independiente del ajuste de raciones a objetivos, ver logica/menu-generador.js). Lleva su propio ciclo, su propio historial y su propia lista de la compra,
// separados de los del completo: las dos pantallas conviven sin pisarse.
import React, { useState } from "react";
import { alimentosDeLaComida, comidaAlLlegar } from "menu-dia";
import { t } from "i18n";
import { useApuntarMenuEnUso } from "../estado/menu-en-uso.js";
import { BarraDelMenu, SinMenu } from "./arriba.jsx";
import { FechaDelMenu, useDiaDelMenu } from "./fecha-menu.jsx";
import { GenerandoMenu } from "./generando.jsx";
import { HojaDeCompartir, HojaDelMenu } from "./hoja-menu.jsx";
import { HojaDeAnteriores } from "./historial.jsx";
import { TarjetaComida, platoDe } from "./tarjeta-comida.jsx";
import { UnDia, horaDeAhora, useComidaDelDia } from "./un-dia.jsx";

// Sin la grasa de ajuste fino: la pone la app para cuadrar las calorías, y aquí no hay. Sigue en su lista de la compra, como siempre.
const alimentosDe = (data, meal) => alimentosDeLaComida(data, meal).filter((a) => a.nota !== "ajusteFino");
const sinMarcar = () => false; // el simple no marca comidas: la que toca la dice solo la hora

export function MenuSimpleView({ menu, onGenerate, generando, onUndo, puedeDeshacer, menuWeek: semanaGuardada, setMenuWeek: guardarSemana, fecha, diaPedido, onInicio, onRepetir, history, data, irA, onListaCompra, idioma }) {
  useApuntarMenuEnUso("simple");
  const donde = useDiaDelMenu({ fecha, semana: semanaGuardada, setSemana: guardarSemana, diaPedido });
  const delDia = useComidaDelDia({ menu, donde, alLlegar: (comidas) => comidaAlLlegar(comidas, { esHoy: donde.esHoy, marcada: sinMarcar, hora: horaDeAhora() }) });
  const [hoja, setHoja] = useState(null); // como en el completo
  const cerrarHoja = () => setHoja(null);

  function tarjeta(meal) {
    const alimentos = alimentosDe(data, meal);
    return <TarjetaComida data={data} comida={meal} alimentos={alimentos} plato={platoDe(meal, alimentos)} cerrado={!!meal.closedDish} idioma={idioma} />;
  }

  return (
    <div style={{ maxWidth: 560, margin: "0 auto" }}>
      <BarraDelMenu cual="simple" irA={irA} onNuevo={menu ? onGenerate : null} generando={generando} onMas={() => setHoja("menu")} idioma={idioma} />

      {/* Mientras «se genera» (C11), la animación ocupa el sitio del menú. */}
      {generando && <GenerandoMenu generando={generando} idioma={idioma} />}
      {!menu && !generando && <SinMenu onGenerar={onGenerate} idioma={idioma} />}

      {menu && !generando && (
        <>
          <FechaDelMenu
            nombre="simple" menu={menu} fecha={fecha} hoy={donde.hoy} data={data} onInicio={onInicio} onRepetir={onRepetir}
            abierta={hoja === "fechas"} setAbierta={(si) => setHoja(si ? "fechas" : null)} idioma={idioma}
          />
          <UnDia
            data={data} inicio={fecha.inicio} donde={donde} delDia={delDia} tarjeta={tarjeta}
            deLaLinea={(meal) => ({ alimentos: alimentosDe(data, meal), registro: null, kcal: null })}
            subtitulo={[donde.esHoy && t(idioma, "menuDia.hoy"), t(idioma, "menu.semana", { n: donde.semana })].filter(Boolean).join(" · ")} idioma={idioma}
          />
          {hoja === "compartir" && (
            <HojaDeCompartir data={data} menu={menu} semana={donde.semana} dia={donde.dia} inicio={fecha.inicio} fechaDelDiaQueSeVe={donde.fechaDe(donde.dia)} conCantidades={false} onCerrar={cerrarHoja} idioma={idioma} />
          )}
        </>
      )}

      {hoja === "menu" && (
        <HojaDelMenu
          hayMenu={!!menu && !generando} fecha={fecha} hayAnteriores={!!(history && history.length)} abrir={setHoja} semana={donde.semana} onCompra={() => onListaCompra(donde.semana)}
          onVolver={puedeDeshacer && !generando ? onUndo : null} onCerrar={cerrarHoja} idioma={idioma}
        />
      )}
      {hoja === "anteriores" && <HojaDeAnteriores history={history} onCerrar={cerrarHoja} idioma={idioma} />}
    </div>
  );
}
