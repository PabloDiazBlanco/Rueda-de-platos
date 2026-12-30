# El gimnasio dibujado de FitDraft

Léelo antes de tocar `logica/gimnasio.js`, `ui/entreno/gimnasio-*.jsx`, `hoja-zona.jsx`, `mapa-rutina.jsx`,
`mini-mapa.jsx`, `monitor.jsx`, `logica/avatar.js` o `ui/avatar/`. Decisiones: `local/ideas/esteticas/registro.md` («DECISIONES
FINALES», bloque ENTRENO / FITDRAFT); maquetas `local/ideas/esteticas/v3-01-gimnasio.html` a
`v3-03-gimnasio-piezas.html`.

## Archivos

- `logica/gimnasio.js` (grupo «FitDraft: el gimnasio» de `validacion/`): plano, `ZONAS` (7), `ESTACIONES`
  (25), `ESTACION_POR_MUSCULO`, `ejerciciosDeZona`, A* (`aEstrella`, `puntoDe`), `paradasDeRutina`,
  `pasoEntreEjercicios`, `ultimaVezPorZona`, `estadoZonas`, `fraseMonitor`, `rutinaDeHoy`.
- `ui/entreno/gimnasio-vista.jsx` (la vista Dibujo de Entrenar), `gimnasio.jsx` (`MapaGimnasio`),
  `gimnasio-dibujo.jsx`, `gimnasio-tema.js` (colores), `hoja-zona.jsx`, `mapa-rutina.jsx`, `mini-mapa.jsx`.
- `ui/entreno/monitor.jsx`: el monitor, con los colores del gimnasio.
- El muñeco de cada persona (abajo, «El muñeco»): `logica/avatar.js` (qué se puede elegir y cuál toca pintar) y `ui/avatar/` (cómo se dibuja).

## Reglas de esta área

- **Todo es solo lectura**: no cambia ningún dato de entreno, ni la cola ni el borrador.
- **Al añadir un ejercicio a la biblioteca, ponlo en una máquina**: un caso de `validacion/` cuenta que estén
  los 80. Los ejercicios propios se dibujan en la máquina de su músculo (`ESTACION_POR_MUSCULO`).
- Colores solo desde `gimnasio-tema.js` (los del muñeco, desde `ui/avatar/tema.js`), nunca a mano.
- **Nunca «ordenar por cercanía»** una rutina: la ruta sigue el orden de la rutina.
- Textos en el bloque `fitdraft.` al final de cada diccionario (zonas, máquinas, sitios, frases...).
- **Reducir movimiento**: sin puerta, la cámara salta, el avatar aparece donde iba (también en el mini-mapa),
  la siguiente parada no palpita y el monitor no levanta el brazo.

## Cómo funciona

- **Vista Dibujo de Entrenar** (`gimnasio-vista.jsx`); la otra es **Lista**. La primera vez sale el dibujo y
  luego se recuerda la última (`localStorage`, `fooddraft:vista-gimnasio`). El plano ocupa la pantalla entre
  la cabecera y abajo (fijo, z-index 5; la barra de abajo flota encima). Es una planta vista desde arriba
  con canto, de 600 × 1010 unidades: arriba siete zonas (las cinco de los avisos de grupos, esterillas y
  cardio) con 25 máquinas para los 80 ejercicios (cada uno en una sola), abajo la oficina y la recepción.
- **Sistema híbrido** (`MapaGimnasio`): mapa con arrastre, pellizco, doble toque, rueda y + / −, donde el zoom
  es la jerarquía (de lejos, los rótulos de zona; de cerca, los nombres de las máquinas, solo de adorno);
  «Pasear» cambia a un joystick flotante (nace donde se pone el pulgar, zona muerta de 10 px, radio de 46 px)
  con «Usar · …» junto a cada máquina o sitio; «Ir a…» siempre (zonas y sitios). La cámara, el avatar y el
  joystick se mueven por refs, sin repintar el plano.
- **Sitios**: en recepción, el torno es «Empezar» (todas las rutinas y el entreno vacío), la pizarra a tiza es
  Progreso y el libro es Historial; en la oficina, la estantería es Rutinas, el corcho es la semana (días con
  entreno y estado de las zonas) y el monitor está siempre sentado.
- **Botón fijo «Empezar · (rutina de hoy)»** encima de la barra, un toque: la rutina que hace más tiempo que
  no se hace según el índice (`rutinaDeHoy`; antes que ninguna, las que no se han hecho nunca); sin rutinas, un
  entreno vacío. No sale mientras hay un entreno a medias (su sitio es de la pastilla).
- **Al tocar una zona o una máquina** (`hoja-zona.jsx`, también al crear rutinas): una sola lista con todos
  los ejercicios de la zona (los de músculo principal en ella), con filtros por músculo; con máquina, primero
  su ejercicio principal y el resto de su músculo de cerca a lejos (`ejerciciosDeZona`). Sin nombres de
  máquina: el título es la zona y bajo cada ejercicio, «equipo · músculo». Sin «Añadir todos».
- **Zonas teñidas** (botón de capas, `localStorage` `fooddraft:capas-gimnasio`): verde con ✓ = entrenada esta
  semana; gris con telarañas = 14 días o más sin entrenar; nunca entrenada, sin tinte. Sale del índice (que ya
  cuenta lo terminado que aún no ha llegado a la cuenta), sin leer meses (`ultimaVezPorZona`, `estadoZonas`). Los
  días de la semana sí salen de los meses: el actual y, si la semana empezó en el anterior, ese también, que se
  escucha mientras se ve el dibujo (`useMesesDelEntreno`).
- **Monitor**: 15 frases (`fitdraft.monitor.<situacion>.<n>`, cinco por situación: saludo, una zona olvidada
  14 días, mucho tiempo sin venir = 14 días sin ninguna sesión), al azar, **como mucho una al día**
  (`localStorage` `fooddraft:monitor-gym`); tocarlo la repite. El grupo va siempre detrás de «de» o «sin»
  (`fitdraft.grupoFrase.*`) para no concordar nada. En el dibujo, el monitor y las zonas hacen de avisos; los
  de actividad y de grupos sin entrenar siguen en la Lista.
- **Puerta de cristal corredera**: solo la primera vez al día (`localStorage` `fooddraft:puerta-gym`), se
  salta tocando.
- **Crear la rutina** (`mapa-rutina.jsx`): en el editor, «Añadir ejercicio» abre el mapa; la rutina se dibuja
  como ruta con paradas numeradas en su orden (`paradasDeRutina`; dos seguidas en la misma máquina, una
  parada) y la primera iluminada. «Buscar» abre el selector de siempre (buscador y ejercicios propios). En
  mitad de un entreno, «añadir ejercicio» sigue con el selector sencillo.
- **Entre ejercicios** (`mini-mapa.jsx`): al marcar la última serie de un ejercicio, un mini-mapa encima de
  la barra del descanso donde el avatar va a la máquina del siguiente pendiente (`pasoEntreEjercicios`). Un
  toque lo salta; `ajustes.paseoDescanso` (en Ajustes → FitDraft) lo apaga.

## El muñeco

El que anda por el gimnasio y sale en la tarjeta «Tu perfil» de Ajustes y en Perfil. En pantalla se llama «avatar». **No tiene género**: cualquier
opción vale para cualquiera, nada se separa en «de mujer» o «de hombre» y no se mira el sexo del perfil. El mapa corporal (`generoMapa`,
`mapa-corporal.md`) es otra cosa y no cambia con él.

- **Qué se elige** (`OPCIONES`): piel (6), corte (8), tipo de pelo (4), color de pelo (8), cosas de la cara (8, las que se quieran a la vez), ropa (4) y su color
  (6). Se guarda en `apariencia.aspecto` (`diccionario-datos.md`, 5.8) **con palabras**: una que ya existe no se cambia ni se quita, que hay cuentas con ella.
  Añadir una es ponerla en su lista, con su color o su dibujo en `ui/avatar/`; los casos «El muñeco» de `validacion/` cuentan que no falte ninguna.
- **Dónde se elige**: en «Tu avatar» (`ui/avatar/editor.jsx`, destino `avatar`), que tiene su icono en la barra del inicio y su tarjeta en Perfil, se tenga o
  no el perfil relleno. Se guarda al tocar cada cosa y se ve en el momento. Todas las opciones salen a todo el mundo, y ningún texto dice que se parezca a
  nadie. Rapado, el apartado del tipo de pelo no sale, pero lo elegido sigue guardado y vuelve con otro corte. Si es «Al azar» quien rapa a alguien que estaba
  en ese apartado, pasa a «Corte» y se queda ahí. Cada opción es un botón con su nombre, también los colores, que no lo llevan escrito, y la elegida se nota por
  el borde y por una marca. El contraste alto de Windows cambia los colores de los botones: los de la piel, el pelo y la ropa llevan
  `forced-color-adjust: none`, o saldrían todos iguales, y lo mismo las miniaturas de los fondos (`ui/ajustes/fondo.jsx`). Con la letra del móvil muy grande
  salen menos tarjetas por fila. Nada se mueve, así que con «reducir movimiento» es igual.
- **Lo que se guarda** (`aspectoCon`; la operación, en `sincronizacion.md`, «La apariencia»): lo que ya había, con lo que se ha tocado encima. Así no se pierde
  lo que haya puesto una versión más nueva, tampoco con «Al azar» ni al cambiar la cara. Tocar algo que ya se ve puesto no guarda nada.
- **En el alta no se pregunta**. Al crear el perfil, en el alta o después desde la pantalla que sea, se guarda el de serie si no hay otro, tampoco uno que se
  haya elegido en otro aparato y aquí no se sepa (`estrenarAspecto`, que `app.jsx` le pasa a `usePerfil` como `alCrear`; el porqué, en `sincronizacion.md`, «La
  apariencia»). Hace falta por las copias viejas de la app: en cuanto guardan algo, a un perfil sin `perfil.avatar` le ponen uno según el sexo, y a esa persona
  le cambiaría el muñeco sin haber tocado nada.
- **Cuál se pinta** (`aspectoPuesto`, que llama `useApariencia`): el elegido; si no hay, el que se deduce de `perfil.avatar`; y si tampoco, el de serie. Al leer
  **no se escribe nada**. Una palabra que no se conoce se pinta como la de serie y se deja guardada: la puso una versión más nueva en otro aparato.
- **Los dos de antes** («mujer», con coleta, y «hombre», con el pelo corto) se siguen viendo exactamente igual hasta que su dueño los cambie: `de-antes.jsx`
  tiene su dibujo de entonces, sin tocar. Se reconocen por ser ese mismo objeto (`esElDeAntes`) y no por su contenido ni por una marca, que acabaría
  guardada: quien elija esa misma combinación en el muñeco nuevo ve el nuevo. En «Tu avatar» lo ven arriba tal cual, y en las opciones, cómo quedaría cada
  una; en cuanto cambian algo pasa al de ahora, partiendo del suyo. `perfil.avatar` ya no lo escribe nadie, y tampoco se borra ni se cambia: lo leen las copias
  viejas de la app, que siguen enseñando ese hasta actualizarse.
- **El dibujo** (`muneco.jsx`): los pies en (0, 0) y unas 40 unidades de alto. `gimnasio.jsx` lo hace andar moviendo `data-pierna="a"`, `data-pierna="b"` y
  `data-cuerpo`: todo lo que va de cintura para arriba, también el pelo de detrás, va dentro de `data-cuerpo`. `Encuadrado` lo
  enseña quieto, entero o de más cerca (`ENCUADRES`), y `Retrato` es la cabeza en un círculo.
- **El pelo** (`pelo.jsx`) son dos trazos, lo de detrás y lo de delante, aunque tenga treinta rizos: el muñeco se vuelve a pintar en cada fotograma. Todos los
  contornos van en el mismo sentido, o quedarían huecos donde se pisan. Cuando un color de pelo se confunde con la piel, sale con otro tono
  (`tonoDePelo`, en `tema.js`): las 48 parejas tienen que distinguirse. El rapado deja ver la piel y se le parece más, así que se mide ya mezclado con ella; en
  las parejas en las que no se notaría va casi entero (`fuerzaDelRapado`).
- **El `aspecto` que recibe el mapa tiene que ser el mismo objeto mientras diga lo mismo**: con otro, se vuelve a pintar el gimnasio entero. `useApariencia` lo
  compara escrito, porque cada copia de los datos que llega de la nube trae un objeto nuevo.
- **`MapaGimnasio` no tiene ningún muñeco por defecto**, a propósito: con él, el mapa que se olvidara de pasar `aspecto` enseñaría el de otra persona sin avisar.
- **Lo que protege el de cada uno**: `validacion/avatar-de-antes.js` es una copia, pieza a pieza, de los dos de antes, sacada de la versión que los pintaba. Si
  ese caso falla se arregla el dibujo, no la copia. Que los tres mapas pasen el suyo, en `ci/pruebas-app/avatar.spec.mjs`; elegirlo, en
  `validacion/avatar-elegir-pruebas.js` y `ci/pruebas-app/avatar-elegir.spec.mjs`; y que el de serie no pise uno elegido, en `validacion/avatar-estreno-pruebas.js`.
