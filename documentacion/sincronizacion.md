# Sincronización entre aparatos: el motor (R4)

Léelo antes de tocar `logica/sincro-*.js`, la cola del aparato (`fooddraft:pendientes:<uid>`), `transaccion` o
`escuchar` de `window.storage`, o de pasar una clave al motor. El diseño completo, con las decisiones de Pablo y las
tres rondas de revisión, está en `local/auditoria-2026-11/13-r4-diseno-sincronizacion.md` (no está en el repositorio).

## Qué es y en qué punto está

Hasta R4, cada hook leía su clave una vez al abrir y guardaba **el documento entero** (`window.storage.set`): el
último aparato en guardar borraba lo que había apuntado el otro (`datos.md`, «Limitaciones conocidas»). El motor lo
cambia por el modelo de WhatsApp:

- cada cambio es una **operación con nombre** («he apuntado 7 h de sueño hoy»), que se aplica al momento en pantalla y
  espera en una **cola del aparato** (`localStorage`), aunque se cierre la app;
- las operaciones salen en **una transacción de Firestore por grupo de claves**: se lee lo último del servidor, se
  aplican encima y se escribe solo lo que cambia; si otro aparato escribe a la vez, Firestore lo repite sobre lo nuevo;
- cada aparato **escucha en vivo** sus claves (`onSnapshot`): lo que cambia en otro aparato aparece solo;
- si dos aparatos cambian **el mismo dato**, gana el cambio **hecho** más tarde (sellos), aunque llegue antes el otro.

Los documentos siguen teniendo la misma forma (`users/{uid}/keys/{clave}` con `{ value }`): las reglas de Firestore no
cambian. Lo único nuevo dentro de lo guardado son campos técnicos opcionales (`_sellos`, y en su subtarea `_aplicadas`,
`_t`, `_g`, `_e`), que las copias de antes conservan y que no suben ninguna versión.

**Qué claves van ya por el motor: `cuerpo-diario-v1` (sueño y pasos) e `informes-favoritos-v1` (las estrellas de los
informes)**, desde la subtarea S1b: son el piloto en producción. El motor lo hizo S1a. Reparto (diseño, §6): `data-v1`
(S2), el entreno (S3), menús y despensa (S4), las comidas por meses (S5, que sube la versión de `data-v1`). Mientras tanto
**cada clave va por uno de los dos caminos, nunca por los dos**; una operación que toque una clave de cada camino usa el
de siempre para la que aún no se ha pasado.

**`data-v1` va en dos partes.** Es un solo documento que `useDatos` guarda entero, así que no se puede pasar por áreas
(el guardado entero de lo que faltara pisaría lo del motor). S2a escribió sus operaciones en lógica pura, con sus casos
(`logica/datos-operaciones.js`, abajo, «Las operaciones de data-v1»), **sin que nada de la app las use todavía**: `data-v1`
no está en `registroDelMotor` y los hooks siguen con `setData`. S2b es la que lo pasa al motor.

## Piezas

| Dónde | Qué |
|---|---|
| `logica/sincro-sellos.js` | Sellos (`_sellos`), comparar, poda de 400 días, el reloj del motor, `iguales` y `congelar`. Sin imports: lo importan las operaciones de cada área |
| `logica/sincro-operaciones.js` | El registro (`crearRegistro`), los tres resultados, aplicar una operación, lo que hace cada intento de la transacción (`aplicarGrupo`), lo que se ve (`vistaDe`) y qué confirmadas salen (`confirmadasQueSalen`) |
| `logica/sincro-cola.js` | La forma de la cola y sus decisiones: leerla, compactar, marcar estados, grupos de envío, ritmo, esperas, errores permanentes |
| `logica/sincro-motor.js` | El motor (`crearMotor`): cola con cerrojos, escucha, envío, versiones, cerrar. No toca nada global: recibe la nube y el entorno (`entornoDelNavegador`), así que `validacion/` lo prueba entero con una nube falsa |
| `auth-bootstrap.jsx` | Crea el motor al entrar (`iniciarMotor`, `window.motor`), con el registro de la app (`registroDelMotor`); `transaccion` y `escuchar` en `makeFirestoreStorage`; `window.arrancarMotor` (lo vuelve a arrancar si no se pudo); lo cierra al cerrar sesión, al eliminar la cuenta y al cambiar de cuenta; `navigator.storage.persist()` (abajo) |
| `logica/versiones.js` | `protegerVersiones` envuelve también `transaccion` y `escuchar` (versión y pausa de «Eliminar cuenta», abajo) |
| `logica/cuerpo-diario.js` | Las primeras claves y operaciones del registro (`CLAVES_CUERPO`, `OPERACIONES_CUERPO`): sueño, pasos y favoritos |
| `logica/datos-operaciones.js` | Las de `data-v1` (`CLAVES_DATOS`, `OPERACIONES_DATOS`), su migración y su poda, y lo que decidirán las pantallas (`cambiosEntre`, `argsPonerPesada`, `argsCerrarCiclo`). Aún fuera del registro (S2b) |
| `ui/estado/cuerpo.js` | El primer hook que va por el motor (`useCuerpo`) |
| `ui/estado/datos.js` | `useEstadoMotor`: lo que dice el motor, para la cabecera y para saber si la cuenta se ha eliminado |
| `ui/marco/cabecera.jsx`, `ui/comun/aviso-motor.jsx`, `ui/comun/cerrar-sesion.jsx`, `ui/ajustes/exportar.js` | Lo que se ve: la cabecera, el aviso de D-R4-2, cerrar sesión con cambios sin enviar y «Descargar mis datos» (abajo, «Lo que ve la persona») |

El motor se carga con un `import()` dinámico dentro de un `try`, junto con los módulos de las áreas que van por él (hoy,
`cuerpo-diario`). Sus módulos se piden al empezar a entrar en la app, a la vez que la interfaz y las firmas, para no
alargar el arranque, y se espera al motor antes de montar la app: así ya está escuchando cuando los hooks piden sus
claves. **Si no arranca** (casi siempre, sin red al pedir sus archivos), la carga de las claves que van por él falla como
una lectura sin conexión: la app enseña «Reintentar», que lo vuelve a arrancar (`window.arrancarMotor`). Nunca se cae al
camino de antes (`window.storage.set`) para esas claves.

## Cómo pasar una clave al motor (S1b-S4)

1. **La clave**, exportada desde el módulo de su área (como `CLAVES_CUERPO`) y añadida en `registroDelMotor`
   (`auth-bootstrap.jsx`), con su módulo en `cargarModulosMotor`: `{ migrar(guardado) }`, con la migración de siempre pero
   **determinista** (un id que falte se deriva del contenido y la posición, nunca con `uid()`: la pantalla y la
   transacción tienen que dar lo mismo) y que **conserve lo que no conoce** (si no, cada foto borraría `_sellos`). Si
   guarda sus marcas fuera de `_sellos` (los menús), también `podar` y `selloMaximo`. Dos trampas que salieron con
   `data-v1`:
   - **una migración que completa lo que falta no puede volver a poner lo que la persona ha quitado** con una operación.
     Antes del motor solo se aplicaba al abrir, y lo quitado volvía al recargar (un alimento de la semilla borrado, la sal
     de uno suyo dejada en blanco) sin que casi nadie lo notara; con el motor se aplica a cada foto, y volvería a los
     pocos segundos (la operación confirmada sale de la cola en cuanto la foto ya no cambiaría nada con ella). Lo quitado
     deja su sello (punto 2), así que la migración lo mira (`decidido`, `logica/migraciones.js`). Y una migración de una
     sola vez (el enlace automático de ingredientes antiguos) no se aplica a un documento que ya va por el motor
     (`vaPorElMotor`): la primera escritura del motor ya guarda lo que hizo;
   - **si esos sellos tienen que durar, la poda no se los puede llevar**: a los 400 días lo quitado volvería. La clave
     lleva entonces su propio `podar` (`podarDatos`), que deja los que protegen algo. Quedarse un sello más tiempo nunca
     cambia el resultado de una operación.
2. **Las operaciones**, en el módulo de su área de `logica/` (como `OPERACIONES_CUERPO`) y añadidas en el mismo sitio: `{ claves(args),
   aplicar(estados, args, ctx), datos?(args) }`. `aplicar` recibe `{ clave: valor | null }` (congelado) y
   `ctx = { id, creada, ahora }`, y devuelve `{ resultado, estados }` con solo lo que cambia. Reglas (diseño, §5.1):
   - **deterministas**: lo aleatorio, los ids, las fechas y horas que son datos se deciden al crear y van en `args`. También
     lo que una función de `logica/` calcula con la hora del aparato: la edad de `calcularObjetivosPerfil` usa el año, que
     viaja en la operación (`calcularObjetivosPerfil(perfil, { anio })`);
   - **idempotentes**: «pon» y «quita» con ids, nunca «alterna». Las que **suman** guardan sus ids aplicados;
   - **crear y editar son distintas**: editar lleva solo los campos cambiados (desde la copia con que se abrió la
     pantalla), cada uno con su sello; los objetos únicos de la cuenta (el perfil, los ajustes) se crean al editarlos si
     faltan;
   - **cada dato cambiado lleva el sello** de la operación (`gana` y `conSello`), y **toda operación deja marca**,
     también al quitar (el sello del dato quitado se queda): es lo que deja saber si una foto ya la contiene;
   - **resultado**: `aplicada`; `hecha` si no cambia nada (ya hecha, superada, lo quitado ya no está); `descartada`
     **solo** si se edita algo que de verdad ya no existe (sale el aviso de D-R4-2);
   - respetan las versiones y conservan lo que no conocen; **nunca se quitan ni cambian de significado** (la cola puede
     tener operaciones de otra versión de la app): si hay que cambiar una, se crea otra con otro nombre;
   - `datos(args)` solo en las «pon» o «editar» (o «quita») cuyo efecto depende únicamente de esos datos: permite
     compactar.
   - **«Quitar» también deja su sello**, aunque lo quitado ya no esté (lo quitó antes otro aparato): es una decisión con
     hora como las demás, y así lo puesto antes en otro aparato no vuelve al llegar tarde (así lo hacen las de Cuerpo).
   - **Un dato vale para todo lo que cuelga de él**: para cambiar un campo de un plato, la operación tiene que ganar al
     sello del campo, al del plato y al de la lista entera (`ganaTodas`, `logica/datos-operaciones.js`).
   - **Repetida no es lo mismo que superada.** Una operación que no hace nada porque «ya hay uno» (el perfil del alta)
     mira si es **ella misma** la que lo puso (su sello, idéntico: una respuesta perdida, hecha y en silencio) o **otra**
     (lo de aquí se pierde: descartada, con aviso). Con un `gana` a secas, la de otro aparato hecha más tarde la daría por
     «hecha» y lo rellenado aquí se perdería sin avisar.
3. **El hook** (el modelo es `ui/estado/cuerpo.js`): `await motor.cargar(clave)` en su cargador (falla como hoy: sin
   conexión, ilegible, versión mayor; sin motor, como sin conexión), `motor.suscribir(clave, fn)` y
   `motor.hacer(nombre, args)`, que devuelve `{ resultado }`: `aplicada`, `hecha` (no cambiaba nada: no se guarda),
   `descartada` (lo editado ya no existe: el motor avisa a la app, D-R4-2), `bloqueado` (versión más nueva o cuenta
   eliminada) o `error` (la operación lanza al aplicarla: un fallo del código). Deja de llamar a `window.storage.set`
   para esa clave y pierde su guardado automático: se guarda lo que se hace, no el estado. **Manda solo lo que ha
   cambiado** (§5.1, regla 3): si lo que se pide ya es lo que se ve, no hace nada (tocar «Apuntar» con los mismos valores,
   o salir de un campo sin haberlo tocado, no crea una operación que ganaría con una hora más nueva a un cambio del otro
   aparato que este aún no ha visto). Un campo de texto no se pone al día con lo que llega mientras se escribe en él
   (los pasos, `ui/cuerpo/pasos.jsx`).
4. **Pruebas** en `validacion/`: cada operación determinista, idempotente (también tras una respuesta perdida) y
   descartada cuando falta lo que toca, y sus choques con dos aparatos sobre la nube falsa de `validacion/sincro-pruebas.js`.
5. **Documentación**: los campos técnicos nuevos en `diccionario-datos.md` (como técnicos, T; la exportación no los
   saca) y la tabla de claves de `datos.md`.

## Las operaciones de data-v1 (S2a)

En `logica/datos-operaciones.js`, cada una con el porqué de sus reglas en su comentario. Hacen **lo mismo que el `setData`
de hoy** al que sustituyen, más las reglas de arriba (diseño, §5.6). Lo que la pantalla decide al crearlas (el día, el
año, el id de una pesada, lo aceptado al cerrar un ciclo) va en sus datos; para S2b están ya hechas las ayudas que lo
deciden como hoy: `cambiosEntre` (solo lo cambiado desde que se abrió la pantalla, y en `quitar` lo que se deja vacío),
`argsPonerPesada` y `argsCerrarCiclo`.

| Hoy (`setData` en `ui/estado/`) | Operación | Lo que cambia con el motor |
|---|---|---|
| `savePerfil` (Perfil, Actividad diaria, Reparto, Ajustes) | `editarPerfil {cambios, quitar?, anio}` | Solo los campos cambiados, cada uno con su sello; crea el perfil si falta. Cambiar de fase pone la calibración a 0 siempre; la calibración de la pantalla se ignora. No toca `perfilOnboardingDone` (no terminaría el «Repetir el cuestionario» del otro aparato) |
| `guardarPerfilInicial` | `guardarPerfilInicial {perfil, anio}` | Solo si no hay perfil; si ya lo puso otro aparato, descartada |
| `skipPerfil` · `saltarCatalogoOnboarding` | `saltarPerfil {}` · `saltarCatalogoAlta {}` | Solo con el alta en marcha (saltar el perfil, además, sin perfil); si no, no hacen nada (no se pierde nada) |
| `completarOnboardingConCatalogo` | `terminarAltaConCatalogo {ingredientes}` | Solo con el alta en marcha; si no, descartada. La lista entera lleva su sello (`ingredients`) |
| `repetirCuestionarioCatalogo` | `repetirCuestionario {}` | Sello de `perfilOnboardingDone`, como las demás del alta |
| `addPesoEntrada` | `ponerPesada {id, fecha, peso, atipico, motivo}` | Los 4 pasos del diseño (por id; por fecha en el ciclo; antes del último cierre, al historial; al ciclo abierto) y el sello por id (R3-M1). Una que llega tarde va en su sitio por fecha, no al final: la pantalla toma la última como la más reciente |
| `cerrarCicloPeso` | `cerrarCiclo {cicloInicio, fecha, ajusteKcal, pesoNuevo, objetivo, anio}` | Con lo aceptado. Ya cerrado (hay uno con ese inicio, aunque sea de otro día), hecha; fase cambiada, sin sumar la calibración (R3-M5) |
| `pausarCiclo` · `reanudarCiclo` | `pausarCiclo {fecha, motivo}` · `reanudarCiclo {fecha}` | La pausa es un solo dato (`pesoTracking.pausas`): se queda la última decisión, y cerrar el ciclo también cuenta |
| `actualizarConfigPeso` · `descartarRecordatorioHoy` | `configurarPeso {cambios}` · `descartarRecordatorio {fecha}` | Campo a campo con su sello |
| `upsertFood`, `upsertIngredient`, `upsertRule` | `crear… {objeto}` y `editar… {id, cambios, quitar?}` | Crear no hace nada si el id ya está; editar se descarta si ya no existe (D-R4-2) |
| `deleteFood`, `deleteIngredient`, `deleteRule` | `quitarAlimento`, `quitarIngrediente`, `quitarRegla {id}` | Dejan su sello. Quitar un alimento lo desvincula de los ingredientes (sin sello: es una consecuencia); la despensa, por el camino de hoy hasta S4 |
| `updateBlock` | `editarBloque {id, cambios}` | Como editar |
| `toggleComidaCompletada` | `ponerComida {fecha, tipo, registro}` · `quitarComida {fecha, tipo}` | «Pon» y «quita» con sello por día y tipo; el descuento de la despensa, por el camino de hoy hasta S4 |
| `toggleMarcadoCompra` | `marcarFila {lista, generadoEn, fila, marcada}` | «Pon» o «quita»; descartada si la lista es de otro menú |
| generar y deshacer menú (la lista) | `reiniciarLista {lista, generadoEn}` | Una operación propia de `data-v1` hasta S4 (los menús siguen por el camino de hoy); se queda la del reinicio hecho más tarde |

`updateObjetivos` (perfil.js) no tiene operación: no lo llama nadie (`MenuView` lo recibe y no lo usa).

**La migración** (`CLAVES_DATOS`): `migrateData` de siempre, que ya era determinista, más los ids que falten (derivados del
contenido y la posición, nunca con `uid()`), y una poda propia que no se lleva los sellos de lo quitado de la semilla.
El enlace automático de ingredientes antiguos (AUTO_LINK) es de una sola vez: no se aplica a un documento que ya va por el
motor, porque volvería a enlazar con el de la semilla un ingrediente al que la persona acaba de quitarle el alimento.
Se nota en la app desde S2b: un ingrediente que se guarda sin alimento y se llama como uno de esa lista («Arroz», «Pasta»,
«Salmón»…) **se queda sin alimento**; antes se enlazaba solo, con los gramos de AUTO_LINK, la siguiente vez que se abría
la app. No es un fallo.
`migrateData` no cambia lo que recibe y no vuelve a poner lo que la persona quitó con el motor (arriba); sin `_sellos` (lo de
siempre) hace exactamente lo mismo que antes. Una cuenta sin `data-v1` en el servidor parte de `datosNuevos()` (lo mismo con
que empieza hoy `useDatos`, ya migrado): la primera operación lo crea.

## Sellos y reloj del motor

- `_sellos: { "<ruta del dato>": [creada, id] }`. La ruta la elige la operación (`dias.<fecha>.sueno`,
  `foods.<id>.kcal`). Un dato sin sello vale «hora 0». Se compara la pareja `(creada, id)`: dos operaciones distintas en
  el mismo milisegundo dan lo mismo lleguen en el orden que lleguen, y la misma repetida no cambia nada.
- **Tope de 24 h**: un sello que va más de 24 h por delante de la hora del aparato no cuenta al comparar (vale «hora 0»)
  ni se adopta en el reloj. **Poda**: los sellos de más de 400 días se quitan al escribir, y una operación más vieja que
  eso se aparta.
- **El reloj del motor**: `creada = máx(hora del aparato, lo más alto visto + 1 ms)`. «Lo visto» son los sellos de las
  fotos y de las transacciones, y las `creada` de la cola compartida (otra pestaña puede haber creado una que aún no ha
  llegado aquí; además, al guardarla con el cerrojo, una `creada` que no vaya por delante de toda la cola se adelanta).
  Así un cambio hecho después de ver otro siempre le gana, aunque el reloj del otro fuera adelantado. Solo ordena
  cambios: las horas que son datos (`generatedAt`, el `actualizado` de la despensa, los días) siguen siendo la hora real.

## La cola del aparato

- `fooddraft:pendientes:<uid>`: `{ version, ops: [{ id, op, args, creada, claves, estado, ... }], tocada }`, una por
  cuenta, compartida por las pestañas. `claves` es una pista: quien envía las vuelve a calcular. `estado`: `pendiente`,
  `confirmada` (en el servidor, aún no vista en una foto) o `apartada` (con `motivo`). Su versión está en
  `VERSIONES.colaSincro`: una cola de una versión mayor no se toca y bloquea la app (como el período).
- **Cerrojos** (`navigator.locks`): uno corto, `fooddraft:cola:<uid>`, para leer y escribir la cola (nunca espera a la
  red), y uno de «quién envía», `fooddraft:envio:<uid>`: solo envía una pestaña a la vez. Las demás se enteran con el
  evento `storage`.
- **Sin cerrojos** (Safari anterior a la 15.4): cada pestaña tiene su cola, `fooddraft:pendientes:<pestaña>:<uid>` (la
  pestaña se guarda en `sessionStorage`, `fooddraft:pestana`, para que recargarla no la cambie), y adopta las de otras que
  lleven 10 minutos sin tocarse (cada pestaña viva toca la suya cada minuto). Con cerrojos, al abrir se adoptan todas las
  que queden.
- **Compactar**: una operación nueva sustituye a una pendiente si cubre todos sus datos y claves (`datos`). La nueva
  lleva siempre su propio id.
- **Presupuesto**: la cola guardada no pasa de ~1 MB (deja sitio al período); lo que no cabe, o si `localStorage` no
  deja escribir, se queda en la memoria de la pestaña (sale igual; se pierde si se cierra) y la consola avisa.
- **Apartadas**: las que lanzan, las que el servidor rechaza para siempre, las viejas y las mal formadas. Se guardan, no
  se aplican ni se envían, y la consola avisa. Al abrir, las que lanzaban y las rechazadas se vuelven a probar (la app
  puede haberse actualizado, o el rechazo no era de la operación); si siguen igual, se vuelven a apartar.
- **Desconocidas** (de una versión más nueva de la app): **no se apartan**. La cola es de todas las pestañas, y una
  pestaña abierta desde antes de actualizar no puede marcar las operaciones nuevas de las demás. La que no las conoce no
  las aplica, no las envía y no las saca de la cola; las cuenta en el estado (`desconocidas`) y saldrán desde una pestaña
  (o una copia) que las conozca.
- Una cola ilegible se guarda aparte, `fooddraft:pendientes-ilegible:<uid>`, y se empieza otra.

## Envío

- **Grupos**: las operaciones que comparten una clave van en la misma transacción, en orden de `creada`; un grupo
  atascado no frena a los demás.
- **Cada intento** (Firestore puede repetirlo hasta 5 veces): lee las claves, mira versión y pausa (`protegerVersiones`),
  migra, aplica y escribe solo lo que cambia. Después: las aplicadas **y las hechas** pasan a confirmadas (una hecha tras
  una respuesta perdida puede no estar aún en la foto: quitarla ya haría ir la pantalla hacia atrás; sale con la misma
  prueba que las demás, al momento si la foto ya la tiene), las descartadas salen con aviso a la app
  (`alAviso({ tipo: "descartada", op, args })`) y las que no se pueden aplicar se apartan.
- **Rechazos para siempre** (`permission-denied`, `invalid-argument`...) **al escribir**: si el grupo tenía varias, se envían de una en
  una para saber cuál es; esa se aparta y las demás salen. Los fallos pasajeros (sin conexión, el servidor no responde)
  se reintentan con espera creciente: 2, 5, 15, 30 y 60 s. Un rechazo **al leer** (App Check sin token válido, la
  sesión) nunca es culpa de las operaciones, así que también es pasajero: `makeFirestoreStorage` marca esos errores
  (`alLeer`) y el motor los reintenta sin apartar nada.
- **Cuándo**: ~1 s después del último cambio (nunca más de 5 s desde el primero de una tanda), al ocultarse la app
  (`visibilitychange`, `pagehide`: se envía ya), al volver la conexión o la app (se olvidan las esperas), al abrir, y
  con el temporizador de reintento (hace falta en una wifi sin salida, donde `online` no salta).
- **Ritmo**: entre dos envíos de la misma clave, 1 s; con 10 o más envíos de esa clave en el último minuto, 5 s; con 30
  o más en los últimos 10 minutos, 30 s (medido solo en el último minuto no se llegaría nunca: con 5 s no caben 30). Un
  fallo que crea una operación por segundo queda en unos 3 envíos por minuto. Más de 120 operaciones por minuto durante 3 minutos seguidos paran el envío hasta recargar (protege de un fallo
  que no deja de crearlas; ninguna persona lo hace a mano).

## Escucha y lo que se ve

- **La base sale solo de fotos del servidor** (`delServidor`: ni de la caché ni con escrituras propias pendientes). Por
  eso `escuchar` usa `includeMetadataChanges`: sin conexión, la primera foto llega de la caché diciendo «no existe», y el
  «no existe» de verdad del servidor, al volver la red, solo cambia los metadatos.
- `cargar` espera la primera foto del servidor. Si la primera es de la caché, falla como el `getDoc` de hoy sin red
  (`useCargaInicial` enseña «Reintentar»): nunca se toma por una cuenta vacía (abrir sin conexión sigue como hoy, D-R4-8).
  Un documento ilegible falla como ilegible.
- **Lo que se ve = base + confirmadas aún no vistas + pendientes**, aplicadas en orden. Una confirmada sale cuando
  aplicarla sobre la última foto ya no cambia nada (la foto la contiene, algo más nuevo la ha superado o lo que tocaba ya
  no existe); se miran acumuladas, en orden, para que la pantalla no vaya nunca hacia atrás. Si al cabo de 3 minutos, con
  una foto llegada desde que empezó a enviarse (Firestore puede entregarla antes de resolver la transacción), sigue
  cambiando algo (una copia anterior al motor la ha pisado), vuelve a
  pendiente y se reenvía. Se repasan cada minuto mientras haya.
- **Recibir nunca escribe** en la nube: no hay bucles. Una escucha que falla se vuelve a abrir a los 5, 15, 30 y 60 s.
- **Una clave que existía y deja de existir** (en una foto o al leerla en una transacción) es una cuenta eliminada:
  ninguna parte de la app borra claves. Se para el envío (no se vuelven a crear documentos), se conserva la cola, falla la
  carga y se avisa a la app (`cuentaEliminada`).

## Versiones (R12)

- La transacción lee justo antes de escribir y `protegerVersiones` mira la versión en cada intento: una mayor bloquea la
  app (`ActualizaApp`) sin escribir nada.
- La escucha mira cada foto: una versión mayor bloquea en ese momento, antes de escribir nada. Para las claves del motor
  se cierra así el hueco de «Lo que no cubre» de `datos.md`.
- Una operación que esta copia no conoce (la dejó una más nueva y se volvió atrás, o la creó otra pestaña ya
  actualizada) no se aplica ni se envía, pero sigue en la cola: no bloquea. Por eso S1-S4 se pueden deshacer volviendo al
  código anterior; las que no conocía salen al volver a actualizar.

## Eliminar la cuenta y cerrar sesión

- **«Eliminar cuenta» en este aparato**: antes de llamar a la función se paran las escuchas (si no, se vería un momento
  la cuenta como eliminada en otro aparato); la pausa de `protegerVersiones` se mira dentro de cada intento de la
  transacción, después de leer (una en marcha no confirma después del borrado); la copia bloqueada de `window.storage`
  tampoco deja hacer transacciones ni escuchar. Si la función falla, se vuelve a escuchar. Si va bien, el motor se cierra
  y su cola (que acaba en `:<uid>`) se borra con `limpiarDispositivoDeLaCuenta`.
- **En otro aparato**: el motor ve desaparecer las claves y para (arriba). La cola se borra cuando Authentication lo
  confirma. Ojo: Firebase da el mismo código (`auth/user-token-expired`) a una cuenta borrada y a una sesión revocada (un
  cambio de contraseña en otro aparato), así que la confirmación son las dos cosas juntas: los datos han desaparecido
  **y** renovar el token falla. Se pregunta al detectarlo y cada minuto mientras dure; si Firebase cierra la sesión por su
  cuenta en ese estado, también cuenta como confirmación.
- **Cerrar sesión** (`signOutUser`): lo primero, el motor se cierra (escucha y envío parados; lo que llegue tarde de esa
  sesión no toca nada) y su cola se borra del aparato (D-R4-4, «cerrar igualmente»: en un aparato compartido no se quedan
  datos de salud de esa cuenta). Antes, la confirmación avisa si hay cambios sin enviar y deja esperar (abajo, «Lo que ve
  la persona»); desde aquí tiene que poder cerrarse siempre, también desde «Actualiza FoodDraft».
- Si Firebase cierra la sesión por su cuenta sin que el motor haya visto desaparecer los datos (sesión revocada), la cola
  se queda para cuando esa cuenta vuelva a entrar.

## Lo que ve la persona (S1b)

- **La cabecera** (`estadoGuardado`, `ui/marco/cabecera.jsx`, con `resumenParaCabecera` de `logica/sincro-cola.js` y
  `useEstadoMotor`): un solo indicador para los dos caminos de guardado, por orden: **«Sin guardar»** si los datos
  principales no se han podido guardar o si el motor tiene cambios que no van a salir solos (apartados, pendientes que
  esta copia no conoce, cambios solo en la memoria de la pestaña o el envío parado); **«Se guardará al volver la
  conexión»** (D-R4-3, con el icono de la nube tachada) si el motor tiene cambios esperando y no hay conexión;
  **«Guardando…»** y **«Guardado»**. Las confirmadas ya están en el servidor y no cuentan. Los datos principales, que aún
  no van por el motor, siguen diciendo «Guardando…» sin conexión hasta S2.
- **El aviso de D-R4-2** (`ui/comun/aviso-motor.jsx`): un aviso pequeño abajo, que se va solo a los 6 s, cuando se
  descarta un cambio porque lo que editaba ya no existe (lo descarte el servidor o `hacer` al momento). Llega con el
  evento `fooddraft:motor` (`tipo: "descartada"`). Una respuesta perdida que se repite no avisa (sale «hecha»). Hoy ninguna
  operación de Cuerpo puede descartarse (el diario y las estrellas son de la cuenta): queda listo para S2-S4.
- **Cerrar sesión con cambios sin enviar** (D-R4-4, `ui/comun/cerrar-sesion.jsx`): la confirmación dice cuántos cambios
  aún no han llegado a la cuenta (`motor.porEnviar()`) y deja **esperar** (se envían ya y la sesión se cierra sola en
  cuanto salen; sin conexión, cuando vuelva) o **cerrar igualmente**. Los que no van a salir (apartados, de una versión
  más nueva) se cuentan aparte y el texto recuerda que «Descargar mis datos» los saca (salvo desde una pantalla sin
  Ajustes, o sin motor, donde no se puede descargar). Con la app bloqueada (versión más nueva, también si la ha encontrado
  una clave que no va por el motor; cuenta eliminada) o el envío parado no se ofrece esperar. **Sin motor** (no ha podido
  arrancar en esta visita), la confirmación cuenta igualmente lo que dejó otra visita en la cola del aparato, y cerrar
  sesión la borra (`borrarColaSinMotor`, `auth-bootstrap.jsx`).
- **La cuenta eliminada en otro aparato**: `app.jsx` deja de enseñar la app y pone el error de carga sin «Reintentar»
  (`ErrorCarga` con `motivo="eliminada"`): volver a cargar no la trae, y los cargadores que aún no van por el motor
  tomarían el «no existe» por una cuenta nueva. Además, lo que aún no va por el motor deja de escribir
  (`window.storage.pausarEscrituras`, en el `alAviso` de `auth-bootstrap.jsx`), para no volver a crear documentos de una
  cuenta borrada mientras su token aún vale. La sesión se cierra sola en cuanto Authentication lo confirma.
- **«Descargar mis datos»** (§5.11, `ui/ajustes/exportar.js`): antes de leer nada, `motor.esperarEnvio()` envía lo
  pendiente y espera a que salga (15 s como mucho; si no sale, la descarga falla como sin conexión: no exporta como
  guardado lo que no lo está). Después, las claves del motor **se leen del servidor** (no de lo que se ve), con una
  transacción de solo lectura: un `getDoc` de un documento que la app ya escucha comparte la vista de la escucha y, justo
  después de enviar, puede no traer aún lo recién escrito (las escrituras de una transacción no se aplican en local). Así
  sale exactamente lo que hay en la cuenta, también si durante la espera el servidor rechazó un cambio o lo superó otro
  aparato. Lo que no va a salir (`motor.sinGuardar()`: apartados, pendientes desconocidas y, con el envío parado por un
  ritmo anormal, todos los pendientes; entonces `esperarEnvio` resuelve en vez de fallar) va en
  `soloEsteAparato.cambiosSinGuardar`, cada uno con su motivo (el de la apartada, `desconocida` o `parado`), y no bloquea
  la descarga. Los campos técnicos (`_sellos`, `_aplicadas`, `_t`, `_g`,
  `_e`) no salen (`sinCamposTecnicos`, `logica/exportacion.js`; `VERSION_EXPORTACION` 2).
- **`navigator.storage.persist()`** (§5.12, `pedirAlmacenPersistente` en `auth-bootstrap.jsx`): se pide una vez por
  visita, solo con la app instalada (`display-mode: standalone`) en un navegador Chromium (`navigator.userAgentData`):
  Chrome y los demás Chromium nunca abren una ventana de permiso para esto. En Firefox (que sí pregunta) y Safari no se
  pide: una ventana de permiso nueva es una decisión de Pablo.
- **El texto de privacidad** (D-R4-9, `privacidad.datosDispositivo`, 5 idiomas): los cambios esperan en el dispositivo,
  también los de salud, hasta que llegan a la cuenta, y se borran al llegar o al cerrar sesión o eliminar la cuenta desde
  la app; si la sesión se cierra sola (contraseña cambiada o cuenta eliminada en otro dispositivo), pueden quedarse hasta
  volver a entrar con esa cuenta o borrar los datos del navegador. Lo que sale del dispositivo va solo a la cuenta. Pablo
  decidió que no hace falta volver a firmar (mismos datos, finalidad y destinatarios). Si cambia lo que hace la cola (lo
  que guarda o cuándo se borra), este texto cambia con ella.

## Límites conocidos

- Las **copias anteriores al motor** (abiertas desde antes de subirlo) siguen guardando a ciegas hasta que se recargan.
  Si una pisa un cambio confirmado que este aparato aún no había visto en una foto, se recupera (vuelve a pendiente a
  los 3 minutos); si este aparato ya lo había visto, no. S5 sube la versión de `data-v1` y desde entonces se bloquean.
- Un aparato con el reloj adelantado menos de 24 h adelanta como mucho un día el reloj del motor de quien lo ve.
- El escalón de 30 s del ritmo también lo alcanza un uso normal muy intenso: tachar la lista del súper con un toque cada
  4 s llega a él a los ~2 minutos, y desde ahí **el otro aparato** lo ve con hasta 30 s de retraso (en el que tacha se ve
  al momento, y al ocultar la app sale todo). No hay un umbral que separe del todo a una persona que toca cada pocos
  segundos de un fallo que crea operaciones cada 5 s. Si molestara, se puede subir (con 60 en 10 minutos, un fallo así
  tardaría ~4,5 minutos en llegar y quedaría en unos 6 envíos por minuto).
- Un aparato con el reloj **atrasado** más de 24 h ve los sellos de los demás como «del futuro» y los cuenta como «hora
  0»: sus cambios ganan siempre al enviarse, aunque sean anteriores (para él vuelve «gana el que llega último»). Es raro:
  los móviles ponen la hora solos.
- Lo que solo está en la memoria de la pestaña (cola llena o `localStorage` que no deja escribir) se pierde si se cierra
  la pestaña antes de que salga, como antes de R4.
- Si Firebase cierra la sesión de una cuenta eliminada en otro aparato antes de que este motor lo note (por ejemplo, al
  abrir la app pasada una hora), la cola de esa cuenta se queda en el aparato: no se puede distinguir de una sesión
  revocada. Si la cuenta se elimina justo al abrir, antes de la primera foto, una operación pendiente de una clave que
  este aparato aún no había visto existir podría volver a crearla (la función de borrado pasa dos veces por eso).
- Sin cerrojos, una pestaña duplicada hereda el identificador de la otra (`sessionStorage` se copia) y comparten cola
  sin cerrojo. Solo afecta a Safari anterior a la 15.4.
- Al cerrar sesión en una pestaña, otra pestaña de la misma cuenta que escriba en la cola justo antes de cerrarse puede
  dejarla de nuevo en el aparato.
- **Coste**: cada envío lee y escribe cada clave del grupo; cada aparato que escucha paga una lectura por cambio
  (también lo suyo), y sin caché persistente cada reconexión vuelve a descargar las claves escuchadas.
- Las claves con plantilla (los meses del entreno) se pueden registrar (`patrones`), pero no se escuchan solas y una
  confirmada solo sale de la cola mirando una foto: S3 tiene que abrir su escucha cuando hagan falta.
- La **cuenta eliminada en otro aparato** solo se detecta si tenía documentos de alguna clave del motor (hoy, sueño,
  pasos o estrellas): una cuenta que nunca los ha usado no la nota hasta que Authentication cierra la sesión. Y hasta
  detectarla, lo que no va por el motor puede volver a crear documentos de la cuenta borrada mientras su token aún vale,
  como antes de R4. Se cierra clave a clave al pasar las demás al motor (S2-S4).
- Un cambio apartado deja la cabecera en «Sin guardar» hasta que sale (al abrir la app se vuelven a probar los que
  lanzaban o el servidor rechazaba) o se cierra sesión. No hay una pantalla que los enseñe uno a uno: los saca «Descargar
  mis datos».
- `navigator.storage.persist()` solo se pide en Chromium con la app instalada: en Safari (en una pestaña) lo guardado
  por la web, cola incluida, se borra tras 7 días sin entrar en ella (la PWA instalada no lo sufre).
- **`data-v1`, cuando vaya por el motor (S2b)**:
  - hasta S4, la lista de la compra se reinicia por el motor (gana el reinicio hecho más tarde) y el menú por el camino de
    antes (gana el que llega último): si dos aparatos generan a la vez, la lista puede quedar con el `generadoEn` del menú
    que no se ve. Basta con volver a generar o tachar de nuevo;
  - el resumen de un ciclo cerrado (`ajusteKcalAplicado`) depende del orden de llegada en un caso: un cambio de fase hecho
    **antes** del cierre en otro aparato, que el que cierra no había visto (dice el ajuste si llega antes el cierre, 0 si
    llega antes el cambio). La calibración queda a 0 en los dos órdenes;
  - lo que se descarta de las del alta (`guardarPerfilInicial`, `terminarAltaConCatalogo`, con dos aparatos en el alta a la
    vez) saca el aviso de D-R4-2, cuyo texto («lo que editabas se había borrado en otro dispositivo») no encaja del todo
    con el alta. Cambiarlo es un texto nuevo: decisión de Pablo, apuntada para S2b.

## Pruebas

`validacion/sincro-pruebas.js` (siete grupos «Sincronización (R4)» del motor y tres «Sincronización (R4, S1b)» con las
operaciones de verdad de Cuerpo, la cabecera, `porEnviar`, `sinGuardar` y `esperarEnvio`; los importa
`validacion/tests.js`):

- lógica pura de sellos, reloj, operaciones y cola, con los valores calculados a mano;
- el motor entero contra una **nube falsa** que imita lo que hace Firestore: transacciones que chocan y se repiten,
  respuesta perdida (que el SDK repite o que llega como error), fotos de la caché sin conexión, fotos que llegan antes de
  que se resuelva la transacción (y, retenidas, solo la última, como hace Firestore), rechazos de las reglas, escrituras
  a ciegas de una copia anterior, versión mayor y cuenta eliminada;
- **aparatos** con su `localStorage` (con cuota y el evento `storage` entre pestañas), sus cerrojos y su reloj (que
  puede ir adelantado), y **pestañas** con su motor. El tiempo es virtual (`mundo.avanzar(ms)`), así que los casos son
  deterministas. La nube va envuelta en el `protegerVersiones` de verdad.

Para una clave nueva, copia un caso de dos aparatos y cambia las operaciones de prueba por las de verdad (como
`grupoCuerpoDosAparatos`, con el registro de la app).

`validacion/sincro-datos-pruebas.js` (tres grupos «Sincronización (R4, S2a)»): las operaciones de `data-v1`, cada una sobre
un documento pequeño escrito a mano (perfil y alta, peso, catálogo, comidas, listas, compactar, la migración y la semilla),
y diez casos de dos aparatos con un registro que ya lleva `data-v1` (lo que hará S2b). Usa la nube falsa y los aparatos de
`sincro-pruebas.js`, que los exporta.
