# Entreno (área FitDraft)

Léelo antes de tocar `logica/entreno-*.js`, `ui/entreno/` o `ui/estado/entreno.js`. El gimnasio dibujado
tiene su propio documento (`fitdraft-gimnasio.md`). Diseño y porqué:
`local/ideas/gimnasio/03-diseno-modulo-entreno.md`; plan de construcción y decisiones cerradas:
`local/ideas/gimnasio/04-plan-de-ejecucion.md` (§3 y §4.3).

## Archivos

- Lógica, en **ocho** módulos, con sus casos en `validacion/` (grupos «Entreno: …» y «Entreno (R4, …)»):
  `entreno-ejercicios.js`, `entreno-nombres.js`, `entreno-calculo.js`, `entreno-sesion.js`, `entreno-plan.js` (lo que
  tocaba frente a lo que se hizo; casos en `validacion/entreno-plan-pruebas.js`), `entreno-almacen.js`, `entreno-importar.js` y `entreno-operaciones.js` (las operaciones del motor de sincronización y lo que manda cada
  pantalla).
- Estado: `ui/estado/entreno.js` (`useEntreno`), por el motor de sincronización (abajo, «Reglas de guardado»).
- Interfaz: `ui/entreno/` (`inicio.jsx`, `sesion.jsx`, `fila-serie.jsx`, `descanso.jsx`, `terminar.jsx`,
  `pastilla.jsx`, `rutinas.jsx`, `editor-rutina.jsx`, `ejercicio-rutina.jsx`, `ejercicios.jsx`, `ficha.jsx`, `historial.jsx`,
  `progreso.jsx`, `graficas.jsx`, `importar.jsx`, `ajustes.jsx`, `discos.jsx`, `superserie.jsx`,
  `comun.jsx`...). Los `gimnasio-*`, `hoja-zona.jsx`, `mapa-rutina.jsx` y `mini-mapa.jsx` son del gimnasio
  dibujado.

## Reglas de esta área

- **Que un entreno no se pierda nunca** (reglas de guardado, abajo).
- **Nunca `window.storage.list()`**: los meses se conocen por el índice.
- Siempre se guarda en **kg y km**; libras y millas son solo de pantalla.
- Los ejercicios de la biblioteca tienen **ids fijos** (`ex_…`): no se cambian nunca. Su nombre vive en
  `entreno-nombres.js`; los propios (`exp_…`) llevan su `nombre` y no se traducen.
- **Al añadir un ejercicio a la biblioteca**: sus nombres en los cinco idiomas, sus alias en
  `ALIAS_EJERCICIOS` (los usa importar) y su máquina en el gimnasio (`fitdraft-gimnasio.md`).
- **Cuando cambie cómo se calcula un récord**, sube `CALCULO_INDICE` (`entreno-almacen.js`): los índices
  guardados se reconstruyen una vez.
- A `volumenSerie`, `mejoresDeEjercicioEnSesion`, `recordsEnVivo` y `seriesConRecord` **pásales el
  ejercicio entero** donde lo tengas (no solo el texto del tipo): así saben si es ×2 o unilateral.
- Las claves del entreno tienen su propia versión y migración en `entreno-almacen.js`: **no pasan por
  `migrateData`**.
- Los CSV del usuario nunca se copian al repositorio: los casos de `validacion/` usan filas inventadas con el
  mismo formato.
- **Las fechas de un entreno van de 1970 a 2099** (`ANIO_MIN_ENTRENO`, `ANIO_MAX_ENTRENO` y
  `anioEntrenoValido`, en `entreno-calculo.js`): las reglas de Firestore solo aceptan los meses de ese rango,
  así que el importador descarta una fecha fuera de él (como una ilegible) y «Terminar» la ignora y deja la que
  había. Si cambias el rango, cambia también el patrón de `firestore.rules`; una prueba de las reglas lo
  comprueba (`datos.md`).

## Modelo de datos

| Clave | Contenido |
|---|---|
| `rueda-de-platos:entreno-catalogo-v1` | ejercicios propios, personalización de los de fábrica (favorito, nota fija, descanso), rutinas, ajustes, estado de los avisos, importaciones hechas; `_sellos` |
| `rueda-de-platos:entreno-AAAA-MM-v1` | las sesiones **terminadas** de ese mes; `_sellos` |
| `rueda-de-platos:entreno-indice-v1` | caché reconstruible: sesiones por mes; por ejercicio, la última vez y sus récords; por rutina (`rutinas`), los ejercicios de su última sesión. Sin sellos |
| `rueda-de-platos:entreno-borrador-v1` | `{ version, sesion, actualizado, cerradas?, _sellos? }`: la sesión en curso (o `null`); `cerradas`, de las copias de antes del motor (las últimas sesiones terminadas o descartadas en el aparato que escribió, con la hora del cierre) |
| `localStorage` `fooddraft:entreno-borrador:<uid>` / `fooddraft:entreno-pendientes:<uid>` | copias de antes de S3b (el borrador y la cola de terminados sin confirmar). Ya no se escriben: la primera carga con S3b las pasa a la cola del motor y las borra (abajo, regla 9) |

`_sellos` es el campo técnico del motor de sincronización (la hora del último cambio de cada dato: `rutinas.<id>.<campo>`,
`personalizados.<id>.<campo>`, `sesiones.<id>…`, `sesion`, `cerrada.<id>`…; `sincronizacion.md`). Es opcional y no sube
ninguna versión; las copias de antes lo conservan y la exportación no lo saca.

Cada una de las cuatro claves de la nube tiene su propia `version` en `VERSIONES` de `logica/versiones.js`
(`entrenoCatalogo`, `entrenoIndice`, `entrenoBorrador`, `entrenoMes`), para poder subir una sin las otras. Pero la
forma de una sesión vive en los meses, en el borrador de la nube y, en el aparato, en la cola del motor (`ponerBorrador`
y `terminarSesion` llevan la sesión entera, sin `version`): un cambio en ella sube a la vez `entrenoMes` y
`entrenoBorrador`, y la versión nueva acepta las sesiones de la forma anterior que le lleguen en esas operaciones. **Un campo
opcional nuevo, no** (`zona`, `plan` y `esfuerzo10`): las copias viejas lo conservan, y si falta es que no se sabe. Si la
app lee una versión mayor que la suya (también a mitad de uso: un mes, el índice), no guarda nada y enseña «Actualiza
FoodDraft»; lo terminado sin subir se queda en la cola del aparato y lo sube la versión nueva. Con el motor todo se
escribe en transacciones que leen justo antes, así que nada se escribe encima de lo que no se ha leído. Todo, en
`datos.md`, «Versiones y copias viejas de la app». El `calculo` del índice va aparte y no bloquea: el índice es una caché.

Los ajustes del catálogo incluyen `paseoDescanso` (el mini-mapa del descanso; `true` por defecto, lo completa
`migrarCatalogo`) y `gimnasio` (el habitual).

Una sesión es `{ id, nombre, rutinaId, inicio, fin, pausas, esfuerzo, esfuerzo10?, nota, origen, lote, gimnasio,
ejercicios: [{ inst, ejercicioId, sustituyeA, nota, descansoSeg, superserie, series: [{ id, tipo, kg, reps,
seg, km, rir, hecha, lados?, repsIzq?, repsDer? }] }], actualizado }`. El borrador añade `descanso: { inicio,
hasta, inst, avisado }`.

Y dos campos opcionales que pone `nuevaSesion` al empezar y **ya no cambian**, ni durante el entreno ni al corregirlo después (salvo un caso
de la zona):

- `zona`: la zona horaria del aparato donde se empezó (`Europe/Madrid`). Con ella la descarga dice a qué hora local fue. En un importado, la
  del aparato que importa, que es con la que se pasaron las horas a UTC. **Solo cambia si al terminar se escribe otra fecha**: esa hora es la del
  aparato donde se teclea, y se guarda su zona (`terminarSesion`). El día al que pertenece un entreno no la usa: sigue siendo el del
  aparato que mira.
- `plan` (`entreno-plan.js`): lo que tocaba, `{ nombre?, precargado, ejercicios: [{ inst, ejercicioId, descansoSeg, superserie, nota?, series: [{ id,
  tipo, kg?, reps?, seg?, km?, propuesto? }] }] }`. `nombre` y `nota`, los de la rutina ese día (el nombre
  del entreno y su nota se pueden cambiar). Cada serie, lo que decía la rutina; `propuesto`, lo que la app dejó escrito al precargar, solo si
  es distinto. **`propuesto: {}` es «no dejó nada escrito»**: la primera vez que se hace una rutina se precarga lo de la última vez, que no
  existe, y las casillas salen vacías aunque la rutina diga 60×10. `precargado: false`: la precarga estaba apagada.
- `plan: null` es un entreno libre. **Sin el campo, no se sabe** (de antes, importado o empezado en una copia vieja): no se inventa.

El plan se une con lo hecho por `inst` y por el `id` de cada serie, así que quien toque `entreno-sesion.js` no puede cambiarlos al sustituir,
reordenar o cambiar el tipo de una serie (al poner un calentamiento delante, el `id` va con la serie de verdad: abajo). Un ejercicio quitado y vuelto a añadir tiene otros: se une por `ejercicioId` (o por el que
sustituía) y sus series en orden, el calentamiento con el calentamiento (`emparejarPlan`). Con una sola serie no se hace: quitar una y volver a
añadirla es una prevista sin hacer y una añadida, porque no se distingue de saltarse una y añadir otra.

### El esfuerzo («¿Cómo de duro fue?»)

Se apunta al terminar, del 1 al 10 y de 0,25 en 0,25, en `esfuerzo10` (opcional: sin contestar, el campo no va). `esfuerzo`, del 1 al 5, es el
de los entrenos de antes: **no se convierte ni se reescribe**, y un entreno nuevo lo deja en `null`.

- **Quien lo lea usa `esfuerzoDe(sesion)`** (`entreno-sesion.js`), nunca los campos: `esfuerzo10` si es un número de 1 a 10; si no, `esfuerzo` al
  doble (4 → 8) si es de 1 a 5; si no, `null`. Así van el historial, los informes y la descarga.
- Son dos campos porque un 4 suelto no dice de qué escala es. Con uno solo, una copia vieja de la app y un entreno ya convertido podrían doblarlo
  dos veces. Una copia vieja enseña «sin contestar» en los nuevos; si es ella la que termina, guarda su 1-5 y aquí se ve al doble.
- Lo que se guarda pasa por `esfuerzoAGuardar`: al cuarto más cercano y dentro de 1-10.
- Casos: `validacion/esfuerzo-pruebas.js`.

### Poner un calentamiento delante

Con las series ya rellenas (41×10, 41×8, 41×8), quien quiere calentar antes toca «Añadir serie» y pasa la primera a calentamiento, o al revés.
En los dos órdenes queda lo mismo: **el calentamiento vacío y las tres de siempre, con sus números, detrás** (`anadirSerie` y
`cambiarTipoSerie`, en `entreno-sesion.js`). Volver a ponerla normal lo deshace (si la serie siguiente ya es de la persona, esa no se mueve y la
que vuelve se rellena como una añadida).

- **Lo que ha escrito la persona y lo que ya está hecho no se mueve ni se vacía**: ahí solo cambia el tipo.
- Para saberlo, cada serie en curso lleva `puesta` (`"valor"`, de las que trae el ejercicio, rellenas o vacías; `"copia"`, de «Añadir serie»)
  mientras nadie escriba en ella. Una añadida a la que se le ha elegido otro tipo (un drop al final) no se gasta como calentamiento. Un
  calentamiento puede llevar `apartada` (lo que tenía cuando era una serie de verdad) y `delante` (ocupa el hueco de una añadida). Las tres
  están solo en el borrador: `terminarSesion` las quita. Un entreno en curso sin marcas (empezado en una copia de antes) no se vacía.
- El `id` se queda con la serie de verdad, no con la posición: el plan cuenta las previstas como hechas, y el calentamiento es la añadida.
- Con alguna serie de verdad ya hecha, la nueva va siempre al final (y ahí, si se había calentado la primera, el plan cuenta una añadida).
  También si las series empezaron vacías y ya hay otras escritas.
- Una serie hecha y luego desmarcada vuelve a contar como sin hacer: al pasarla a calentamiento sale vacía, y sus números vuelven si se deshace.
- Límite: una copia de la app de antes, abierta en otro aparato, no quita `puesta` al escribir. Si se escribe en ella y luego se calienta esa serie en
  un aparato al día, se vacía (vuelve al deshacerlo). Y si es ella la que termina, las marcas se guardan en el historial, sin efecto. Se acaba al recargarla.

## Reglas de guardado

**Desde R4 (subtarea S3b) el entreno va por el motor de sincronización entre aparatos**, como Cuerpo y los datos
principales (`sincronizacion.md`, «El entreno en el motor»; diseño en `local/auditoria-2026-11/15-r4-s3-entreno.md`, con
las decisiones D1-D9 de Pablo). Lo que hace la persona es una operación (`logica/entreno-operaciones.js`) que se ve al
momento, espera en la cola del aparato si no hay conexión (aunque se cierre la app) y sale sola; lo que se hace en otro
aparato aparece aquí sin recargar (el entreno en curso, el historial, las rutinas). Antes, el borrador se subía entero
cada 2,5 s, lo terminado esperaba en una cola propia del aparato y el catálogo y el índice se guardaban enteros desde la
memoria: con dos aparatos se pisaban (una rutina cambiada en uno la borraba el otro, y el índice podía perder un mes).

1. **El entreno en curso** es el borrador que se ve. Cada cambio que hace la persona es un `ponerBorrador` con la sesión
   entera, y solo si cambia algo más que `actualizado` (`opPonerBorrador`). Sale ~1 s después; seguidos sin conexión, se
   compactan en la cola (queda el último). **Ninguna escritura del entreno en curso la decide la app sola**: el final de un
   descanso no se guarda. Lo que lo enseña (la barra, el paseo del mini-mapa) lo da por acabado cuando pasa su `hasta`, y
   solo lo quita lo que hace la persona (la serie siguiente, «Saltar», terminar). Si se guardara, cada aparato con la
   sesión abierta, también el que solo mira, escribiría al acabar el descanso su copia, quizá atrasada, encima de lo
   último que se ha hecho en el que entrena.
2. **Terminar** (`terminarSesion`) mete la sesión en su mes, pone al día el índice y la cierra en el borrador, en una sola
   transacción. Funciona sin conexión, también en un mes que el aparato no tenía cargado (el día 1 con la app abierta desde
   el mes anterior, o cambiando la fecha en «Terminar»). Si no sale «aplicada» o «hecha» (app bloqueada, un fallo del
   código), la capa no se cierra como si se hubiera guardado: la sesión sigue en curso. **Descartar** (`descartarBorrador`)
   cierra la sesión. **Cerrar es definitivo** (D3): una sesión terminada o descartada no vuelve a estar en curso en ningún
   aparato, aunque otro la siguiera tocando sin conexión (el sello `cerrada.<id>` del borrador, que se queda 60 días, o el
   `cerradas` de las copias de antes).
3. **Con dos aparatos**:
   - dos entrenos distintos en curso a la vez: se queda el último tocado, entero, y el otro se pierde (D1). Lo mismo dentro
     de una misma sesión tocada a la vez en los dos;
   - si en un aparato el entreno en curso pasa a ser **otro** (de otro aparato), su capa se cierra sola y queda la pastilla
     con el del otro (D2); si es la misma sesión que se pone al día, sigue abierta;
   - la misma sesión terminada en los dos se queda con la de más series hechas, salvo que la que ya estaba se haya
     corregido después (D4); a igualdad, la que ya estaba.
4. **El catálogo** (rutinas, ejercicios propios, personalizar, ajustes, avisos) va dato a dato, cada uno con su sello. Lo
   decide «Lo que manda cada pantalla» (`entreno-operaciones.js`): el editor de rutinas y el de ejercicios propios mandan
   solo lo cambiado desde que se abrieron (su copia, `antes`), así que lo que otro aparato cambie entretanto en otro campo
   se queda. Guardar sin haber tocado nada no manda nada. Editar algo que otro aparato ha borrado se descarta con el aviso
   de D-R4-2. Los avisos de grupos, grupo a grupo (antes se mandaba el mapa entero).
5. **Lo que necesita leer todos los meses** (corregir o borrar un entreno pasado, importar, deshacer una importación,
   recalcular el índice) es una **operación directa** (`motor.directa`): una sola transacción, con conexión (D5), que rehace
   el índice con todo lo leído. Sin conexión falla y la pantalla lo dice, como antes. Si el índice del servidor trae un mes
   que la operación no ha leído (lo acaba de crear otro aparato), se repite con él. Corregir manda solo lo cambiado desde
   que se abrió el editor (`argsEditarSesion`: los campos de la sesión y las series una a una). Un entreno terminado que
   aún no ha llegado a la cuenta no se puede corregir ni borrar («podrás corregirlo en cuanto suba»).
6. **El índice** nunca lo escribe la memoria de un aparato: o lo pone al día terminar, en la transacción del mes, o lo
   rehace una directa. Una vez por visita, al cargar y con conexión, se rehace si no tiene `calculo` (o es menor que el de
   esta copia) o no tiene `rutinas` (nunca uno con `calculo` mayor: dos versiones de la app no se lo rehacen la una a la
   otra), o si el número de sesiones del mes actual o del anterior no cuadra con él (la red para un mes que una copia de
   antes del motor haya quitado del índice).
7. **Los meses** se piden de dos maneras: **escuchados** mientras algo los enseña (`usarMes`, que se suelta al salir de la
   pantalla: Inicio, el historial y el detalle del mes que se ve, la vista del gimnasio y el resumen mensual de Peso; con
   `useMesesDelEntreno`, `ui/entreno/comun.jsx`), y el hook sostiene siempre el mes actual y el de la sesión en curso; y
   **leídos una vez** (`leerMeses`) los que pinta el historial entero (la ficha, Progreso, los informes y el constructor de
   Cuerpo, por `useTodasLasSesiones`, y la búsqueda de duplicados al importar). Estos se vuelven a leer cuando cambia el
   índice que se ve, solo con la pantalla visible. Si una lectura falla, se sigue enseñando lo que había, con
   `AvisoMesesSinLeer`: nunca se vacía (tampoco por un mes que llega incompleto, provisional: se queda el que ya se había
   leído entero, y lo pendiente se le añade desde la cola). Lo que necesita todos los meses para escribir (buscar
   duplicados al importar) usa `cargarTodosLosMeses`, que lanza si falta alguno. Si al leer un mes otra pantalla lo está
   escuchando entero, no se pide: se apunta como leído lo que se ve, para que siga ahí cuando ella lo suelte. Un mes que no
   está cuenta como vacío en `sesionesDeMes`, así que lo que compare meses tiene que mirar `faltan`: el aviso de actividad no
   dice nada hasta tener enteros los dos que usa (sin conexión puede no salir, pero nunca dice «0 entrenos» sin serlo).
   Casos: `validacion/aviso-actividad-pruebas.js`, con la pantalla de verdad.
8. **La carga** espera el catálogo, el índice y el borrador (sin ellos no se puede empezar ni seguir un entreno sin pisar
   nada); sin conexión, «Reintentar», como todo lo que va por el motor. Los meses no la frenan.
9. **Las copias del aparato de antes de S3b** (`fooddraft:entreno-borrador:<uid>`, `fooddraft:entreno-pendientes:<uid>`,
   y las de antes de octubre sin cuenta, que `migrarLocalesEntreno` pasa primero): la primera carga con S3b, con lo del
   servidor ya leído, las pasa a la cola del motor (`opsDeLasCopiasViejas` y `hacerLasCopiasViejas`): cada entreno de la
   cola vieja, un `terminarSesion` (si ya estaba en su mes, no hace nada); el borrador viejo se decide como se decidía al
   abrir (`decidirBorradorAlCargar`): si era más nuevo que el de la cuenta, un `ponerBorrador`, o, si era un «no hay
   entreno» de una sesión cerrada en este aparato, un `descartarBorrador` de ella. Se hacen **todas aunque alguna falle**,
   y de las copias viejas se quita lo que ha pasado **solo cuando esas operaciones ya no están solo en la memoria de la
   pestaña** (guardadas en la cola, o ya salidas): si `localStorage` no deja escribir la cola, se quedan para la siguiente
   carga. Lo que no puede pasar se queda en la copia vieja: una sesión cuyo mes el motor no lleva (inicio ilegible, o un
   año fuera de 1970-2099, de una copia de antes de que «Terminar» limitara el año) no tiene operación. Cerrar sesión cuenta
   lo que quede sin estar en la cola del motor (`copiasViejasSinPasar`) entre los cambios que no saldrán y lo borra (antes
   se quedaba en el aparato hasta «Eliminar cuenta»), y «Descargar mis datos» lo saca aparte, en
   `soloEsteAparato.cambiosSinGuardar` con el motivo `copiaVieja`.

**Límites conocidos** (además de los de `sincronizacion.md`):
- dos entrenos distintos a la vez en dos aparatos: el otro se pierde entero (D1);
- la misma sesión terminada en dos aparatos con fechas de meses distintos (cambiadas en «Terminar») queda en los dos meses
  (D4: cada aparato la mete en el suyo), y con D4 la que gana sustituye entera a la otra, también la nota y el esfuerzo;
- un `ponerBorrador` atrasado más de 60 días de una sesión descartada, sin ningún entreno en medio, la vuelve a poner en
  curso (si se terminó, no se enseña: ya está en su mes);
- el número de sesiones por ejercicio del índice (`sesiones`, que no se enseña) solo es exacto tras rehacerlo; con un índice
  rehecho por una versión más nueva de la app, una copia vieja anota con su regla de récords;
- el pitido del final del descanso solo suena en el aparato donde empezó ese descanso (D9), y si la app se recarga en mitad
  de uno, ya no suena (cada aparato lo sabe en memoria, sin guardar nada);
- una sesión de las copias viejas con fecha imposible (regla 9) no se puede pasar a la cuenta: no sale en el historial; solo
  la cuenta la ventana de cerrar sesión (que la borra) y la saca «Descargar mis datos», aparte;
- si el servidor rechazara para siempre un `terminarSesion` (se aparta: en la práctica, solo un mes fuera de 1970-2099, que
  «Terminar» no deja poner, o un documento de más de ~1 MB), la sesión saldría a la vez como terminada «aún no ha subido»
  (de la cola) y como entreno en curso, en todos los aparatos: el cierre del borrador va en la misma operación, que no se
  aplica. La exportación la saca en `sesiones` y en `enCurso`;
- **tras subir S3, hay que recargar la app en todos los aparatos**: una copia abierta desde antes sigue guardando el
  catálogo, el borrador y el índice a su manera (enteros desde la memoria) hasta que se recarga.

## Cálculos

- **1RM** de Epley con r = repeticiones + RIR («fiable» hasta 12).
- **Volumen** = kg × reps de las series hechas que no son de calentamiento (peso corporal del perfil en los de
  peso corporal, lastre sumado, ayuda restada; 0 si falta el peso).
- **Series por músculo**: el principal 1 y cada secundario 0,5 (el cardio no cuenta).
- **Récords** por tipo de ejercicio (`RECORDS_POR_TIPO`); solo se «baten» si había uno anterior.
- **`validarSerie`** avisa, sin bloquear, de errores de dedo: más de 2,5 × el máximo histórico, más de 400 kg
  sin histórico, más de 100 repeticiones o 0, más de 4 horas.
- **×2** («Mancuernas a pares», en `entreno-calculo.js`): los ejercicios con dos mancuernas a la vez llevan
  `pareja: true` (`CON_PAREJA` en `entreno-ejercicios.js`, y una casilla en los propios). Se escribe y se
  guarda el peso de **una**; la cabecera dice «kg ×2» y volumen, 1RM y mejor serie lo cuentan doble; el peso
  máximo sigue siendo el de una (lo que compara `validarSerie`).
- **Unilaterales**: una serie con `lados: true`, `repsIzq` y `repsDer` es una sola fila con dos casillas y
  cuenta como una serie; el volumen suma los dos lados y `reps` guarda siempre el lado más débil, que es el
  que usan el 1RM y los récords. Se activa en la hoja del tipo de serie; los unilaterales por naturaleza
  (`UNILATERALES`) tratan como divididas las series sin `lados`.
- Conversiones de libras y millas en `entreno-calculo.js` (con sus pruebas); `ui/entreno/comun.jsx` las
  reexporta.

## Interfaz

- **`useEntreno(data, aspecto)`** lleva todo, por el motor (`ui/estado/motor.js`): catálogo, índice y borrador (cargados y
  escuchados), los meses (`usarMes`, `leerMeses`, `leerMesesDisponibles`, `cargarTodosLosMeses`; `meses` junta los
  escuchados y los leídos, y `sesionesDeMes` les añade los terminados que aún no han llegado a la cuenta), y las acciones,
  que envuelven las operaciones puras de `entreno-sesion.js` y hacen la operación del motor que decide
  `entreno-operaciones.js`. Todo cambio del entreno en curso pasa por `ponerSesion` (con `opPonerBorrador`). `cola` son
  los entrenos terminados que aún no han llegado a la cuenta (las `terminarSesion` de la cola del motor que no están
  confirmadas), y `nube === "pendiente"` si hay cambios del entreno esperando sin conexión o que no van a salir (el icono
  «Guardado en este móvil, pendiente de subir» de la capa; solo en la memoria de la pestaña cuentan los del entreno, no los
  de otras áreas). No crea ningún documento hasta que se usa.
  Una sesión que ya está en su mes no se enseña como «en curso» aunque el borrador la traiga (la puede haber vuelto a subir una copia de
  antes del motor); no se escribe nada por eso.
- **Pantallas** (destinos de FitDraft en `ui/pantallas.jsx`): `entreno` (`inicio.jsx`: vistas Dibujo y
  Lista, abajo),
  `entreno-rutinas` y `entreno-rutina` (`params: { id }`, editor), `entreno-ejercicios` (biblioteca),
  `entreno-ejercicio` (ficha), `entreno-historial` y `entreno-sesion` (`params: { id, inicio }`, detalle
  corregible).
- **La Lista de Entrenar** (`inicio.jsx`): en grande, la rutina que toca hoy, con la misma cuenta que el botón del Dibujo (`rutinaDeHoy`); debajo, hasta
  cinco más (con más, «Ver las N rutinas»), el entreno vacío y los seis últimos entrenos. Con uno a medias, su sitio es de «Continuar entreno» y la de hoy va
  con las demás; sin rutinas, el grande es «Crear rutina». Los últimos entrenos salen aunque sean de meses pasados: `mesesDeLosUltimos` dice, con el índice,
  qué meses hacen falta, y se leen una vez (regla de guardado 7). Mientras no llegan pone «Cargando…», y si no se pueden leer, lo dice.
- **El editor de rutina** (`editor-rutina.jsx`, y `ejercicio-rutina.jsx` para cada ejercicio): una copia que solo se guarda con «Guardar».
  - Al entrar está **todo plegado**, también lo recién añadido: nombre, cuántas series, nota y superserie. Al tocar uno se abren sus series, y puede haber
    varios abiertos (si al abrir uno se cerrara otro, la página se movería bajo el dedo).
  - Lo que casi nunca se toca va en los ⋮: el de la rutina, nombre y carpeta (en una nueva, el nombre sale a la vista); el de cada ejercicio, mover, nota,
    superserie y quitar. Tocar el número de una serie abre la hoja del tipo, la misma del entreno, que también la quita.
  - «+ Ejercicio» y «Guardar» están fijos abajo, encima del sitio de la barra y de la pastilla; al escribir, ellas se esconden y la franja se encoge. En Android
    el teclado puede taparla hasta que se cierra: `index.html` no pide que encoja la página.
  - **Cada ejercicio y cada serie llevan un `idPantalla`** mientras el editor está abierto (`conIdsDePantalla`), porque en una rutina guardada no tienen
    identificador y cada casilla recuerda su texto: con la posición como nombre, al quitar la primera de 60, 70 y 80 se veían 60 y 70, y se guardaban 70 y
    80. Se quita siempre antes de guardar y de mirar si hay cambios (`sinIdsDePantalla`): **no se guarda nunca**. Casos: `validacion/fitdraft-estetica-pruebas.js`.
- **Los ajustes del entreno** son el apartado «FitDraft» de Ajustes (`ajustes-fitdraft`, `ajustes.md`), que abre también
  «Ajustes de entreno», en Entrenar: `AjustesDeEntreno` (`ui/entreno/ajustes.jsx`: unidades, lo de anotar, descansos y paseo, gimnasio habitual,
  importar y recalcular el índice). Exportar los entrenos ya no está aquí: van con todo lo demás en «Descargar mis
  datos» (Ajustes → Privacidad), con una tabla de entrenos, otra de series y otra de series previstas (`logica/exportacion.js`).
- **El entreno en curso no es un destino**: es una capa a pantalla completa (`sesion.jsx`, z-index 45) que
  pinta `app.jsx` cuando `entreno.sesionVisible`; ˅ la minimiza y queda la **pastilla** (`pastilla.jsx`,
  encima de la barra o abajo del todo en la zona común, con z-index 31; en el inicio no flota: va en el pie, con la barra). Mientras se ve: Wake Lock, cronómetro y
  descanso repintados cada segundo en piezas aparte (la tabla no), y la pantalla de debajo inmóvil. Con dos aparatos:
  lo que se hace en uno se ve en el otro, también con la capa abierta en los dos; si el entreno en curso pasa a ser otro
  (de otro aparato) o deja de haberlo, la capa se cierra sola (D2), y un entreno que empieza otro aparato nunca la abre
  aquí.
- **La tabla** (`fila-serie.jsx`): columnas según `camposDeTipo`; cada campo guarda su propio texto mientras
  se escribe (coma decimal, unidades de pantalla) y manda el valor convertido en cada cambio. ✓ valida con
  `validarSerie` (aviso con «Corregir» / «Es correcto»), marca y arranca el descanso, **sin enfocar nada**
  (el foco abriría el teclado del móvil). Solo está abierto el ejercicio que toca; si la siguiente serie
  (`siguienteSerie`) es de otro ejercicio, este se pliega y aquel se abre y se trae a la vista (en una
  superserie, ronda a ronda). Tocar la cabecera abre o cierra cualquiera a mano.
- **Descanso** (`descanso.jsx`): se calcula con `descanso.hasta` y avisa una vez con un pitido de Web Audio
  (el contexto se crea con el primer toque) y vibración donde exista, **solo en el aparato donde se empezó ese
  descanso** (D9: `descansoDeAqui`; con el entreno en vivo sonaría en todos los que lo tienen abierto), también si la capa
  se abre en los 3 s siguientes al final, y nunca dos veces por el mismo final. Cuando pasa su
  hora, la barra y el paseo del mini-mapa dejan de enseñarse (`useDescansoActivo`), pero el descanso **no se quita del
  borrador**: eso solo lo hace lo que toca la persona (regla de guardado 1).
- **Terminar** (`terminar.jsx`): arriba, tiempo, kilos, series y ejercicios; luego los récords batidos (una línea por ejercicio), «actualizar la rutina» si
  cambió su estructura (o el descanso de algún ejercicio), el mapa de los músculos trabajados y el esfuerzo del 1 al 10 (`CampoEsfuerzo`: `LineaArrastrable`
  con `MasMenos`; «—» mientras no se contesta, y «Dejar sin contestar» para volver ahí). Nombre, nota, gimnasio y fecha (solo cambia si se toca, y solo dentro
  de 1970-2099) van en «Añadir más», que plegado dice lo que ya hay puesto. Compartir (`documentoSesion` con `BotonCompartir`) y descartar, con
  confirmación, en el ⋮. «Guardar entreno» está fijo abajo. El mapa (`MapaSesion`) sale también en el detalle del historial, más grande y con su escala.
- **«Anterior» equivalente** (G4): en un entreno que viene de una rutina, la columna «anterior» y la precarga
  usan lo que se hizo en la **última sesión de esa misma rutina** (`anteriorEquivalente`; el mismo ejercicio
  dos veces, cada uno con el suyo por `ocurrencia`). Primera vez de la rutina, ejercicio que aquella vez no
  estaba o entreno sin rutina: la última vez a secas. Un índice guardado sin `rutinas` se rehace una vez al
  cargar (`hayQueRehacerIndice`, regla de guardado 6).
- **Descanso de cada ejercicio** (G3): cada ejercicio de una rutina lleva su `descansoSeg` (número; 0 = sin
  descanso). Entra con el de su ficha o el de los ajustes (`descansoInicial`) al añadirlo a una rutina o a un
  entreno empezado de cero, y se cambia con el botón del reloj de su tarjeta (`BotonDescanso` /
  `HojaDescanso`), en el editor y durante el entreno (`descansoEjercicio`, solo para las series siguientes).
  Cambiar el descanso por defecto no mueve las rutinas. Tras una serie de calentamiento se usa el de los
  ajustes.
- **Comodidad y progreso**: en el ⋮ de cada ejercicio de la sesión, sustituir solo hoy (`sustituyeA`, que se borra si se vuelve al que había; no
  cambia la rutina), subir/bajar, nota de hoy, ver ficha, «Superserie con…» y quitar; ⏸ pausa el cronómetro
  (no el descanso). Al marcar una serie que bate un récord sale una línea discreta (`recordsEnVivo`), y en el
  historial una medalla junto a las series que **tienen hoy** un récord (`seriesConRecord`, a partir del
  índice: se recolocan solas al corregir).
- **Ficha de cada ejercicio** (`ficha.jsx`): Resumen · Historial · Progreso · Récords, con gráficas propias en
  SVG (`graficas.jsx`: `GraficaLineas`, `GraficaBarras`) y rangos 3 meses / 1 año / todo, todo gratis. Lee
  todos los meses al abrirse, una vez y sin quedarse escuchándolos (`useTodasLasSesiones`), y los vuelve a leer cuando
  cambia el índice que se ve, solo con la pantalla visible (regla de guardado 7). «¿Datos erróneos o que faltan?» navega a `feedback` con
  `params: { categoria: "ejercicio", ejercicioId }`, y `FeedbackView` ofrece el correo ya rellenado (nunca lo
  abre solo).
- **Historial**: calendario con un círculo por día, relleno los entrenados (`Calendario30`, `ui/comun/calendario-30.jsx`, el de Sueño y Pasos); si un mes tiene entrenos en más de un gimnasio,
  fichas para ver solo los de un sitio. El detalle de un entreno con `plan` dice cuánto se hizo de lo que tocaba (`compararConPlan`):
  «Series 14 de 16 · +4 añadidas» y, en cada ejercicio, «3 de 4». Solo cuentan las previstas; las añadidas van aparte, y el calentamiento no
  cuenta: hechas + añadidas es siempre la cifra de series de los demás sitios. Los ejercicios del plan que no se hicieron salen al final, en
  gris; uno sustituido solo hoy cuenta como el que tocaba («En lugar de…»). Sin plan, como siempre: solo el número. Mientras se corrige, las
  cifras siguen lo que se va quitando.
- **Progreso** (`progreso.jsx`): series por músculo de esta semana frente a la media de las 4 anteriores (en
  el mapa corporal; si esta aún no tiene ninguna serie, la pasada, y el texto lo dice: `semanaDelMapa`), y entrenos y volumen por semana, sin «zona recomendada». Sigue el criterio de gráficas
  (`cuerpo.md`): cada tarjeta es una pregunta; un solo selector de rango 1 mes · 3 meses · 1 año · Todo, con
  las piezas de `ui/cuerpo/graficas.jsx`; verde lo tuyo, la media del rango como referencia mostaza, lectura
  al tocar y botón «Gráfica».
- **Importar de otra app** (G10; `importar.jsx`, en Ajustes → FitDraft; la interfaz no nombra Hevy ni Lyfta):
  se elige el CSV exportado, se ve un resumen (entrenos nuevos, los que ya estaban, ejercicios reconocidos y
  los que se crearán como propios, con la opción de elegir uno de la biblioteca) y se importa en una sola
  operación directa (`importar`, con conexión: los propios, el registro y las sesiones en sus meses, y el índice
  rehecho; un lote que ya está no se repite). Deshacer, otra (`deshacerImportacion`). Las sesiones llevan `origen:
  "importado:hevy|lyfta"` y un `lote`, que guarda `catalogo.importaciones` para **deshacer** la importación
  entera (los propios que creó se archivan). No duplica: mismo nombre y misma hora de inicio (±5 min). El
  emparejamiento usa la biblioteca de cada momento con sus nombres en los cinco idiomas y los alias. RPE de
  Hevy → RIR = 10 − RPE; pesos de Lyfta en kg.
- **Calculadora de discos** (`discos.jsx`, `discosPorLado`, desde el ⋮ de los ejercicios con barra; barra de
  20 kg o 45 lb) y **carpetas de rutinas** (`rutina.carpeta`, texto opcional que solo agrupa la lista; una
  rutina sin carpeta se ve como siempre).
- **Gimnasio** (G2): campo opcional al terminar (`sesion.gimnasio`, texto libre, con las cadenas habituales en
  España de `GIMNASIOS_HABITUALES` como sugerencia) y gimnasio habitual en los ajustes (`ajustes.gimnasio`),
  que sale ya puesto. Sin ubicación (su viabilidad está en `local/ideas/registro-2026-10-25.md`).
- **Superseries** (G11): `superserie: id` en cada ejercicio de la rutina y de la sesión; los **seguidos** con
  el mismo id forman el grupo (2 o más), así que reordenar no deja restos (`gruposSuperserie`, `grupoDe`,
  `unirSuperserie`, `separarSuperserie`, `superserieCon` en `entreno-sesion.js`). Se crean con
  «Superserie con…» en el ⋮ de cada ejercicio, de la sesión y del editor (`HojaSuperserieCon`, `superserie.jsx`): se elige el otro, esté donde esté, y se coloca
  detrás del grupo; franja mostaza y «Superserie N». Al marcar una serie, el foco va por rondas
  (`ordenDeSeries`/`siguienteSerie`: A1 B1 A2 B2…). Cada ejercicio conserva su descanso. Crear o deshacer una
  durante el entreno cuenta como cambio de la rutina; las importadas llegan con el mismo modelo.
- **Capas a pantalla completa**: `CapaCompleta` en `ui/entreno/comun.jsx`; la hoja y los botones, en `ui/comun/` (`navegacion.md`)
  (`comun.jsx` también tiene los formatos: fechas con el idioma, con tablas propias de meses y días para
  cuando el navegador no trae gallego o euskera, unidades de pantalla y duraciones; los números, de `ui/comun/numeros.js`).
- **Avisos** de actividad y de grupos sin entrenar: en `cuerpo.md` (su lógica está en `informes.js`; su
  estado, en `catalogo.aviso`).
