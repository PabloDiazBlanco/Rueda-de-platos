# Navegación

Léelo antes de tocar `ui/marco/` (navegación, cabecera, menú lateral, barra inferior), `ui/pantallas.jsx`, `ui/estado/navegacion.js`, el
«atrás» o una ventana nueva. El porqué de las áreas está en `local/ideas/gimnasio/03-diseno-modulo-entreno.md` (§3), y el de la pila y el
«atrás», en `local/ideas/inicio-escritorio/diseno.md` (§1).

## Archivos

- `ui/marco/navegacion.js` (sin JSX): la única descripción de la navegación: qué pantallas hay, de quién cuelga cada una, cómo se titula, y
  qué lleva cada barra y el menú lateral.
- `ui/pantallas.jsx`: la tabla destino → pantalla. Las de cada área están en su archivo de `ui/pantallas/` (`nutricion`, `entreno`, `cuerpo`,
  `informes` y `general`), y este las junta.
- `ui/estado/navegacion.js` (`useNavegacion`): por dónde va la persona. Lo monta `app.jsx`. Usa la pila (`logica/pila-navegacion.js`), la
  historia del navegador (`ui/estado/historia.js`, con las cuentas en `logica/historia-pasos.js`) y la pregunta
  (`ui/comun/salir-sin-guardar.jsx`).
- `ui/comun/atras.js` (qué se cierra con «atrás»), `ui/comun/ventana.js` (lo que tienen en común las ventanas), `ui/comun/a-medias.js` (qué se
  perdería) y `ui/comun/recordado.js` (lo que recuerda cada pantalla).
- `ui/estado/ultima-pantalla.js`: la última pantalla de cada área, para el menú lateral.
- `ui/marco/menu-lateral.jsx`, `ui/marco/barra-inferior.jsx`, `ui/marco/cabecera.jsx` (con `Shell`).

## Reglas de esta área

- **Al añadir una pantalla**: su destino en la tabla de su área (`ui/pantallas/`) y su entrada en `DESTINOS_NAV` (`navegacion.js`), con su título y su madre (`padre`) o la
  pestaña de la que es raíz. Si se olvida, lo marca `validacion/` (grupo «Navegación»).
- **Al añadir una pestaña**: entrada en `pestanas` con icono de `lucide-react` (monocromo, de línea) y su
  etiqueta `barra.*` en los cinco idiomas. Caben cinco por área. El mismo grupo de `validacion/` comprueba
  que todas las claves de la navegación (y las de los prefijos `barra.`, `pantalla.`, `compra.`, `informes.`, `entreno.`, `cuerpo.`...)
  existen en los cinco diccionarios.
- **Un formulario cuenta como a medias por lo que ha cambiado**, no por estar abierto: si no, «¿Salir sin guardar?» sale sin nada que perder.
- **Desde una pantalla se navega con `entrar` y `volverA`** (van en `ctx`), y **ninguna pinta su propia flecha**: la pone `app.jsx`.
- **Una ventana, hoja o capa nueva** se hace con las cajas de siempre (`ModalShell`, `CapaCompleta`, `HojaInferior`, `MarcoPanel`), que ya se
  cierran con «atrás» y con Escape. Una pieza propia que se pueda cerrar o que tenga pasos por dentro llama a `useAtras`.
- **Una ventana que se rellena sin teclado** (botones, listas) tiene que decir cuándo tiene cambios (`hayCambios`): si no, «atrás» la cierra sin
  preguntar.
- **Nunca `history.pushState` fuera de `ui/estado/historia.js`**, ni sin un toque de la persona (abajo, «Volver atrás»).
- Capas a pantalla completa: `useBloqueoScroll` (regla en el `CLAUDE.md` raíz). Las capas `z-index` están
  abajo.

## Cómo funciona

La app son cuatro **áreas** y una zona **común** sin área:

| Área | Clave | Qué tiene |
|---|---|---|
| FoodDraft | `fooddraft` | Nutrición: Menús, Compra (con «Limpieza y casa»), ¿Qué tengo?, Platos (macros, comidas especiales, combinaciones y «¿Qué cocino?») y Catálogo |
| FitDraft | `entreno` | Entreno (la clave interna sigue siendo `entreno`) |
| Cuerpo | `cuerpo` | Peso, Sueño, Pasos y Período |
| Informes | `informes` | Los del mes (Nutrición y Entreno, desde sus tarjetas), Cruzados y Constructor |
| Común | — | Perfil (cinco tarjetas: Tus datos, Objetivo y actividad, Tus objetivos, Reparto de comidas y Tus etapas), Ajustes, Premium y Ayuda (con Compartir) |

- **Raíces y lo que cuelga de ellas**: una raíz se abre desde su pestaña o desde el menú, sin flecha; lo demás, desde la tarjeta de su raíz, y
  la flecha vuelve a ella también si se llega por un enlace. Combinaciones y «¿Qué cocino?» son raíces sin pestaña propia: resaltan la de
  Platos, porque también se abren sueltas.

- **Las tablas** (`navegacion.js`): `DESTINOS_NAV` dice de cada pantalla su título y de quién cuelga; `BARRAS`, las pestañas de cada barra;
  `AREAS` y `COMUNES`, lo que lista el menú lateral. De ahí salen `antepasadosDe`, `tituloDe`, `barraDe` y `pestanaDe`.
- **La pila** (`logica/pila-navegacion.js`): las pantallas que hay debajo de la que se ve. La primera es la **base** (`BASE`), donde abre la app
  (`menu`), y no se quita nunca. No se guarda: al recargar se empieza en ella. Tope de 20 pasos (se olvida el más antiguo después de la base).

| Función | Quién la usa | Qué hace |
|---|---|---|
| `empezar(destino, params)` | La barra, el menú lateral, un aviso pulsado | Olvida lo recorrido: queda la base, de quién cuelga la pantalla y ella |
| `entrar(destino, params)` | Un enlace dentro de una pantalla | Un paso más |
| `volver()` | La flecha y el «atrás» | Un paso menos |
| `volverA(destino, params)` | La pantalla al terminar (guardar una rutina, borrar un entreno) | Vuelve a ese destino si está debajo; si no, como `empezar`. **Nunca pregunta** |
| `abrirLoGuardado(destino, params)` | El entreno en curso, al guardarse | Como `empezar`, y pregunta: debajo de su capa puede haber una rutina a medias |

`volverA` y `abrirLoGuardado` no hacen nada si mientras tanto se ha cambiado de pantalla: borrar un entreno espera a la red, y un aviso que
esperaba a que se terminara el entreno manda sobre el detalle.

- **La flecha** («← Rutinas»), arriba y en un solo sitio (`app.jsx`), dice el título de la pantalla de debajo. No sale si debajo solo está la
  base: para eso están la barra y el menú lateral. Hace lo mismo que el «atrás».
- **Cada pantalla vuelve como se dejó**: la altura de la página la guarda la pila, y lo elegido en ella (una búsqueda, los filtros, el mes), la
  propia pantalla con `useRecordado(clave, inicial)` en vez de `useState`. Dura mientras el paso siga en la pila: al abrirla desde la barra o el
  menú, empieza limpia y arriba del todo. También vale para una pieza que se quita y se vuelve a poner sin salir de la pantalla (la lista de cada
  menú en Compra): se lee lo último apuntado, no lo que había al entrar. Si al volver aún no ha cargado lo suyo y es más corta, se queda hasta donde llegue.
- **Desde una notificación** (`useAvisoPulsado` en `app.jsx`; el recorrido entero, en `backend.md`, «Notificaciones push»): se navega a la
  pantalla de la que habla, cerrando el menú lateral y dejando un entreno en curso en su pastilla, sin terminarlo. Va con `empezar` y `deNuevo`:
  la pantalla se monta otra vez aunque ya se estuviera en ella (su `key` es la `visita` de `useNavegacion`, que cambia con cada movimiento), y así
  lleva a su día un menú que ya estaba abierto en otro.
- **Algo a medias** (`ui/comun/a-medias.js`): cambiar de pantalla borra lo que solo vive en ella, así que el aviso pulsado espera a que se
  guarde o se cierre (10 minutos como mucho; después se olvida). `ModalShell` y `CapaCompleta` cuentan siempre, **salvo con `soloVer`**, para
  las que solo enseñan algo o guardan cada cosa al tocarla (el detalle de una comida, la lista de la compra). Una pantalla o una hoja con un
  formulario propio lo dice con `useAMedias(condición)` o, si sigue en pantalla después de guardar, con `useSinGuardar(valores)`. Lo que se
  guarda al salir del campo se guarda al irse. No cuentan los filtros, las búsquedas ni el montaje del constructor de informes. Irse a otra
  pantalla con la barra o el menú lateral olvida el aviso que esperaba (`alMoverse` de `empezar`); contestar «Seguir aquí», no.
- **«¿Salir sin guardar?»** sale al irse con algo a medias: por la flecha, el «atrás», la barra, el menú lateral o un enlace. «Seguir aquí» (y
  «atrás», Escape o tocar fuera de la pregunta) deja todo como estaba. No sale con `volverA`, ni con la × de una ventana o al tocar fuera de ella.
- **Última pantalla de cada área**: al tocar un área en el menú lateral se vuelve adonde se estaba
  (`localStorage`, `fooddraft:ultima-pantalla`); si no hay, a su primera pestaña. Una última pantalla
  recordada que ya no sea de su área se ignora. La app abre siempre en `menu`.
- **Solo con perfil de mujer**: lo marcado con `soloMujer` (la pestaña Período). La barra y el menú lateral
  filtran con `visibleCon(item, perfil)`.
- **Menú lateral**: arriba las áreas, desplegables con todas sus funciones (la actual, resaltada y
  desplegada); abajo lo común, con Premium en mostaza. Un área sin pantallas no se lista.
- **Barra inferior**: píldora flotante de cristal claro (fondo `--cristal` al 60 % con desenfoque; fondo
  sólido sin `backdrop-filter` o con «reducir transparencia»), solo en las pantallas de un área. Solo la
  pestaña activa enseña su nombre (las demás, como `aria-label` y `title`); tocar una pestaña lleva a su
  raíz. Se esconde mientras un campo de texto tiene el foco (`useEscribiendo`: el teclado del móvil la
  subiría encima), y `<main>` deja libre abajo lo que ocupa (`RELLENO_BARRA`). Las variables del cristal
  están en `Shell`.
- **Cabecera**: el título grande dice el área («Tu recetario», «Tu entreno», «Tu cuerpo»; «Tu cuenta» en la
  zona común); el rótulo pequeño es «FoodDraft», salvo en FitDraft, que dice «FitDraft» (el `rotulo` de su
  entrada en `AREAS`; es una marca, no se traduce). A la derecha, el indicador de guardado (`estadoGuardado`), uno
  solo para los datos principales y lo que va por el motor de sincronización (R4): «Sin guardar», «Se guardará al
  volver la conexión» (con la nube tachada; en un móvil estrecho, en dos líneas), «Guardando…» o «Guardado»
  (`sincronizacion.md`, «Lo que ve la persona»).
- **Aviso discreto** (`ui/comun/aviso-motor.jsx`, R4): un cambio descartado porque lo que editaba se había borrado
  en otro aparato (D-R4-2). Abajo, encima de la barra, sin tapar nada que se pueda tocar, y se va solo.
- **Cerrar sesión** (`ui/comun/cerrar-sesion.jsx`, con una confirmación breve) está en Ajustes y, en
  pequeño arriba a la derecha, en las pantallas de antes de la app («Antes de empezar», asistente de perfil y
  cuestionario), por si se ha entrado con otra cuenta. Lo cierra `window.signOutUser` (`auth-bootstrap.jsx`). Con
  cambios del motor aún sin enviar, la confirmación lo dice y deja esperar a que salgan o cerrar igualmente (D-R4-4).
- **«Antes de empezar»** (`ui/onboarding/antes-de-empezar.jsx`) no es una pantalla de `PANTALLAS`: la pinta
  `auth-bootstrap.jsx` antes de montar la app, sin cabecera, barra ni menú (`arquitectura.md`, «Cuentas»).

## Volver atrás

El gesto del móvil, el botón ◁ de Android y la flecha del navegador deshacen **una cosa cada vez**: la última ventana abierta, o un paso de la
pila. En la base, sin nada abierto, salen de la app. Escape cierra lo mismo, pero no sale de la pantalla.

- **Qué se cierra** (`ui/comun/atras.js`): cada pieza se apunta mientras está abierta con `useAtras(cerrar, { activo, hayCambios, cuantas })`, y
  «atrás» cierra la última en abrirse.
  - `hayCambios`: antes de cerrarla se pregunta «¿Salir sin guardar?».
  - `cuantas`: cuántos «atrás» se come (el paso 4 del alta, tres: se vuelve de paso en paso, sin preguntar, porque lo escrito sigue ahí).
  - `activo`: para una pieza que siempre está montada (el menú lateral) o que tarda en irse (los paneles de la nevera).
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

## Capas (`z-index`)

| Capa | `z-index` |
|---|---|
| Gimnasio dibujado de Entrenar (fijo bajo la cabecera) · sus botones | 5 · 6-7 |
| Barra inferior · botón de cerrar sesión de la pantalla de alta (donde no hay barra) | 30 |
| Pastilla de entreno en curso | 31 |
| Menú lateral | 40 / 41 |
| Sesión de entreno, `CapaCompleta`, paneles de la nevera | 45 |
| Modales y mapa de la rutina (`ui/entreno/mapa-rutina.jsx`) | 50 |
| Aviso discreto del motor de sincronización (`ui/comun/aviso-motor.jsx`): puede llegar con cualquier capa abierta | 60 |
| `HistoriaScreen` de `auth-bootstrap.jsx` («Por qué existe esta app») | 9999 |

Las capas a pantalla completa (sesión, `CapaCompleta`, paneles de la nevera) bloquean el scroll con
`useBloqueoScroll` (`ui/comun/bloqueo-scroll.js`), un contador común. El mapa de la rutina es también a
pantalla completa y todavía no lo usa (pendiente de la limpieza). El resto de `z-index` del código (cabecera
2, frutero y mosca 3, desplegable de idioma 5, piezas del gimnasio 4-7, puertas 1-2) son contextos locales.
