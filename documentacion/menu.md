# Menús: completo y simple

Léelo antes de tocar `ui/menu/`, `ui/estado/menu.js`, `logica/menu-generador.js`, `seleccion.js`,
`comida-calculo.js`, `comida-real.js` o el preentreno.

## Archivos

- `ui/menu/menu-completo.jsx` (`MenuView`) y `ui/menu/menu-simple.jsx` (`MenuSimpleView`).
- `ui/estado/menu.js`: `useMenu`, con `MENU_COMPLETO` y `MENU_SIMPLE`.
- `ui/menu/selector-dia.jsx` (`SelectorDia`, `TarjetaDia`), `estadisticas.jsx` (`DayStatsPanel`),
  `generando.jsx` (animación de generar), `detalle-comida.jsx`, `cambie-algo.jsx`, `lista-compra.jsx`,
  `historial.jsx`, `exportar.js` (`documentoMenu`).
- `ui/perfil/preentreno.jsx` y `recomendacionPreentreno` (`logica/objetivos.js`).
- El motor: `logica/menu-generador.js` (`generateMenu`), `logica/seleccion.js`.

## Reglas de esta área

- **Un solo hook para los dos menús** (`useMenu` con una configuración por menú): una mejora no puede llegar a
  uno y olvidarse en el otro. Generar o deshacer en uno nunca toca al otro.
- **Colores de los macros**, solo con las variables de `Shell`: `--macro-prot`, `--macro-grasa` (oliva, no
  mostaza: mostaza es «objetivo o referencia» en el criterio de gráficas) y `--macro-carb`, con `-texto` y
  `-suave` para las pastillas. Nunca el color a mano.
- «Cambié algo» y «Hecha» **no reajustan nada** del menú ni del ciclo: solo apuntan lo comido.
- El preentreno es una **recomendación** transparente: no toca el reparto de macros.
- `generateMenu` es aleatorio y no tiene casos con valores fijos en `validacion/` (sí sus piezas deterministas,
  como `allocateCounts`): al tocarlo, prueba aparte (ver «Verificar» en el `CLAUDE.md` raíz).
- **Del nombre guardado en el menú al ingrediente, siempre con su carpeta**: `ingredientePorNombre(data, nombre,
  carpeta)` (`comida-calculo.js`; la carpeta de cada hueco, `carpetaDeHueco`). Dos ingredientes de carpetas
  distintas pueden llamarse igual (el cuestionario crea «Tostadas» en desayuno y en merienda); un `find` solo
  por nombre mezcla sus composiciones.
- La lógica no escribe texto de interfaz: las notas de una fila de comida son códigos (`note: "mitad" |
  "ajusteFino"`) que traduce la interfaz (`menu.nota.*`); `mealExportParts` recibe el idioma.
- En el reparto exacto de comidas ligeras (`allocateCounts`), un peso 0 es 0: una opción al 0 % no sale.

## Modelo de datos

| Menú | Ciclo | Historial | Lista de la compra |
|---|---|---|---|
| Completo | `rueda-de-platos:menu-v1` | `rueda-de-platos:history-v1` (máx. 8 ciclos) | neta, calculada con la despensa (ver `despensa.md`) |
| Simple | `rueda-de-platos:menu-simple-v1` | `rueda-de-platos:history-simple-v1` | `data.listaCompraSimple`, con casillas |

Estos cuatro documentos se guardan como una **lista suelta** (de huecos; el historial, de `{ id, generatedAt,
slots }`), sin campo `version` (cuenta como la 1) ni migración. `useMenu` lee también el **sobre** con versión,
`{ version: 1, slots }` el menú y `{ version: 1, lista }` el historial (`leerMenuGuardado`,
`leerHistorialGuardado` de `logica/versiones.js`), y cualquier otra forma se ignora como un menú ilegible. Escribir
el sobre es el paso 2 de R13, pendiente: va con el primer cambio de forma de un hueco del menú, y no antes de que
la protección de versiones lleve su tiempo en producción (una copia de antes no sabría abrir el sobre; `datos.md`,
«Versiones y copias viejas de la app»). El sobre de la versión 1 solo puede llevar `version` y `slots` (o `lista`):
estas copias guardan la lista suelta y borrarían cualquier otro campo del sobre sin bloquearse, así que uno con algo
más (la fecha del menú, por ejemplo) es ya la versión 2. Las comidas hechas viven en `data.comidasCompletadas[fecha][tipo]` (ver
«Hecha y Cambié algo»).

## Cómo funciona

- **Menú completo**: kcal, macros, raciones ajustables y comparación con los objetivos del día.
- **Menú simple**: solo el borrador de combinaciones, sin calorías ni gramos. Para no mostrar cantidades,
  `mealExportParts` y `calcularListaCompra` aceptan `{ conCantidades: false }`.
- **Preentreno** (D3): el perfil guarda `diasEntreno`, `horaEntreno` y `entrenoComida: { momento:
  "antes"|"despues", comida }` (se pregunta al final del asistente de alta y se edita en Actividad diaria).
  En los días de entreno, los dos menús enseñan una línea corta (`LineaPreentreno`): comer algo ligero antes,
  o que no hace falta si se entrena después de una comida.
- **Generar no es instantáneo** (C11): `useMenu.generar` calcula el menú igual que siempre pero lo enseña
  tras una espera al azar de 3 a 6 s (`ESPERA_GENERAR_MIN_MS`/`MAX_MS`), con la animación de
  `ui/menu/generando.jsx` en el sitio del menú y el botón desactivado. Con «reducir movimiento» se genera al
  momento. La animación es la cadena de tuppers: siete tuppers en la encimera de la cocina retro (colores de
  `ui/despensa/tema.js`, solo importado), uno por día, que un cucharón va llenando y que se cierran con un
  rebote, con frases (`menu.generando.frase1-4`), los segundos y una barra. Todo va en fracciones de la
  duración; el componente solo recibe `{ inicio, duracion }`.
- **Un día a la vez**: sin ilustración de fondo; `SelectorDia` y `TarjetaDia`. Al abrir, hoy (con un punto
  mostaza en su botón); los botones de día cambian a la vez la tarjeta de macros y las comidas. El día
  elegido vive en el estado de la pantalla, no se guarda.
- **Tarjeta de macros del Menú completo** (`DayStatsPanel`, la «A sin aro»): el anillo cuenta solo el reparto
  de kcal entre macros; debajo, la pastilla del % de kcal; a la derecha, una barra por macro contra su
  objetivo (raya mostaza en el 100 %, escala hasta el 130 %, óxido por encima del 110 %). Sin objetivos, las
  pastillas P/G/C. La tarjeta del día acaba con el total de kcal. Sal, azúcares y fibra son de la semana,
  debajo (`resumenNutrientesSemana`).
- **Hecha y «Cambié algo»** (B1+B3; solo Menú completo, el único que marca comidas): en el detalle de una
  comida, «Hecha» la da por buena y «Cambié algo» deja cambiar cada alimento por otro del catálogo propio
  (primero su carpeta, luego el resto; cantidad propuesta con las mismas kcal, redondeada sin pasar del
  ±10 %, editable) o marcar «no lo comí». Se marca para **hoy**, en `data.comidasCompletadas[fecha][tipo]`,
  con un registro `{ hecha: true, slotId, macros, cambios? }` (`registroComida`); los antiguos `true` los
  convierte `migrateData` en `{ hecha: true }`. Las kcal del día y de cada comida enseñan lo comido de verdad
  en las comidas con cambios (`totalesDiaReal`). La despensa descuenta lo comido de verdad.
- **Con el motor de sincronización** (desde R4, S2: `logica/datos-operaciones.js`, `sincronizacion.md`): marcar y
  desmarcar una comida son `ponerComida` y `quitarComida` (con el día, que decide la pantalla al marcar; gana lo hecho más
  tarde en el mismo día y tipo; lo que ya está así no hace nada). Tachar una fila de la lista del Menú simple es
  `marcarFila` («pon» o «quita», con el `generadoEn` de la lista que se ve: una marca hecha sin conexión sobre la lista de
  un menú que el otro aparato ya ha sustituido se descarta, con el aviso de D-R4-2), y generar o deshacer un menú reinicia
  la lista con `reiniciarLista`. Lo marcado y lo tachado en un aparato se ve en el otro sin recargar. **Los menús en sí y
  lo que descuenta la despensa siguen por el camino de antes hasta S4**: un menú generado en un aparato solo se ve en el
  otro al recargar, y mientras tanto ese otro tacha en la lista del menú nuevo (límite conocido, `sincronizacion.md`).
- **Compartir** (`BotonCompartir`, `ui/comun/compartir.jsx`): el menú de la semana elegida y las dos listas
  de la compra se comparten como texto o como imagen (PNG dibujado en un `<canvas>`, sin librerías), con
  `navigator.share` y, donde no se puede, copiando el texto o descargando la imagen. Cada pantalla arma un
  «documento» (título, secciones y líneas) y la pieza común lo pasa a texto o lo dibuja. El del menú lo arma
  `documentoMenu`: en texto, cada comida con sus ingredientes (y gramos en el completo); en imagen, solo los
  platos (y las kcal en el completo). La imagen se prepara al abrir las opciones, no al elegir «Imagen»,
  porque Safari solo deja abrir el menú de compartir justo después de un toque.
  La misma pieza comparte un entreno, el seguimiento de peso (ver `cuerpo.md`) y el catálogo de alimentos
  (`documentoCatalogo`, `ui/catalogo/alimentos.jsx`: por carpetas; en texto, todos los valores por 100 g y el
  origen; en imagen, las kcal y P/G/C). **No queda ninguna versión imprimible** (`window.print`): salían con
  mal formato y en iPhone no se podían usar. El documento admite una `nota` bajo la cabecera y una `grafica`
  de puntos (solo en la imagen). Si la imagen pasaría de unos 16 millones de píxeles (lo que pinta como mucho
  un iPhone; con 1080 px de ancho, unos 15 500 de alto), se dibuja a escala para que salga igual.

## Limitaciones conocidas

- Rachas: el motor sortea cada comida por separado y puede repetir el mismo carbohidrato o verdura varias
  veces seguidas (aparcado a propósito; `local/diagnostico-2026-10/07-datos-y-deuda.md`, B2).
