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
import { Apartado, Fila, FilaAccion, FilaInterruptor, Grupo, Nota } from "./filas.jsx";

const avisosDe = (perfil) => ({ pesaje: !!(perfil && perfil.notificacionesPush), descongelar: !!(perfil && perfil.avisoDescongelar) });

// Si en este aparato no llegan los avisos que la cuenta quiere: "recibir" (se puede pedir el permiso), "bloqueado" (el navegador ya no deja) o null.
// Se lee del navegador en cada pintado: es instantáneo, y así refleja el permiso en cuanto se contesta. Lo usa también el buscador, para no
// ofrecer una fila que no sale.
export const avisoDeEsteAparato = (perfil) => avisoEsteAparato({
  quiere: quiereAvisos(avisosDe(perfil)),
  estado: typeof window.estadoAvisosEsteAparato === "function" ? window.estadoAvisosEsteAparato() : "sin-soporte",
});

// Pedir el permiso y, si se da, hacer lo que toque. `estado`: "" | "pidiendo" | "error".
function usePermiso(idioma) {
  const [estado, setEstado] = useState("");
  const [error, setError] = useState("");
  async function pedir(alDarlo) {
    setError("");
    setEstado("pidiendo");
    try {
      await window.requestPushPermission();
      alDarlo();
      setEstado("");
    } catch (err) {
      setEstado("error");
      setError(t(idioma, "perfil.notificaciones.error." + (err.code || "generico")));
    }
  }
  return { pedir, olvidar: () => { setEstado(""); setError(""); }, pidiendo: estado === "pidiendo", error };
}

function ComoVa({ permiso, idioma }) {
  if (permiso.pidiendo) return <Nota estado>{t(idioma, "perfil.notificaciones.pidiendoPermiso")}</Nota>;
  return permiso.error ? <Nota error>{permiso.error}</Nota> : null;
}

// Uno de los dos avisos. `cual`: "pesaje" o "descongelar"; `campo`: dónde se guarda en el perfil.
//
// `perfil` va también como segundo argumento de `onSave` (ui/estado/perfil.js, `savePerfil`): así se manda solo ese campo. Importa sobre todo aquí,
// que se guarda después de esperar el permiso: si entretanto llega un cambio del perfil desde otro aparato, el de aquí ya es viejo, y comparar con
// el de ahora devolvería sus campos a lo de antes.
function InterruptorDeAviso({ cual, campo, titulo, ayuda, perfil, onSave, apuntar, idioma, children }) {
  const permiso = usePermiso(idioma);
  const avisos = avisosDe(perfil);
  function cambiar(activar) {
    if (activar) {
      permiso.pedir(() => {
        onSave({ ...perfil, [campo]: true }, perfil);
        apuntar({ ...avisos, [cual]: true });
      });
      return;
    }
    permiso.olvidar();
    onSave({ ...perfil, [campo]: false }, perfil);
    if (!quiereAvisos({ ...avisos, [cual]: false }) && typeof window.disablePushNotifications === "function") window.disablePushNotifications().catch(() => {});
  }
  const conAlgoDebajo = children || permiso.pidiendo || permiso.error;
  return (
    <FilaInterruptor ajuste={cual} titulo={titulo} ayuda={ayuda} activo={avisos[cual]} ocupada={permiso.pidiendo} onCambio={cambiar}>
      {conAlgoDebajo && <>{children}<ComoVa permiso={permiso} idioma={idioma} /></>}
    </FilaInterruptor>
  );
}

// Lo que queda en el sitio de «Recibir los avisos aquí» cuando este aparato ya puede recibirlos. La fila que se ha tocado desaparece, y el foco con ella: si nadie lo ha
// llevado a otro sitio mientras contestaba el navegador, viene aquí, y así un lector de pantalla dice que ha ido bien.
function YaLlegan({ idioma }) {
  const texto = useRef(null);
  useEffect(() => {
    if (!document.activeElement || document.activeElement === document.body) texto.current.focus({ preventScroll: true });
  }, []);
  return <Fila style={{ padding: "11px 14px" }}><div ref={texto} tabIndex={-1}><Nota estado>{t(idioma, "ajustes.esteAparato.yaLlegan")}</Nota></div></Fila>;
}

// `data`: de donde sale cuándo toca pesarse (`pesoTracking`). `premium`: a quien no lo tiene, el servidor no le manda el recordatorio de pesaje
// (functions/sendWeighInReminders.js), y se le dice. El interruptor funciona igual: si se hace Premium, el aviso llega sin tocar nada.
export function NotificacionesView({ perfil, data, premium, onSave, params, idioma }) {
  const permiso = usePermiso(idioma);
  const [recienPedido, setRecienPedido] = useState(false);
  const aparato = avisoDeEsteAparato(perfil);
  const yaLlegan = recienPedido && !aparato && quiereAvisos(avisosDe(perfil));

  // Apunta este aparato en el buzón ya, sin esperar al efecto de app.jsx, que solo se lanza si cambia el perfil: con «Recibir los avisos aquí» no
  // cambia, y el aparato no se apuntaría hasta la siguiente apertura. Si cambia, el efecto la llama otra vez detrás y no escribe nada (la firma ya
  // está al día). No se espera: sin conexión la escritura queda en cola y la fila no debe quedarse «pidiendo…» por eso. Con los datos de pesaje,
  // como el efecto: si faltaran, el buzón diría «sin seguimiento» y el recordatorio no llegaría.
  function apuntar({ pesaje, descongelar }) {
    if (typeof window.sincronizarBuzonAvisos !== "function") return;
    window.sincronizarBuzonAvisos({ idioma, pesaje, descongelar, ...datosPesajeBuzon({ pesaje, pesoTracking: data && data.pesoTracking }) });
  }

  const comun = { perfil, onSave, apuntar, idioma };
  return (
    <Apartado params={params}>
      <Grupo titulo={t(idioma, "ajustes.notificaciones.avisos")}>
        <InterruptorDeAviso cual="pesaje" campo="notificacionesPush" titulo={t(idioma, "perfil.notificaciones.label")} ayuda={t(idioma, "perfil.notificaciones.ayuda")} {...comun}>
          {premium.sabido && !premium.active && <Nota>{t(idioma, "ajustes.notificaciones.pesajePremium")}</Nota>}
        </InterruptorDeAviso>
        <InterruptorDeAviso cual="descongelar" campo="avisoDescongelar" titulo={t(idioma, "ajustes.descongelar.label")} ayuda={t(idioma, "ajustes.descongelar.ayuda")} {...comun} />
      </Grupo>
      {/* Con el permiso bloqueado no hay nada que tocar: el navegador ya no deja preguntar, así que se explica cómo desbloquearlo. */}
      {aparato && (
        <Grupo titulo={t(idioma, "ajustes.notificaciones.esteAparato")}>
          {aparato === "recibir" ? (
            <FilaAccion
              ajuste="recibir-aqui" titulo={t(idioma, "ajustes.esteAparato.recibirAqui")} ayuda={t(idioma, "ajustes.esteAparato.noLlegan")}
              ocupada={permiso.pidiendo} onClick={() => permiso.pedir(() => { apuntar(avisosDe(perfil)); setRecienPedido(true); })}
            >
              {(permiso.pidiendo || permiso.error) && <ComoVa permiso={permiso} idioma={idioma} />}
            </FilaAccion>
          ) : (
            <Fila ajuste="recibir-aqui" style={{ padding: "11px 14px" }}>
              {t(idioma, "ajustes.esteAparato.recibirAqui")}
              <Nota>{t(idioma, "ajustes.esteAparato.bloqueados")}</Nota>
            </Fila>
          )}
        </Grupo>
      )}
      {yaLlegan && <Grupo titulo={t(idioma, "ajustes.notificaciones.esteAparato")}><YaLlegan idioma={idioma} /></Grupo>}
    </Apartado>
  );
}
