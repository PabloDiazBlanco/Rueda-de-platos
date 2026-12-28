# Ajustes

Léelo antes de tocar `ui/ajustes/`, `logica/buscar-ajuste.js`, `ui/entreno/ajustes.jsx` o `ui/entreno/importar.jsx`. El porqué del diseño está en
`local/ideas/inicio-escritorio/diseno.md`, §3.

## Archivos

- `ui/ajustes/ajustes.jsx`: la portada (`AjustesView`, destino `ajustes`): el buscador, «Tu perfil» y las filas de los apartados.
- Los seis apartados, cada uno con su destino, que cuelga de `ajustes`:

| Destino | Archivo | Qué tiene |
|---|---|---|
| `ajustes-idioma` | `idioma.jsx` (`IdiomaView`; las banderas, `FlagIcon`) | Los cinco idiomas |
| `ajustes-notificaciones` | `notificaciones.jsx` | Los dos avisos y si este aparato los recibe (`backend.md`) |
| `ajustes-fitdraft` | `fitdraft.jsx`, con `ui/entreno/ajustes.jsx` e `importar.jsx` | Unidades, lo de anotar, descansos, gimnasio habitual, importar, recalcular y el avatar (`entreno.md`) |
| `ajustes-privacidad` | `privacidad.jsx`, con `permiso-periodo.jsx` y `descargar.jsx` | La política y los términos, lo firmado, retirar el consentimiento de salud, el permiso del período y descargar los datos (`datos.md`, `cuerpo.md`) |
| `ajustes-licencias` | `licencias.jsx` | Las librerías y el mapa corporal (`mapa-corporal.md`) |
| `ajustes-cuenta` | `cuenta.jsx`, con `eliminar-cuenta.jsx` y `ui/comun/cerrar-sesion.jsx` | Repetir el cuestionario, cerrar sesión y eliminar la cuenta |

- `ui/ajustes/filas.jsx`: las piezas con las que se hacen todos. `ui/ajustes/indice.js` y `logica/buscar-ajuste.js`: el buscador.
- `compartir.jsx` y `exportar.js` están en la misma carpeta y no son apartados: compartir la app (se abre desde Ayuda) y reunir los datos que se
  descargan.

## Al añadir o cambiar un ajuste

1. Su fila, con una pieza de `filas.jsx` y su clave en `ajuste`, dentro del apartado que le toque.
2. Esa clave en `AJUSTES` (`indice.js`): en qué apartado está y qué texto es su nombre. Si no sale siempre, `solo`, y quien lo sepa en `hay`
   (`Resultados`, en `ajustes.jsx`): el buscador no puede ofrecer una fila que no está.
3. `ajustes.buscar.<clave>` en los cinco idiomas: las palabras con las que lo buscaría alguien que no sabe cómo se llama. No se ven en pantalla.

Si falta algo de esto, o el nombre del buscador no es el que se lee en el apartado, lo marca `validacion/` (grupo «Ajustes»), que pinta los apartados
en los cinco idiomas y los compara con el índice.

## Las piezas (`filas.jsx`)

- `Apartado` envuelve la pantalla y sabe qué ajuste se ha buscado. `Grupo` es una tarjeta con su título y su pie.
- `FilaEntra` (lleva a otro sitio), `FilaInterruptor`, `FilaOpciones` (dos o tres, a la vista), `FilaLista` (muchas: la lista del móvil),
  `FilaElegible` (una de una lista), `FilaAccion` (hace algo), `FilaTexto` y `Nota`. `Fila`, suelta, para lo que no encaja en ninguna.
- **Un solo interruptor en toda la app**, `FilaInterruptor` (`role="switch"`): se toca en toda la fila, y encendido se nota también sin el color
  (la bola a la derecha y una ✓ dentro). No se hace otro.
- Lo que se toca mide 44 px de alto como mínimo; lo comprueba `ci/pruebas-app/ajustes.spec.mjs` en todos los apartados.
- **No hay botón de guardar**: cada ajuste se aplica al tocarlo.
- En verde y negrita, lo que hace algo; en óxido, lo que borra o retira.

## El buscador

- `buscarAjuste(texto, indice)` no mira mayúsculas ni tildes, y se quedan los ajustes que tienen **todas** las palabras escritas, aunque estén a
  medias, en su nombre, el de su apartado o sus otras palabras. Primero, aquellos cuyo nombre empieza por lo escrito; los demás, en el orden de las pantallas.
- Un resultado abre su apartado con `params: { ajuste }`. La fila se trae al centro de la pantalla, se resalta un par de segundos y se lleva el foco
  (en la opción elegida, si hay varias; en el gimnasio habitual, en la fila y no en el campo, para que no salga el teclado). Con «reducir
  movimiento» el color cambia de golpe.
- Solo se lleva una vez: al volver atrás desde otra pantalla, el apartado queda por donde iba. Y lo escrito en el buscador sigue ahí al volver a la
  portada.

## Lo que no se ve a primera vista

- **La retirada del período que se quedó a medias se completa al abrir la portada** (`useCompletarRetirada`), no al entrar en Privacidad: quien
  creyó que ya estaba hecho no tiene por qué volver allí. A cualquier apartado se llega pasando por la portada, menos a FitDraft desde Entrenar.
- **«Retirar el consentimiento de salud»** abre su ventana en Privacidad y, al seguir, lleva a Mi cuenta con la de eliminar la cuenta ya abierta
  (`params: { eliminar: true }`). Es la misma ventana: no hay otro borrado.
- **La ventana abierta de Mi cuenta se recuerda** (`useRecordado`): al volver a la pantalla no se abre otra vez la que se cerró.
- El título de Licencias es «Licencias de terceros», aunque su fila diga «Licencias»: los términos de uso la citan con ese nombre.
