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

Ninguna pantalla lo pinta todavía: `app.jsx` lo exporta para los casos de `validacion/`.

```jsx
const alimentos = useMemo(() => alimentosDeComida(data, meal, { cambios, extras }), [data, meal, cambios, extras]);
<PlatoServido alimentos={alimentos} nombre={meal.closedDish || meal.item || ""} tamano={148} />
```

- `alimentosDeComida` (`logica/servido.js`) da los alimentos de una comida del menú con las claves de línea de «Cambié algo»
  (`lineasComida`). `cambios` y `extras` son opcionales y tienen la forma de esa ventana: lo cambiado sale ya cambiado, lo que no se comió
  sale casi transparente y con una línea de puntos, sin mover lo demás, y lo de más se añade.
- Guárdalo en un `useMemo`: el plato se vuelve a calcular cuando cambia la lista, y una lista nueva en cada pintada lo recalcula siempre.
- `tamano`, en px: el mismo dibujo vale de 50 a 240. `etiqueta` es lo que lee un lector de pantalla; sin ella el dibujo no se lee (al lado
  suele estar la lista con lo mismo).
- El plato dibuja como mucho siete cosas: la lista escrita de al lado es la que lo dice todo.

## Reglas de esta área

- **Qué se pinta lo decide la lógica**; la interfaz no mira nombres ni gramos.
- **Qué pieza es** (`piezaDe`): los 43 del catálogo base, por su `id`; los demás, por el nombre en los cinco idiomas; si no dice nada, por
  su carpeta; y si tampoco, un montoncito neutro. En el nombre manda lo que va **antes** («zumo de naranja» es un zumo) y, a igualdad, lo
  más largo («patatas fritas» antes que «patatas»). Solo palabras enteras.
- **El tamaño**: crece la superficie, no el ancho (el radio va con la raíz de los gramos), entre 0,6 y 1,6 veces el de la ración
  corriente. Lo que se come por unidades (huevos, rebanadas, rodajas) cambia de número. Si no cabe todo, encoge **todo lo mismo**, para que
  el que lleva más gramos siga siendo el más grande.
- **Sin gramos** (falta el dato, el alimento se borró) se dibuja la ración corriente; **con 0 g** no se dibuja.
- **En qué se sirve**: bol si es yogur o cereales y lo demás puede ir dentro; plato hondo si el plato se llama guiso o sopa, o lleva algo
  de cuchara sin un filete ni pan; taza o vaso si solo hay bebida; y si no, plato llano. Una bebida con comida va en una esquina, sobre el
  borde del plato.
- **Sin azar**: la misma comida se dibuja siempre igual. No se anima.
- **Colores, solo en `ui/servido/tema.js`**.

## Añadir algo

- **Una pieza**: su entrada en `PIEZAS` (rol, gramos de una ración corriente y radio), su dibujo en `DIBUJOS_SERVIDOS` con la misma clave y
  las palabras que la nombran, en los cinco idiomas, en `logica/servido.js`. Un caso cuenta que no falte ni sobre ninguno.
- **Un alimento en `FOODS_SEED`**: su pieza en `PIEZA_DE_LA_SEMILLA`, además de su dibujo de la despensa. Otro caso cuenta que estén todos.

Elegir el dibujo a mano para un alimento propio no existe: sería un campo nuevo guardado con el alimento (`datos.md`).
