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
informes)**, desde la subtarea S1b (el piloto); **`data-v1` (los datos principales: perfil, peso, catálogo, comidas
hechas y listas de la compra)**, desde S2; **y el entreno (`entreno-catalogo-v1`, `entreno-indice-v1`,
`entreno-borrador-v1` y los meses, `entreno-AAAA-MM-v1`)**, desde S3; **y los menús (`menu-v1`, `menu-simple-v1` y sus
historiales, `history-v1` e `history-simple-v1`)**, desde S4a; **y la despensa (`despensa-v1`)**, desde S4b. Con S4b ya
no queda ninguna clave de la nube fuera del motor. El motor lo hizo S1a. **Y las comidas hechas van por meses
(`comidas-AAAA-MM-v1`)**, con `data-v1` en la versión 2, desde S5 (diseño en `local/auditoria-2026-11/17-r4-s5-comidas-por-meses.md`,
aprobado por Pablo el 29-nov). Fue en dos partes: **S5a**, la lógica sin conectar (abajo, «Las comidas por meses (S5a)»), y
**S5b**, conectarla (abajo, «Las comidas por meses en la app (S5b)»). Cada clave va por
un solo camino; lo que toca a la vez `data-v1` y la despensa (marcar una comida, borrar un alimento) son, desde S4b, operaciones
de las dos claves. **Y el período (`periodo-v1`)** está en el registro con sus cinco operaciones: marcar y quitar un día van por la
cola; activar el permiso, subir lo del móvil y borrar son directas (`cuerpo.md`, «El período en la cuenta»). Es la única clave cuya
lectura ilegible no impide abrir la app (`usePeriodo`).

**S4 va en dos partes, por área** (diseño en `local/auditoria-2026-11/16-r4-s4-menus-despensa.md`, aprobado por Pablo el
28-nov): S4a, los menús (abajo, «Los menús en el motor»); S4b, la despensa y lo que toca a la vez `data-v1` y la despensa
(abajo, «La despensa en el motor»).

**El entreno fue en dos partes, como `data-v1`** (diseño en `local/auditoria-2026-11/15-r4-s3-entreno.md`, aprobado por
Pablo el 22-nov). **S3a** enseñó al motor lo que necesitan los meses del entreno (abajo, «Claves con plantilla, `sinCargar`,
`leer` y `directa`»: S5 lo reutilizará con las comidas por meses) y escribió las operaciones del entreno
(`logica/entreno-operaciones.js`, abajo, «Las operaciones del entreno»), sin conectarlas. **S3b** las conectó: el entreno
entra en el registro de la app y `useEntreno` va por el motor (abajo, «El entreno en el motor»).

**`data-v1` fue en dos partes.** Es un solo documento que `useDatos` guardaba entero, así que no se podía pasar por áreas
(el guardado entero de lo que faltara habría pisado lo del motor). S2a escribió sus operaciones en lógica pura, con sus
casos (`logica/datos-operaciones.js`, abajo, «Las operaciones de data-v1»), sin usarlas; S2b lo pasó al motor de una vez
(abajo, «data-v1 en el motor»).

## Piezas

| Dónde | Qué |
|---|---|
| `logica/sincro-sellos.js` | Sellos (`_sellos`), comparar, poda de 400 días, el reloj del motor, `iguales` y `congelar`. Sin imports: lo importan las operaciones de cada área |
| `logica/sincro-operaciones.js` | El registro (`crearRegistro`), los tres resultados, aplicar una operación, lo que hace cada intento de la transacción (`aplicarGrupo`), lo que se ve (`vistaDe`) y qué confirmadas salen (`confirmadasQueSalen`) |
| `logica/sincro-cola.js` | La forma de la cola y sus decisiones: leerla, compactar, marcar estados, grupos de envío, ritmo, esperas, errores permanentes |
| `logica/sincro-motor.js` | El motor (`crearMotor`): cola con cerrojos, escucha, envío, versiones, cerrar. Lo que falla lo dice en la consola (`avisar`) y, al lado, al registro de errores (`alError`, con un código `motor.*`; `backend.md`, «Registro de errores y alertas»). No toca nada global: recibe la nube y el entorno (`entornoDelNavegador`), así que `validacion/` lo prueba entero con una nube falsa |
| `auth-bootstrap.jsx` | Crea el motor al entrar (`iniciarMotor`, `window.motor`), con el registro de la app (`registroDeLaApp`); `transaccion` y `escuchar` en `makeFirestoreStorage`; `window.arrancarMotor` (lo vuelve a arrancar si no se pudo); lo cierra al cerrar sesión, al eliminar la cuenta y al cambiar de cuenta; `navigator.storage.persist()` (abajo) |
| `logica/versiones.js` | `protegerVersiones` envuelve también `transaccion` y `escuchar` (versión y pausa de «Eliminar cuenta», abajo) |
| `logica/cuerpo-diario.js` | Las primeras claves y operaciones del registro (`CLAVES_CUERPO`, `OPERACIONES_CUERPO`): sueño, pasos y favoritos |
| `logica/datos-operaciones.js` | Las de `data-v1` (`CLAVES_DATOS`, `OPERACIONES_DATOS`), su migración y su poda, y lo que manda cada pantalla (`cambiosParaEditar` y las `op…`, con `cambiosEntre`, `argsPonerPesada` y `argsCerrarCiclo`) |
| `logica/apariencia-operaciones.js` | Las de cómo ha puesto cada persona su inicio y su muñeco (`editarApariencia`, `estrenarAspecto`), que también escriben en `data-v1`. Abajo, «La apariencia» |
| `logica/sincro-registro.js` | El registro de la app (`registroDeLaApp`): las áreas que van por el motor (`AREAS_DEL_MOTOR`: Cuerpo, `data-v1`, la apariencia del inicio, el entreno, los menús, la despensa, las comidas por meses y el período), juntas sin que un nombre repetido tape a otro (`juntarAreas`, lanza; también si una clave fija encaja en un patrón). Lo crea `auth-bootstrap.jsx` y lo usa `validacion/` tal cual |
| `logica/menu-operaciones.js` | Las de los menús (`CLAVES_MENUS`, `OPERACIONES_MENUS`): generar, deshacer y las raciones de un hueco, su migración (`migrarMenu`, `migrarHistorial`), el menú actual (`entradaActual`) y lo que manda cada pantalla (`opGenerar`, `opDeshacer`, `opHueco`). Abajo, «Los menús en el motor (S4a)» |
| `logica/despensa-operaciones.js` | Las de la despensa (`CLAVES_DESPENSA`, `OPERACIONES_DESPENSA`): recuentos y movimientos, la compra, la confirmación, la limpieza, y las tres que tocan también `data-v1` (marcar y desmarcar una comida, borrar un alimento); su migración determinista, su poda y su `selloMaximo`, y lo que manda cada pantalla. Abajo, «La despensa en el motor (S4b)» |
| `logica/comidas-meses.js` | Las comidas hechas por meses (S5): la clave del mes con plantilla (`PATRONES_COMIDAS`), su migración, las operaciones de comidas (con `data-v1` en la versión 1, en él; con la 2, en el mes), juntar los dos sitios (`fusionarComidas`, `juntarLegado`), la mudanza (`pasarComidasAMeses`, directa) y qué meses leer. Conectado desde S5b (el registro, la despensa, `useDatos`, la descarga). Abajo, «Las comidas por meses (S5a)» y «… en la app (S5b)» |
| `logica/entreno-operaciones.js` | Las del entreno (`CLAVES_ENTRENO`, `PATRONES_ENTRENO`, `OPERACIONES_ENTRENO`): el catálogo, el entreno en curso, terminarlo y las directas que leen todos los meses; lo que manda cada pantalla (`opGuardarRutina`, `opEditarPropio`, `opPersonalizar`, `opAjustes`, `opAviso`, `opPonerBorrador`, `argsEditarSesion`) y el paso de las copias viejas del aparato (`opsDeLasCopiasViejas`) |
| `ui/estado/cuerpo.js` | El primer hook que fue por el motor (`useCuerpo`) |
| `ui/estado/entreno.js` | `useEntreno`, por el motor desde S3b (abajo, «El entreno en el motor») |
| `ui/estado/menu.js` | `useMenu`, por el motor desde S4a (abajo, «Los menús en el motor») |
| `ui/estado/despensa.js` | `useDespensa`, por el motor desde S4b (abajo, «La despensa en el motor»), con `marcarComida` |
| `ui/estado/datos.js` | `useDatos` (los datos principales por el motor: `hacer` y `actual` para los hooks que los cambian) y `useEstadoMotor` (lo que dice el motor, para la cabecera y para saber si la cuenta se ha eliminado) |
| `ui/estado/motor.js` | Lo que comparten `useCuerpo`, `useDatos`, `useEntreno`, `useMenu` y `useDespensa` (no es un hook): el motor de la sesión, arrancándolo si hace falta (`motorDeLaSesion`), y hacer una operación sin que la pantalla se rompa (`hacerConMotor`) |
| `ui/estado/perfil.js`, `peso.js`, `catalogo.js`, `menu.js` | Mandan las operaciones de `data-v1` que deciden las `op…` (abajo, «data-v1 en el motor») |
| `ui/marco/cabecera.jsx`, `ui/comun/aviso-motor.jsx`, `ui/comun/cerrar-sesion.jsx`, `ui/ajustes/exportar.js` | Lo que se ve: la cabecera, el aviso de D-R4-2, cerrar sesión con cambios sin enviar y «Descargar mis datos» (abajo, «Lo que ve la persona») |

El motor se carga con un `import()` dinámico dentro de un `try`, junto con su registro (`sincro-registro`, que trae los
módulos de las áreas: `cuerpo-diario`, `datos-operaciones` y `entreno-operaciones`). Sus módulos se piden al empezar a entrar en la app, a la vez
que la interfaz y las firmas, para no alargar el arranque, y se espera al motor antes de montar la app: así ya está
escuchando cuando los hooks piden sus claves. **Si no arranca** (casi siempre, sin red al pedir sus archivos), la carga de las claves que van por él falla como
una lectura sin conexión: la app enseña «Reintentar», que lo vuelve a arrancar (`window.arrancarMotor`). Nunca se cae al
camino de antes (`window.storage.set`) para esas claves.

## Cómo pasar una clave al motor (S1b-S4)

1. **La clave**, exportada desde el módulo de su área (como `CLAVES_CUERPO`) y añadida, con sus operaciones, a
   `AREAS_DEL_MOTOR` (`logica/sincro-registro.js`; un nombre repetido entre áreas lanza). Las que se forman con una plantilla
   (un documento por mes) van en `patrones`, con su expresión anclada y con el prefijo (`^rueda-de-platos:…$`, la misma que
   las reglas), y su `migrar` recibe también la clave (abajo, «Claves con plantilla…»): `{ migrar(guardado, clave) }`, con la migración de siempre pero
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
   - **una clave cuyo valor es una lista** (los menús, S4a) funciona igual: `leerDocumento` acepta objetos y listas,
     `podarSellos` y `selloMaximo` por defecto devuelven la lista y 0. Como una lista no lleva `_sellos`, la clave pone
     sus marcas en otro sitio (dentro de cada hueco) y trae su propio `selloMaximo`. Y si lo guardado no se puede leer y
     no hay nada que proteger en ello (un menú), la clave puede traer **`siIlegible()`**: lo que vale en vez de dar
     «ilegible» (en la escucha, en la transacción, en `leer` y en «Descargar mis datos», que también lee con
     `leerDocumento`);
   - **los patrones no pueden solaparse**: `juntarAreas` comprueba que ninguna clave fija encaje en un patrón, pero no que
     dos patrones no se solapen (ganaría el primero). Cada patrón nuevo lleva su prefijo propio (`entreno-…`, y en S5 el
     de las comidas).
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
     también al quitar (el sello del dato quitado se queda): es lo que deja saber si una foto ya la contiene. Una no lo
     deja, `estrenarAspecto`, y abajo se cuenta por qué puede («La apariencia»);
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
3. **El hook** (los modelos son `ui/estado/cuerpo.js` y `ui/estado/datos.js`, con `ui/estado/motor.js`):
   `await motor.cargar(clave)` en su cargador (falla como hoy: sin conexión, ilegible, versión mayor; sin motor, como sin
   conexión), `motor.suscribir(clave, fn)` y `motor.hacer(nombre, args)`, que devuelve `{ resultado }`: `aplicada`, `hecha` (no cambiaba nada: no se guarda),
   `descartada` (lo editado ya no existe: el motor avisa a la app, D-R4-2), `bloqueado` (versión más nueva o cuenta
   eliminada) o `error` (la operación lanza al aplicarla: un fallo del código). Deja de llamar a `window.storage.set`
   para esa clave y pierde su guardado automático: se guarda lo que se hace, no el estado. **Manda solo lo que ha
   cambiado** (§5.1, regla 3): si lo que se pide ya es lo que se ve, no hace nada (tocar «Apuntar» con los mismos valores,
   o salir de un campo sin haberlo tocado, no crea una operación que ganaría con una hora más nueva a un cambio del otro
   aparato que este aún no ha visto). Un campo de texto no se pone al día con lo que llega mientras se escribe en él
   (los pasos, `ui/cuerpo/pasos.jsx`). **Qué operación manda cada pantalla se decide en `logica/`**, sin React, con sus
   casos (`cambiosParaEditar` y las `op…` de `logica/datos-operaciones.js`: devuelven la operación o `null`), y el hook
   solo la hace; y se decide con lo que se ve **en ese momento** (`datos.actual()`), no con el `data` del pintado en que
   empezó una función que espera algo. **Un formulario que edita un objeto pasa la copia con que se abrió** (`antes`):
   se manda solo lo cambiado desde ella (abajo, «data-v1 en el motor»).
4. **Pruebas** en `validacion/`: cada operación determinista, idempotente (también tras una respuesta perdida) y
   descartada cuando falta lo que toca, y sus choques con dos aparatos sobre la nube falsa de `validacion/sincro-pruebas.js`.
   **Una operación publicada no cambia de significado**: puede estar en la cola de un aparato, o mandarla una pestaña sin
   actualizar. Si la pantalla tiene que hacer otra cosa, operación nueva con el mismo sello (`ponerNoche` junto a `ponerSueno`).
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
| `savePerfil` (Tus datos, Objetivo y actividad, Reparto, Ajustes) | `editarPerfil {cambios, quitar?, anio, fecha?}` | Solo los campos cambiados, cada uno con su sello; crea el perfil si falta. Cambiar de fase pone la calibración a 0 siempre; la calibración de la pantalla se ignora. No toca `perfilOnboardingDone` (no terminaría el «Repetir el cuestionario» del otro aparato) |
| `guardarPerfilInicial` | `guardarPerfilInicial {perfil, anio, fecha?}` | Solo si no hay perfil; si ya lo puso otro aparato, descartada |
| — (nueva) | `ponerDecisionesAlDia {fecha, zona?}` | El historial de decisiones al día con lo que ya hay, y la zona del aparato con su sello (`decisiones.zona`). No cambia ninguna decisión. Con el alta sin terminar, o sin nada que apuntar, hecha |
| `skipPerfil` · `saltarCatalogoOnboarding` | `saltarPerfil {}` · `saltarCatalogoAlta {}` | Solo con el alta en marcha (saltar el perfil, además, sin perfil); si no, no hacen nada (no se pierde nada) |
| `completarOnboardingConCatalogo` | `terminarAltaConCatalogo {ingredientes}` | Solo con el alta en marcha; si no, descartada. La lista entera lleva su sello (`ingredients`) |
| `repetirCuestionarioCatalogo` | `repetirCuestionario {}` | Sello de `perfilOnboardingDone`, como las demás del alta |
| `addPesoEntrada` | `ponerPesada {id, fecha, peso, atipico, motivo}` | Los 4 pasos del diseño (por id; por fecha en el ciclo; antes del último cierre, al historial; al ciclo abierto) y el sello por id (R3-M1). Una que llega tarde va en su sitio por fecha, no al final: la pantalla toma la última como la más reciente |
| `cerrarCicloPeso` | `cerrarCiclo {cicloInicio, fecha, ajusteKcal, pesoNuevo, objetivo, anio}` | Con lo aceptado. Ya cerrado (hay uno con ese inicio, aunque sea de otro día), hecha; fase cambiada, sin sumar la calibración (R3-M5) |
| `pausarCiclo` · `reanudarCiclo` | `pausarCiclo {fecha, motivo}` · `reanudarCiclo {fecha}` | La pausa es un solo dato (`pesoTracking.pausas`): se queda la última decisión, y cerrar el ciclo también cuenta |
| `actualizarConfigPeso` · `descartarRecordatorioHoy` | `configurarPeso {cambios}` · `descartarRecordatorio {fecha}` | Campo a campo con su sello |
| `upsertFood`, `upsertIngredient`, `upsertRule` | `crear… {objeto}` y `editar… {id, cambios, quitar?}` | Crear no hace nada si el id ya está; editar se descarta si ya no existe (D-R4-2) |
| `deleteFood`, `deleteIngredient`, `deleteRule` | `quitarAlimento`, `quitarIngrediente`, `quitarRegla {id}` | Dejan su sello. Quitar un alimento lo desvincula de los ingredientes (sin sello: es una consecuencia); la despensa, por el camino de hoy hasta S4 |
| `updateBlock` | `editarBloque {id, cambios}` | Como editar (hoy, solo las veces del grupo de platos cerrados) |
| (nuevas, grupos del catálogo) | `crearBloque`, `crearPlatoCerrado`, `crearMiembro`, `editarGrupo`, `quitarBloque` | Abajo, «Grupos del catálogo» |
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

### La apariencia (`apariencia`)

`editarApariencia { cambios }` (`logica/apariencia-operaciones.js`) lleva los campos que cambian (`orden`, `fondo`, `aspecto`), cada uno entero y con su sello
(`apariencia.fondo`):
- **El fondo de un aparato y el orden de otro se quedan los dos.** Si los dos ordenan, se queda entero el orden del último: mezclar dos daría uno que no
  ha hecho nadie.
- **El muñeco también va entero** (`opAspecto`): si lo cambian dos aparatos a la vez se queda el del último, y no uno mezclado que no ha elegido nadie.
- **Cada movimiento es una operación** (`opOrdenar`) con el orden entero que queda, calculado sobre lo que el aparato tiene en ese momento. Varios seguidos
  sin conexión esperan como uno solo.
- **`null` es «lo volvió a poner como estaba»**, y no lo mismo que quitar el campo: deja su sello, y así no lo deshace un cambio más viejo que llegue
  después. Para saber si hay algo que mandar, los dos cuentan igual (`opApariencia`): quien no ha cambiado nada no escribe nada.
- **«Volver a como estaba» manda los dos campos a `null` en cuanto haya uno que quitar** (`opInicioDeSerie`), también el que en ese aparato ya está de
  serie: si otro lo había cambiado antes sin conexión, sin ese sello aparecería al rato. Lo que se cambie después, gana.
- **Un campo que esta copia no conoce se guarda sin mirarlo**: lo manda otra pestaña con una versión más nueva, que comparte la cola. Los que sí conoce
  se apartan si no tienen su forma.
- No pasa por `conPerfil`: ni crea un perfil ni apunta decisiones.

`estrenarAspecto { aspecto }` guarda el muñeco de serie de quien crea su perfil. Va detrás de `guardarPerfilInicial`, o del primer `editarPerfil` si no había
perfil. Son dos operaciones, y no una que haga las dos cosas, porque una ya publicada no cambia de significado.
- **Cede ante cualquiera que se haya elegido.** Solo lo pone si no hay `apariencia.aspecto`, ni `perfil.avatar`, ni sello de `apariencia.aspecto`; si no, `hecha`,
  sin aviso. **Lo mira al aplicarse, y no al mandarla**: quien crea su perfil sin conexión no sabe si en otro aparato ya se eligió uno, ni si allí ya hay un
  perfil. En ese caso `guardarPerfilInicial` se descarta al llegar, pero la del muñeco llega igual.
- **No deja sello**, que es saltarse la regla de arriba. Con él, el de serie ganaría a uno elegido antes sin conexión que llega después, y no lo ha elegido
  nadie. Lo que hace el sello en las demás, aquí lo hace el propio muñeco: si se repite (se perdió la respuesta, dos pestañas, una recarga) ya encuentra uno
  puesto y es `hecha`; y una foto del servidor ya la contiene en cuanto trae un muñeco, el suyo u otro, así que sale de la cola sin ningún «repensarse».
  **Vale mientras nada quite el muñeco.** Lo que un día lo quite tiene que dejar su sello, como todo lo que se quita: con él tampoco vuelve.
- **No declara qué dato pone** (`datos`): al compactar la cola quitaría de ella un muñeco elegido que aún no ha salido, y luego podría no poner nada.
- Los casos, con dos aparatos en los dos órdenes, en `validacion/avatar-estreno-pruebas.js`.

### El historial de decisiones (`decisiones`)

Qué guarda y con qué fecha: `diccionario-datos.md`, 5.7. Las reglas, en `logica/decisiones.js`. Lo que toca al motor:
- **Lo escriben las operaciones del perfil** (`editarPerfil`, `guardarPerfilInicial`, `cerrarCiclo`), por `conPerfil`, a partir del documento
  de antes y del de después: siguen siendo deterministas, y repetir una no añade nada.
- **El día viaja en `fecha`** (el del aparato). Es opcional: una operación de una versión anterior, que esperaba en la cola, vale el día UTC
  de su `creada`. Una fecha a más de 24 h por delante se recorta, como los sellos.
- **La cola junta dos `editarPerfil` solo si son del mismo día** (el día va en sus `datos`): dos pesos puestos sin conexión en días
  distintos quedan los dos.
- **Abrir la app puede escribir una vez**: `apuntarDecisiones` (`ui/estado/datos.js`) manda `ponerDecisionesAlDia` al cargar, al volver a la
  app y al terminar el alta, y solo si `opDecisionesAlDia` dice que falta algo (la foto inicial, un cambio de una copia vieja, otra zona).
- **Abrir la app nunca reordena ni borra.** Si un dato tiene una entrada o un sello a más de 24 h por delante, uno de los dos relojes va mal
  y no se sabe cuál: se deja como está. Con el reloj atrasado, «lo del futuro» son los cambios buenos. Solo un cambio de la persona toca
  esas entradas, solo las del dato que cambia (y las de la zona), y las guarda en `apartadas`.
- **La zona renueva su sello solo si cambia.**
- **Nunca se manda al recibir cambios.** Con dos aparatos abiertos en zonas distintas, cada uno contestaría al otro sin fin. Así, apunta
  quien se abre o vuelve a primer plano, y el otro calla.

## data-v1 en el motor (S2b)

- **`useDatos`** (`ui/estado/datos.js`) carga `data-v1` con `motor.cargar` y lo escucha con `motor.suscribir`, como
  `useCuerpo`. Ya no lo guarda: se acabaron el guardado entero cada 500 ms, el «guardar al abrir si la migración cambió
  algo» y `saveState` (abrir la app no escribe nada, con una excepción: el historial de decisiones, abajo; la migración la hace el motor en cada foto y dentro de cada
  transacción). Una cuenta sin `data-v1` en el servidor se ve con los datos de partida (`datosNuevos()`, uno solo y
  congelado) y la primera operación crea el documento. Sin motor, la carga falla como sin conexión y «Reintentar» lo
  arranca. Lo que se ve llega **congelado** del motor: una pantalla que lo cambiara en el sitio lanzaría (se han revisado
  las pantallas y la lógica que reciben `data`, y se han recorrido todas en un arnés de dos aparatos). Da a los hooks que
  lo cambian `hacer(nombre, args)` y `actual()` (lo que se ve ahora mismo).
- **Los cuatro hooks mandan solo operaciones** (`perfil.js`, `peso.js`, `catalogo.js`, `menu.js`). Qué operación, o
  ninguna, lo decide `logica/datos-operaciones.js` («Lo que manda cada pantalla»):

  | Hook · función | Decide | No manda nada si |
  |---|---|---|
  | `savePerfil(perfil, antes)` | `opPerfil` → `editarPerfil` con lo cambiado desde `antes` que no es ya lo que se ve | No queda ningún campo (la calibración no la manda nunca una pantalla) |
  | `repetirCuestionarioCatalogo` | `opRepetirCuestionario` | El alta ya está abierta |
  | Las del alta | `guardarPerfilInicial`, `saltarPerfil`, `terminarAltaConCatalogo`, `saltarCatalogoAlta`, tal cual (con el año de hoy) | — (la operación decide) |
  | `addPesoEntrada` | `opPesada` (con `argsPonerPesada`: la de hoy por su id, o una nueva con `uid()`) | La de hoy ya es esa |
  | `pausarCiclo`, `reanudarCiclo` | `opPausarCiclo`, `opReanudarCiclo` (con el día de hoy) | Ya está en pausa / no lo está |
  | `actualizarConfigPeso`, `descartarRecordatorioHoy` | `opConfigPeso`, `opDescartarRecordatorio` | Ya es así / ya se cerró hoy |
  | `cerrarCicloPeso` | `opCerrarCiclo` (con `argsCerrarCiclo`: lo que la persona ve, la fecha y el año de hoy) | No hay ciclo abierto |
  | `upsertFood`, `upsertIngredient`, `upsertRule` (`obj`, `antes`) | `opGuardarEnCatalogo`: crear (editor abierto para crear, `antes` null) o editar con lo cambiado desde `antes`. Crear un plato cerrado es `crearPlatoCerrado` (traiga o no `blockId`) y uno de un grupo de proteína, `crearMiembro` | No ha cambiado nada (al editar). Crear siempre da una operación: sin ella (un objeto sin id), es un fallo del editor, que se dice en la consola y vuelve como «error» |
  | `deleteFood`, `deleteIngredient`, `deleteRule` | `opQuitarDelCatalogo` (se manda aunque ya no esté: quitar es una decisión con hora) | — |
  | `updateBlock` | `opBloque` | Ya es así |
  | `createGroup`, `saveGroup(id, antes, despues)`, `deleteGroup` | `opCrearGrupo`, `opGrupo`, `opQuitarGrupo` (abajo, «Grupos del catálogo») | Sin nombre o con unas veces no válidas / no ha cambiado nada / — |
  | `toggleComidaCompletada` | `opComida` (`ponerComida` o `quitarComida`, con el día de hoy decidido al marcar) | Ya está así |
  | `toggleMarcadoCompra` | `opFila` (lo contrario de lo que se ve, con el `generadoEn` de la lista que se ve) | — |
  | generar y deshacer un menú | `opReiniciarLista` (los menús, por el camino de antes hasta S4) | La lista ya es esa y está vacía |

- **La copia de la pantalla (`antes`).** Un formulario abierto hace rato tiene en sus campos los valores de cuando se abrió;
  si se comparara con lo que se ve ahora, guardar devolvería a lo de antes lo que otro aparato haya cambiado entretanto en
  los campos que aquí no se han tocado (§5.3 del diseño). Por eso `cambiosParaEditar(antes, despues, actual)` manda solo lo
  que la pantalla ha cambiado **desde su copia** y que además **no es ya lo que se ve**. Quién pasa qué:
  - Tus datos, Objetivo y actividad y Reparto de comidas (`useGuardarPerfil`, `ui/perfil/guardar.jsx`): la copia del perfil de cuando se abrió la pantalla, que pasa a
    ser lo guardado tras guardar bien;
  - Ajustes: el mismo `perfil` que extiende (`onSave({ ...perfil, campo }, perfil)`), también tras esperar el permiso de
    las notificaciones (si entretanto llega un cambio de otro aparato, ese `perfil` ya es viejo);
  - los editores del catálogo: el objeto con que se abrieron (`null` si se abrieron para crear). Si otro aparato lo ha
    borrado mientras, la edición se descarta con el aviso de D-R4-2, en vez de volver a crearlo; la afinidad de un combo
    desde el detalle de una comida pasa la regla que ve. Los editores conservan lo que no conocen (un campo de una versión
    más nueva): el de alimentos y el de reglas parten del objeto (`...existing`), y el de ingredientes copia los campos que
    no maneja (`CAMPOS_EDITOR_INGREDIENTE`);
  - sin copia (`undefined`), se toma lo que se ve: vale para lo que se aplica al momento de tocarlo.

  Nunca se manda «quitar» un campo que la migración completa en el perfil (`CAMPOS_PERFIL_COMPLETABLES`,
  `logica/migraciones.js`; `validacion/` comprueba que la lista es justo lo que completa): volvería en la foto siguiente
  con su valor por defecto (sugerencia S2 de la revisión de S2a). Los formularios **no se ponen al día** con lo que llega de
  otro aparato mientras están abiertos (enseñan lo de cuando se abrieron), pero tampoco lo pisan; al volver a entrar en la
  pantalla sale lo nuevo.
- **La copia única desde `localStorage`** (`migrateLocalDataIfNeeded`, §5.11): ya no escribe documentos enteros a ciegas.
  Cada clave del navegador se copia en su propia transacción y **solo si el servidor dice que no existe**; si otro aparato
  la ha creado entretanto, la de la nube se queda. Se hace antes de arrancar el motor, para que su primera foto ya lo
  traiga. Una clave que no se puede copiar no frena a las demás, y la marca no se pone (la próxima vez, si `data-v1` ya
  llegó, se marca sin preguntar).
- **«Descargar mis datos»**: `data-v1` se lee del servidor como las claves de Cuerpo (transacción de solo lectura tras
  `esperarEnvio`), con la migración del motor (los ids que falten, los mismos que se ven) y sin `_sellos`. `datos.json` no
  cambia de forma: `datos` sigue siendo `data-v1` entero (`null` en una cuenta que nunca ha guardado nada, que no puede
  llegar a Ajustes), así que `VERSION_EXPORTACION` sigue en 2.
- **El tamaño de `_sellos`** (R2-S3 del diseño), medido con las operaciones de verdad: un año marcando las 4 comidas de
  todos los días y 3 pesadas a la semana deja 1616 sellos (1460 comidas y 156 pesadas), **~95 KB**, y un `data-v1` de
  **~273-293 KB** (según lleven o no cambios las comidas; las comidas hechas ocupan ~157-177 KB): el 26-28 % del tope de
  las reglas (1 048 000 caracteres).
  Con la poda de 400 días, los sellos se quedan en **~104 KB** pasado el primer año; lo que sigue creciendo son las comidas
  (~170-180 KB al año), como antes de R4. Proyección: ~491 KB a los 2 años y ~681 KB a los 3; el tope llegaría hacia los
  4,9 años (sin los sellos, hacia los 5,5). Cada envío y cada foto mueven el documento entero (~290 KB tras un año de
  uso). **Desde S5b ya no crece así**: las comidas y sus sellos van a un documento por mes (~20 KB el mes lleno) y en
  `data-v1` se quedan las pesadas y lo demás (el caso «Un año de uso con el motor» de `validacion/` mide los dos tamaños).
- **Lo que nota la persona** (para no tomarlo por un fallo al probar): lo que se cambia en un aparato aparece en el otro sin
  recargar, también el alta (si en uno se pulsa «Repetir el cuestionario», el otro pasa también al cuestionario, y vuelve
  a la app cuando se termina o se salta); sin conexión, la cabecera dice «Se guardará al volver la conexión» (antes,
  «Guardando…»); un alimento de serie borrado se queda borrado (antes volvía al recargar) y un ingrediente guardado sin
  alimento no se enlaza solo (antes, AUTO_LINK lo enlazaba al recargar). La pantalla de bienvenida de la primera vez
  (`HistoriaScreen`, que vigila `watchForFirstProfileCompletion` en `auth-bootstrap.jsx`) sale cuando la foto del
  servidor trae el alta terminada: ~1-2 s después de terminarla y, si se hizo sin conexión, al volver la red (antes salía
  al momento, con la escritura local). En la cabecera, «Guardado» solo sale en el aparato que ha enviado algo en esa
  visita: el que solo recibe los cambios del otro no enseña nada.

## Grupos del catálogo (diseño 14)

Cualquier cuenta puede tener grupos (`blocks[]`): el de platos cerrados (uno por cuenta) y los de proteína. Lo que ve la
persona y por qué los números del patrón semanal van en cada plato, en `menu.md` («Grupos del catálogo»); la regla
común, en `logica/grupos.js`; el diseño, en `local/auditoria-2026-11/14-grupos-del-catalogo.md`.

| Operación | Qué hace | Resultado |
|---|---|---|
| `crearBloque {bloque}` | Un grupo nuevo, **solo** de proteína (lanza con otra carpeta: el generador y las pantallas solo usan los de proteína y el de cerrados; uno de otra quedaría escondido) | `hecha` si el id ya está o un cambio más nuevo lo quitó |
| `crearPlatoCerrado {plato}` | Mete el plato en el grupo de cerrados de la cuenta (el primero, el que lee el generador); si no hay, lo crea antes (`b_cerrados`, 1 vez cada 2 semanas, con su sello). El grupo se elige **al aplicarse**, no en la pantalla | En orden: el plato ya está, o un cambio más nuevo lo quitó → `hecha`. Lanza si no es de la carpeta `cerrado` |
| `crearMiembro {miembro}` | Un plato nuevo de un grupo de proteína | En orden: el plato ya está → `hecha`; la operación no gana al sello del plato o de la lista (igual incluido) → `hecha`; el grupo no existe → **`descartada`** (aviso de D-R4-2). Lanza con un plato cerrado o de otra carpeta que su grupo |
| `editarGrupo {id, cambios, modo?, miembros?}` | `cambios`: `name` y `cicloFrecuencia`, con su sello. `modo` (`"semanal"` o `"veces"`): la decisión del modo, con el sello de `weeklyPattern`; «semanal» pone un patrón vacío si no tiene, «veces» lo quita. Lo que contiene el patrón no viaja nunca. `miembros`: `{ <id>: { peso?, vecesSemanas? } }`, cada campo con su sello; un plato que ya no está se salta | El grupo no existe → **`descartada`**; nada gana y faltaba algún plato → **`descartada`**; nada gana → `hecha` |
| `quitarBloque {id}` | El grupo **y todo plato con ese `blockId`** en ese momento (también si el grupo ya no está), con el sello del grupo y el de cada plato (en cada plato, el más nuevo entre el suyo y el que tuviera). Lanza con el de cerrados (no se borra) | Deja su sello aunque ya no esté |

- **El patrón es derivado.** `weeklyPattern` se rehace con los números de cada plato (`vecesSemanas`) en `aplicada`, por
  donde sale todo lo que cambia cualquier operación de `data-v1` (así ninguna se olvida: quitar o editar un plato, el
  cuestionario del alta…), y en la migración, que se aplica a cada foto. Rehacerlo no lleva sello: es una consecuencia,
  como desvincular un alimento borrado. Lo que se ve tampoco se vuelve a migrar tras cada operación (`vistaDe`), y por eso
  hace falta que lo hagan las operaciones. Solo se rehace un grupo que usa su patrón (`usaPatron`, `menu.md`).
- **El modo viaja aparte de los números** (`opGrupo` manda `modo` solo si la persona ha cambiado la opción y no es ya lo
  que se ve): si viajara el patrón entero, cambiar un número en un aparato que no ha visto que el otro pasó el grupo a «X
  veces» mandaría el patrón con hora más nueva y lo volvería a poner.
- **Con dos aparatos** (casos de `validacion/grupos-pruebas.js`): los dos guardan su primer plato cerrado sin conexión →
  un solo grupo con los dos; uno borra un grupo y el otro le añade un plato → descartado con aviso si llega después, o se
  va con el grupo si llega antes (nunca queda un plato con un `blockId` que no existe); uno borra y el otro edita el grupo
  → la edición, descartada con aviso; los dos añaden un plato al mismo grupo semanal → los dos, y el patrón cuadra; cada
  uno cambia los números de un plato → se quedan los dos, o el hecho más tarde si es el mismo; uno pasa el grupo a «X
  veces» y el otro cambia un número sin verlo → se queda en «X veces» con el número; una copia de antes quita los números
  de un plato (aunque se hubieran cambiado con el motor y tengan sello) → la foto siguiente los recompone.
- **Una respuesta perdida con el grupo borrado en medio**: la repetición de `crearMiembro` sale `hecha`, sin aviso, en los
  dos órdenes (el borrado hecho después pone en el plato su sello, más nuevo; el hecho antes deja el del plato, el más
  nuevo, que la repetición no supera). En el segundo, el plato se va con el grupo sin aviso (límite aceptado, `menu.md`).
- Ninguna operación de las de antes cambia de significado (S2a, S2b y esto salen en el mismo push).

## Claves con plantilla, `sinCargar`, `leer` y `directa` (S3a)

Lo que necesitan los meses del entreno (`entreno-AAAA-MM-v1`, un documento por mes) y, en S5, las comidas por meses. El
porqué de cada pieza, en el diseño de S3 (§2).

- **Escuchar y soltar.** Las claves fijas se escuchan siempre. Una de plantilla se escucha mientras alguien la usa
  (`const soltar = motor.usar(clave)`) o mientras la cola tiene una entrada suya pendiente o confirmada (si no, una
  confirmada de un mes que nadie mira no saldría nunca: sale al verse en una foto). Sin uso ni entradas, deja de escucharse
  y se olvida (quien estuviera suscrito recibe `undefined`): volver de segundo plano no vuelve a bajar los meses que se
  miraron una vez. **Para seguir viendo un mes, `usar` antes de `cargar`** (`const soltar = motor.usar(mes); await
  motor.cargar(mes); motor.suscribir(mes, fn)`, y `soltar()` al salir de la pantalla): `cargar` solo lo usa mientras espera
  su foto, así que un `cargar` a secas da el documento y lo suelta en ese momento (el diseño decía que `cargar` contaba un
  uso; así una carga de una vez no deja un mes escuchado para siempre). Al volver la conexión o la app, y tras «Eliminar
  cuenta» fallido, se vuelven a abrir todas las que tocan. **Una escucha que ha fallado y espera su reintento** (5, 15, 30 y
  60 s) no se reabre antes por llegar fotos de otras claves ni por hacer operaciones: solo con su temporizador o al volver la
  conexión o la app. Una de plantilla que existía y desaparece es una cuenta eliminada, como las fijas.
- **`sinCargar` y base provisional.** Terminar un entreno el día 1 sin conexión, con la app abierta desde el mes anterior:
  el mes nuevo no está cargado y no se puede cargar. Una operación declarada `sinCargar` (solo las que **crean** y que, sobre
  un documento que no existe, siempre se aplican: `terminarSesion`) se acepta igualmente: se guarda en la cola, el mes
  empieza a escucharse y, hasta su primera foto del servidor, es **provisional**: en lo que se ve cuenta como «no existe»,
  pero solo para las `sinCargar` (las demás entradas que lo tocan se saltan, y `hacer` de una que no es `sinCargar` sobre él
  lanza, como sobre una clave sin cargar). Sobre una clave provisional no se juzga nada: no se aparta ninguna entrada por lo
  que pase sobre ella y ninguna confirmada sale de la cola. `cargar` sigue esperando la foto de verdad.
- **Una confirmada espera a las fotos de lo que escribió.** Una transacción que escribe varias claves (terminar escribe el
  borrador, el mes y el índice) da fotos que llegan por separado. Una confirmada no sale de la cola hasta que **cada clave que
  escribió su transacción** (`escritas`, guardadas en la entrada al confirmarla) ha traído una foto desde que empezó a
  enviarse. Con una sola clave, es lo de siempre. Las confirmadas de antes de S3a no llevan `escritas` y salen como siempre.
  Lo que da esta regla es que la entrada se quede en la cola hasta la última de esas fotos (y, con ello, que se recupere a
  los 3 minutos si una copia de antes del motor pisa una de esas claves). **Lo que se ve lo protege otra cosa**: que la
  operación vuelva a poner al día todo lo suyo aunque una parte ya esté en la foto (como `terminarSesion` con el índice,
  abajo); si no, aplicarla sobre la foto que ya ha llegado daría «hecha» y lo que se ve de la otra clave volvería a lo de
  antes hasta su foto. Para que una clave escrita traiga siempre su foto, una transacción no escribe lo que, ya podado, queda
  igual que lo leído (si lo único que cambiaba era un sello que la poda se lleva, el documento no cambiaría y Firestore
  podría no mandar foto).
- **`motor.leer(claves)`**, para lo que solo pinta (la ficha de un ejercicio o Progreso leen todos los meses): las que se
  escuchan y tienen foto dan lo que se ve; una provisional da lo que se ve y va en `incompletas` (quien pinta avisa de que le
  puede faltar algo); las que se escuchan sin foto la esperan; las demás se leen del servidor en una sola transacción de solo
  lectura, con su migración, sin quedarse escuchando. No hace falta poner lo pendiente encima: una clave con entradas en la
  cola siempre se escucha. Falla como cualquier lectura.
- **`motor.directa(nombre, args)`**: hace ahora, en una transacción y **sin la cola**, una operación marcada `soloDirecta`
  (las que leen todos los meses del entreno: no caben en la cola, que tiene un presupuesto de ~1 MB, ni se pueden enseñar
  antes de hacerlas). Los mismos pasos que un envío (versión y pausa, migrar, aplicar, escribir solo lo que cambia, «la clave
  existía y ya no»), con un id y una `creada` del reloj del motor. Devuelve `{ resultado }`: «aplicada», «hecha», «descartada»
  o **«repetir»** (`repetir`: las claves que le faltaba leer; no ha escrito nada), un resultado que solo pueden dar las
  directas. No avisa por su cuenta: decide la pantalla. Lanza sin conexión, con la app bloqueada (también si lee una versión
  mayor: bloquea), con la cuenta eliminada, si el servidor la rechaza o si la operación lanza. `hacer` rechaza las directas y
  `directa`, las de la cola. Tras una respuesta perdida, el SDK puede dar un error aunque se haya escrito, y la persona la
  repetirá: con otro id y otra hora, puede dar «hecha» (importar lo ya importado) o «aplicada» (corregir o borrar otra vez:
  vuelve a ganar y escribe sellos nuevos, sin cambiar nada de lo que se ve). La pantalla trata las dos como hecho.

## Las operaciones del entreno (S3a)

En `logica/entreno-operaciones.js`, cada una con el porqué de sus reglas en su comentario. Las migraciones son las de siempre
(`migrarCatalogo`, `migrarBorrador`, `migrarMes`), salvo la del índice (`migrarIndiceMotor`), que solo completa la forma: la
de siempre pone `calculo` al de esta copia y completa `rutinas`, y con el motor (que la aplica a cada foto) se perdería la
señal de «hay que rehacer el índice» y una copia vieja bajaría el `calculo` de una más nueva (`hayQueRehacerIndice` dice si
hay que rehacerlo: sin `calculo` o menor, o sin `rutinas`; nunca uno mayor). El borrador tiene su propia poda: los cierres
(`cerrada.<id>`), que viajan en cada envío del entreno en curso, se quedan 60 días.

| Por la cola (`hacer`) | Qué hace |
|---|---|
| `crearRutina`, `editarRutina {id, cambios}`, `quitarRutina` · `crearPropio`, `editarPropio`, `archivarPropio` | Como el catálogo de `data-v1`: crear no hace nada si el id ya está; editar, solo lo cambiado, y descartada si ya no está; quitar deja su sello |
| `personalizar {id, cambios}`, `editarAjustes {cambios}`, `ponerAviso {cambios}` | Campo a campo con su sello; los avisos de grupos, grupo a grupo; crean lo que falte (son de la cuenta) |
| `ponerBorrador {sesion, reemplaza?}` | La sesión en curso, entera, si gana el sello `sesion` (se queda el último cambio); nada si esa sesión ya se cerró. Se compacta |
| `descartarBorrador {sesionId, hora}` | Cierra esa sesión (`cerrada.<id>`) y vacía el borrador solo si es ella |
| `terminarSesion {sesion, mes, defs, pesoCorporal}` | `sinCargar`. Mete la sesión en su mes (si se borró, no la vuelve a crear; si ya está, D4: se queda la de más series salvo que se haya corregido), pone al día el índice con la que queda en el mes (`anotarSesionMotor`: el máximo de `meses`, sin tocar `calculo` ni crear `rutinas`, y sin volver a contarla si ya estaba) y la cierra en el borrador. `mes` y `defs` (el tipo de cada ejercicio) se deciden al terminar |

| Directas (`directa`) | Qué hace (con el catálogo, el índice y todos los meses de `meses`, y el índice rehecho con todo lo leído) |
|---|---|
| `recalcularIndice` | Solo rehace el índice |
| `editarSesion {id, mes, cambios, series, quitarSeries}` | Corregir un entreno pasado: solo lo cambiado, con su sello; descartada si ya no está |
| `quitarSesion {id, mes}` | Borrarlo, dejando su sello |
| `importar {lote, app, fecha, propios, porMes}` | Los propios, el registro de la importación (una vez) y las sesiones por id |
| `deshacerImportacion {lote}` | Quita las sesiones del lote, archiva sus propios y quita el registro |

Todas las directas dan «repetir» si el índice del servidor tiene un mes que no han leído: un índice rehecho no pierde un mes.

## El entreno en el motor (S3b)

Lo que ve la persona y las reglas del área, en `entreno.md` («Reglas de guardado»). Por dentro:

- **`useEntreno`** (`ui/estado/entreno.js`) carga el catálogo, el índice y el borrador con `motor.cargar` y los escucha con
  `motor.suscribir`, como `useDatos`. Se fueron la subida del borrador con su temporizador (y las comprobaciones de S0b),
  `procesarCola`, `guardarIndice`, el guardado del catálogo con retardo y las copias en `localStorage`.
- **Qué operación manda cada pantalla** lo decide `entreno-operaciones.js` («Lo que manda cada pantalla»), con sus casos, y
  el hook solo la hace: `opPonerBorrador` (la sesión entera con la hora de ahora, solo si cambia algo más que
  `actualizado`; `reemplaza` al empezar otra), `opGuardarRutina` y `opEditarPropio` (con la copia de cuando se abrió el
  editor: crear, o editar lo cambiado desde ella que no sea ya lo que se ve; `actualizado` de una rutina no cuenta como
  cambio), `opPersonalizar`, `opAjustes` y `opAviso` (lo tocado que no es ya así; los grupos, uno a uno) y
  `argsEditarSesion` (corregir un entreno pasado: los campos de la sesión y cada serie por su id, desde la copia de cuando
  se empezó a corregir). Terminar y descartar, tal cual (`terminarSesion` con su `mes` y sus `defs`, decididos al terminar).
- **Los meses**, de dos maneras (diseño §5): `usarMes(mes)` los usa mientras una pantalla los enseña (`motor.usar` antes de
  `motor.cargar`, que si no los soltaría al momento; devuelve `{ soltar, cargado }`), y el hook sostiene el mes actual (se
  recalcula al volver a la app y al terminar) y el de la sesión en curso; `leerMeses(lista)` los lee una vez con
  `motor.leer`, sin quedarse escuchando (los que otra pantalla ya escucha enteros no se piden: se apunta como leído lo que se
  ve de ellos; `entreno.md`, «Los meses»), y se queda con lo último leído de cada uno (si una lectura falla, no lo vacía; un
  mes que llega incompleto, provisional, no sustituye al que ya se había leído entero). Al soltar un mes que también se
  había leído, se queda lo último que se escuchó, si llegó a tener la foto del servidor (si no, era provisional y se queda
  lo leído). `meses` junta los dos.
- **Las directas** (`corregir`, `borrar`, `importar`, `deshacer`, `recalcular`) van con la lista de meses del índice que se
  ve, el actual y los suyos; con «repetir», se repiten con los que faltaban (hasta dos veces; si no, fallan como sin
  conexión). Tras una que escribe, la pantalla espera la foto de lo que enseña (el mes al corregir o borrar, el índice al
  importar, deshacer o recalcular), 4 s como mucho, para no enseñar un momento lo de antes. Una corrección descartada (la
  sesión ya no está) saca el aviso de D-R4-2.
- **Una vez por visita, al cargar**: el paso de las copias viejas del aparato (abajo) y la comprobación del índice
  (`hayQueRehacerIndice`, o el número de sesiones del mes actual y del anterior, leídos con `motor.leer`), con el índice que
  se ve en el motor.
- **Lo pendiente** (`entreno.cola`): las `terminarSesion` de la cola del motor que aún no están confirmadas. Lo usan el
  detalle del historial (no deja corregir lo que aún no ha subido), `sesionesDeMes` y la exportación. Los avisos de
  actividad y de grupos y la vista del gimnasio ya no la suman: el índice que se ve ya la cuenta. `entreno.nube` es
  «pendiente» si hay cambios del entreno esperando sin conexión o que no van a salir (solo en la memoria de la pestaña
  cuentan los del entreno, no los de otras áreas).
- **M2 (D2) y D9**, en el hook: si el entreno en curso pasa a ser otro que no se empezó aquí, o deja de haberlo, la capa se
  cierra (`iniciadasAqui`); el pitido del final del descanso solo suena si ese descanso se empezó aquí (`descansoDeAqui`,
  en memoria).
- **El paso de las copias viejas** (diseño §5.1): `opsDeLasCopiasViejas` decide las operaciones (cada entreno de la cola
  vieja, un `terminarSesion`; el borrador viejo, como `decidirBorradorAlCargar`) y `hacerLasCopiasViejas` las hace en el
  motor, **todas aunque alguna falle**. Una sesión cuyo mes el motor no lleva (un inicio ilegible, o un año fuera de
  1970-2099: una copia de antes de que «Terminar» limitara el año) no tiene operación. Cuando, en una notificación del
  estado del motor, ninguna de las que han entrado está en `soloEnMemoria` (o ya salieron, o un cambio posterior las
  compactó), se quita de las copias viejas lo que ha pasado (`colaViejaQueQueda`, con la cola tal como está entonces; el
  borrador, si su operación salió bien y nadie lo ha cambiado); si no ha entrado ninguna, al momento. Lo que no ha pasado
  se queda para la siguiente carga. Repetir el paso no hace daño: las operaciones son idempotentes.
- **Cerrar sesión**: lo pendiente del entreno va en la cola del motor, así que la confirmación lo cuenta y deja esperar, como
  lo demás. Las copias viejas que no están en la cola del motor (`copiasViejasSinPasar`: una por entreno de la cola vieja
  cuyo `terminarSesion` no está en ella, y el borrador viejo solo si trae una sesión y su `ponerBorrador` no está) cuentan
  entre lo que no saldrá, también sin motor, y `signOutUser` las borra (`borrarCopiasViejasDelEntreno`,
  `auth-bootstrap.jsx`). Lo que ya está en la cola del motor no se cuenta otra vez: si no, mientras esa operación está solo
  en la memoria de la pestaña se contaría dos veces, y «Esperar» dejaría de esperar sin cerrar la sesión.
- **«Descargar mis datos»** (`leerEntrenoDelServidor`, `ui/ajustes/exportar.js`): tras `esperarEnvio`, una transacción de
  solo lectura con el catálogo, el borrador, el índice y los meses que dice ese mismo índice (más el actual y los de los
  entrenos que no van a salir); si el índice trae un mes que no se ha leído, se repite con él. Cada clave con la migración
  del motor (los meses, con su clave). Los entrenos terminados que no van a salir (en `sinGuardar`) van en `sesiones` y sus
  ids en `pendientesDeSubir` (lo que significaba con la cola de antes); además salen en `cambiosSinGuardar`. Las copias
  viejas que no están en la cola del motor (`copiasViejasSinPasar`) salen en `cambiosSinGuardar` con el motivo
  `copiaVieja`, sin `id` ni `hechoEn` (y no en `sesiones`: su fecha puede ser imposible). `enCurso` es la sesión del
  borrador, salvo que ya esté en su mes. `datos.json` no cambia de forma (`VERSION_EXPORTACION` sigue en 2).
- **El texto de privacidad** (D6, `privacidad.datosDispositivo`, 5 idiomas): ya no dice «una copia del entreno en curso»
  (no hay copia aparte: lo que no ha llegado a la cuenta espera con los demás cambios). Pablo decidió que no hace falta
  volver a firmar (guarda menos que antes).

## Los menús en el motor (S4a)

Lo que ve la persona y las reglas del área, en `menu.md` («Con el motor de sincronización»). Por dentro:

- **Las cuatro claves siguen siendo listas sueltas** (no se escribe el sobre de R13). Las marcas van **dentro de cada hueco**,
  que las copias de antes conservan (`updateMeal` copia el hueco entero): `_g`, el sello de la operación que puso ese menú
  (igual en todos los huecos: el sello del menú es el mayor), y `_t`, un sello por ración (`{ protein: sello, "*": sello }`).
  Los huecos del historial no llevan marcas: se guardan como se generaron. Cada entrada puede llevar la fecha del menú, `inicio`, y su
  sello, `_i`. `selloMaximo` del menú mira `_g` y `_t`; el del historial, `_i`. La migración es determinista (un hueco sin id recibiría uno derivado de su posición y de los campos del
  generador, nunca de las raciones ni de las marcas) y `siIlegible` da una lista vacía.

| Operación | Claves | Qué hace |
|---|---|---|
| `generarMenu {menu, entrada: {id, generatedAt, slots, inicio?}}` | menú, historial, `data-v1` | Repetida (el `_g` del menú es el suyo) → hecha, salvo que lo que se ve aún no tenga su lista: entonces la vuelve a poner (las fotos del menú y de `data-v1` llegan por separado, y si no, la lista que se ve volvería un instante a la de antes). Más vieja que el menú → hecha (**sin entrar en el historial**). Si gana: pone el menú con su `_g`, la entrada la primera del historial (si no estaba; recortado a 8) y reinicia la lista de la compra de `data-v1` (`reiniciarListaEnDatos`: la lógica de `reiniciarLista`, si gana al sello de la lista) |
| `deshacerMenu {menu, idEntrada, idAnterior}` | menú, historial, `data-v1` | En orden: repetida → hecha (con la lista, como al generar); más vieja que el menú → hecha; `idEntrada` ya no está en el historial → hecha (ya deshecho, sin aviso); el menú actual ya no es `idEntrada` → descartada (aviso); `idAnterior` no está → descartada. Si no: quita `idEntrada`, pone los huecos de `idAnterior` con su `_g` (sin `_t`) y reinicia la lista |
| `editarHueco {menu, slotId, raciones: {clave: valor \| null}, todas?}` | menú | Más vieja que el menú → hecha (exista o no el hueco). Hueco que no está → descartada (aviso). Cada ración, si gana a su sello y al de `*`; `todas` quita las que tengan un sello más viejo y sella `*`. Se compacta por ración |
| `ponerInicioMenu {menu, idEntrada, inicio}` | menú (solo lo lee), historial | Qué lunes empieza ese menú (`menu.md`, «La fecha del menú»). Si gana al `_i` de su entrada, pone `inicio` y `_i`; si no, hecha. Si la entrada ya no está: más vieja que el menú puesto → hecha (se deshizo después, o es una confirmada que se vuelve a aplicar); más nueva → descartada (aviso). Un `inicio` que no sea un lunes lanza. Se compacta por entrada |

- **Por qué una `generarMenu` que pierde no entra en el historial** (diseño de S4, §2): si entrara, una `generarMenu` ya
  **confirmada** aplicada sobre una foto en la que ese menú ya se ha deshecho lo volvería a meter («cambia algo»), no saldría
  nunca de la cola y a los 3 minutos lo volvería a escribir en el servidor. Un historial en lista suelta no puede guardar
  «esta entrada se quitó». Con la regla, la marca del menú basta (caso «La confirmada de un menú ya deshecho…»).
- **`useMenu`** (`ui/estado/menu.js`) carga el menú y su historial con `motor.cargar`, los escucha con `motor.suscribir` y
  manda `opGenerar`, `opDeshacer`, `opHueco`, `opInicio` y `opRepetir` con lo que se ve **en ese momento** (el menú se genera tras la espera de C11
  con `datos.actual()` y el historial del motor). Se fueron `window.storage.set`, `leidoBien` y el guardado con retardo de
  las raciones. `puedeDeshacer` dice si hay a dónde volver. Lo que llega está congelado (se ha comprobado que las pantallas
  y la lógica que reciben el menú y el historial no los cambian en el sitio).
- **«Descargar mis datos»**: los menús y sus historiales se leen del servidor con `data-v1` y Cuerpo, en la misma
  transacción; `leerClavesDelServidor` lee con `leerDocumento`, así que un menú dañado sale como `null` (y un historial
  dañado como `[]`), como lo daban los hooks, en vez de hacer fallar la descarga. `datos.json` no cambia de forma.
- **La cabecera** dice ya lo de los menús (generar sin conexión: «Se guardará al volver la conexión»).

## La despensa en el motor (S4b)

Lo que ve la persona y las reglas del área, en `despensa.md` («Con el motor de sincronización»). Por dentro (cada operación,
con el porqué de sus reglas en su comentario de `logica/despensa-operaciones.js`):

- **Recuentos y movimientos** (diseño de S4, §4.2): un recuento (lo escrito en el campo) sella `items.<id>.gramos` y
  `recuento.<foodId>`; un movimiento se apunta en `_aplicadas` (`[opId, sello, itemId, gramos movidos]`, los últimos 300,
  recortados **por número**, no por edad: un movimiento que llega con días de retraso se borraría al escribirse y su
  repetición volvería a sumar). Un movimiento anterior al recuento no se aplica (descontar y devolver, por alimento; lo
  demás, por entrada); un recuento que gana pone su valor más los movimientos de esa entrada posteriores a él; lo que
  deshace algo usa la hora de lo deshecho (`_t` del consumo o de la compra) y su fila lleva esa hora; crear una entrada no
  es un recuento. Comparaciones con el sello efectivo (tope de 24 h). `selloMaximo` mira también `_aplicadas`.
- **Sellos**: `menuConfirmadoId`, `compras` y `compras.<fila>`, `items.<id>` (existe), `items.<id>.gramos`, `.tengo`,
  `.zona`, `recuento.<foodId>`, `limpieza.<id>` y `limpieza.<id>.comprado`. `consumos` no lleva sello propio: lo decide la
  marca de la comida en `data-v1`.

| Operación | Qué hace |
|---|---|
| `anadirArticulo {foodId, zona, conCantidad, gramos \| tengo, idNuevo, fecha}` | Se suma (movimiento) a la entrada de ese alimento en esa zona si la hay al aplicarse; si no, crea `idNuevo` |
| `editarArticulo {id, cambios: {gramos?, tengo?, zona?}, fecha}` | `gramos` es un recuento; `tengo` y `zona`, «pon». Al cambiar a una zona donde ya está ese alimento, se juntan. Entrada que no está: descartada, salvo que la quitara esta misma operación (respuesta perdida al juntar: hecha) |
| `moverArticulo {id, gramos, fecha}` | Los botones de la ficha: un movimiento |
| `quitarArticulo {id, fecha}` | Quita la entrada (deja su sello) y, si tenía gramos, sella el recuento del alimento |
| `confirmarMenu {menuId, slotIds, hoy, fecha}` · `quitarConfirmacion {fecha}` | Como `confirmarMenu` y `quitarConfirmacion` de `logica/despensa.js`; confirmar el confirmado solo sella |
| `comprar {fila, zona, confirmado, fecha}` · `desComprar {key, confirmado, fecha}` | Tachar (el stock entra siempre; la fila, solo si la lista sigue siendo esa) y destachar (con otra lista, hecha sin sellar) |
| `anadirLimpieza`, `ponerLimpieza`, `quitarLimpieza`, `quitarLimpiezaComprada {ids}` | La lista de limpieza, por id; tachar es «pon» |
| `ponerComidaConDespensa {fecha, tipo, registro, descuento, desde}` · `quitarComidaConDespensa {fecha, tipo}` | `data-v1` y despensa: la lógica de `ponerComida`/`quitarComida` y, solo si se aplica, descontar o devolver; o si es repetida (la marca ya es suya) dentro de la hora siguiente y la despensa que se ve aún no tiene sus movimientos (así no vuelve atrás un instante; fuera de esa hora, nunca: las filas de `_aplicadas` se podan y se descontaría dos veces) |
| `quitarAlimentoConDespensa {id}` | `data-v1` y despensa: `quitarAlimento` y, si se aplica, sus entradas, su fila de la compra y sus líneas de consumos |
| `quitarAlimentoDePlatos {id, por, kcal?}` | La anterior y la composición de los platos que lo llevan **en ese momento**: `por` null, se quita (salvo que sea lo único del plato); con el id de otro, se cambia por él con las mismas kcal. Sin sello en los platos: es una consecuencia, y un cambio del plato hecho en otro aparato no se pierde (si llega después del borrado con el alimento aún puesto, manda, aunque se hiciera antes: el plato queda marcado; igual si el otro aparato borra el sustituto sin haber visto el cambio). Si ya lo había borrado otro aparato, los platos se arreglan igual, y por eso lleva sus `kcal`. Descartada si el otro alimento ya no existe |

- **`useDespensa`** carga y escucha por el motor y manda las `op…`; ya no guarda nada entero ni pone `actualizado` (lo pone
  cada operación con su día). No enseña las entradas de un alimento que ya no está en el catálogo. `marcarComida` (que
  llama el detalle de una comida) sustituye a las dos llamadas de antes.
- **«Descargar mis datos»** lee la despensa del servidor con lo demás (`leerClavesDelServidor`); sin despensa, sale una
  vacía, como antes (`despensaParaExportar`). Ya no recibe ningún hook.
- **La cabecera** dice ya lo de todo lo que se guarda en la cuenta.

## Las comidas por meses (S5a)

Las comidas hechas (`data-v1.comidasCompletadas`, con sus sellos `comidas.<fecha>.<tipo>`) son lo que más pesa de `data-v1`
(arriba, «El tamaño de `_sellos`»). S5 las lleva a un documento por mes, `rueda-de-platos:comidas-AAAA-MM-v1`, con **la misma
forma de dentro y la misma ruta de los sellos**, y sube `data-v1` a la versión 2 (diseño 17, `local/auditoria-2026-11/`). S5a
dejó escrita la lógica en `logica/comidas-meses.js`, con sus casos, sin conectarla; S5b la conectó (abajo, «Las comidas por
meses en la app (S5b)»). Lo que hay:

- **La clave del mes**: `claveMesComidas(mes)`, con plantilla (`PATRON_MES_COMIDAS`, de 1970 a 2099, con su prefijo propio: no se
  solapa con los meses del entreno) y su migración (`migrarMesComidas`: completa `version`, `mes` y `comidasCompletadas`, pasa los
  `true` a `{ hecha: true }`, conserva lo que no conoce; con una versión mayor lanza, y algo que no es un documento es ilegible,
  nunca un mes vacío). `VERSIONES.comidasMes` y su forma en `versionConocida` (`logica/versiones.js`); su patrón, en
  `firestore.rules` (con sus pruebas: **hay que publicar esas reglas antes de subir S5b**).
- **`mesDeFechaComida(fecha)`**, la única regla de «esta fecha tiene mes»: un día que existe (no solo con la forma: «2026-02-30»
  no), con un año del rango. La usan todas las piezas que lo deciden.
- **Las operaciones de comidas**, con los mismos nombres de siempre (`ponerComida`, `quitarComida`; las de la despensa usan
  `marcarEnSuSitio` y `quitarEnSuSitio`). Claves: `data-v1` **siempre** y el mes de la fecha (`sinCargar` por el mes). **Escriben
  donde toque según la versión del `data-v1` que leen**: con la 1, en el legado, exactamente con la lógica de siempre (la de
  `OPERACIONES_COMIDAS` de `datos-operaciones.js`); con la 2, en el mes, poniendo el mes dentro de `comidasDesde`/`comidasHasta`.
  Tienen que ganar al sello de la ruta en los dos sitios. Así, hasta la mudanza, todo funciona como en S4b (ronda 1 de la revisión
  del diseño, M2: una copia sin S5 que marca sin conexión compara con los mismos sellos, y la despensa no puede quedar descontada
  con la comida desmarcada).
- **Juntar los dos sitios** (`fusionarComidas`): por cada ruta, vale la fuente con el sello efectivo más nuevo (el criterio de
  `gana`); sin entrada es un «quitar»; en un empate, la última fuente que la tiene (los meses van al final). `juntarLegado` es el
  «legado de la visita» que guardará `useDatos`: se junta, nunca se sustituye, y no recoge lo pendiente de la cola.
- **La mudanza** (`pasarComidasAMeses {meses}`, directa): lleva el legado a sus meses **juntando** por sello efectivo (los
  sellos se copian tal cual). En un empate sin sello efectivo, el mes recibe la comida si no la tiene, y un «quitar» si no tiene
  nada en esa ruta (si no, un «quitar» con un sello de más de 24 h por delante desaparecería de los dos sitios). Quita los días
  vacíos, deja en `data-v1` lo que no tiene mes y lo pone en la versión 2 con `comidasDesde` y `comidasHasta`. Pide «repetir» si el
  legado del servidor tiene un mes que no ha leído. Antes de escribir, **dos redes**: que lo que se ve no cambia
  (`mismasComidasVistas`) y que cada sello de comida de `data-v1` llega a su mes igual o superado (`sellosLlevados`: un «quitar»
  que se quedara por el camino no cambiaría lo que se ve, pero dejaría volver esa comida). Si alguna falla, lanza y no escribe
  nada.
- **Qué meses leer**: `mesesParaExportar` (de `min(comidasDesde, "2026-11")` al mayor de hoy y `comidasHasta`: el suelo cubre una
  reescritura a ciegas que borre `comidasDesde`), `mesesParaVentana` (los informes de Cuerpo: de un día a hoy, sin futuros) y
  `comidasAntesDe`. Y `datosConComidas`, `data-v1` con las comidas de los dos sitios dentro, para la descarga.

`datos-operaciones.js` exporta `OPERACIONES_COMIDAS` (sin cambiarlas): es lo que usa este módulo con la versión 1.

## Las comidas por meses en la app (S5b)

S5b conecta lo de S5a. Desde entonces **`data-v1` está en la versión 2** y las comidas hechas viven en
`comidas-AAAA-MM-v1`; para las pantallas y la lógica que las leen no cambia nada, porque `data.comidasCompletadas` sigue ahí
(juntado). Lo que hay:

- **La versión 2** (`VERSIONES.datos`, la primera versión que se sube de verdad; R12 lleva en producción desde el 18-nov, más
  de la semana que pide `datos.md`, «Subir una versión»). Las copias de la app de antes la ven y se bloquean («Actualiza
  FoodDraft»): sin eso seguirían escribiendo las comidas en el legado mientras las demás escriben en los meses, y no verían las
  de los meses (§8 del diseño). **`migrateData` acepta la 1 y la 2 y nunca la sube** (la sube solo la mudanza; `initialData`
  nace en la 2, sin `comidasCompletadas`). Es la protección de la que depende todo lo de antes de la mudanza (§3.2 del diseño): si
  la subiera, la primera operación de `data-v1` (un perfil, una pesada) lo guardaría en la 2 con el legado aún dentro; las copias
  sin S5 se bloquearían antes de mudar nada, y las de S5 empezarían a escribir en los meses mientras otra copia de antes escribe
  en el legado, que es justo lo que §4.4 impide (la despensa descontada con la comida desmarcada). Con la 2 no crea
  `comidasCompletadas` vacío. `revisarLectura` y `protegerVersiones` aceptan una `versionConocida` de fuera, para que
  `validacion/` haga de copia vieja.
- **En el registro** (`logica/sincro-registro.js`): el área `comidas`, sin claves fijas, con `PATRONES_COMIDAS` y
  `OPERACIONES_COMIDAS_MESES`. `ponerComida` y `quitarComida` son ya las de `comidas-meses.js` (`OPERACIONES_DATOS` no las lleva).
  Las dos de la despensa que marcan una comida (`ponerComidaConDespensa`, `quitarComidaConDespensa`) tocan tres claves
  (`data-v1`, el mes y la despensa), con `sinCargar` por el mes, y usan `marcarEnSuSitio`/`quitarEnSuSitio`; la comida repetida
  de la hora siguiente (S4b) se reconoce con `esSuMarcaComida`, en cualquiera de los dos sitios. Una entrada de la cola de antes de
  S5b (con el mismo nombre y sin el mes en sus claves) se aplica igual: las claves las decide la operación con sus argumentos.
- **`useDatos`** (`ui/estado/datos.js`): `data` es `data-v1` con las comidas **del legado, del legado de la visita y de los meses
  que se tienen**, juntas por sello (`datosConComidas`; igual objeto si no cambia nada). Los meses que se tienen:
  - el **actual y el anterior**, sostenidos toda la visita (escuchados). Se recalculan al volver a la app y al hacer algo (la PWA
    dura días abierta y cambia de mes). **La carga espera también su primera foto**: si no se pueden leer, falla como lo demás
    («Reintentar»);
  - los que usa una pantalla mientras está montada (`useMesesDeComidas`, `ui/comun/meses-comidas.js`, sobre
    `usarMesDeComidas`): el Menú completo, del mes en que se generó el menú al de hoy (`mesesDelMenu`; **como mucho 12**, un tope
    que no está en el diseño: son meses escuchados mientras el Menú está abierto, y `menu.md` dice lo que cuesta), y el Resumen
    mensual, el mes elegido. Se escuchan mientras tanto;
  - los **leídos una vez** (`leerMesesDeComidas`, con `motor.leer`): los informes y el constructor de Cuerpo. Uno incompleto (con
    algo de la cola y sin foto del servidor) no se guarda y cuenta como no leído. Lo escuchado tapa lo leído, y lo leído se
    olvida cuando `data-v1` cambia de versión (la mudanza, aquí o en otro aparato).
  `estadoMeses[mes]` dice si un mes está «listo» (con foto del servidor o leído entero), «cargando» o con «error»; un mes que
  falló se vuelve a pedir al volver la conexión o la app, cuando llega algo suyo y, mientras se use y si el fallo fue por no
  tener conexión, solo, con una espera creciente (2, 5, 15 y 30 s, y luego cada 30 s). Esto último hace falta para un mes
  «provisional» (con una marca hecha sin conexión): al llegar su foto del servidor no cambia de valor, así que la suscripción no
  avisa, y el evento `online` llega antes que esa foto (revisión del código de S5b, ronda 1, M1). Con un fallo de verdad de la
  escucha (permisos, App Check, cuota…) no: el motor ya la reintenta a su ritmo, y adelantarse la reabriría antes de tiempo
  (ronda 2, N1). El legado de la visita (`juntarLegado`) vive
  en el hook y no recoge lo que la cola aún no ha confirmado (`sellosSinConfirmar`): así no se ven un instante las comidas vacías
  durante la mudanza, cuyas fotos llegan por separado.
- **La mudanza** se hace sola. `useDatos` lanza `pasarComidasAMeses` (directa) con los meses del legado cuando se cumple todo esto:
  - `data-v1` tiene legado que mudar o sigue en la 1 (`hayLegadoQueMudar`);
  - hay conexión, según el navegador y según el motor;
  - el motor no está bloqueado, cerrado ni con la cuenta eliminada (si no, la directa lanzaría y gastaría un intento).

  Se mira con cada foto de `data-v1` desde que se escucha, también antes de tener los dos meses sostenidos o si su carga ha
  fallado («Reintentar»): no los necesita, porque lee del servidor. Se mira también al volver la conexión o la app y con cada
  cambio del estado del motor: la primera foto de una clave que llega de la caché marca un instante «sin conexión» aunque haya
  red.

  Con «repetir», otra vez con los meses que faltaban (hasta 3 veces en total); si aún pide más, cuenta como un intento fallido.
  Si falla, se reintenta, como mucho 3 veces por visita. Tras una que sale bien, 10 s de pausa (para no relanzarla con la foto
  vieja). Mientras no se hace, todo sigue como antes, en el legado. La persona no nota nada. Una cuenta nueva no la necesita.
- **Las pantallas**:
  - **Menú completo**: «Completada hoy» y «Hecha» salen de `data.comidasCompletadas`, con los meses del menú en uso;
  - **Informes → Nutrición** (`ui/informes/nutricion.jsx`): hasta tener la foto del mes elegido dice «Cargando…»; si no se puede
    leer, `cuerpo.resumen.mesSinLeer` (5 idiomas, D3) en vez de un 0 inventado. El recuadro de las comidas y la gráfica salen solo
    con el mes listo;
  - **informes y constructor** (`useSerieCuerpo`, `ui/cuerpo/graficas.jsx`): con premium, leen una vez los meses de la ventana de
    la serie (`mesesParaVentana`, desde `primerDiaPosible`, el mismo primer día que usa `construirSerie`: hasta 26 meses). Sin
    premium no leen nada: la pantalla es el aviso de premium. La lectura se repite al entrar, si llega premium y si cambia
    `comidasDesde`, nunca con cada foto (serían hasta 26 lecturas por foto). Si falta alguno, el aviso general
    `cuerpo.mesesSinLeer` (D3). Con un reloj fuera de 1970-2099, la ventana no tiene meses válidos y sale el mismo aviso. `comidasAntes` (`comidasAntesDe`): con comidas de antes de la ventana, la serie
    empieza en su primer día posible, como antes con todas las comidas en `data-v1`;
  - no hay más lectores en la interfaz (inventario en §1 del diseño; el panel del día, `DayStatsPanel`, va dentro del Menú
    completo). Las operaciones que marcan una comida la leen dentro del motor, con el mes de su fecha entre sus claves. **Quien
    lea comidas de otros meses tiene que pedirlos** (`useMesesDeComidas` o `leerMesesDeComidas`): `data.comidasCompletadas` solo
    trae los que se tienen.
- **«Descargar mis datos»** (`leerDatosDelServidor`, `ui/ajustes/exportar.js`): `data-v1` y sus meses (`mesesParaExportar`,
  más los de los cambios sin guardar) en **una transacción de solo lectura**; si el `data-v1` del servidor pide meses que no se
  han leído (la mudanza en otro aparato justo entonces), se repite, hasta 3 veces. `datos.json` no cambia de forma (D4):
  `datos.comidasCompletadas` lleva todas las comidas, juntas, y `VERSION_EXPORTACION` sigue en 2. `datos.version` dirá 2.
- **Reglas**: el patrón de los meses entró en `firestore.rules` con S5a. **Hay que publicarlas antes de subir la app** (en `dev`
  antes de probar en `localhost`, en `prod` antes del push): sin ellas, la mudanza falla y las comidas siguen en el legado (no se
  pierde nada, pero no se mudan).
- **Probar en `localhost`** deja la cuenta de pruebas en la versión 2: una rama sin S5b se bloquea ahí («Actualiza FoodDraft»).
  Para volver, se restaura `data-v1` tal como estaba (decisión D6 del diseño; `datos.md`, «Subir una versión», 7).
- **Límites**:
  - una copia de antes de S5b que siga abierta en otro aparato se bloquea al ver la 2; lo que tenga en su cola sale cuando se
    actualiza (la cola se queda en el aparato y las operaciones tienen el mismo nombre);
  - Firestore puede saltarse fotos intermedias: un cambio del legado que solo existió entre dos fotos no vistas no entra en el
    legado de la visita, pero sí en la mudanza, que lee del servidor (nota 3 de la revisión del código de S5a);
  - coste: abrir la app lee dos documentos más (los dos meses sostenidos) y entrar en los informes, hasta 26 meses pequeños (una
    lectura cada uno); a cambio, cada cambio de `data-v1` mueve un documento de decenas de KB y no de cientos;
  - el día 1 con la app abierta, el mes nuevo se sostiene al volver a la app o al hacer algo; marcar una comida ese día no
    espera a leerlo (`sinCargar`).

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
- **Una foto de la caché no siempre es «sin conexión» de verdad.** Con caché en memoria, el SDK de Firestore (12.17.1 y 12.19.0) solo
  da a una escucha nueva una foto de la caché si la caché ya tiene algo de ella o si se ha declarado fuera de línea
  («Offline»). Eso pasa en dos casos:
  - **al volver a entrar en la misma página** (cerrar sesión y entrar otra vez sin recargar), **siempre**, aunque haya red:
    la caché en memoria aún tiene lo de la sesión anterior. La primera vuelta de la carga falla entera y la siguiente ya
    tiene las fotos del servidor (los meses de comidas, una más: se piden cuando ha cargado `data-v1`);
  - **si se declara fuera de línea**, en cuanto falla **un** intento de abrir su conexión de escucha mientras aún no la tiene
    establecida (al arrancar, o al reabrirla tras un cambio del token de la sesión o de App Check: los dos la reinician), o si
    el servidor tarda más de 10 s en contestar. Entonces todas las escuchas que esperan su primera foto reciben una vacía de
    la caché, y vuelve a intentar conectar solo: enseguida y, si falla, al cabo de ~1, 1,5, 2,25 s… (±50 % al azar).

  Al iniciar sesión, eso enseñaba «Reintentar» aunque todo llegaba enseguida. El motor no cambia (no da la carga por buena
  sin la foto del servidor): `useCargaInicial` reintenta sola lo que falló, al cabo de 1, 2 y 4 s, si todo es «sin
  conexión» y el navegador dice que hay red, y lo mismo la lectura de las firmas de «Antes de empezar»
  (`esperaAntesDeReintentarCarga` y `cargarConReintentos`, `logica/sincro-cola.js`). Al volver a entrar en la misma página,
  eso son unos 3 s de «Cargando…».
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
  - **En una foto, «existía» es lo que ha enseñado otra foto** (`existioEnFoto`), no lo que sabe una transacción. Las
    fotos de una escucha llegan en orden, pero la primera la toma el servidor al abrir la escucha, y la escucha y las
    transacciones van por conexiones distintas: al abrir una pestaña con un cambio pendiente de una clave que aún no
    existe (marcar la primera comida del mes sin conexión, cerrar la pestaña y abrir otra), el envío de la apertura crea
    la clave y esa primera foto, de antes, puede llegar después con «no existe». Antes se tomaba por una cuenta eliminada
    («Los datos de esta cuenta ya no están en el servidor» hasta recargar); lo encontró la prueba automática de la prueba
    3 de S5 (`pruebas-automaticas.md`, «Las pruebas de la app»). Ahora la base queda vacía, lo confirmado se sigue viendo
    encima y la foto siguiente lo trae.
  - **En una transacción, cuenta todo** (`existio`: fotos, transacciones y lecturas): lee lo de ahora, así que si no
    encuentra una clave que esta pestaña ya sabía que existía, es que se ha borrado.

## Versiones (R12)

- La transacción lee justo antes de escribir y `protegerVersiones` mira la versión en cada intento: una mayor bloquea la
  app (`ActualizaApp`) sin escribir nada.
- La escucha mira cada foto: una versión mayor bloquea en ese momento, antes de escribir nada. Para las claves del motor
  se cierra así el hueco de «Lo que no cubre» de `datos.md`.
- Una operación que esta copia no conoce (la dejó una más nueva y se volvió atrás, o la creó otra pestaña ya
  actualizada) no se aplica ni se envía, pero sigue en la cola: no bloquea. Por eso S1-S4 se pueden deshacer volviendo al
  código anterior; las que no conocía salen al volver a actualizar.
- **Deshacer S2 en producción** (volver a una copia sin `data-v1` en el motor) se puede, pero tiene dos efectos:
  - la migración de esa copia no conoce `decidido` ni `vaPorElMotor`: al abrir vuelve a poner los alimentos de serie
    borrados con el motor y vuelve a enlazar con AUTO_LINK; como la migración «ha cambiado algo», lo guarda al abrir
    (`data-v1` entero, con el `set` de antes);
  - las operaciones de `data-v1` que queden en la cola son desconocidas para esa copia: no se ven y la cabecera dice
    «Sin guardar» hasta volver a actualizar. Entonces salen con su hora de cuando se hicieron, y como lo que guardó la
    copia vieja no lleva sellos, pueden deshacer lo que se cambió entretanto en esos mismos datos.

  Si hubiera que deshacerlo, mejor arreglarlo hacia delante; y si no, recargar después todos los aparatos.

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
  la persona»); desde aquí tiene que poder cerrarse siempre, también desde «Actualiza FoodDraft». Desde que empieza hasta
  que la sesión se cierra de verdad (hasta 3 s, por el buzón de avisos), `window.arrancarMotor` no arranca ningún motor
  (`cerrandoSesion`): un reintento de la carga, solo o pulsado, ya no vuelve a abrir la cuenta que sale ni deja una cola
  suya sin borrar.
- Si Firebase cierra la sesión por su cuenta sin que el motor haya visto desaparecer los datos (sesión revocada), la cola
  se queda para cuando esa cuenta vuelva a entrar.

## Lo que ve la persona (S1b)

- **La cabecera** (`estadoGuardado`, `ui/marco/cabecera.jsx`, con `resumenParaCabecera` de `logica/sincro-cola.js` y
  `useEstadoMotor`): un solo indicador para los dos caminos de guardado, por orden: **«Sin guardar»** si los datos
  principales no se han podido guardar o si el motor tiene cambios que no van a salir solos (apartados, pendientes que
  esta copia no conoce, cambios solo en la memoria de la pestaña o el envío parado); **«Se guardará al volver la
  conexión»** (D-R4-3, con el icono de la nube tachada) si el motor tiene cambios esperando y no hay conexión;
  **«Guardando…»** y **«Guardado»**. Las confirmadas ya están en el servidor y no cuentan. Desde S2b dice solo lo del motor
  (`estadoGuardado(estadoMotor)`), que ya lleva los datos principales: hasta entonces, estos decían «Guardando…» sin
  conexión. Desde S3b dice también lo del entreno, desde S4a lo de los menús y desde S4b lo de la despensa: todo.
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
  los 3 minutos); si este aparato ya lo había visto, no. S5b sube la versión de `data-v1` y desde entonces se bloquean.
  **Con `data-v1` importa más** (S2b): una copia de antes que siga abierta guarda los datos principales enteros con lo que
  leyó al abrirse (pierde lo que hayan hecho entretanto los aparatos ya actualizados) y su migración de antes vuelve a
  poner un alimento de serie borrado con el motor. Tras subir S2, hay que recargar la app en todos los aparatos (cerrar
  del todo la app instalada).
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
  (también lo suyo), y sin caché persistente cada reconexión vuelve a descargar las claves escuchadas. **En datos
  móviles, con `data-v1`** (S2b): antes, un cambio era una subida del documento entero; ahora cada envío lo baja en la
  transacción, lo sube y lo vuelve a bajar en la escucha del propio aparato (y una bajada más en cada aparato que lo
  escuche): unas tres veces más. Con el `data-v1` de un año de uso (~262-290 KB) son ~0,8-0,9 MB por envío. El caso peor
  es tachar la lista del súper con un toque cada 10-20 s, que no se agrupa (cada toque sale ~1 s después): 30 artículos,
  ~25 MB (antes, ~8 MB). Con una cuenta nueva el documento es mucho menor. Desde S5b las comidas (lo que más pesaba) ya no
  están en `data-v1`, así que el caso peor baja mucho; también se podría sacar la lista de la compra a su propia clave.
- Tras una respuesta perdida cuya repetición ya no escribe nada, una confirmada de varias claves sale como antes de S3a (sin
  esperar a las fotos de todas). Con `terminarSesion` no se nota, porque vuelve a anotar el índice aunque la sesión ya esté en
  el mes; una operación futura de varias claves que no lo haga podría perder un instante una parte de lo que se ve.
- **Meses del entreno (S3a)**: con un mes aún sin leer (provisional), el índice que se ve no le suma un entreno terminado
  ahí sin conexión si ya contaba sesiones de ese mes (no las baja, pero tampoco cuenta la nueva hasta volver la red). Y «la
  última vez» y los récords del índice guardan el día en la hora del aparato que aplica la operación: si un aparato cambia de
  zona horaria con un entreno terminado en la cola, esa entrada puede tardar en salir (el mes ya no depende de eso: va en la
  operación).
- Si la cuenta se elimina en otro aparato **justo después** de que este cree una clave, antes de que ninguna foto la
  enseñe existiendo, la foto que dice «no existe» no basta para darla por eliminada (podría ser la vieja de arriba, «Escucha
  y lo que se ve»): lo ve la transacción siguiente de esa clave, sin volver a crearla, o la foto de cualquier otra clave que
  ya se hubiera visto (`data-v1`, casi siempre). Mientras, lo confirmado de esa clave se sigue viendo.
- La **cuenta eliminada en otro aparato** solo se detecta si tenía documentos de alguna clave del motor. Desde S2b eso son
  casi todas (`data-v1` existe en cuanto se pasa el alta); solo una cuenta que no ha hecho nada todavía no la nota hasta
  que Authentication cierra la sesión. Desde S4b todas las claves van por el motor, así que ya nada puede volver a crear
  documentos de la cuenta borrada.
- **El entreno en el motor (S3b)**: los límites de D1, D3 y D4 (`entreno.md`, «Reglas de guardado»); un mes que se suelta
  se olvida, así que una pantalla que lo vuelva a usar lo vuelve a bajar (una lectura); lo que se lee una vez (la ficha,
  Progreso) se vuelve a leer entero, en una transacción, cada vez que cambia el índice que se ve con la pantalla delante
  (también por un entreno terminado en el otro aparato); y las copias de la app de antes de S3 siguen guardando el
  catálogo, el borrador y el índice enteros desde la memoria hasta que se recargan (lo pisado se recupera como siempre, y
  un mes que una de ellas quite del índice lo recupera la comprobación de cada visita). **Tras subir S3, hay que recargar
  la app en todos los aparatos.**
- Un cambio apartado deja la cabecera en «Sin guardar» hasta que sale (al abrir la app se vuelven a probar los que
  lanzaban o el servidor rechazaba) o se cierra sesión. No hay una pantalla que los enseñe uno a uno: los saca «Descargar
  mis datos».
- `navigator.storage.persist()` solo se pide en Chromium con la app instalada: en Safari (en una pestaña) lo guardado
  por la web, cola incluida, se borra tras 7 días sin entrar en ella (la PWA instalada no lo sufre).
- **`data-v1` en el motor (S2b)**:
  - **resuelto en S4a**: hasta entonces la lista de la compra se reiniciaba por el motor y el menú por el camino de antes, y
    si dos aparatos generaban a la vez la lista podía quedar con el `generadoEn` del menú que no se veía. Desde S4a el menú
    y su lista salen en la misma operación. Queda un caso: una `reiniciarLista` de una cola de antes de S4 hecha más tarde
    que una `generarMenu` deja su lista (gana el reinicio más nuevo). Se sigue tachando con el `generadoEn` de la lista que
    se ve, no con el del historial (en una cuenta antigua pueden no coincidir);
  - el resumen de un ciclo cerrado (`ajusteKcalAplicado`) depende del orden de llegada en un caso: un cambio de fase hecho
    **antes** del cierre en otro aparato, que el que cierra no había visto (dice el ajuste si llega antes el cierre, 0 si
    llega antes el cambio). La calibración queda a 0 en los dos órdenes;
  - lo que se descarta de las del alta (`guardarPerfilInicial`, `terminarAltaConCatalogo`, con dos aparatos en el alta a la
    vez) saca el aviso de D-R4-2, cuyo texto («lo que editabas se había borrado en otro dispositivo») no encaja del todo
    con el alta. Cambiarlo es un texto nuevo: decisión de Pablo, apuntada. Lo mismo, en menor medida, con una marca de la
    lista de un menú que el otro aparato ha sustituido («borrado»);
  - un formulario abierto (Tus datos, Objetivo y actividad, Reparto de comidas, un editor del catálogo) no se pone al día con lo
    que llega de otro aparato mientras está abierto: enseña lo de cuando se abrió, aunque no lo pisa al guardar;
  - **resuelto en S5b**: `comidasCompletadas` y sus sellos crecían dentro de `data-v1` (~190 KB al año con los sellos podados);
    desde S5b van a un documento por mes (arriba, «Las comidas por meses en la app (S5b)»);
  - **resuelto en S4a**: generar o deshacer un menú sin conexión y cerrar la app antes de que volviera la red perdía el menú
    (iba por el camino de antes) y dejaba la lista reiniciada. Desde S4a los dos van en la misma operación de la cola, que
    sobrevive al cierre.
- **Los menús en el motor (S4a)**: un menú generado que pierde contra otro más nuevo (los dos aparatos generan sin verse)
  no queda en el historial (D1); y las copias de la app de antes de S4 siguen guardando el menú y el historial enteros desde
  la memoria hasta que se recargan. **Tras subir S4, hay que recargar la app en todos los aparatos.**
- **La despensa en el motor (S4b)**: los límites de `despensa.md` («Limitaciones conocidas»): un descuento repartido entre
  varias entradas puede descontar de menos según el orden (y quedar más de lo que hay); una comida marcada antes de que
  lleguen las compras hechas sin conexión en el otro aparato no descuenta lo que aún no había entrado; tachar y destachar sin red mientras el otro confirma otro menú deja
  la compra en casa; confirmar un menú que el otro acaba de cambiar sin verlo; dos «añadir» o dos líneas de limpieza sin
  verse; entradas de un alimento borrado en el otro aparato (no se enseñan); un recuento más viejo que los 300 movimientos
  guardados; y una marca hecha sin red con una copia de antes de S4 (un `ponerComida` en la cola) que sale tras recargar no
  descuenta la despensa (esa parte iba por el camino de antes y se perdió al recargar).

## Pruebas

`validacion/sincro-pruebas.js` (siete grupos «Sincronización (R4)» del motor y tres «Sincronización (R4, S1b)» con las
operaciones de verdad de Cuerpo, la cabecera, `porEnviar`, `sinGuardar` y `esperarEnvio`; los importa
`validacion/tests.js`):

- lógica pura de sellos, reloj, operaciones y cola, con los valores calculados a mano;
- el motor entero contra una **nube falsa** que imita lo que hace Firestore: transacciones que chocan y se repiten,
  respuesta perdida (que el SDK repite o que llega como error), fotos de la caché sin conexión, fotos que llegan antes de
  que se resuelva la transacción (y, retenidas, solo la última, como hace Firestore), la primera foto de una escucha que
  llega después de una transacción de la misma pestaña, con lo de antes (`apartarPrimeras`), rechazos de las reglas,
  escrituras a ciegas de una copia anterior, versión mayor y cuenta eliminada;
- **aparatos** con su `localStorage` (con cuota y el evento `storage` entre pestañas), sus cerrojos y su reloj (que
  puede ir adelantado), y **pestañas** con su motor. El tiempo es virtual (`mundo.avanzar(ms)`), así que los casos son
  deterministas. La nube va envuelta en el `protegerVersiones` de verdad.

Lo que el motor da al registro de errores (`alError`) queda en `errores` de cada pestaña de prueba; sus casos están en
`validacion/registro-errores-pruebas.js`.

`validacion/decisiones-pruebas.js` (tres grupos «Historial de decisiones»): con qué fecha se apunta cada cambio, lo que se lee del historial
y dos aparatos (zonas distintas, uno que vuelve tras días sin conexión, dos cambios de días distintos sin enviar).

`validacion/no-la-hice-pruebas.js` (cinco grupos: lo planificado y «No la hice»): lo que se guarda, quién lo lee (la serie, el mes, el menú,
la exportación), la despensa con recuentos en medio y dos aparatos que cambian «Hecha» por «No la hice» sin verse.

`validacion/comi-algo-mas-pruebas.js` (cinco grupos: lo comido de más y cuál es la comida de hoy): lo que se guarda y se enseña, la despensa, la descarga
y dos aparatos, con uno que vuelve a guardar la comida sin los extras (lo que haría una copia vieja de la app).

`validacion/sueno-pasos-pruebas.js` (cuatro grupos de sueño y pasos): lo que se guarda de cada noche y quién la lee, el paso del diario a la
versión 2, una copia de la app sin actualizar (con su migración y sus operaciones de antes: otro aparato, uno sin conexión que se actualiza
después y otra pestaña del mismo) y los pasos de otros días.

`validacion/periodo-nube-pruebas.js` (cinco grupos «Período en la cuenta»): los días, dar y retirar el permiso, el libro de firmas, los pasos de dar,
retirar y subir la copia cortados en cada punto, y dos aparatos (uno sin conexión mientras el otro retira y vuelve a dar, con el reloj en hora, adelantado y atrasado).

`validacion/entreno-plan-pruebas.js` (cuatro grupos «Lo planificado del entreno»): lo que se guarda al empezar, 300 entrenos al azar en los que
el plan no cambia y las cuentas cuadran, el camino por el borrador, el mes y una corrección, lo que se compara y la descarga.

`validacion/esfuerzo-pruebas.js` (tres grupos «Esfuerzo del 1 al 10»): qué se lee de los entrenos de antes y de ahora, que `esfuerzo10` no se
pierde al migrar, corregir ni terminar en dos aparatos (uno con la app vieja), y los informes y la descarga en una sola escala.

Para una clave nueva, copia un caso de dos aparatos y cambia las operaciones de prueba por las de verdad (como
`grupoCuerpoDosAparatos`, con el registro de la app).

`validacion/sincro-datos-pruebas.js` (tres grupos «Sincronización (R4, S2a)»): las operaciones de `data-v1`, cada una sobre
un documento pequeño escrito a mano (perfil y alta, peso, catálogo, comidas, listas, compactar, la migración y la semilla),
y diez casos de dos aparatos con un registro que ya lleva `data-v1` (lo que hará S2b). Usa la nube falsa y los aparatos de
`sincro-pruebas.js`, que los exporta.

`validacion/entreno-sincro-pruebas.js` (cinco grupos «Entreno (R4, S3a)» y «Sincronización (R4, S3a)», y tres «Entreno
(R4, S3b)»): las operaciones del
entreno sobre documentos pequeños (catálogo, entreno en curso, terminar con D4 y la sesión borrada, la poda del borrador), el
índice (anotar dos veces no cambia nada, lo incremental da lo mismo que rehacerlo, la migración del motor y cuándo rehacerlo),
las directas (también «repetir» y nunca por la cola), el motor con meses sobre la nube falsa (usar y soltar, terminar sin
conexión en un mes sin cargar, la confirmada que espera a la foto de todo lo que escribió, `directa` con y sin conexión y con
un mes creado durante ella, `leer` que espera la foto y que falla sin dejar promesas sueltas, versión mayor y cuenta
eliminada por un mes y por `directa`, una escucha que falla y no se reabre antes de su espera, un cierre de más de 60 días,
`cargar` sin `usar`, la regla de las `escritas` con una operación de prueba de dos claves, las fotos de terminar en los dos
órdenes y la respuesta perdida) y dos aparatos (también corregir un entreno pasado mientras el otro termina uno). Los de
S3a montan su registro con `juntarAreas` (con unas operaciones de prueba que la app no tiene). Los de S3b usan el de la app
(`registroDeLaApp`): lo que manda cada pantalla (rutinas, propios, personalizar, ajustes, avisos, el entreno en curso y
corregir), el paso de las copias viejas (cola con un entreno ya subido y otro no, el borrador del aparato más nuevo y más
viejo que el de la cuenta, el «no hay entreno» de S0b y el de antes, con el motor) y la app con dos aparatos (el entreno
en vivo y terminado en el otro, una rutina con el editor abierto en los dos, corregir con el editor abierto en los dos). El
aparato de prueba sabe entregar solo las fotos de una clave (`entregarFotosDe`). La app entera con dos aparatos (iframes)
sobre una nube falsa se probó además en un arnés que no está en el repositorio (`local/arnes/r4-s3b/`).

`validacion/menus-despensa-sincro-pruebas.js` (cuatro grupos «Menús (R4, S4a)» y seis «Despensa (R4, S4b)»: la migración
y las marcas, los recuentos y los movimientos en los dos órdenes de llegada —el de I1, quitar en vez de recontar, el reparto
entre dos entradas, marcar-recontar-desmarcar, «Cambié algo» con la cola compactada o no, dos «añadir», días de retraso,
reloj adelantado, botones, juntar—, la compra y la limpieza, lo que toca a la vez `data-v1` y la despensa, lo que manda
cada pantalla y tres casos de dos aparatos). De los menús: la
migración de los menús, el menú actual y las marcas; cada operación sobre documentos pequeños (también repetida, más vieja que
el menú, deshacer lo ya deshecho, el historial recortado a 8 y la lista con un reinicio más nuevo); lo que manda cada pantalla;
y la app con dos aparatos con el registro de verdad (generar y verlo en el otro, la confirmada de un menú ya deshecho que sale
de la cola sin volver al historial, los dos generan o deshacen sin verse, deshacer sin ver un menú generado antes, raciones
del mismo hueco en los dos, un menú dañado y uno de una versión más nueva). La app entera con dos aparatos (iframes) sobre una
nube falsa se probó además en un arnés que no está en el repositorio (`local/arnes/r4-s4a/`).

`validacion/comidas-meses-pruebas.js` (cinco grupos «Comidas por meses (R4, S5a)» y dos «… (R4, S5b)»): la clave, la fecha y
el mes (con la migración y los meses que se leen), las operaciones según la versión de `data-v1`, juntar los dos sitios (con el
legado de la visita), la mudanza (cada caso de la tabla de §6.3 del diseño, con su red) y dos aparatos con `data-v1` en la versión
1 (con un registro de prueba montado con `juntarAreas` y el `data-v1` fijado en la 1). Los de S5b: las piezas que usan
`useDatos`, las pantallas y la descarga (el mes anterior, lo pendiente de la cola, los meses del menú, `datosConComidas` con el
legado, la descarga, `primerDiaPosible`), y el registro de la app con dos aparatos sobre la nube falsa:
- la mudanza por el motor, también los dos a la vez;
- una marca sin conexión que llega después;
- una copia sin S5 que se bloquea y cuya cola va al mes al actualizar;
- la marca atrasada de una copia sin S5 antes de la mudanza, que no descuenta la despensa;
- marcar en un mes sin cargar y sin conexión;
- una segunda mudanza tras una reescritura a ciegas;
- **la protección de verdad**: dos operaciones de `data-v1` sobre un `data-v1` sin versión y con legado lo dejan en la 1, con el
  legado entero;
- una marca con la despensa en un mes que ya existe, que no sale de la cola hasta las fotos del mes y de la despensa (sin que la
  despensa que se ve vuelva atrás);
- y la cuenta eliminada vista por un mes.

La «copia sin S5» usa una copia congelada de las operaciones de comidas de S4b (`6f3af25`). La app entera con dos aparatos
(iframes) sobre una nube falsa se probó además en un arnés que no está en el repositorio (`local/arnes/r4-s5b/`).

`validacion/grupos-pruebas.js` (cinco grupos «Grupos del catálogo»): la regla común de `logica/grupos.js`, las operaciones
de los grupos (sobre documentos pequeños, con el registro de la app), lo que manda cada pantalla, siete casos de dos aparatos
con la nube falsa y el generador (aleatorio, repetido). Los casos de la migración de los grupos están con los de
`migrateData` en `tests.js`.

`validacion/sincro-pantallas-pruebas.js` (tres grupos «Sincronización (R4, S2b)»): lo que manda cada pantalla
(`cambiosParaEditar` y las `op…`, con el formulario abierto desde antes, Ajustes tras una espera y lo que completa la
migración), el registro de la app (`registroDeLaApp`, `juntarAreas`, y un año de uso con el tamaño de los sellos calculado a
mano) y la app con dos aparatos con **el registro de verdad** (el perfil desde los dos, una pesada, una comida y la lista
vistos en el otro sin recargar, un rechazo de `data-v1` que no frena el sueño, editar lo borrado en el otro y una cuenta sin
`data-v1`). La app entera con dos aparatos (iframes) sobre una nube falsa se probó además a mano, en un arnés que no está en
el repositorio (`local/`).
