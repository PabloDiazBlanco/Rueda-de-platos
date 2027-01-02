# Platos servidos dibujados

Léelo antes de tocar `logica/servido.js` o `ui/servido/`.

La comida de un menú, dibujada en su plato: cada alimento por separado, juntos en el recipiente que toca y **más grandes cuantos más
gramos**. Son otros dibujos que los de la despensa (`despensa.md`): allí el arroz es un paquete y aquí es un montón. SVG a mano, sin
imágenes externas ni de IA.

## Archivos

- `logica/servido.js`: qué dibujo lleva cada alimento, su tamaño, en qué se sirve y dónde va cada cosa. Sin React.
- `ui/servido/plato-servido.jsx` (`PlatoServido`, lo que se usa desde fuera), `piezas.jsx` (`DIBUJOS_SERVIDOS`, un dibujo por pieza;
  `PiezaServida`), `montones.jsx` y `sueltos.jsx` (con qué se dibujan: lo que se amontona y lo que se cuenta o va entero), `vajilla.jsx`
  (plato llano, plato hondo, bol, platillo, taza, vaso, cuenquito y lo que los llena) y `tema.js` (todos los colores).
- Casos: `validacion/servido-pruebas.js`.

## Cómo se usa

Sale en el menú (la línea de las comidas, la tarjeta y la hoja de una comida), por `PlatoDeComida` (`ui/menu/plato.jsx`), y en «Cambié algo», directamente.
`PlatoDeComida` recibe la lista que ya tiene la pantalla (`alimentosDeLaComida`, `logica/menu-dia.js`, con lo marcado) y la pasa a la forma del plato con
`alimentosParaServir`; lo recalcula solo si cambia algo de lo que se ve. `app.jsx` lo exporta para los casos de `validacion/`.

```jsx
const alimentos = useMemo(() => alimentosDeComida(data, meal, { cambios, extras }), [data, meal, cambios, extras]);
<PlatoServido alimentos={alimentos} nombre={meal.closedDish || meal.item || ""} tamano={148} />
```

- `alimentosDeComida` (`logica/servido.js`) da los alimentos de una comida del menú con las claves de línea de «Cambié algo»
  (`lineasComida`). `cambios` y `extras` son opcionales y tienen la forma de esa ventana: lo cambiado sale ya cambiado, lo que no se comió
  sale casi transparente y con una línea de puntos, sin mover lo demás, y lo de más se añade. Si dos filas son el mismo dibujo (pan
  integral y pan de molde) y se quita una, el montón encoge en su sitio, sin puntos.
- Unos gramos vacíos (`""`, mientras se escriben) se dibujan como una ración corriente, aunque la cuenta de calorías dé 0: si no conviene,
  quien lo usa pasa el valor de antes.
- Guárdalo en un `useMemo`: el plato se vuelve a calcular cuando cambia la lista, y una lista nueva en cada pintada lo recalcula siempre.
- `tamano`, en px: el mismo dibujo vale de 50 a 240. `etiqueta` es lo que lee un lector de pantalla; sin ella el dibujo no se lee (al lado
  suele estar la lista con lo mismo).
- El plato dibuja como mucho siete cosas: la lista escrita de al lado es la que lo dice todo.

## Reglas de esta área

- **Qué se pinta lo decide la lógica**; la interfaz no mira nombres ni gramos.
- **Qué pieza es** (`piezaDe`): los 43 del catálogo base, por su `id`; los demás, por el nombre en los cinco idiomas; si no dice nada, por
  su carpeta; y si tampoco, un montoncito neutro.
- **Cómo se lee un nombre** (`porElNombre`), en este orden:
  1. Solo lo de antes de la preposición o de la «y»: «Atún en agua» es atún y «Lentejas con chorizo», lentejas. Se libran las expresiones
     que la llevan dentro («Arroz con leche», «Proteína en polvo»), que están escritas enteras en las listas.
  2. Ahí, primero **qué es** (`QUE_ES`: zumo, pan, ensalada, salsa...) y, si no hay nada de eso, **de qué está hecho** (`INGREDIENTES`):
     «Orange juice» es un zumo aunque la naranja vaya delante.
  3. Dentro de cada lista, lo que sale antes y, a igualdad, lo más largo («patatas fritas» antes que «patatas»). Solo palabras enteras.
  4. Si antes de la preposición no hay nada conocido, lo mismo con el nombre entero.
- **Plurales**: las palabras van en singular. `conPlural` pone los del castellano, el gallego, el inglés y el catalán («patates»,
  «melons»). Las del euskera van en su columna, porque llevan el artículo pegado (`conArticulo`: «patatak», «arraina»).
- **El tamaño**: crece la superficie, no el ancho (el radio va con la raíz de los gramos), entre 0,6 y 1,6 veces el de la ración
  corriente. Lo que se come por unidades (huevos, rebanadas, rodajas) cambia de número. Si no cabe todo, encoge **todo lo mismo**, para que
  el que lleva más gramos siga siendo el más grande.
- **Sin gramos** (falta el dato, el alimento se borró) se dibuja la ración corriente; **con 0 g** no se dibuja.
- **En qué se sirve**: bol si es yogur o cereales y lo demás puede ir dentro; plato hondo si el nombre **empieza** por un
  guiso o una sopa («Cocido», «Crema de calabaza») o lo dice («Ternera guisada»), o si lleva algo de cuchara sin un filete ni pan; taza o
  vaso si solo hay bebida (con o sin proteína en polvo); y si no, plato llano. Unas tostadas, una ensalada o un bocadillo, por su nombre,
  nunca van en hondo. Una bebida con comida va en una esquina, sobre el
  borde del plato.
- **Sin azar**: la misma comida se dibuja siempre igual. No se anima.
- **Colores, solo en `ui/servido/tema.js`**.

## Añadir algo

- **Una pieza**: su entrada en `PIEZAS` (rol, gramos de una ración corriente y radio), su dibujo en `DIBUJOS_SERVIDOS` con la misma clave y
  las palabras que la nombran, en los cinco idiomas, en `logica/servido.js`. Un caso cuenta que no falte ni sobre ninguno, y otro, que
  ninguna forma se quede sin color (saldría negra).
- **Un alimento en `FOODS_SEED`**: su pieza en `PIEZA_DE_LA_SEMILLA`, además de su dibujo de la despensa. Otro caso cuenta que estén todos.

Elegir el dibujo a mano para un alimento propio no existe: sería un campo nuevo guardado con el alimento (`datos.md`).
