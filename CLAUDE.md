# FoodDraft — reglas del proyecto

PWA que genera menús semanales a partir de platos propios, calcula objetivos nutricionales y lleva el
entreno, el peso y otros datos del cuerpo. Nació para un solo usuario y se está abriendo a más (Google Play
y suscripción premium). Tres áreas: **FoodDraft** (nutrición), **FitDraft** (entreno; su clave interna es
`entreno`) y **Cuerpo**, más una zona común (Ajustes, Perfil, Premium...).

Este archivo tiene solo lo que vale para cualquier cambio. **Antes de tocar un área, lee su documento**
(tabla al final; las carpetas de `ui/` y `functions/` con documento lo cargan solas con su `CLAUDE.md`, pero
tocar solo `logica/` no). Antes de tocar una fórmula nutricional, lee los PDF divulgativos de
`local/divulgacion/` (no están en el repositorio: si no los tienes, pídeselos a Pablo en vez de suponer su
contenido).

## Nombre
La app se llama «FoodDraft» (y «FitDraft» el área de entreno: son marcas, no se traducen). Por debajo,
Firebase, el repositorio de GitHub y **todas** las claves de almacenamiento se llaman `rueda-de-platos`. No lo
cambies ahí aunque parezca inconsistente: rompería la app desplegada o haría que los datos guardados
parecieran perdidos.

## No hay build
- Nada de bundler, `npm install` ni `package.json` en la app. Nunca, aunque parezca la solución obvia.
- El JSX lo transforma Babel Standalone en el navegador; los módulos se resuelven con el `importmap` de
  `index.html`. El importmap dice dónde está un archivo, **no lo transforma**: por eso los `.jsx` los carga
  `cargador-ui.js`, que trae Babel solo si algo no está ya transformado.
- Lo único que se construye (excepción de Pablo): **el código se traduce al publicar, con el mismo Babel**; en el ordenador se trabaja igual, sin instalar
  nada. GitHub rellena `codigo-traducido.json` en su copia: aquí está vacío, y **no se genera ni se sube a mano**
  (`documentacion/arquitectura.md`, «Publicar ya traducido»).
- Excepción: `functions/` (Cloud Functions, proyecto Node aparte con su `package.json`). La app nunca importa
  nada de `functions/` ni al revés.
- Otra excepción: `ci/` (las pruebas automáticas de GitHub Actions, con su `package.json`), igual: la app nunca
  importa nada de `ci/` ni al revés, y `ci/` no se publica.
- Ninguna librería externa fuera de las que hay (React, Firebase, lucide-react y Babel). Son copias en `librerias/` que **no se
  editan** ni se piden a otras webs; `adaptadores/` las entrega (`documentacion/arquitectura.md`, «Las librerías»).

## Dónde va cada cosa
- `logica/`: cálculo puro, sin JSX ni React. Solo importa otros módulos de `logica/` (por nombre corto),
  nunca `ui/` ni `app.jsx`.
- `ui/`: la interfaz, una carpeta por área (`.jsx` si lleva JSX, `.js` si no); el estado, en hooks de
  `ui/estado/`. Los hooks no se importan entre sí: se conectan en `app.jsx`.
- `app.jsx`: reúne los hooks, decide carga/alta/app y lleva la navegación. No acumules pantallas ahí: cada
  pantalla en su archivo de `ui/`, el estado en un hook y la lógica sin React en `logica/`.
- Raíz: arranque (`index.html`, `auth-bootstrap.jsx`, `cargador-ui.js`, `codigo-traducido.json`, `manifest.json`,
  `icon.svg` y `sw.js`, que tiene que estar en la raíz por su alcance).
- `validacion/`: pruebas en el navegador (herramienta de mantenimiento: no se enlaza desde la app ni la
  cachea el service worker). `documentacion/`: un documento por área.

Mapa completo de módulos e imports reales: `documentacion/arquitectura.md`.

## Archivo nuevo: dónde se registra
| Qué | Dónde |
|---|---|
| Módulo de `logica/` | `index.html` → `"x": "./logica/x.js"` · `validacion/index.html` → `"x": "../logica/x.js"` · `FILES_TO_CACHE` de `sw.js` |
| Archivo de `ui/` | `ui/archivos.json` (no se toca ningún importmap) |
| Cualquiera de los dos | Sube en uno `CACHE_NAME` de `sw.js` (una vez por push que añada archivos) |
| Otra versión de una librería | Carpeta nueva en `librerias/` y sus rutas en las dos páginas, `cargador-ui.js`, `adaptadores/` y `sw.js`: los pasos, en `documentacion/arquitectura.md`, «Las librerías» |
| Pantalla nueva | Su destino en `PANTALLAS` (`ui/pantallas.jsx`) y su título y de quién cuelga en `ui/marco/navegacion.js` |
| Icono o pestaña nuevos | Su entrada en `ICONOS` (`ui/marco/navegacion.js`), con su dibujo en `ui/inicio/trazos.js` y su color en `ui/inicio/tema.js`, y su sitio en `DE_SERIE` o en `BARRAS` (máx. 5 por barra) |

`validacion/` marca en rojo casi todos los olvidos (un módulo sin registrar hace que deje de cargar; un
archivo de `ui/` fuera de `archivos.json`, el grupo «Carga de la interfaz»; una pantalla huérfana, el grupo
«Navegación»). Lo demás lo marcan las comprobaciones fijas de cada push
(`node ci/comprobaciones-fijas.mjs`, también a mano): rutas con mayúsculas mal puestas, registros que faltan,
librerías distintas entre páginas o pedidas a otra web y `CACHE_NAME` sin subir. Mover un archivo de `logica/` solo obliga
a cambiar esas entradas (y su nombre en `ci/eslint-suppressions.json`, si está): dentro, todo se importa por nombre
corto. Y ESLint, en cada push, lee el código: lo que casi seguro es un fallo (un nombre sin declarar, un hook en un
`if`...), una función nueva demasiado enrevesada (complejidad cognitiva por encima de 15: se parte) y las reglas de
esta página que se ven en el código (claves de texto en los cinco idiomas, colores y fuentes a mano, `localStorage` sin
`try`, `storage.list()`, imports de `logica/`...): `documentacion/pruebas-automaticas.md`, «ESLint».

## Al escribir en `ui/`
- Todo archivo con JSX: `import React from "react"`.
- Entre archivos de la interfaz, ruta relativa **con extensión** (`"../comun/modal.jsx"`); `logica/`, React y
  lucide, por nombre corto.
- Nada importado de otro archivo de `ui/` se usa al cargarse el módulo (fuera de funciones): así los ciclos
  entre archivos no dan problemas. Lo de un archivo que no forma ciclo de imports con el que lo usa (como
  `ui/estilos.js`, que no importa nada) sí se puede; ESLint marca el uso al cargar de uno que forma ciclo.
- Estilos en línea; colores **siempre** como variables de tema (`Shell` en `ui/marco/cabecera.jsx`; dibujos:
  `ui/inicio/tema.js`, `ui/inicio/fondos.js`, `ui/despensa/tema.js`, `ui/servido/tema.js`, `ui/entreno/gimnasio-tema.js`); macros
  con `--macro-prot`, `--macro-grasa` (oliva) y `--macro-carb`; tipografías con `FUENTE_TEXTO`,
  `FUENTE_TITULOS` y `FUENTE_MONO` de `ui/estilos.js` (nunca el nombre de la fuente a mano). Gráficas: verde
  lo tuyo, mostaza la referencia, óxido fuera de rango, gris sin dato.
- Capas a pantalla completa: `useBloqueoScroll` (`ui/comun/bloqueo-scroll.js`). Nunca guardes y devuelvas
  `document.body.style.overflow` a mano (al cerrarse en otro orden, la página se queda sin scroll).
- `z-index`: gimnasio 5 (botones 6-7) · cabecera 20 · barra 30 · pastilla de entreno 31 · capas a
  pantalla completa 45 · modales 50 · aviso discreto del motor 60 · `HistoriaScreen` 9999 (detalle en `documentacion/navegacion.md`).
- Toda animación tiene versión para «reducir movimiento».
- Comodidades del dispositivo en `localStorage` con prefijo `fooddraft:` (siempre con try/catch); datos de la
  cuenta, en `window.storage` con prefijo `rueda-de-platos:`.

## Datos guardados
- Si cambia la forma de algo guardado: parche de migración que complete lo que falta **sin pisar lo editado
  por el usuario** + su caso en `validacion/tests.js`. Nunca supongas que los datos viejos tienen la forma
  nueva: ese caso es lo que protege los datos de todas las cuentas.
- `migrateData` (`logica/migraciones.js`) solo cubre la clave principal. Despensa, entreno y Cuerpo tienen su
  propia clave y su propia migración: **no pasan por `migrateData`**.
- Nunca `window.storage.list()` (en Firestore lee la colección entera).
- Una lectura que falla no es una cuenta vacía: no escribas encima de un documento que no se ha podido leer.
- Las reglas de Firestore viven en `firestore.rules` (nunca en la consola) y solo aceptan las claves que
  conocen: **clave nueva en la nube = añadirla ahí, `npm run test:reglas` en `functions/` y publicar las
  reglas antes de subir la app**. Y en `CLAVES` de `logica/versiones.js`.
- La `version` de cada clave vive en `VERSIONES` (`logica/versiones.js`); una copia de la app que lee una mayor
  no guarda nada. **Subir una versión** solo con esa protección una semana en producción, y **no se deshace con un
  «volver atrás»** (esa copia se bloquearía): se arregla hacia delante. Las migraciones conservan lo que no conocen.
- Claves, versiones, migraciones y Firestore: `documentacion/datos.md`.

## Textos en 5 idiomas
- Texto de interfaz nuevo = clave en los **cinco** diccionarios, `logica/i18n-<idioma>.js` (es, en, ca, gl, eu).
  Nunca texto suelto en el JSX. Se usa con `t(idioma, "clave", { variables })`. Si una clave falta en un
  idioma cae a español, y si falta también ahí devuelve la propia clave (se nota en pantalla).
- Los datos del usuario (nombres de platos, notas) no se traducen nunca. Los identificadores del modelo
  (`mealType`, `DAYS`, nombres de ingrediente de las reglas) se guardan en español y solo se traducen al
  mostrarlos (`t(idioma, "mealType." + m.mealType)`): el motor los compara por nombre.
- El idioma vive en `perfil.idioma`; antes de haber perfil, en `localStorage`. `privacidad.html` y
  `terminos.html` leen los mismos diccionarios. Cada uno se carga aparte: antes de pintar con un idioma, `cargarIdioma`
  (`documentacion/arquitectura.md`, «Los textos»). Los mensajes de las Cloud Functions no dependen de `i18n.js`.

## Estilo del código
Todo en español (identificadores, comentarios, textos), salvo las palabras clave. Los comentarios explican el
**porqué** (una decisión de diseño, una referencia científica, un caso límite) con más detalle de lo
habitual: van de la mano de los PDF divulgativos. Mantén ese tono; no lo recortes a comentarios mínimos.

## Verificar antes de dar algo por bueno
1. Sirve el repo con `.claude/launch.json` (`preview_start` con `name: "static"`, puerto 8420). Nunca
   `file://`: los `fetch` y los imports relativos no resuelven igual.
2. `http://localhost:8420/validacion/index.html` → «X / X casos superados», todo en verde. Los valores
   esperados se calculan a mano antes de guardarlos (cabecera de `validacion/tests.js`): si un caso falla, se
   arregla el código, nunca el valor esperado.
3. Consola sin errores. Antes de concluir nada, desregistra el service worker, vacía
   sus cachés y pide los archivos con `cache: "reload"` desde una página que no controle.
4. Mayúsculas de las rutas exactas: Windows no las distingue, GitHub Pages sí.
5. Lo que `validacion/` no cubre (p. ej. `generateMenu`, aleatorio): desde la consola de
   `validacion/index.html`, `await import("menu-generador")` con datos sintéticos; para la interfaz,
   `await (await import("cargador-ui")).cargarApp({ base: "../" })`. O pide a Pablo que lo pruebe en la app
   real.
6. Lógica de cálculo nueva sin casos → caso nuevo en `tests.js`, con el valor esperado calculado a mano.
7. La rama, subida a GitHub, en verde en Actions («Calidad»): repite 2-4 en Linux, abre las páginas sin sesión,
   pasa las pruebas de `functions/`, ESLint y las de la app con sesión contra los emuladores
   (`documentacion/pruebas-automaticas.md`).

No des un cambio de lógica por terminado sin pasar por `validacion/`.

## Despliegue
- Un push a `main` llega a producción (GitHub Pages) en minutos, sin más paso que traducir la interfaz, **solo si GitHub Actions
  lo pasa todo en verde** (`.github/workflows/calidad.yml`); si algo falla, no se publica y la app real se queda
  como estaba. Aun así, nada se sube sin el paso anterior: las pruebas automáticas no lo ven todo.
- `functions/` se despliega a mano (`firebase deploy --only functions`). Si cambia lo que recibe una función,
  despliégala **antes** de subir la app.
- Las reglas, también a mano y en dos pasos: `firebase deploy --only firestore:rules --project dev`, probar la
  app en `localhost` y luego `--project prod`. En `localhost` la app usa el proyecto de pruebas
  (`documentacion/arquitectura.md`).
- Los índices (`firestore.indexes.json`), igual: `firebase deploy --only firestore:indexes`, `dev` y luego
  `prod`. El emulador no los exige: las pruebas no notan si falta uno (`documentacion/backend.md`).

## Git
- Ningún commit sin que Pablo lo pida, y sin línea `Co-Authored-By`.
- Código y contenido (documentación, `CLAUDE.md`, `README.md`, iconos) en commits separados.
- Las ramas de trabajo se suben a GitHub para que pasen las pruebas automáticas (son públicas, como todo); `main`,
  solo con el «sí» de Pablo. Las fusionadas se borran del remoto.
- El historial público conserva los papers, PDF y traducciones que estuvieron versionados. Reescribirlo
  (reescritura + push forzado) es destructivo: solo con permiso explícito de Pablo.

## `local/`
Lo que no es código de la app (PDF divulgativos, papers, investigación, ideas, maquetas, arneses de prueba)
vive en `local/`, que está en `.gitignore` porque el repositorio es público y GitHub Pages publica todo lo
versionado (también este archivo y `documentacion/`: nada privado aquí). No saques nada de `local/` al
repositorio ni quites esa línea del `.gitignore`. Qué hay y en qué estado: `local/LEEME.md`. Nombres:
español, minúsculas, guiones, sin espacios ni tildes. Antes de mover algo de `local/`, busca quién lo cita
(`git grep "local/<ruta>"`).

## Licencia
`LICENSE` (todos los derechos reservados) y `terminos.propiedadTexto` (5 idiomas) son dos mitades del mismo
compromiso: no cambies una sin la otra. El aviso MIT de `ui/comun/mapa-trazados.js` no se quita
(`documentacion/mapa-corporal.md`).

## Antes de tocar un área, lee
| Si tocas... | Lee |
|---|---|
| Módulos, `cargador-ui.js`, arranque, `sw.js`, rendimiento | `documentacion/arquitectura.md` (y las ideas de mejora pendientes, `documentacion/rendimiento-pendiente.md`) |
| Navegación, el inicio y sus carpetas, «atrás», barras de abajo, cabecera, ventanas y capas | `documentacion/navegacion.md` |
| Ajustes, sus apartados, su buscador, el interruptor | `documentacion/ajustes.md` |
| Menús, generar, preentreno, «Hecha»/«Cambié algo», compartir | `documentacion/menu.md` |
| Despensa, nevera, cocina dibujada, lista de la compra neta | `documentacion/despensa.md` |
| El plato servido dibujado (`logica/servido.js`, `ui/servido/`) | `documentacion/servido.md` |
| Entreno (`logica/entreno-*`, `ui/entreno/`, `ui/estado/entreno.js`) | `documentacion/entreno.md` |
| Gimnasio dibujado de FitDraft (`logica/gimnasio.js`, `ui/entreno/gimnasio-*`) | `documentacion/fitdraft-gimnasio.md` |
| Área Cuerpo: peso, informes, constructor, sueño, pasos, período, báscula, informes del mes, avisos | `documentacion/cuerpo.md` |
| Mapa corporal y su licencia | `documentacion/mapa-corporal.md` |
| Claves de almacenamiento, migraciones, Firestore, `window.storage` | `documentacion/datos.md` |
| Sincronización entre aparatos: el motor (`logica/sincro-*`), su cola, pasar una clave al motor | `documentacion/sincronizacion.md` |
| `functions/`, premium, Stripe, notificaciones push | `documentacion/backend.md` |
| Gemini: lector de etiquetas, «¿Qué cocino?» | `documentacion/ia.md` |
| Pruebas automáticas (`ci/`, `.github/workflows/`), una ejecución en rojo, publicar en Pages | `documentacion/pruebas-automaticas.md` |

Al terminar un cambio de un área, actualiza **su** documento (sin fechas ni «hasta el...»: la historia va en
el mensaje del commit). Este archivo solo cambia si cambia una regla general; si pasa de 200 líneas, algo de
él es de un área y se mueve. La versión larga anterior está en git (`f1c2ed3`) y en
`local/archivo/claude-md-2026-10-28.md`.
