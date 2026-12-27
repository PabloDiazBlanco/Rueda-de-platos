// ---------- ui/pantallas.jsx ----------
// Tabla de pantallas: qué se pinta para cada destino. Cada uno es una entrada de PANTALLAS y el componente
// principal (app.jsx) solo elige cuál pintar. `ctx` lleva todo lo que necesitan: los datos, el idioma, premium, los
// hooks de ui/estado/ y la navegación (`entrar` y `volverA`, ui/estado/navegacion.js, y los `params` del destino).
//
// Ninguna pinta su propia flecha de volver: la pone app.jsx, igual en todas. Y todas se montan de nuevo en cada
// visita, así que no hace falta ninguna `key` para que no se arrastre lo de la anterior.
import React from "react";
import { Utensils, Package, CalendarDays, Database, Layers, Camera, PieChart, ListChecks } from "lucide-react";
import { t } from "i18n";
import { defaultPesoTracking } from "peso";
import { nombreEjercicio } from "entreno-nombres";
import { CATEGORY_META, MACRO_CATS, ESPECIALES_CATS } from "./comun/categorias.js";
import { BigCardGrid } from "./comun/tarjetas.jsx";
import { MenuView } from "./menu/menu-completo.jsx";
import { MenuSimpleView } from "./menu/menu-simple.jsx";
import { DespensaView } from "./despensa/despensa.jsx";
import { FoodsView } from "./catalogo/alimentos.jsx";
import { RulesView } from "./catalogo/reglas.jsx";
import { PantallaCategoria, PANTALLAS_CATEGORIA } from "./catalogo/categoria.jsx";
import { PerfilView, ActividadDiariaView } from "./perfil/perfil.jsx";
import { RepartoComidasView } from "./perfil/reparto-comidas.jsx";
import { PesoView } from "./peso/seguimiento.jsx";
import { ResumenMensualView } from "./peso/resumen-mensual.jsx";
import { MedidasPlaceholderView } from "./peso/medidas.jsx";
import { PremiumView, PremiumRequiredNotice } from "./premium/premium.jsx";
import { SuggestMealsView } from "./premium/que-cocino.jsx";
import { SettingsView } from "./ajustes/ajustes.jsx";
import { CompartirView, FeedbackView, DocumentosView } from "./ajustes/compartir.jsx";
import { EntrenarView } from "./entreno/inicio.jsx";
import { EjerciciosView } from "./entreno/ejercicios.jsx";
import { RutinasView } from "./entreno/rutinas.jsx";
import { EditorRutinaView } from "./entreno/editor-rutina.jsx";
import { HistorialView, DetalleSesionView } from "./entreno/historial.jsx";
import { FichaEjercicioView } from "./entreno/ficha.jsx";
import { ProgresoView } from "./entreno/progreso.jsx";
import { InformesView } from "./cuerpo/informes.jsx";
import { PeriodoView } from "./cuerpo/periodo.jsx";
import { ConstructorView } from "./cuerpo/constructor.jsx";
import { SuenoView } from "./cuerpo/sueno.jsx";
import { Pasos } from "./cuerpo/pasos.jsx";
import { AvisoActividad } from "./entreno/aviso-actividad.jsx";
import { AvisoGrupos } from "./entreno/aviso-grupos.jsx";

const tarjetasDe = (categorias, idioma) => categorias.map((key) => {
  const { labelKey, icon, color } = CATEGORY_META[key];
  return { key, label: t(idioma, labelKey), icon, color };
});

const PANTALLAS = {
  "menus-root": ({ idioma, entrar }) => (
    <BigCardGrid
      onSelect={entrar}
      cards={[
        { key: "menu", label: t(idioma, "drawer.menuCompleto"), desc: t(idioma, "drawer.menuCompleto.desc"), icon: CalendarDays, color: "var(--green)" },
        { key: "menu-simple", label: t(idioma, "drawer.menuSimple"), desc: t(idioma, "drawer.menuSimple.desc"), icon: ListChecks, color: "var(--olive)" },
      ]}
    />
  ),

  // Desde el aviso para descongelar llegan (también al simple) con `params: { dia }`: el día que se enseña al entrar.
  menu: ({ data, datos, idioma, menuCompleto, catalogo, despensa, params }) => (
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
      idioma={idioma}
    />
  ),

  "menu-simple": ({ data, idioma, menuSimple, params }) => (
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
      onToggleMarcadoCompra={menuSimple.toggleMarcadoCompra}
      idioma={idioma}
    />
  ),

  // «¿Qué tengo?»: la despensa. Va directa desde el menú lateral, justo después de Menús. La
  // vitrocerámica de su cocina dibujada lleva a «¿Qué cocino?» (la misma pantalla de siempre).
  despensa: ({ data, idioma, despensa, entrar }) => (
    <DespensaView data={data} despensa={despensa} idioma={idioma} onIrACocinar={() => entrar("cocinar")} />
  ),

  "config-root": ({ idioma, entrar, premium }) => (
    <BigCardGrid
      onSelect={entrar}
      cards={[
        { key: "macros-root", label: t(idioma, "nav.macros"), desc: t(idioma, "nav.macros.desc"), icon: Utensils, color: "var(--green)" },
        { key: "especiales-root", label: t(idioma, "nav.comidasEspeciales"), desc: t(idioma, "nav.comidasEspeciales.desc"), icon: Package, color: "var(--rust)" },
        { key: "combos", label: t(idioma, "nav.combinaciones"), desc: t(idioma, "nav.combinaciones.desc"), icon: Layers, color: "var(--olive)" },
        { key: "alimentos", label: t(idioma, "nav.alimentos"), desc: t(idioma, "nav.alimentos.desc"), icon: Database, color: "var(--coffee)" },
        { key: "cocinar", label: t(idioma, "nav.queCocino"), desc: premium.active ? t(idioma, "nav.queCocino.descTuyo") : t(idioma, "perfilRoot.funcionPremium"), icon: Camera, color: "var(--rust)" },
        { key: "reparto-comidas", label: t(idioma, "perfilView.repartoComidas.titulo"), desc: t(idioma, "drawer.repartoComidas.desc"), icon: PieChart, color: "var(--mustard-dark)" },
      ]}
    />
  ),

  "reparto-comidas": ({ data, idioma, perfil }) => (
    <RepartoComidasView perfil={data.perfil} onSave={perfil.savePerfil} idioma={idioma} />
  ),

  "macros-root": ({ idioma, entrar }) => (
    <BigCardGrid onSelect={entrar} cards={tarjetasDe(MACRO_CATS, idioma)} />
  ),

  "especiales-root": ({ idioma, entrar }) => (
    <BigCardGrid onSelect={entrar} cards={tarjetasDe(ESPECIALES_CATS, idioma)} />
  ),

  // proteina, carbo, verdura, grasa, desayuno, media_manana, merienda, cerrado, especial: ver
  // PANTALLAS_CATEGORIA (ui/catalogo/categoria.jsx), se añaden a esta tabla más abajo.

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
      titulo={t(idioma, "premiumNotice.cocinar.titulo")}
      texto={t(idioma, "premiumNotice.cocinar.texto")}
      onGoPremium={() => entrar("perfil-premium")}
      idioma={idioma}
    />
  )),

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

  "perfil-datos": ({ data, idioma, perfil }) => <PerfilView perfil={data.perfil} decisiones={data.decisiones} onSave={perfil.savePerfil} idioma={idioma} />,

  "perfil-peso": ({ data, idioma, entrar, premium, peso }) => (
    <>
      {premium.active ? (
        <PesoView
          perfil={data.perfil}
          pesoTracking={data.pesoTracking || defaultPesoTracking()}
          onAddPeso={peso.addPesoEntrada}
          onUpdateConfig={peso.actualizarConfigPeso}
          onDismissReminder={peso.descartarRecordatorioHoy}
          onCerrarCiclo={peso.cerrarCicloPeso}
          onPausarCiclo={peso.pausarCiclo}
          onReanudarCiclo={peso.reanudarCiclo}
          idioma={idioma}
        />
      ) : (
        <PremiumRequiredNotice
          titulo={t(idioma, "premiumNotice.peso.titulo")}
          texto={t(idioma, "premiumNotice.peso.texto")}
          onGoPremium={() => entrar("perfil-premium")}
          idioma={idioma}
        />
      )}
    </>
  ),

  "perfil-premium": ({ idioma, premium }) => <PremiumView premium={premium} idioma={idioma} />,

  "perfil-resumen": ({ data, datos, idioma, entrar, premium, entreno }) => (
    <ResumenMensualView data={data} datos={datos} premium={premium} entreno={entreno} onGoPremium={() => entrar("perfil-premium")} idioma={idioma} />
  ),

  "perfil-medidas": ({ idioma }) => <MedidasPlaceholderView idioma={idioma} />,

  // Informes cruzados del área Cuerpo (premium): los 15 predefinidos y los favoritos (26-oct-2026).
  "cuerpo-informes": ({ data, datos, idioma, entrar, premium, entreno, cuerpo }) => (
    <InformesView data={data} datos={datos} premium={premium} entreno={entreno} cuerpo={cuerpo} idioma={idioma} entrar={entrar} onGoPremium={() => entrar("perfil-premium")} />
  ),

  // Constructor de informes (premium): se llega desde Informes; `params.spec` abre un favorito.
  "cuerpo-constructor": ({ data, datos, idioma, entrar, premium, entreno, cuerpo, params }) => (
    <ConstructorView data={data} datos={datos} premium={premium} entreno={entreno} cuerpo={cuerpo} idioma={idioma} params={params} onGoPremium={() => entrar("perfil-premium")} />
  ),

  // Sueño (gratis): en el menú lateral de Cuerpo, no en la barra.
  "cuerpo-sueno": ({ idioma, cuerpo, entrar }) => <SuenoView cuerpo={cuerpo} idioma={idioma} entrar={entrar} />,

  // Período (I1): solo para perfiles con sexo femenino; en la cuenta, con su permiso propio.
  "cuerpo-periodo": ({ data, idioma, cuerpo }) => <PeriodoView perfil={data.perfil} periodo={cuerpo.periodo} idioma={idioma} />,

  "perfil-documentos": ({ idioma }) => <DocumentosView idioma={idioma} />,

  // Arriba, el aviso de actividad (si lo hay): lo registrado frente a lo declarado aquí. Al final, los pasos
  // de hoy (26-oct-2026).
  "actividad-diaria": ({ data, idioma, perfil, entreno, cuerpo, entrar }) => (
    <ActividadDiariaView
      perfil={data.perfil}
      onSave={perfil.savePerfil}
      idioma={idioma}
      aviso={<AvisoActividad entreno={entreno} data={data} idioma={idioma} entrar={entrar} enActividad />}
      pasos={<Pasos cuerpo={cuerpo} idioma={idioma} entrar={entrar} />}
    />
  ),

  // Con `params: { seccion: "entreno" }` se abre ya en los ajustes de entreno (que viven aquí desde el
  // 25-oct-2026; antes eran el destino `entreno-ajustes`, que ya no existe).
  ajustes: ({ data, idioma, perfil, entreno, cuerpo, params }) => (
    <SettingsView
      perfil={data.perfil} data={data} onSave={perfil.savePerfil} onRepetirCuestionario={perfil.repetirCuestionarioCatalogo}
      entreno={entreno} periodo={cuerpo.periodo} params={params} idioma={idioma}
    />
  ),

  compartir: ({ idioma }) => <CompartirView idioma={idioma} />,

  // Ayuda y comentarios. Desde la ficha de un ejercicio llega con `params: { categoria: "ejercicio",
  // ejercicioId }`, y la pantalla ofrece arriba el correo ya rellenado con ese ejercicio.
  feedback: ({ idioma, params, entreno }) => {
    const id = params && params.categoria === "ejercicio" ? params.ejercicioId : null;
    const e = id ? entreno.ejercicioDe(id) : null;
    return <FeedbackView idioma={idioma} ejercicio={id ? { id, nombre: nombreEjercicio(e || id, idioma) } : null} />;
  },

  // ---------- Entrenamiento (octubre de 2026) ----------
  // Las pantallas del área de entreno (ui/entreno/). La sesión en curso no está aquí: es una capa a
  // pantalla completa que pinta app.jsx encima de cualquier pantalla.
  // Arriba, los avisos: el de actividad (lo registrado frente a lo declarado) y el de grupos musculares
  // que llevan 3 semanas sin entrenarse (G8).
  entreno: ({ data, idioma, entreno, entrar }) => (
    <EntrenarView
      entreno={entreno}
      idioma={idioma}
      entrar={entrar}
      aviso={<><AvisoActividad entreno={entreno} data={data} idioma={idioma} entrar={entrar} /><AvisoGrupos entreno={entreno} idioma={idioma} /></>}
    />
  ),
  "entreno-rutinas": ({ idioma, entreno, entrar }) => <RutinasView entreno={entreno} idioma={idioma} entrar={entrar} />,
  // Editor de una rutina: `params.id` (null = nueva).
  "entreno-rutina": ({ idioma, entreno, volverA, params }) => (
    <EditorRutinaView entreno={entreno} idioma={idioma} volverA={volverA} params={params} />
  ),
  "entreno-ejercicios": ({ idioma, entreno, entrar }) => (
    <EjerciciosView entreno={entreno} idioma={idioma} onAbrir={(id) => entrar("entreno-ejercicio", { id })} />
  ),
  // Ficha de un ejercicio: `params.id`.
  "entreno-ejercicio": ({ idioma, entreno, entrar, volverA, params }) => (
    <FichaEjercicioView entreno={entreno} idioma={idioma} entrar={entrar} volverA={volverA} params={params} />
  ),
  "entreno-historial": ({ idioma, entreno, entrar }) => <HistorialView entreno={entreno} idioma={idioma} entrar={entrar} />,
  // Detalle de una sesión terminada: `params` = { id, inicio } (el inicio dice en qué mes buscarla).
  "entreno-sesion": ({ idioma, entreno, entrar, volverA, params }) => (
    <DetalleSesionView entreno={entreno} idioma={idioma} entrar={entrar} volverA={volverA} params={params} />
  ),
  "entreno-progreso": ({ idioma, entreno }) => <ProgresoView entreno={entreno} idioma={idioma} />,
};

Object.keys(PANTALLAS_CATEGORIA).forEach((categoria) => {
  PANTALLAS[categoria] = ({ data, idioma, catalogo }) => (
    <PantallaCategoria categoria={categoria} data={data} catalogo={catalogo} idioma={idioma} />
  );
});

// Todos los destinos que existen (después de añadir las categorías). Lo usa validacion/ para comprobar
// que ninguno se queda fuera de la navegación por áreas (ui/marco/navegacion.js).
export const DESTINOS = Object.keys(PANTALLAS);

export const Pantalla = ({ destino, ctx }) => PANTALLAS[destino](ctx);
