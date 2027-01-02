# Despensa («¿Qué tengo?») y la cocina dibujada

Léelo antes de tocar `ui/despensa/`, `ui/estado/despensa.js`, `logica/despensa.js`, `logica/nevera.js` o
`logica/lista-compra-neta.js`.

## Archivos

- `ui/despensa/despensa.jsx`: la pantalla, con dos vistas del mismo contenido: **Dibujo** y **Lista**
  (`lista.jsx`), que se cambian en la pastilla de arriba, al lado de «+ Añadir». La vista elegida se recuerda en `localStorage` (`fooddraft:vista-despensa`).
- `ui/despensa/cocina.jsx` (la escena), `panel.jsx` (interior a pantalla completa, `MarcoPanel`),
  `editar.jsx` (fichas), `anadir.jsx`, `fregadero.jsx`, `detalles.jsx` (frutero, planta, mosca, lámpara),
  `dibujos.jsx` (SVG de la escena, `ESCENA_ANCHO`/`ESCENA_ALTO`, `FondoCocina`), `alimentos.jsx` (dibujo
  propio de los 43 alimentos base), `piezas.jsx` (`MarcaAlimento`, `emojiDe`), `tema.js` (colores).
- `ui/estado/despensa.js`: `useDespensa`. `logica/despensa.js`, `logica/nevera.js`,
  `logica/lista-compra-neta.js`.
- `logica/despensa-operaciones.js`: la despensa como operaciones del motor de sincronización (R4, S4b): su clave y su
  migración, las operaciones (con los recuentos y los movimientos) y lo que manda cada pantalla. Abajo, «Con el motor de
  sincronización».
- Diseño: `local/ideas/diseno-nevera/` (propuestas originales), `local/ideas/esteticas/v2-07-cocina.html`
  (detalles), `local/ideas/despensa-fase-a-plan.md`.

## Reglas de esta área

- **Clave propia** `rueda-de-platos:despensa-v1`, con su versión y su migración: **no pasa por `migrateData`**. Desde
  S4b va por el motor, con `migrarDespensaMotor` (`logica/despensa-operaciones.js`: lo de `migrarDespensa`, pero
  determinista y sin `hoy`). Si cambia su forma, el parche va en las dos y sus casos en `validacion/` (grupos «Despensa y
  lista de la compra neta» y «Despensa (R4, S4b)»).
- **Qué va en cada hueco** (puerta, baldas, cajón, cesta...) **y con qué dibujo** lo decide
  `logica/nevera.js`, con sus casos (grupo «Colocación en la nevera»). La interfaz solo pinta lo que le llega
  de `useDespensa().huecos(zona)`. Si algo es una bebida (va a la puerta) se deduce del nombre: el catálogo
  no tiene carpeta de bebidas.
- **Los colores salen del tema** (`ui/despensa/tema.js`, hoy solo «retro»), nunca escritos a mano en los
  componentes: otro estilo sería una entrada nueva ahí. Dibujos en SVG propio, sin imágenes externas.
- **Al añadir un alimento a `FOODS_SEED`, dibújalo** (y ponle su pieza servida: `servido.md`) en `ui/despensa/alimentos.jsx` (con su id como clave,
  caja de 48 × 48): el caso «Dibujo propio» de `validacion/` cuenta que estén todos.
- La fecha de cambio (`actualizado` de cada entrada) la pone **`sellarCambios`** (`logica/despensa.js`) con cada cambio:
  desde S4b, cada operación del motor al aplicarse, con su día (la fecha real del aparato al hacerla).
- **Cada cambio es una operación del motor** (desde S4b): el hook nunca escribe la despensa entera. Qué operación se
  manda lo decide `logica/despensa-operaciones.js` («Lo que manda cada pantalla») con lo que se ve en ese momento.
- Todo se coloca en unidades del dibujo (`ESCENA_ANCHO` × `ESCENA_ALTO`) sobre un contenedor con esa misma
  proporción: la escena se escala entera con el ancho de la pantalla.
- **Reducir movimiento**: sin animaciones. El interior se abre al instante, la vitro navega sin esperar al
  fuego, el grifo llena la botella sin gota (si se desborda, todo aparece ya en el suelo y al recogerlo
  vuelve de golpe); la fruta no salta, la planta y la lámpara no se mueven (la luz solo parpadea) y la mosca
  aparece y desaparece sin volar; su mancha se quita sin fundido.
- Borrar un alimento del catálogo lo quita también de la despensa, **en la misma operación** (desde S4b:
  `quitarAlimentoConDespensa`, o `quitarAlimentoDePlatos` si está en algún plato, que manda `useCatalogo`; `menu.md`, «Borrar un
  alimento que está en un plato»). Marcar una comida y descontarla, igual (`marcarComida` de
  `useDespensa`, que recibe `datos` de `app.jsx`).

## Modelo de datos

Lo que hay en casa, por zonas (despensa, nevera, congelador), en gramos aproximados; la verdura y la fruta
solo como «tengo / no tengo». Dentro de la misma clave: el menú confirmado (`menuConfirmadoId`), lo comprado
(`compras`), lo descontado por comida (`consumos`, por fecha y tipo de comida) y la lista de limpieza
(`limpieza`). Cada entrada lleva `actualizado`. Desde S4b lleva también campos técnicos del motor, que la exportación no
saca: `_sellos`, `_aplicadas` (los últimos 300 movimientos) y `_t` dentro de cada consumo y cada compra (abajo).

## Cómo funciona

**Relación con el Menú completo** (el Menú simple queda fuera y conserva su `calcularListaCompra` con
casillas en `data.listaCompraSimple`):
- **Un menú recién generado es un borrador** hasta que se confirma. Se guarda el id de `menu[0]`
  (`menuConfirmadoId`): sobrevive a ajustar raciones y vuelve a coincidir con «Deshacer».
- **La lista de la compra es neta** (`calcularListaNeta`): necesidad de las comidas *pendientes* menos lo que
  hay, agrupada por alimento. Antes de confirmar es provisional y sin casillas; después, tachar mete lo
  comprado en la despensa (`despensa.compras`) y destachar lo saca.
- **La lista no cuenta los días anteriores al día en que se generó el menú** (`huecosDeLaCompra`, `logica/menu-fechas.js`; el porqué, los
  casos y el límite de quien no marca lo que come, en `menu.md`). Se filtra **solo dentro de `listaNeta`** (`useDespensa`, que recibe la
  fecha del menú): lo demás necesita el menú entero, porque «confirmado» compara el id de su primer hueco y sin el lunes dejaría de
  estarlo. `calcularListaNeta` no sabe nada de fechas.
- **Completar una comida descuenta** lo que lleva (sin bajar de cero) y desmarcarla devuelve exactamente lo
  descontado (`despensa.consumos`). Una comida con consumo ya no cuenta como pendiente: nada se cuenta dos
  veces. Si se marca con «Cambié algo», se devuelve lo descontado antes y se descuenta lo comido de verdad, con lo de «+ Comí algo más»
  (`necesidadesComidaReal`). Solo se descuenta con un menú confirmado.
- **«No la hice» no descuenta nada y devuelve lo que «Hecha» hubiera descontado.** Deja su consumo vacío (`items: []`) con el `slotId`
  de la comida: ya no está pendiente y sale de la lista de la compra. Si no se sabe qué comida era (`slotId: null`; ver `menu.md`),
  ninguna sale de la lista. Con el menú sin confirmar y sin nada descontado, no toca la despensa. Lo que se descontó en un menú que
  ya no es el confirmado no se devuelve: confirmar otro recorta los consumos del anterior (`confirmarMenu`).
- Las dos listas de la compra tienen el botón Compartir (ver `menu.md`).

**Con el motor de sincronización** (desde R4, S4b; `sincronizacion.md`, «La despensa en el motor»; diseño en
`local/auditoria-2026-11/16-r4-s4-menus-despensa.md`, no está en el repositorio): lo que se hace en un aparato aparece en
el otro sin recargar, y sin conexión se sigue pudiendo apuntar, tachar en el súper y marcar comidas (sale todo al volver,
aunque se cierre la app). Las cantidades, con dos aparatos (decisión D2 de Pablo):
- **recuento** («tengo 300 g»): lo que se **escribe** en el campo de la cantidad (la lista o la ficha). Absoluto;
- **movimiento**: añadir algo que ya había, tachar y destachar la compra, descontar y devolver una comida, juntar al cambiar
  de zona y los **botones −100/−50/+50/+100 de la ficha** (son «he gastado 50 g», no «quedan 250 g»).
- La regla de fondo, para una sola persona: **un recuento ya incluye todo lo que pasó antes que él**. Un movimiento anterior
  al último recuento no se aplica; uno posterior se suma, también si el recuento llega después (contar 300 g sin red y comer
  80 g en el otro aparato da 220 g, llegue antes lo que llegue). Descontar y devolver una comida se deciden por alimento (si
  se contó el arroz después de comer, no se vuelve a descontar de otra entrada de arroz); lo demás, por la entrada que
  toca. Lo que deshace algo (desmarcar una comida, destachar) se compara con la hora de lo que deshace: marcar, recontar y
  desmarcar no devuelve nada. Es exacto mientras haya existencias. Nunca se descuenta dos veces; lo que puede pasar es que
  se descuente **de menos**, y entonces en la despensa queda **más** de lo que hay de verdad.
- **El campo de la cantidad de la lista** se comporta como el de los pasos: mientras se escribe no cambia por lo que llega
  del otro aparato, y al salir solo guarda si se ha escrito algo (salir sin escribir no pisa un descuento que haya llegado).
- **La ficha**: si solo se han usado los botones, guarda un movimiento (la diferencia con lo que había al abrirla); si se
  ha escrito, un recuento. La zona y «tengo / se acabó», solo si se han cambiado.
- **Tachar sin conexión** en una lista que el otro aparato ha cambiado (otro menú confirmado, o quitada la confirmación):
  lo comprado entra en casa sin tachar nada en la lista nueva (D3). Destachar en una lista que ya no es la de ahora no
  hace nada. La misma fila tachada en los dos aparatos es una sola compra.
- **Marcar una comida** es una sola operación con la marca: si la marca no se aplica (un desmarcar más nuevo del otro
  aparato), no se descuenta nada. «Cambié algo» descuenta lo nuevo con la hora de la comida. «No la hice» usa las mismas
  operaciones con una lista vacía, y la manda aunque no vea ningún consumo si el menú está confirmado: otro aparato pudo marcarla
  «Hecha» sin que este lo sepa. Pasar de «No la hice» a «Hecha» **no** hereda la hora de la primera (`desde: null`): un recuento
  hecho entre las dos es anterior a la comida, y heredándola no se descontaría nada.
- Dos «añadir arroz» a la misma zona desde dos aparatos sin verse acaban en una entrada con la suma. La lista de limpieza ya
  no alterna: tachar es «pon».

**Queda poco** (`alertasStock`): lo acabado o con menos de una ración media (la media de los gramos con que
sale en los platos del usuario; si ningún plato lo usa, la cantidad por defecto de su carpeta) sale en rojo,
con un punto en el botón de su zona y un aviso arriba de «¿Qué tengo?» que se cierra hasta el día siguiente
(`localStorage`, `fooddraft:aviso-stock-cerrado`). Solo automático, sin mínimos a mano (decisión de Pablo).

**Limpieza y casa** (`despensa.limpieza`): lista de la compra de lo que no es comida, en texto libre, fuera
del catálogo y del menú. Se ve debajo del fregadero (con la misma explicación que en Compra › Limpieza y casa: `navegacion.md`), en la vista de lista y como una nota más en la
compra, sea de qué menú sea (`menu.md`, «Compra»).

**Emoji de cada alimento** (F3, `food.emoji`, opcional): los de `FOODS_SEED` traen uno distinto cada uno (lo
completa `migrateData` en las cuentas existentes, sin pisar uno cambiado ni uno borrado a propósito, que se
guarda como `""`); el usuario lo cambia al editar el alimento (se queda el primer emoji de lo que escriba,
`primerEmoji`). Sin emoji, el de su carpeta (`emojiDe`). En la Lista sale en lugar del de la carpeta; en el
Dibujo, como una pegatina encima del dibujo genérico.

**Dibujo propio de los alimentos base**: los 43 de `FOODS_SEED` tienen su dibujo, que sustituye al genérico
de su forma **y** a la pegatina del emoji en la nevera, el estante, la Lista y «Añadir» (`MarcaAlimento`).
Lo decide `dibujoPropio(food, FOODS_SEED)` (`repartirEnHuecos` lo añade como `dibujo` a cada entrada): solo
los de la semilla, y no si el usuario les cambió el emoji (entonces manda el suyo; si lo borró, vuelve el
dibujo). Los que crea el usuario: forma + pegatina, o emoji en la Lista.

**Fecha de cambio**: hoy no la usa nada; es para el futuro aviso de revisar lo que lleva mucho sin tocarse
(idea F2).

**Limitaciones conocidas (con dos aparatos, S4b)**: un descuento repartido entre varias entradas puede descontar de menos
(y quedar más de lo que hay) si llega antes un recuento de una de ellas; una comida marcada en un aparato antes de que
lleguen las compras hechas sin conexión en el otro no descuenta lo que aún no había entrado en la despensa (si no había
nada de ese alimento, queda de más justo lo comido); tachar y destachar la misma fila sin conexión mientras el otro aparato confirma
otro menú deja la compra en casa; dos «añadir» del mismo alimento sin verse se juntan, y si en el aparato que creó la suya
se vuelve a tocar antes de que llegue la foto, ese cambio se descarta con el aviso; dos líneas de limpieza con el mismo
nombre si se añaden a la vez sin verse; confirmar un menú que el otro aparato acaba de cambiar sin verlo deja confirmado
uno que no es el actual (se vuelve a confirmar); las entradas de un alimento que otro aparato borró mientras este lo añadía
sin conexión no se enseñan, pero se quedan en el documento; un recuento más viejo que los 300 movimientos guardados se
rehace solo con esos; y una copia de la app de antes de S4b (abierta desde antes de subirla) guarda la despensa entera
desde la memoria hasta que se recarga.

**La vista Dibujo** es una cocina en tres capas: la nevera retro con su congelador y el estante de la
despensa (lo que guarda de verdad); la pared, la encimera y los muebles (decorado); y la vitrocerámica y el
grifo. Cada puerta gira sobre su bisagra con un pequeño rebote, se enciende la luz y el interior se abre a
pantalla completa (`panel.jsx`), con fichas que se tocan para cambiar cada cosa. La vitrocerámica enciende un
fuego y lleva a «¿Qué cocino?», con la flecha de vuelta a «¿Qué tengo?». Debajo lleva un rótulo pequeño, «¿Qué cocino?», **solo hasta que se toca la primera vez** en ese aparato
(`fooddraft:vitro-usada`): después ya se sabe a dónde lleva. El mueble de debajo del fregadero se abre como la nevera y guarda la lista de
limpieza.

**El grifo** es un juego: cada toque suelta una gota que llena una octava parte (`GOTAS_PARA_LLENAR`, en
`cocina.jsx`) de una botella de detergente verde a la que baja el sifón. Con la octava se desborda
(`derrame`: `"lleno"` → `"charco"`): la puerta del mueble se abre, la botella cae al suelo con hasta dos botes
de limpieza (uno por cosa pendiente de la lista) y queda un charco; tocar el charco (`"recogiendo"`) lo
devuelve todo a su sitio, la botella vacía y la puerta cerrada. El nivel se guarda en `localStorage`
(`fooddraft:agua-fregadero`) y vuelve a cero en cuanto se desborda: si se sale con el charco en el suelo, al
volver ya está recogido.

**La nota de la puerta de la nevera** (`NotaEnLaPuerta`, `cocina.jsx`) lleva a Compra y dice cuántas cosas quedan (`useFaltanPorComprar`,
`ui/menu/notas-compra.js`: las mismas que dirá la compra al abrirla, de la semana de hoy del menú en uso, con las de limpieza). Está pintada en la puerta y
gira con ella; su botón va aparte, encima y solo con la puerta cerrada: el resto de la puerta sigue abriendo la nevera.

**Una cosa a la vez** (`ocupada`, `cocina.jsx`), dentro del dibujo: desde que se toca una puerta, el estante, la vitro o el frutero, los demás no responden hasta que
se cierra lo que se ha abierto.

**Detalles que se tocan** (`detalles.jsx`; menos el frutero, juguetes que no abren nada ni guardan nada):
- El **frutero**, en una repisa encima de la vitro (sin taparla: la vitro es el botón de «¿Qué cocino?»),
  es un sitio más: enseña la fruta que se ha puesto en él (`frutasDelFrutero`: sin la acabada, como mucho 5; la de la nevera se ve en la
  nevera) y al tocarlo da un saltito
  y abre «Añadir» con la fruta la primera (`carpetaPrimero`, `anadir.jsx`), también vacío. El foco va a la lista y no al buscador, para que
  el teclado del móvil no la tape. Mientras salta, una capa invisible tapa la pantalla.
  **La fruta solo se puede poner en el frutero o en la nevera** (`zonasDe`, `logica/despensa.js`). El congelador sale únicamente si ya está
  allí, o al añadirla desde dentro de él. Al añadir desde el frutero sale marcado «Frutero»; desde el botón de siempre, «Nevera». **La fruta que
  se tacha en la compra va al frutero** (`zonaAlComprar`), salvo la que estaba apuntada como acabada en otro sitio, que vuelve allí. Por dentro no hay zona nueva: el frutero es la fruta de la zona `despensa`, y solo cambia el nombre que se enseña
  (`nombreDeZona`). Al abrir la despensa tiene su balda, «Frutero», si hay alguna (ahí se marca como acabada, se quita o se cambia de
  sitio); en el estante cerrado no se dibuja, para que no salga dos veces. En la vista Lista tiene su propia caja, debajo de la despensa.
- La **planta** de encima de la nevera solo se mueve si se toca; tras un número de toques al azar entre 4 y 9
  (otro cada vez) sale una **mosca** que vuela alrededor, se mata con un toque y deja una mancha verde oscura
  que se apaga en ~3 s (si no se le da, se esconde a los 6 s).
- La **lámpara** oscila al tocarla y se para sola; cada toque más la mueve más rápido y más amplio, hasta el
  doble (rAF con amortiguación, sin estado de React).
- Sus colores, en el tema (`mimbre`, `hoja`, `mosca`, `mancha`, `cable`...); sus textos, en el bloque
  `cocina.` de `logica/i18n-<idioma>.js`.
