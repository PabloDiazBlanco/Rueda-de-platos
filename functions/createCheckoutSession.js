// ---------- Crea una sesión de Stripe Checkout para suscribirse a Premium ----------
// El cliente nunca ve ni maneja la clave secreta de Stripe — esta función la usa por él y le
// devuelve solo la URL a la que redirigir para pagar. client_reference_id y
// subscription_data.metadata son el convenio documentado en stripeWebhook.js: sin esto, el
// webhook no podría saber a qué usuario de Firebase pertenece la suscripción cuando lleguen los
// eventos de checkout.session.completed / customer.subscription.updated|deleted.
//
// Antes de llamar a Stripe mira la ficha de la cuenta (users/{uid}.premium, la que escribe el webhook): a quien ya tiene
// premium o un pago en marcha no se le abre otro. Cada Checkout crea una suscripción nueva, y Stripe cobraría las dos. La
// app ya no enseña el botón en esos casos, pero un límite solo en la interfaz no protege nada: una pantalla abierta desde
// hace rato, o una copia vieja de la app, seguirían pidiéndolo.

const { onCall, HttpsError } = require("firebase-functions/https");
const { defineSecret } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");
const { getFirestore } = require("firebase-admin/firestore");
const Stripe = require("stripe");
const { pagoQueYaTiene } = require("./estadoPremium");

const stripeSecretKey = defineSecret("STRIPE_SECRET_KEY");

// Price ID del producto "Premium" en Stripe (Product catalogue → Premium → Pricing). No es un
// dato sensible — es público en el propio Checkout de todas formas — así que vive aquí como
// constante normal, no como secreto. Si algún día cambia el precio (se crea un Price nuevo en
// Stripe, ver la conversación sobre precios no editables), solo hay que actualizar esta línea.
const PREMIUM_PRICE_ID = "price_1UDp7pCMHxsh90BIwwOSRcjD";

// Misma URL para éxito y cancelación: no hay rutas distintas en esta app (todo vive en una sola
// página), y el desbloqueo real no depende de esta URL — depende del webhook, que actualiza
// Firestore, que la app está escuchando en vivo (ver window.subscribePremiumStatus).
const URL_APP = "https://pablodiazblanco.github.io/Rueda-de-platos/";

// Si la ficha no se puede leer, no se abre el pago: es mejor que haya que volver a pulsar que cobrar dos veces. `unavailable`
// es el código con el que la app dice «inténtalo de nuevo». Es una línea ERROR, que manda un correo, porque la app no cuenta
// ese código en el registro de errores: sin ella, nadie se enteraría de que no se puede pagar.
async function comprobarQuePuedePagar(uid) {
  let ficha;
  try {
    ficha = (await getFirestore().doc(`users/${uid}`).get()).data();
  } catch (err) {
    logger.error("No se ha podido leer si la cuenta ya tiene premium; no se abre el pago", { uid, error: err && err.message });
    throw new HttpsError("unavailable", "No se ha podido comprobar tu cuenta. No se ha abierto ningún pago: inténtalo de nuevo.");
  }
  const motivo = pagoQueYaTiene(ficha);
  if (!motivo) return;
  // `failed-precondition` y no `already-exists`, que diría lo mismo: las copias de la app ya publicadas lo tienen entre las
  // respuestas normales de una función (logica/registro-errores.js), y el otro mandaría un correo de alerta cada vez.
  logger.info("La cuenta ya tiene premium o un pago en marcha: no se abre otro.", { uid, motivo });
  throw new HttpsError("failed-precondition", "Tu cuenta ya tiene premium o un pago en marcha: no se ha abierto otro.");
}

exports.createCheckoutSession = onCall({ secrets: [stripeSecretKey], enforceAppCheck: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Hay que iniciar sesión para hacerse premium.");
  }

  const uid = request.auth.uid;
  await comprobarQuePuedePagar(uid);

  const stripe = new Stripe(stripeSecretKey.value());

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: PREMIUM_PRICE_ID, quantity: 1 }],
    client_reference_id: uid,
    subscription_data: { metadata: { firebaseUID: uid } },
    customer_email: request.auth.token.email || undefined,
    success_url: URL_APP,
    cancel_url: URL_APP,
  });

  return { url: session.url };
});
