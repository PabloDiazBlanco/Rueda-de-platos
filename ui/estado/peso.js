// ---------- ui/estado/peso.js ----------
// Hook del seguimiento de peso: registrar pesadas, pausar y reanudar el ciclo, cambiar su
// configuración y cerrarlo (con el ajuste de calibración que se decida). La lógica de tendencia y
// evaluación vive en logica/peso.js.
//
// Desde R4 (subtarea S2b) cada cosa es una operación del motor de sincronización (logica/datos-operaciones.js; `datos`,
// lo que da useDatos: `hacer` y `actual`), en vez de un `setData` que reescribía los datos enteros. Lo que antes se
// decidía dentro del `setData` (el día, el id de la pesada, lo aceptado al cerrar el ciclo) se decide al hacerla, con lo
// que se ve en ese momento, y viaja en la operación: así da lo mismo en este aparato, en el servidor y en el otro
// aparato. Las reglas con dos aparatos (una pesada apuntada sin conexión, un cierre que llega tarde) están en el
// comentario de cada operación. Lo que no cambia nada (apuntar el mismo peso, pausar lo que ya está en pausa) no hace
// nada. Cada función devuelve el resultado del motor.
import { uid } from "comun";
import { fechaISO } from "peso";
import {
  opPesada, opPausarCiclo, opReanudarCiclo, opConfigPeso, opDescartarRecordatorio, opCerrarCiclo,
} from "datos-operaciones";

const hoy = () => fechaISO(new Date());

export function usePeso(datos) {
  const hacer = (o) => (o ? datos.hacer(o.nombre, o.args) : "hecha");

  // Añade (o corrige, si ya hay una pesada guardada hoy en el ciclo) la pesada del día. Si es la primera del ciclo,
  // arranca el ciclo en la fecha de hoy.
  function addPesoEntrada(peso, atipico, motivo) {
    return hacer(opPesada(datos.actual(), { peso, atipico, motivo }, { fecha: hoy(), idNuevo: uid() }));
  }

  // Pausa el ciclo activo (viaje, enfermedad...) con un motivo opcional en texto libre. Mientras esté pausado, esos días
  // no cuentan para el cierre del ciclo ni disparan el recordatorio.
  function pausarCiclo(motivo) {
    return hacer(opPausarCiclo(datos.actual(), motivo, { fecha: hoy() }));
  }

  // Cierra la pausa abierta: el ciclo retoma la cuenta exactamente donde se quedó.
  function reanudarCiclo() {
    return hacer(opReanudarCiclo(datos.actual(), { fecha: hoy() }));
  }

  // Las pesadas a la semana o las semanas del ciclo (`{ vecesSemana }`, `{ duracionSemanas }`).
  function actualizarConfigPeso(patch) {
    return hacer(opConfigPeso(datos.actual(), patch));
  }

  function descartarRecordatorioHoy() {
    return hacer(opDescartarRecordatorio(datos.actual(), { fecha: hoy() }));
  }

  // Cierra el ciclo actual con lo que la persona ha aceptado: si aplica el ajuste sugerido, se suma a la calibración (nunca
  // cambia de etapa, solo afina dentro de ella); si actualiza el peso del perfil, se usa la última pesada normal (no
  // atípica) del ciclo. Las pesadas del ciclo pasan al historial permanente (nunca se borran) y se vacía el ciclo activo
  // para el siguiente. La operación lleva el ajuste y el peso que se ven ahora, no «aplicar sí/no»: si al llegar al
  // servidor el ciclo tiene otras pesadas (del otro aparato), no se recalcula sobre unas que la persona no ha visto.
  function cerrarCicloPeso({ aplicarKcal, actualizarPeso }) {
    return hacer(opCerrarCiclo(datos.actual(), { aplicarKcal, actualizarPeso }, { fecha: hoy(), anio: new Date().getFullYear() }));
  }

  return { addPesoEntrada, pausarCiclo, reanudarCiclo, actualizarConfigPeso, descartarRecordatorioHoy, cerrarCicloPeso };
}
