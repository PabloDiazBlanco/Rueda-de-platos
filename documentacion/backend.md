# Backend: `functions/`, premium, Stripe y notificaciones

Léelo antes de tocar `functions/`, el flujo premium, Stripe, las notificaciones push o el puente de
`auth-bootstrap.jsx` con las funciones (`window.*`). Las funciones de IA tienen su documento (`ia.md`).

## Archivos

`functions/` es un proyecto Node aparte (Cloud Functions de Firebase, 2.ª generación, Node 22) con su propio
`package.json`; es la única pieza de servidor. Cada función vive en su archivo y `functions/index.js` solo las
reexporta y fija `setGlobalOptions({ maxInstances: 10 })`. `functions/node_modules` no se versiona.

`functions/pruebas-reglas/` no es una función: son las pruebas de `firestore.rules` (`npm run test:reglas`,
ver `datos.md`); `functions/pruebas-funciones/` tampoco: son las de las dos funciones de notificaciones
(`npm run test:avisos`, con el emulador), las de la decisión del premium (`npm run test:premium`, sin emulador), las del
registro de errores (`npm run test:errores`, sin emulador) y las del script de administración (`npm run
test:administracion`, con los emuladores de Firestore y Auth). Viven aquí porque es el único proyecto
Node; `firebase.json` las excluye del despliegue y sus dependencias (`@firebase/rules-unit-testing`, `firebase`) son solo de desarrollo. Las cinco
se ejecutan también solas en cada push, en GitHub Actions, con el `firebase` de `ci/` (`pruebas-automaticas.md`). Los índices
que necesitan las funciones de notificaciones están en `firestore.indexes.json`, en la raíz («Escala e
índices», abajo). `functions/administracion/` tampoco es una función: es el script que se lanza a mano para atender los
derechos pedidos por correo y limpiar datos huérfanos («Derechos por correo y datos huérfanos», abajo); también queda
fuera del despliegue. `functions/borrarCuenta.js` no es una función sino lo común de borrar una cuenta, que usan
`deleteAccount` y ese script.

| Función | Tipo | Qué hace |
|---|---|---|
| `stripeWebhook` | HTTP (lo llama Stripe) | Única pieza que escribe `users/{uid}.premium`; verifica la firma de Stripe |
| `createCheckoutSession` / `createPortalSession` | callable | Devuelven la URL de pago o de gestión de la suscripción |
| `analyzeFoodPhoto` / `suggestRecipes` | callable | Gemini con premium + cuota (ver `ia.md`) |
| `sendWeighInReminders` | programada, 09:00 Europe/Madrid | Push diario de recordatorio de pesaje a quien le toca ese día y tiene Premium, a todos sus aparatos. Lee solo los buzones con el recordatorio activado y decide con lo que traen; solo abre `data-v1` si el buzón es de una app sin actualizar o está a medias |
| `deleteAccount` | callable | Elimina la cuenta de verdad: cancela la suscripción de Stripe, borra `users/{uid}` entero (`recursiveDelete`) y la cuenta de Auth. La llama `window.deleteAccount` tras reautenticar |
| `sendDefrostReminders` | programada, 21:30 Europe/Madrid | Push «revisa las comidas de mañana por si tienes que descongelar algo o comprar» a quien tenga el aviso activado (C8, gratis). Solo lee los buzones con ese aviso activado: ningún dato de la cuenta |
| `registrarError` | callable, sin sesión | Escribe en los registros de Google Cloud un aviso pequeño de un fallo de la app, sin decir de quién es («Registro de errores y alertas», abajo). La llama `window.registrarError` |

## Reglas de esta área

- **La app nunca importa nada de `functions/` ni al revés.** Lo único duplicado a mano está abajo.
- **Despliegue manual**: `firebase deploy --only functions`. Si cambia lo que recibe una función (o se crea
  una que la app llama), despliégala **antes** de subir la app: si el cliente nuevo llega a producción sin su
  función, la pantalla da error al usarla.
- **Dependencias al día**: `npm audit --omit=dev` mira solo lo que se despliega. Los arreglos compatibles se
  aplican con `npm audit fix` (nunca `--force`, que sube versiones mayores sin revisarlas). Después se mira en el
  `package-lock.json` qué ha subido (si una librería pide otra con un rango abierto, `>=`, npm puede traer un
  salto incompatible también sin `--force`: así pasó `websocket-driver` de la 0.7 a la 0.8) y se comprueba que
  `node -e "require('./index.js')"` carga y que las cinco pruebas siguen en verde; el `package-lock.json` nuevo no
  llega a producción hasta el siguiente `firebase deploy --only functions`. **Aquí no se apunta cuántos avisos
  hay**: el número caduca solo, porque los fallos se descubren en librerías que no han cambiado. Lo vigilan las
  **alertas de Dependabot** (pestaña de seguridad del repositorio en GitHub): fallos conocidos en los
  `package-lock.json` de `functions/`, de `ci/` y de `ci/librerias/` (este, las librerías que lleva la app) y en las acciones de los workflows, y librerías maliciosas en los
  `package-lock.json`, mirando `main`. **Por correo solo llegan los fallos altos y críticos y las librerías
  maliciosas, y solo si la cuenta sigue el repositorio** (Watch, con los avisos de seguridad); los demás se ven en
  la pestaña. Solo avisan: las PR automáticas están apagadas a propósito, porque cada cambio va en su rama con su
  revisión. **Un aviso de `ci/librerias/` es de lo que reciben los usuarios** (React, Firebase, lucide y Babel, copiados en
  `librerias/`): se mira si afecta a la app y, si hace falta, se cambia de versión (`arquitectura.md`, «Las
  librerías»). **No ven** el `firebase` instalado en el
  ordenador, con el que se despliega: los avisos de `firebase-tools` en `ci/` sirven de pista, y se pone al día
  con `npm install -g firebase-tools` (desde la 16, los emuladores de las pruebas de `functions/` piden Java 25 en el `PATH`;
  desplegar no usa Java). Antes de cada despliegue se lanza también la orden a mano. El `npm audit`
  completo enseña además los de las herramientas de prueba (`@grpc/grpc-js`, por `firebase` y
  `@firebase/rules-unit-testing`), que no se despliegan.
- **`firebase-admin` 14, en su forma modular**: `initializeApp` de `firebase-admin/app` (solo en `index.js`) y, en
  cada función, `getFirestore`, `FieldValue` y `FieldPath` de `firebase-admin/firestore`, `getAuth` de
  `firebase-admin/auth` y `getMessaging` de `firebase-admin/messaging`. La forma con espacios de nombres
  (`admin.firestore()`, `admin.auth()`, `admin.firestore.FieldValue`…) **ya no existe** en la 14: escrita así, la
  función carga bien y falla al llamarla. Los códigos de error de los que dependen las funciones no cambiaron con la
  14 (`auth/user-not-found`, comprobado contra el emulador de Auth; `messaging/registration-token-not-registered` e
  `invalid-registration-token`; los errores de las consultas de Firestore siguen llegando con su número de gRPC).
  `firebase-functions-test` se quitó: no lo usaba ninguna prueba y no admite la 14.
- **Node 22.12 o posterior en el ordenador desde el que se prueba y se despliega.** La 14 trae `jwks-rsa` 4, que
  carga `jose` (un módulo ESM) con `require()`, y Node solo lo permite sin más desde la 22.12. Con una 22 anterior,
  `firebase-admin/auth` no carga: fallan `node -e "require('./index.js')"`, las pruebas y **`firebase deploy`**, que
  carga `index.js` en este ordenador para saber qué funciones hay. `npm run test:errores` pide la **22.15** (usa
  `registerHooks`, para leer los nombres del motor de `logica/`). Las funciones en la nube usan la última 22 que
  da Google (cada despliegue coge la del momento).
- **Región: Bélgica (`europe-west1`)**, junto a Firestore (`eur3`). La fijan `setGlobalOptions` en `functions/index.js`
  y `REGION_FUNCIONES` en `auth-bootstrap.jsx` (el SDK sin región llama a `us-central1`): **si cambia una, cambia la
  otra**. El webhook de Stripe apunta a la URL de esta región (la que escribe `firebase deploy` junto a
  `stripeWebhook(europe-west1)`); se cambia **editando el destino que ya existe** en Stripe, para que siga valiendo su
  secreto de firma (`STRIPE_WEBHOOK_SECRET`). Hasta noviembre de 2026 todas estaban en
  `us-central1`. Para mudarlas sin corte: desplegar (las nuevas conviven con las viejas; a la pregunta de borrar las de
  la otra región, «No»), borrar enseguida las dos programadas de la región vieja (si no, cada aviso llega dos veces),
  cambiar la URL del webhook en Stripe, subir la app y, días después, borrar el resto de la región vieja.
  **Ojo con un primer despliegue a medias en una región nueva** (pasó en noviembre de 2026: un 409 al crear el almacén
  de la región dejó 6 funciones a medio crear): la CLI solo da a una callable el permiso público de Cloud Run al
  **crearla**; si se repite el despliegue, las «actualiza» sin ese permiso y rechazan todas las llamadas (la app ve un
  error `internal`). `invoker: "public"` en `onCall` no lo arregla (el endpoint de una callable no lo lleva). Lo que
  funciona: borrarlas en esa región (`firebase functions:delete … --region …`) y volver a desplegarlas. Para
  comprobarlo sin sesión: un POST vacío tiene que contestar 401 «Unauthenticated», no fallar por CORS.
- **El cliente nunca escribe en `users/{uid}`** (`firestore.rules`, con su prueba): premium y cuotas solo los
  escriben las funciones con el Admin SDK, que no pasa por las reglas.
- **Convenio obligatorio al crear un Checkout**: `client_reference_id: uid` y
  `subscription_data.metadata.firebaseUID: uid`. Sin eso el webhook no sabe de qué usuario es el evento y lo
  descarta.
- **Secretos** (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `GEMINI_API_KEY`): viven en Firebase, nunca en
  el repositorio.
- Las funciones callable exigen App Check (`enforceAppCheck: true`); el webhook no, porque quien llama es
  Stripe. En `localhost` la app usa el proyecto de pruebas, sin App Check y sin funciones desplegadas
  (`arquitectura.md`, «Dos proyectos de Firebase»).
- **Los mensajes de error de las funciones están en español y la app no los enseña tal cual**: los puentes de
  `auth-bootstrap.jsx` conservan `err.code` y `ui/comun/errores.js` (`mensajeErrorFuncion`) elige el texto por
  código y por función (`errorFuncion.*`, cinco idiomas). Si una función empieza a lanzar un código nuevo o
  con otro significado, añádelo ahí.
- **Código duplicado a mano**: `sendWeighInReminders.js` repite `esDiaSugeridoPeso`, `fechaISO` y la tabla de
  días sugeridos de `logica/peso.js`, porque `peso.js` es un módulo ESM de navegador (usa nombres cortos del
  importmap) y esta carpeta es Node CommonJS, sin build que las una. **Si cambias la regla de días sugeridos
  en `peso.js`, cámbiala también ahí.** La clave `rueda-de-platos:data-v1` también está escrita a mano, y
  `buzonAvisos.js` repite los cinco idiomas de `logica/i18n.js`. Las frecuencias de pesaje (2 y 3,
  `PESO_FRECUENCIAS` de `peso.js`) están también en `firestore.rules` (una prueba de las reglas comprueba que
  acepta todas las de la app) y en `buzonAvisos.js` (`pesajeDelBuzon`): una frecuencia nueva toca los tres sitios.

## Premium

- 2,99 €/mes con Stripe, gestionado en la web (no con Google Play Billing). El precio real lo fija
  `PREMIUM_PRICE_ID` en Stripe; el texto de la app solo lo enseña.
- La app se entera en vivo con `window.subscribePremiumStatus` (`onSnapshot` sobre `users/{uid}`). Si la escucha
  falla, se apunta en la consola y se vuelve a escuchar sola (5 s, 15 s, 30 s y luego cada minuto); mientras tanto se
  mantiene lo último que se sabía, así que un corte de red no quita el premium.
- Al abrir la app, hasta que contesta no se sabe si se tiene (`sabido`, `usePremium`): no sale ningún candado, y lo que es premium dice
  «Cargando…» en vez de «es premium». Si a los 10 s sigue sin contestar (`tarda`), dice que no se ha podido comprobar. Todo lo premium pasa
  por `PremiumRequiredNotice` (`ui/premium/premium.jsx`), que es quien lo mira: hay que darle `premium`. La pantalla Premium, igual: hasta
  que se sabe, ni «Hazte premium», ni el precio, ni ningún botón («Que nadie pague dos veces», abajo).
- **Qué premium toca lo decide Stripe, no el aviso** (`functions/estadoPremium.js`, con sus pruebas: `npm run
  test:premium`). Ante cualquiera de los avisos atendidos, `stripeWebhook` pide a Stripe la suscripción tal como está
  ahora (`subscriptions.retrieve` con `latest_invoice`) y escribe `premium { active, pendiente, … }`. Así da igual el
  orden en que lleguen los avisos (Stripe no lo garantiza) o que se repitan. La regla:
  - suscripción `active`/`trialing` con la primera factura pagada, o ya en renovaciones → premium;
  - **primera factura aún sin cobrar** (domiciliación y otros pagos que tardan) → `pendiente: true`, sin premium: la
    pantalla de Premium explica que se activará solo cuando el banco confirme el cobro (y, antes de pagar, avisa de que
    esos pagos tardan unos días). Con un pago así, Stripe puede dejar la suscripción `active` desde el principio, sin
    haber cobrado: por eso se mira la primera factura. Si el cobro falla después, la suscripción pasa a `past_due`;
  - **una renovación que aún se está cobrando no quita el premium** (sería quitárselo unos días cada mes);
  - primera factura anulada, o `past_due`, `unpaid`, `canceled`, `incomplete_expired`, `paused` → sin premium.
  - No se da premium «mientras tanto» (decisión de Pablo: quitárselo luego a quien creía tenerlo es peor).
- **Avisos que tiene que tener marcados el destino del webhook en Stripe** (`AVISOS_ATENDIDOS`):
  `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`,
  `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid` e `invoice.payment_failed`. Uno que
  falte es un caso que nunca llega (por ejemplo, sin `invoice.paid` un pago por domiciliación se quedaría «pendiente»
  hasta el siguiente cambio de la suscripción).
- Los métodos de pago del Checkout los decide el panel de Stripe (Configuración → Métodos de pago); el código no los fija.
- **Gratis**: generador de menús, objetivos, catálogo, Menú simple, lista de la compra, despensa, todo el
  entreno (sin límites: rutinas, ejercicios propios, historial, gráficas, récords e importar), el
  resumen mensual (nutrición y entreno), sueño, pasos, período y «Descargar mis datos» (es un derecho: nunca premium).
- **Premium**: seguimiento de peso (y con él el apartado de peso del resumen y el recordatorio de pesaje), las funciones de Gemini y los
  informes cruzados y el constructor del área Cuerpo.

### Que nadie pague dos veces

Cada pago abierto es una suscripción más, y con ella **un cliente más en Stripe** (el Checkout lleva `customer_email`, no `customer`, y
Stripe crea uno nuevo cada vez). La ficha de la cuenta solo guarda los últimos. Con dos suscripciones, Stripe cobra las dos, «Gestionar mi
suscripción» enseña solo la última y «Eliminar cuenta» cancela solo esa. Lo que lo evita:

- **La pantalla** (`PremiumView`): mientras no se sabe si se tiene premium no ofrece pagar, y al llegar la respuesta cambia sola. Lo de
  arriba (el título o la espera) es siempre el mismo `role="status"`, para que un lector de pantalla lea el cambio, y con el alto reservado,
  para que lo de debajo no se mueva. Si el premium llega mientras se abre el pago, el botón de pagar desaparece y ya no se va a la dirección;
  si tenía el foco, lo hereda el que sale en su lugar (`useNoPerderElFoco`).
- **El servidor** (`createCheckoutSession`): antes de llamar a Stripe lee la ficha y decide con `pagoQueYaTiene` (`estadoPremium.js`). Con
  premium, o con un primer pago cobrándose (`pendiente`), no abre otro. Si no puede leerla, tampoco.

| La función contesta | Cuándo | La app dice |
|---|---|---|
| `failed-precondition` | Ya tiene premium o un pago en marcha | Que no se ha abierto otro, para que no pague dos veces (`errorFuncion.pago.yaPremium`) |
| `unavailable` | No se ha podido leer la ficha. Deja una línea `ERROR` (la app no cuenta ese código, y nadie se enteraría de que no se puede pagar) | Que no se ha podido conectar y que se vuelva a probar |

No se usa `already-exists`, aunque diga lo mismo: no está entre las `RESPUESTAS_PREVISTAS` de `logica/registro-errores.js`, y cada vez
llegaría un correo de alerta.

**Lo que no cubre**, porque la ficha no lo sabe o lo tiene mal:

- **Un pago recién hecho** cuyo aviso de Stripe no ha llegado: al volver a la app sale «Hazte premium». Lo normal son unos segundos, pero si
  el aviso falla, Stripe lo reintenta hasta tres días, y todo ese rato se ofrece pagar otra vez a quien ya ha pagado.
- **Dos pagos abiertos a la vez** (dos pestañas o dos aparatos): cada uno vale 24 horas y se pueden pagar los dos.
- **Una suscripción viva con un cobro fallido** (`past_due`, `unpaid`, `paused`; también el primer cobro de una domiciliación): para la app
  es «sin premium» y ofrece pagar otra vez, pero Stripe puede seguir intentando cobrar la de antes.
- **Un aviso de otra suscripción de la misma cuenta**: `stripeWebhook` escribe lo que diga la suscripción del aviso, sin mirar si la ficha es
  de otra. Así, uno de la vieja quita el premium que da la nueva, aunque esté pagada, y la app vuelve a ofrecer pagar. Pasa con cada reintento
  fallido de la vieja, al cancelar la que sobra, y a quien canceló y volvió si un aviso viejo llega tarde.

**Orden de publicación**: primero la función (`firebase deploy --only functions:createCheckoutSession --project prod`) y después la app. Al
revés no se rompe nada. Con la función nueva, la app de antes dice el error genérico del pago; con la función de antes, la app nueva abre el
pago como siempre. No hay reglas ni índices que publicar.

**Pruebas**: `npm run test:premium` (la decisión y la función entera, con un Stripe y una ficha de mentira) y `ci/pruebas-app/pagar.spec.mjs`
(la pantalla con la respuesta frenada, qué pasa al pulsar «Suscribirme», y el foco).

## Eliminar la cuenta

- Lo hace `deleteAccount` en el servidor, porque el cliente no puede borrar `users/{uid}` ni cancelar Stripe.
  Exige sesión de menos de 5 minutos (el cliente reautentica antes). Orden: cancelar en Stripe las
  suscripciones vivas del cliente (si falla, no se borra nada) → `recursiveDelete(users/{uid})` → borrar el
  usuario de Auth → `recursiveDelete` otra vez (escrituras tardías). El cliente de Stripe no se borra (la
  facturación se conserva por ley).
- Si Stripe responde `resource_missing` (el cliente o la suscripción guardados ya no existen: borrados en el
  panel o de otra cuenta de Stripe), no hay nada que cancelar y el borrado sigue. Cualquier otro error de
  Stripe para el borrado entero.
- `stripeWebhook` no escribe nada para un uid que ya no existe en Auth, y **desactivar el premium solo
  actualiza un `users/{uid}` que ya existe, nunca lo crea** (`update`, no `set`): el aviso de la cancelación
  puede llegar justo después de que `deleteAccount` haya borrado el documento, cuando el usuario aún está en
  Auth. Activar (checkout) sí lo crea.
- El cliente (`window.deleteAccount`) bloquea las escrituras de `window.storage` mientras la función trabaja,
  para que un guardado automático pendiente no recree documentos de la cuenta borrada; si la función falla,
  las devuelve. Además pausa el almacén de dentro (`pausarEscrituras`, `logica/versiones.js`), porque una
  escritura que ya esperaba su lectura previa (el borrador del entreno, `datos.md`, «Versiones y copias viejas de
  la app») lo usa por dentro y saldría después del borrado. Lo mismo con el buzón de avisos, que no pasa por `window.storage`: la marca `cuentaBorrandose`
  para la fila del buzón de esa cuenta («Notificaciones push», abajo). Después limpia las claves de
  `localStorage` de esa cuenta (las que acaban en `:<uid>`) y cierra la sesión. Si la función falla, no se borra
  nada: no hay borrado a medias desde el cliente.
- Cancelar en Stripe (`cancelarSuscripciones`) y borrar datos y cuenta (`borrarDatosYCuenta`) viven en
  `functions/borrarCuenta.js`, que comparten `deleteAccount` y el script de administración («Derechos por correo y
  datos huérfanos», abajo): **si cambia el orden o lo que se cancela, cambia para los dos**. Sus pruebas, con un Stripe
  falso y los emuladores, están en `pruebas-funciones/administracion.test.js`. La función en sí (la sesión reciente, los
  códigos de error) no tiene prueba automática: se probó a mano con Stripe, Firestore y Auth falsos y en la app real.
  `cancelarSuscripciones` trata un «no existe» de Stripe como «nada que cancelar» salvo que se le pida lo contrario
  (`noExisteEsNada: false`, lo que hace el script).
  Contra el Stripe de verdad, la cancelación sigue sin probarse (`local/antes-de-publicar.md`).

## Derechos por correo y datos huérfanos

Para cuando alguien ejerce un derecho **escribiendo al correo** en vez de desde la app (acceso, portabilidad, supresión)
y para los **datos huérfanos**: los `users/{uid}` de una cuenta que se borró de Authentication por otro camino que
«Eliminar cuenta» (desde la consola, por ejemplo), que se quedan porque no hay ningún disparador que los limpie. El
procedimiento completo (verificar la identidad antes de nada, plazos, respuestas tipo, registro) no está en el
repositorio: es un documento interno. Aquí, solo cómo funciona el script.

- **Qué es**: `functions/administracion/derechos.js` (la línea de órdenes) y `cuenta.js` (lo que hace, sin línea de
  órdenes). Admin SDK, ejecutado a mano desde `functions/`. No es una Cloud Function y no se despliega.
- **Órdenes** (desde `functions/`):
  ```
  node administracion/derechos.js exportar  --proyecto <dev|prod> --email <correo> --salida <archivo.json>
  node administracion/derechos.js borrar    --proyecto <dev|prod> --email <correo> [--simular] [--stripe-no-existe]
  node administracion/derechos.js huerfanos --proyecto <dev|prod>
  ```
  En `exportar` y `borrar`, `--uid <uid>` en vez de `--email` para los datos huérfanos (sin cuenta de Auth no hay correo).
  El uid tiene que ser el nombre de un documento (sin barras): pegar una ruta apuntaría dentro de otra cuenta, que
  parecería huérfana.
- **`exportar`** escribe un JSON con la cuenta de Auth (correo, fechas y cada forma de entrar con lo que guarda de la
  cuenta de fuera, como el correo y el nombre de Google; nunca el hash de la contraseña),
  la ficha `users/{uid}` (premium y cuotas) y **todo lo que cuelga de `users/{uid}`**, en cualquier profundidad: las
  claves, el buzón de avisos, las firmas de consentimiento. No usa una lista de claves (el Admin SDK puede listar las
  subcolecciones de una cuenta), así que una clave nueva o una vieja salen sin tocar el script. El `value` de cada clave
  sale como objeto y las marcas de tiempo como texto ISO 8601; lo demás, tal cual se guarda (los nombres, los de
  `diccionario-datos.md`, que es la explicación que se entrega; el archivo lleva al principio un texto en español e
  inglés que lo enlaza). Los campos técnicos del motor (`_sellos`...) no se quitan; el texto dice qué son. El período
  sale como las demás claves; no están los datos de pago, que guarda Stripe (el texto dice que se pueden pedir). A quien **pueda entrar** en la app, «Descargar mis datos» le da lo mismo en un
  formato más cómodo (con tablas y Excel): el script es para quien no puede.
- **`borrar`** hace lo mismo que «Eliminar cuenta» (`borrarCuenta.js`): cancela en Stripe lo vivo (si falla, o si la
  cuenta guarda datos de Stripe y no hay clave, **no borra nada**), borra `users/{uid}` entero, la cuenta de Auth y otra
  vez los datos. Con datos de Stripe, antes de preguntar **lee** las suscripciones del cliente con la clave dada y las
  enseña (también con `--simular`); si la ficha dice premium activo y no ve ninguna viva, avisa de que se compruebe la
  clave. **Una diferencia con la función, a propósito**: si Stripe dice que el cliente o la
  suscripción no existen, el script **para sin borrar**. Es lo que contesta Stripe con una clave del otro modo (test o
  live) o de otra cuenta, y la suscripción seguiría cobrando. Solo si de verdad se borró en el panel de Stripe, se vuelve
  a lanzar con `--stripe-no-existe`, y la línea del registro lo apunta. Después **comprueba que no queda nada** (ficha, subcolecciones, cuenta) y lo dice; si queda algo, sale
  con error. Al final escribe una línea para el registro de peticiones. El cliente de Stripe y sus facturas se quedan
  (obligación legal) y las copias de seguridad se limpian solas en 7 días.
- **`huerfanos`** lista los `users/{uid}` sin cuenta en Authentication y qué subcolecciones tienen. Solo lee los nombres
  de los documentos de `users` y pregunta a Auth de 100 en 100: ningún dato de ninguna cuenta. Se borran con `borrar
  --uid`.
- **Frenos** (lo que más importa de un script que borra cuentas de verdad):
  - `--proyecto` es obligatorio: `dev` o `prod` (alias de `.firebaserc`, o el nombre completo) o un `demo-…` con los
    emuladores. Un `demo-…` solo arranca con **las dos** variables de los emuladores (Firestore y Auth) y un proyecto
    real solo **sin ninguna**: así no se puede creer que se está probando y estar en producción, ni al revés.
  - **Borrar enseña el proyecto** («⚠ PRODUCCIÓN» si lo es), la cuenta y lo que se va a borrar, y **pide escribir el
    correo** de la cuenta (o el uid, si no tiene) y, **en producción, también el nombre del proyecto** (el correo de
    quien tiene cuenta en los dos proyectos es el mismo); cualquier otra cosa, o cerrar la entrada, no borra nada. No
    hay opción para saltarse las preguntas. `--simular` enseña lo mismo y no borra.
  - La exportación lleva datos de salud: solo en un archivo `.json` nuevo (nunca encima de otro), **nunca dentro de un
    repositorio de git** (este u otra copia: cualquier carpeta de encima con `.git`) **ni en OneDrive** (se subiría a la
    nube y, al borrarlo, quedaría 30 días en su papelera; el repositorio de Pablo está dentro de OneDrive, así que
    `local/` tampoco vale). Por ejemplo, en `C:\FoodDraft-privado\`. Tras entregarla, se borra y se vacía la papelera.
- **Credenciales** (nada se guarda en el repositorio):
  - Google: las del propio ordenador (Application Default Credentials) con una cuenta que tenga permisos en el
    proyecto. `firebase login` **no** sirve (el Admin SDK no usa esas credenciales). Hace falta la CLI de Google Cloud
    (una vez: `winget install Google.CloudSDK`, y abrir un PowerShell nuevo), y después `gcloud auth
    application-default login` y `gcloud auth application-default set-quota-project rueda-de-platos` (con credenciales
    de usuario, la API de Authentication pide un «proyecto de cuota»; sin él, `getUserByEmail` falla). El proyecto de
    cuota es uno solo para todo (cada `set-quota-project` sustituye al anterior) y vale para trabajar con los dos
    proyectos, mientras la cuenta tenga permiso en él. La primera vez, mejor probarlo contra `dev` con `huerfanos`, que
    solo lee. La alternativa, una clave de una cuenta de servicio (`GOOGLE_APPLICATION_CREDENTIALS`), deja un archivo con
    acceso a todo el proyecto: si se usa, fuera del repositorio y de OneDrive, y borrado al acabar.
  - Stripe: solo para borrar una cuenta con datos de Stripe, en la variable `STRIPE_SECRET_KEY` y solo durante esa
    sesión. Tiene que ser **de la misma cuenta de Stripe y del mismo modo** (test o live) que el secreto
    `STRIPE_SECRET_KEY` de las funciones de ese proyecto (con otra, Stripe contesta «no existe» y el script para); mejor
    una restringida (`rk_…`) con permiso de escritura en suscripciones, creada en esa cuenta y ese modo. **No se escribe
    en la línea de órdenes**: PowerShell 5.1 guarda cada línea en su historial
    (`%APPDATA%\Microsoft\Windows\PowerShell\PSReadLine\ConsoleHost_history.txt`), y la clave se quedaría ahí. Se pide
    sin que se vea:
    `$env:STRIPE_SECRET_KEY = [Net.NetworkCredential]::new('', (Read-Host -AsSecureString 'Clave de Stripe')).Password`
    (pegar la clave y Intro), y al acabar `Remove-Item Env:STRIPE_SECRET_KEY`. Con los emuladores no se acepta ninguna
    (las pruebas usan un Stripe falso) y una del modo real (`live`), solo con producción.
- **Pruebas**: `npm run test:administracion` (`pruebas-funciones/administracion.test.js`), con los emuladores de Firestore y
  Auth, también en cada push: los frenos del destino y de la clave, lo que se pide escribir (también en producción), que
  un uid con barras no se acepta, que la exportación lleva todo y nada de otra cuenta (también de una sin ficha), dónde se
  puede escribir (repositorios y OneDrive), el orden con Stripe (solo lo vivo; un «no existe», un fallo o la falta de
  clave no borran nada; la lectura de `--simular` no cancela), que no se toca otra cuenta, que «queda algo» se dice, la
  confirmación de la línea de órdenes y los huérfanos (también más de 100). Las dos preguntas de producción se prueban
  con el lector de verdad (`confirmar`, con la entrada por una tubería), no por la línea de órdenes entera: con los
  emuladores el destino nunca es producción. Sin automatizar: la salida «⚠ Queda algo» de la línea de órdenes (haría falta un Auth que no borre dentro del
  proceso hijo; el resultado en el que se apoya sí se prueba). Contra `dev` o `prod` no se prueba solo: lo lanza Pablo.

## Notificaciones push

- **Cliente** (`auth-bootstrap.jsx`; las decisiones, sin Firebase, en `logica/buzon-avisos.js`, con casos en
  `validacion/`):
  - `window.requestPushPermission` pide el permiso y comprueba que FCM da un token. No escribe nada.
  - `window.sincronizarBuzonAvisos` (llamado desde `app.jsx` al abrirse la app y al cambiar los avisos o el
    idioma, también con los dos apagados) mantiene el **buzón de avisos** `users/{uid}/avisos/push` (forma,
    firma y cuándo se escribe o se borra, en `datos.md`).
  - `window.disablePushNotifications`, al quitar los dos avisos: primero el buzón y al final la revocación del
    token, que es lo que puede tardar.
  - `window.signOutUser`: el aparato sale de la lista (3 s como mucho) y el navegador queda marcado para estrenar
    token la próxima vez.
  - `window.estadoAvisosEsteAparato` dice si este aparato puede recibirlos («concedido», «bloqueado»,
    «sin-pedir», «sin-soporte»).
  - Las operaciones del buzón van en fila; la de cerrar sesión tiene un límite de 3 s, porque una escritura de la
    cuenta que sale puede no resolverse nunca y dejaría atascadas las de la siguiente.
  - **Sesión del buzón** (`sesionBuzon`): sube en `onAuthStateChanged` y al acabar el turno de cerrar sesión. Cada
    tarea apunta la de cuando se pidió y, al empezar y antes de cada escritura y de guardar la firma, comprueba
    que es la misma, que la cuenta es la de ahora y que no se está borrando (`sigueVigente`). Comparar solo la
    cuenta no bastaba: Firestore guarda las escrituras pendientes de una cuenta hasta que vuelve a entrar, así que
    si se cierra sesión sin conexión y la misma cuenta vuelve a entrar en esa visita, lo que esperaba detrás se
    ejecutaba en la sesión nueva (por ejemplo, sacar del buzón el token recién apuntado).
  - **«Eliminar cuenta»** (`cuentaBorrandose`): mientras la función borra, y después, la fila no escribe nada en
    el buzón de esa cuenta; si no, una tarea que escribiera después del borrado volvería a crear `avisos/push` y
    las funciones seguirían avisando a ese aparato. No se espera a la fila (puede estar atascada sin conexión).
  - `deleteToken` no acepta el service worker: si en esa visita no se ha llamado antes a `getToken`, intenta
    registrar `/firebase-messaging-sw.js` (que no existe) y falla. Por eso la revocación llama antes a
    `getToken` con el nuestro (solo con el permiso concedido: si no, `getToken` lanzaría la pregunta del
    navegador) y, si FCM no contesta, se da de baja de la suscripción push del navegador.
- **La enseña la librería de Firebase**, ella sola, desde `sw.js` (con `firebase.messaging()` basta), cuando la app está cerrada
  o detrás; con la app delante no sale nada. Enseña todo mensaje que lleve `notification`, así que **no hay que enseñarlo también
  a mano** (`onBackgroundMessage` con `showNotification`): cada aviso saldría dos veces, como pasó hasta que se quitó.
- **El mensaje** (`enviarAlBuzon`, `buzonAvisos.js`): `notification` (título y texto), `webpush.notification.tag` (la etiqueta:
  un aviso sustituye al anterior del mismo tipo que siga sin mirar, no al del otro; con `renotify`, para que suene también entonces) y `data` (`tag` y, en el de descongelar, `dia`,
  mañana: lo que lee `sw.js` al pulsarlo).
- **Al pulsarlo se abre su pantalla.** `sw.js` (`notificationclick`) pone delante la ventana de la app y le manda un mensaje; si no
  hay ninguna, abre `index.html#aviso=…&dia=…`. La app (`ui/estado/avisos.js`) espera a estar cargada, con el alta hecha y
  sin nada a medio escribir (`navegacion.md`, «Algo a medias»), y `destinoDeAviso` (`logica/buzon-avisos.js`) dice adónde: el de pesaje, a
  Peso; el de descongelar, al menú en el día de mañana (al simple, si es el único que hay o el completo no tiene ese día). Cuatro cosas
  que no se ven:
  - el mensaje lo escucha `index.html`, antes de cargar nada, y lo deja en `window.avisoPulsado`: puede llegar con la página cargando o en
    la pantalla de entrar, sin la app montada;
  - `sw.js` escucha el toque **antes** de cargar Firebase, y no deja que le llegue: su librería, sin dirección en el mensaje, solo cierra
    el aviso;
  - va detrás de la «#» y no como «?»: así no viaja al servidor ni crea otra copia de `index.html` en la caché (con «?», sin conexión no
    abriría);
  - las funciones y la app se pueden desplegar en cualquier orden: sin la etiqueta nueva, `sw.js` entiende que es el de pesaje, y sin
    `dia` el menú se abre en hoy.
- **Un aviso nuevo**: su etiqueta en la función, y la misma en `logica/buzon-avisos.js` con su destino. Con una etiqueta que no conoce,
  la app se abre donde siempre.
- Dos avisos comparten permiso, cada uno con su interruptor en Ajustes: el recordatorio de pesaje
  (`perfil.notificacionesPush`) y el aviso para descongelar (`perfil.avisoDescongelar`). Son de la cuenta: el
  buzón lleva los dos y la lista de aparatos, y llegan a todos los aparatos con el permiso concedido. Un aparato
  sin permiso ve en Ajustes «Recibir los avisos aquí», que lo apunta sin tocar los interruptores (o, si el navegador
  las tiene bloqueadas, cómo desbloquearlas).
- En iPhone/Safari solo llegan si la PWA está instalada de verdad; no se puede evitar con código.
- **Funciones** (`buzonAvisos.js`, compartido, `recorrerBuzones`): piden solo los buzones con su aviso activado
  (`collectionGroup("avisos").where("pesaje" | "descongelar", "==", true)`), por páginas y unas pocas cuentas a
  la vez («Escala e índices», abajo). `sendDefrostReminders` no lee nada más. `sendWeighInReminders` decide con
  los datos de pesaje del buzón (`pesoVecesSemana`, `pesoPausado`, `ultimaPesada`, `datos.md`) **sin abrir nada
  de la cuenta**; si el buzón no los trae (lo escribió una app sin actualizar, o un dato no tiene la forma
  esperada) o dice «sin seguimiento» (`pesoVecesSemana: null`: con el recordatorio activado la app de ahora nunca
  lo escribe, así que es un buzón a medias, `pesajeDelBuzon`), abre `data-v1` como antes (día sugerido, pausa,
  pesada de hoy: solo lee `pesoTracking` y el perfil, así que la versión 2 de `data-v1`, que saca las comidas a sus
  meses desde R4 · S5b, no le cambia nada) y, si el perfil dice que está
  desactivado, manda el perfil. Los dos caminos deciden igual (`motivoParaNoAvisar`, con una prueba que lo
  compara). Por el camino del buzón, el buzón es la única fuente, como en el de descongelar: la app lo pone al
  día al cambiar el interruptor (también sin permiso, F4) y lo borra al quitar los dos avisos. Envían a todos los
  aparatos a la vez (`sendEachForMulticast`) y quitan del buzón los tokens que FCM da por caducados o inválidos
  (`registration-token-not-registered`, `invalid-registration-token`); cualquier otro fallo se deja para el
  siguiente aviso, con una línea `WARNING` por aparato. Si en toda la pasada no ha salido **ninguno** y alguno ha fallado,
  una `ERROR` al final («…: no ha salido ningún aviso…», `avisarSiNoHaSalidoNinguno`), que es la que manda un correo
  («Registro de errores y alertas», abajo). El día del pesaje es el de la ejecución programada (`scheduleTime`), no el del reloj.
- **El de pesaje, solo con Premium** (`tienePremium`, en `sendWeighInReminders.js`): sin él no se puede apuntar el peso. Mira
  `users/{uid}.premium.active`, como las demás funciones, y solo de quien ese día lo recibiría: una lectura más por aviso, no por
  cuenta. No va en el buzón porque lo escribe la app, y así vale desde el día en que empieza o se acaba. No apaga el interruptor:
  si se hace Premium, el aviso vuelve solo. Si no se puede leer, **se avisa** (peor es dejar sin él a quien paga), con una línea
  `WARNING`; si no se ha podido leer de nadie, una `ERROR` al final. El de descongelar es gratis y no mira nada de esto.
- **Registro de diagnóstico, a propósito**: cada ejecución deja, al final (con páginas, el total no se sabe hasta
  leer la última), una línea con cuántas cuentas tocaban («Recordatorio de pesaje: N candidato(s) con el
  recordatorio activado (A decidido(s) con el buzón y B abriendo sus datos)», «Aviso para descongelar: N
  buzón(es)…») y, por cuenta, el uid y por qué se envía («enviado a N de M aparato(s)») o se omite («…, se
  omite»); en el pesaje, con «(según el buzón)» o «(según sus datos)», o «sin Premium, se omite». Cuando «abriendo sus datos» se quede en 0
  de forma estable, ya no quedan buzones de antes. Si falta un índice, una línea de aviso (`WARNING`) «falta el
  índice de «pesaje»…» (plan B, abajo); si hay que volver a pedir una página, otra «fallo pasajero al leer una
  página de buzones…». Sin datos de salud. Se consulta en Google Cloud → Logging → Explorador de registros,
  buscando `candidato`, `omite`, `enviado`, `índice` o `pasajero`.
- **Pruebas**: `npm run test:avisos` en `functions/` (`pruebas-funciones/avisos.test.js`), con el emulador de
  Firestore y un FCM falso: a quién se avisa, en qué idioma, que no se lee nada de más (un espía apunta cada
  documento y cada página que se pide), que los tokens caducados o inválidos salen y que un fallo pasajero no
  quita a nadie; la escala (páginas de 2, tandas de 2, el plan B al principio y a mitad, el reintento de una
  página tras un fallo pasajero) y los dos caminos del pesaje (con los datos en el buzón no se abre `data-v1`; sin
  ellos, o con «sin seguimiento», sí; y deciden igual) y su Premium (con él, sin él, caducado, pendiente y sin poder leerlo). Las funciones no se
  pueden desplegar en el proyecto de pruebas, así que esta es su prueba antes de producción.

### Escala e índices (tanda B)

Hasta la tanda B las dos funciones leían todos los buzones de golpe y los trataban con un solo `Promise.all`, y
el recordatorio de pesaje abría a la vez el `data-v1` (hasta 1 MiB) de todas las cuentas con el recordatorio.
Con unas pocas cuentas daba igual; con miles, se quedaría sin memoria o lanzaría miles de peticiones a la vez.

- **Solo los buzones con su aviso** (`where`): el de descongelar no lee los de quien solo tiene el de pesaje, ni
  al revés. En memoria se vuelve a filtrar (en el plan B es el único filtro).
- **Por páginas** de 300 (`ESCALA.tamanoPagina`), con cursor: cada página empieza justo después del último
  documento de la anterior, en el orden de su ruta (`orderBy(FieldPath.documentId())`). Solo hay una página en
  memoria.
- **20 cuentas a la vez** (`ESCALA.aLaVez`): cada página se reparte entre 20 «trabajadores» que cogen la
  siguiente cuenta en cuanto acaban la suya. Nunca hay más de 20 `data-v1` abiertos ni más de 20 envíos a FCM en
  marcha. Un fallo de una cuenta queda en el registro y no para a las demás. `ESCALA` es un objeto que las
  pruebas ponen pequeño (páginas de 2) para probarlo con pocos buzones; en producción no se toca.
- **Un reintento por página** (`leerPagina`): si leer una página falla por algo pasajero (códigos de gRPC 4,
  `DEADLINE_EXCEEDED`, y 14, `UNAVAILABLE`), se deja un aviso (`WARNING`) en el registro y se vuelve a pedir una vez
  tras 2 s (`ESCALA.esperaReintentoMs`). Sin él, un corte breve dejaba sin aviso a todas las cuentas que quedaban.
  Volver a pedir la misma página no repite a nadie (de ella aún no se ha tratado ninguna cuenta). Otros códigos no
  se reintentan, y si el reintento también falla, sigue como abajo.
- **540 s y 512 MiB** para las dos (lo de serie es 60 s y 256 MiB): con unas décimas de segundo por cuenta y 20
  a la vez, decenas de miles de cuentas por ejecución. No cuesta más con pocas cuentas: se paga el tiempo que
  corre. Firebase pone ese mismo plazo al trabajo de Cloud Scheduler que las lanza (si no, la daría por fallida
  a los 3 minutos aunque siguiera bien). Sin reintentos, los de serie: repetir una ejecución cortada mandaría el
  aviso dos veces a quien ya lo recibió. Si algún día no bastara (lo diría un `timeout` en el registro), habría
  que repartir el trabajo entre varias ejecuciones.
- **Índices** (`firestore.indexes.json`, apuntado en `firebase.json`): en una consulta sobre todas las cuentas
  (`collectionGroup`), Firestore exige un índice de campo con ámbito «grupo de colecciones» para cada campo
  filtrado, y no lo crea solo. El archivo tiene `"indexes": []` y dos `fieldOverrides`, `avisos` / `pesaje` y
  `avisos` / `descongelar`, cada uno con **los tres índices de serie de ámbito colección** (ascendente,
  descendente y `array-contains`: un `fieldOverride` sustituye la configuración automática del campo, así que si
  no se listan se perderían) **más el ascendente de ámbito grupo de colecciones**, que es el que usa la
  consulta. La paginación no pide nada más: cada entrada de un índice de un campo ya va ordenada por valor y,
  a igualdad, por la ruta del documento (y Firestore rechaza un índice compuesto que no hace falta).
- **Plan B si falta el índice**: si la consulta filtrada falla con `FAILED_PRECONDITION` (código 9: el índice no
  existe o aún se está creando), la función lo deja en el registro con `logger.warn` (con el enlace que da
  Firestore) y sigue leyendo **todos** los buzones, también por páginas, y filtrando en memoria, como antes.
  Sigue desde el mismo cursor, así que nadie se queda sin aviso ni lo recibe dos veces. Cubre un despliegue en
  mal orden y los minutos que tarda en crearse un índice. Cualquier otro error al leer (pasado el reintento, si
  era pasajero) no activa el plan B: se registra como error y esa ejecución termina ahí. **El emulador no exige
  índices**: las pruebas no notarían uno que falta; por eso el plan B se prueba simulando el error.
- **Publicar los índices**: antes, `firebase firestore:indexes --project prod` (y `--project dev`) para ver qué
  índices y *field overrides* tiene ya el proyecto. Después, `firebase deploy --only firestore:indexes --project
  dev` y luego `--project prod`. Si el CLI dice que el proyecto tiene índices o *field overrides* que no están en
  el archivo y pregunta si borrarlos, la respuesta es **no** (los de este archivo son los únicos que usa el código,
  pero los otros pueden ser de algo que no está aquí). **Nunca `--force`**: borra sin preguntar todo lo que no esté
  en el archivo (sin él, el CLI solo borra si se contesta que sí, y en modo no interactivo solo avisa). Crearlos
  tarda unos minutos; se ve en la consola de Firebase → Firestore → Índices, en los de un solo campo. Ojo:
  `firebase deploy --only firestore` (sin `:rules`) publica ya las reglas **y** los índices.

### Orden de publicación de la tanda B

1. **Reglas**: `firebase deploy --only firestore:rules --project dev`, probar la app en `localhost`, y
   `--project prod`. Van primero porque la app nueva escribe los datos de pesaje en el buzón: con las reglas de
   antes, esa escritura se rechaza entera (no se apuntarían aparatos nuevos ni llegarían los cambios de idioma
   o de interruptores; los avisos seguirían saliendo con el buzón que hubiera).
2. **Índices**: mirar antes lo que hay (`firebase firestore:indexes --project prod`), `firebase deploy --only
   firestore:indexes --project dev` y `--project prod` (sin `--force`; «Publicar los índices», arriba), y esperar a
   que estén habilitados. Si las funciones llegan antes, no pasa nada grave: plan B (leen todos los buzones, como
   hoy) y un aviso en el registro.
3. **Funciones**: `firebase deploy --only functions:sendWeighInReminders,functions:sendDefrostReminders`. Con
   los buzones de antes abren `data-v1`, como hoy, así que pueden ir antes que la app; y la app nueva con las
   funciones de antes tampoco rompe nada (ignoran los campos nuevos y siguen abriendo `data-v1`).
4. **La app**: `git push`. Desde ahí, cada cuenta pasa sola al camino del buzón la primera vez que abre la app
   nueva con el recordatorio activado.

### Orden de publicación del pesaje solo con Premium

Primero la función (`firebase deploy --only functions:sendWeighInReminders --project prod`) y después la app: Ajustes dice que sin
Premium el recordatorio no llega, y con la función de antes no sería cierto. Al revés no se rompe nada. No hay reglas ni índices que
publicar, y la app de antes funciona igual con la función nueva.

### Paso del token de antes al buzón (R8)

Antes, cada cuenta guardaba un único token en `rueda-de-platos:push-token-v1` y las funciones lo buscaban
leyendo todos los documentos de todas las cuentas. Para que nadie se quedara sin avisos ni un día, el cambio fue
en este orden, ya hecho: reglas con el buzón (`dev`, prueba en `localhost`, `prod`) → la app escribe el buzón y
sigue escribiendo el token de antes → comprobar que las cuentas con token tienen ya su buzón → desplegar solo las
dos funciones (`firebase deploy --only functions:sendWeighInReminders,functions:sendDefrostReminders`).

Después vino la limpieza, también hecha:

- **La app** deja de escribir `push-token-v1` y lo borra una sola vez por cuenta y aparato, al abrirse (marca
  `fooddraft:push-token-v1-borrado:<uid>`; borrarlo en cada apertura costaría una escritura aunque el documento
  ya no exista). Las funciones no lo leen, así que no hay orden que respetar con ellas.
- **Las reglas** ya no aceptan la clave (ni el caso especial de 4096 caracteres que tenía en `tamanoMaximo`). Se
  quitó a la vez que la app dejaba de escribirla, sin esperar: el service worker pide los archivos de la app a la
  red primero, así que cada aparato estrena la versión nueva la próxima vez que abre la app con conexión. Solo
  una copia vieja que siguiera abierta (o sin conexión) haría su `await setDoc(push-token-v1)` sin proteger al
  activar los avisos; fallaría esa vez y funcionaría al volver a abrir la app. No se pierde nada.
- **Lo que se queda a propósito**: el borrado de la app (`limpiarTokenDeAntes`, su marca y su paso en
  `planSincronizacion`). Borrar sigue permitido (las reglas dejan borrar cualquier clave propia, también una
  desconocida, con su prueba), y es lo que quita el token de las cuentas que aún no han abierto la app nueva.
  Cuesta una escritura por cuenta y aparato, una sola vez. Se podrá quitar cuando ya no quede ninguno; si no, el
  que quede no lo lee nadie y se va con «Eliminar cuenta». La prueba de las reglas que lee el código de la app
  salta esta clave (`CLAVES_QUE_SOLO_BORRA`), porque la app la nombra solo para borrarla.

## Registro de errores y alertas

Para enterarse de lo que falla **después** de publicar. Todo va a los registros de Google Cloud (Cloud Logging), que se
borran solos a los 30 días, y dos alertas que los leen mandan un correo a quien mantiene la app.

**`registrarError`** (`functions/registrarError.js`) recibe un aviso pequeño de la app y lo escribe en una línea
`WARNING`, «Error de la app: motor.apartado (permission-denied)», con los campos aparte (`jsonPayload`):

| Campo | Ejemplo | Forma que acepta |
|---|---|---|
| `tipo` | `error-app` | Lo pone la función: es lo que busca la alerta |
| `codigo` | `motor.apartado` | Dos nombres del código separados por un punto. Obligatorio: sin él no se escribe nada (`invalid-argument`) |
| `causa` | `permission-denied`, `auth/network-request-failed`, `TypeError`, `vieja` | Un código de Firebase, un nombre del código, o el nombre de un error de JavaScript (acaba en `Error` o `Exception`) |
| `operacion` | `ponerPesada` | El nombre de una operación del motor, nunca lo que lleva |
| `lugar` | `ui/menu/compra.jsx:120:14` | Un archivo de la app (`ui/`, `logica/` o la raíz), con su línea y su columna o sin ellas |
| `publicacion` | `2026-12-23T09:59:53Z` | La hora en que se publicó la copia de la app que ha fallado, en UTC |
| `navegador` | `chrome 143` | `chrome`, `edge`, `samsung`, `firefox`, `safari` u `otro`, y la versión mayor |
| `sistema` | `android` | `android`, `ios`, `windows`, `mac`, `linux` u `otro` |
| `instalada` | `true` | Sí o no |

- **Nunca escribe** quién es, las cabeceras (la IP, el navegador entero), el mensaje del error ni lo recibido tal cual. Un
  campo que no conoce, o sin su forma, se tira y el resto se escribe. La forma es estricta para que no quepan un texto, un
  peso o un uid, pero no es una lista: una sola palabra en minúsculas pasa por `causa`. Las listas cerradas le tocan a la
  app; esto es la segunda barrera. `lugar` se tira también si es del período (`logica/periodo.js`, `ui/cuerpo/periodo.jsx`, `ui/ajustes/periodo.jsx`):
  diría que en ese aparato se lleva.
- **Limpia lo recibido antes de dárselo a la librería de Firebase**, que escribe por su cuenta lo que no entiende (un cuerpo
  sin su `data` sale entero, y sin mirar App Check). Por eso `registrarError` no es el `onCall` a secas, sino una función
  pequeña que lo envuelve. Dos cosas se quedan fuera, porque pasan antes o no son el cuerpo: con un JSON roto, el servidor
  web de Google escribe el principio de lo recibido; y con un `Content-Type` raro o un token inventado, la librería escribe
  un trozo de ellos. Son peticiones hechas a mano; la app no las manda.
- **Un código, una causa o una operación nuevos no obligan a desplegar** si siguen esa forma: nombres del código de 27
  letras como mucho, sin cifras ni tildes, y con una palabra de una sola letra como mucho entre dos (`pasarComidasAMeses`).
  Una prueba pasa por la función los códigos y las causas de la app y los nombres de verdad de las operaciones y los motivos
  del motor. Un navegador, un sistema
  o un campo nuevos, sí obligan.
- **Exige App Check y no pide sesión**: fallar al entrar es de lo que más interesa. La app la llama **sin**
  mandar la sesión: una caducada haría que la librería rechazara el aviso.
- **200 líneas por hora de reloj** (`LINEAS_POR_HORA`), contadas en memoria, con una sola instancia. La primera que no cabe
  deja una línea `ERROR`, «Registro de errores lleno», y no se escribe más hasta la hora siguiente. Es un freno de gasto,
  no un dato: si la función se apaga, la cuenta vuelve a cero. Cuenta los avisos; la librería escribe además una línea
  `DEBUG` por petición, que no tiene tope.
- **Sin la IP en los registros**: Cloud Run apunta por su cuenta cada petición, con la IP y el navegador, y por la hora
  diría desde dónde ha fallado. Se quita con una exclusión en el enrutador de registros, solo para esta función (abajo).
- **No son avisos «anónimos»**: si lo que falla es otra función (el pago, la foto), el registro de esa función tiene, a la
  misma hora, el uid o la IP. Lo que se puede decir es que no llevan quién es.

**En la app** (`logica/registro-errores.js`, sin imports y con casos en `validacion/`; `auth-bootstrap.jsx` lo crea lo primero
de todo): `window.registrarError(codigo, error, { operacion })`, y en `ui/`, `registrarError` de `ui/comun/registrar.js`. No
devuelve nada y no lanza nunca. Va **al lado** del `console.warn` de cada sitio, sin quitarlo.

- **La app nunca manda un texto que venga de fuera del código.** Cada campo sale de una lista cerrada (`CODIGOS`, `CAUSAS`), de
  un número con límites o de una forma fija. El mensaje del error no se manda: solo se mira para quitarlo de la pila. El caso
  del «centinela» pasa un texto marcado por todos los códigos y comprueba que no sale.
- **Un código nuevo** se añade a `CODIGOS`, con cuándo no se manda, y a la tabla de abajo. ESLint marca un
  `registrarError("…")` que no esté (`codigo-de-error`).
- **`lugar`**: el primer archivo de la app que sale en la pila. **En Safari (iPhone, iPad, Mac) solo se sabe si es de `logica/`**:
  no hace caso de `sourceURL`, que es lo que da nombre al código que transforma Babel. Por eso, un error de una pantalla o de
  `auth-bootstrap.jsx` (`app.excepcion`) no llega desde Safari; los demás códigos, sí, sin lugar. Las librerías (`librerias/`) se saltan, aunque
  estén en nuestra web: el lugar es el archivo nuestro que las llamó. Safari además quita de la pila una función que acaba en
  `return otra()`: entonces sale el archivo que la llamó a ella, o ninguno.
- **Un fallo de una operación del período no se cuenta de ninguna forma** (`OPERACIONES_SIN_AVISO`), ni quitándole el nombre: las
  demás operaciones sí lo llevan, y un aviso del motor sin él señalaría a estas. A cambio, si guardar el período fallara a todo
  el mundo, esta alarma no lo diría. Una operación nueva del período se añade a esa lista (un caso compara las dos).
- **El período tampoco sale por el lugar**: de sus archivos (`ARCHIVOS_SIN_LUGAR`) no se manda el lugar, y de los que usan sus datos (`ARCHIVOS_SIN_LINEA` y
  todo `ui/cuerpo/`), solo el archivo. Un caso busca quién los usa y falla si falta alguno en la lista.
- **Límites**: cada código con su lugar y su operación, una vez por visita, y 10 en total. Un mismo error que pasa por dos sitios
  cuenta en el primero. Sin conexión, esperan en la memoria; si se cierra la app, se pierden.
- **Cómo viaja**: un `fetch` a mano y no `httpsCallable`, que mandaría la sesión. Si App Check no da su token o la función falla, se
  abandona.
- **En `localhost` y con los emuladores no se envía**: sale en la consola la línea que se habría enviado, «Registro de errores (aquí
  no se envía): …». Un navegador automático (`navigator.webdriver`) tampoco envía nada en la web de verdad.
- **Probar que llega**, en la app real: F12 → Consola → `registrarError("prueba.manual")`. Tiene que salir en el Explorador de
  registros y llegar el correo.

| Código | Qué ha fallado | Qué mirar |
|---|---|---|
| `app.excepcion`, `app.promesa` | Un error que nadie ha recogido | `lugar`. Un error al pintar una pantalla la deja en blanco |
| `app.cargar` | No se ha podido cargar la interfaz: se queda en «Cargando…» | `lugar` es el archivo que no ha llegado. Con `TypeError`, uno suelto puede ser un corte: con mala cobertura el navegador sigue diciendo que hay red, y basta con que falle un archivo. Si coincide con una publicación, «Web publicada» en GitHub |
| `cuenta.entrar` | Entrar, crear la cuenta, recuperar la contraseña o verificar el correo (lo normal, como una contraseña mal, no se manda) | `causa`: `auth/unauthorized-domain` y `auth/invalid-api-key` son de la configuración, en Firebase → Authentication |
| `cuenta.leerFirmas`, `cuenta.firmar` | Los consentimientos: no se puede entrar | `permission-denied`: las reglas publicadas |
| `cuenta.eliminar` | «Eliminar cuenta» | El registro de `deleteaccount` a esa hora. Es un derecho: que no se quede sin atender |
| `avisos.token` | Activar los avisos del móvil | `causa`: `messaging/token-subscribe-failed` y `AbortError` suelen ser del navegador o de una red que corta; si son muchos, la clave VAPID |
| `pago.abrir`, `pago.portal`, `ia.foto`, `ia.recetas` | La función ha fallado. **Un `internal` suelto puede ser un corte de red** (Firebase da el mismo código); varios seguidos, no | El registro de esa función a esa hora; si no tiene nada, el permiso público («Reglas de esta área», la región) |
| `datos.cargar` | La cuenta no abre: pantalla de «Reintentar» | `permission-denied`: las reglas o App Check. `Error`: un documento que no se puede leer |
| `datos.mudarComidas` | Pasar las comidas a sus meses (se reintenta en la visita siguiente) | Si se repite, `sincronizacion.md`, «Las comidas por meses en la app» |
| `datos.copiarAntiguos` | Copiar a la cuenta lo guardado en el navegador antes de haberla | Solo pasa en aparatos de los primeros tiempos |
| `datos.grande` | `data-v1` pasa de 700 KB: hay tiempo | `datos.md`, «Tamaño de data-v1»: buscar qué lo hincha |
| `datos.tope` | `data-v1` ya no cabe: **alguien no puede guardar** | Lo mismo, con prisa. Sale junto a `motor.apartado` |
| `motor.apartado` | Un cambio que no se ha podido guardar en la cuenta: **se queda solo en ese aparato** | `operacion` dice cuál. Se vuelve a probar y a contar en cada visita (salvo `vieja`): líneas iguales en días distintos pueden ser una sola persona con un solo cambio. `permission-denied`: las reglas (¿una clave sin publicar?) o el tamaño; `invalid-argument`: el tamaño; `lanza`: un fallo del código; `vieja`: llevaba más de 400 días esperando |
| `motor.directa` | Corregir, borrar o importar entrenos. La pantalla dice que hace falta conexión, pero no era eso | Como `motor.apartado` |
| `motor.operacion` | Un cambio que ni se ha llegado a hacer en la pantalla | `operacion` y `lugar`: es un fallo del código |
| `motor.documentoPerdido` | Un documento que existía ha desaparecido, y la cuenta sigue: **grave** | Quién ha podido borrarlo (la consola, `administracion/`). Hay copias de seguridad de 7 días |
| `motor.ilegible` | Un documento del servidor que no se puede leer, también un mes antiguo (la pantalla solo dice que falta) | Lo ha escrito mal alguien (la consola, un fallo), o una migración falla con unos datos viejos: no se escribe encima. Si empieza al publicar, es la migración |
| `motor.escuchar`, `motor.enviar`, `motor.arrancar` | El motor no recibe, no envía o no arranca (reintenta solo) | `permission-denied`: las reglas o App Check. Sueltos, nada |
| `motor.parado` | Más de 120 cambios por minuto: un bucle, y el motor deja de enviar | La `publicacion`: es un fallo nuevo del código |
| `motor.colaLocal` | La cola de cambios del aparato no se puede leer, o no cabe | `QuotaExceededError`: el navegador, lleno. Uno suelto, nada |
| `motor.suscriptor` | Una pantalla ha fallado al recibir un dato | `lugar` |
| `entreno.terminar` | «Guardar entreno» no ha guardado: el entreno sigue en curso | Suele venir con `motor.operacion`, que dice por qué |
| `registro.codigoDesconocido` | Alguien ha llamado con un código que no está en la lista | No debería pasar: lo marca ESLint |
| `prueba.manual` | Una prueba a mano | Nada |

**Lo que no se ve** (puntos ciegos): que App Check falle a todo el mundo o que alguien lo tenga cortado (se ve en Firebase → App
Check); un cambio que no sale nunca con un fallo que parece pasajero (el motor lo reintenta sin fin y la cabecera lo dice); que la
app no llegue a arrancar (un error de sintaxis en `auth-bootstrap.jsx`: al publicar, «Web publicada»); y los errores
de pantalla en Safari.

**Las dos alertas** (Google Cloud → Monitoring → Alertas; se crean a mano, no están en el repositorio):

| Alerta | Filtro | Un correo como mucho cada |
|---|---|---|
| **Falla el servidor** | abajo, el primero | 1 hora |
| **Falla la app** | abajo, el segundo | 2 horas |

```
severity>=ERROR
resource.type=("cloud_run_revision" OR "cloud_scheduler_job")
NOT "Invalid request, unable to process."
```
```
resource.type="cloud_run_revision"
resource.labels.service_name="registrarerror"
jsonPayload.tipo="error-app"
jsonPayload.message:"Error de la app: "
```

- **El segundo filtro pide las cuatro cosas**, y no solo `tipo`: en las demás funciones, la librería de Firebase escribe
  entero un cuerpo sin su `data`, así que cualquiera podría poner ahí `tipo` y mandar correos. El mensaje no se puede
  falsificar: lo pone siempre quien escribe la línea. Si se cambia el texto «Error de la app: », se cambia la alerta.
- **Cualquier `ERROR` de una función manda un correo**: al escribir un `logger.error` nuevo, que sea algo que haya que
  mirar. Lo que se arregla solo, o lo que puede provocar cualquiera desde fuera, es `logger.warn`. Por eso `stripeWebhook`
  deja en `WARNING` una petición sin la cabecera `stripe-signature` (no es Stripe) y en `ERROR` una con la firma mal (puede
  ser el secreto equivocado, y entonces no se activa el premium de nadie), y un aparato suelto al que no llega un aviso es
  `WARNING`.
- **El mensaje que se quita** lo escribe la librería de Firebase, como `ERROR`, cuando alguien abre la dirección de una
  función en el navegador o la llama mal, antes de mirar App Check: cualquier robot mandaría un correo. Se busca el texto
  sin decir en qué campo, porque la línea lleva detrás la pila. `test:errores` falla si una versión nueva de la librería
  cambia ese texto; entonces hay que cambiarlo también en la alerta.
- **La exclusión de las peticiones** de `registrarError` (Logging → Enrutador de registros → `_Default` → Editar →
  exclusión `sin-peticiones-registrar-error`). Solo quita el apunte de cada petición; las líneas de la función se quedan:
  ```
  resource.type="cloud_run_revision"
  resource.labels.service_name="registrarerror"
  log_id("run.googleapis.com/requests")
  ```

**Al recibir un correo**, se abre su enlace (o Logging → Explorador de registros, con el filtro de la alerta) y se mira:

- **Falla la app**: `codigo` dice qué estaba haciendo; `causa`, el tipo de fallo; `lugar`, dónde. Cuántas líneas iguales hay
  y si todas son del mismo navegador o de la misma `publicacion` separa un fallo de todos de uno suelto. `publicacion` es la
  hora: `node ci/que-habia-publicado.mjs <publicacion>` dice qué commit era (`pruebas-automaticas.md`, «La web publicada»).
  La línea de `lugar` es la del código ya transformado por Babel (en el aparato o al publicar, que sale igual), no la del archivo: se ve abriendo ese archivo en las
  herramientas del navegador.
- **Falla el servidor**: `resource.labels.service_name` dice qué función (en minúsculas) y el mensaje, qué ha pasado.
  - «Firma de webhook de Stripe inválida»: si se repite, el secreto `STRIPE_WEBHOOK_SECRET` no es el del destino de Stripe.
    En Stripe → Webhooks se ve si sus avisos están fallando (los reintenta hasta 3 días). Una suelta puede ser alguien probando.
  - «…: no ha salido ningún aviso…»: las líneas `WARNING` de justo antes llevan el error de FCM de cada aparato.
  - «Registro de errores lleno»: o la app falla a mucha gente a la vez o alguien insiste a propósito. Las 200 líneas de
    esa hora lo dicen: con el segundo filtro, se mira si son del mismo código.
  - «Data cannot be decoded from JSON», con un «Unhandled error» detrás: una petición hecha a mano con un token de App Check
    bueno, no un fallo de la app. En `registrarError` no puede pasar.
  - «Unhandled error», o cualquier otra: la función ha fallado; la pila va en el mismo mensaje.
- Una alerta no dice que algo **ha dejado de pasar** (que un día no salga ningún recordatorio): eso se mira en el registro
  de diagnóstico de «Notificaciones push».

**Pruebas**: `npm run test:errores` (`pruebas-funciones/errores.test.js`), sin emulador ni red. Lee la línea de verdad, el
JSON que guardaría Google Cloud: cada campo con lo que acepta y con un texto, un peso, un uid y casi su forma; las
operaciones y los motivos de verdad, leídos de `logica/`; que ni la sesión, ni la IP, ni las cabeceras, ni lo recibido
salen en ninguna línea, tampoco en las de la librería y con cuerpos mal hechos; el límite por hora; App Check; el webhook sin firma, con una mala y con una buena, y la gravedad de los avisos del móvil que fallan. Sin
automatizar: la exclusión, las alertas y los correos, que solo existen en Google Cloud. Se prueban a mano al crearlos:
una firma falsa al webhook tiene que mandar un correo, y abrir la dirección de una función en el navegador, no.

## Coste

`maxInstances: 10` pone un techo duro por función. La cuota mensual de Gemini se reserva en una transacción
antes de llamar y se devuelve si la llamada falla (ver `ia.md`).
