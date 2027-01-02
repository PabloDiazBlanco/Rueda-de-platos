# Navegación

Léelo antes de tocar `ui/inicio/` (el inicio y sus carpetas), `ui/marco/` (navegación, cabecera, barras de abajo), `ui/pantallas.jsx`,
`ui/estado/navegacion.js`, el «atrás» o una ventana nueva. El porqué de todo está en `local/ideas/inicio-escritorio/diseno.md`: el de la pila y el
«atrás», en §1; el del inicio, las barras y la cabecera, en §2; el de las ventanas y las páginas del inicio, en §4.

## Archivos

- `ui/marco/navegacion.js` (sin JSX): la única descripción de la navegación: qué pantallas hay, de quién cuelga cada una, cómo se titula, y
  qué iconos hay, en qué orden salen de serie en el inicio y en sus carpetas, y qué lleva cada barra.
- `ui/inicio/`: `inicio.jsx` (los iconos), `ventanas.jsx` (la pista con sus páginas), `medida.js` (cuántas filas caben), `pagina.js` (en qué página se
  está), `parada.js` (que la pista se pare en ella), `puntos.jsx` (los puntos de debajo), `carpeta.jsx` (cerrada y abierta), `icono.jsx` (el icono, el
  punto rojo y el candado), `dibujos.jsx` y `trazos.js` (los dibujos, los del boceto), `tema.js` (sus colores) y `fondos.js` (los ocho fondos). Y para
  ordenarlo, `ordenar.jsx` (lo que solo se ve entonces), `arrastre.js` (los gestos) y `anadir-acceso.jsx` (la hoja de los accesos directos).
- El buscador de apps: `ui/inicio/panel-buscar.jsx` (lo que se ve), `indice.js` (qué hay en él), `boton-buscar.jsx` (el botón que no se ve),
  `ui/estado/buscador.js` (`useBuscador`: cuándo se abre), `ui/comun/deslizar.js` con `logica/gestos.js` (el dedo y la rueda), y `ui/estado/mas-usado.js` con
  `logica/mas-usado.js`. Abajo, «El buscador».
- `logica/inicio-disposicion.js` (qué iconos se pintan y dónde, con lo guardado, en qué páginas, y cómo se mueven), `logica/apariencia-operaciones.js`
  (cómo se guarda), `ui/estado/apariencia.js` (`useApariencia`) y `ui/estado/ordenar.js` (`useOrdenar`): abajo, «El inicio a tu gusto» y «Ordenar los iconos».
- `ui/pantallas.jsx`: la tabla destino → pantalla. Las de cada área están en su archivo de `ui/pantallas/` (`nutricion`, `entreno`, `cuerpo`,
  `informes` y `general`), y este las junta.
- `ui/estado/navegacion.js` (`useNavegacion`): por dónde va la persona. Lo monta `app.jsx`. Usa la pila (`logica/pila-navegacion.js`), la
  historia del navegador (`ui/estado/historia.js`, con las cuentas en `logica/historia-pasos.js`) y la pregunta
  (`ui/comun/salir-sin-guardar.jsx`).
- `ui/comun/atras.js` (qué se cierra con «atrás»), `ui/comun/ventana.js` (lo que tienen en común las ventanas), `ui/comun/a-medias.js` (qué se
  perdería) y `ui/comun/recordado.js` (lo que recuerda cada pantalla).
- `ui/marco/barra-inferior.jsx`, `ui/marco/cabecera.jsx` (con `Shell`).
- `ui/comun/explicacion.jsx` (la nota de una pantalla) y `ui/comun/explicaciones-vistas.js` (cuáles se han quitado): abajo, «Las explicaciones».

## Reglas de esta área

- **Al añadir una pantalla**: su destino en la tabla de su área (`ui/pantallas/`) y su entrada en `DESTINOS_NAV` (`navegacion.js`), con su título y su madre (`padre`) o la
  pestaña de la que es raíz. Si no cuelga de otra, necesita además un icono o una pestaña por donde llegar. Si se olvida, lo marca `validacion/`
  (grupo «Navegación»).
- **Al añadir un icono o una pestaña**: su entrada en `ICONOS`, con su dibujo (`trazos.js`), su color (`tema.js`), y su nombre en
  los cinco idiomas si no es el de su pantalla; y su sitio en `DE_SERIE` (el inicio o una carpeta) o en `BARRAS` (cinco pestañas como mucho). El
  mismo grupo comprueba que nada queda sin dibujo, sin sitio o repetido, y que todas las claves de la navegación existen en los cinco diccionarios.
- **Una pantalla o un icono nuevos salen solos en el buscador**, y necesitan sus otras palabras: `buscar.<destino>` o `buscar.<clave del icono>`, en los cinco
  idiomas (abajo, «El buscador»). Si la pantalla no se puede abrir sin decirle cuál (una rutina, un ejercicio), `conDatos: true` en `DESTINOS_NAV`, y no sale.
- **La clave de un icono o de un fondo no se cambia nunca**: es lo que se guarda en la cuenta. `validacion/` tiene las dos listas escritas a mano.
- **Los nombres de las barras se ven siempre y enteros**, también a 320 px y en los cinco idiomas. `ci/pruebas-app/inicio.spec.mjs` los mide: si uno
  nuevo no cabe, se acorta el nombre, no la letra. En la del inicio, donde se ponen accesos directos de nombre largo, se parten en líneas; una palabra que
  a 320 px no quepa en su sitio (unos 60 px) lleva en su texto un guion opcional (`\u00AD`) por donde se corta bien. Con la letra grande, una palabra larga
  ensancha ese sitio, pero **solo hasta lo que mide con el hueco «Poner aquí» al lado**: si no, se partiría al empezar a ordenar, la barra crecería y los
  iconos podrían cambiar de página. Con los cuatro de serie no hay más sitio que ese, y por eso «Ajus-tes» lleva el guion también.
- **Una pantalla que haya que explicar** no pone su propio texto de entrada: lleva su clave en `explicacion` de `DESTINOS_NAV`, y de lo demás se
  encarga `app.jsx`. **Un aviso de salud, de privacidad o de seguridad nunca va ahí**, porque se podría quitar (abajo, «Las explicaciones»).
- **Ninguna pantalla repite su título por dentro**: lo pone la cabecera, y es el único `<h1>`.
- **Un formulario cuenta como a medias por lo que ha cambiado**, no por estar abierto: si no, «¿Salir sin guardar?» sale sin nada que perder.
- **Desde una pantalla se navega con `entrar` y `volverA`** (van en `ctx`), y **ninguna pinta su propia flecha**: la pone `app.jsx`.
- **Una ventana, hoja o capa nueva** se hace con las cajas de siempre (`ModalShell`, `CapaCompleta`, `HojaInferior`, `MarcoPanel`), que ya se
  cierran con «atrás» y con Escape (la hoja y lo que lleva dentro, en «Las piezas comunes»). Una pieza propia que se pueda cerrar o que tenga pasos por dentro llama a `useAtras`.
- **Una ventana que se rellena sin teclado** (botones, listas) tiene que decir cuándo tiene cambios (`hayCambios`): si no, «atrás» la cierra sin
  preguntar.
- **Nunca `history.pushState` fuera de `ui/estado/historia.js`**, ni sin un toque de la persona (abajo, «Volver atrás»).
- Capas a pantalla completa: `useBloqueoScroll` (regla en el `CLAUDE.md` raíz). Las capas `z-index` están
  abajo.

## Cómo funciona

La app abre en el **inicio**, y todo lo demás se abre desde él:

| Dónde está | Qué tiene | Barra de abajo |
|---|---|---|
| Carpeta Nutrición | Menús, ¿Qué tengo?, Compra (con «Limpieza y casa»), ¿Qué cocino?, Platos (la mesa puesta y sus nueve partes), Combinaciones y Catálogo | Menús, Compra, ¿Qué tengo?, Platos, Catálogo |
| Carpeta FitDraft | Entrenar, Rutinas, Ejercicios, Historial y Progreso | Los mismos cinco |
| Carpeta Cuerpo | Peso (y de ella, «Tu progresión»), Sueño y Pasos | Los mismos tres |
| Icono Informes | Los del mes (Nutrición y Entreno, desde sus tarjetas), Cruzados y Constructor | Informes, Cruzados, Constructor |
| Iconos Período y Premium | Cada uno, su pantalla | — |
| Accesos directos | «Menú de hoy» y «Empezar entreno», de serie; y otros nueve que se pueden poner | La de donde llevan |
| Barra del inicio | Perfil (con sus tarjetas, la primera la del avatar), Avatar (`fitdraft-gimnasio.md`, «El muñeco»), Ajustes (con sus siete apartados, `ajustes.md`) y Ayuda (con Compartir) | — |

- **Menús son dos pantallas**, `menu` y `menu-simple`, las dos raíces de la misma pestaña: se pasa de una a otra con «Completo / Simple», arriba (`empezar`), y el
  buscador encuentra cada una por su nombre.
- **Raíces y lo que cuelga de ellas**: una raíz se abre desde su icono o su pestaña, sin flecha; lo demás, desde la tarjeta de su raíz, y la flecha
  vuelve a ella también si se llega por un enlace. Combinaciones y «¿Qué cocino?» son raíces sin pestaña propia: resaltan la de Platos, porque
  también tienen allí su tarjeta.

- **Las tablas** (`navegacion.js`, que no importa nada: también la leen las pruebas): `DESTINOS_NAV` dice de cada pantalla su título, de quién
  cuelga y qué la explica; `ICONOS`, a dónde va cada icono, con qué dibujo y qué marcas puede llevar; `DE_SERIE`, dónde está cada uno; `BARRAS`, las pestañas de cada
  barra, que son esos mismos iconos. De ahí salen `antepasadosDe`, `tituloDe`, `explicacionDe`, `barraDe`, `pestanaDe`, `iconosDe`, `conCandado` y `marcasDe`.
- **La pila** (`logica/pila-navegacion.js`): las pantallas que hay debajo de la que se ve. La primera es la **base** (`BASE`), donde abre la app
  (`inicio`), y no se quita nunca. No se guarda: al recargar se empieza en ella. Tope de 20 pasos (se olvida el más antiguo después de la base).

| Función | Quién la usa | Qué hace |
|---|---|---|
| `empezar(destino, params)` | Un icono, la barra, la casita, un aviso pulsado | Olvida lo recorrido: queda la base, de quién cuelga la pantalla y ella. Hacia la base, solo ella |
| `entrar(destino, params)` | Un enlace dentro de una pantalla | Un paso más |
| `volver()` | La flecha y el «atrás» | Un paso menos |
| `volverA(destino, params)` | La pantalla al terminar (guardar una rutina, borrar un entreno) | Vuelve a ese destino si está debajo; si no, como `empezar`. **Nunca pregunta** |
| `abrirLoGuardado(destino, params)` | El entreno en curso, al guardarse | Como `empezar`, y pregunta: debajo de su capa puede haber una rutina a medias |

`volverA` y `abrirLoGuardado` no hacen nada si mientras tanto se ha cambiado de pantalla: borrar un entreno espera a la red, y un aviso que
esperaba a que se terminara el entreno manda sobre el detalle.

- **La flecha** («← Rutinas»), arriba y en un solo sitio (`app.jsx`), dice el título de la pantalla de debajo. No sale si debajo solo está el
  inicio: para eso está la casita. Hace lo mismo que el «atrás».
- **Cada pantalla vuelve como se dejó**: la altura de la página la guarda la pila, y lo elegido en ella (una búsqueda, los filtros, el mes), la
  propia pantalla con `useRecordado(clave, inicial)` en vez de `useState`. Dura mientras el paso siga en la pila: al abrirla desde la barra o un
  icono, empieza limpia y arriba del todo. También vale para una pieza que se quita y se vuelve a poner sin salir de la pantalla (la lista de cada
  menú en Compra): se lee lo último apuntado, no lo que había al entrar. Si al volver aún no ha cargado lo suyo y es más corta, se queda hasta donde llegue.
- **Desde una notificación** (`useAvisoPulsado` en `app.jsx`; el recorrido entero, en `backend.md`, «Notificaciones push»): se navega a la
  pantalla de la que habla, dejando un entreno en curso en su pastilla, sin terminarlo. Va con `empezar` y `deNuevo`:
  la pantalla se monta otra vez aunque ya se estuviera en ella (su `key` es la `visita` de `useNavegacion`, que cambia con cada movimiento), y así
  lleva a su día un menú que ya estaba abierto en otro.
- **Algo a medias** (`ui/comun/a-medias.js`): cambiar de pantalla borra lo que solo vive en ella, así que el aviso pulsado espera a que se
  guarde o se cierre (10 minutos como mucho; después se olvida). `ModalShell` y `CapaCompleta` cuentan siempre, **salvo con `soloVer`**, para
  las que solo enseñan algo o guardan cada cosa al tocarla (la hoja de una comida, la lista de la compra). Una pantalla o una hoja con un
  formulario propio lo dice con `useAMedias(condición)` o, si sigue en pantalla después de guardar, con `useSinGuardar(valores)`. Lo que se
  guarda al salir del campo se guarda al irse. No cuentan los filtros, las búsquedas ni el montaje del constructor de informes. Irse a otra
  pantalla con la barra, la casita o un icono olvida el aviso que esperaba (`alMoverse` de `empezar`); contestar «Seguir aquí», no.
- **«¿Salir sin guardar?»** sale al irse con algo a medias: por la flecha, el «atrás», la barra, la casita o un enlace. «Seguir aquí» (y
  «atrás», Escape o tocar fuera de la pregunta) deja todo como estaba. No sale con `volverA`, ni con la × de una ventana o al tocar fuera de ella.
- **El inicio** (`ui/inicio/inicio.jsx`): cuatro iconos por fila, en las páginas que haga falta (abajo, «Las ventanas y las páginas del inicio»). Lo que hay y en qué orden lo dice `DE_SERIE`, si la persona no lo ha
  cambiado (abajo, «El inicio a tu gusto»); con `soloMujer` (Período), solo con
  perfil de mujer (`visibleCon`), y sin él los demás corren un sitio.
- **Una carpeta** enseña en pequeño sus cuatro primeros iconos y se abre en una hoja encima de todo. Se cierra tocando fuera, con «atrás» y con
  Escape, y el foco vuelve a ella; mientras está abierta, el tabulador no sale de la hoja. Lo de detrás se oscurece y se desenfoca, porque el
  título de la carpeta cae sobre los nombres de los iconos. No se queda abierta debajo de la pantalla a la que se va.
- **Los accesos directos**: «Empezar entreno» abre Rutinas, también con un entreno a medias (para seguirlo está su pastilla). «Menú de hoy» abre el
  último menú que se ha usado en este aparato (`menuDeHoy` en `ICONOS`; `destinoMenuDeHoy`, `logica/menu-en-uso.js`: el mismo del que Compra saca la lista), igual que
  el icono y la pestaña Menús. Si no hay ninguno, el último que se abrió o, en un aparato nuevo, el completo. Los demás llevan a una pantalla, la misma que su icono. Se distinguen solo en el nombre que lee un lector de pantalla («…, acceso
  directo»).
- **A dónde va un icono** lo dice `destinoDelIcono` (`ui/estado/menu-en-uso.js`), y lo abre una sola función, `irAlIcono` (`app.jsx`): la usan el inicio,
  las carpetas, la barra y el buscador, porque el mismo icono puede estar en cualquiera de los cuatro. También es la que lo apunta para «Lo más usado».
- **Las marcas**: el **punto rojo** sale en ¿Qué tengo? y en su carpeta cuando algo de la despensa se está acabando (`alertasStock`,
  `logica/despensa.js`), aunque su aviso se haya cerrado por hoy; en la barra, solo en la del inicio: en la de Nutrición ya se está dentro. El **candado** sale en lo que es premium (icono, pestaña y tarjeta) solo cuando ya se sabe que no se tiene (`sabido` de `usePremium`): si
  no, a quien paga le parpadearía al abrir. Son adornos: a quien usa lector de pantalla se lo dice el nombre del botón. Lo premium se abre igual, y
  dentro explica qué es.
- **La barra de abajo** (`ui/marco/barra-inferior.jsx`) es una sola pieza con dos aspectos: la del inicio, una banda verde pegada abajo; las de las
  áreas, una píldora de papel que flota, con la pestaña en la que se está resaltada. Cada pestaña ocupa lo que mide su nombre, que va debajo del
  dibujo. Tocar una lleva a su raíz. Período, Premium, Perfil, Avatar, Ajustes y Ayuda no tienen barra dentro. Se esconde mientras un campo de texto tiene
  el foco (`useEscribiendo`: el teclado del móvil la subiría encima). La de las áreas flota, y `<main>` deja libre abajo lo que ocupa (`ALTO_BARRA`), que
  es también donde se apoya la pastilla del entreno en curso. **En el inicio no flota ninguna de las dos**: están en el pie (`PIE_DEL_INICIO`), al final
  de la página, y se miden.
- **Cabecera** (`Header`, `ui/marco/cabecera.jsx`): la casita, el título de la pantalla (`tituloDe`) y, debajo, cómo va el guardado; en el inicio, sin
  casita y con el día delante. A la derecha, solo en las pantallas con explicación, el «?». Se queda fija arriba. Al cambiar de pantalla el foco va al título, para que un lector de pantalla diga dónde se está.
  Lo que se trae a la vista con `scrollIntoView` no queda detrás de ella (`scroll-padding-top`, en `Shell`: lo más alta que
  llega a ser).
  - **El guardado** (`estadoGuardado`), uno solo para los datos principales y lo que va por el motor de sincronización (R4): «Sin guardar», «Se
    guardará al volver la conexión» (con la nube tachada), «Guardando…» o «Guardado» (`sincronizacion.md`, «Lo que ve la persona»).
- **Aviso discreto** (`ui/comun/aviso-motor.jsx`, R4): un cambio descartado porque lo que editaba se había borrado
  en otro aparato (D-R4-2). Abajo, encima de la barra, sin tapar nada que se pueda tocar, y se va solo.
- **Cerrar sesión** (`ui/comun/cerrar-sesion.jsx`, con una confirmación breve) está en Ajustes → Mi cuenta y, en
  pequeño arriba a la derecha, en las pantallas de antes de la app («Antes de empezar», asistente de perfil y
  cuestionario), por si se ha entrado con otra cuenta. Lo cierra `window.signOutUser` (`auth-bootstrap.jsx`). Con
  cambios del motor aún sin enviar, la confirmación lo dice y deja esperar a que salgan o cerrar igualmente (D-R4-4).
- **«Antes de empezar»** (`ui/onboarding/antes-de-empezar.jsx`) no es una pantalla de `PANTALLAS`: la pinta
  `auth-bootstrap.jsx` antes de montar la app, sin cabecera ni barra (`arquitectura.md`, «Cuentas»).

## El inicio a tu gusto

Lo que cada persona cambia de su inicio va con la cuenta (`apariencia`, en `data-v1`: `diccionario-datos.md`, 5.8) y se ve igual en todos sus
aparatos: el fondo, en Ajustes › Pantalla de inicio; y qué iconos hay y dónde, ordenándolos (abajo). **A quien no ha tocado nada no se le dice nada** fuera
de Ajustes, y abrir la app o mirar no escribe nada.

- **Lo guardado no se corrige nunca**: `disposicion` y `fondoPuesto` deciden qué se pinta con ello, y lo que no entienden se queda como estaba. Puede
  ser de una versión más nueva de la app, en otro aparato.
- **`disposicion(orden, { iconos, inicio, barra, seVe })`** da `{ ventanas, barra }`. Un icono que no existía cuando se guardó el orden va al final de
  la última ventana (o a la barra, si es de los suyos y cabe). **Un acceso directo que no está es que se ha quitado**, y no vuelve solo. Uno que
  ahora no se ve (Período) guarda su sitio. En la barra, cinco como mucho y ninguna carpeta: lo que no puede estar pasa al final. Los iconos y su
  sitio de serie se los da `catalogoDelInicio(perfil)` (`navegacion.js`). Cada ventana es `{ ventana, claves }`, y **`ventana` es su puesto en lo
  guardado**, no el que ocupa en pantalla: una que se queda sin nada que enseñar (la que solo tiene Período, para quien no lo ve) no se pinta, y las de
  después no cambian de número. Es el que hay que usar para guardar algo en la que se está viendo.
- **Los fondos** (`FONDOS`): ocho, con dibujitos o sin ellos; de serie, Crema con dibujitos. Son CSS, sin imágenes que descargar: los dibujitos son
  los de los iconos, en un SVG que se repite (`mosaico`). Solo cambian el inicio: en las demás pantallas `Shell` pinta el papel de siempre.
- **Un fondo nuevo**: su entrada en `FONDOS`, su nombre (`ajustes.fondo.<clave>`) en los cinco idiomas y su clave en la lista de
  `validacion/fondos-pruebas.js`. **Los nombres de los iconos se tienen que leer encima** (contraste de 4,5 a 1, también sobre un dibujito): lo
  calcula ese archivo. Los `puntos` no entran en esa cuenta porque son motas, y el mismo archivo comprueba que no crezcan. `detras`, el color del borde
  del punto rojo, tiene que ser uno de los que se ven.
- **Con `oscuro`**, los nombres van en blanco y con sombra, y los iconos sueltos, con una raya fina y clara por dentro (`borde`, de `pintura`): sin ella,
  el de las pesas se confundía con el fondo. Las carpetas no la necesitan, porque son de papel claro. En los demás fondos no hay raya.

## Ordenar los iconos

Se empieza manteniendo pulsado un icono (550 ms sin moverse más de 7 px) o en Ajustes › Pantalla de inicio, y se termina con «Listo», «atrás» o Escape. **Cada
movimiento se guarda al hacerlo**; entrar, mirar y salir no guarda nada.

- **Todo se puede hacer de dos maneras.** Arrastrando; o tocando un icono y después otro (se cambian de sitio), un punto o una flecha (va a esa página) o
  el hueco de la barra. La segunda es la del teclado y la del lector de pantalla: los botones dicen qué harían («Poner aquí, en el sitio de Premium, 6 de
  8»), el foco va con el icono que se mueve, y se dice dónde ha quedado.
- **Quién hace qué**: los movimientos son funciones puras (`mover`, `intercambiar`, `ponerAcceso`, `quitarAcceso`, `soltar`... en
  `logica/inicio-disposicion.js`); `opOrdenar` los convierte en la operación que se guarda; `useOrdenar` tiene lo que dura mientras se ordena (qué se ha
  elegido, qué se arrastra, las ventanas vacías) y dice qué hay que pintar, también a la barra; y `arrastre.js` solo sabe del dedo.
- **Un movimiento va por clave y sobre lo guardado**: qué icono y delante de cuál, nunca en qué puesto. En lo guardado hay cosas que no se ven (Período,
  lo de una versión más nueva), y se quedan donde estaban. Por lo mismo, si llega el orden de otro aparato con un icono en el dedo, el movimiento se vuelve
  a hacer sobre el nuevo.
- **Al ordenar no cambia nada de página.** Nada de lo que sale quita alto: «Listo» va en la cabecera; «+ Añadir» y «+ Ventana», a los lados de los puntos; el
  contorno y la ×, por fuera del icono; y el aviso flota encima de los puntos. **Algo nuevo en este modo** tiene que cumplirlo: lo comprueba
  `ci/pruebas-app/ordenar.spec.mjs`, que mide cada icono antes y después en los cinco idiomas.
- **El botón que se pulsa tiene que ser el mismo al empezar a ordenar**, o el gesto se perdería. Por eso su caja (`Celda`) está siempre. Al arrastrar, el
  icono se queda en su sitio, casi transparente, y al dedo lo sigue una copia: al pasar de página el de verdad es otro botón (los toques los sigue
  recibiendo la caja del primero, y ahí se escuchan). Si otro aparato quita ese acceso directo mientras tanto, se deja de llevar.
- **El clic de soltar no es de nadie** (`sinClic`): elegiría el icono, o lo abriría. Se espera un momento a que llegue, y se deja de esperar en cuanto se vuelve
  a pulsar: con la página ocupada los relojes se retrasan, y se perdería el toque siguiente, que es bueno.
- **Se queda en la página que se está viendo**, aunque de ella se vaya el icono: al dejarlo con «atrás», al quitar un acceso, si una carpeta no puede ir a la
  barra y al terminar en una ventana vacía (`quedarse`, `cercano`).
- **En el borde** (24 px), a los 420 ms se pasa a la página de al lado, y si no se aparta el dedo, a la siguiente cada 900. Después de la última se hace una
  ventana nueva, si en la suya queda alguno. En la barra no hay borde: sus iconos llegan hasta él.
- **«Atrás» con un icono en el dedo** lo deja donde estaba, sin salir de ordenar. Es el mismo `useAtras`: al empezar a ordenar no se crea ninguna entrada
  de la historia que no venga de un toque.
- **La barra general**: de uno a cinco. Con sitio hay un hueco, «Poner aquí»; llena, se cambia por el que se toque o por el que se suelte encima. El último no
  sale de ella, y las carpetas no van: vuelven a su sitio, y se dice por qué. **Todas sus casillas miden lo mismo**: si cada una midiera lo que su nombre,
  al cambiar dos de sitio volvería a quedar debajo del dedo la de antes, y el icono que se lleva bailaría entre las dos.
- **Los accesos directos** son lo único que se pone y se quita. Los iconos y las carpetas solo se mueven: así ninguna pantalla se queda sin forma de llegar.
- **La × no le quita sitio al icono**: dentro de su cuadro es solo el círculo rojo, y lo que le falta hasta los 44 px lo tiene por fuera, sin llegar al dibujo
  del de al lado. Por eso el botón no recibe toques, y sí lo que lleva dentro (`Quitar`, `ui/inicio/ordenar.jsx`). Desde ella también se arrastra: quita solo
  si el dedo no se ha movido. Al arrastrar no cuenta como sitio, porque asoma por encima del de al lado.
- **El aviso encuentra siempre su caja vacía** (`AvisoDeOrdenar`): el texto se pone 150 ms después. Un lector de pantalla no lee una caja que aparece ya con su
  texto, y es lo que pasaría al entrar desde Ajustes; ni un texto igual al que había, como la misma negativa dos veces seguidas.
- **Las ventanas**: cinco como mucho. Una recién añadida solo existe en la pantalla hasta que se le pone algo, y «Listo» quita las que sigan vacías. Una que
  se queda sin iconos se va al guardar; mientras se arrastra conserva su número (`sinVentanasVacias`).
- **Los iconos no tiemblan**, tampoco con el movimiento activado: marea, y no hace falta para entender qué se puede mover.

## Las ventanas y las páginas del inicio

Una **ventana** es donde la persona puso un icono, y va en la cuenta. Una **página** es lo que cabe en su pantalla: una ventana se parte en las que hagan
falta y se pasa de una a otra de lado. **El inicio nunca se alarga hacia abajo.** El reparto no se guarda, porque en otro móvil caben otros iconos.
Con lo de serie, los ocho caben en una página, y entonces no hay puntos ni nada que diga que hay páginas.

- **Qué cabe** (`usePaginas`, `ui/inicio/medida.js`): el alto de la pantalla menos el de la cabecera, el aviso de la política, los puntos y el pie (la
  barra y la pastilla del entreno), entre lo que mide una fila (`filasQueCaben`, `enPaginas`). Se cuenta antes de pintar y cada vez que algo de eso cambia
  de tamaño (`ResizeObserver`): al girar, al salir la pastilla, con la letra más grande.
- **Nada de lo que se mide puede depender de cuántas filas salgan**, o sería una rueda sin fin. Por eso no se mide la pista; el sitio de los puntos está
  siempre, también con una sola página; y el alto es el de la pantalla con la barra de direcciones a la vista (`100svh`), que no cambia al esconderse
  esa barra. **Algo nuevo que ocupe sitio en el inicio** va dentro de una de esas cajas, o en una más que se mida.
- **Todas las filas miden lo de la del nombre más alto**: así un nombre de dos líneas no hace que en una página quepa una fila menos que en otra.
- **La página solo se desplaza hacia abajo** cuando no cabe ni una fila: se pinta una por página y el pie sigue a la vista. Pasa con el móvil tumbado, y no es
  raro: sin entreno hacen falta unos 310 px de alto, y con la barra de direcciones a la vista muchos dejan menos; con un entreno en curso o con la letra
  grande, antes. Ahí los márgenes de lo que se trae a la vista (`scroll-padding`) son lo que miden la cabecera y el pie. En los demás casos no se
  mueve nada: `html` lleva la clase `inicio-quieto`.
- **`100vh`** es más de lo que se ve en un móvil con la barra de direcciones a la vista. Lo piden `html`, `body` y `#root` (`index.html`) y `Shell`. En el
  inicio, `Shell` mide `100dvh` y los otros tres, lo que mida él (la clase `en-el-inicio`). En las demás pantallas todo sigue igual.
- **La pista** (`ui/inicio/ventanas.jsx`) la mueve el navegador, con `scroll-snap`: para pasar de página no hay código de gestos. Va de lado a lado de la pantalla y es
  transparente, porque el fondo es de `Shell` y no se mueve con ella. Con «reducir movimiento» pasa de golpe.
- **En qué página se está** (`usePagina`, `ui/inicio/pagina.js`) se recuerda por su primer icono y su ventana, y dura lo que el paso (`useRecordado`):
  se vuelve a ella con la casita y con «atrás», y al abrir la app se empieza en la primera. **Solo se apunta cuando la persona cambia de página o mueve un icono**: al
  girar el móvil se enseña la página donde ha caído ese icono, y al girar otra vez, la de antes.
- **Si se recoloca mientras se está moviendo** (`useParada`, `ui/inicio/parada.js`), el movimiento sigue aunque se la coloque de golpe. No se apunta por
  dónde pasa y, al pararse (`scrollend`), se la vuelve a poner en su página, hasta que lleva un segundo quieta: no basta con el aviso, porque Chrome a
  veces lo da varias veces y a veces ninguna. El dedo, la rueda, un punto o el tabulador cortan esa espera. En un navegador sin `scrollend` no se hace
  nada de eso.
- **Los puntos** (`ui/inicio/puntos.jsx`): uno por página, de 44 px. Si no caben (con 320 px, a partir de ocho), «3 de 9» entre dos flechas. Los que no
  son el de la página que se ve llevan menos fuerza (`FUERZA_DEL_PUNTO`, `fondos.js`), pero se tienen que distinguir en los ocho fondos.
- **Con el teclado** el tabulador recorre todos los iconos, y la pista va detrás. Cada página es un grupo con su nombre («Página 2 de 3»), y un lector de
  pantalla lo dice al cambiar. En los textos se dice «página» porque es lo que se ve; «ventana» es la de la persona. Un icono que cambia de página es
  otro botón: si tenía el foco, lo recibe el nuevo (`useNoPerderElFoco`). Y si era de un punto que ya no está, el de la página que se ve.
- **`touch-action` no se hereda dentro de la pista**, porque se desplaza ella: quien ponga un gesto propio en el inicio tiene que decirlo en ella y fuera.
  Lo llevan los iconos mientras se ordenan (`pinch-zoom`, en `ui/inicio/ordenar.jsx`): un dedo los arrastra a ellos, y no a la página; con dos se
  sigue ampliando la pantalla. Y el inicio entero, por el buscador (`pan-x pinch-zoom`, en `Shell`; abajo), que necesita también `useSinImpulso`.

## El buscador

Deslizando un dedo hacia arriba en el inicio se abre un panel con **todas las apps**, lo más usado arriba, y un campo que encuentra apps, pantallas, accesos
directos y ajustes. No busca platos, alimentos ni ejercicios: cada uno tiene ya el suyo. **No tiene ningún botón a la vista, a propósito.**

**Cómo se abre** (`ui/estado/buscador.js`)

| Con qué | El foco va | Notas |
|---|---|---|
| Un dedo hacia arriba, desde cualquier parte del inicio | Al panel: en el campo saldría el teclado y taparía los iconos | 60 px o más, el doble de alto que de ancho; se mira dónde se suelta |
| La rueda del ratón o dos dedos en un panel táctil, hacia abajo | Al campo | 60 px sumados; con Control se amplía la página y no cuenta |
| «Buscar en la app», un botón que solo aparece con el foco del teclado, tras la cabecera del inicio | Al campo | También lo dice un lector de pantalla |
| La fila «¿Dónde está...?» de Ayuda | Al campo, o al panel si se toca con el dedo | El gesto lo cuenta la explicación de esa pantalla, y ningún otro sitio |

- **Se abre al soltar el dedo, y nunca antes.** «Nunca se crea una entrada sin un toque de la persona» (abajo, «Volver atrás»), y para el navegador el toque es
  soltar: abierto a medio gesto, «atrás» saldría de la app. Un segundo dedo lo anula, y también que el móvil se quede con el dedo (`pointercancel`: una llamada,
  su propio gesto desde el borde).
- **`touch-action: pan-x pinch-zoom`** en el inicio (`.marco-inicio` y `.pista-inicio`, en `Shell`) es lo que lo hace posible: con `auto`, el navegador se queda el
  dedo para desplazar la página, manda `pointercancel` y no hay toque. Pasar de página de lado y ampliar con dos dedos siguen siendo suyos. Con
  eso tampoco le llega un dedo hacia abajo: donde se recargaba la página tirando de ella, en el inicio ya no.
- **Donde va esa regla va también `useSinImpulso`** (`ui/comun/deslizar.js`): en el inicio, desde `Shell`, y en la franja del buscador. Al soltar un dedo que va
  deprisa, Chrome cuenta con que la página siga moviéndose, aunque la regla no la deje, y hasta un segundo largo después gasta el primer toque en pararla: se
  abría el buscador, se tocaba una app y no pasaba nada. Por eso la página se queda con el dedo que empieza a lo alto (`preventDefault` en `touchmove`; soltar
  sigue siendo un toque). No con el que va de lado, ni con dos, ni con la pantalla ampliada, ni si la página se desplaza. **Lo que se abre encima del inicio se
  pinta dentro de él**, y se desplaza como siempre: se mira si entre el dedo y la zona hay algo que se desplace a lo alto, y no si lleva `role="dialog"`, que
  no lo llevan todas las ventanas.
- **No se abre** si no hace falta o molestaría: con una carpeta, una ventana o una pregunta abiertas y mientras se ordena (`hayAlgoAbierto`, `ui/comun/atras.js`);
  con la pantalla ampliada, donde un dedo sirve para moverse por ella (`html.ampliada`, y entonces `touch-action: auto`); y cuando no cabe ni una fila de iconos
  y la página se desplaza (`laPaginaEstaQuieta`), que con el móvil tumbado es lo normal: ahí quedan el botón y la fila de Ayuda. Tampoco con la bienvenida de
  la primera vez encima: se pinta aparte (`auth-bootstrap.jsx`) y no avisa de que está, así que el gesto solo vale **si se hace dentro de `#root`**.
- **La rueda no es un toque** para el navegador: la entrada de la historia espera al siguiente. Después de abrir, cerrar o llegar al inicio no cuenta hasta que
  lleva 200 ms quieta, porque la inercia sigue llegando.
- **Se cierra** con la ×, «atrás», Escape o deslizando hacia abajo desde la franja de arriba (el campo y la ×). Desde la lista no: ahí el dedo la desplaza. A la
  primera, aunque haya algo escrito.
- **Vale para la visita en la que se abrió** (`nav.visita`): un aviso pulsado se lo lleva. Al elegir algo se empieza de nuevo, como con cualquier icono: «atrás»
  lleva al inicio, sin el panel. Un ajuste se abre con Ajustes debajo.

**Qué hay en él** (`ui/inicio/indice.js`), todo sacado de las tablas de `navegacion.js` y de `ui/ajustes/indice.js`:

- **Sin escribir**, los iconos por grupos: cada área, los generales y los accesos directos, menos los que se llaman igual que su app. Con sus candados y su
  punto rojo. Período, solo a quien lo ve en su inicio. Con la letra del móvil grande, un nombre que no cabe en su columna se parte (`overflowWrap`, solo
  aquí: en las ventanas del inicio, no).
- **Al escribir**, una lista: apps, pantallas sin icono, accesos y ajustes, y en cada parte delante lo que empieza por lo escrito. Debajo del nombre, dónde está.
  Intro abre el primero. La búsqueda es la de Ajustes (`buscarPorPalabras`, `logica/buscar-por-palabras.js`): **solo hay una**.
- **Las otras palabras** (`buscar.<clave>`, en los cinco idiomas; no se ven) son como lo buscaría quien no sabe cómo se llama: «súper», «nevera», «báscula». Las
  del período van **solo** en `buscar.periodo`: es el único sitio que no encuentra quien no lo ve. Y las de un ajuste, en `ajustes.buscar.*`, no en las de su
  apartado, que saldría antes que él.
- **De las pantallas se quitan los destinos de todos los iconos**, se vean o no: si no, Período saldría por ahí a quien no lo ve.
- Un nombre con guion opcional («Combina-ciones») se compara sin él (`tSinCortes`, `logica/i18n.js`).

**Lo más usado** (`logica/mas-usado.js`): hasta cuatro, las más abiertas de los últimos 14 días en este aparato. Con menos de tres distintas no hay fila.

- Cuenta abrir un icono o un acceso (`irAlIcono`), y solo si se cambia de pantalla. No cuentan una carpeta, un ajuste, una pantalla sin icono, la flecha ni un aviso.
- **Período no se apunta nunca, ni sale** (`seCuenta`: nada con `soloMujer`). Es un dato de salud, y esto se queda escrito en el aparato.
- De dos que llevan al mismo sitio (Peso y «Apuntar mi peso», Menús y «Menú de hoy») sale el más abierto.
- Se guarda solo en el aparato, con el uid (`datos.md`, «Claves en el dispositivo»). No va a la nube, a la IA, a los avisos, a la exportación ni al registro
  de errores.

**Las pruebas**: las cuentas y qué se encuentra, en `validacion/buscador-pruebas.js`; el gesto de verdad, en `ci/pruebas-app/buscador.spec.mjs`, y lo
fino (la inercia de la rueda, el foco, la letra grande), en `buscador-detalles.spec.mjs`; tocar enseguida después de deslizar, en `impulso.spec.mjs`. Que en un
móvil no se abra sin querer lo prueba una persona.

## Las explicaciones

Algunas pantallas tienen una nota arriba del todo que dice **una sola cosa**, la que no se ve mirando la pantalla. Se quita con su × y vuelve con
el «?» de la cabecera.

- **Cuál es la de cada una**, en `DESTINOS_NAV` (`explicacion`, una clave `explicacion.*`). La pinta `app.jsx`, entre la flecha y la pantalla: así el
  «?» y la nota no pueden dejar de casar, y ninguna pantalla sabe nada de esto. `validacion/explicaciones-pruebas.js` tiene la lista escrita a mano.
- **Las que dicen lo mismo comparten la clave**, y quitada en una, quitada en todas: la del reparto en % (hidratos, verduras, desayuno, media
  mañana y merienda) y la de los objetivos (Tus datos, y Objetivo y actividad).
- **Dos sitios sin la cabecera del «?»** usan el mismo texto: bajo el fregadero (`ui/despensa/fregadero.jsx`, una ventana) sale la nota de Limpieza y
  casa, que es la misma lista; se quita igual, el foco va a la lista y vuelve con el «?» de esa pantalla. Y en el alta, el paso del reparto de
  comidas lleva la suya siempre escrita, sin ×.
- **En una pantalla premium**, solo para quien lo tiene: a los demás les sale en su lugar qué es, y mientras no se sabe, que se está cargando.
- **Quitada, no vuelve en este aparato** (`fooddraft:explicaciones-vistas`, la lista de claves). No es un dato de la cuenta: en un móvil nuevo salen
  otra vez. En otra pestaña que ya estuviera abierta se va al cambiar de pantalla o con el primer cambio, y no en el momento. Si una pasa a decir otra cosa, con una clave nueva vuelve a salirle a quien había quitado la de antes.
- **El «?» está siempre**, también con la nota a la vista. La trae solo para esa visita: no deshace el haberla quitado. Sube hasta ella (la cabecera
  está a mano al final de una lista larga), le da el foco al texto, para que un lector de pantalla lo lea, y le marca el borde.
- **Al quitarla el foco va al «?»**: si no, se perdería, y así se oye además cómo traerla de vuelta. Nada de esto se anima, así que «reducir
  movimiento» no cambia nada.
- **Lo que se queda fijo, escrito en su pantalla**: los avisos de salud, de privacidad y de seguridad, y lo que dice qué hace un ajuste, un botón o una
  gráfica. En Peso están los dos casos: cada cuánto pesarse es la explicación; que no se verá el número hasta cerrar el ciclo, para no obsesionarse,
  es un aviso de salud y no se puede quitar. En Cruzados y el Constructor, el pie, y en Peso, que la valoración es orientativa (`cuerpo.md`); en el lector de etiquetas, que la
  foto va a Google (`ia.md`). Los de salud y privacidad están apuntados, con su pantalla, en `AVISOS_FIJOS`
  (`validacion/explicaciones-pruebas.js`): **uno nuevo se añade ahí**, y si desaparece del código sale en rojo. Que se vean lo mira
  `ci/pruebas-app/avisos-fijos.spec.mjs` con esos tres.
- **El título tiene que caber al lado del «?»** a 320 px, en los cinco idiomas y con el estado de guardado más largo: puede ocupar dos líneas, pero
  ninguna palabra se sale. Lo mide `ci/pruebas-app/explicaciones.spec.mjs`.

## Volver atrás

El gesto del móvil, el botón ◁ de Android y la flecha del navegador deshacen **una cosa cada vez**: la última ventana abierta, o un paso de la
pila. En la base, sin nada abierto, salen de la app. Escape cierra lo mismo, pero no sale de la pantalla.

- **Qué se cierra** (`ui/comun/atras.js`): cada pieza se apunta mientras está abierta con `useAtras(cerrar, { activo, hayCambios, cuantas })`, y
  «atrás» cierra la última en abrirse.
  - `hayCambios`: antes de cerrarla se pregunta «¿Salir sin guardar?».
  - `cuantas`: cuántos «atrás» se come (el paso 4 del alta, tres: se vuelve de paso en paso, sin preguntar, porque lo escrito sigue ahí).
  - `activo`: para una pieza que siempre está montada o que tarda en irse (los paneles de la nevera).
- **Las ventanas** (`ModalShell`, `CapaCompleta`) lo hacen con `useVentana`. Si no se les dice `hayCambios`, cuenta haber escrito algo dentro con el
  teclado. Como red vale, pero no ve lo que se elige con botones ni sabe si se ha dejado como estaba: las que se rellenan lo dicen ellas, casi
  siempre con `useHaCambiado(valores)` (`ui/comun/a-medias.js`), que compara con lo que había al abrirse.
- **Una ventana con pasos por dentro** (añadir a la despensa, borrar un alimento, «Cambié algo») apunta una pieza más por cada paso, encima de la
  suya: «atrás» vuelve al paso de antes y el siguiente la cierra.
- **La sesión de entreno** se minimiza en su pastilla: no se pierde nada, así que no pregunta. Sus hojas (la nota, elegir ejercicios), sí.

**La historia del navegador** (`ui/estado/historia.js`; las cuentas y su porqué, en `logica/historia-pasos.js`). El navegador solo avisa de un
«atrás» si hay entradas de la página en su historia, así que la app mantiene tantas como cosas se pueden deshacer. Cada una lleva solo un número
(`{ fooddraft: { paso } }`), nunca la pantalla: cerrar una ventana con su × no deja una entrada que luego lleve a un sitio equivocado.

- **Nunca se crea una entrada sin un toque de la persona.** Chrome se salta, al volver, las que se crean sin haber tocado la página, y basta una
  para que el siguiente «atrás» saque de la app se esté donde se esté. Si hacen falta y no hay toque, se espera al siguiente. Moverse por las que ya
  existen (`history.go`) se puede siempre.
- Las que sobran por delante se aprovechan: son solo números.
- **Un cambio de «#»** (la reserva de `sw.js` para un aviso con la app abierta, o la dirección tocada a mano) crea él una entrada. Se numera como
  una más, se le quita la «#» y, como sobra, se retrocede enseguida. `useAvisoPulsado` lee el aviso del propio cambio (`newURL`), no de la
  dirección. Si está esperando a algo a medias y se recarga, se pierde, como el que llega por mensaje.
- Si un `history.go` no contesta en medio segundo, manda la entrada en la que se está de verdad (`alVencer`).
- Varios «atrás» seguidos sobre un formulario a medias abren y cierran la pregunta; nunca lo pierden.
- `page.goBack()` de Playwright no ve el salto de Chrome: por eso `ci/pruebas-app/atras.spec.mjs` cuenta las entradas creadas sin un toque y exige
  cero, también al abrir la app desde un aviso, que es cuando hace falta una sin que nadie haya tocado nada. El gesto en un móvil lo prueba una persona.

## Las piezas comunes

Lo que comparten las pantallas de las tres áreas, en `ui/comun/`. **Antes de escribir un botón, una fila o una hoja a mano, mira si está aquí.** Todas se
tocan en unos 44 px, van con teclado y con lector de pantalla, aguantan la letra grande y solo llevan colores y fuentes del tema. Las props, comentadas
encima de cada pieza; aquí, cuál es para qué. Los casos, en `validacion/piezas-pruebas.js`.

| Archivo | Qué da |
|---|---|
| `hoja.jsx` | `HojaInferior`, `CabeceraHoja`, `OpcionHoja` |
| `filas.jsx` | `Grupo`, `Circulo` y las filas: `FilaEntra`, `FilaDato`, `FilaAccion`, `FilaInterruptor`, `FilaOpciones`, `FilaLista`, `FilaElegible`, `FilaTexto`, `Fila`, `Nota` |
| `botones.jsx` | `BotonPrincipal`, `BotonSecundario`, `BotonTexto` |
| `mas-menos.jsx` | `MasMenos`: un número entre − y +, que también se escribe |
| `linea.jsx` | `LineaArrastrable`: una línea que se arrastra |
| `calendario-30.jsx` | `Calendario30`: los días en círculos, en semanas de lunes a domingo, cada uno con el color de su dato y una leyenda |
| `numeros.js` | `formatoNumero`, `numeroEditable`, `leerNumero` y los pasos, sin React |

`ui/entreno/comun.jsx` y `ui/ajustes/filas.jsx` reexportan lo que tenían antes. Lo nuevo se importa de `ui/comun/`.

**Una hoja que se rellena**, con su dibujo, sus filas y «Guardar» quieto abajo:

```jsx
<HojaInferior
  titulo={plato.nombre} idioma={idioma} onCerrar={cerrar} hayCambios={gramos !== plato.gramos}
  cabecera={<CabeceraHoja dibujo={<Dibujo />} titulo={plato.nombre}>{t(idioma, "...")}</CabeceraHoja>}
  pie={
    <div style={{ display: "flex", gap: 10 }}>
      <BotonSecundario relleno onClick={cerrar}>{t(idioma, "common.cancelar")}</BotonSecundario>
      <BotonPrincipal onClick={guardar} style={{ flex: 1 }}>{t(idioma, "common.guardar")}</BotonPrincipal>
    </div>
  }
>
  <Grupo sinCaja>
    <FilaDato destacada titulo={t(idioma, "...")} ayuda={t(idioma, "...")}>
      <MasMenos valor={gramos} onCambio={setGramos} min={5} max={2000} paso={5} unidad="g" etiqueta={t(idioma, "...")} idioma={idioma} />
    </FilaDato>
  </Grupo>
</HojaInferior>
```

- Con `cabecera`, la hoja lleva el aspecto nuevo (esquinas más redondas, más aire) y **no hay ×**: la rayita de arriba es el botón de cerrar. Sin ella sale
  como siempre, con su título y su ×. `titulo` hace falta en los dos casos: es lo que lee un lector de pantalla.
- **`hayCambios` lo dice quien la rellena.** Sin él, «atrás» la cierra sin preguntar: casi todas las hojas son para elegir algo y no pierden nada. Con él,
  cuenta además como algo a medias al cambiar de pantalla.
- El foco entra en la hoja y vuelve a donde estaba (si de una hoja se ha pasado a otra, a donde estaba antes de la primera), el tabulador no sale de ella y la página de debajo no se mueve. Si algo de dentro coge el foco al
  abrirse, se le deja.
- Tapa la barra de abajo (su capa es la de los modales) y sale de golpe, sin animación.

**Un grupo de filas** en una pantalla, con su círculo:

```jsx
<Grupo rotulo={t(idioma, "...")}>
  <FilaEntra
    destacada titulo={t(idioma, "...")} ayuda={t(idioma, "...")} onClick={() => entrar("...")}
    icono={<Circulo fondo="var(--mustard-soft)" color="var(--mustard-dark)"><Star size={20} /></Circulo>}
  />
</Grupo>
```

- `rotulo` es el título callado de las pantallas nuevas; `titulo`, el de Ajustes. Cada fila hace **una sola cosa**: si lleva un − y +, es `FilaDato`, no
  `FilaEntra`, que es toda ella un botón y por dentro solo admite `span` y dibujos.
- Las filas tienen que ir dentro de un `Grupo`: es quien pone la raya entre ellas.
- `ajuste` solo sirve en Ajustes: su buscador pone su propia caja a las filas con `CajaDeFila`, y `ui/comun/` no sabe nada de él.

**Un número, con línea o sin ella.** Los dos comparten el estado, y `null` es «sin contestar»: ni bola ni número, para que nada parezca elegido.

```jsx
<MasMenos valor={v} onCambio={setV} min={1} max={10} paso={0.25} soloPasos grande etiqueta={que} idioma={idioma} />
<LineaArrastrable valor={v} onCambio={setV} min={1} max={10} paso={0.25} etiqueta={que} extremos={["1 · …", "10 · …"]} idioma={idioma} />
```

- Junto a una línea, `soloPasos`: lo escrito va al paso más cercano. Sin él se queda como se escribió (183 g, de 5 en 5), y el + va al siguiente múltiplo (185).
- `onCambio` llega a cada tecla, **ya dentro de los límites**: en un iPhone se puede tocar «Guardar» sin haber salido de la casilla.
- Sin contestar, el primer toque en − o en + pone el medio, o `empiezaEn`. **Volver a «sin contestar» lo pone la pantalla** («Dejar sin contestar»), donde
  la respuesta no sea obligatoria: ni la línea ni el − y + lo ofrecen, y vaciar la casilla deja lo que había.
- **El número que se le pasa a `MasMenos`, ya redondeado a sus `decimales`**: con 182,5 en una casilla de enteros se ve «183», y el valor sigue siendo 182,5.
- Pon siempre un `max`: con él se reserva el sitio del número más largo, y los botones no se mueven debajo del dedo al pasar de 5 a 5,25.
- Los límites de una línea tienen que caer en un paso. Si el dedo la roza al bajar la página, vuelve a lo que había.

## Capas (`z-index`)

| Capa | `z-index` |
|---|---|
| Gimnasio dibujado de Entrenar (fijo bajo la cabecera) · sus botones | 5 · 6-7 |
| Pie del editor de rutina («+ Ejercicio» y «Guardar») | 19 |
| Cabecera (fija arriba) | 20 |
| Barra de abajo · pie del inicio (su barra y la pastilla) · botón de cerrar sesión de la pantalla de alta (donde no hay barra) | 30 |
| Pastilla de entreno en curso, fuera del inicio | 31 |
| El icono que se arrastra al ordenar el inicio (`ui/inicio/arrastre.js`) | 40 |
| Sesión de entreno, `CapaCompleta`, paneles de la nevera, carpeta abierta del inicio, buscador de apps | 45 |
| Modales y mapa de la rutina (`ui/entreno/mapa-rutina.jsx`) | 50 |
| Aviso discreto del motor de sincronización (`ui/comun/aviso-motor.jsx`): puede llegar con cualquier capa abierta | 60 |
| `HistoriaScreen` de `auth-bootstrap.jsx` («Por qué existe esta app») | 9999 |

Las capas a pantalla completa (sesión, `CapaCompleta`, paneles de la nevera, carpeta, buscador) y las hojas (`HojaInferior`) bloquean el scroll con
`useBloqueoScroll` (`ui/comun/bloqueo-scroll.js`), un contador común. El mapa de la rutina es también a
pantalla completa y todavía no lo usa (pendiente de la limpieza). El resto de `z-index` del código (frutero y mosca 3, desplegable de idioma 5, piezas del gimnasio 4-7, puertas 1-2) son contextos locales.
