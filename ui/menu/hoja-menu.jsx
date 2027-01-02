// ---------- ui/menu/hoja-menu.jsx ----------
// «⋯»: lo que se hace con el menú entero, en una hoja que sube desde abajo. La usan los dos menús, y cada uno pasa lo que tiene: una fila sin nada que hacer
// (deshacer sin un menú de antes, objetivos en el simple) no sale. Y «Compartir», que se abre desde ella: el día que se ve o su semana.
import React from "react";
import { CalendarDays, History, Share2, ShoppingCart, Target, Undo2, X } from "lucide-react";
import { finDelMenu } from "menu-fechas";
import { t } from "i18n";
import { BotonCompartir } from "../comun/compartir.jsx";
import { Circulo, FilaDato, FilaEntra, FilaTexto, Grupo } from "../comun/filas.jsx";
import { HojaInferior } from "../comun/hoja.jsx";
import { conMiles } from "./cifras.js";
import { documentoMenu } from "./exportar.js";
import { fechaDelMenuCorta, semanaConFechas } from "./fecha-menu.jsx";
import { nombreDelDia } from "./selector-dia.jsx";
import { TituloDeHoja } from "./titulo-hoja.jsx";

const Icono = ({ de: De }) => <Circulo cuadrado lado={42} fondo="var(--paper)" color="var(--green)"><De size={20} /></Circulo>;

const textoDeFechas = (inicio, idioma) => (inicio
  ? t(idioma, "menuDia.fechas.detalle", { desde: fechaDelMenuCorta(inicio, idioma), hasta: fechaDelMenuCorta(finDelMenu(inicio), idioma) })
  : t(idioma, "menuDia.fechas.sin"));

// Las que abren otra hoja la ponen en lugar de esta (`abrir(cual)`: «compartir», «objetivos», «fechas», «anteriores»). Las que hacen algo la cierran.
// - `semana`: la que se ve. `onCompra`: va a su lista de la compra, y al volver el menú está donde se dejó. La pestaña Compra abre la de la semana de hoy.
// - `fecha`: la del menú. `kcal`: las del objetivo, o null. `hayAnteriores`, y `onVolver` y `onQuitar`, si se puede.
export function HojaDelMenu({ hayMenu, fecha, kcal, conObjetivos, hayAnteriores, semana, abrir, onCompra, onVolver, onQuitar, onCerrar, idioma }) {
  const yCerrar = (hacer) => () => { hacer(); onCerrar(); };
  const filas = [
    hayMenu && ["compartir", Share2, t(idioma, "menuDia.compartir.detalle"), () => abrir("compartir")],
    hayMenu && ["compra", ShoppingCart, t(idioma, "menuDia.compra.detalle", { n: semana }), onCompra],
    conObjetivos && ["objetivos", Target, kcal ? t(idioma, "menuDia.objetivos.detalle", { n: conMiles(kcal, idioma) }) : undefined, () => abrir("objetivos")],
    hayMenu && fecha.hayEntrada && ["fechas", CalendarDays, textoDeFechas(fecha.inicio, idioma), () => abrir("fechas")],
    hayAnteriores && ["anteriores", History, t(idioma, "menuDia.anteriores.detalle"), () => abrir("anteriores")],
    onVolver && ["volver", Undo2, t(idioma, "menuDia.volver.detalle"), yCerrar(onVolver)],
    onQuitar && ["quitar", X, t(idioma, "menuDia.quitar.detalle"), yCerrar(onQuitar)],
  ].filter(Boolean);
  return (
    <HojaInferior titulo={t(idioma, "menuDia.tuMenu")} cabecera={<TituloDeHoja>{t(idioma, "menuDia.tuMenu")}</TituloDeHoja>} onCerrar={onCerrar} idioma={idioma}>
      <Grupo sinCaja>
        {!filas.length && <FilaTexto>{t(idioma, "menu.sinMenuTodavia")}</FilaTexto>}
        {filas.map(([clave, icono, ayuda, onClick]) => (
          <FilaEntra key={clave} destacada icono={<Icono de={icono} />} titulo={t(idioma, clave === "compartir" ? "exportar.boton" : "menuDia." + clave)} ayuda={ayuda} onClick={onClick} />
        ))}
      </Grupo>
    </HojaInferior>
  );
}

// El día o la semana, cada uno con su botón, que pregunta si como texto o como imagen.
export function HojaDeCompartir({ data, menu, semana, dia, inicio, fechaDelDiaQueSeVe, conCantidades, onCerrar, idioma }) {
  const filas = [
    ["dia", nombreDelDia(dia, fechaDelDiaQueSeVe, idioma), dia],
    ["semana", semanaConFechas(t(idioma, "menu.semana", { n: semana }), inicio, semana, idioma), null],
  ];
  return (
    <HojaInferior titulo={t(idioma, "exportar.boton")} cabecera={<TituloDeHoja>{t(idioma, "exportar.boton")}</TituloDeHoja>} onCerrar={onCerrar} idioma={idioma}>
      <Grupo sinCaja>
        {filas.map(([clave, cual, soloDia]) => (
          <FilaDato key={clave} destacada titulo={t(idioma, "menuDia.compartir." + clave)} ayuda={cual}>
            <BotonCompartir
              construirDocumento={(formato) => documentoMenu(data, menu, semana, idioma, { conCantidades, formato, inicio, soloDia })}
              nombreArchivo={soloDia ? "menu-dia.png" : `menu-semana-${semana}.png`}
              idioma={idioma}
            />
          </FilaDato>
        ))}
      </Grupo>
    </HojaInferior>
  );
}
