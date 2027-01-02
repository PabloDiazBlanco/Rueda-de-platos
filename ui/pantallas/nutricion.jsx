// ---------- ui/pantallas/nutricion.jsx ----------
// Las pantallas de Nutrición: los menús, la compra, la despensa, los platos y el catálogo. Cómo funciona la tabla, en ui/pantallas.jsx.
import React from "react";
import { t } from "i18n";
import { ICONOS, conCandado } from "../marco/navegacion.js";
import { MenuView } from "../menu/menu-completo.jsx";
import { MenuSimpleView } from "../menu/menu-simple.jsx";
import { CompraView, CompraLimpiezaView } from "../menu/compra.jsx";
import { DespensaView } from "../despensa/despensa.jsx";
import { FoodsView } from "../catalogo/alimentos.jsx";
import { RulesView } from "../catalogo/reglas.jsx";
import { MesaDePlatos } from "../catalogo/mesa.jsx";
import { PantallaCategoria, PANTALLAS_CATEGORIA } from "../catalogo/categoria.jsx";
import { PremiumRequiredNotice } from "../premium/premium.jsx";
import { SuggestMealsView } from "../premium/que-cocino.jsx";

// Una por categoría de platos: proteina, carbo, verdura, grasa, desayuno, media_manana, merienda, cerrado y especial.
const deCategorias = Object.fromEntries(Object.keys(PANTALLAS_CATEGORIA).map((categoria) => [
  categoria,
  ({ data, idioma, catalogo, params, empezar }) => <PantallaCategoria categoria={categoria} data={data} catalogo={catalogo} params={params} empezar={empezar} idioma={idioma} />,
]));

export const PANTALLAS_NUTRICION = {
  // Los dos menús: se pasa de uno a otro con «Completo / Simple», que empieza de nuevo en la otra pantalla (`empezar`).
  // Desde el aviso para descongelar llegan (también al simple) con `params: { dia }`: el día que se enseña al entrar.
  menu: ({ data, datos, idioma, menuCompleto, catalogo, despensa, params, entrar, empezar }) => (
    <MenuView
      diaPedido={params && params.dia}
      datos={datos}
      menu={menuCompleto.menu}
      onGenerate={menuCompleto.generar}
      generando={menuCompleto.generando}
      onUndo={menuCompleto.deshacer}
      puedeDeshacer={menuCompleto.puedeDeshacer}
      menuWeek={menuCompleto.semana}
      setMenuWeek={menuCompleto.setSemana}
      fecha={menuCompleto.fecha}
      onInicio={menuCompleto.ponerInicio}
      onRepetir={menuCompleto.repetir}
      history={menuCompleto.historial}
      data={data}
      onUpdateMeal={menuCompleto.updateMeal}
      objetivos={data.objetivos}
      onUpsertRule={catalogo.upsertRule}
      despensa={despensa}
      irA={empezar}
      onListaCompra={(semana) => entrar("compra", { menu: "completo", semana })}
      idioma={idioma}
    />
  ),

  "menu-simple": ({ data, idioma, menuSimple, params, entrar, empezar }) => (
    <MenuSimpleView
      diaPedido={params && params.dia}
      menu={menuSimple.menu}
      onGenerate={menuSimple.generar}
      generando={menuSimple.generando}
      onUndo={menuSimple.deshacer}
      puedeDeshacer={menuSimple.puedeDeshacer}
      menuWeek={menuSimple.semana}
      setMenuWeek={menuSimple.setSemana}
      fecha={menuSimple.fecha}
      onInicio={menuSimple.ponerInicio}
      onRepetir={menuSimple.repetir}
      history={menuSimple.historial}
      data={data}
      irA={empezar}
      onListaCompra={(semana) => entrar("compra", { menu: "simple", semana })}
      idioma={idioma}
    />
  ),

  // Con `params: { menu, semana }`, la lista de ese menú y esa semana; sin nada, la del último menú usado.
  compra: ({ data, idioma, menuCompleto, menuSimple, despensa, params, entrar }) => (
    <CompraView data={data} menuCompleto={menuCompleto} menuSimple={menuSimple} despensa={despensa} params={params} entrar={entrar} idioma={idioma} />
  ),

  "compra-limpieza": ({ idioma, despensa }) => <CompraLimpiezaView despensa={despensa} idioma={idioma} />,

  // «¿Qué tengo?»: la despensa. La vitrocerámica de su cocina dibujada lleva a «¿Qué cocino?», y la nota de la nevera, a la compra.
  despensa: ({ data, idioma, menuCompleto, menuSimple, despensa, entrar }) => (
    <DespensaView data={data} despensa={despensa} menus={{ menuCompleto, menuSimple }} idioma={idioma} onIrACocinar={() => entrar("cocinar")} onIrALaCompra={() => entrar("compra")} />
  ),

  // Platos: lo que puede salir en los menús, con la mesa puesta.
  "config-root": ({ data, idioma, catalogo, entrar, premium }) => (
    <MesaDePlatos data={data} catalogo={catalogo} entrar={entrar} candado={conCandado(ICONOS["que-cocino"], premium) && t(idioma, "inicio.esPremium")} idioma={idioma} />
  ),

  ...deCategorias,

  combos: ({ data, idioma, catalogo }) => <RulesView data={data} catalogo={catalogo} idioma={idioma} />,

  // «¿Qué cocino?»: la pantalla premium de sugerencias, o su aviso para quien no tiene premium.
  cocinar: ({ data, idioma, entrar, premium, catalogo, despensa }) => (premium.active ? (
    <SuggestMealsView
      data={data}
      despensa={despensa}
      onGuardarComoCerrado={(sugerencia) => {
        // Sin `blockId`: el grupo de cerrados lo elige la operación al guardarse (crearPlatoCerrado,
        // logica/datos-operaciones.js), y si la cuenta aún no tiene ninguno (las creadas desde el 14-sep), lo crea.
        // Hasta el diseño 14 (grupos del catálogo) aquí se salía sin hacer nada si no había grupo.
        catalogo.setEditing({
          mode: "new",
          category: "cerrado",
          ingredient: { name: sugerencia.nombre, composicion: sugerencia.composicion },
        });
      }}
      idioma={idioma}
    />
  ) : (
    <PremiumRequiredNotice
      premium={premium}
      titulo={t(idioma, "premiumNotice.cocinar.titulo")}
      texto={t(idioma, "premiumNotice.cocinar.texto")}
      onGoPremium={() => entrar("perfil-premium")}
      idioma={idioma}
    />
  )),

  alimentos: ({ data, idioma, catalogo }) => (
    <FoodsView
      foods={data.foods || []}
      ingredients={data.ingredients}
      onEdit={(food) => catalogo.setEditingFood({ mode: "edit", food })}
      onNew={() => catalogo.setEditingFood({ mode: "new" })}
      onNewFromPhoto={(photoDataUrl) => catalogo.setEditingFood({ mode: "new", photo: photoDataUrl })}
      onDelete={(food) => catalogo.setConfirmDeleteFood(food)}
      idioma={idioma}
    />
  ),
};
