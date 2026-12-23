// Punto de entrada de las Cloud Functions del proyecto. Cada función vive en su propio archivo
// (mismo criterio que logica/ en la app principal: un archivo, una responsabilidad) — este
// fichero solo inicializa lo compartido por todas y las reexporta.
// Forma modular de firebase-admin (`initializeApp` aquí; `getFirestore`, `getAuth`, `getMessaging` y `FieldValue` en
// cada función): la de espacios de nombres (`admin.firestore()`, `admin.auth()`...) desapareció en la versión 14.
const { initializeApp } = require("firebase-admin/app");
const { setGlobalOptions } = require("firebase-functions");

initializeApp();

// Región de todas las funciones: Bélgica (`europe-west1`), al lado de los datos (Firestore está en `eur3`, Bélgica y
// Países Bajos). Hasta noviembre de 2026 no se fijaba ninguna y caían en `us-central1` (Iowa): cada llamada cruzaba el
// Atlántico dos veces y los datos de salud se procesaban en EE. UU. sin necesidad (auditoría de noviembre, R7). La
// app llama a esta misma región (`REGION_FUNCIONES` en auth-bootstrap.jsx): **si cambia una, cambia la otra**, y el
// webhook de Stripe apunta a la URL de esta región (documentacion/backend.md, «Región»).
// Límite de instancias simultáneas por función: si algo se dispara sin control (un bucle, un
// abuso), esto pone un techo duro al coste antes de que se convierta en un problema de verdad.
// Ver la hoja de ruta de publicación, Fase 2 — control de coste.
setGlobalOptions({ region: "europe-west1", maxInstances: 10 });

exports.stripeWebhook = require("./stripeWebhook").stripeWebhook;
exports.analyzeFoodPhoto = require("./analyzeFoodPhoto").analyzeFoodPhoto;
exports.createCheckoutSession = require("./createCheckoutSession").createCheckoutSession;
exports.createPortalSession = require("./createPortalSession").createPortalSession;
exports.suggestRecipes = require("./suggestRecipes").suggestRecipes;
exports.sendWeighInReminders = require("./sendWeighInReminders").sendWeighInReminders;
exports.sendDefrostReminders = require("./sendDefrostReminders").sendDefrostReminders;
// Escrita en la Fase 2 del diagnóstico (29-oct-2026): desplegar antes de subir la app que la llama.
exports.deleteAccount = require("./deleteAccount").deleteAccount;
// Los avisos de error de la app: se despliega antes de subir la app que la llama (si no, esos avisos se pierden).
exports.registrarError = require("./registrarError").registrarError;
