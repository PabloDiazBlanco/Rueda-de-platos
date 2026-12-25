// ---------- ui/pantallas.jsx ----------
// Tabla de pantallas: qué se pinta para cada destino del menú lateral (`tab`). Antes eran ~30
// bloques `{tab === "..." && ...}` seguidos dentro del componente principal de app.jsx; ahora cada
// destino es una entrada de PANTALLAS y el componente principal solo elige cuál pintar. `ctx` lleva
// todo lo que necesitan: los datos, el idioma, premium, la navegación y los hooks de ui/estado/.
import React from "react";
import { Utensils, Package, CalendarDays, Database, Layers, Camera, PieChart, ListChecks } from "lucide-react";
import { t } from "i18n";
import { defaultPesoTracking } from "peso";
import { nombreEjercicio } from "entreno-nombres";
import { CATEGORY_META, MACRO_CATS, ESPECIALES_CATS } from "./comun/categorias.js";
import { BigCardGrid, BackLink } from "./comun/tarjetas.jsx";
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

const PANTALLAS = {
  "menus-root": ({ idioma, setTab }) => (
    <BigCardGrid
      onSelect={setTab}
      cards={[
        { key: "menu", label: t(idioma, "drawer.menuCompleto"), desc: t(idioma, "drawer.menuCompleto.desc"), icon: CalendarDays, color: "var(--green)" },
        { key: "menu-simple", label: t(idioma, "drawer.menuSimple"), desc: t(idioma, "drawer.menuSimple.desc"), icon: ListChecks, color: "var(--olive)" },
      ]}
    />
  ),

  // Desde el aviso para descongelar llegan (también al simple) con `params: { dia, visita }`: el día que se enseña al entrar. Se montan
  // de nuevo en cada visita (key), así que el aviso lleva a ese día aunque el menú ya estuviera abierto en otro.
  menu: ({ data, datos, idioma, menuCompleto, catalogo, despensa, params }) => (
    <MenuView
      key={(params && params.visita) || "menu"}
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
      key={(params && params.visita) || "menu-simple"}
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
  despensa: ({ data, idioma, despensa, setTab }) => (
    <DespensaView data={data} despensa={despensa} idioma={idioma} onIrACocinar={() => setTab("cocinar-desde-cocina")} />
  ),

  "config-root": ({ idioma, setTab, premium }) => (
    <BigCardGrid
      onSelect={setTab}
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

  "reparto-comidas": ({ data, idioma, setTab, perfil }) => (
    <>
      <BackLink label={t(idioma, "drawer.configuracionComidas")} onClick={() => setTab("config-root")} />
      <RepartoComidasView perfil={data.perfil} onSave={perfil.savePerfil} idioma={idioma} />
    </>
  ),

  "macros-root": ({ idioma, setTab }) => (
    <>
      <BackLink label={t(idioma, "tab.configuracion")} onClick={() => setTab("config-root")} />
      <BigCardGrid
        onSelect={setTab}
        cards={MACRO_CATS.map((key) => ({ key, label: t(idioma, CATEGORY_META[key].labelKey), icon: CATEGORY_META[key].icon, color: CATEGORY_META[key].color }))}
      />
    </>
  ),

  "especiales-root": ({ idioma, setTab }) => (
    <>
      <BackLink label={t(idioma, "tab.configuracion")} onClick={() => setTab("config-root")} />
      <BigCardGrid
        onSelect={setTab}
        cards={ESPECIALES_CATS.map((key) => ({ key, label: t(idioma, CATEGORY_META[key].labelKey), icon: CATEGORY_META[key].icon, color: CATEGORY_META[key].color }))}
      />
    </>
  ),

  // proteina, carbo, verdura, grasa, desayuno, media_manana, merienda, cerrado, especial: ver
  // PANTALLAS_CATEGORIA (ui/catalogo/categoria.jsx), se añaden a esta tabla más abajo.

  alimentos: ({ data, idioma, setTab, catalogo }) => (
    <div>
      <BackLink label={t(idioma, "tab.configuracion")} onClick={() => setTab("config-root")} />
      <FoodsView
        foods={data.foods || []}
        ingredients={data.ingredients}
        onEdit={(food) => catalogo.setEditingFood({ mode: "edit", food })}
        onNew={() => catalogo.setEditingFood({ mode: "new" })}
        onNewFromPhoto={(photoDataUrl) => catalogo.setEditingFood({ mode: "new", photo: photoDataUrl })}
        onDelete={(food) => catalogo.setConfirmDeleteFood(food)}
        idioma={idioma}
      />
    </div>
  ),

  cocinar: (ctx) => <PantallaCocinar {...ctx} volverA="config-root" etiquetaVolver={t(ctx.idioma, "tab.configuracion")} />,

  // La misma pantalla, pero llegando desde la vitrocerámica de la cocina dibujada: el enlace de vuelta
  // lleva a «¿Qué tengo?» en vez de a Configuración. Es un destino aparte (y no un estado de «de dónde
  // vengo») para que la navegación siga siendo solo elegir un `tab`.
  "cocinar-desde-cocina": (ctx) => <PantallaCocinar {...ctx} volverA="despensa" etiquetaVolver={t(ctx.idioma, "drawer.queTengo")} />,

  combos: ({ data, idioma, setTab, catalogo }) => (
    <div>
      <BackLink label={t(idioma, "tab.configuracion")} onClick={() => setTab("config-root")} />
      <RulesView
        rules={data.rules || []}
        ingredients={data.ingredients}
        onEdit={(rule) => catalogo.setEditingRule({ mode: "edit", rule })}
        onNew={() => catalogo.setEditingRule({ mode: "new" })}
        onDelete={(rule) => catalogo.setConfirmDeleteRule(rule)}
        idioma={idioma}
      />
    </div>
  ),

  // perfil-datos, perfil-documentos y perfil-premium se llegan directos desde el menú lateral
  // (DrawerMenu) — el ☰ del Header, siempre visible, hace de "volver". El seguimiento de peso, las
  // medidas y el resumen mensual son del área Cuerpo (ui/marco/navegacion.js): su barra inferior hace
  // el papel de la antigua tarjeta intermedia «Seguimiento de peso» (peso-root), que se quitó con la
  // navegación por áreas (octubre de 2026), así que ya no llevan enlace de vuelta.

  "perfil-datos": ({ data, idioma, perfil }) => <PerfilView perfil={data.perfil} decisiones={data.decisiones} onSave={perfil.savePerfil} idioma={idioma} />,

  "perfil-peso": ({ data, idioma, setTab, premium, peso }) => (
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
          onGoPremium={() => setTab("perfil-premium")}
          idioma={idioma}
        />
      )}
    </>
  ),

  "perfil-premium": ({ idioma, premium }) => <PremiumView premium={premium} idioma={idioma} />,

  "perfil-resumen": ({ data, datos, idioma, setTab, premium, entreno }) => (
    <ResumenMensualView data={data} datos={datos} premium={premium} entreno={entreno} onGoPremium={() => setTab("perfil-premium")} idioma={idioma} />
  ),

  "perfil-medidas": ({ idioma }) => <MedidasPlaceholderView idioma={idioma} />,

  // Informes cruzados del área Cuerpo (premium): los 15 predefinidos y los favoritos (26-oct-2026).
  "cuerpo-informes": ({ data, datos, idioma, setTab, premium, entreno, cuerpo, navegar }) => (
    <InformesView data={data} datos={datos} premium={premium} entreno={entreno} cuerpo={cuerpo} idioma={idioma} navegar={navegar} onGoPremium={() => setTab("perfil-premium")} />
  ),

  // Constructor de informes (premium): se llega desde Informes; `params.spec` abre un favorito.
  "cuerpo-constructor": ({ data, datos, idioma, setTab, premium, entreno, cuerpo, navegar, params }) => (
    <ConstructorView key={params && params.spec ? JSON.stringify(params.spec) : "nuevo"} data={data} datos={datos} premium={premium} entreno={entreno} cuerpo={cuerpo} idioma={idioma} navegar={navegar} params={params} onGoPremium={() => setTab("perfil-premium")} />
  ),

  // Sueño (gratis): en el menú lateral de Cuerpo, no en la barra.
  "cuerpo-sueno": ({ idioma, cuerpo, navegar }) => <SuenoView cuerpo={cuerpo} idioma={idioma} navegar={navegar} />,

  // Período (I1): solo para perfiles con sexo femenino; en la cuenta, con su permiso propio.
  "cuerpo-periodo": ({ data, idioma, cuerpo }) => <PeriodoView perfil={data.perfil} periodo={cuerpo.periodo} idioma={idioma} />,

  "perfil-documentos": ({ idioma }) => <DocumentosView idioma={idioma} />,

  // Arriba, el aviso de actividad (si lo hay): lo registrado frente a lo declarado aquí. Al final, los pasos
  // de hoy (26-oct-2026).
  "actividad-diaria": ({ data, idioma, perfil, entreno, cuerpo, navegar }) => (
    <ActividadDiariaView
      perfil={data.perfil}
      onSave={perfil.savePerfil}
      idioma={idioma}
      aviso={<AvisoActividad entreno={entreno} data={data} idioma={idioma} navegar={navegar} enActividad />}
      pasos={<Pasos cuerpo={cuerpo} idioma={idioma} navegar={navegar} />}
    />
  ),

  // Con `params: { seccion: "entreno" }` se abre ya en los ajustes de entreno (que viven aquí desde el
  // 25-oct-2026; antes eran el destino `entreno-ajustes`, que ya no existe).
  ajustes: ({ data, idioma, perfil, entreno, cuerpo, olvidarPantalla, params }) => (
    <SettingsView
      perfil={data.perfil} data={data} onSave={perfil.savePerfil} onRepetirCuestionario={perfil.repetirCuestionarioCatalogo}
      entreno={entreno} periodo={cuerpo.periodo} onPeriodoBorrado={() => olvidarPantalla("cuerpo-periodo")} params={params} idioma={idioma}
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
  entreno: ({ data, idioma, entreno, navegar }) => (
    <EntrenarView
      entreno={entreno}
      idioma={idioma}
      navegar={navegar}
      aviso={<><AvisoActividad entreno={entreno} data={data} idioma={idioma} navegar={navegar} /><AvisoGrupos entreno={entreno} idioma={idioma} /></>}
    />
  ),
  "entreno-rutinas": ({ idioma, entreno, navegar }) => <RutinasView entreno={entreno} idioma={idioma} navegar={navegar} />,
  // Editor de una rutina: `params.id` (null = nueva). Se monta de nuevo para cada rutina (key), así no
  // se arrastra la copia que se estaba editando de otra.
  "entreno-rutina": ({ idioma, entreno, navegar, params }) => (
    <EditorRutinaView key={(params && params.id) || "nueva"} entreno={entreno} idioma={idioma} navegar={navegar} params={params} />
  ),
  "entreno-ejercicios": ({ idioma, entreno, navegar }) => (
    <EjerciciosView entreno={entreno} idioma={idioma} onAbrir={(id) => navegar("entreno-ejercicio", { id })} />
  ),
  // Ficha de un ejercicio: `params.id`.
  "entreno-ejercicio": ({ idioma, entreno, navegar, params }) => (
    <FichaEjercicioView key={params && params.id} entreno={entreno} idioma={idioma} navegar={navegar} params={params} />
  ),
  "entreno-historial": ({ idioma, entreno, navegar }) => <HistorialView entreno={entreno} idioma={idioma} navegar={navegar} />,
  // Detalle de una sesión terminada: `params` = { id, inicio } (el inicio dice en qué mes buscarla).
  "entreno-sesion": ({ idioma, entreno, navegar, params }) => (
    <DetalleSesionView key={params && params.id} entreno={entreno} idioma={idioma} navegar={navegar} params={params} onAbrirEjercicio={(id) => navegar("entreno-ejercicio", { id })} />
  ),
  "entreno-progreso": ({ idioma, entreno }) => <ProgresoView entreno={entreno} idioma={idioma} />,
};

Object.keys(PANTALLAS_CATEGORIA).forEach((categoria) => {
  PANTALLAS[categoria] = ({ data, idioma, setTab, catalogo }) => (
    <PantallaCategoria categoria={categoria} data={data} catalogo={catalogo} setTab={setTab} idioma={idioma} />
  );
});

// Todos los destinos que existen (después de añadir las categorías). Lo usa validacion/ para comprobar
// que ninguno se queda fuera de la navegación por áreas (ui/marco/navegacion.js).
export const DESTINOS = Object.keys(PANTALLAS);

// «¿Qué cocino?»: la pantalla premium de sugerencias (o su aviso para quien no tiene premium), con un
// enlace de vuelta que depende de desde dónde se llega (ver los destinos "cocinar" y
// "cocinar-desde-cocina" en PANTALLAS).
function PantallaCocinar({ data, idioma, setTab, premium, catalogo, despensa, volverA, etiquetaVolver }) {
  return (
    <div>
      <BackLink label={etiquetaVolver} onClick={() => setTab(volverA)} />
      {premium.active ? (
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
          onGoPremium={() => setTab("perfil-premium")}
          idioma={idioma}
        />
      )}
    </div>
  );
}

// Destino desconocido: no se pinta nada (igual que antes, cuando ningún `tab === ...` coincidía).
export function Pantalla({ tab, ctx }) {
  const pintar = PANTALLAS[tab];
  return pintar ? pintar(ctx) : null;
}
