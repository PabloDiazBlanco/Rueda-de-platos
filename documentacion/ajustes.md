# Ajustes

Léelo antes de tocar `ui/ajustes/`, `logica/buscar-por-palabras.js`, `ui/entreno/ajustes.jsx` o `ui/entreno/importar.jsx`. El porqué del diseño está en
`local/ideas/inicio-escritorio/diseno.md`, §3.

## Archivos

- `ui/ajustes/ajustes.jsx`: la portada (`AjustesView`, destino `ajustes`): el buscador, «Tu perfil» y las filas de los apartados.
- Los siete apartados, cada uno con su destino, que cuelga de `ajustes`:

| Destino | Archivo | Qué tiene |
|---|---|---|
| `ajustes-idioma` | `idioma.jsx` (`IdiomaView`; las banderas, `FlagIcon`) | Los cinco idiomas |
| `ajustes-notificaciones` | `notificaciones.jsx` | Los dos avisos y si este aparato los recibe (`backend.md`) |
| `ajustes-inicio`, y de él cuelga `ajustes-fondo` | `pantalla-inicio.jsx` y `fondo.jsx` | El fondo del inicio y sus dibujitos, y volver a como estaba al principio (`navegacion.md`, «El inicio a tu gusto») |
| `ajustes-fitdraft` | `fitdraft.jsx`, con `ui/entreno/ajustes.jsx` e `importar.jsx` | Unidades, lo de anotar, descansos, gimnasio habitual, importar y recalcular (`entreno.md`) |
| `ajustes-privacidad` | `privacidad.jsx`, con `periodo.jsx` y `descargar.jsx` | La política y los términos, lo firmado, retirar el consentimiento de salud, el permiso del período y descargar los datos (`datos.md`, `cuerpo.md`) |
| `ajustes-licencias` | `licencias.jsx` | Las librerías y el mapa corporal (`mapa-corporal.md`) |
| `ajustes-cuenta` | `cuenta.jsx`, con `eliminar-cuenta.jsx` y `ui/comun/cerrar-sesion.jsx` | Repetir el cuestionario, cerrar sesión y eliminar la cuenta |

- `ui/comun/filas.jsx`: las filas con las que se hacen todos, que son las de toda la app. `ui/ajustes/filas.jsx` las reexporta y les pone la caja que sabe traer a la vista la que se ha buscado. `ui/ajustes/indice.js` y `logica/buscar-por-palabras.js`: el buscador; el campo es
  `ui/comun/buscador.jsx`, que no sabe qué se busca. `que-hay.js` (`ajustesQueHay`): qué ajustes de los que no salen siempre hay ahora. Lo usan también los
  resultados del buscador de apps (`navegacion.md`, «El buscador»).
- `compartir.jsx` y `exportar.js` están en la misma carpeta y no son apartados: Ayuda, con Compartir la app, que se abre desde ella, y reunir los
  datos que se descargan.
- `tema.js`: los colores de los círculos de Ayuda y Notificaciones que el tema de la app no tiene.

## Al añadir o cambiar un ajuste

1. Su fila, con una pieza de `filas.jsx` y su clave en `ajuste`, dentro del apartado que le toque.
2. Esa clave en `AJUSTES` (`indice.js`): en qué apartado está y qué texto es su nombre. Si no sale siempre, `solo`, y quien lo sepa en
   `ajustesQueHay` (`que-hay.js`): los buscadores no pueden ofrecer una fila que no está.
3. `ajustes.buscar.<clave>` en los cinco idiomas: las palabras con las que lo buscaría alguien que no sabe cómo se llama. No se ven en pantalla.
   Un apartado nuevo lleva además las suyas, `buscar.<destino>` (`navegacion.md`, «El buscador»).

Si falta algo de esto, o el nombre del buscador no es el que se lee en el apartado, lo marca `validacion/` (grupo «Ajustes»), que pinta los apartados
en los cinco idiomas y los compara con el índice.

## Las piezas (`filas.jsx`)

- `Apartado` envuelve la pantalla y sabe qué ajuste se ha buscado. `Grupo` es una tarjeta con su título y su pie.
- `FilaEntra` (lleva a otro sitio), `FilaInterruptor`, `FilaOpciones` (dos o tres, a la vista), `FilaLista` (muchas: la lista del móvil),
  `FilaElegible` (una de una lista), `FilaAccion` (hace algo), `FilaTexto` y `Nota`. `Fila`, suelta, para lo que no encaja en ninguna.
- **Un solo interruptor en toda la app**, `FilaInterruptor` (`role="switch"`): se toca en toda la fila, y encendido se nota también sin el color
  (la bola a la derecha y una ✓ dentro). No se hace otro.
- Lo que se toca mide 44 px de alto como mínimo; lo comprueba `ci/pruebas-app/ajustes.spec.mjs` en los apartados (y `a-tu-gusto.spec.mjs`, en Pantalla de inicio y Fondo).
- **La pregunta de antes de hacer algo que se nota** es `Confirmar` (`ui/comun/confirmar.jsx`), y las nuevas la usan. Hoy la llevan «Volver a como
  estaba» y «Repetir el cuestionario»; cerrar sesión, eliminar la cuenta, retirar el consentimiento de salud y las dos del período tienen cada una su
  ventana, hecha con `ModalShell`: cambiar `Confirmar` no las cambia.
- **El foco del teclado** se pinta por dentro de lo que se toca, porque por fuera lo cortaría el borde del grupo. En Fondo va por dentro de la
  miniatura, oscuro y blanco: así no pisa el nombre y se distingue del marco verde de la elegida, también cuando es la misma.
- **No hay botón de guardar**: cada ajuste se aplica al tocarlo.
- En verde y negrita, lo que hace algo; en óxido, lo que borra o retira.

## El buscador

- `buscarPorPalabras(texto, indice)` no mira mayúsculas ni tildes, y se quedan los ajustes que tienen **todas** las palabras escritas, aunque estén a
  medias, en su nombre, el de su apartado y el de aquel del que cuelga (el título de la pantalla y lo que dice su fila, `filaDe`) o sus otras palabras.
  Debajo de cada resultado sale el camino entero («Ajustes › Pantalla de inicio › Fondo»), que se saca del `padre` de `DESTINOS_NAV`. El idioma se encuentra
  además por el nombre de cada uno en su lengua («English»), para quien tiene la app en uno que no entiende. Primero, aquellos cuyo nombre empieza por lo escrito; los demás, en el orden de las pantallas.
- Un resultado abre su apartado con `params: { ajuste }`. La fila se trae al centro de la pantalla, se resalta un par de segundos y se lleva el foco
  (en la opción elegida, si hay varias; en el gimnasio habitual, en la fila y no en el campo, para que no salga el teclado). Con «reducir
  movimiento» el color cambia de golpe.
- Solo se lleva una vez: al volver atrás desde otra pantalla, el apartado queda por donde iba. Y lo escrito en el buscador sigue ahí al volver a la
  portada.
- Un lector de pantalla oye cuántos hay («3 ajustes encontrados»): `resumen`, en `Buscador`, y la frase la hace `cuantosHay`.
- **También encuentra «Tu avatar»**, que no es un ajuste ni está aquí: antes se cambiaba en Ajustes, y aquí lo buscará quien lo recuerde. Sale con el camino de
  la tarjeta («Ajustes › Tu perfil») y abre su pantalla. Está en `loQueSeBusca` (`indice.js`) y no en `indiceEn`, que es lo que lee el buscador de apps: allí ya
  sale por su icono, y saldría dos veces.
- **Desde el buscador de apps** se llega a los mismos ajustes, de la misma manera (`{ ajuste }`), y ahí se encuentran también escribiendo «ajustes».

## Ayuda

- Las mismas filas que Ajustes, con un círculo delante: primero «¿Dónde está...?», que abre el buscador de apps (`navegacion.md`, «El buscador»); después, los
  temas de «Escríbenos», y al final, Compartir la app. Cada tema abre el correo del dispositivo con el asunto puesto. La dirección se queda escrita debajo,
  para quien no tenga un programa de correo.
- Desde la ficha de un ejercicio, arriba del todo sale «Escribir sobre «...»», con ese ejercicio ya puesto en el correo.
- Que el buscador se abre también deslizando hacia arriba en el inicio lo dice la explicación de la pantalla (`explicacion.ayudaBuscar`), y ningún otro sitio.

## Notificaciones

- «En este dispositivo» dice una de tres cosas, y solo con algún aviso encendido: que llegan (con el permiso dado), «Recibir los avisos aquí» (sin pedir) o cómo
  desbloquearlos. En un navegador que no los admite, o sin avisos, no sale. «Llegan» habla del permiso de este dispositivo: que el de pesaje no llegue sin
  Premium lo dice su fila.
- **El permiso dado no basta**: el navegador puede no conseguir después el identificador de los avisos (`token-failed`: sin conexión, por ejemplo). Mientras haya un
  fallo a la vista no se dice que lleguen, y «Recibir los avisos aquí» se queda, con el fallo debajo, para reintentarlo. Al volver a entrar solo se sabe que
  el permiso está dado, no si el aparato llegó a apuntarse.
- Lo del iPhone se dice una sola vez, abajo, y en todos los aparatos.
- Los dos avisos se encuentran en el buscador también por su nombre de antes («Recordatorio de pesaje», «Aviso para descongelar»), que es como los llama la
  política de privacidad.

## Lo que no se ve a primera vista

- **«Volver a como estaba al principio»** quita el orden y el fondo, y no el avatar ni ningún dato. Con cambiar uno de los dos, guarda los dos
  (`sincronizacion.md`, «La apariencia»). Después lleva al inicio, que es donde se ve.
- **«Ordenar los iconos», «Añadir una ventana» y «Añadir un acceso directo»** llevan al inicio con el modo de ordenar ya puesto (`irAOrdenar`, `app.jsx`;
  `navegacion.md`, «Ordenar los iconos»). Es el único sitio donde se cuenta que también se empieza manteniendo pulsado un icono.
- **La retirada del período que se quedó a medias se completa al abrir la portada** (`useCompletarRetirada`), y también al abrir Privacidad: quien
  creyó que ya estaba hecho no tiene por qué volver a entrar allí.
- **El archivo del permiso se llama `periodo.jsx`** porque por ese nombre lo reconoce el servidor para no escribirlo nunca (`backend.md`). Con otro,
  se quedaría sin esa segunda barrera; lo comprueba `validacion/`.
- **El recordatorio de pesaje no llega sin Premium**: el servidor no lo manda (`backend.md`), y la fila lo dice. El interruptor se puede tocar igual.
- **Al recibir los avisos en este aparato**, la fila que se ha tocado desaparece y en su sitio queda «Los avisos llegan aquí», con el foco si se había perdido.
- **El avatar no está aquí**: tiene su pantalla, con su icono en la barra del inicio y su tarjeta en Perfil (`fitdraft-gimnasio.md`, «El muñeco»). La tarjeta «Tu
  perfil» de la portada solo lo enseña.
- **Un idioma que esta copia de la app no conoce** sale como español (`idiomaPuesto`), que es en lo que se ven entonces los textos.
- **«Retirar el consentimiento de salud»** abre su ventana en Privacidad y, al seguir, lleva a Mi cuenta con la de eliminar la cuenta ya abierta
  (`params: { eliminar: true }`). Es la misma ventana: no hay otro borrado.
- **La ventana abierta de Mi cuenta se recuerda** (`useRecordado`): al volver a la pantalla no se abre otra vez la que se cerró.
- El título de Licencias es «Licencias de terceros», aunque su fila diga «Licencias»: los términos de uso la citan con ese nombre.
