// ---------- ui/ajustes/periodo.jsx ----------
// El permiso para guardar el período, en Ajustes › Privacidad: cuándo se dio y retirarlo. Aparte del de salud, porque retirar este no cuesta la
// cuenta: borra los días y ya está. Los fallos de aquí se quedan en la consola, sin registro de errores (logica/registro-errores.js). Se llama
// `periodo.jsx` a propósito: es el nombre que el servidor tampoco escribe nunca, si algún día la app se lo mandara (functions/registrarError.js).
import React, { useState, useEffect, useRef } from "react";
import { t } from "i18n";
import { fechaDeFirma } from "consentimientos";
import { queHacerConLaCopia } from "periodo";
import { leerCopiaPeriodo, quitarCopiaPeriodo } from "../cuerpo/periodo.jsx";
import { ModalShell, ModalBtn } from "../comun/modal.jsx";
import { FUENTE_TEXTO } from "../estilos.js";
import { DescargarAntes } from "./descargar.jsx";
import { FilaAccion, FilaTexto, Grupo, Nota } from "./filas.jsx";

const estiloVentana = { fontFamily: FUENTE_TEXTO, fontSize: 13.5, lineHeight: 1.5, color: "var(--ink)", margin: "0 0 10px" };
const estiloBotones = { display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 };

// Un borrado que se cortó antes de firmar la retirada: se firma al abrir Ajustes, la portada o este apartado. No se puede dejar solo para quien
// entre en Privacidad: la firma quedaría sin poner.
export function useCompletarRetirada(periodo) {
  useEffect(() => {
    periodo.completarRetirada().catch((e) => console.warn("Queda una firma por completar:", (e && (e.code || e.message)) || e));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- una vez, al abrir; lo que se retira desde aquí ya se firma
  }, []);
}

// La copia de antes que queda en este aparato sin que nunca se haya dado el permiso, si tiene algún día apuntado.
function copiaPorBorrar({ doc }) {
  const copia = queHacerConLaCopia(doc) === "esperar" ? leerCopiaPeriodo() : null;
  return copia && copia.regla.length + copia.relaciones.length > 0 ? copia : null;
}
// ¿Sale algo del período en Privacidad? Lo pregunta el buscador, para no ofrecer lo que no está.
export const hayPeriodoQueRetirar = (periodo) => periodo.permiso.activo || !!copiaPorBorrar(periodo);

// La ventana de retirar el permiso del período. `visto` es el permiso que había al abrirla: si entretanto otro aparato lo ha vuelto a
// dar, no se borra lo nuevo sin decirlo, y solo al pulsar otra vez se retira el de ahora. «Borrado» sale solo cuando ha contestado
// el servidor.
//
// Mientras espera, la ventana no se cierra, pero **no para siempre**: con una red que ni contesta ni falla, el SDK puede esperar
// minutos. Pasado `ESPERA_BORRADO` se dice que no se ha podido confirmar, que es la verdad, y se deja cerrar o repetir (repetirlo no
// hace daño, aunque si lo que no contesta es una escritura, la nueva espera a que esa termine). Aquel intento sigue: si acaba bien,
// sale «borrado», también con la ventana cerrada; si acaba mal, solo se dice si no hay otro después. Por eso mientras quede uno en
// marcha el botón dice «Cerrar» y no «Cancelar»: ya no se puede parar, y el período se borrará cuando conteste la red.
const ESPERA_BORRADO = 20 * 1000;
function VentanaRetirarPeriodo({ periodo, idioma, onCerrar, onHecho }) {
  const [visto, setVisto] = useState(periodo.permiso); // null: el de ahora
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState(null); // la clave del texto, o null
  const [enMarcha, setEnMarcha] = useState(0); // intentos que aún no han terminado, también los que ya no se esperan
  const intento = useRef(0);
  const reloj = useRef(null);
  useEffect(() => () => clearTimeout(reloj.current), []);

  function acabar(claveError) {
    clearTimeout(reloj.current);
    setError(claveError);
    setBorrando(false);
  }
  async function borrar() {
    if (borrando) return;
    const este = ++intento.current;
    setError(null);
    setBorrando(true);
    setEnMarcha((n) => n + 1);
    reloj.current = setTimeout(() => acabar("ajustes.privacidad.periodoSinRespuesta"), ESPERA_BORRADO);
    try {
      if (await periodo.retirar(visto || periodo.permiso)) {
        onHecho();
        return;
      }
      if (este !== intento.current) return;
      setVisto(null);
      acabar("ajustes.privacidad.periodoOtroPermiso");
    } catch (e) {
      console.warn("No se ha podido confirmar el borrado:", (e && (e.code || e.message)) || e);
      if (este === intento.current) acabar("ajustes.privacidad.periodoSinRespuesta");
    } finally {
      setEnMarcha((n) => n - 1);
    }
  }

  const cerrar = () => { if (!borrando) onCerrar(); };
  return (
    <ModalShell onClose={cerrar} title={t(idioma, "ajustes.privacidad.periodoTitulo")}>
      <p style={estiloVentana}>{t(idioma, "ajustes.privacidad.periodoTexto")}</p>
      <DescargarAntes idioma={idioma} />
      {error && <div style={{ marginTop: 12 }}><Nota error>{t(idioma, error)}</Nota></div>}
      <div style={estiloBotones}>
        <ModalBtn onClick={cerrar} variant="ghost" disabled={borrando}>{t(idioma, enMarcha && !borrando ? "common.cerrar" : "common.cancelar")}</ModalBtn>
        <ModalBtn onClick={borrar} variant="danger" disabled={borrando}>
          {t(idioma, borrando ? "ajustes.privacidad.periodoBorrando" : "ajustes.privacidad.periodoBorrar")}
        </ModalBtn>
      </div>
    </ModalShell>
  );
}

// Cuándo se dio el permiso: la fecha de su firma, con la hora del servidor. `undefined` mientras se lee; null si no se ha podido
// (sale «—», sin inventarla).
function useFechaDelPermiso({ activo, firma }) {
  const [fecha, setFecha] = useState(undefined);
  useEffect(() => {
    if (!activo) return undefined;
    let vigente = true;
    window.leerFirmaPeriodo(firma)
      .then((f) => (f && f.fecha && typeof f.fecha.toDate === "function" ? f.fecha.toDate() : null))
      .catch((e) => {
        console.warn("No se ha podido leer la fecha de una firma:", (e && (e.code || e.message)) || e);
        return null;
      })
      .then((f) => { if (vigente) setFecha(f); });
    return () => { vigente = false; };
  }, [activo, firma]);
  return fecha;
}

// Sale siempre que el permiso esté activo, **también si el perfil ya no es de mujer**: Período ya no se ve, y si no saliera aquí no habría forma de
// borrarlo. Si nunca se ha dado y en este aparato queda una copia de antes, deja borrarla: va aquí y no en Período por lo mismo. Con el permiso
// dado, si esa copia no ha podido subir, solo lo dice.
export function PermisoPeriodo({ periodo, idioma }) {
  const { permiso } = periodo;
  const fecha = useFechaDelPermiso(permiso);
  const [ventana, setVentana] = useState(null); // null | "retirar" | "copia"
  const [hecho, setHecho] = useState(false);
  const copia = copiaPorBorrar(periodo);

  if (!permiso.activo && !copia && !hecho && !ventana) return null;
  return (
    <Grupo titulo={t(idioma, "barra.periodo")}>
      {permiso.activo && (
        <>
          {fecha !== undefined && (
            <FilaTexto>{t(idioma, "ajustes.privacidad.periodo", { fecha: fechaDeFirma(fecha, idioma) || "—", version: permiso.version || "—" })}</FilaTexto>
          )}
          {periodo.copiaSinSubir && <FilaTexto>{t(idioma, "ajustes.privacidad.periodoCopia")}</FilaTexto>}
          <FilaAccion
            ajuste="periodo" titulo={t(idioma, "ajustes.privacidad.periodoRetirar")} color="var(--rust)"
            onClick={() => { setHecho(false); setVentana("retirar"); }}
          />
        </>
      )}
      {hecho && !permiso.activo && <FilaTexto><Nota estado>{t(idioma, "ajustes.privacidad.periodoHecho")}</Nota></FilaTexto>}
      {copia && (
        <>
          <FilaTexto>{t(idioma, "ajustes.privacidad.periodoCopia")}</FilaTexto>
          <FilaAccion ajuste="periodo" titulo={t(idioma, "ajustes.privacidad.periodoCopiaBorrar")} color="var(--rust)" onClick={() => setVentana("copia")} />
        </>
      )}
      {ventana === "retirar" && (
        <VentanaRetirarPeriodo
          periodo={periodo}
          idioma={idioma}
          onCerrar={() => setVentana(null)}
          onHecho={() => {
            setVentana(null);
            setHecho(true);
          }}
        />
      )}
      {ventana === "copia" && (
        <ModalShell onClose={() => setVentana(null)} title={t(idioma, "ajustes.privacidad.periodoCopiaBorrar")}>
          <p style={estiloVentana}>{t(idioma, "ajustes.privacidad.periodoCopiaTexto")}</p>
          <div style={estiloBotones}>
            <ModalBtn onClick={() => setVentana(null)} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
            <ModalBtn
              onClick={() => {
                if (copia) quitarCopiaPeriodo(copia.texto);
                setVentana(null);
              }}
              variant="danger"
            >
              {t(idioma, "ajustes.privacidad.periodoBorrar")}
            </ModalBtn>
          </div>
        </ModalShell>
      )}
    </Grupo>
  );
}
