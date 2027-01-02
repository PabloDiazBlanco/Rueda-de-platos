// ---------- ui/ajustes/notificaciones.jsx ----------
// Ajustes › Notificaciones: los dos avisos de la app y si este aparato los recibe.
//
// Los interruptores son de la **cuenta** y se encienden por separado, pero el permiso y el buzón son los mismos para los dos, y el permiso lo da
// cada **aparato** (logica/buzon-avisos.js; documentacion/backend.md). De ahí lo que no se ve a primera vista:
// - Al apagar uno, este aparato solo deja de estar apuntado si el otro también está apagado.
// - En un aparato que no ha dado el permiso, el interruptor sale encendido y no llega nada: se dice, y «Recibir los avisos aquí» pide el permiso y
//   apunta el aparato sin tocar los interruptores. Apagar y encender borraría el buzón entero y dejaría sin avisos a los demás aparatos.
import React, { useEffect, useRef, useState } from "react";
import { t } from "i18n";
import { quiereAvisos, avisoEsteAparato, datosPesajeBuzon } from "buzon-avisos";
import { BellOff, BellPlus, Check, Smartphone, Snowflake } from "lucide-react";
import { Apartado, Circulo, FilaAccion, FilaDato, FilaInterruptor, Grupo, Nota } from "./filas.jsx";
import { CIRCULO } from "./tema.js";

const avisosDe = (perfil) => ({ pesaje: !!(perfil && perfil.notificacionesPush), descongelar: !!(perfil && perfil.avisoDescongelar) });

const estadoAqui = () => (typeof window.estadoAvisosEsteAparato === "function" ? window.estadoAvisosEsteAparato() : "sin-soporte");

// Si en este aparato no llegan los avisos que la cuenta quiere: "recibir" (se puede pedir el permiso), "bloqueado" (el navegador ya no deja) o null.
// Se lee del navegador en cada pintado: es instantáneo, y así refleja el permiso en cuanto se contesta. Lo usa también el buscador, para no
// ofrecer una fila que no sale.
export const avisoDeEsteAparato = (perfil) => avisoEsteAparato({
  quiere: quiereAvisos(avisosDe(perfil)),
  estado: estadoAqui(),
});

// Pedir el permiso y, si se da, hacer lo que toque. `como`: cómo va la petición de cada sitio desde el que se pide, `{ pidiendo }` o `{ error }`, por su
// clave: los dos interruptores y «recibir». Están juntas porque el fallo de una cuenta para toda la pantalla: con el permiso ya dado, el navegador
// puede no conseguir el identificador de los avisos (`token-failed`), y entonces no se puede decir que lleguen. Si una va bien, este aparato ya puede
// recibirlos, y los fallos de las otras sobran.
function usePermisos(idioma) {
  const [como, setComo] = useState({});
  async function pedir(cual, alDarlo) {
    setComo((antes) => ({ ...antes, [cual]: { pidiendo: true } }));
    try {
      await window.requestPushPermission();
      alDarlo();
      setComo((antes) => Object.fromEntries(Object.entries(antes).filter(([otra, { pidiendo }]) => otra !== cual && pidiendo)));
    } catch (err) {
      setComo((antes) => ({ ...antes, [cual]: { error: t(idioma, "perfil.notificaciones.error." + (err.code || "generico")) } }));
    }
  }
  const olvidar = (cual) => setComo(({ [cual]: fuera, ...resto }) => resto);
  return { pedir, olvidar, de: (cual) => como[cual] || {}, hayFallo: Object.values(como).some(({ error }) => error) };
}

function ComoVa({ permiso, idioma }) {
  if (permiso.pidiendo) return <Nota estado>{t(idioma, "perfil.notificaciones.pidiendoPermiso")}</Nota>;
  return permiso.error ? <Nota error>{permiso.error}</Nota> : null;
}

// Una báscula de baño, vista desde arriba: lucide no tiene ninguna. Con su mismo trazo.
const Bascula = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="4" y="4" width="16" height="16" rx="4" /><path d="M8 9a5.5 5.5 0 0 1 8 0l-2 2.5h-4z" />
  </svg>
);

// Lo que sale debajo de una fila con círculo, a la altura de su nombre: el círculo (44) y el hueco (12).
const BajoElNombre = ({ children }) => <div style={{ display: "grid", gap: 6, paddingLeft: 56 }}>{children}</div>;

// Uno de los dos avisos. `cual`: "pesaje" o "descongelar"; `campo`: dónde se guarda en el perfil.
//
// `perfil` va también como segundo argumento de `onSave` (ui/estado/perfil.js, `savePerfil`): así se manda solo ese campo. Importa sobre todo aquí,
// que se guarda después de esperar el permiso: si entretanto llega un cambio del perfil desde otro aparato, el de aquí ya es viejo, y comparar con
// el de ahora devolvería sus campos a lo de antes.
function InterruptorDeAviso({ cual, campo, icono, titulo, ayuda, perfil, onSave, apuntar, permisos, idioma, children }) {
  const permiso = permisos.de(cual);
  const avisos = avisosDe(perfil);
  function cambiar(activar) {
    if (activar) {
      permisos.pedir(cual, () => {
        onSave({ ...perfil, [campo]: true }, perfil);
        apuntar({ ...avisos, [cual]: true });
      });
      return;
    }
    permisos.olvidar(cual);
    onSave({ ...perfil, [campo]: false }, perfil);
    if (!quiereAvisos({ ...avisos, [cual]: false }) && typeof window.disablePushNotifications === "function") window.disablePushNotifications().catch(() => {});
  }
  const conAlgoDebajo = children || permiso.pidiendo || permiso.error;
  return (
    <FilaInterruptor ajuste={cual} icono={icono} destacada titulo={titulo} ayuda={ayuda} activo={avisos[cual]} ocupada={permiso.pidiendo} onCambio={cambiar}>
      {conAlgoDebajo && <BajoElNombre>{children}<ComoVa permiso={permiso} idioma={idioma} /></BajoElNombre>}
    </FilaInterruptor>
  );
}

// Cuando este aparato ya los recibe. `reciente`: se acaba de tocar «Recibir los avisos aquí», que desaparece, y el foco con ella: si nadie lo ha llevado a otro
// sitio mientras contestaba el navegador, viene aquí, y así un lector de pantalla dice que ha ido bien.
function LleganAqui({ reciente, idioma }) {
  const fila = useRef(null);
  useEffect(() => {
    if (reciente && (!document.activeElement || document.activeElement === document.body)) fila.current.focus({ preventScroll: true });
  }, [reciente]);
  return (
    <div ref={fila} tabIndex={-1} role={reciente ? "status" : undefined}>
      <FilaDato destacada icono={<Circulo><Check size={21} /></Circulo>} titulo={t(idioma, "ajustes.notificaciones.llegan")} ayuda={t(idioma, "ajustes.notificaciones.permiso")} />
    </div>
  );
}

// Lo de los iPhone, una sola vez y para los dos avisos. Sale en todos los aparatos: desde el ordenador también se encienden los del móvil.
const NotaDelIPhone = ({ idioma }) => (
  <div style={{ display: "flex", alignItems: "flex-start", gap: 11, padding: "13px 15px", borderRadius: 16, background: CIRCULO.neutro.fondo, color: CIRCULO.neutro.color }}>
    <Smartphone size={22} aria-hidden="true" style={{ flexShrink: 0 }} />
    <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45 }}>
      <b style={{ color: "var(--ink)" }}>{t(idioma, "ajustes.notificaciones.iphone")}</b> {t(idioma, "ajustes.notificaciones.iphoneTexto")}
    </p>
  </div>
);

// `data`: de donde sale cuándo toca pesarse (`pesoTracking`). `premium`: a quien no lo tiene, el servidor no le manda el recordatorio de pesaje
// (functions/sendWeighInReminders.js), y se le dice. El interruptor funciona igual: si se hace Premium, el aviso llega sin tocar nada.
export function NotificacionesView({ perfil, data, premium, onSave, params, idioma }) {
  const permisos = usePermisos(idioma);
  const recibir = permisos.de("recibir");
  const [recienPedido, setRecienPedido] = useState(false);
  const quiere = quiereAvisos(avisosDe(perfil));
  // Con el permiso ya dado, la fila se queda mientras se pide y si algo falla, para reintentarlo desde ella.
  const aparato = avisoDeEsteAparato(perfil) || (quiere && (recibir.pidiendo || recibir.error) ? "recibir" : null);
  const llegan = quiere && !aparato && estadoAqui() === "concedido" && !permisos.hayFallo;

  // Apunta este aparato en el buzón ya, sin esperar al efecto de app.jsx, que solo se lanza si cambia el perfil: con «Recibir los avisos aquí» no
  // cambia, y el aparato no se apuntaría hasta la siguiente apertura. Si cambia, el efecto la llama otra vez detrás y no escribe nada (la firma ya
  // está al día). No se espera: sin conexión la escritura queda en cola y la fila no debe quedarse «pidiendo…» por eso. Con los datos de pesaje,
  // como el efecto: si faltaran, el buzón diría «sin seguimiento» y el recordatorio no llegaría.
  function apuntar({ pesaje, descongelar }) {
    if (typeof window.sincronizarBuzonAvisos !== "function") return;
    window.sincronizarBuzonAvisos({ idioma, pesaje, descongelar, ...datosPesajeBuzon({ pesaje, pesoTracking: data && data.pesoTracking }) });
  }

  const comun = { perfil, onSave, apuntar, permisos, idioma };
  return (
    <Apartado params={params}>
      <Grupo rotulo={t(idioma, "ajustes.notificaciones.avisos")}>
        <InterruptorDeAviso cual="pesaje" campo="notificacionesPush" icono={<Circulo {...CIRCULO.peso}><Bascula size={21} /></Circulo>} titulo={t(idioma, "perfil.notificaciones.label")} ayuda={t(idioma, "perfil.notificaciones.ayuda")} {...comun}>
          {premium.sabido && !premium.active && <Nota>{t(idioma, "ajustes.notificaciones.pesajePremium")}</Nota>}
        </InterruptorDeAviso>
        <InterruptorDeAviso cual="descongelar" campo="avisoDescongelar" icono={<Circulo {...CIRCULO.hielo}><Snowflake size={21} /></Circulo>} titulo={t(idioma, "ajustes.descongelar.label")} ayuda={t(idioma, "ajustes.descongelar.ayuda")} {...comun} />
      </Grupo>
      {/* Con el permiso bloqueado no hay nada que tocar: el navegador ya no deja preguntar, así que se explica cómo desbloquearlo. */}
      {aparato && (
        <Grupo rotulo={t(idioma, "ajustes.notificaciones.esteAparato")}>
          {aparato === "recibir" ? (
            <FilaAccion
              ajuste="recibir-aqui" icono={<Circulo><BellPlus size={21} /></Circulo>} titulo={t(idioma, "ajustes.esteAparato.recibirAqui")} ayuda={t(idioma, "ajustes.esteAparato.noLlegan")}
              ocupada={recibir.pidiendo} onClick={() => permisos.pedir("recibir", () => { apuntar(avisosDe(perfil)); setRecienPedido(true); })}
            >
              {(recibir.pidiendo || recibir.error) && <BajoElNombre><ComoVa permiso={recibir} idioma={idioma} /></BajoElNombre>}
            </FilaAccion>
          ) : (
            <FilaDato
              ajuste="recibir-aqui" destacada icono={<Circulo fondo="var(--rust-soft)" color="var(--rust)"><BellOff size={21} /></Circulo>}
              titulo={t(idioma, "ajustes.esteAparato.recibirAqui")} ayuda={t(idioma, "ajustes.esteAparato.bloqueados")}
            />
          )}
        </Grupo>
      )}
      {llegan && <Grupo rotulo={t(idioma, "ajustes.notificaciones.esteAparato")}><LleganAqui reciente={recienPedido} idioma={idioma} /></Grupo>}
      <NotaDelIPhone idioma={idioma} />
    </Apartado>
  );
}
