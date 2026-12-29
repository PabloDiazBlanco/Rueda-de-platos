// ---------- app.jsx: raíz de la interfaz ----------
// Punto de entrada que carga cargador-ui.js (desde auth-bootstrap.jsx en la app y desde
// validacion/index.html en las pruebas). Contiene solo el componente principal, que reúne el estado
// de la app (los hooks de ui/estado/), decide si toca la pantalla de carga, el alta o la app, y
// pinta la pantalla en la que se está (ui/estado/navegacion.js y ui/pantallas.jsx). Las pantallas y piezas de
// interfaz viven en ui/ y la lógica pura en logica/ (ver CLAUDE.md, "Arquitectura de módulos").
import React, { useState, useEffect, useRef } from "react";
import { calcularListaCompra } from "comida-calculo";
import { calcularObjetivosPerfil } from "objetivos";
import { fechaISO, esDiaSugeridoPeso, esCambioRadical, calcularTendenciaPeso, evaluarTendencia } from "peso";
import { resumenNutrientesSemana } from "salud-publica";
import { calcularResumenMensual, pesoEnMes } from "resumen-mensual";
import { t, guardarIdiomaLocal } from "i18n";
import { datosPesajeBuzon, destinoDeAviso } from "buzon-avisos";
import { anioDeclarado } from "consentimientos";
import { traerTodosLosIdiomas } from "./ui/comun/idioma-cargado.js";
import { useDatos, usePremium, useCargaInicial, useVersionMayor, useEstadoMotor } from "./ui/estado/datos.js";
import { useMenu, MENU_COMPLETO, MENU_SIMPLE } from "./ui/estado/menu.js";
import { useCatalogo } from "./ui/estado/catalogo.js";
import { usePerfil } from "./ui/estado/perfil.js";
import { usePeso } from "./ui/estado/peso.js";
import { useDespensa } from "./ui/estado/despensa.js";
import { useEntreno } from "./ui/estado/entreno.js";
import { useCuerpo } from "./ui/estado/cuerpo.js";
import { useApariencia } from "./ui/estado/apariencia.js";
import { useOrdenar } from "./ui/estado/ordenar.js";
import { useAvisoPulsado } from "./ui/estado/avisos.js";
import { useNavegacion } from "./ui/estado/navegacion.js";
import { destinoDelIcono } from "./ui/estado/menu-en-uso.js";
import { apuntarIcono } from "./ui/estado/mas-usado.js";
import { useBuscador } from "./ui/estado/buscador.js";
import { borrarRestos } from "./ui/estado/restos.js";
import { ConRecuerdo } from "./ui/comun/recordado.js";
import { useExplicacion } from "./ui/comun/explicaciones-vistas.js";
import { Explicacion } from "./ui/comun/explicacion.jsx";
import { SalirSinGuardar } from "./ui/comun/salir-sin-guardar.jsx";
import { useHayAlgoAMedias } from "./ui/comun/a-medias.js";
import { Shell, Header } from "./ui/marco/cabecera.jsx";
import { pintura } from "./ui/inicio/fondos.js";
import { BotonBuscar } from "./ui/inicio/boton-buscar.jsx";
import { PanelBuscar } from "./ui/inicio/panel-buscar.jsx";
import { BarraInferior, ALTO_BARRA, PIE_DEL_INICIO } from "./ui/marco/barra-inferior.jsx";
import { ProfileOnboarding } from "./ui/onboarding/asistente-perfil.jsx";
import { PantallaAntesDeEmpezar } from "./ui/onboarding/antes-de-empezar.jsx";
import { CatalogoOnboarding } from "./ui/onboarding/cuestionario.jsx";
import { BotonCerrarSesionAlta } from "./ui/comun/cerrar-sesion.jsx";
import { ErrorCarga, ActualizaApp } from "./ui/comun/error-carga.jsx";
import { AvisoMotor } from "./ui/comun/aviso-motor.jsx";
import { AvisoPolitica } from "./ui/comun/aviso-politica.jsx";
import { BackLink } from "./ui/comun/tarjetas.jsx";
import { Pantalla, DESTINOS } from "./ui/pantallas.jsx";
import { BASE, barraDe, explicacionDe, tituloDe } from "./ui/marco/navegacion.js";
import { ModalesCatalogo } from "./ui/catalogo/modales.jsx";
import { SesionEnCurso } from "./ui/entreno/sesion.jsx";
import { PastillaEntreno, ALTO_PASTILLA } from "./ui/entreno/pastilla.jsx";

// Funciones de logica/ que validacion/tests.js recoge del objeto exportado por este archivo.
export { calcularListaCompra };
export { calcularObjetivosPerfil };
export { fechaISO, esDiaSugeridoPeso, esCambioRadical, calcularTendenciaPeso, evaluarTendencia };
export { resumenNutrientesSemana };
export { calcularResumenMensual, pesoEnMes };
// Y las pantallas que existen, para los grupos «Navegación» y «Ajustes».
export { DESTINOS, Pantalla };
// La pantalla «Antes de empezar» (consentimientos y edad mínima): la pinta auth-bootstrap.jsx antes de montar este
// componente, con el mismo módulo de la interfaz que ya ha cargado (cargador-ui.js solo devuelve lo que exporta
// app.jsx). Mientras falte alguna firma, la app no se monta y no lee ni guarda nada.
export { PantallaAntesDeEmpezar };

// Cuánto se espera, con la app ya abierta, antes de traer los textos de los demás idiomas (ms): lo justo para no competir con lo que carga la
// primera pantalla.
const DEMAS_IDIOMAS_TRAS = 5000;

// ---------- Componente principal ----------
export default function RuedaDePlatos() {
  // Abarca toda la carga inicial (datos, los dos menús, la despensa, el entreno y Cuerpo): mientras dura se enseña
  // "Cargando…".
  const [loading, setLoading] = useState(true);
  // Si algo de lo guardado no se ha podido leer (sin conexión al abrir), no se sigue con datos vacíos: se
  // enseña «No se han podido cargar tus datos · Reintentar» (ver useCargaInicial y ui/comun/error-carga.jsx).
  // `null` sin error; «conexion» o «ilegible» (se leyó, pero lo guardado no se puede usar) para el texto.
  const [errorCarga, setErrorCarga] = useState(null);
  // Datos guardados por una versión más nueva de la app (R12, logica/versiones.js): `null` o lo encontrado. Si lo
  // hay, window.storage ya no deja guardar nada y la app entera se cambia por «Actualiza FoodDraft» (abajo).
  const versionMayor = useVersionMayor();
  // Lo que dice el motor de sincronización entre aparatos (R4) de los cambios que van por él: para la cabecera
  // («Se guardará al volver la conexión», «Sin guardar») y para saber si la cuenta se ha eliminado en otro aparato.
  const estadoMotor = useEstadoMotor();

  const premium = usePremium();
  // Los datos principales, por el motor de sincronización (R4, S2b): `datos.hacer` y `datos.actual` son lo que usan los
  // hooks que los cambian (perfil, peso, catálogo, menús), en vez del `setData` de antes.
  const datos = useDatos();
  const { data, idioma, idiomaFallback, cargar: cargarDatos } = datos;
  useEffect(borrarRestos, []);
  // <html lang> con el idioma de la interfaz (el de index.html es fijo, «es»): lo usan los lectores de pantalla,
  // la partición de palabras y el traductor del navegador.
  useEffect(() => { document.documentElement.lang = idioma; }, [idioma]);
  // El idioma del perfil, también en el navegador (`fooddraft:idioma`): las pantallas de antes de abrir la app
  // (bienvenida tras cerrar sesión, verificar el correo, «Antes de empezar») se pintan antes de leer el perfil y solo
  // conocen ese. Antes solo se guardaba al elegirlo en la bienvenida o en Ajustes, así que con el perfil en español y
  // la bienvenida en inglés, «Antes de empezar» salía en inglés (prueba de la etapa 2 de la auditoría). Solo con un
  // perfil leído y con idioma: el de reserva ya es el guardado.
  const idiomaDelPerfil = data && data.perfil && data.perfil.idioma;
  useEffect(() => { if (idiomaDelPerfil) guardarIdiomaLocal(idiomaDelPerfil); }, [idiomaDelPerfil]);
  // Los textos de los demás idiomas, cuando la app ya lleva un rato abierta: así se puede cambiar de idioma sin conexión, y no hacen esperar a
  // nadie. Cada vez que se abre, y no solo la primera, para que la copia del aparato siga a lo publicado.
  const abierta = !loading && !!data;
  useEffect(() => {
    if (!abierta) return undefined;
    const espera = setTimeout(traerTodosLosIdiomas, DEMAS_IDIOMAS_TRAS);
    return () => clearTimeout(espera);
  }, [abierta]);
  const menuCompleto = useMenu(MENU_COMPLETO, data, datos);
  const menuSimple = useMenu(MENU_SIMPLE, data, datos);
  // La despensa recibe `datos` para marcar las comidas: desde R4 (S4b), la marca y lo que descuenta son una sola operación.
  // Y la fecha del menú, para la compra: no cuenta los días anteriores a generarlo.
  const despensa = useDespensa(data, menuCompleto.menu, datos, menuCompleto.fecha);
  const catalogo = useCatalogo(datos);
  const perfil = usePerfil(datos);
  const peso = usePeso(datos);
  const entreno = useEntreno(data);
  const cuerpo = useCuerpo();
  const apariencia = useApariencia(datos);
  const reintentarCarga = useCargaInicial(
    [cargarDatos, menuCompleto.cargar, menuSimple.cargar, despensa.cargar, entreno.cargar, cuerpo.cargar],
    (fallos, { ilegible }) => {
      setErrorCarga(fallos.length === 0 ? null : ilegible ? "ilegible" : "conexion");
      setLoading(false);
    }
  );

  // Buzón de avisos (auditoría de noviembre de 2026, R8): lo que leen las funciones de notificaciones para saber
  // a quién avisar. Se pone al día al abrirse la app y cada vez que cambian el idioma o uno de los dos
  // interruptores de Ajustes (window.sincronizarBuzonAvisos, auth-bootstrap.jsx, que decide qué hacer con
  // logica/buzon-avisos.js). Se llama también con los dos avisos apagados, a propósito: así se repite un borrado
  // del buzón que no llegó (F1), el navegador estrena token tras un cierre de sesión (F2) y se borra el token de
  // antes. Solo con el perfil leído bien de la nube: con un error de carga no se sabe qué quiere la cuenta, y
  // borrar el buzón por un perfil sin leer dejaría sin avisos a todos sus aparatos.
  // Con el recordatorio de pesaje activado, lleva también lo justo del seguimiento de peso (tanda B, M2:
  // datosPesajeBuzon, logica/buzon-avisos.js), para que la función decida sin abrir los datos de la cuenta. Se
  // vigilan esos tres valores sueltos y no `pesoTracking` entero: solo cambian con la primera pesada de un día,
  // al pausar o reanudar, al cambiar la frecuencia y al cerrar el ciclo (no al corregir el peso de hoy, por
  // ejemplo), y con el recordatorio apagado no cambian nunca.
  // En validacion/ no existe el puente con Firebase y no hace nada. Con datos de una versión más nueva de la app
  // (R12) tampoco: esta copia no escribe nada, y el buzón no pasa por window.storage.
  // El idioma, el del perfil aunque sus textos aún no hayan llegado a este aparato: los avisos los escribe el servidor.
  const idiomaDeAvisos = idiomaDelPerfil || idioma;
  const perfilListo = !loading && !errorCarga && !versionMayor && !!(data && data.perfil);
  const avisoPesaje = !!(data && data.perfil && data.perfil.notificacionesPush);
  const avisoDescongelar = !!(data && data.perfil && data.perfil.avisoDescongelar);
  const { pesoVecesSemana, pesoPausado, ultimaPesada } = datosPesajeBuzon({ pesaje: avisoPesaje, pesoTracking: data && data.pesoTracking });
  useEffect(() => {
    if (!perfilListo || typeof window.sincronizarBuzonAvisos !== "function") return;
    window.sincronizarBuzonAvisos({ idioma: idiomaDeAvisos, pesaje: avisoPesaje, descongelar: avisoDescongelar, pesoVecesSemana, pesoPausado, ultimaPesada });
  }, [perfilListo, idiomaDeAvisos, avisoPesaje, avisoDescongelar, pesoVecesSemana, pesoPausado, ultimaPesada]);

  const enLaApp = !loading && !errorCarga && !versionMayor && !estadoMotor.cuentaEliminada && !!(data && data.perfilOnboardingDone);
  const nav = useNavegacion(enLaApp);
  const explicacion = useExplicacion(explicacionDe(nav.destino, premium), nav.visita);
  const ordenar = useOrdenar({ apariencia, perfil: data && data.perfil, enInicio: enLaApp && nav.destino === BASE, idioma });
  const buscador = useBuscador({ visita: nav.visita, enLaApp });
  // Lo que rodea a los iconos del inicio, que lo mide para saber cuántos caben (ui/inicio/medida.js). El pie se monta después que ellos, y con `useRef` no
  // estaría en la primera cuenta.
  const [pie, setPie] = useState(null);
  const marco = { cabecera: useRef(null), aviso: useRef(null), pie };

  // Al pulsar una notificación, a la pantalla de la que habla (ui/estado/avisos.js). Con algo a medio escribir, espera a que se guarde
  // o se cierre: cambiar de pantalla lo borraría. Lo que solo tapa se aparta: la carpeta abierta del inicio se va con él y un entreno
  // en curso se queda en su pastilla, como al minimizarlo.
  const algoAMedias = useHayAlgoAMedias();
  const olvidarAviso = useAvisoPulsado(perfilListo && !!data.perfilOnboardingDone && !algoAMedias, (aviso) => {
    const a = destinoDeAviso(aviso, { hoy: fechaISO(new Date()), completo: menuCompleto.fecha, simple: menuSimple.fecha });
    if (!a) return;
    entreno.ocultarSesion();
    nav.empezar(a.destino, a.params, { deNuevo: true });
  });
  // Irse a otra pantalla con la barra, un icono o la casita olvida el aviso que espera. Guardar una rutina también navega, pero no pasa por aquí, y
  // entonces el aviso sí tiene que llegar a su sitio.
  const elegir = (destino, params = null, alLlegar) => nav.empezar(destino, params, { alMoverse: () => { olvidarAviso(); if (alLlegar) alLlegar(); } });
  // Lo que abre un icono, esté en el inicio, dentro de una carpeta, en una barra o en el buscador; y se apunta, para «Lo más usado».
  const irAlIcono = (icono) => elegir(destinoDelIcono(icono, menuCompleto, menuSimple), null, () => apuntarIcono(icono));
  // Lo que se elige en el buscador lo cierra, aunque ya se esté ahí (Ayuda, abierto desde Ayuda).
  const yCerrar = (ir) => (...que) => { buscador.cerrar(); ir(...que); };

  // Antes que el error de carga: con datos de una versión más nueva, los cargadores también fallan (su lectura no
  // pasa), pero reintentar no lo arreglaría; lo que hace falta es la versión nueva de la app. Los hooks siguen
  // montados debajo, pero nada de lo que intenten guardar llega a la nube (ni lo programado antes del aviso).
  if (versionMayor) {
    return (
      <Shell>
        <ActualizaApp idioma={idioma} />
      </Shell>
    );
  }

  // La cuenta se ha eliminado en otro aparato (con la app abierta o justo al abrirla): el motor ha visto desaparecer sus
  // claves y ha dejado de enviar (para no volver a crearlas). No se sigue enseñando la app como si nada (§5.7 del diseño
  // de R4): sale el error de carga, y en cuanto Authentication confirma que la cuenta ya no existe se cierra la sesión
  // sola (auth-bootstrap.jsx). Va antes que el error de carga normal, que también salta entonces, y sin «Reintentar»:
  // volver a cargar no la trae de vuelta. (Antes de que todas las claves fueran por el motor, R4 · S4b, los cargadores de
  // las que aún no iban tomaban además el «no existe» por una cuenta nueva y la volvían a crear.)
  if (estadoMotor.cuentaEliminada) {
    return (
      <Shell>
        <ErrorCarga idioma={idioma} motivo="eliminada" />
      </Shell>
    );
  }

  if (errorCarga) {
    return (
      <Shell>
        <ErrorCarga idioma={idioma} motivo={errorCarga} onReintentar={() => { setLoading(true); return reintentarCarga(); }} />
      </Shell>
    );
  }

  if (loading || !data) {
    return (
      <Shell>
        <div style={{ padding: 60, textAlign: "center", color: "var(--ink-soft)" }}>{t(idiomaFallback, "loading.cargando")}</div>
      </Shell>
    );
  }

  // Alta en dos tiempos (Tanda 3): primero el asistente de perfil (5 pasos) y, solo si no se saltó,
  // el cuestionario de catálogo (otros 5) — "perfilOnboardingDone" no se marca hasta que el segundo
  // también termina o se salta, así que HistoriaScreen (en auth-bootstrap.jsx, que vigila ese mismo
  // campo para enseñar la pantalla de "por qué existe esta app") sigue apareciendo justo al final
  // de todo, como ya hacía antes de partir esto en dos pantallas. Qué pantalla mostrar se decide
  // con si `data.perfil` ya existe o no — no hace falta ningún campo nuevo para esto: initialData()
  // nunca incluye un "perfil", así que su sola presencia ya significa "el primer asistente terminó".
  // Las dos llevan arriba a la derecha el botón de cerrar sesión, por si se ha entrado con otra cuenta
  // (fuera del alta, cerrar sesión está en Ajustes).
  if (!data.perfilOnboardingDone) {
    if (!data.perfil) {
      return (
        <Shell>
          <BotonCerrarSesionAlta idioma={idiomaFallback} />
          {/* El año de nacimiento ya se declaró en «Antes de empezar» (window.consentimientos, auth-bootstrap.jsx):
              el asistente lo usa y no lo vuelve a preguntar. */}
          <ProfileOnboarding
            onComplete={perfil.guardarPerfilInicial} onSkip={perfil.skipPerfil} idioma={idiomaFallback}
            anioDeclarado={anioDeclarado(window.consentimientos)}
          />
        </Shell>
      );
    }
    return (
      <Shell>
        <BotonCerrarSesionAlta idioma={idioma} />
        <CatalogoOnboarding
          idioma={idioma}
          repartoComidas={data.perfil.repartoComidas}
          onComplete={perfil.completarOnboardingConCatalogo}
          onSkipAll={perfil.saltarCatalogoOnboarding}
        />
      </Shell>
    );
  }

  const { destino, params, entrar, volverA } = nav;
  // La barra del inicio y su fondo, como los tenga puestos la persona.
  const enInicio = destino === BASE;
  const barra = enInicio ? { ...barraDe(BASE), pestanas: ordenar.inicio.barra } : barraDe(destino);
  const hayPastilla = !!entreno.borrador && !entreno.sesionVisible;
  // El punto rojo de «¿Qué tengo?» sale del mismo cálculo que el aviso que hay dentro: si está uno, está el otro. Cerrar el de dentro no lo apaga,
  // porque lo que se acaba se sigue acabando.
  const avisos = { despensa: despensa.alertas.length > 0 };
  // `datos` (el hook): las pantallas que leen comidas de meses que no son el actual ni el anterior los piden con él (R4, S5b).
  const ctx = { marco, data, datos, idioma, premium, entrar, empezar: elegir, irAlIcono, avisos, volverA, params, menuCompleto, menuSimple, catalogo, perfil, peso, despensa, entreno, cuerpo, apariencia, ordenar,
    irAOrdenar: (que) => elegir(BASE, null, () => ordenar.entrar(que)), abrirBuscador: buscador.abrir };

  return (
    <Shell enInicio={enInicio} fondo={enInicio ? pintura(apariencia.fondo).background : undefined}>
      <Header
        caja={marco.cabecera} titulo={tituloDe(destino)} visita={nav.visita} onInicio={enInicio ? null : () => elegir(BASE)}
        onListo={ordenar.activo ? ordenar.salir : null} explicacion={explicacion} estadoMotor={estadoMotor} idioma={idioma}
      />
      {enInicio && !ordenar.activo && <BotonBuscar onClick={buscador.abrir} idioma={idioma} />}

      {/* Con barra (y con la pastilla del entreno en curso), <main> deja libre abajo lo que ocupan, para que lo último de cada pantalla no quede
          escondido detrás. El inicio pone sus propios márgenes: sus páginas van de lado a lado, y el pie ocupa su sitio. */}
      <main style={enInicio ? { flex: "1 0 auto", display: "flex", flexDirection: "column" } : { padding: "20px var(--margen)", paddingBottom: `calc(${(barra ? ALTO_BARRA : 60) + (hayPastilla ? ALTO_PASTILLA : 0)}px + env(safe-area-inset-bottom))` }}>
        <div ref={marco.aviso} style={enInicio ? { padding: "10px var(--margen) 0" } : undefined}><AvisoPolitica idioma={idioma} /></div>
        {nav.flecha && <BackLink label={t(idioma, nav.flecha)} onClick={nav.volver} />}
        {explicacion && explicacion.abierta && <Explicacion key={explicacion.clave} texto={explicacion.clave} traidas={explicacion.traidas} onQuitar={explicacion.quitar} idioma={idioma} />}
        <ConRecuerdo value={nav.recordado}>
          <Pantalla key={nav.visita} destino={destino} ctx={ctx} />
        </ConRecuerdo>
      </main>

      <div ref={setPie} style={enInicio ? PIE_DEL_INICIO : undefined}>
        <BarraInferior barra={barra} destino={destino} irAlIcono={irAlIcono} avisos={avisos} ordenar={ordenar} premium={premium} perfil={data.perfil} idioma={idioma} />
        <PastillaEntreno entreno={entreno} idioma={idioma} hayBarra={!!barra} enElPie={enInicio} />
      </div>

      {buscador.abierto && (
        <PanelBuscar
          alCampo={buscador.alCampo} perfil={data.perfil} periodo={cuerpo.periodo} premium={premium} avisos={avisos}
          onIr={yCerrar(irAlIcono)} onEntrar={yCerrar(elegir)} onCerrar={buscador.cerrar} idioma={idioma}
        />
      )}

      <ModalesCatalogo catalogo={catalogo} data={data} idioma={idioma} />

      {/* El aviso discreto de un cambio descartado porque lo que editaba se había borrado en otro aparato (D-R4-2). */}
      <AvisoMotor idioma={idioma} />

      {/* El entreno en curso: una capa a pantalla completa encima de cualquier pantalla (ver
          ui/entreno/sesion.jsx); al minimizarla queda la pastilla. */}
      {entreno.sesionVisible && <SesionEnCurso entreno={entreno} idioma={idioma} onFicha={(id) => entrar("entreno-ejercicio", { id })} onGuardado={(s) => nav.abrirLoGuardado("entreno-sesion", { id: s.id, inicio: s.inicio })} />}

      {nav.pregunta && <SalirSinGuardar onSeguir={nav.pregunta.seguir} onSalir={nav.pregunta.salir} idioma={idioma} />}
    </Shell>
  );
}
