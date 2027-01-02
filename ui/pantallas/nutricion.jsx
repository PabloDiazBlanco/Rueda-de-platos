// ---------- ui/pantallas/nutricion.jsx ----------
// Las pantallas de Nutrición: los menús, la compra, la despensa, los platos y el catálogo. Cómo funciona la tabla, en ui/pantallas.jsx.
import React from "react";
import { Utensils, Package, CalendarDays, Layers, Camera, ListChecks } from "lucide-react";
import { t } from "i18n";
import { CATEGORY_META, MACRO_CATS, ESPECIALES_CATS } from "../comun/categorias.js";
import { BigCardGrid } from "../comun/tarjetas.jsx";
import { ICONOS, conCandado } from "../marco/navegacion.js";
import { MenuView } from "../menu/menu-completo.jsx";
import { MenuSimpleView } from "../menu/menu-simple.jsx";
import { CompraView, CompraLimpiezaView } from "../menu/compra.jsx";
import { DespensaView } from "../despensa/despensa.jsx";
import { FoodsView } from "../catalogo/alimentos.jsx";
import { RulesView } from "../catalogo/reglas.jsx";
import { PantallaCategoria, PANTALLAS_CATEGORIA } from "../catalogo/categoria.jsx";
import { PremiumRequiredNotice } from "../premium/premium.jsx";
import { SuggestMealsView } from "../premium/que-cocino.jsx";

const tarjetasDe = (categorias, idioma) => categorias.map((key) => {
  const { labelKey, icon, color } = CATEGORY_META[key];
  return { key, label: t(idioma, labelKey), icon, color };
});

// Una por categoría de platos: proteina, carbo, verdura, grasa, desayuno, media_manana, merienda, cerrado y especial.
const deCategorias = Object.fromEntries(Object.keys(PANTALLAS_CATEGORIA).map((categoria) => [
  categoria,
  ({ data, idioma, catalogo }) => <PantallaCategoria categoria={categoria} data={data} catalogo={catalogo} idioma={idioma} />,
]));

export const PANTALLAS_NUTRICION = {
  "menus-root": ({ idioma, entrar }) => (
    <BigCardGrid
      onSelect={entrar}
      cards={[
        { key: "menu", label: t(idioma, "pantalla.menuCompleto"), desc: t(idioma, "pantalla.menuCompleto.desc"), icon: CalendarDays, color: "var(--green)" },
        { key: "menu-simple", label: t(idioma, "pantalla.menuSimple"), desc: t(idioma, "pantalla.menuSimple.desc"), icon: ListChecks, color: "var(--olive)" },
      ]}
    />
  ),

  // Desde el aviso para descongelar llegan (también al simple) con `params: { dia }`: el día que se enseña al entrar.
  menu: ({ data, datos, idioma, menuCompleto, catalogo, despensa, params, entrar }) => (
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
      onListaCompra={(semana) => entrar("compra", { menu: "completo", semana })}
      idioma={idioma}
    />
  ),

  "menu-simple": ({ data, idioma, menuSimple, params, entrar }) => (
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
      onListaCompra={(semana) => entrar("compra", { menu: "simple", semana })}
      idioma={idioma}
    />
  ),

  // Con `params: { menu, semana }`, la lista de ese menú y esa semana (el botón de cada menú); sin nada, la del último menú usado.
  compra: ({ data, idioma, menuCompleto, menuSimple, despensa, params, entrar }) => (
    <CompraView data={data} menuCompleto={menuCompleto} menuSimple={menuSimple} despensa={despensa} params={params} entrar={entrar} idioma={idioma} />
  ),

  "compra-limpieza": ({ idioma, despensa }) => <CompraLimpiezaView despensa={despensa} idioma={idioma} />,

  // «¿Qué tengo?»: la despensa. La vitrocerámica de su cocina dibujada lleva a «¿Qué cocino?», y la nota de la nevera, a la compra.
  despensa: ({ data, idioma, menuCompleto, menuSimple, despensa, entrar }) => (
    <DespensaView data={data} despensa={despensa} menus={{ menuCompleto, menuSimple }} idioma={idioma} onIrACocinar={() => entrar("cocinar")} onIrALaCompra={() => entrar("compra")} />
  ),

  // Platos: lo que puede salir en los menús.
  "config-root": ({ idioma, entrar, premium }) => (
    <BigCardGrid
      onSelect={entrar}
      cards={[
        { key: "macros-root", label: t(idioma, "nav.macros"), desc: t(idioma, "nav.macros.desc"), icon: Utensils, color: "var(--green)" },
        { key: "especiales-root", label: t(idioma, "nav.comidasEspeciales"), desc: t(idioma, "nav.comidasEspeciales.desc"), icon: Package, color: "var(--rust)" },
        { key: "combos", label: t(idioma, "nav.combinaciones"), desc: t(idioma, "nav.combinaciones.desc"), icon: Layers, color: "var(--olive)" },
        { key: "cocinar", label: t(idioma, "nav.queCocino"), desc: t(idioma, "nav.queCocino.descTuyo"), icon: Camera, color: "var(--rust)", candado: conCandado(ICONOS["que-cocino"], premium) && t(idioma, "inicio.esPremium") },
      ]}
    />
  ),

  "macros-root": ({ idioma, entrar }) => (
    <BigCardGrid onSelect={entrar} cards={tarjetasDe(MACRO_CATS, idioma)} />
  ),

  "especiales-root": ({ idioma, entrar }) => (
    <BigCardGrid onSelect={entrar} cards={tarjetasDe(ESPECIALES_CATS, idioma)} />
  ),

  ...deCategorias,

  combos: ({ data, idioma, catalogo }) => (
    <RulesView
      rules={data.rules || []}
      ingredients={data.ingredients}
      onEdit={(rule) => catalogo.setEditingRule({ mode: "edit", rule })}
      onNew={() => catalogo.setEditingRule({ mode: "new" })}
      onDelete={(rule) => catalogo.setConfirmDeleteRule(rule)}
      idioma={idioma}
    />
  ),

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
