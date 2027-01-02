# Menús: completo y simple

Léelo antes de tocar `ui/menu/`, `ui/catalogo/` (abajo, «La pestaña Platos»), `logica/platos.js`, `ui/estado/menu.js`, `logica/menu-generador.js`, `seleccion.js`,
`comida-calculo.js`, `comida-real.js`, `menu-fechas.js`, el preentreno o los grupos del catálogo (`logica/grupos.js`,
`ui/catalogo/grupo.jsx`; abajo, «Grupos del catálogo»).

## Archivos

- `ui/menu/menu-completo.jsx` (`MenuView`) y `ui/menu/menu-simple.jsx` (`MenuSimpleView`).
- `ui/estado/menu.js`: `useMenu`, con `MENU_COMPLETO` y `MENU_SIMPLE`.
- `logica/menu-operaciones.js`: los menús como operaciones del motor de sincronización (R4, S4a): sus claves y su
  migración, `generarMenu`, `deshacerMenu` y `editarHueco`, el menú actual (`entradaActual`) y lo que manda cada pantalla
  (`opGenerar`, `opDeshacer`, `opHueco`). Abajo, «Con el motor de sincronización».
- `logica/menu-fechas.js` y `ui/menu/fecha-menu.jsx`: la fecha del menú (abajo, «La fecha del menú»).
- Lo que comparten las dos pantallas (abajo, «Un día a la vez»): `arriba.jsx` (Completo / Simple, «Menú nuevo», «⋯», la pregunta de confirmar y lo que sale
  sin menú), `un-dia.jsx` (`UnDia`, `useComidaDelDia`), `selector-dia.jsx` (el día y la hoja con los catorce), `linea-comidas.jsx`, `pasar-comidas.jsx` (el
  arrastre), `tarjeta-comida.jsx` (con `Acciones` y `Marcada`), `plato.jsx` (la comida en su plato, con `ui/servido/`: `servido.md`), `hoja-menu.jsx` («⋯» y «Compartir»), `historial.jsx` («Menús anteriores»),
  `titulo-hoja.jsx` y `cifras.js`. Lo que se decide, en `logica/menu-dia.js`.
- `estadisticas.jsx` (`DayStatsPanel`, las medias de la semana y la hoja de objetivos; los objetivos en sí, `ui/perfil/objetivos.jsx`, igual en Perfil),
  `generando.jsx` (animación de generar) y `exportar.js` (`documentoMenu`, la semana o un solo día).
- La hoja de una comida (abajo): `detalle-comida.jsx` (`MealDetailModal`), `cambie-algo.jsx`, `no-la-hice.jsx` y `fila-alimento.jsx`, la fila de un alimento, que comparten.
- La compra: `ui/menu/compra.jsx` (la pantalla), `nevera-compra.jsx` (las notas y sus líneas), `notas-compra.js` (de qué es
  cada una, en cada menú) y `lista-compra-piezas.jsx` (lo de alrededor y lo que se comparte), con `logica/compra-notas.js`, `logica/menu-en-uso.js` y `ui/estado/menu-en-uso.js` (cuál se abre). Abajo, «Compra».
- `ui/perfil/preentreno.jsx` y `recomendacionPreentreno` (`logica/objetivos.js`).
- El motor: `logica/menu-generador.js` (`generateMenu`), `logica/seleccion.js`.

## Reglas de esta área

- **Un solo hook para los dos menús** (`useMenu` con una configuración por menú): una mejora no puede llegar a
  uno y olvidarse en el otro. Generar o deshacer en uno nunca toca al otro.
- **Colores de los macros**, solo con las variables de `Shell`: `--macro-prot`, `--macro-grasa` (oliva, no
  mostaza: mostaza es «objetivo o referencia» en el criterio de gráficas) y `--macro-carb`, con `-texto` y
  `-suave` para las pastillas. Nunca el color a mano.
- «Cambié algo», «Hecha» y «No la hice» **no reajustan nada** del menú ni del ciclo: solo apuntan lo comido.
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
slots, inicio? }`, el más reciente primero), sin campo `version` (cuenta como la 1). **Desde R4 (S4a) van por el motor de
sincronización** (abajo, «Con el motor de sincronización»): su migración (`migrarMenu`, `migrarHistorial`,
`logica/menu-operaciones.js`) lee también el **sobre** con versión, `{ version: 1, slots }` el menú y `{ version: 1, lista }`
el historial (como `leerMenuGuardado` y `leerHistorialGuardado` de `logica/versiones.js`), quita lo que no es un hueco o
una entrada, y cualquier otra forma, o un JSON roto (`siIlegible`), se ve como «sin menú» (el historial, vacío): no bloquea
la app, porque no hay nada que proteger en ellos. Dentro de cada hueco van dos **marcas del motor**, campos técnicos que
la exportación no saca: `_g` (cuándo se puso ese menú) y `_t` (cuándo se cambió cada ración). Los huecos del historial no
llevan marcas; cada entrada puede llevar la fecha del menú, `inicio`, y su marca, `_i` (cuándo se cambió). Escribir el sobre es el paso 2 de R13, pendiente: va con el primer cambio de forma de un hueco del menú, y no antes de que
la protección de versiones lleve su tiempo en producción (una copia de antes no sabría abrir el sobre; `datos.md`,
«Versiones y copias viejas de la app»). El sobre de la versión 1 solo puede llevar `version` y `slots` (o `lista`):
estas copias guardan la lista suelta y borrarían cualquier otro campo del sobre sin bloquearse, así que uno con algo
más es ya la versión 2 (la fecha del menú no lo ha necesitado: va dentro de cada entrada del historial, que se conserva entera). Las comidas hechas se ven en `data.comidasCompletadas[fecha][tipo]` (ver
«Hecha y Cambié algo»); desde R4 · S5b se guardan por meses (abajo).

## Cómo funciona

- **Menú completo**: kcal, macros, raciones ajustables y comparación con los objetivos del día.
- **Menú simple**: solo el borrador de combinaciones, sin calorías ni gramos. Para no mostrar cantidades,
  `mealExportParts` y `calcularListaCompra` aceptan `{ conCantidades: false }`.
- **Preentreno** (D3): el perfil guarda `diasEntreno`, `horaEntreno` y `entrenoComida: { momento:
  "antes"|"despues", comida }` (se pregunta al final del asistente de alta y se edita en Perfil → Objetivo y actividad).
  En los días de entreno, los dos menús enseñan una línea corta (`LineaPreentreno`): comer algo ligero antes,
  o que no hace falta si se entrena después de una comida.
- **Generar no es instantáneo** (C11): `useMenu.generar` calcula el menú igual que siempre pero lo enseña
  tras una espera al azar de 3 a 6 s (`ESPERA_GENERAR_MIN_MS`/`MAX_MS`), con la animación de
  `ui/menu/generando.jsx` en el sitio del menú y el botón desactivado. Con «reducir movimiento» se genera al
  momento. La animación es la cadena de tuppers: siete tuppers en la encimera de la cocina retro (colores de
  `ui/despensa/tema.js`, solo importado), uno por día, que un cucharón va llenando y que se cierran con un
  rebote, con frases (`menu.generando.frase1-4`), los segundos y una barra. Todo va en fracciones de la
  duración; el componente solo recibe `{ inicio, duracion }`.
- **Un día a la vez**, y de él **una comida en grande** (`ui/menu/un-dia.jsx`, igual en los dos menús). De arriba abajo: Completo / Simple, el día con sus
  flechas, la línea con sus comidas, la que se ve y, en el completo, sus números.
  - **Completo / Simple** son dos pantallas (`menu`, `menu-simple`) de la misma pestaña, y no hay otra de por medio. Pasar a la otra es `empezar`: no queda una
    debajo de la otra, y «atrás» no las recorre. El icono Menús, su pestaña y «Menú de hoy» abren el menú en uso (`destinoMenuDeHoy`, `logica/menu-en-uso.js`).
  - **La comida que toca** (`comidaQueToca`): la primera de hoy sin marcar a la que no se le ha pasado la hora (las horas, en `HASTA`, holgadas: la app no pregunta
    a qué hora se come). Es la que se ve al abrir; en los demás días, la primera. Al elegir una, marcarla o abrirla, se queda esa (`elegir`): si no, al pulsar
    «Hecha» la pantalla saltaría a la siguiente y no se vería su «Deshacer».
  - **Pasar a otra**: con el dedo, tocando su círculo o con ← y → del teclado; el día, con las flechas de los lados o en la hoja del «▾». Tras la última comida va la
    primera del día siguiente, con una raya con su nombre en medio. Los días sin comidas se saltan (`comidaDeAlLado`).
  - **El arrastre no choca con nada** (`pasar-comidas.jsx`): bajar por la pantalla es del navegador (`touch-action: pan-y`); un dedo que se pone a menos de 24 px
    del borde es del «atrás» del móvil y no arrastra; un segundo dedo o la pantalla ampliada lo anulan. Pasar de comida no crea pasos en la historia. Tocar cualquier cosa mientras la tarjeta
    acaba de pasar la termina en ese instante. Solo se pintan
    la que se ve y sus dos vecinas, que llevan `inert`.
  - **El día elegido** (`useDiaDelMenu`) y la comida (`useComidaDelDia`) viven en la pantalla, con `useRecordado`: no se guardan.
- **La tarjeta de una comida** (`tarjeta-comida.jsx`): lo que lleva, uno a uno (`alimentosDeLaComida`: los platos se abren, y lo cambiado con «Cambié algo» sale como
  se comió), sus kcal y sus macros. Tocar la lista abre su hoja. Debajo, según lo marcado (`marcasDelMenu`):
  - la de hoy, «Hecha» y «Cambié algo»; marcada, «Hecha» o «No comiste», con «Deshacer»;
  - la de otro día, nada: se mira y se ajusta, pero no se marca. Un «No la hice» de ayer sí se puede deshacer, también si no se sabe de qué comida era (entonces no dice
    «0 kcal», porque el día no las cuenta);
  - **solo cuenta lo de esta vuelta del menú** (`marcasDeEstaVuelta`), en el ✓, en la lista, en las kcal y en el día: sin fecha, los últimos 14 días; con ella, desde una semana
    antes de su lunes. Lo que se cambió en la vuelta anterior no dice qué hay que cocinar hoy;
  - «ajustada», solo si los gramos no son los que propuso la app (`lineasDeLaHoja`, `antes`): las raciones de la app casi nunca son 1, y quien vuelve a los de antes ya no tiene nada ajustado.
  En el simple, sin gramos, ni kcal, ni botones, ni la grasa de ajuste fino (sí está en su compra).
- **La hoja de una comida** (`detalle-comida.jsx`; solo el completo): su plato, sus kcal y macros, y cada alimento con sus gramos.
  - **Se ven gramos y se guardan raciones** (`raciones[clave]`, como siempre), con cuatro decimales para que lo escrito sea lo que se ve, gramo a gramo
    (`racionesParaGramos`). El paso del − y del + sale de la cantidad del menú (`pasoDeGramos`: al gramo hasta 30 g, de 5 en 5 hasta 100 y de 10 en 10) y no cambia al tocar.
  - **Una línea por componente** (`lineasDeLaHoja`, `logica/menu-dia.js`). Un plato de varios alimentos (unas tostadas) es una sola, con los gramos de todo él y lo que lleva
    debajo: su ración es del plato entero, y cambiar un alimento de dentro sería cambiar el plato del catálogo.
  - **La verdura sale con sus gramos y «no cuenta en las kcal»**, sin − ni +: el menú no la cuenta ni le guarda raciones. Lo que no tiene gramos (un alimento borrado) tampoco los lleva.
  - **«volver»**, en lo cambiado, deja la ración que propuso la app (la del historial, `huecoPropuesto`), no la cantidad base; si ese menú ya no está en el historial, la base. Volver con el −
    hasta los gramos de antes es lo mismo: queda la ración exacta. Arriba, las kcal de antes, tachadas (`kcalDeAntes`).
  - **«¿Te gusta esta combinación?»** crea o cambia la regla de esos mismos platos; las reglas que ya contaron y qué pasa con la despensa van al final.
  - «Hecha» no está: se marca en la tarjeta. «Cambié algo» sí, pero solo en la de hoy ya marcada, para corregirla. «No la hice», debajo de «Listo».
- **«⋯»** (`HojaDelMenu`): compartir el día o la semana, la lista de la compra de la semana que se ve, objetivos, cambiar las fechas, menús anteriores, volver al menú de antes
  («Deshacer») y quitar la confirmación. Una fila que no tiene nada que hacer no sale.
- **Sin confirmar**, una franja con «Confirmar»; confirmado no se dice nada.
- **La fecha del menú** (`logica/menu-fechas.js`, `ui/menu/fecha-menu.jsx`; igual en los dos menús, cada uno con la suya). `inicio` es
  el lunes en que empieza la semana 1, en la entrada del historial de ese menú: así «Deshacer» lo trae con su fecha. **Si falta, no se
  sabe**: los menús de antes, o los que genera una copia sin actualizar, no se fechan solos, y sin fecha todo sigue como antes de que
  existiera.
  - **Al generar** no se pregunta: de lunes a viernes, esta semana; sábado y domingo, la que viene (`inicioPorDefecto`). Si el menú que se
    ve aún no ha empezado o se ha generado hoy, el nuevo hereda la suya, sin pasar del lunes que viene (`inicioAlGenerar`).
  - **En marcha no se dice**, porque el día ya lleva su número («Viernes 1»). Encima del día solo sale si no se sabe, si aún no ha empezado o si ya ha acabado
    (`FechaDelMenu`). Se cambia ahí o en «⋯», en una hoja, «¿En qué semana estás?», con tres respuestas: la 1, la 2 o todavía no. Es la misma pregunta para un menú sin fecha
    («Decirlo»); sin ella, debajo del nombre del día se dice de qué semana es.
  - **Se abre en hoy**: la semana y el día de verdad, y «Hoy» solo sale en ese día. Aún sin empezar, en su primer lunes. Lo que se elige
    vale mientras no cambien el menú ni la fecha (`useDiaDelMenu`); a medianoche pasa solo al día nuevo si se estaba en hoy. Sin fecha, o
    ya acabado, en la semana 1 y el día de la semana de hoy. El menú y su historial llegan por separado: `fechaConocida` recuerda la
    fecha del mismo menú, para que la pantalla no salte al perderla un instante. Desde el aviso para descongelar se abre en mañana, el día
    del que habla (`diaPedido`, como si se hubiera elegido al entrar; si no cae en el menú o no tiene fecha, no cuenta).
  - **Al acabar las dos semanas** lo dice y ofrece repetirlo. **Repetir es un menú nuevo** (`opRepetir`: `generarMenu` con huecos de id
    nuevo, los mismos platos y las raciones que se ven): moviendo solo la fecha, las comidas de la primera vuelta seguirían como hechas y
    la compra saldría casi vacía. No se ofrece si algún plato ya no está en el catálogo o ha cambiado de nombre, y el recuadro lo dice.
  - **Cambiar la fecha puede ser empezar otra vuelta** (`esOtraVuelta`), y entonces también repite (`opInicio`) y la ventana lo avisa: si el
    lunes nuevo va 14 días o más después de cuando se empezó **de verdad**, que sale de las comidas marcadas de ese menú
    (`inicioDeLoHecho`), no de la última fecha puesta. Así dos cambios seguidos de 7 días repiten, y un error de 14 solo se corrige. Lo
    marcado más de una semana antes de la fecha puesta es de una vuelta anterior y no cuenta. Sin nada marcado, hacia atrás o en un menú sin fecha, siempre es corregir. El Menú simple no marca comidas: ahí cuenta la fecha que tiene.
  - Con fecha, la lista de la compra, lo que se comparte y «Menús anteriores» la dicen.
- **Compra** es una pantalla, no una ventana (`ui/menu/compra.jsx`, pestaña Compra): abre directamente **la lista del último menú usado**; si
  existe el otro, se cambia tocando su nombre. En la cabecera se llama «Tu compra» (`compra.titulo`); en la barra y en el inicio, «Compra».
  - **Es una nevera con una nota por carpeta** (`logica/compra-notas.js`, con sus casos). Se marca tocando la línea entera: se tacha y baja al final de
    su nota; otra vez, vuelve. Con todo tachado, la carpeta se va a «Listas», abajo y plegada, donde se puede desmarcar. Una sola columna y notas
    rectas si no caben dos con la letra que tenga puesta el móvil (`useColumnas`).
  - **«Limpieza y casa» es una nota más**, la misma lista que hay bajo el fregadero, en los dos menús y también sin ninguno. No se va nunca, ni acabada
    ni vacía: su «+ Apuntar algo» abre `compra-limpieza`. Cuenta en «Quedan n» y va en lo que se comparte.
  - «necesitas… · tienes…» sale debajo de un alimento solo si ya hay algo en casa; si no, comprar y necesitar son lo mismo. Lo que no hace falta
    comprar, en «Ya en casa», plegado. Del nombre, lo del paréntesis final va debajo y pequeño (`partirNombre`).
  - **Lo tachado que no llega dice «aún faltan 500 g»** (`loQueFalta`, `ui/menu/notas-compra.js`): lo comprado en una semana sale tachado también en la
    otra, que puede pedir más. Se compara con lo que hay de verdad en la despensa, perdonando 10 g del redondeo. No cuenta como hecho (sigue arriba, en su nota y en «Quedan n») y
    al compartir va lo que falta. Para comprar el resto se destacha y se vuelve a tachar.
  - Sin confirmar, un aviso con su botón, y las líneas no se tocan.
  - **Qué es «usado»** (`menuEnUso`): el último que se abrió, se generó o del que se miró la lista. Se apunta en el aparato
    (`localStorage`, `fooddraft:menu-en-uso`), no en la cuenta: es una comodidad. Sin nada apuntado, o si ese menú ya no existe, el que se
    generó el último; si empatan, el completo.
  - «Lista de la compra», en el «⋯» de cada menú, abre esa pantalla con su menú y la semana que se estaba viendo (`params: { menu, semana }`), y al
    volver el menú está en el mismo día. Desde la pestaña, la semana es la que toca hoy (`semanaAlAbrir`) o, sin fecha, la última elegida.
  - Las dos listas solo se distinguen en sus líneas (`notas-compra.js`): la del completo resta lo que hay en casa y lleva cantidades; la del simple, no.
- **La compra no cuenta los días anteriores al día en que se generó el menú** (`huecosDeLaCompra`, `diasDeLaCompra`,
  `logica/menu-fechas.js`: el único sitio con la regla; las dos listas). Generado un jueves, lo del lunes al miércoles ya ha pasado y nunca
  se va a cocinar: pedirlo era comprar de más, sobre todo al hacer otro menú a mitad de semana.
  - El día en que se genera cuenta entero, también de noche: la app no sabe a qué hora se come. Se lee en la hora del aparato.
  - Lo que pasa **después** de generarlo y se queda sin marcar sigue contando: tampoco se ha descontado de la despensa, y quitarlo
    escondería lo que falta a quien no marca.
  - Hacen falta las dos fechas, `inicio` y el `generatedAt` de su entrada del historial. Si falta una, cuenta todo. También si se generó
    después del último día del menú: es un reloj mal puesto, y si no la lista saldría vacía. Repetir un menú es generarlo ese día.
  - `fechaConocida` recuerda y compara también `generatedAt`: sin eso, la lista saltaría un instante de 4 días a 7 al llegar el menú antes
    que su historial.
  - En pantalla (`lista-compra-piezas.jsx`): las fechas empiezan en el primer día que cuenta («24 dic – 27 dic»), también al compartir («Semana 1 · 24 dic – 27 dic»);
    debajo, solo si se ha quitado algún día, «No cuenta los días anteriores a este menú» (no va en lo que se comparte). Una semana entera
    de antes (se genera hoy y se dice «voy por la semana 2») conserva sus fechas y dice que ya había pasado, en vez de «No hace falta
    comprar nada» o «No hay ningún menú». Compartir el **menú** sigue diciendo la semana entera (`semanaConFechas`).
- **Los números del día** (`DayStatsPanel`), debajo de la comida: las kcal y los tres macros contra su objetivo, y la fibra (un mínimo), los azúcares y la sal (dos
  máximos; `nutrientesDelDia`, `logica/salud-publica.js`). La barra se llena al llegar al objetivo; en óxido, lo que se pasa: más del 110 % en las kcal y los macros, cualquier
  exceso en los dos máximos.
  - **Hoy, en cuanto se marca una comida, es lo que se lleva comido** (`comidoHoy`) y lo mismo dice la línea de debajo del día («Hoy · 383 de 1.800 kcal»); el menú entero pasa
    a una línea («Con todo el menú de hoy: 1.781 kcal»). Sin nada marcado, y en los demás días, el menú entero, con lo comido de verdad donde se sabe (`totalesDiaReal`): quien no
    marca nunca no ve un 0 todos los días.
  - «Comí otra cosa» no suma (no se sabe cuánto fue), y se dice debajo. Lo marcado antes de cambiar de menú suma sus kcal y sus macros, que es lo que se guardó, sin sal, azúcares ni fibra.
  - Si a un alimento de los que cuentan le falta la fibra, los azúcares o la sal, se dice (`datosQueFaltan`).
  - Las **medias de la semana** de esos tres, con los umbrales de la OMS (`resumenNutrientesSemana`), están en la hoja de los días.
  - Las kcal se escriben con el punto de los miles también en cuatro cifras (`conMiles`).
- **Iniciales de los macros** (pastillas, total de la comida, «Comido», objetivos por comida, imagen del
  catálogo): se traducen con `macro.letra.prot`, `.grasa` y `.carb`. P/G/C en español, catalán y gallego;
  P/F/C en inglés (*fat*) y P/G/K en euskera (*karbohidratoa*), las mismas que «Comido de verdad»
  (`mealDetail.comidoReal`). En el documento, «P/G/C» quiere decir esas tres, en el idioma que toque.
- **Hecha y «Cambié algo»** (B1+B3; solo Menú completo, el único que marca comidas): en la tarjeta de la
  comida, «Hecha» la da por buena y «Cambié algo» abre otra hoja, donde cada alimento lleva su ✓ (se quita si no se comió) y «Cambiar», por otro del catálogo propio
  (primero su carpeta, luego el resto; cantidad propuesta con las mismas kcal, redondeada sin pasar del
  ±10 %, que se afina con − y +). Lo cambiado sale en mostaza, lo de más en verde, y el plato dibujado cambia a la vez. Se marca para **hoy**, y solo en la comida de hoy (abajo), en `data.comidasCompletadas[fecha][tipo]` (desde R4 · S5b, guardado
  en el documento de su mes, `comidas-AAAA-MM-v1`; `data` lo junta: abajo, «Las comidas, por meses»),
  con un registro `{ hecha: true, slotId, semana, dia, fechaMenu?, macros, planificado, raciones?, cambios?, extras? }` (`registroComida`); los antiguos `true` los
  convierte `migrateData` en `{ hecha: true }`. Las kcal del día y de cada comida enseñan lo comido de verdad
  en las comidas con cambios (`totalesDiaReal`). La despensa descuenta lo comido de verdad.
  - **Solo en la comida de hoy** (`esLaComidaDeHoy`): la de otro día se mira y se ajusta, pero sale sin «Hecha» ni «Cambié algo». Antes salían
    en todas y marcaban siempre hoy, así que con la comida del jueves hecha la del viernes salía hecha. Con la fecha del menú, hoy es
    un solo día de los catorce, o ninguno si aún no ha empezado o ya ha acabado (entonces ninguna se puede dar por hecha hasta repetirlo o
    corregir la fecha; «No la hice» sí sale, y no recomienda «Cambié algo», que ahí no está). Sin fecha, es el día de la semana, en las dos semanas: las dos enseñan lo marcado hoy. Si «Cambié algo» se abre antes de medianoche y se guarda después,
    queda en el día en que se abrió.
- **«+ Comí algo más»**, dentro de «Cambié algo»: abre el buscador de siempre (solo el catálogo propio) y añade un alimento de más, con sus gramos
  (de partida, los de su carpeta: no sustituye a nada, no hay kcal que igualar) y «Quitar». Pueden ser varios, y el mismo dos veces. Se guarda en `extras:
  [{ foodId, gramos }]`, solo si hay alguno, y `macros` ya los incluye: quien suma un día no tiene que saber que existen.
  - **Suma siempre**, también la fruta y la verdura (la del plato no cuenta porque viene con el menú; esto se apunta a propósito). Solo se
    apunta: ni el resto del día, ni el menú, ni `planificado`, ni `cambios` cambian. La despensa lo descuenta y lo devuelve como lo demás.
  - **¿Tiene cambios?** lo dice `tieneCambios(registro)`, nunca `registro.cambios` a mano: una comida puede tener solo algo de más.
  - Sin gramos, a 0 o de un alimento que no está en el catálogo, no se guarda. Si se borra del catálogo después, la comida sigue enseñando las kcal
    guardadas; al abrir otra vez «Cambié algo» lo dice en su línea, y si se guarda deja de contar.
  - Campo opcional: sin migración, sin subir `version` y sin tocar las reglas de Firestore (el documento del mes es texto para ellas). Un registro
    sin el campo no tuvo nada de más, o es de antes de que existiera.
- **«No la hice»** (`ui/menu/no-la-hice.jsx`; solo Menú completo): un enlace discreto al pie de la hoja, que abre un recuadro con dos respuestas. Al contestar, la hoja se
  cierra; al abrirla otra vez, el recuadro sale arriba, y tocar la respuesta la quita. Se guarda en el mismo sitio que «Hecha», con `hecha: false` (`registroNoHecha`):
  - **«No comí»**: `macros` a 0. El día se puede sumar (500 + 800 + 300 + 0) y en el menú esa comida cuenta 0 kcal;
  - **«Comí otra cosa»**: `otra: true` y sin `macros`. No se sabe cuánto fue: ese día se queda sin sumar ni juzgar, y en el menú la
    comida sigue con las kcal del plan y la etiqueta «otra cosa». Si lo comido está en el catálogo, «Cambié algo» lo cuenta mejor, y la pantalla lo dice;
  - vale para **hoy y ayer**, y el día sale de la comida abierta (`fechaDeNoHecha`): la del lunes, abierta el martes, es la de ayer. En
    las demás no sale el enlace. Con la fecha del menú, un día suyo solo tiene una comida (la de esa fecha, no la de la otra semana), y en
    un día que no es del menú se puede contestar igual, sin decir de qué comida era. «Hecha» y «Cambié algo» son solo para la de hoy;
  - en el menú, un «No comí» pone su comida a 0 solo durante 14 días (`DIAS_DEL_MENU`): el menú son dos semanas, y si se sigue usando
    después, esa comida es ya la de otra vuelta. Un «No comí» de otra vuelta tampoco deja ver lo cambiado en una anterior.
- **Qué se lee de una marca: dos preguntas, dos funciones** (`logica/comida-real.js`). ¿Se hizo? `estaHecha`. ¿Cuánto se comió?
  `macrosDe` (`null` = no se sabe). Nunca se mira a mano si hay un registro: `hecha: false` también lo es.
- **Lo planificado** (`planificado`, y `antes` en cada cambio): lo que propuso la app, no lo que queda después de tocar − y +
  (`huecoPropuesto`: la entrada del historial que contiene el hueco, que guarda las raciones propuestas; si no está, el hueco del
  menú, solo si se sabe que nadie ha cambiado sus raciones). Se calcula con el catálogo del momento de marcar. Si falta cualquier
  pieza, `null`: una suma a medias parecería un plan más pequeño. Las raciones cambiadas con − y + van en `raciones`, con la propuesta y
  la final.
- **De qué comida es un «No la hice»** (`huecoDeNoHecha`). Cuando no se sabe si la comida abierta era la de ese día, se guarda la
  respuesta con `slotId`, `semana`, `dia` y `planificado` a `null`, el menú y la compra no se tocan, y el recuadro dice por qué
  (`motivoSinHueco`; si se sabe, dice la semana). Si después se corrige la fecha y ya se sabría, lo guardado sigue sin contar: el recuadro
  dice que se quite y se ponga otra vez (`GUARDADA_SIN_COMIDA`). **Con la fecha del menú** no se sabe en dos casos: ese día no es de este menú, o es
  ayer y el menú se puso ayer u hoy (pudo ser después de esa comida). **Sin fecha**, en estos:
  - **ayer**, si el menú se puso ayer mismo (pudo ser después de esa comida) o ya es de hoy;
  - **sábado y domingo** de la semana en que se puso, si se puso después del lunes: lo normal es hacerlo para la semana siguiente, y
    entonces «domingo» es el que viene. Límites: si se hace entre semana para la siguiente, los días que quedan de esa se dan por suyos; y
    un sábado o domingo de hoy con un menú del que no se sabe la fecha (de antes del motor), también;
  - «se puso» es cuando se generó o, después de «Deshacer», cuando volvió (`_g`);
  - si ese día ya había una marca que decía de qué comida era (y es del mismo día de la semana), manda ella aunque esté
    abierta la de la otra semana o la de un menú nuevo: es una corrección. Para apuntar otra comida, se quita la marca y se pone otra vez.
    La excepción: si el menú tiene fecha y lo marcado es otra comida suya, se marcó con la fecha mal puesta, y manda la que toca ese día.
- **Con el motor de sincronización** (R4; `sincronizacion.md`):
  - **marcar y desmarcar una comida** (desde S2, `logica/datos-operaciones.js`) son `ponerComida` y `quitarComida` (con el
    día, que decide la pantalla al marcar; gana lo hecho más tarde en el mismo día y tipo; lo que ya está así no hace
    nada). Desde S4b la pantalla manda `ponerComidaConDespensa` o `quitarComidaConDespensa` (`despensa.marcarComida`), que
    aplican esas mismas y, solo si se aplica la marca, descuentan o devuelven en la despensa (`despensa.md`);
  - **las comidas, por meses** (desde S5b, `logica/comidas-meses.js`; `sincronizacion.md`, «Las comidas por meses en la app
    (S5b)»): las marcas se guardan en el documento de su mes (`comidas-AAAA-MM-v1`), no en `data-v1`, y `data` las junta con lo
    que quede en `data-v1` (las de antes de la mudanza, que se hace sola al abrir). El Menú completo usa los meses del menú
    que se ve (del mes en que se generó al de hoy, `mesesDelMenu`) mientras está abierto, así que «Hecha»
    sale igual que antes, también con lo marcado en el otro aparato. **Como mucho 12 meses** (un tope que no está en el diseño:
    son meses escuchados mientras el Menú está abierto). Con un menú que se sigue usando más de un año sin regenerarlo, una
    comida marcada con «Cambié algo» hace más de 12 meses, y no después, enseña las kcal del menú en vez de las de verdad;
  - **tachar una fila de la lista del Menú simple** (desde S2) es `marcarFila` («pon» o «quita», con el `generadoEn` de la
    lista que se ve: una marca hecha sin conexión sobre la lista de un menú que el otro aparato ya ha sustituido se
    descarta, con el aviso de D-R4-2);
  - **los menús y sus historiales** (desde S4a, `logica/menu-operaciones.js`; diseño en
    `local/auditoria-2026-11/16-r4-s4-menus-despensa.md`, no está en el repositorio): generar, deshacer y cambiar las
    raciones de un hueco son `generarMenu`, `deshacerMenu` y `editarHueco`. El menú generado (aleatorio) viaja entero en la
    operación. Generar y deshacer **reinician la lista de la compra de `data-v1` en la misma operación**, así que el menú y
    su lista salen juntos. Lo que se hace en un aparato aparece en el otro sin recargar (el menú, el historial, las
    raciones, la lista), y sin conexión se sigue pudiendo generar, deshacer y cambiar raciones: sale todo al volver, aunque
    se cierre la app (la cabecera lo dice). Las reglas:
    - **el menú actual** es la entrada del historial cuyo primer hueco tiene el mismo id (`entradaActual`, la regla de
      `menuEstaConfirmado`); si ninguna cuadra (un menú escrito por una copia de antes), la primera del historial, como
      suponía «Deshacer» antes. «Deshacer» se puede pulsar si el menú actual tiene otra entrada después (`puedeDeshacer`);
    - **gana el menú puesto más tarde** (generado o deshecho), por su marca `_g`. Un menú generado que pierde contra otro
      más nuevo (los dos aparatos generan sin verse) **no queda en el historial** (decisión D1 de Pablo): una lista suelta no
      puede guardar «esta entrada se quitó», y si entrara, un menú ya deshecho podría volver a aparecer;
    - **deshacer** lo que ya deshizo el otro aparato no hace nada (sin aviso); deshacer un menú que el otro aparato cambió
      antes sin que este lo viera se descarta con el aviso de D-R4-2 (decisión D5: el texto de siempre);
    - **las raciones** llevan un sello por ración (`_t`), así que cambiar el arroz en un aparato y el pollo en el otro
      se quedan los dos. Cambiar las raciones de un hueco que ya no existe (el menú se regeneró en el otro aparato) se
      descarta con el aviso; un cambio más viejo que el menú puesto no hace nada. La marca de «todas» (`*`) es de cuando había un «Restablecer»;
    - la hoja de una comida abierta se cierra solo si su hueco deja de existir (otro menú en el otro aparato).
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

## La pestaña Platos

Lo que puede salir en los menús (`ui/catalogo/`, menos `alimentos.jsx`, que es el Catálogo). Diseño en `local/ideas/menu-estetica/` (imágenes 34 y 42 a 46; no
está en el repositorio).

| Archivo | Qué es |
|---|---|
| `logica/platos.js` | Las cuentas, sin React: el reparto en %, los puntos del plato, las veces y la ficha de un plato |
| `mesa.jsx` | La entrada (`config-root`): la mesa puesta, con la lista de la última parte tocada debajo, y Combinaciones y «¿Qué cocino?» |
| `categoria.jsx` | Una parte por dentro: las que van en %, las proteínas y los especiales |
| `plato-repartido.jsx` | El plato de cerca, con sus porciones y sus puntos |
| `platos.jsx` | La hoja de un plato: crearlo, cambiarlo y quitarlo |
| `grupo.jsx` | Un grupo desplegado en la lista, la hoja de crearlo y el aviso de borrarlo |
| `reglas.jsx` | Combinaciones |
| `guardado-solo.js` | `useGuardadoSolo`: lo que se guarda al parar, y «Deshacer» |
| `piezas.jsx`, `dibujos.jsx`, `tema.js` | La fila, las opciones en fila y demás; el dibujo de cada plato; los colores de los dibujos |
| `modales.jsx` | Qué hoja o qué aviso está abierto, para toda la app |

- **Se llega tocando la mesa**: cada parte abre la suya, y los botones de arriba pasan de una a otra (`empezar`, no `entrar`: la flecha vuelve siempre a la mesa).
  Las cuatro del plato van juntas y los desayunos, medias mañanas y meriendas, también. Tocar un plato en la lista de la mesa abre su hoja sin entrar.
- **Las que van en %** (hidratos, verduras, grasas, desayunos, medias mañanas, meriendas y cerrados; `CON_REPARTO`) **siempre suman 100**. El menú nunca ha leído
  `probabilidad` como un %, sino como un peso: la divide entre la suma de todas. Por eso se enseña la parte que le toca a cada uno de verdad (`partesDe`):
  dos al 40 son 50 y 50. Al cambiar uno, los demás se ajustan en proporción (`repartir`); arrastrar un punto pasa de un vecino al otro (`moverPunto`).
  **Por mirar no se escribe nada**: una cuenta cuyos números no sumaban 100 los conserva hasta que toca algo, y su menú sale igual antes y después. Al quitar
  un plato tampoco se reescriben los demás, que se enseñan ya repartidos.
- Los platos cerrados no llevan puntos, como en el diseño: solo − y +, con las veces del grupo encima.
- **Por veces**: las proteínas y los especiales, siempre contados en las dos semanas. Uno «por semana» sube de dos en dos y se guarda por semana (`cantidadPara`);
  de una cosa a otra se cambia en su hoja. El plato de las proteínas son las 28 comidas y cenas menos los cerrados: lo que no llenan las demás es de «La base»
  o, sin base, un hueco, y lo dice. Si se ponen más de las que caben, también. Los especiales no llevan plato, porque no le quitan el sitio a nada.
- **Se guarda solo** 600 ms después del último toque (o de levantar el dedo), al salir de la pantalla y al dejar la app en segundo plano. Solo se pierde si la
  página se recarga o se cierra de golpe antes de eso. Un toque en + cambia
  varios platos, y cada uno es una operación del motor: sin esa espera serían decenas en unos segundos. Los toques seguidos en el mismo plato parten todos de
  lo que había al primero, para que los redondeos no tuerzan a los demás: subir uno a 95, parar y volver los deja como estaban.
- **«Deshacer»** quita los cambios de uno en uno mientras se está en la pantalla. No deshace lo que se guarda en una hoja, y deja de ofrecerse si lo que
  cambió ya no está como lo dejó (una hoja, otro aparato): devolver lo de antes mezclaría dos repartos. En Combinaciones, solo el último.
- **El dedo en un punto del plato es del punto; en el resto, baja la página.** Lo hace un `touchstart` no pasivo en el `<svg>`: `touch-action: none` en una pieza
  de dentro no hace efecto en Chromium. Una prueba con el ratón no lo ve: `platos.spec.mjs` lo mira con toques.
- **El orden de la lista** se decide al entrar, de más a menos, y no cambia mientras se está: la fila se iría de debajo del dedo.
- **La hoja de un plato** se guarda con «Listo», y manda solo lo cambiado desde que se abrió. Cambiar ahí su % ajusta también a los demás
  (`ajusteDeLosDemas`), con una operación por plato. Uno nuevo entra a partes iguales con los que hay. «Quitar» pregunta encima de la hoja.
- **Combinaciones**: Nunca, Menos, Bastante y Siempre son los niveles `nula`, `baja`, `alta` y `maxima` de siempre (`ruleLevel.*`). «Siempre» es siempre que
  se pueda.
- Con dos aparatos repartiendo lo mismo a la vez, cada `probabilidad` gana por su hora y lo guardado puede no sumar 100; lo que se enseña, sí.

## Borrar un alimento que está en un plato

Un desayuno, una media mañana, una merienda o un plato cerrado llevan su `composicion`. Al borrar un alimento que está en alguna,
la app dice en qué platos está y pregunta (`ui/catalogo/borrar-alimento.jsx`; decisión de Pablo):

- **Quitarlo de los platos.** No se ofrece si en alguno es lo único que hay (las filas a las que ya les falta el alimento no cuentan): se
  quedaría vacío. Se dice en cuál.
- **Cambiarlo por otro**, con el buscador de «Cambié algo» (`ui/comun/elegir-alimento.jsx`). Los gramos nuevos dan las mismas calorías, al
  gramo (`gramosConLasMismasKcal`, `logica/macros.js`; sin kcal en uno de los dos, los mismos, y se dice), y se enseñan antes de aceptar.
- **Cancelar.**

Los ingredientes sueltos enlazados a él («Pollo» → pechuga) se quedan sin enlazar en los dos casos, con su aviso de siempre, encima de los botones.

**Las comidas ya marcadas con «Cambié algo»** no cambian de calorías: se enseñan las guardadas al marcarla (`macrosConCambios`,
`logica/comida-real.js`), también si el plato se corrige a mano. Solo se vuelven a calcular si después se tocan sus raciones con − y +. Para eso, y
para abrir otra vez «Cambié algo», cada cambio tiene que ir a su alimento: se guardan por la posición en el plato, y al quitar una fila las de debajo
suben. `cambiosEnSuSitio` comprueba qué alimento había (`antes`), lo busca en el resto del plato y, si ya no está, no aplica ese cambio. Los registros
antiguos sin `antes` se calculan con el plato de ahora y van por la posición. Una comida marcada con «Hecha», sin cambios, enseña las del plato de ahora, como siempre. Límite: si las raciones se
tocaron **antes** de marcarla y se dejaron como estaban (− y luego +), no se distingue de haberlas tocado después, y se vuelve a calcular.

**Los platos a los que ya les falta uno** (de cuando se borraba sin preguntar) no se arreglan solos: no se sabe qué era. Dicen «Falta un
alimento» en su fila, en su hoja, en la hoja de la comida, al compartir y en las dos listas de la compra, que además dicen en qué platos
(`filasSinAlimento`, `nombreDeLoQueFalta`). Nunca se enseña el identificador. Sus calorías son las del resto. Tachar esa fila
de la compra no mete nada en la despensa.

## Grupos del catálogo

Un grupo (`blocks[]` de `data-v1`) reúne platos que se reparten juntos; sus platos son ingredientes con `blockId` y
`ruleType: "bloque_miembro"`. Cualquier cuenta crea los suyos; los de la semilla de antes del 14-sep (los de Pablo) se editan
igual. El diseño, con sus tres rondas de revisión y las decisiones de Pablo (D1-D10), está en
`local/auditoria-2026-11/14-grupos-del-catalogo.md` (no está en el repositorio).

- **Platos cerrados** (Platos → Cerrados): un solo grupo por cuenta, el que lee el
  generador (el primero con `category: "cerrado"`). Se crea solo con el primer plato, desde «Añadir» o desde
  «¿Qué cocino?» → «Guardar en Platos cerrados», con 1 vez cada 2 semanas y el id fijo `b_cerrados`, sin `name` (la
  pantalla dice siempre «Platos cerrados» en el idioma de la app, también en el de Pablo, que lo guarda en español: D9).
  Sus veces, encima del plato. No se borra (D7): vacío, no hace nada en el menú. Cada vez se sortea uno por
  su porcentaje, procurando no repetir (el de la última vez y los que ya han salido, mientras quede otro): lo dice la nota de la pantalla.
- **Grupos de proteína** (Platos → Proteínas): «Crear grupo» abre una hoja con el nombre, las veces (de 1 a 28; `cicloFrecuencia`) y cómo sale, «Igual siempre»
  o «Distinto cada semana» (`weeklyPattern`). Empieza con 2 veces y sin platos (D5, D10), ya desplegado. Es una fila más de la lista; **al tocarla se despliega** y ahí
  está todo: cómo sale, el número de cada plato, «Añadir al grupo» (D1: no se mueve a un grupo una proteína que ya existe), cambiar el nombre y borrarlo **con sus
  platos**, después de un aviso que los nombra. Lo de dentro se guarda solo, campo a campo: un plato que otro aparato añade sale al momento.
- **El número de cada plato**: su peso o, con «Distinto cada semana», sus veces de «Una semana» y «La otra». Cambiar de una cosa a otra no borra nada: lo que no se
  ve se conserva. Un plato nuevo lleva siempre peso 1 y 1 y 1 (D6), se vean o no. Un peso que falta se enseña como 0, que es lo que cuenta el sorteo, y no se
  escribe mientras no se toque. A uno sin sus dos números le salen en blanco; al tocar uno, el otro queda en 0, a la vista. Con «Distinto cada semana», el + se
  para cuando el grupo llega a 14 esa semana (comida y cena de los 7 días: `topesDeSemana`).
- **La línea de dentro** dice lo que hace el menú: «De cada 3 veces que toca», si los pesos se pueden leer así (`deCadaCuantas`: dos platos o más, pesos enteros y
  más de 1 vez); si no, la de `lineaDelGrupo` (con 1 vez sale uno por peso sin repetir el de la vez anterior; con patrón, el sorteo de las semanas; y si a algún
  plato le faltan sus números, que el grupo sale sus veces hasta ponerlos). Nunca un %: con 1 vez y dos platos alternan, pese lo que pese cada uno (D3).
  **Ningún grupo enseña ya su `distribucion`** (D4): se conservan guardadas y salen en «Descargar mis datos».

**Por qué los números van en cada plato** (`vecesSemanas: [una semana, la otra]`, `logica/grupos.js`). El patrón del grupo
guarda los números por posición (`weeklyPattern[s].counts[i]`, el plato i-ésimo del grupo en el orden de `ingredients`) y
el generador solo lo usaba si había tantos números como platos; si no, caía en silencio a `cicloFrecuencia`. Añadir o
quitar un plato descuadraba los de los demás, y con dos aparatos (cada uno manda lo que cambia, `sincronizacion.md`)
el patrón entero de uno pisaría el del otro. Ahora cada plato guarda sus dos números y `weeklyPattern` es **derivado**:
`patronesAlDia` lo rehace con ellos en cada operación (`aplicada`, `logica/datos-operaciones.js`) y en `migrateData`. Se
sigue guardando con la misma forma porque es lo que leen las copias de la app de antes de este cambio.

**La regla común** (`usaPatron`): un grupo usa su patrón si es de dos semanas, tiene al menos un plato activo y **todos**
tienen sus dos números (enteros ≥ 0). La usan la migración, las operaciones, el generador (`generateMenu` y
`lastPicksFromHistory`) y la tarjeta. Si a algún plato le faltan, nada se rehace ni se inventa, y el generador cae a las
veces, como hacía antes con un patrón que no cuadraba (revisión del diseño, I1 e I2). Un patrón de otra forma (la app no
lo escribe) cuenta como «sin patrón» en todas partes.

**La migración** (`migrateData`): a los platos sin números de un grupo con patrón les pone los de su posición, solo si
el patrón cuadra (tantos números como platos activos, y los que ya tienen los suyos coinciden con su posición): los
grupos de antes (el «Pollo picado» de Pablo: carne picada 2 y 1, hamburguesa 0 y 1) y un plato editado con una copia de
la app de antes, cuyo editor borra lo que no conoce. Si no cuadra, no inventa nada. No mira el sello de los números: lo
dejan las operaciones que los ponen y ninguna los quita (para que un grupo deje de usar su patrón se cambia el modo),
así que una copia de antes que borra los de un plato ya cambiado con el motor no se los lleva para siempre. El patrón
del «Pollo picado» por nombre (semilla antigua) ya no se pone a un documento que va por el motor: pasar ese grupo a «X
veces» no duraría. Sin subir ninguna versión: `vecesSemanas` es un campo opcional nuevo.

**El generador**: un grupo de cerrados vacío ya no aparta huecos (antes dejaba una comida por ciclo sin proteína), y un
grupo semanal sale con los números de sus platos (nunca los del patrón guardado por posición).

**Con dos aparatos** (operaciones `crearBloque`, `crearPlatoCerrado`, `crearMiembro`, `editarGrupo` y `quitarBloque`;
`sincronizacion.md`): el grupo de cerrados lo elige `crearPlatoCerrado` al aplicarse, así que dos aparatos que guardan su
primer plato cerrado a la vez acaban con uno solo; un plato añadido a un grupo que el otro aparato ha borrado se descarta
con el aviso de D-R4-2 (o, si llegó antes que el borrado, se va con el grupo): nunca queda un plato con un `blockId` que
no existe; y el modo del grupo viaja aparte de sus números, así que cambiar un número sin haber visto que el otro aparato
lo pasó a «X veces» no vuelve a poner el patrón.

## Limitaciones conocidas

- «Comí algo más» y las copias viejas: una copia de la app de antes de `extras` que vuelva a guardar esa comida (con «Hecha», «Cambié algo» o «No la
  hice») los pierde, porque el registro se sustituye entero. Aceptado. Si solo la mira, no pasa nada: las kcal del día en Informes le salen bien (van en
  `macros`), aunque en el menú le enseña las del plan si no había otro cambio.
- «Comí algo más» y un menú nuevo el mismo día: la comida sale «Hecha», pero «Cambié algo» se abre vacío, porque lo guardado es de una comida
  del menú anterior. Guardar lo sustituye entero, también lo de más. Con `cambios` es lógico (dependen del plato); conservar los `extras` está sin decidir.
- La frase de debajo de la lista de «Cambié algo» («la cantidad que te proponemos da más o menos las mismas kcal») solo vale para lo que se cambia por
  otra cosa: en un alimento de más, la cantidad es la de partida de su carpeta.
- La fecha del menú: la que se pone sola es una suposición (quien genera un jueves para la semana siguiente tiene que cambiarla); generar en
  fin de semana quita de la vista el menú que aún se usa sábado y domingo («Deshacer» lo recupera, pero quita el nuevo); cambiar la fecha no rehace el `fechaMenu` de lo ya
  marcado; y un menú repetido conserva las raciones de hace dos semanas, aunque hayan cambiado los objetivos, y su `planificado` parte de ellas.
- La compra sin los días de antes del menú: **a quien tacha la compra pero no marca lo que come, un menú nuevo a mitad de semana le puede
  pedir de menos** (aceptado por Pablo). Con 100 g de arroz al día: el lunes compra 700, come 300 sin marcarlos y el jueves genera otro
  menú, que necesita 1100. La despensa dice 700 y hay 400, así que el ciclo pide 400 cuando faltan 700. Antes acertaba por casualidad (los
  300 de más que pedía eran los 300 sin marcar), y a quien sí marca le pedía 300 de más. En el Menú simple no pasa: no resta lo de casa.
  Además, un reloj adelantado que no pase del final del menú puede quitar algún día de más (las fechas y la línea gris lo enseñan), y al
  cambiar de zona horaria el día de generarlo puede bailar uno.
- Tachar la compra y **después** corregir la semana del menú: la fila sigue tachada con lo comprado. Con 100 g de arroz al día y nada en casa,
  generado un jueves: se tachan 400 g, se dice «todavía no he empezado» y la semana 1 pasa a necesitar 700. Pone «aún faltan 300 g», también al
  compartir, pero para apuntar lo que se compre de más hay que destachar y volver a tachar: lo comprado se queda fijo al tachar (`calcularListaNeta`).
- La fecha del menú, apuntado en su revisión y sin hacer (S2-S4):
  - pasar de día a medianoche con la app abierta (`useDiaDelMenu`) no tiene prueba automática: solo se ha probado a mano;
  - quitar el mediodía de `desdeElLunes` solo se notaría al oeste de Greenwich, y `validacion/` no se pasa con una zona americana;
  - si la entrada del historial desaparece con la app abierta (una copia de antes de S4 que lo pisa), la ventana se cierra sin guardar ni
    decirlo, hasta recargar.
- Rachas: el motor sortea cada comida por separado y puede repetir el mismo carbohidrato o verdura varias
  veces seguidas (aparcado a propósito; `local/diagnostico-2026-10/07-datos-y-deuda.md`, B2).
- Grupos (apuntado para Pablo, fuera del diseño 14): «Repetir el cuestionario» sustituye todos los platos del catálogo,
  también los de los grupos y los cerrados, y deja los grupos vacíos; las reglas de combinación que nombran un plato
  borrado (suelto o de un grupo borrado) se quedan apuntando a él (salen como «(alimento eliminado)», y se pueden quitar de la combinación);
  y un grupo «Distinto cada semana» con todos sus números a 0 se puede guardar, no sale nunca y sigue diciendo la línea del sorteo.
- Especiales: el menú solo usa el primero (`menu-generador.js`, paso 5). Se pueden añadir más, y la pantalla no lo avisa.
- Menús con dos aparatos (S4a): un menú generado que pierde contra otro más nuevo no queda en el historial (D1); la lista
  de la compra que viene dentro de `generarMenu` no se reinicia si hay un reinicio más nuevo de una cola de antes de S4
  (`reiniciarLista`); y **una copia de la app de antes de S4** (abierta desde antes de subirlo) sigue guardando el menú y el
  historial enteros desde la memoria hasta que se recarga, y puede pisar lo que haya hecho el motor entretanto (una
  operación confirmada que se pisa se vuelve a enviar a los 3 minutos). Tras subir S4, hay que recargar la app en todos
  los aparatos.
- Con dos aparatos, un plato que uno añade a un grupo y que llega antes que el borrado del grupo hecho en el otro (sin
  conexión) se va con el grupo, aunque no salía en el aviso de borrar. Una copia de la app anterior a S2 que guarde el
  documento entero puede devolver un grupo borrado (límite de S2: recargar todos los aparatos tras subir), y una copia de
  antes de este cambio que se **abra** después de pasar el «Pollo picado» a «X veces» le vuelve a poner el patrón con su
  migración por nombre (se arregla volviendo a cambiarlo).
