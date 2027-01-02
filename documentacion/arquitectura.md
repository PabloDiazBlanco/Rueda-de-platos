# Arquitectura: módulos, carga de la interfaz y arranque

Léelo antes de tocar módulos de `logica/`, `cargador-ui.js`, el arranque (`index.html`,
`auth-bootstrap.jsx`, `sw.js`) o el rendimiento. Las reglas generales (sin build, dónde se registra cada
archivo nuevo, cómo se escribe en `ui/`) están en el `CLAUDE.md` de la raíz y no se repiten aquí.

## Archivos de arranque (en la raíz)

```
index.html             → importmap + carga auth-bootstrap.jsx con cargador-ui.js. #root trae un marcador sin texto
                          que React sustituye
librerias/, adaptadores/ → React, los iconos, Firebase y Babel, copiados («Las librerías», abajo)
auth-bootstrap.jsx     → login, Firestore, App Check, puente con las Cloud Functions (window.*),
                          notificaciones, buzón de avisos y el motor de sincronización (window.motor,
                          sincronizacion.md); luego carga la interfaz con cargador-ui.js
codigo-traducido.json  → vacío aquí; al publicar, GitHub lo rellena con la interfaz ya traducida («Publicar ya traducido», abajo)
cargador-ui.js         → carga auth-bootstrap.jsx, app.jsx y ui/ (Babel, solo si hace falta, + registro de módulos
                          propio, sin build)
app.jsx                → componente principal: reúne los hooks de ui/estado/, decide si toca carga,
                          alta o app, lleva la navegación y pinta la pantalla elegida con su
                          cabecera y su barra de abajo
sw.js                  → service worker; tiene que estar en la raíz para que su alcance cubra toda la app
manifest.json, icon.svg, privacidad.html, terminos.html
```

## Dos proyectos de Firebase: producción y pruebas

`auth-bootstrap.jsx` elige la configuración de Firebase por `location.hostname`:

| Dónde se abre la app | Proyecto | App Check |
|---|---|---|
| `localhost`, `127.0.0.1` o `[::1]` (desarrollo, `validacion/`) | `rueda-de-platos-dev`: cuentas y datos inventados | No (el proyecto no lo exige) |
| Esos mismos hosts **con `?emulador=1`** (las pruebas de la app) | `demo-rueda-de-platos`, en los emuladores de este ordenador: nada sale a la nube | No |
| Cualquier otro host (GitHub Pages) | `rueda-de-platos`: las cuentas reales | Sí (reCAPTCHA v3) |

- Cualquier host desconocido cae en producción, nunca al revés: ningún usuario real puede acabar en pruebas.
- La decisión la toma `logica/entorno-firebase.js` (`entornoFirebase(location)`): primero el host y, solo en un host
  local, el parámetro. **Los emuladores** (Auth en el 9099 y Firestore en el 8080, los de `firebase.json`) son para las
  pruebas automáticas (`pruebas-automaticas.md`, «Las pruebas de la app»): con `?emulador=1` exacto, `auth-bootstrap.jsx`
  conecta Auth, Firestore y las funciones a `127.0.0.1` con el proyecto `demo-…`, que los emuladores reservan para
  pruebas (no necesita claves y nunca habla con la nube). Sin notificaciones push (no hay clave VAPID) ni funciones
  (no se arrancan: una prueba que las necesite las responde ella). Los enlaces de los correos vuelven con el parámetro,
  y la consola lo dice con un `info` («FoodDraft con los emuladores de Firebase…»). En producción no puede pasar: el
  host decide antes que el parámetro, y el grupo «Entorno de Firebase» de `validacion/` lo comprueba (también que las
  tres conexiones solo están dentro de `if (EN_EMULADOR)`).
- **Nunca se copian datos reales al proyecto de pruebas**: son datos de salud y deben quedarse en su sitio.
- El proyecto de pruebas está en el plan Spark (sin Cloud Functions desplegadas ni copias de seguridad) y su
  Firestore en `eur3`, igual que producción. Sus reglas son las mismas que las de producción: las dos se
  publican desde `firestore.rules` (`datos.md`), y sus índices desde `firestore.indexes.json` (`backend.md`). `.firebaserc` tiene los alias `dev` y `prod`; el proyecto
  por defecto sigue siendo producción, así que el de pruebas se elige siempre con `--project dev`.
- **La clave web de cada proyecto está restringida por sitio web** (Google Cloud → Credenciales → «Browser
  key»): producción, a `pablodiazblanco.github.io`, `rueda-de-platos.firebaseapp.com` y
  `rueda-de-platos.web.app`; pruebas, a `localhost:8420`, `127.0.0.1:8420`, `rueda-de-platos-dev.firebaseapp.com`
  y `rueda-de-platos-dev.web.app`. **El dominio `*.firebaseapp.com` de cada proyecto no se quita nunca**: desde
  él funcionan la página a la que llevan los enlaces de los correos (verificar el email, cambiar la contraseña)
  y la ventana de «Continuar con Google»; sin él, las dos fallan con `API_KEY_HTTP_REFERRER_BLOCKED`.
- **Qué no funciona aún en local**: las funciones (premium, Gemini, Stripe, borrar la cuenta), porque el
  proyecto de pruebas no tiene ninguna desplegada. Las dos de notificaciones se prueban con el emulador
  (`npm run test:avisos` en `functions/`, `backend.md`).
- **Las notificaciones sí funcionan en local**: cada proyecto tiene su clave VAPID (`VAPID_PRODUCCION` y
  `VAPID_PRUEBAS` en `auth-bootstrap.jsx`, de Firebase → Configuración → Cloud Messaging → Certificados push
  web) y `sw.js` elige la configuración de Firebase con la misma regla de `location.hostname`. Así se prueba
  el buzón de avisos con una cuenta de pruebas. Si Chrome bloquea el permiso en `localhost` («Notificaciones
  bloqueadas» en la barra de direcciones), se permite desde ese mismo aviso.

## Cuentas: entrar, recuperar la contraseña y verificar el email

Todo vive en `auth-bootstrap.jsx`, antes de cargar la interfaz: `WelcomeScreen` → `LoginScreen`, con tres
modos (iniciar sesión, crear cuenta y recuperar la contraseña) y «Continuar con Google»; con sesión, o
`VerificarCorreoScreen` o la app (`entrarEnLaApp`).

`entrarEnLaApp`, en este orden: carga la interfaz (`cargarApp`, solo código); comprueba las firmas de
consentimiento (`asegurarConsentimientos`) y, si falta alguna, enseña «Antes de empezar» y espera; solo después
crea `window.storage` (protegido con `protegerVersiones`, `logica/versiones.js`: si lee datos de una versión más
nueva de la app, no deja guardar nada y la app enseña «Actualiza FoodDraft»; y, por dentro, con la alarma de tamaño de
`data-v1`, `logica/tamano-datos.js`; las dos, en `datos.md`), copia los datos antiguos
del navegador (`migrateLocalDataIfNeeded`) y monta la app. Así
ningún dato de la cuenta se lee ni se guarda antes del consentimiento (`datos.md`, «Consentimientos»). La
pantalla vive en `ui/onboarding/antes-de-empezar.jsx` y `app.jsx` la exporta (`PantallaAntesDeEmpezar`) para que
`auth-bootstrap.jsx` la pinte con el mismo módulo de la interfaz, con su propio `Shell`. Si las firmas no se pueden
leer, sale la pantalla de «Reintentar» de la carga de datos (`ErrorCarga`), no la de firma; si es por la conexión, antes
se vuelven a leer solas al cabo de 1, 2 y 4 s, con «Cargando…» (`datos.md`). Lo firmado queda en
`window.consentimientos` (el año declarado lo usan el asistente de perfil y Perfil); se vacía al cambiar de cuenta.
`window.authProvider` se pone antes de las firmas, porque «Antes de empezar» ofrece «Eliminar cuenta» a quien no
llega a la edad mínima.

- **Verificación estricta del email**: una cuenta de correo y contraseña sin verificar (`necesitaVerificar`) no
  entra en la app ni lee nada: ve `VerificarCorreoScreen` hasta abrir el enlace del correo. Las de Google
  llegan verificadas. Las reglas de Firestore exigen lo mismo (`datos.md`).
  - Una cuenta **recién creada** (menos de 10 minutos) recibe el primer correo sola; una de antes de que
    existiera la verificación no recibe nada hasta pulsar «Enviarme el correo». El texto dice «te hemos
    enviado» solo si se envió desde ese dispositivo (`fooddraft:verificacion-enviada:<uid>`, que también
    marca el minuto de espera antes de reenviar).
  - «Ya lo he verificado» recarga el usuario y, si ya lo está, **renueva el token** antes de entrar: las reglas
    miran `email_verified` en el token, y sin renovarlo la primera lectura fallaría. Al volver a la pestaña
    (desde el correo) se comprueba solo. Al verificar no salta `onAuthStateChanged`, así que es la pantalla la
    que abre la app.
  - Los mensajes se guardan como clave o código de error y se traducen al pintar, para que sigan al cambio de
    idioma.

- **«¿Olvidaste tu contraseña?»** (modo `recuperar`) manda el correo de Firebase para cambiarla
  (`sendPasswordResetEmail`). Contesta siempre lo mismo, exista o no la cuenta (`login.enlaceEnviado`), para
  que la pantalla no sirva para averiguar qué correos usan la app. El enlace del correo vuelve a la app
  (`urlVueltaCorreos`: la dirección donde esté abierta, que tiene que ser un dominio autorizado de su proyecto).
- **Los correos de Firebase salen en el idioma de la app**: `LoggedOutFlow` pone `auth.languageCode` con el
  idioma elegido. Remitente, asunto y textos son las plantillas de Firebase (consola → Authentication →
  Plantillas); el nombre que enseñan es el **nombre público del proyecto**, que se cambia en la consola
  (Configuración del proyecto → General), no en el código.
- **Idioma de las pantallas de antes de abrir la app** (bienvenida, verificar el correo, «Antes de empezar»): el
  guardado en el navegador (`fooddraft:idioma`, `leerIdiomaGuardado`), porque se pintan antes de leer el perfil.
  `app.jsx` copia ahí `perfil.idioma` cada vez que lo lee, así que tras la primera apertura salen en el idioma del
  perfil; antes solo se guardaba al elegirlo en la bienvenida o en Ajustes.
- **La bienvenida de la primera vez** (`HistoriaScreen`, «Por qué existe esta app»): `entrarEnLaApp` llama a
  `watchForFirstProfileCompletion`, que, si la cuenta es nueva, escucha `data-v1` y la enseña cuando la foto del servidor
  trae el alta terminada o saltada (`sincronizacion.md`). Es nueva si el alta no está terminada **ni lo ha estado
  nunca**: el sello del alta (`_sellos.perfilOnboardingDone`) solo lo ponen terminarla, saltarla y «Repetir el
  cuestionario», así que quien vuelve a abrir la app con el cuestionario repetido a medias no la ve otra vez. Solo la
  vería otra vez con un cuestionario repetido antes de R4 (sin sellos) o hace más de 400 días (la poda de los sellos), y
  aún sin terminar. La escucha es de una sola sesión, como la comprobación de las firmas (`sesionArranque`):
  - se quita cuando la cuenta sale (`onAuthStateChanged`), antes de que Firestore rechace el documento por falta de
    sesión. Sin eso, al cerrar sesión con el alta a medias la consola daba «Uncaught Error in snapshot listener:
    permission-denied»;
  - lo que llegue tarde de una sesión que ya ha terminado no hace nada, y mientras se cierra la sesión
    (`cerrandoSesion`) no se enseña la bienvenida, que quedaría encima de la pantalla de entrar;
  - si la cuenta sale con la bienvenida abierta (desde otra pestaña, o con la sesión cerrada por Firebase en otro
    aparato), se quita también (`cerrarBienvenida`), para que no quede encima de la pantalla de entrar ni de la app de
    la cuenta siguiente;
  - si falla con la sesión abierta, lo apunta en la consola y no se reintenta: solo se pierde la bienvenida, como al
    abrir la app sin conexión.
- Los errores de Firebase se traducen en `traducirError` (`error.*`); uno sin traducir sale con su código
  (`error.generico`).
- Los colores de estas pantallas van escritos a mano, no con las variables de tema: se pintan antes de que
  exista `Shell`, que es quien las define. Está anotado para la revisión de producto.

## `ui/`: la interfaz (React)

`.jsx` si lleva JSX, `.js` si no. Todos los archivos están listados en `ui/archivos.json` (lo usan el
cargador y `sw.js`).

```
ui/archivos.json        lista de TODOS los archivos de ui/
ui/estilos.js           tipografías (FUENTE_TEXTO, FUENTE_TITULOS, FUENTE_MONO)
ui/pantallas.jsx        tabla destino → pantalla: junta las de ui/pantallas/, una por área
ui/estado/              hooks: datos.js (useDatos, usePremium, useCargaInicial, useVersionMayor, useEstadoMotor), menu.js (useMenu, el mismo
                          para Menú completo y simple), catalogo.js, perfil.js, peso.js, despensa.js
                          (useDespensa), entreno.js (useEntreno), cuerpo.js (useCuerpo),
                          avisos.js (useAvisoPulsado: el aviso push que se acaba de pulsar), navegacion.js (useNavegacion: la
                          pila de pasos, la flecha y la pregunta «¿Salir sin guardar?»; con historia.js, el «atrás» del
                          navegador), menu-en-uso.js (el último menú usado, y a dónde va un icono), apariencia.js (useApariencia: cómo
                          está puesto el inicio, y el muñeco), ordenar.js (useOrdenar: lo que dura mientras se ordenan sus iconos) y
                          restos.js (lo que ya no se usa y se borra del aparato). useDatos, useCuerpo y useEntreno
                          van por el motor de sincronización (sincronizacion.md), y perfil, peso, catálogo y menús mandan
                          operaciones de data-v1 por useDatos; motor.js (no es un hook) es lo que comparten los tres: el
                          motor de la sesión y hacer una operación sin que la pantalla se rompa
ui/comun/               las piezas de las pantallas (navegacion.md, «Las piezas comunes»): hoja, filas, botones, mas-menos, linea y
                          numeros.js (escribir, leer y mover números); y lo demás reutilizado: modal, confirmar (la pregunta de antes de hacer algo), tarjetas, buscador (el campo de buscar), categorias (iconos y colores),
                          cerrar-sesion, compartir (BotonCompartir), bloqueo-scroll (useBloqueoScroll),
                          a-medias (useAMedias, useSinGuardar, useHaCambiado: si hay algo a medio escribir), atras
                          (useAtras: qué se cierra con «atrás»), ventana (useVentana: lo que tienen en común las ventanas),
                          recordado (useRecordado: lo que recuerda una pantalla), salir-sin-guardar, hoy (useHoy, el
                          día de hoy, que cambia a medianoche con la app abierta; useDiaElegido), error-carga
                          (pantalla de reintento y «Actualiza FoodDraft»), aviso-motor (el aviso discreto de D-R4-2),
                          explicacion y explicaciones-vistas (la nota de cada pantalla, que se quita: navegacion.md),
                          aviso-politica (la política ha cambiado), registrar (registrarError, al registro de errores),
                          errores (mensajeErrorFuncion), meses-comidas (useMesesDeComidas: los meses de comidas que
                          enseña una pantalla),
                          mapa-corporal.jsx y sus trazados MIT (mapa-trazados.js)
ui/avatar/              el muñeco de cada persona: editor.jsx (la pantalla «Tu avatar»), muneco.jsx (Muneco, Encuadrado, Retrato), pelo.jsx,
                          cara.jsx, ropa.jsx, tema.js (sus colores) y de-antes.jsx (los dos de siempre, para quien no lo ha cambiado)
                          (fitdraft-gimnasio.md)
ui/marco/               Shell (variables de tema y estilos de impresión, en cabecera.jsx), cabecera, navegacion.js
                          (de quién cuelga cada pantalla, los iconos del inicio y las barras) y barra-inferior.jsx
ui/inicio/              el inicio, donde abre la app: iconos, carpetas, páginas, sus dibujos, sus colores y sus fondos (navegacion.md)
ui/servido/             el plato servido dibujado de una comida: PlatoServido, sus piezas, su vajilla y sus colores (servido.md)
ui/menu/ catalogo/ perfil/ onboarding/ peso/ premium/ ajustes/ despensa/ entreno/ cuerpo/ informes/
                        una carpeta por pantalla o grupo de pantallas
```

Las carpetas `ui/entreno/`, `ui/despensa/`, `ui/cuerpo/`, `ui/peso/`, `ui/menu/`, `ui/marco/`, `ui/servido/` y
`ui/premium/` tienen un `CLAUDE.md` que importa el documento de su área. No los carga el cargador ni los
cachea `sw.js` (no están en `ui/archivos.json`).

## `logica/`: cálculo puro

Sin JSX ni React. Se importan entre sí por **nombre corto** (el del importmap), nunca nada de `ui/` ni de
`app.jsx`.

```
comun.js               uid(), DAYS, primerEmoji: utilidades mínimas compartidas
macros.js              getFood, macrosFor, emptyMacros, addMacros, composedMacros, fmt
seleccion.js           sorteo ponderado y reglas de combinación (weightedPick, pickWithRules, allocateCounts...)
avatar.js              el muñeco de cada persona: OPCIONES, normalizar, desdeElAntiguo, esElDeAntes, aspectoPuesto (cuál se pinta),
                         tieneTipo, alAzar y lo que se guarda al cambiarlo (aspectoCon, conCosaDeLaCara, formaDeAspecto). Sin imports: lo leen
                         apariencia-operaciones.js, ui/avatar/ y ui/estado/apariencia.js
comida-calculo.js      mealComponents, mealTotals, dayTotals, mealExportParts, calcularListaCompra,
                         ingredientePorNombre y carpetaDeHueco (nombre del menú → ingrediente, por carpeta)
objetivos.js           PAL/TDEE/macros objetivo, calcularObjetivosPerfil, objetivosPorComida, presets de
                         reparto de comidas (PRESETS_COMIDAS) y la recomendación de preentreno
                         (recomendacionPreentreno: no toca ninguna fórmula)
menu-generador.js      generateMenu, lastPicksFromHistory: el motor de generación completo
platos.js              la pestaña Platos: el reparto en % que siempre suma 100, los puntos del plato, las veces y la
                       ficha de un plato (menu.md, «La pestaña Platos»)
grupos.js              grupos del catálogo (bloques, diseño 14): la regla común de cuándo un grupo usa su patrón
                         semanal (usaPatron, numerosDelPatron), patronesAlDia (rehace el patrón con los números de
                         cada plato), grupoDeCerrados e ID_GRUPO_CERRADOS, y lo que enseñan las pantallas
                         (lineaDelGrupo, numeroDelPlato, estadoEditorGrupo, totalesDeLaSemana). Sin imports
peso.js                seguimiento de peso: tendencia, cambios atípicos, ciclos, días sugeridos
salud-publica.js       sal, azúcares y fibra contra los umbrales de la OMS: la media de la semana (resumenNutrientesSemana) y un día (nutrientesDelDia)
resumen-mensual.js     calcularResumenMensual, pesoEnMes, cumplimientoMacrosMes, etapaAlAcabarElMes,
                         comidasPorDiaDelMes
decisiones.js          el historial de las decisiones del perfil y de la zona horaria (`decisiones` de data-v1): decisionesTras
                         (lo que escribe cada cambio del perfil) y decisionesAlAbrir (al abrir la app), y para leerlo valorEnFecha, objetivosDelDia, comidasDelDia y etapasDe
i18n.js                los idiomas, la función t() y cuándo se carga cada uno («Los textos, un archivo por idioma»)
i18n-<idioma>.js       los textos: i18n-es, i18n-en, i18n-ca, i18n-gl, i18n-eu. Solo datos
datos-iniciales.js     FOODS_SEED, CATEGORIAS_ALIMENTOS, initialData (cuenta nueva)
cuestionario.js        opciones del cuestionario de alta y construirIngredientesDesdeCuestionario (con la
                         proteína predeterminada, que pasa a ser la «base» del motor, A9)
migraciones.js         migrateData (también los números de cada plato de un grupo semanal, con grupos.js)
buscar-por-palabras.js la búsqueda por palabras de la app (buscarPorPalabras): el buscador de Ajustes y el de apps. Usa normalizarTexto, de
                         entreno-ejercicios
gestos.js              qué es deslizar un dedo a lo alto (sentidoDelGesto), por dónde empieza (porDondeEmpieza) y cuánto hay que girar la rueda
                         (sumarRueda). Sin imports
mas-usado.js           «Lo más usado» del buscador de apps (apuntarUso, masUsados, seCuenta). Usa sumarDias, de entreno-calculo
inicio-disposicion.js  qué iconos hay en el inicio y dónde, con lo guardado (disposicion), en cuántas páginas caben (enPaginas) y cada
                         movimiento al ordenarlos (mover, intercambiar, soltar, ponerAcceso, quitarAcceso...). Usa sincro-sellos (iguales)
pila-navegacion.js     los pasos dados por la app (pila de pantallas): empezar, entrar, volver, volverA... Sin imports
historia-pasos.js      las cuentas del «atrás» del navegador: cuántas entradas hacen falta, en cuál se está y cuándo se
                         puede crear una (queHacer, alLlegar, alVencer). Sin imports. Las dos, en navegacion.md
versiones.js           versiones de lo guardado (R12): VERSIONES (la tabla de todas las claves), versionConocida,
                         esVersionMayor, exigirVersionConocida (para las migraciones), protegerVersiones (envuelve
                         window.storage), EVENTO_VERSION_MAYOR y las dos formas de los menús (leerMenuGuardado,
                         leerHistorialGuardado). Sin imports, para que auth-bootstrap.jsx no arrastre nada más al
                         arrancar
tamano-datos.js        la alarma de tamaño de data-v1 (R3-a): revisarTamano (mide en bytes) y vigilarTamano (envuelve
                         el almacén de Firestore y avisa una vez por sesión y nivel). Sin imports, por lo mismo
registro-errores.js    el registro de errores (R18): CODIGOS, CAUSAS, lugarDeLaPila, causaDe, prepararAviso (qué se manda
                         de un fallo, y si se manda) y crearRegistroErrores (los límites de una visita). Sin imports,
                         por lo mismo y porque ESLint lo carga en Node (backend.md)
entorno-firebase.js    qué Firebase usa la app (producción, pruebas o los emuladores) según el host y `?emulador=1`, y
                         los puertos de los emuladores. Sin imports, por lo mismo que versiones.js
despensa.js            stock de la despensa: zonas, menú confirmado, descontar y devolver comidas, tachar y
                         destachar compras, queda poco (alertasStock), limpieza, fecha de cambio
                         (sellarCambios), migrarDespensa, lo que se manda a «¿Qué cocino?»
                         (resumenDespensaParaIA)
menu-en-uso.js         menuEnUso: de qué menú abre Compra la lista; destinoMenuDeHoy: a cuál van Menús y «Menú de hoy». Sin imports
menu-dia.js            un día del menú: la comida que toca, la de al lado, lo que lleva cada una, lo marcado, lo que se
                         lleva comido hoy y los gramos de su hoja (lineasDeLaHoja, racionesParaGramos). Solo lo usan las pantallas del menú
compra-notas.js        las notas de la compra en la nevera: lo tachado al final, las acabadas, cuánto queda y en qué
                         columna va cada una. Sin imports
lista-compra-neta.js   necesidadesComida, calcularListaNeta (lista de la compra menos lo que hay)
comida-real.js         lo comido de verdad («Cambié algo», «Comí algo más», «No la hice») y lo planificado: lineasComida,
                         propuestaGramos, comidaReal, registroComida, registroNoHecha, huecoPropuesto,
                         macrosPlanificadas, totalesDiaReal, necesidadesComidaReal; estaHecha, macrosDe y
                         respuestaDe, para leer una marca
periodo.js             período: inicios de regla y predicción del siguiente; y el de la cuenta: su forma, su
                         migración, sus operaciones, qué hacer con la copia del móvil y los pasos de dar y
                         retirar el permiso
nevera.js              colocación de la nevera dibujada: huecoDe, formaDe, esBebida, repartirEnHuecos,
                         dibujoPropio, frutasDelFrutero
servido.js             el plato servido dibujado: piezaDe (qué dibujo lleva un alimento), platoServido (tamaño, recipiente y
                         sitio de cada cosa), alimentosDeComida, alimentosParaServir, platoDeComida (servido.md)
entreno-ejercicios.js  tipos de ejercicio y de serie, músculos, equipos, biblioteca semilla (80),
                         listaEjercicios, ejercicioPorId, buscarEjercicios, posibleDuplicado, camposDeTipo,
                         GIMNASIOS_HABITUALES
entreno-nombres.js     nombres de los 80 ejercicios en los cinco idiomas, nombreEjercicio, ALIAS_EJERCICIOS
entreno-calculo.js     1RM (Epley), volumen, duración con pausas, récords, «anterior», series por músculo,
                         validarSerie, semanas, resumenEntrenoMes, conversiones de libras y millas
entreno-plan.js        lo que tocaba en un entreno (se guarda al empezar) frente a lo que se hizo
entreno-sesion.js      operaciones puras de la sesión en curso (series, descanso, sustituir hoy, pausa,
                         terminar), superseries y rutinas (aplicarARutina, rutinaDesdeSesion)
entreno-almacen.js     claves, migraciones, meses, índice, borrador y cola de envíos; para el motor (R4, S3a), la
                         anotación idempotente del índice (anotarSesionMotor), su migración (migrarIndiceMotor) y
                         cuándo rehacerlo (hayQueRehacerIndice); las copias del aparato de antes de S3b
                         (leerCopiasViejasEntreno)
entreno-importar.js    importar de Hevy y Lyfta: leerCSV, adaptadores, emparejar con la biblioteca,
                         prepararImportacion (vista previa) y construirImportacion
informes.js            informes cruzados del área Cuerpo: los 15 predefinidos (INFORMES, informesVisibles)
                         y los de antes (informeCruzadoMes, declaradoPorSemana), aviso de actividad
                         (sesionesPorSemana, evaluarAvisoActividad) y de grupos sin entrenar
                         (ultimaVezPorGrupo, gruposSinEntrenar)
cuerpo-diario.js       sueño y pasos de cada día (migrarDiario, apuntarNoche, opNoche, apuntarPasos...), favoritos de los
                         informes (migrarFavoritos, ponerEnFavoritos, quitarDeFavoritos, idDeConstructor) y sus
                         operaciones del motor de sincronización (OPERACIONES_CUERPO, CLAVES_CUERPO)
cuerpo-series.js       la serie de cada día con los datos reales (construirSerie, primerDiaPosible), VARIABLES, valores por día
                         o semana, estadística honesta (pearson, pista, relacion, porCategoria, tablaXYZ) y
                         las preguntas del constructor (PREGUNTAS, FORMAS, resolverMontaje)
mapa-corporal.js       SLUG_A_GRUPO (trazo → 14 grupos), escala de verdes, seriesDeRutina,
                         valoresDeEjercicio, generoMapa
gimnasio.js            el gimnasio dibujado de FitDraft: plano, zonas y 25 máquinas (ZONAS, ESTACIONES),
                         ejerciciosDeZona, rutas A* (aEstrella, puntoDe), paradas de una rutina, paso entre
                         ejercicios, estadoZonas, fraseMonitor, rutinaDeHoy y días de la semana
buzon-avisos.js        el buzón de avisos sin Firebase (R8): todo lo que decide la app y que auth-bootstrap.jsx
                         solo ejecuta. planSincronizacion (revocar el token tras cerrar sesión, pedirlo, borrar
                         el token de antes) y decidirBuzon (escribir, actualizar sin token, borrar o nada, y qué
                         token viejo quitar), con firmaBuzon y buzonAlDia (si hace falta reescribirlo) y
                         camposBuzon (lo que se escribe); datosPesajeBuzon (lo justo del seguimiento de peso
                         para que el recordatorio no abra data-v1);
                         firmaAlQuitarAvisos y decidirAlSalir (quitar los dos avisos, cerrar sesión);
                         estadoDelPermiso y avisoEsteAparato (la línea «En este aparato no te llegan» de
                         Ajustes); tokensConSitio (hacer sitio con la lista llena); las claves de localStorage
                         (firma, limpieza, estrenar token) y MAX_DISPOSITIVOS (el mismo tope que
                         firestore.rules). Lo importan auth-bootstrap.jsx, app.jsx y ui/ajustes/notificaciones.jsx
consentimientos.js     las firmas de consentimiento y la edad mínima sin Firebase (etapa 2 de la auditoría):
                         EDAD_MINIMA (18) y EDAD_MAXIMA (los mismos números que firestore.rules), VERSIONES de
                         cada texto, idsConsentimientos, consentimientosPendientes (qué falta por firmar),
                         evaluarAnioNacimiento y edadSuficiente (vale, preguntar si ya los ha cumplido, menor,
                         inválido), documentosAFirmar (el lote que se escribe), anioDeclarado (para el asistente
                         de perfil), rangoAnioNacimiento (límites del campo de Perfil con el año de hoy) y
                         resumenFirmas y fechaDeFirma (lo firmado, para Ajustes), VERSIONES_ANTERIORES e
                         idsFirmasGuardadas (todas las firmas que puede tener una cuenta, para «Descargar mis
                         datos»). Lo importan auth-bootstrap.jsx, app.jsx, ui/onboarding/antes-de-empezar.jsx,
                         ui/perfil/campos.jsx, ui/perfil/datos.jsx y ui/ajustes/privacidad.jsx
zip.js                 ZIP sin comprimir escrito a mano (no hay librerías): crearZip, leerZip (relee y comprueba
                         cada CRC-32), crc32 y fechaDos. Lo usa «Descargar mis datos»
xlsx.js                libro de Excel sencillo escrito a mano (un ZIP de XML): crearXlsx, partesXlsx, celdaXml,
                         textoXml, columnaExcel. Una hoja por tabla, números como números, cabecera en negrita y fija
sincro-sellos.js       motor de sincronización entre aparatos (R4, sincronizacion.md): sellos (`_sellos`), compararlos con
                         el tope de 24 h, poda de 400 días, el reloj del motor (observar, siguienteCreada), iguales y
                         congelar. Sin imports: lo importan las operaciones de cada área
sincro-operaciones.js  el registro de claves y operaciones (crearRegistro), los tres resultados (aplicada, hecha,
                         descartada), aplicarOperacion, lo que hace cada intento de la transacción (aplicarGrupo), lo
                         que se ve (vistaDe) y qué confirmadas salen de la cola (confirmadasQueSalen)
sincro-cola.js         la cola del aparato sin tocar localStorage: leerla, compactar (anadir, cubre), marcar estados,
                         grupos de envío, ritmo y esperas, errores permanentes, nombres de las claves de la cola
sincro-motor.js        el motor (crearMotor): cola con cerrojos, escucha, envío, versiones, cerrar; y
                         entornoDelNavegador. No toca nada global: auth-bootstrap.jsx le pasa la nube y el entorno
apariencia-operaciones.js  cómo ha puesto cada persona su inicio y su muñeco, en data-v1: las operaciones (OPERACIONES_APARIENCIA), aparienciaDe y
                         lo que mandan las pantallas (opApariencia, opOrdenar, opInicioDeSerie, opAspecto, opEstrenarAspecto). Lo importan sincro-registro.js y ui/estado/apariencia.js
datos-operaciones.js   los datos principales (data-v1) como operaciones del motor (R4, S2): perfil y alta, peso,
                         catálogo, comidas hechas y listas de la compra (OPERACIONES_DATOS, CLAVES_DATOS), la migración
                         del motor (migrarDatos: migrateData más los ids que falten) y su poda (podarDatos), y lo que
                         manda cada pantalla (cambiosParaEditar y las op…: qué operación, o ninguna si no cambia nada;
                         con cambiosEntre, argsPonerPesada y argsCerrarCiclo; los grupos del catálogo, con
                         opCrearGrupo, opGrupo y opQuitarGrupo). Lo importan sincro-registro.js,
                         entreno-operaciones.js (cambiosEntre y cambiosParaEditar), los hooks de ui/estado/ (datos,
                         perfil, peso, catálogo y menús) y ui/ajustes/exportar.js
entreno-operaciones.js el entreno como operaciones del motor (R4, S3): el catálogo, el entreno en curso, terminarlo y
                         las directas que leen todos los meses (CLAVES_ENTRENO, PATRONES_ENTRENO con los meses,
                         OPERACIONES_ENTRENO), la poda del borrador y defsDeSesion; lo que manda cada pantalla (las op… y
                         argsEditarSesion, con cambiosEntre y cambiosParaEditar de datos-operaciones) y el paso de las
                         copias viejas del aparato (opsDeLasCopiasViejas, hacerLasCopiasViejas, colaViejaQueQueda y
                         copiasViejasSinPasar). Lo importan sincro-registro.js, ui/estado/entreno.js,
                         ui/ajustes/exportar.js y ui/comun/cerrar-sesion.jsx
menu-operaciones.js    los menús como operaciones del motor (R4, S4a): generar, deshacer y las raciones de un hueco
                         (OPERACIONES_MENUS, CLAVES_MENUS con su migración, migrarMenu y migrarHistorial, y
                         `siIlegible`), el menú actual (entradaActual), HISTORY_MAX y lo que manda cada pantalla (opGenerar,
                         opDeshacer, opHueco). Lo importan sincro-registro.js, ui/estado/menu.js y ui/ajustes/exportar.js
despensa-operaciones.js la despensa como operaciones del motor (R4, S4b): recuentos y movimientos, la compra, la
                         confirmación, la limpieza y las tres que tocan también data-v1 (OPERACIONES_DESPENSA,
                         CLAVES_DESPENSA con migrarDespensaMotor, podarDespensa y selloMaximoDespensa) y lo que manda cada
                         pantalla (las op…). Lo importan sincro-registro.js, ui/estado/despensa.js, ui/estado/catalogo.js y
                         ui/ajustes/exportar.js
comidas-meses.js       las comidas hechas, a un documento por mes (R4, S5; diseño 17): la clave del mes y su patrón
                         (PATRONES_COMIDAS, migrarMesComidas), mesDeFechaComida (la única regla de «esta fecha tiene mes»),
                         las operaciones de comidas que escriben en data-v1 con la versión 1 y en el mes con la 2
                         (OPERACIONES_COMIDAS_MESES, marcarEnSuSitio, quitarEnSuSitio, esSuMarcaComida), juntar los dos
                         sitios (fusionarComidas, juntarLegado), la mudanza (pasarComidasAMeses, directa) y qué meses leer
                         (mesesParaExportar, mesesParaVentana, comidasAntesDe, mesesDelMenu, datosConComidas). Conectado
                         desde S5b: lo importan sincro-registro.js, despensa-operaciones.js, ui/estado/datos.js,
                         ui/ajustes/exportar.js, ui/menu/menu-completo.jsx y ui/cuerpo/graficas.jsx
sincro-registro.js     el registro del motor de la app (registroDeLaApp): las claves y operaciones de Cuerpo, de
                         data-v1, del entreno, de los menús, de la despensa y de las comidas por meses (AREAS_DEL_MOTOR), juntas sin que una tape a otra (juntarAreas). Lo carga
                         auth-bootstrap.jsx con el motor, y validacion/ prueba con él los dos aparatos
exportacion.js         «Descargar mis datos» (etapa 4 de la auditoría, 12b): construirExportacion (datos.json, con
                         las secciones de documentacion/diccionario-datos.md), sesionesParaExportar (meses + cola),
                         las tablas con valores en bruto (TABLAS: filasPesadas, filasSeries...), textoCSV (formato
                         internacional), textoLeeme y archivosExportacion (también datos.xlsx).
                         Lo usa ui/ajustes/exportar.js, que reúne los datos de los hooks y del puente
                         window.leerCuentaParaExportar (auth-bootstrap.jsx)
```

### Imports entre módulos de `logica/`

Los imports reales mandan (`grep -n 'from "' logica/*.js`). Hoy son estos; los que no salen no importan
nada:

| Módulo | Importa |
|---|---|
| `comida-calculo` | macros, i18n (las notas «mitad» / «ajuste fino» de `mealExportParts` y «falta un alimento») |
| `platos` | grupos (qué platos entran en el sorteo y cuándo un grupo usa su patrón) |
| `menu-generador` | comida-calculo, comun, macros, objetivos, seleccion, grupos (la regla del patrón semanal) |
| `salud-publica` | comida-calculo, comun, macros |
| `peso` | i18n (mensaje de `evaluarTendencia` y meses de `formatFechaCorta`) |
| `datos-iniciales` | peso |
| `cuestionario` | comun, datos-iniciales |
| `migraciones` | datos-iniciales, i18n, objetivos, peso, versiones, sincro-sellos (`normalizarSello`: lo quitado con el motor no vuelve), grupos (los números de cada plato) |
| `despensa` | comun, datos-iniciales |
| `compra-notas` | (nada) |
| `lista-compra-neta` | comida-calculo, despensa, macros |
| `comida-real` | comida-calculo, datos-iniciales, despensa, entreno-calculo (`sumarDias`), macros, peso (`fechaISO`) |
| `menu-dia` | comida-calculo, comida-real, comun, entreno-calculo (`sumarDias`), macros |
| `entreno-plan` | (nada) |
| `entreno-sesion` | comun, entreno-plan |
| `entreno-importar` | comun, entreno-ejercicios |
| `entreno-almacen` | entreno-calculo, versiones |
| `entreno-operaciones` | sincro-sellos, sincro-operaciones (los resultados), entreno-almacen, entreno-ejercicios (`ejercicioPorId`, al rehacer el índice), datos-operaciones (`cambiosEntre`, `cambiosParaEditar`: lo que manda cada pantalla, como en data-v1) |
| `servido` | macros, comida-calculo, comida-real (`lineasComida`), nevera (`normalizar`) |
| `informes` | comida-real (`estaHecha`), entreno-calculo, objetivos (solo lee), resumen-mensual |
| `decisiones` | sincro-sellos (`selloDe`, `iguales`), objetivos (`NIVELES_ACTIVIDAD_LEGACY`) |
| `resumen-mensual` | comida-real (`estaHecha`, `macrosDe`), decisiones |
| `cuerpo-series` | comida-real (`estaHecha`, `macrosDe`), entreno-calculo, entreno-sesion (`esfuerzoDe`), periodo |
| `gimnasio` | entreno-calculo (fechas) |
| `periodo` | versiones, sincro-sellos (`gana`, `conSello`), sincro-operaciones (los resultados), consentimientos (qué firma toca) |
| `buzon-avisos` | peso (`fechaISO`, `PESO_FRECUENCIAS`), menu-fechas (`posicionDelDiaPedido`) |
| `exportacion` | comida-real (`estaHecha`, `respuestaDe`, `tieneCambios`), cuerpo-diario (`puedeSerRecorte`), decisiones (`entradasDecisiones`), entreno-calculo, entreno-ejercicios, entreno-nombres, entreno-plan, entreno-sesion (`esfuerzoDe`), i18n, objetivos (`PRESETS_COMIDAS`, solo el orden de las comidas), xlsx, despensa (`despensaVacia`, para una cuenta sin despensa), periodo (`listasDelPeriodo`) |
| `xlsx` | zip |
| `sincro-operaciones` | sincro-sellos |
| `cuerpo-diario` | versiones, sincro-sellos (`gana`, `conSello`), sincro-operaciones (los resultados) |
| `sincro-cola` | versiones, sincro-sellos, sincro-operaciones (`ordenar`) |
| `sincro-motor` | sincro-sellos, sincro-operaciones, sincro-cola, versiones (`errorVersionMayor`) |
| `datos-operaciones` | migraciones, datos-iniciales, objetivos, peso, decisiones, sincro-sellos, sincro-operaciones (los resultados), grupos (`patronesAlDia` y lo que usan las operaciones de los grupos) |
| `apariencia-operaciones` | avatar (qué muñeco se guarda), datos-operaciones (`editarCampos` y compañía: un campo se edita como los demás de data-v1), inicio-disposicion (`sinVentanasVacias`), sincro-sellos, sincro-operaciones (los resultados) |
| `menu-operaciones` | sincro-sellos, sincro-operaciones (los resultados), versiones (`exigirVersionConocida`), datos-operaciones (`reiniciarListaEnDatos`: generar y deshacer reinician la lista en la misma operación) |
| `despensa-operaciones` | sincro-sellos, sincro-operaciones (los resultados), versiones, despensa, macros (`platoSinAlimento`), lista-compra-neta (`necesidadesComida`), comida-real (`necesidadesComidaReal`, `estaHecha`, `tieneCambios`), datos-operaciones (`quitarAlimento`, que aplica la de dos claves), comidas-meses (marcar y desmarcar en su sitio, desde S5b) |
| `sincro-registro` | sincro-operaciones (`crearRegistro`), cuerpo-diario, datos-operaciones, entreno-operaciones, menu-operaciones, despensa-operaciones, comidas-meses, periodo, apariencia-operaciones |
| `comidas-meses` | datos-operaciones (`OPERACIONES_COMIDAS`: con data-v1 en la versión 1 se escribe con ellas; `CLAVE_DATOS`, `rutaComida`, `datosNuevos`), versiones, sincro-sellos, sincro-operaciones (los resultados), grupos (`patronesAlDia`) |

No importan nada: `comun`, `avatar`, `macros`, `seleccion`, `objetivos`, `i18n` (salvo sus textos), `nevera`,
`mapa-corporal`, `consentimientos`, `zip`, `entreno-ejercicios`, `entreno-nombres`,
`entreno-calculo`, `sincro-sellos`, `grupos`, `gestos` y `entorno-firebase`. `inicio-disposicion` solo usa `sincro-sellos`; `buscar-por-palabras`, `entreno-ejercicios`; y
`mas-usado`, `entreno-calculo`. `auth-bootstrap.jsx` carga `sincro-motor` y `sincro-registro` (que trae las
operaciones de las áreas: `cuerpo-diario`, `datos-operaciones`, `entreno-operaciones`, `menu-operaciones`,
`despensa-operaciones`, `comidas-meses` y `periodo`) con un `import()` dinámico al entrar en la app; si fallaran, la carga de todas las claves de la
cuenta falla como sin conexión y
«Reintentar» lo vuelve a intentar (`sincronizacion.md`). Ojo: `sincro-sellos`, `sincro-operaciones`, `sincro-cola`,
`cuerpo-diario`, `datos-operaciones`, `entreno-operaciones`, `menu-operaciones`, `despensa-operaciones` y `comidas-meses` ya
los importa también la interfaz sin `import()` (los hooks de `ui/estado/`, la cabecera y cerrar sesión), así que en la práctica
lo único que puede faltar al arrancar es `sincro-motor` (y `sincro-registro`, que no pesa nada).
Los tres últimos del entreno reciben `ejercicioDe(id)` y `nombreDe` como funciones, para no depender de la
biblioteca ni de los nombres. No hay ciclos.

Única excepción de E/S en `logica/`: `i18n.js` lee y escribe el idioma en `localStorage` (con try/catch).

## Los textos, un archivo por idioma

Cada idioma es un archivo, `logica/i18n-<idioma>.js` (~160 KB; ~47 KB por la red), y `logica/i18n.js` los reparte. Para pintar la primera
pantalla se esperan ~50 KB en español y ~97 KB en otro idioma, en vez de los ~236 KB de los cinco juntos.

- **El español, siempre**: es la reserva de lo que falte en otro. `index.html` lo pide ya (`modulepreload`), sin esperar a descubrirlo; y también
  el de la persona, con un script corto que lo elige igual que `leerIdiomaGuardado`.
- **El de la persona, antes de pintar con él**: `cargarIdioma(id)`, que nunca falla (`true`, listo; `false`, no ha llegado). Lo esperan:
  - `auth-bootstrap.jsx`, antes de la primera pantalla y de mirar si hay sesión, con el idioma guardado en el aparato, y al elegir otro en la
    bienvenida o en «Verifica tu correo» (`useIdiomaDeEntrada`); y antes de «Antes de empezar», por si se cambió en otra pestaña;
  - la carga de los datos (`cargar`, `ui/estado/datos.js`), con el del perfil, que en un aparato nuevo puede ser otro;
  - `useIdiomaCargado` (`ui/comun/idioma-cargado.js`), al cambiarlo en Ajustes o desde otro aparato: hasta que llega, sigue el de antes;
  - `privacidad.html` y `terminos.html`.
- **Con un tope**: lo que tapa la pantalla entera mientras espera (el arranque, «Antes de empezar» y la carga de los datos) usa
  `cargarIdiomaConTope`, que a los 6 s sigue en español; igual las páginas legales. El plazo es de cada idioma: si ya ha vencido, los sitios
  siguientes no esperan. Los textos se siguen esperando por detrás, y la pantalla cambia sola al llegar, salvo «Antes de empezar», que se queda en
  español hasta firmar: lo que se acepta no cambia de idioma a medias.
- **Con el `i18n.js` de antes**: GitHub Pages deja que el navegador use su copia de un módulo diez minutos sin preguntar. A quien abrió la app
  justo antes de publicarse esto le llega el `i18n.js` viejo, con los cinco idiomas dentro y sin estas funciones, junto al resto ya nuevo. Por eso
  nadie las da por hechas: la interfaz las pide a `ui/comun/idioma-cargado.js`, y `auth-bootstrap.jsx` y las páginas legales miran si están.
- **Los demás**, 5 s después de abrirse la app (`cargarTodosLosIdiomas`, `app.jsx`), para poder cambiar sin conexión. El service worker los
  guarda además al instalarse (`FILES_TO_CACHE`).

`t()` sigue siendo síncrona: con un idioma que no ha llegado, sale en español. **Quien pinte con un idioma nuevo antes de que la app esté abierta
tiene que esperarlo**; dentro de la app basta con el `idioma` de `useDatos`. No hay un `await` suelto en el módulo por un fallo de Safari, y los
archivos van por su ruta y no por un nombre corto: el porqué de las dos cosas, en la cabecera de `i18n.js`.

Un idioma nuevo: su archivo, `IDIOMAS_DISPONIBLES` y `PEDIR` (`i18n.js`), y `FILES_TO_CACHE`. Las pruebas: `validacion/idiomas-pruebas.js`,
`ci/pruebas/idiomas.spec.mjs` y `ci/pruebas-app/idiomas.spec.mjs`.

## Cómo se carga la interfaz (`cargador-ui.js`)

Un archivo con JSX que importa a otro con JSX no se puede resolver solo con el importmap (el importmap dice
dónde está un archivo, no lo transforma). Las alternativas descartadas eran enseñar a `sw.js` a transformar
`.jsx` (arriesgado para el arranque sin conexión) o `import()` dinámico (cambia cómo se escribe todo).

`cargador-ui.js` descarga `auth-bootstrap.jsx` y, después, `app.jsx` y los archivos de `ui/archivos.json`, los pasa por Babel con el plugin
`transform-modules-commonjs` (incluido en Babel Standalone), que convierte sus `import`/`export` en llamadas
a un registro propio, y los enlaza entre sí en el navegador. Los nombres cortos (`react`, `lucide-react`,
los módulos de `logica/`) se siguen resolviendo con el importmap; de `lucide-react` se saca cada icono por su nombre («Las librerías», abajo). Lo usan `index.html` (para el arranque), `auth-bootstrap.jsx` y
`validacion/index.html`, así que las pruebas cargan exactamente la misma interfaz que la app.

- Pide los archivos con `cache: "no-cache"` para no mezclar archivos nuevos y viejos tras un despliegue.
- Un error de sintaxis dice en qué archivo está, y en las herramientas del navegador cada archivo aparece
  con su nombre real (la línea `//# sourceURL`). De ahí saca el registro de errores en qué archivo ha sido un fallo; Safari no le hace caso (`backend.md`).
- Si falla al traer un archivo, el error lleva cuál era en `archivo`, y `archivosDeLaApp()` da la lista de los que se conocen (los
  del importmap, sin las librerías ni sus adaptadores, y los pedidos): las dos cosas son para el registro de errores. Si lo que
  no llega es Babel, `archivo` es `null`: no es culpa de ninguno de los que lo esperaban.
- **Caché del código transformado** (IndexedDB `fooddraft-codigo-transformado`): cada archivo se guarda con la
  clave `babel-<versión>|opciones-<VERSION_OPCIONES>|<SHA-256 de la fuente>`. La fuente se pide siempre (la
  caché nunca decide qué versión se usa) y solo se guarda tras ejecutarse sin errores, y si lo ha transformado el Babel que
  dice la clave; sin IndexedDB o sin `crypto.subtle`, se transforma como siempre. **Si cambian las opciones de Babel o lo que se
  hace con el resultado, sube `VERSION_OPCIONES`.** `validacion/` carga con `cacheTransformado: false` para
  probar siempre la transformación real.
- **Babel (3 MB) solo se carga si algún archivo no está ya transformado** (`asegurarBabel`), ni en el aparato ni en
  `codigo-traducido.json`: cuando cambian unos pocos archivos y, en `localhost`, también la primera vez. Su ruta es `RUTA_BABEL`, y de ella sale la versión de la clave. Al reabrir no se carga: si `window.Babel` existe en una
  segunda apertura sin cambios, algo se ha roto (`ci/pruebas/babel.spec.mjs`), aunque la app abra igual.
- **El arranque va aparte**: `index.html` llama a `cargarApp({ entrada: "auth-bootstrap.jsx", soloEntrada: true })`, que no pide
  la lista de la interfaz. Por eso la limpieza de la caché, que borra lo que no está en ella, lo respeta expresamente (`ARRANQUE`).
- **La reserva de `index.html`**: con un `cargador-ui.js` de antes, que no sabe traer Babel, lo trae la página. Pasa cuando los dos
  archivos llegan de publicaciones distintas: por las copias de 10 minutos de Pages o, más tarde, porque se corta esa petición y el
  service worker da la que tiene guardada. Vale para los cargadores desde `a68cc52`, que ya entienden los iconos de `adaptadores/`; con uno
  anterior abre la bienvenida, pero una pantalla con iconos no se pinta hasta recargar con red. Por eso la página importa el módulo entero (`import * as`): un nombre que el cargador
  no tuviera impediría arrancar. Si se cambia cómo llama la página al cargador, hay que pensar en las dos mezclas.
- **Una caché que no contesta no para la app**: a los 3 s (`TOPE_ALMACEN`) se sigue como si no hubiera nada guardado. Al cumplirse se da
  una vuelta más, muy corta: si la página ha estado parada, la respuesta puede estar ya esperando. El arranque lee solo su archivo.
- Si falla la carga del arranque, el error sale en la consola y se queda el marcador.
- **Coste de arranque** (escritorio, 8 núcleos): sin caché, 1,1-1,2 s; con la caché llena, ~0,2 s. En frío
  (primera visita o tras cambiar todos los archivos) cuesta lo mismo que sin caché (las huellas SHA-256 de los
  106 archivos, ~10 ms). Medidas en `local/diagnostico-2026-10/13-informe-fase-2.md` (bloque 9).
- **Pendiente**: las mejoras de rendimiento sin aplicar (traducciones por idioma, trazados del mapa y iconos bajo demanda...), con ahorro,
  riesgo y esfuerzo de cada una, están en `rendimiento-pendiente.md`.

## Publicar ya traducido (`codigo-traducido.json`)

La primera vez no hay nada guardado en el aparato, y traducir los ~120 archivos en un móvil modesto son más de 20 segundos. Por eso, al
publicar, GitHub los traduce con `ci/traducir.mjs` y los deja en un solo archivo:
`{ "archivos": { "<ruta>": { "clave", "js" } } }`, con la misma clave de la caché.

- **En el repositorio está vacío (`{}`), y no se genera ni se sube a mano** (lo miran las comprobaciones fijas). Se rellena solo en la copia
  que se publica. En el ordenador se trabaja igual que siempre: traduce Babel.
- **No es un bundler**: no junta, no comprime y no instala nada. Usa el Babel de `librerias/` y las funciones de `cargador-ui.js`
  (`transformar` y `claveDe`), importadas y no copiadas. Una prueba compara, archivo por archivo, que sale lo mismo que en el navegador.
- **La fuente se pide siempre, y la clave es su huella.** Un `codigo-traducido.json` de otra publicación (las copias de 10 minutos de Pages)
  no puede colar código viejo: no coincide, y ese archivo lo traduce Babel. Si no está, llega mal o pasa 10 s sin llegar ningún dato (`TOPE_SIN_DATOS`), lo mismo con
  todos. No hay tope para la descarga entera: con mala red tarda, y dejarla a medias sale más caro.
- **Cuándo se pide** (unos 480 KB por la red; `crearTraductor`):
  - al momento, si para la mayoría de lo que se va a cargar no hay nada guardado con el Babel y las opciones de ahora;
  - si no, cuando los que faltan pasan de `TOPE_CON_BABEL` (8). Se cuentan según llegan: esperar a tenerlos todos retrasaba a Babel;
  - también si Babel no llega, aunque falten pocos;
  - una vez pedido, vale para toda la apertura.
  - No sirve «si no hay nada guardado»: el arranque se guarda antes que la interfaz, y los demás irían por Babel.
- El service worker no lo guarda al instalarse. Sin conexión y sin nada guardado, traduce el Babel de `fooddraft-librerias`.

**Volver atrás.** Una traducción mala se queda en los aparatos: su clave es buena, porque es la huella de la fuente. **No basta con
publicar el archivo vacío: siempre se sube `VERSION_OPCIONES`** (apagar el interruptor sin subirla lo paran las comprobaciones fijas).
- **Se sabe qué falló y está arreglado**: solo eso. La siguiente apertura cuesta lo que una primera vez de ahora.
- **No se sabe**: además se apaga el interruptor, `USAR_TRADUCIDO = false`. La siguiente apertura, una vez, vuelve a tardar lo que tardaba
  antes de esto, porque todo pasa por Babel. El archivo se sigue generando y comparando, pero la app no lo pide.

Las pruebas valen en los dos casos (cada una pone el interruptor como lo necesita): si no, «Calidad» no dejaría publicar el arreglo.

## Las librerías (`librerias/` y `adaptadores/`)

React, react-dom, lucide-react, Firebase y Babel se sirven desde nuestra web. No se pide ninguna librería a otras: si una se
caía o cambiaba un archivo, la app no arrancaba. De fuera solo llega lo de Google que no se puede copiar: reCAPTCHA (App Check)
y la ventana de «Entrar con Google».

**`librerias/<nombre>-<versión>/`** lleva los archivos oficiales de npm, **sin cambiar un byte**, con su licencia al lado y las de lo
que llevan dentro (`idb` y `RE2JS` en Firebase; las 37 piezas de Babel, en un solo archivo). No se editan nunca, ni para quitar un
comentario: `ci/librerias/` los compara con npm en cada push. Los de Firebase se llaman `.min.js` y no como en npm porque así CodeQL
los deja fuera.

**`adaptadores/`** son tres archivos nuestros. React 18 y lucide no publican nada que el navegador pueda importar desde un importmap: su
archivo (UMD) deja la librería en una global. El adaptador lo carga y lo entrega con los nombres de siempre, así que ninguna
pantalla se entera. Van fuera de `librerias/` porque sí pueden cambiar: una copia vieja guardada en un aparato dejaría la pantalla en
blanco, y por eso el service worker los trata como el resto de la app.
- `react.js`: `React` entero y cada nombre suelto. Un caso de `validacion/` comprueba que no falta ninguno.
- `react-dom-client.js`: `createRoot` y `hydrateRoot`.
- `lucide-react.js`: entrega la librería entera (`piezas`), **sin lista de iconos**: `cargador-ui.js` saca cada uno por su nombre. Usar un
  icono nuevo es importarlo y nada más; que existe lo miran las comprobaciones fijas. Por eso `lucide-react` solo se importa desde
  `app.jsx` y `ui/`.

**Firebase no necesita adaptador**: sus archivos ya son módulos. Pero los suyos importan `firebase-app.js` con su dirección de gstatic
escrita dentro, y una línea del importmap la lleva a nuestra copia. Sin esa línea habría dos Firebase a medias y no se podría entrar.

**Cambiar de versión** (una librería cada vez, en su rama):
1. La versión nueva, exacta, en `ci/librerias/package.json`, y `npm install --package-lock-only --ignore-scripts` en esa carpeta (fuera de
   OneDrive).
2. La carpeta nueva en `librerias/`, con el archivo de npm y sus licencias. La correspondencia entre cada copia y su archivo de npm está
   en `ci/librerias/comparar.mjs`. **La carpeta vieja se queda, sin tocar, hasta la publicación siguiente**: durante unos minutos GitHub Pages puede
   dar a alguien la página de antes, y sin sus archivos no arrancaría. De `LIBRERIAS` sí se quita. Las comprobaciones fijas avisan de que
   está ahí, y cuándo se puede borrar.
3. Las rutas: los dos importmaps, los adaptadores, la de Babel en `cargador-ui.js` (`RUTA_BABEL`) y en la reserva de `index.html`, y en `sw.js`, `LIBRERIAS` y los `importScripts`.
   Con otro Babel cambia la clave de todo: cada aparato vuelve a bajar el código traducido una vez, que lo genera ya el nuevo.
   En Firebase, también la línea de gstatic del importmap, que lleva la versión.
4. `CACHE_NAME`, uno más, y la versión que dice `ui/ajustes/licencias.jsx`. Si es React, también la que espera
   `validacion/librerias-pruebas.js`.
5. `node ci/comprobaciones-fijas.mjs`, que marca casi todo lo que se olvide, y lo de siempre.

React 19 y las últimas versiones de lucide **ya no publican el archivo UMD**: subir a ellas pide otra forma de cargarlas, no solo
cambiar la carpeta. Los fallos de seguridad de estas versiones los avisa Dependabot (`backend.md`, «Dependencias al día»).

**Al publicar, `cargador-ui.js` y los adaptadores pueden llegar de versiones distintas**: Pages guarda cada archivo por separado, hasta 10
minutos. Si un cambio hace que un adaptador entregue algo que el cargador de antes no entiende (así pasó con `piezas`: la pantalla se queda en
blanco al pintar un icono), se publica primero solo el cargador, que tiene que entender las dos formas, y lo demás al menos 10 minutos
después. Se cuentan desde que «Publicar en GitHub Pages» sale en verde, no desde el push: «Calidad» tarda por sí sola unos 20.

**Volver atrás, a cuando venían de otras webs**: se deshacen los cambios que trajeron las librerías a casa (se revierte la fusión de su rama, o sus commits
si entró sin fusión), y nada más. Lo publicado aparte, antes o después, se queda: `c361a90` es el código del que salió esa rama y sirve para
comparar, no para dejar los archivos como estaban allí. Al revertir, **se conservan `librerias/`, `adaptadores/` y `cargador-ui.js`** una publicación más:
los piden los aparatos que reciban todavía la página de antes, y ese cargador funciona también con la vieja. Además:
- `CACHE_NAME`, uno más que el publicado (no el que deja la reversión);
- `"librerias/**"` en los `ignores` de `ci/eslint.config.mjs`, que al deshacer se va y ESLint se quejaría de las copias;
- la política de privacidad: vuelve la frase que nombra `esm.sh` y `unpkg.com`, con la fecha del día en que se publique
  (`POLITICA_ACTUALIZADA` y los cinco idiomas).

Lo guardado en la cuenta no cambia en ninguno de los dos sentidos. El service worker de entonces borra `fooddraft-librerias` él solo.

## Cómo usa `validacion/tests.js` las funciones

Lo más directo es importar la función en `tests.js` por su nombre corto (así lo hacen los casos de
`migrateData` y del cuestionario). Las más antiguas las recoge del objeto exportado por `app.jsx`
(`export { ... }` al principio de `app.jsx`); ese patrón sigue funcionando. `validacion/index.html` tiene su
propio importmap, con las rutas un nivel arriba (`"../logica/x.js"`), y carga la interfaz con
`cargarApp({ base: "../" })`.

## Service worker (`sw.js`)

- Estrategia «red primero con cacheo de paso», con `fetch(..., { cache: "no-cache" })`: siempre pregunta al
  servidor, pero un archivo sin cambios vuelve como 304. `FILES_TO_CACHE` lleva los archivos de arranque,
  las páginas legales y todos los módulos de `logica/`; los de `ui/` los lee de `ui/archivos.json`. Solo guarda las respuestas
  correctas: un error del servidor llega a la página, pero no sustituye a la copia buena.
- **Las librerías, al revés: primero la copia del aparato**, sin preguntar al servidor. La carpeta lleva la versión, así que una
  dirección de `librerias/` tiene siempre lo mismo dentro. Van a su propia caché, `fooddraft-librerias`, que no se vacía al subir
  `CACHE_NAME`: la lista `LIBRERIAS` dice cuáles tiene que haber; al instalarse se piden las que faltan, y al activarse se borran las que ya no
  están. Si falta una (el día que cambia de versión, la primera apertura la lleva todavía el `sw.js` de antes), se pide a la red y se
  guarda. **Solo se guarda una respuesta buena** (200, sin redirección y de JavaScript): como no se vuelve a preguntar, una página de
  error guardada ahí dejaría la app rota en ese aparato. Las pruebas, en `ci/pruebas/librerias.spec.mjs`.
  - **Para obligar a todos los aparatos a descargarlas otra vez** (si alguna vez se guardara una copia mala), se cambia el nombre de
    `CACHE_LIBRERIAS`. Subir `CACHE_NAME` no sirve: esa caché no se vacía con él.
  - **Si la red se corta justo en la primera apertura tras cambiar de versión**, la app no abre, y sin conexión tampoco, hasta que vuelve la red:
    la página nueva ya está guardada y sus librerías no. Se acepta: solo pasa en esa apertura, y al volver la red arranca sola.
- Lo de otras webs (Firestore, Authentication, reCAPTCHA) no pasa por el service worker. Sin conexión, con la sesión ya iniciada, lo
  esperable es la pantalla «No se han podido cargar tus datos» (Firestore no tiene caché persistente).
- Para probar el arranque sin conexión: DevTools → Network → «Disable cache» (simula la caché HTTP caducada) y
  «Offline», tras haber cargado la app con red con el service worker ya activo. El navegador del panel de
  Claude no registra service workers: esta prueba se hace en Chrome.
- **Firebase, nunca la 12.17.0 ni la 12.17.1**: si la página se ocultaba mientras el SDK restauraba la sesión (abrir la app y
  cambiar enseguida a otra), la inicialización de Auth fallaba («Database is closing/hidden»), `onAuthStateChanged` no
  avisaba nunca y la app se quedaba en «Cargando…» hasta recargar (lo comprueba `ci/pruebas-app/arranque-oculto.spec.mjs`).
  También impedía entrar con Google si la app se ocultaba con su ventana abierta («Ha ocurrido un error (undefined)»; sin
  prueba automática: hace falta la ventana de Google). Se arregló en la 12.18.0.
- **Si a alguien «se le cierra la sesión sola» al abrir la app**: desde la 12.19.0, si Firebase no consigue volver a guardar la
  sesión en el navegador al arrancar (por ejemplo, sin sitio en el aparato), la cierra, y con ella la de las demás pestañas.
  Deja en la consola «Failed to initialize current user». Lo que estuviera sin enviar sigue en la cola del aparato y sale al
  volver a entrar con la misma cuenta.
- Si no se sube `CACHE_NAME` al añadir archivos, el service worker instalado no se reinstala y el archivo
  nuevo solo queda disponible sin conexión después de haberse pedido con conexión una vez (falla si alguien
  instala la PWA estando ya sin conexión). Basta una subida de versión por push que añada archivos.
- Carga la librería de Firebase que enseña las notificaciones push con la app cerrada, con el proyecto que toca según el host (el de
  pruebas en `localhost`), y al pulsar una abre su pantalla (`notificationclick`, escuchado antes de cargarla: `backend.md`,
  «Notificaciones push»).
