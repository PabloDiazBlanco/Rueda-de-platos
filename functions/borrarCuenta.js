// ---------- Lo común de borrar una cuenta: la función deleteAccount y el script de administración ----------
// Sacado de deleteAccount.js en la etapa 4 de la auditoría de noviembre de 2026 (punto 13, R27), sin cambiar nada de
// lo que hace, para que la función que llama la app («Eliminar cuenta») y el script con el que se atiende a mano una
// petición de supresión por correo (functions/administracion/derechos.js) borren exactamente igual y en el mismo orden.
// Si cambia el orden o lo que se cancela, cambia para los dos a la vez: dos copias acabarían diciendo cosas distintas
// sobre qué es «borrar todo» (y la política de privacidad promete una sola).
//
// No es una función de Firebase (no se reexporta en index.js): son dos ayudas que reciben lo que usan (Firestore,
// Auth y el cliente de Stripe) para poder probarlas con el emulador y con un Stripe falso.

// Estados de una suscripción de Stripe que todavía pueden cobrar o reactivarse.
const ESTADOS_VIVOS = ["active", "trialing", "past_due", "unpaid", "incomplete", "paused"];

// Stripe responde «resource_missing» cuando el cliente o la suscripción guardados ya no existen en la cuenta de
// Stripe con la que trabaja la función: se borraron en el panel, o se cambió de cuenta de Stripe (el traspaso a
// la cuenta de draftedfood está pendiente). Lo que no existe no puede cobrar, así que no hay nada que cancelar.
// Sin esto, la función devolvía «inténtalo de nuevo» para siempre y esa cuenta no se podía eliminar nunca.
const noExiste = (err) => !!err && err.code === "resource_missing";

// ¿Guarda esta ficha (users/{uid}.premium) algo de Stripe que haya que mirar antes de borrar? Sin cliente ni
// suscripción guardados no hay nada que cancelar.
const tieneStripe = (premium) => !!(premium && (premium.stripeCustomerId || premium.subscriptionId));

// Cancela todas las suscripciones vivas del cliente de Stripe guardado (o, si solo hay suscripción, esa). Devuelve
// los ids cancelados. Cualquier error que no sea «no existe» se lanza: quien llama no debe borrar nada entonces.
// `noExisteEsNada` (por defecto, sí): si «no existe» quiere decir «nada que cancelar». En deleteAccount es así, porque
// la clave es el mismo secreto con el que se crearon las suscripciones. En el script de administración, no: la clave
// la pone a mano quien lo lanza, y Stripe contesta también «no existe» con una clave del otro modo (test o live) o de
// otra cuenta de Stripe, mientras la suscripción sigue cobrando. Allí se lanza, salvo que se diga expresamente.
async function cancelarSuscripciones(stripe, premium, { noExisteEsNada = true } = {}) {
  const canceladas = [];
  const customer = premium && premium.stripeCustomerId;
  const siNoExiste = (err) => {
    if (noExiste(err) && noExisteEsNada) return canceladas;
    throw err;
  };
  if (customer) {
    // Todas las del cliente, no solo la última guardada: si alguna vez hubo dos, ninguna sigue cobrando.
    let lista;
    try {
      lista = await stripe.subscriptions.list({ customer, status: "all", limit: 100 });
    } catch (err) {
      return siNoExiste(err);
    }
    for (const sub of lista.data) {
      if (ESTADOS_VIVOS.includes(sub.status)) {
        await stripe.subscriptions.cancel(sub.id);
        canceladas.push(sub.id);
      }
    }
  } else if (premium && premium.subscriptionId) {
    let sub;
    try {
      sub = await stripe.subscriptions.retrieve(premium.subscriptionId);
    } catch (err) {
      return siNoExiste(err);
    }
    if (ESTADOS_VIVOS.includes(sub.status)) {
      await stripe.subscriptions.cancel(sub.id);
      canceladas.push(sub.id);
    }
  }
  return canceladas;
}

// Borra users/{uid} entero y la cuenta de Auth, en el orden de deleteAccount (pasos 3-5 de su cabecera): primero los
// datos, luego la cuenta, y otra vez los datos por si mientras tanto llegó una escritura tardía (un guardado
// automático del cliente, el aviso de Stripe de la cancelación). `recursiveDelete` borra el documento y cualquier
// subcolección (keys, el buzón de avisos, las firmas de consentimiento) sin tener que nombrarlas, y también las de un
// documento padre que no existe (users/{uid} no existe en las cuentas que nunca han tenido premium ni cuota: solo
// tienen sus subcolecciones). Devuelve si la cuenta de Auth existía.
async function borrarDatosYCuenta(db, auth, uid) {
  const ref = db.doc(`users/${uid}`);
  await db.recursiveDelete(ref);
  let habiaCuenta = true;
  try {
    await auth.deleteUser(uid);
  } catch (err) {
    if (!err || err.code !== "auth/user-not-found") throw err;
    habiaCuenta = false;
  }
  await db.recursiveDelete(ref);
  return habiaCuenta;
}

module.exports = { ESTADOS_VIVOS, noExiste, tieneStripe, cancelarSuscripciones, borrarDatosYCuenta };
