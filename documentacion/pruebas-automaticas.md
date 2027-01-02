# Pruebas automáticas: GitHub Actions y `ci/`

Léelo antes de tocar `ci/` o `.github/workflows/`, y cuando una ejecución salga en rojo. Las reglas generales
(cómo se verifica a mano, cómo se despliega) están en el `CLAUDE.md` de la raíz.

## Qué es y por qué

Un push a `main` llega a todos los usuarios en minutos. Hasta ahora, lo único que lo frenaba era haber pasado
`validacion/` a mano y la prueba de Pablo. Ahora, en cada push a cualquier rama, GitHub comprueba solo lo
mismo que se comprobaba a mano, y algo más. **La web solo se publica desde `main` y solo con todo en verde.**

No sustituye la revisión independiente ni una prueba corta con el Firebase real y el móvil: el código solo ve lo
que se le pide mirar («Lo que no se comprueba», abajo).

## Dónde está cada cosa

```
.github/workflows/calidad.yml   el flujo: qué se ejecuta en cada push y la publicación en Pages
.github/workflows/web-publicada.yml  después de cada publicación, comprueba la web de verdad
ci/package.json                 proyecto Node aparte (como functions/), con versiones fijas: Playwright, firebase-tools,
                                ESLint (con @eslint/js, eslint-plugin-react-hooks, eslint-plugin-sonarjs y globals) y
                                Stryker (core y api)
ci/package-lock.json
ci/comprobaciones-fijas.mjs     las comprobaciones sin navegador (solo Node y git, sin dependencias)
ci/librerias/                   otro proyecto Node: las librerías de la app con sus versiones exactas, y comparar.mjs, que mira que
                                las copias de librerias/ son las de npm
ci/archivos-de-la-app.mjs       qué archivos son de la app y tienen que llegar a la web tal cual (una sola lista)
ci/traducir.mjs                 rellena codigo-traducido.json al publicar (`arquitectura.md`, «Publicar ya traducido»)
ci/web-publicada.mjs            compara la web de verdad con el commit publicado y abre sus páginas
ci/que-habia-publicado.mjs      qué commit estaba publicado a una hora
ci/web-publicada.test.mjs       las pruebas de estos tres, con una web y un GitHub de mentira
ci/playwright.config.mjs        Playwright: sus grupos («navegador», «webkit» y «app») y el de la web de verdad («publicada»),
                                el servidor de Python, de una prueba en una, informe y trazas
ci/pruebas/validacion.spec.mjs  validacion/ sin pantalla
ci/pruebas/arranque.spec.mjs    index.html, privacidad.html y terminos.html arrancan sin errores
ci/pruebas/interfaz.spec.mjs    la interfaz entera, y el lugar de un fallo que lanza una librería
ci/pruebas/librerias.spec.mjs   el service worker y las librerías: con copias viejas, sin la que hace falta y sin conexión
ci/pruebas/babel.spec.mjs       Babel solo se carga si hace falta, y la página y el cargador de publicaciones distintas
ci/pruebas/idiomas.spec.mjs     los textos por idioma: qué se pide, si uno tarda o no llega, y cambiar sin conexión
ci/pruebas/traducido.spec.mjs   el código publicado ya traducido: cuándo se usa, con el archivo mal, y volver atrás
ci/pruebas/ayudas-cargador.mjs  lo común de esas dos: abrir, cargar la interfaz y ver qué hay guardado
ci/pruebas/cargador-ui-de-antes.txt  el cargador publicado hasta diciembre de 2026, tal cual, para babel.spec.mjs
ci/pruebas/ayudas.mjs           lo común: vigilar la consola, esperar sin colgarse, escribir en el resumen
ci/pruebas-app/*.spec.mjs       las pruebas de la app con sesión, contra los emuladores de Firebase
ci/pruebas-app/ayudas-app.mjs   lo común de esas pruebas: cuentas, aparatos (con su vídeo y su traza), leer y
                                escribir el emulador, moverse por la app y encontrar campos y botones, «Descargar
                                mis datos»
ci/eslint.config.mjs            ESLint: qué reglas van con qué archivos, y las excepciones con su porqué
ci/reglas-eslint.mjs            las reglas propias: las de CLAUDE.md que se pueden mirar leyendo el código
ci/reglas-eslint.test.mjs       sus pruebas (lo que tienen que marcar y lo que no), las de la configuración, las de las
                                reglas de Sonar y las de la lista de lo viejo
ci/eslint-suppressions.json     la lista de lo viejo: lo que las reglas de Sonar marcaban el día que entraron
ci/supresiones.mjs              comprueba que esa lista solo encoge
ci/eslint-informe.mjs           cómo enseña ESLint lo que encuentra: consola, anotaciones y resumen de GitHub
ci/lineas-nuevas.mjs            qué líneas de logica/ trae la rama (lo común a la cobertura y a la mutación)
ci/cobertura.mjs                la cobertura de Chromium convertida en «líneas nuevas que no ejecuta ningún caso»
ci/mutacion/mutar.mjs           la mutación de lo nuevo: qué mutar, Stryker y su informe
ci/mutacion/corredor-validacion.mjs  el corredor de Stryker para validacion/ (y qué no se muta)
```

- **La app nunca importa nada de `ci/` ni al revés**, como con `functions/`. `ci/` y `.github/` no se publican.
- Lo que deja Playwright al ejecutarse (`ci/test-results/`, `ci/playwright-report/`) y el informe de la mutación
  (`ci/informe-mutacion/`) están en `.gitignore`.

## Qué se comprueba en cada push

Nueve trabajos en paralelo, y uno de ellos, el de la app, en dos partes (se ven en la pestaña **Actions** de GitHub, en la ejecución «Calidad» de cada push).
ESLint, las pruebas de la app y la mutación (solo en las ramas) tienen su apartado propio («ESLint», «Las pruebas
de la app» y «Cobertura y mutación», abajo):

1. **Comprobaciones fijas** (`node ci/comprobaciones-fijas.mjs`, unos segundos):
   - **Rutas con sus mayúsculas exactas**, letra a letra contra lo que hay en disco y contra lo que guarda git: las de
     los importmaps de las cuatro páginas (`index.html`, `validacion/index.html`, `privacidad.html`,
     `terminos.html`), sus `src` y `href`, `manifest.json`, `FILES_TO_CACHE` de `sw.js`, `ui/archivos.json` y todos
     los imports relativos. Windows no distingue `Modal.jsx` de `modal.jsx` y GitHub Pages sí: sin esto, el fallo
     solo se veía en la app real. Lo de git es por Windows: si se cambia solo una mayúscula en el Explorador, git
     sigue guardando el nombre viejo (se hace con `git mv`).
   - **Cada nombre corto está en el importmap de la página que carga el archivo.** El script sigue, página a página,
     todo lo que carga cada una (sus scripts, los imports, la `entrada` que le pide a `cargarApp` y, a través de
     `cargador-ui.js`, Babel, `app.jsx` y la interfaz).
     Por ejemplo, `logica/i18n.js` también lo cargan las páginas legales: si importara otro módulo por nombre corto, tendría que
     estar también en sus importmaps (los textos, `i18n-<idioma>.js`, los trae por su ruta, y no van en ninguno). Esto cubre `auth-bootstrap.jsx` y las páginas legales, que `validacion/` no
     carga. Los `import()` con una variable (el de `cargador-ui.js`) no se pueden mirar sin ejecutar: los cubre
     `validacion/`. Y si el recorrido de una página no llega a sus archivos clave (`auth-bootstrap.jsx`, `app.jsx`…),
     es un error: o la página ya no los carga, o el script no ha sabido leer algún import.
   - **Cada módulo de `logica/`, registrado en sus tres sitios**: los dos importmaps (`./logica/x.js` y
     `../logica/x.js`) y `FILES_TO_CACHE`.
   - **Todo `.js`/`.jsx` de `ui/` está en `ui/archivos.json`**, sin repetidos.
   - **Las librerías** (`arquitectura.md`, «Las librerías»):
     - las mismas en todas partes: lo que comparten los dos importmaps apunta a lo mismo, Babel es el mismo en `cargador-ui.js` y
       en la reserva de `index.html` (y ninguna página lo carga por su cuenta), y Firebase va en una sola versión (importmap, `importScripts` de `sw.js` y lo que sus archivos
       importan entre sí). Así `validacion/` prueba lo mismo que se publica;
     - **nada se carga de otras webs**: ni en los importmaps, ni en un `<script>`, un `<link>`, un `import` o un `importScripts`
       (y el importmap no puede llevar `scopes`, que cambiaría a dónde va un nombre sin que se viera aquí);
     - `LIBRERIAS` de `sw.js` es exactamente lo que se usa de `librerias/`, los adaptadores están en `FILES_TO_CACHE` y no
       sobra ninguna copia. Una carpeta que ya no usa ninguna página **solo da un aviso** si está igual que en lo publicado: es la de la
       versión anterior, que se queda una publicación más. El aviso dice si ya se puede borrar;
     - cada icono que importa la app existe en la librería (si no, esa pantalla se quedaría en blanco);
     - **una copia que ya se publicó no cambia**: los aparatos no la vuelven a pedir, así que otra versión va en otra carpeta.
   - **`codigo-traducido.json` está vacío** (`{}`): lo rellena GitHub al publicar, y uno subido a mano se quedaría viejo. Y
     **`USAR_TRADUCIDO` no se apaga sin subir `VERSION_OPCIONES`** (comparado con la misma base que `CACHE_NAME`).
   - **`sw.js` es JavaScript válido** (`node --check`). Nada más lo carga en las pruebas, y la página que lo registra
     se traga el fallo: con un error así, la app deja de actualizarse sola para quien la tiene instalada.
   - **`CACHE_NAME` sube si se añade un archivo que guarda el service worker** (de `FILES_TO_CACHE` o de
     `ui/archivos.json`). Se compara con una base (y con la misma, lo de que las copias no cambian):
     - en una rama, el punto donde sale de `main`;
     - en `main`, **lo que está publicado ahora** en Pages (la última publicación correcta del entorno
       `github-pages`), no el push anterior: si un push se quedó en rojo y otro lo tapa, el archivo nuevo sigue
       contando como nuevo. Si en `main` no se sabe qué está publicado, es un error: no se publica a ciegas.
     Basta con que sea distinto: «una vez por push que añada archivos».
   - En el mismo trabajo, **los casos de la comprobación de la web publicada** (`npm run test:publicada`): su flujo solo
     corre después de publicar, así que lo que se prueba en la rama son sus scripts («La web publicada», abajo).
   - Y también aquí, porque necesita la historia de git, **la lista de lo viejo de ESLint solo encoge**
     (`npm run supresiones:comprobar`; «Las reglas de Sonar», abajo).
2. **En el navegador** (`npm run validacion`: el grupo «navegador» de Playwright, con Chromium, sin pantalla, de una
   prueba en una, un minuto largo): sirve el repositorio con el servidor de Python en Linux (que distingue
   mayúsculas, como Pages). Es el mismo `http.server` que `.claude/launch.json`, con la cola de conexiones más larga
   (la de serie, de 5, rechaza conexiones cuando dos ventanas de la app cargan a la vez).
   - **`validacion/`**: espera al contador. Falla si no carga, si no dice «X / X» con los dos números iguales, o si la
     consola tiene algún error, una excepción sin capturar o un archivo con 4xx/5xx. Los avisos
     no cuentan. Si hay una excepción y la página lleva 5 segundos sin pintar casos nuevos (un error de
     sintaxis en `logica/` la deja en «Cargando…»), corta ahí, con la excepción en el informe; si la excepción no
     la para, espera al contador.
   - **El arranque**: abre `index.html` como alguien sin sesión y espera a que la pantalla de bienvenida sustituya al
     marcador de arranque; abre `privacidad.html` y `terminos.html` y espera a sus textos. Las tres, con la consola
     sin errores. Sin sesión, la app no lee ni escribe nada en Firebase. Así sale un error de sintaxis en
     `auth-bootstrap.jsx` o un import de algo que no existe, que dejarían la app en blanco para todos. De paso mira que no se
     pida nada a otras webs que no sean de Google, y de Google, ninguna librería.
   - **La interfaz entera**: la carga como al entrar en la app, pinta una pantalla con iconos y comprueba que un fallo lanzado
     dentro de React dice qué archivo nuestro lo llamó, y que un `import()` por nombre corto funciona desde un archivo que pasa por
     el cargador (en Safari no lo mira nadie más: los de la app solo se piden con sesión).
   - **Babel, solo si hace falta** (`babel.spec.mjs`): al reabrir no se carga, tampoco sin conexión, y el arranque sigue guardado; si
     cambia un archivo se transforma solo ese; la página de antes con el cargador de ahora y al revés, también con el cargador viejo que da
     el service worker cuando se corta esa petición; con otro Babel no se guarda; si Babel no llega, se vuelve a pedir, y el fallo no señala
     ningún archivo que no tenga la culpa; con una caché que no contesta, abre igual; lo que guardó el cargador de antes sigue valiendo; y un
     fallo en `auth-bootstrap.jsx` dice su archivo. «Sin Babel» se mira en la página (`window.Babel`) y no en la red: el service worker
     lo descarga al instalarse.
   - **El código ya traducido** (`traducido.spec.mjs`): lo que saca `ci/traducir.mjs` es lo mismo que traduce el navegador, archivo por
     archivo; con él se abre sin Babel la primera vez, con solo el arranque guardado y sin IndexedDB; no se pide tras una
     publicación pequeña y sí tras una grande; si está viejo, cortado, vacío, no está o no contesta, abre con Babel (si llega despacio, se espera); si es Babel lo que no llega, al revés; y una traducción mala ya guardada
     deja de usarse con cada una de las dos vueltas atrás. En las demás pruebas el archivo está vacío, como en el repositorio.
   - **El service worker con las librerías**: abrir con copias de antes en el aparato, con un adaptador viejo, sin la copia que hace
     falta (la pide y la guarda; si le contestan mal, no la guarda) y sin conexión, también después de que un archivo nuestro haya
     contestado con un error.
   - **La cobertura de lo nuevo**: en la misma pasada, qué líneas nuevas o cambiadas de `logica/` no ejecuta ningún
     caso. Informa y no bloquea («Cobertura y mutación», abajo).
   - No hace falta desregistrar el service worker: cada prueba abre un navegador nuevo, sin nada guardado.
3. **Pruebas de `functions/`**: `npm run test:reglas` y `test:avisos` (con el emulador de Firestore), `test:premium` y
   `test:errores` (el registro de errores y qué fallos mandan correo, sin emulador: `backend.md`, «Registro de errores y
   alertas») y `test:administracion` (el script de administración, con los emuladores de Firestore y Auth: `backend.md`,
   «Derechos por correo y datos huérfanos»). Los emuladores van con el proyecto `demo-rueda-de-platos` (sin claves y sin
   hablar nunca con la nube). Se ejecutan las cinco aunque falle una, para ver todos los fallos de una vez (salvo si falla la instalación).
   `firebase` es el de `ci/` (versión fija) y Java, el 25: `firebase-tools`, desde la 16, no arranca los emuladores con uno anterior.
4. **Construir la web**: primero **traduce la interfaz** (`ci/traducir.mjs`, unos segundos y sin instalar nada) y rellena
   `codigo-traducido.json` en su copia; si falta un archivo o uno no se puede traducir, falla y no se publica. Va antes de Jekyll, que deja lo
   compilado a nombre de root. Después, la misma compilación que hacía GitHub con «Deploy from a branch» (Jekyll, con los
   complementos de GitHub Pages), sin `ci/` ni `.github/`. Los `.md` también se publican, convertidos a
   `.html`. Al final mira que **cada archivo de la app llega a la web compilada tal cual**, byte a
   byte (la lista, en `ci/archivos-de-la-app.mjs`): Jekyll deja fuera lo que empieza por `_` o `.` y cambia lo que
   empieza por `---`. En una rama también corre
   (sin publicar), para que un fallo se vea antes de llegar a `main`.
5. **ESLint** (menos de un minuto): primero las pruebas de las reglas (`npm run test:eslint`) y después ESLint
   sobre todo el repositorio (`npm run lint`). Corren las dos aunque falle la primera. Lo que mira, abajo.
6. **Pruebas de la app** (`npm run app`, en dos partes a la vez de unos 17 minutos): la app con sesión contra los emuladores de Auth y Firestore,
   con dos aparatos y sin conexión. Cada parte guarda siempre su informe, con un vídeo de cada ventana. Lo que mira, abajo.
7. **Mutación de lo nuevo** (`npm run mutacion`, solo en las ramas; de segundos a unos minutos, según lo que cambie la
   rama en `logica/`): Stryker cambia a propósito las líneas nuevas y pasa `validacion/` con cada cambio. Informa y no
   bloquea; solo sale en rojo si no ha podido medir. Lo que mira, abajo.
8. **Las librerías, iguales que las de npm** (`ci/librerias/`, menos de un minuto): «Las copias de las librerías», abajo.
9. **En el motor de Safari** (`npm run webkit`, un par de minutos): el arranque de las páginas, la interfaz entera y el código ya traducido, las mismas
   pruebas de «En el navegador», en WebKit. No es un iPhone, pero es su motor.

Después, solo en `main`:
- **¿Sigue siendo lo último de main?** Espera a todos menos la mutación y no corre si alguno falla (la mutación no corre en
  `main`, y aunque se lance a mano allí, no la espera: informa, no decide si se publica). Comprueba que el commit de
  esta ejecución sigue siendo la punta de `main`. Si no lo es (una ejecución vieja que se vuelve a lanzar, o una que
  esperaba mientras llegaba otro push), no se publica, y lo dice con un aviso: publicar un commit anterior encima
  del nuevo sería un «volver atrás», que `CLAUDE.md` no permite.
- **Publicar en GitHub Pages**, solo si lo anterior dice que sí. Si algo falla, la app real se queda como estaba.
  Al volver a lanzar solo este trabajo, GitHub no repite el anterior (reutiliza su «sí»), así que en un segundo
  intento lo vuelve a comprobar su primer paso, y si `main` ya va por otro commit, falla en vez de publicar.

Y cuando la ejecución ha terminado y ha publicado, otro flujo mira la web de verdad («La web publicada», abajo).

Dos pushes seguidos a una rama: el segundo cancela el primero. En `main` nunca se cancela la ejecución en marcha; si
mientras tanto llegan varios pushes, GitHub deja en espera solo el último y cancela los de en medio sin correrlos (el
último los lleva dentro, y se compara con lo publicado).

## Las copias de las librerías

Los archivos de `librerias/` se ejecutan con la sesión abierta, y nadie va a leer 5 MB de código comprimido en una revisión. Por
eso un trabajo descarga en cada push los paquetes oficiales (`npm ci --ignore-scripts` en `ci/librerias/`: con las versiones exactas y las
huellas de su `package-lock.json`, y sin ejecutar nada de lo descargado) y `comparar.mjs` mira que cada copia es igual **byte a byte**. También
falla si en `librerias/` hay un archivo que no sale de ningún paquete. La carpeta de una versión anterior (la que `sw.js` ya no nombra) no la
compara: se comparó cuando se usaba, y que siga igual lo miran las comprobaciones fijas.

- **Los textos de licencia que el paquete no trae** (el de Firebase y los de lo que Firebase y Babel llevan dentro) son lo único que no
  se compara. Están apuntados uno a uno en `SIN_PAREJA`.
- **Si falla**, no se arregla la copia a mano: se vuelve a copiar del paquete. Un editor que cambia los finales de línea basta para que
  falle; `.gitattributes` evita que lo haga git.
- **De paso**, Dependabot lee ese `package-lock.json` y avisa si una de esas versiones tiene un fallo conocido (`backend.md`).
- **A mano**: copiar `ci/librerias/` fuera de OneDrive, `npm ci --ignore-scripts` (unos 260 MB) y `RAIZ_APP=<ruta del repositorio> node
  comparar.mjs`.

## ESLint

Lee el código **sin ejecutarlo** y señala lo que casi seguro es un fallo. Así ve también lo que ninguna prueba
recorre (un botón que casi nadie pulsa, un caso raro). **Los errores ponen la ejecución en rojo** (y en `main` no se
publica); **los avisos solo se enseñan** en el resumen. Solo hay reglas que encuentran fallos, no gustos: sin
formateador (Prettier) y sin reglas de estilo.

Mira todo el JavaScript del repositorio, cada parte con lo suyo: la app y `validacion/` (navegador, módulos, JSX),
`sw.js` (service worker, con el `firebase` de `importScripts`), `functions/` (Node, CommonJS) y `ci/` (Node). Fuera
quedan `local/`, `.claude/`, `librerias/` (copias que no se tocan) y lo que generan las herramientas.

**Reglas generales** (`eslint.config.mjs`):
- las recomendadas de ESLint: un nombre sin declarar, código que nunca se ejecuta, una clave repetida en un objeto
  (la segunda pisa a la primera sin avisar), un valor asignado que nunca se lee...; con dos ajustes: un argumento o
  el error de un `catch` sin usar no cuentan, y un `catch {}` vacío está permitido (la app lo usa a propósito);
- además, `no-self-compare`, `array-callback-return` (un `.map` que no devuelve nada), `no-template-curly-in-string`
  (`"${x}"` con comillas normales), `no-unmodified-loop-condition`, `no-unreachable-loop`, `no-constructor-return` y
  las de ejecutar texto como código (`no-eval`, `no-implied-eval`, `no-new-func`);
- en el navegador, las globales con nombre corriente (`name`, `event`, `status`, `history`, `self`, `top`...) no se
  pueden usar sueltas: una variable mal escrita, o un prop que se olvidó sacar, leería la del navegador en vez de dar
  error. Solo `location` se puede, porque `auth-bootstrap.jsx` la usa suelta a propósito;
- **hooks de React**: uno dentro de un `if`, de un bucle o después de un `return` es un **error** (`rules-of-hooks`:
  React los cuenta por orden y la pantalla se rompe); un efecto que usa un dato que no está en su lista es un **aviso**
  (`exhaustive-deps`, D4 del plan: tiene falsos avisos, a veces se deja fuera a propósito).

**Las reglas de `CLAUDE.md`** (`reglas-eslint.mjs`, plugin `fooddraft`; todas son error salvo `color-a-mano`):

| Regla | Qué mira | Dónde |
|---|---|---|
| `clave-i18n` | Cada `t(idioma, "clave")` existe en los cinco diccionarios (`logica/i18n-<idioma>.js`). Con una plantilla o una suma (`` `feedback.${k}.asunto` ``), que alguna clave encaje (lo variable puede ir vacío) y que las que encajan estén en los cinco. También las claves que se escriben para pasarlas a `t()` más tarde en `labelKey`, `textoKey` y `tituloKey`, como propiedad de un objeto o como prop de un componente. Y `t("clave")` sin el idioma es un error | la app |
| `codigo-de-error` | El código de `registrarError("…")` (también `window.registrarError`, y `apuntarError` y `errorDeFuncion`, que la llaman por dentro) está en `CODIGOS` de `logica/registro-errores.js` y se escribe tal cual, no en una variable: uno que no esté llegaría como «código desconocido» | la app |
| `texto-en-jsx` | Nunca texto suelto en el JSX (entre etiquetas o entre llaves: `{"Guardar"}`, las dos ramas de un `? :`, lo de detrás de un `&&`, los trozos fijos de una plantilla), ni en los atributos que lee una persona (`title`, `placeholder`, `aria-label`, `alt`): saldría igual en los cinco idiomas. El CSS de un `<style>` no cuenta. Las palabras que no se traducen (unidades, marcas, la «x» de «3x») están en `TEXTOS_QUE_NO_SE_TRADUCEN` de `eslint.config.mjs`; las iniciales de los macros no, porque se traducen (`macro.letra.*`) | la app |
| `color-del-tema` | Un color que el tema de Shell ya tiene, escrito a mano: se escribe `var(--…)` (también vale en un `fill` de SVG, dentro de la app) | `ui/` |
| `color-a-mano` (aviso) | Un color que el tema no tiene: o va al tema, o es justo lo que toca (un color calculado) y lleva su excepción con el porqué | `ui/` |
| `fuente-a-mano` | Un nombre de fuente de `ui/estilos.js` («Georgia», «IBM Plex Mono»...) escrito a mano | `ui/` |
| `localstorage-con-try` | `localStorage` y `sessionStorage` solo dentro de un `try`: cualquier uso de la global (también `Object.keys(localStorage)` o guardarla en otra variable), porque con las cookies bloqueadas el navegador lanza ya al leerla; `typeof localStorage` sí se puede. Vale el `try` de fuera desde un `.forEach`, un `.sort`… (se ejecutan en el momento), no desde un `setTimeout` o un evento (después) | la app |
| `sin-storage-list` | Nunca `storage.list()` (ni `const { list } = window.storage`): lee la colección entera en Firestore | la app |
| `sin-overflow-a-mano` | Nunca el `overflow` de `document.body` o `document.documentElement` a mano (también `overflowX`/`Y` y `setProperty`), salvo en `ui/comun/bloqueo-scroll.js`: `useBloqueoScroll` | la app |
| `react-importado` | Un archivo con JSX importa `React` (Babel lo convierte en `React.createElement`) | la app |
| `ui-sin-uso-al-cargar` | Lo importado de un archivo **que forma un ciclo de imports con este** no se usa al cargarse el módulo (fuera de una función): según el orden de carga valdría `undefined`. Lo de un archivo que no forma ciclo con este (como `ui/estilos.js`, que no importa nada) sí se puede usar al cargar: `cargador-ui.js` lo ejecuta entero antes. Si mañana alguien crea el ciclo, el error sale entonces | `ui/` |
| `no-restricted-imports` | `logica/` solo importa módulos de `logica/`, por su nombre corto del importmap de `index.html` (ni `ui/`, ni React, ni rutas relativas) | `logica/` |

Lo que no se considera color a mano: el blanco y el negro (con o sin transparencia: la letra de un botón, una
sombra) y las **transparencias de un color del tema** (`rgba(31,77,56,0.35)` es `--green-dark` al 35 %: con `var()`
no se puede escribir sin `color-mix()`, que los iPhone anteriores a iOS 16.2 no entienden). En los archivos que
dibujan con su paleta propia (la báscula, la animación de «¿Qué cocino?», los tuppers de «Generar», el cuerpo del mapa
corporal y las gráficas de Cuerpo) no se avisa de sus colores propios, pero **los del tema sí se marcan**: van con
`var(--…)`. Solo en tres no se mira nada: la comida y la cocina (un marrón de pan que coincide con `--coffee` es
casualidad, no «el café de la app»), las banderas y la imagen de «Compartir» (un `<canvas>`, que no entiende
variables). La lista y el porqué de cada uno, en `eslint.config.mjs`. `ui/despensa/tema.js`, `ui/servido/tema.js`,
`ui/entreno/gimnasio-tema.js`, `ui/inicio/tema.js` y `ui/inicio/fondos.js` son de colores, como Shell: los dibujos leen de ellos.

### Las reglas de Sonar

SonarQube lee el código y da avisos; sus reglas también se pueden usar sin él, dentro de ESLint
(`eslint-plugin-sonarjs`, de la misma casa). El complemento trae más de doscientas. Aquí hay una selección a mano,
**solo las que encuentran fallos**, y se exigen en todo el repositorio, **pero solo a lo nuevo**: lo que ya había el
día que entraron no se toca por esto. Cada una, en `REGLAS_DE_SONAR` de `eslint.config.mjs`:

| Regla (`sonarjs/…`) | Qué caza |
|---|---|
| `cognitive-complexity` | Una función demasiado difícil de seguir: cada `if`, bucle o mezcla de `&&` y `\|\|` suma, y más cuanto más adentro. El límite es 15, el de Sonar. No es un fallo, pero es donde se esconden |
| `no-identical-expressions` | `a.x === b.x && a.x === b.x`: se copió y no se cambió |
| `no-all-duplicated-branches` | Las dos ramas de un `if` o de un `? :` hacen lo mismo |
| `no-element-overwrite` | `o[k] = 1; o[k] = 2`: el primero se pierde sin leerse |
| `no-gratuitous-expressions` | Una condición que a esas alturas ya se sabe cómo sale |
| `no-invariant-returns` | Una función con varios `return` que devuelve siempre lo mismo |
| `no-extra-arguments` | Un argumento que la función no recibe: nadie lo mira |
| `arguments-order` | `g(alto, ancho)` cuando la función recibe `(ancho, alto)` |
| `no-use-of-empty-return-value` | Se usa lo que devuelve una función que no devuelve nada |
| `non-existent-operator` | `a =- 1`: asigna -1, no resta |
| `comma-or-logical-or-case` | `case 1 \|\| 2:` solo mira el 1 |
| `no-unused-collection`, `no-empty-collection` | Una lista que se llena y no se lee, o que se lee y no se llena |
| `no-collection-size-mischeck` | `a.length >= 0`: siempre es cierto |
| `misplaced-loop-counter`, `no-useless-increment` | El contador que avanza no es el del bucle; `i = i++` se queda igual |
| `no-unthrown-error` | `new Error("…")` sin `throw`: no pasa nada |
| `stateful-regex` | La misma `/…/g` con `.test()` de dos textos: se acuerda de dónde iba |
| `anchor-precedence` | `/^a\|b\|c$/`: el `^` solo vale para la `a` y el `$` para la `c` |
| `no-hook-setter-in-body` | `setX()` en cada pintada: se repinta sin parar |
| `no-useless-react-setstate` | `setX(x)`: no cambia nada |
| `no-uniq-key` | `key={Math.random()}`: React lo rehace todo en cada pintada |
| `no-incomplete-assertions` | En una prueba, `expect(x)` sin nada detrás |
| `no-trivial-assertions` | `assert.ok(true)`: pasa siempre |

Con ellas entró una que no es de Sonar, `no-restricted-syntax` en `ci/pruebas/` y `ci/pruebas-app/`: **un `expect` de
Playwright sin `await`** (`expect(boton).toBeVisible()` o un `expect.poll`), que deja pasar la prueba aunque no se
cumpla. Sonar tiene la suya (`async-test-assertions`), pero solo mira donde `expect` viene de `@playwright/test`, y en
las pruebas de la app viene de `ayudas-app.mjs`: ahí se quedaba callada.

**Las descartadas**, por grupos:
- **de estilo o de medida**: cómo se escribe una flecha, textos repetidos, un `? :` dentro de otro, funciones o archivos
  largos, nombres, cambiar el contador dentro del bucle (a veces es lo que toca), dos pruebas con el mismo nombre... No
  encuentran fallos, y muchas chocan con cómo está escrita la app;
- **las que repiten lo que ya hay**: con las recomendadas de ESLint (variables sin usar, valores que no se leen, un
  `else if` repetido, un `case` sin `break`), con Playwright (`test.only` en GitHub) o con lo que GitHub ya vigila (claves
  y contraseñas escritas en el código);
- **las que chocan con una regla de aquí**: `no-ignored-exceptions` (un `catch` que no hace nada con el error es a
  propósito en la app: `localStorage` bloqueado, un JSON viejo) y `no-inconsistent-returns` (un efecto que solo a veces
  devuelve su limpieza);
- **las que aquí casi solo se equivocan**: `no-unenclosed-multiline-block` (con varios `if` en una línea),
  `no-redundant-assignments`, y `super-linear-regex` (expresiones que podrían tardar mucho: marca hasta quitar lo que va
  entre paréntesis, sin mirar si el texto viene de fuera);
- **las de seguridad de cosas que no usamos** (Amazon, cookies y cabeceras de un servidor propio, cifrado);
- **expresiones regulares mal escritas que casi no se dan** (una letra repetida entre corchetes, repetir el texto vacío):
  funcionan, pero no valen lo que ocupan;
- **las que aquí no pueden ver nada**: casi todas las que piden tipos de TypeScript (`arguments-order` y alguna más
  funcionan sin ellos) y las que solo entienden otras librerías
  (`avoid-mutating-nested-properties-of-shallow-clones` parece hecha para nosotros, pero solo mira las copias de lodash;
  `no-same-argument-assert`, solo Chai). **No se quejan de que les falte algo: se quedan calladas.** Por eso cada regla
  elegida tiene en `reglas-eslint.test.mjs` un ejemplo que tiene que marcar, en un archivo de donde se usa, y otro
  parecido que está bien. Una regla nueva sin su caso hace fallar esas pruebas.

**La lista de lo viejo** (`ci/eslint-suppressions.json`, las «supresiones» de ESLint) dice, por archivo y regla, cuántos
hallazgos había. Vive en `ci/`, así que no se publica. `npm run lint` la lee siempre:
- **algo nuevo sale en rojo**. Si el archivo ya tenía apuntado algo de esa misma regla, salen todos, los viejos y el
  nuevo (ESLint solo cuenta, no sabe cuál es cuál): el que hay que arreglar es el que toca la rama;
- **algo apuntado que ya no pasa también sale en rojo**: se quita con `npm run supresiones:podar`, y el resumen de GitHub
  dice qué sobra. Así, lo que se arregla no puede volver;
- **la lista solo encoge** (`ci/supresiones.mjs`): el total de cada regla no puede ser mayor que donde la rama sale de
  `main` (en `main`, que en lo publicado). Tampoco se puede apuntar una regla que no sea de Sonar (para esas está
  `eslint-disable-next-line`, con su porqué) ni dejar un archivo que ya no existe. **Una regla que entra nueva** en la
  selección sí puede traer su lista en esa rama:
  `npm run lint -- --suppress-rule sonarjs/<regla>`;
- **si se renombra o se mueve un archivo de la lista**, se le cambia el nombre también en ella, a mano (podarla no basta:
  lo viejo saldría como nuevo).

Lo nuevo que se hace a propósito no va a la lista: lleva su excepción en el código, como con las demás reglas.

**Lo que no ven, dicho claro**:
- **si una función ya apuntada se complica más, no avisa**: se cuenta cuántas funciones pasan del límite, no cuánto. Y si
  una vieja baja del límite y en el mismo archivo entra otra que lo pasa, la cuenta no cambia y tampoco se nota;
- mover algo viejo a otro archivo está permitido (se compara el total), así que arreglar una vieja y apuntar una nueva en
  la misma rama también pasaría: se ve en el cambio de la lista, y lo mira la revisión;
- `stateful-regex` no ve el caso más corriente: un solo `.test()` con una `/…/g` dentro de un bucle o de un `.filter`;
- `arguments-order` solo mira las funciones escritas con `function`, no las flechas, y `no-element-overwrite`, `o[k]` y
  `Map.set`, no `o.a`;
- un `await` olvidado delante de una ayuda de las pruebas (`entrar(…)`, `enLaApp(…)`) no lo ve nadie: solo se miran los
  `expect`, y solo los que van solos en su línea (no el de dentro de un `forEach` en una línea, detrás de un `&&` o con un
  `.then` detrás);
- `no-extra-arguments` se equivoca con una función que se cambia por otra más adelante (`let f = () => false`): es el
  único hallazgo apuntado que no es de complejidad.

### Excepciones en el código

Una línea que hace a propósito lo que una regla prohíbe lleva
`// eslint-disable-next-line <regla> -- <por qué>`, siempre con el porqué. Si la regla deja de marcar esa línea, el
comentario sobra y ESLint lo marca como error, para que no se acumulen excepciones viejas. Las que hay:
- `exhaustive-deps`, en cada efecto o `useMemo` que deja algo fuera a propósito (casi siempre: «solo al montar», o lo que
  falta sale de otra cosa que ya está en la lista, o se lee de un `ref`);
- `new Function` en `cargador-ui.js` (ejecuta lo que Babel acaba de transformar), la expresión regular de caracteres de
  control de `logica/xlsx.js` (quitarlos es lo que busca) y el bucle de `sesionDeEnvio` de `logica/sincro-motor.js`
  (`vivo` lo cambia `cerrar()` durante el `await`, y ESLint no lo ve);
- dos colores: `COLOR_HEX` de las gráficas (se mezclan con números) y el tono calculado de la calidad del sueño.

**Hoy no hay ningún aviso**, así que cualquiera que salga es nuevo. Se mira cada uno: si es un fallo, se arregla; si
es a propósito, se deja con su excepción y su porqué.

## Las pruebas de la app

Lo que Pablo hacía a mano en `localhost:8420` (una ventana normal y otra InPrivate con la misma cuenta, quitar la
conexión con F12, mirar la consola de Firebase), pasado a código y en cada push. Van contra los **emuladores de
Firebase** (Auth y Firestore, en los puertos de `firebase.json`) con el proyecto `demo-rueda-de-platos`: no hacen falta
claves, no se toca ni el proyecto de pruebas ni el real, y cada prueba crea su propia cuenta, así que no dependen unas
de otras ni de lo que dejó la anterior.

- **La app, en modo emulador**: se abre con `index.html?emulador=1` en un host local, y `logica/entorno-firebase.js`
  la conecta a los emuladores (`arquitectura.md`, «Dos proyectos de Firebase»). Las funciones (Gemini, Stripe, borrar
  la cuenta) no se arrancan: la prueba que necesita una la contesta ella con `page.route`, con una respuesta fija y la
  forma que devuelve la función de verdad. Una función «callable» es un POST a `127.0.0.1:5001/<proyecto>/<región>/
  <nombre>` con `{ data }` que responde `{ result }`, y el navegador pregunta antes por CORS (un `OPTIONS`): así lo hace
  `premium.spec.mjs` con «¿Qué cocino?» (`suggestRecipes`), sin Gemini (cuesta dinero y no contesta siempre lo mismo).
- **Cada prueba, como una persona**: pulsa los botones por su texto en español (`es-ES`), con la hora de España y con
  «reducir movimiento», que la app respeta («Generar» sale al momento, sin la animación de 3-6 s). Y además mira lo
  guardado en el emulador con el acceso de administrador (`Bearer owner`, que solo existe en los emuladores): lo que a
  mano se miraba en la consola de Firebase.
- **Los aparatos** (`aparatos.abrir("A")`, de `ayudas-app.mjs`): cada uno es un contexto del navegador, con su
  almacenamiento propio, como una ventana normal y otra InPrivate. `pestana()` abre otra pestaña en el mismo aparato
  (la misma sesión y la misma cola de cambios pendientes); `conConexion(false)` le quita la red, como F12 → Red → «Sin
  conexión».
- **Las cuentas**: `crearCuentaVerificada()` la crea por la API del emulador con el correo ya verificado (las reglas
  exigen `email_verified`, y aquí no llega ningún correo); `hacerAlta()` recorre por la interfaz «Antes de empezar», el
  asistente, el cuestionario y la bienvenida; `darPremium(uid)` escribe `premium.active` como el webhook de Stripe.
  `cuentaEnDosAparatos()` hace lo de casi todas: una cuenta con el alta hecha en A y abierta también en B.
- **Lo guardado**: `leerClave(uid, clave)` lee una clave de la cuenta ya convertida en objeto; `escribirClave` la
  sustituye como administrador, para dejar la cuenta como la habría dejado otra copia de la app (una de antes de la
  mudanza de S5, una con una `version` mayor). Lo que se mira en el emulador sigue `diccionario-datos.md`: el catálogo
  son los `foods`, los platos `ingredients` (con su `blockId` si van en un grupo), los grupos `blocks`...
  `pendientesEnLaCola(pagina)` devuelve los cambios que esperan en la cola del aparato (su `localStorage`), como
  `{ op, args }`: «Se guardará al volver la conexión» sale en cuanto el motor tiene el cambio, y la cola se escribe unos
  milisegundos después, al conseguir su cerrojo. Antes de recargar o cerrar una pestaña con un cambio sin enviar, se
  espera a ver **ese** cambio ahí, por el nombre de su operación y lo que lleva (no uno cualquiera, que dejaría pasar la
  espera sin él): en Actions, una recarga 2 ms después del indicador lo perdió una vez.
- **Moverse por la app**: `irA(pagina, "Ajustes")` va como una persona desde cualquier sitio: la casita, la carpeta si está en una, y el
  icono; las que se abren desde una tarjeta (`irA(pagina, "Tus datos")`), por la pantalla de la que cuelgan, y los apartados de Ajustes, con
  `irAAjuste(pagina, "Mi cuenta")`. Solo ellas saben por dónde se llega a
  cada una. Un icono o una pestaña se busca con `icono(contenedor, "Peso")`, porque su nombre puede llevar más detrás («Peso, premium»). Muchos formularios
  escriben la etiqueta como un texto suelto encima del campo, sin `<label>`: `campo(pagina, "Peso dentro del grupo")`
  busca el campo que va con ese texto, como lo lee una persona. Los botones que solo son un icono se encuentran por su
  dibujo dentro de su fila: `botonIcono(filaCon(pagina, "Plato 1", "pencil"), "pencil")` (los nombres de lucide-react).
- **Abrir la app tarda más la primera vez**: con los emuladores recién arrancados, la primera petición tarda (Java en
  frío). Entrar y llegar a la app tiene 30 s (`ABRE_EN`); lo demás, los 20 s de siempre.
- **Recargar sin conexión** (`dejarListaSinConexion`): el service worker guarda cada archivo al pedirlo, pero la primera
  carga de una pestaña nueva no pasa por él (se registra al terminar de cargar). Antes de recargar sin conexión, la
  pestaña se recarga una vez con conexión, ya controlada por él; si no, sale «no se puede abrir la página», cosa que a
  mano no pasa porque la app ya se había abierto muchas veces en ese navegador.
- **Red de seguridad**: cada aparato corta cualquier petición a los servidores de Firebase de verdad y la apunta como
  «fuga». Al final, `aparatos.comprobarAlFinal()` falla si hay alguna, o si alguna pestaña tiene un error en la consola.
  Una pestaña sin conexión a propósito puede tener los de no tener red, si la prueba lo dice (`admitidos`), y aun así
  salen en el resumen. Las fugas se miran **siempre** al cerrar la prueba: si ha fallado antes por otra cosa, el informe
  dice también la fuga (una prueba sin `?emulador=1` fallaría en «Iniciar sesión», por tiempo, y la causa sería esa), y
  los errores de la consola van al informe y al resumen. Una prueba que acaba bien sin llamar a `comprobarAlFinal` la
  tiene igual al cerrarse, sin nada admitido.
- **Los avisos de la app** (`console.warn`) no hacen fallar nada, pero se apuntan con los segundos
  desde el principio de la prueba: dicen qué esperaba el motor («No se puede escuchar… se reintenta en 5 s», un envío
  que falla y se reintenta). Van al informe de cada prueba («avisos de la consola») y, si falla, al resumen. Son lo que
  deja entender un fallo de tiempo: lo normal es que un cambio llegue al otro aparato en 2-4 s, así que uno que no llega
  en 20 s es algo que se ha quedado esperando, no una máquina lenta.
- **El ZIP de «Descargar mis datos»** se abre con un lector propio (`leerZip`), no con `logica/zip.js`: si el que lo
  escribe tuviera un fallo, leerlo con el mismo código podría esconderlo.

Las de hoy. Cada archivo dice en su cabecera de qué guía viene cada prueba (las de las ramas de R4, que Pablo hacía a
mano con dos ventanas) y qué parte no se ha pasado a código, con el porqué:
- `cuenta-nueva.spec.mjs`: el alta por la interfaz deja en el emulador las tres firmas (`edad`, `salud-…` y
  `terminos-…`) y `data-v1` con el perfil del asistente, el catálogo del cuestionario y el alta terminada; y el premium
  que escribe el administrador le llega a la app sin recargar: la pantalla Premium pasa de «Hazte premium» a «Ya eres
  premium», y a Peso se le va el candado. Se mira lo que se ve, que sale del estado de la app (`usePremium`):
  una escucha abierta desde la prueba solo diría que el emulador lo tiene, y seguiría en verde con la de la app rota.
- `arranque-oculto.spec.mjs`: abrir la app con la sesión iniciada y ocultar la página justo cuando Firebase la comprueba (la
  petición `accounts:lookup`, que se retiene un momento): la app abre igual, sin recargar. Ocultarla es de mentira
  (`visibilityState` y su evento): una pestaña de Playwright no se oculta de verdad.
- `carga-fallida.spec.mjs`: si la interfaz no se puede descargar al entrar, el registro de errores dice qué archivo era, y al volver a
  entrar en la misma pestaña se intenta otra vez.
- `comidas-dos-aparatos.spec.mjs`: las pruebas 2, 3 y 4 de la guía de S5, y el último paso de la 4 de S2b. La 2: marcar
  en A y verlo en B sin recargar (y en el emulador, y en el CSV de «Descargar mis datos» de B); desmarcar en B y que se
  quite en A. La 3: marcar en A sin conexión («Se guardará al volver la conexión»), que B no la vea, cerrar la pestaña,
  abrir otra con conexión y que la marca salga sola y llegue a B. Ahí mira primero el emulador (que la pestaña nueva la
  ha enviado) y después B (que la ha recibido), para que un fallo diga qué mitad se paró, y que ningún aparato diga «Los
  datos de esta cuenta ya no están en el servidor» (el fallo del motor que encontró esta prueba). La 4: en Informes → Nutrición, un
  mes que no es ni el actual ni el anterior, con sus cifras leídas del servidor; otro sin conexión, con el aviso «No se
  han podido leer las comidas de este mes» en vez de un 0, y sus cifras solas al volver la red; y «Descargar mis datos»
  con `comidasDesde`, `comidasHasta` y las comidas de todos los meses. Y la Cena marcada sin conexión en A y la Comida en
  B, el mismo día: se quedan las dos.
- `datos-dos-aparatos.spec.mjs` (S2b, pruebas 1, 3, 6, 7, 8 y 10): el perfil cambiado desde los dos con un formulario
  abierto en el otro (no se pisan) y el idioma, que pasa al otro sin recargar; el catálogo: lo nuevo llega al otro, editar
  lo que el otro acaba de borrar (el aviso, y no vuelve), dos campos del mismo alimento (se quedan los dos), un alimento
  de serie borrado que no vuelve al recargar; abrir sin conexión con un cambio pendiente («Reintentar», y el cambio sale
  al volver la red); cerrar sesión con cambios sin enviar («Esperar a que se guarden»); «Descargar mis datos» con lo
  último, sin los campos del motor, y sin conexión sin descargar nada; y «Repetir cuestionario» en uno, que lleva a los
  dos al cuestionario.
- `decisiones.spec.mjs` (el historial de decisiones): el alta y un cambio de etapa quedan con la fecha de hoy, y el otro
  aparato lo ve en «Tus etapas» sin recargar; volver a la app y recargar no escribe nada; un aparato con el reloj 120 días
  atrasado que solo abre la app no toca el historial; y un aparato en Tokio y otro en
  Madrid (`aparatos.abrir("B", { timezoneId })`) no se contestan: la zona solo se apunta al terminar el alta, abrir o volver.
- `inicio.spec.mjs` (el inicio, sus carpetas y las barras): cada icono abre su pantalla, con su título, su barra y el foco en el título, y la casita vuelve;
  los candados se van al pagar y el punto rojo sale cuando algo se acaba, también en el buscador; el último menú usado se recuerda al volver a abrir la app,
  en Compra y en «Menú de hoy»; de la compra se vuelve a ese menú en el mismo día, se llegue a él por donde se llegue; la carpeta con el teclado; la pastilla
  del entreno a medias encima de la barra. Y **mide los nombres** del inicio y de las barras a 320 px en los cinco idiomas: que ninguno se sale, se corta ni
  toca al de al lado. En Linux las letras no son las mismas que en un móvil: lo que se comprueba es el hueco, con la fuente de cada máquina.
- `ajustes.spec.mjs` (`ajustes.md`): el buscador encuentra «Peso» con «kilos», entra con la fila a la vista, resaltada y con el foco, y se cambia la
  unidad; «muñeco» lleva a «Tu avatar» y «atrás» vuelve a la búsqueda; retirar el consentimiento de salud llega a la ventana de eliminar la cuenta; los avisos, con el permiso del navegador y el buzón puestos
  por la prueba (los de verdad necesitan los servidores de Google); y todo lo que se toca mide 44 px o más.
- `a-tu-gusto.spec.mjs` (`navegacion.md`, «El inicio a tu gusto»): mirar no escribe nada; el fondo se ve en el inicio y en ninguna otra pantalla, sigue
  al recargar y llega al otro aparato, también cambiado sin conexión; volver a como estaba lo quita en los dos y no toca nada más; un orden de los
  iconos ya guardado se respeta; el apartado cabe a 320 px en los cinco idiomas; y con el teclado se ve en qué fondo se está.
- `avatar.spec.mjs` (`fitdraft-gimnasio.md`, «El muñeco»): quien tenía el de la coleta lo sigue viendo en el gimnasio, en Ajustes y en «Tu avatar», con otro
  sexo en el perfil también, y sin que se escriba nada hasta que cambia algo; el que llega elegido de otro aparato sale en los dos sitios con el gimnasio abierto, y también en Perfil; cambiar el fondo o la
  ropa no le quita lo que esta versión no conoce; y sale también en los otros dos mapas, el de la rutina y el pequeño del descanso.
- `avatar-elegir.spec.mjs` (el mismo apartado): se cambia y se ve en el momento, en el gimnasio, al recargar y en el otro aparato, también sin conexión; si lo
  cambian los dos, se queda entero el último; el alta no pregunta por él, y quien la salta sigue con el mismo al crear su perfil, aunque una copia vieja de la
  app le ponga el campo de antes; si crea el perfil sin conexión y en otro aparato ya se había elegido uno, se queda el elegido en los dos; a 320 px, en los
  cinco idiomas y con la letra al 160 %, nada se sale y todo mide 44 px; y con el contraste alto de Windows, simulado en Chromium, los colores y los fondos se
  distinguen, y con el teclado se ve en cuál se está.
- `ventanas.spec.mjs` (`navegacion.md`, «Las ventanas y las páginas del inicio»): con 25 iconos, en cuatro pantallas, ninguna se desplaza hacia abajo y se
  llega a todos; tampoco con un entreno en curso, con el aviso de la política ni con la letra grande; y en 113 altos seguidos, lo que hay de una fila a
  la siguiente, nada se mete debajo de la barra. La excepción, tumbado y con el entreno: sí se desplaza, no va y viene, la barra sigue a la vista y el
  teclado no deja ningún icono detrás. Con lo de siempre, una página y ni un punto.
- `pasar-pagina.spec.mjs` (el mismo apartado): la página se recuerda al volver y al girar dos veces, y mirar no guarda nada; el teclado, los puntos y las dos
  flechas; que, si el móvil gira mientras se pasa de página, una vez o dos, se acabe justo en la suya, y que quien la pasa en ese momento pueda más,
  con la rueda y con el dedo; y el dedo, **por el protocolo del navegador** (CDP), que se para
  antes de levantarse: con impulso, el navegador sin pantalla se queda a medio camino, también sin nada de la app.
- `ordenar.spec.mjs` (`navegacion.md`, «Ordenar los iconos»): entrar no mueve nada de sitio, y entrar y salir no guarda nada; se ordena tocando, con el
  dedo, con el ratón y solo con el teclado, y sigue al recargar; los accesos directos, las ventanas y la barra, con hueco, llena y con uno solo; «atrás» a
  medias; y con dos aparatos, el fondo de uno y el orden del otro, un orden que llega con un icono en el dedo, y «Volver a como estaba» frente a lo movido
  antes sin conexión. A 320 px y en los cinco idiomas, que nada cambia de alto ni se sale; y con la letra hasta el 160 %, que los nombres de la barra no se
  montan ni se parten si caben, y que no crece al empezar a ordenar. Y lo que va poniendo la caja que lee un lector de pantalla: que nazca vacía y que una negativa repetida se vuelva a escribir. Cómo suena, no.
- `ordenar-gestos.spec.mjs` (el mismo apartado), lo fino: la × de un acceso directo, punto por punto (dentro del icono solo quita su círculo) y con el dedo;
  que el icono que se lleva no baile entre dos sitios, píxel a píxel; mantener y arrastrar de un tirón con tres ventanas, y seguir de una a otra desde el
  borde, menos en la barra; los toques que no tienen que hacer nada (dos dedos quietos, soltar en su sitio, el menú del móvil, el que corta el móvil); el de
  justo después de soltar un icono, que sí, **con los relojes de la página parados** (`page.clock`), para que falle siempre y no una vez de cada muchas; y el
  acceso que otro aparato quita mientras se lleva en el dedo. Chrome no le dice a la página que un dedo se ha movido hasta los 15 px: con menos, una prueba
  con el dedo no arrastra nada.
- `ordenar-paginas.spec.mjs` (el mismo apartado): en qué página se queda quien ordena, haga lo que haga con los iconos; que una ventana recién añadida se llena
  sin que salga otra; y lo que deja de valer al coger un icono o al irse a otra pantalla, también al pulsar un aviso.
- `buscador.spec.mjs` (`navegacion.md`, «El buscador»): se abre al soltar el dedo y «atrás» lo cierra sin salir; ni a medias, ni cancelado, ni de lado, ni con la
  pantalla ampliada, una carpeta abierta u ordenando; cómo se cierra; de «kilos» a cambiar la unidad; «Lo más usado», también al recargar; la rueda, el
  teclado, y el móvil tumbado. **El primer gesto se hace sin haber mirado la página**: `page.evaluate`, los localizadores y las fotos de la traza la dan por
  tocada, y la prueba saldría bien con un gesto que en un móvil no vale. Por eso va en una pestaña abierta con la traza parada, y lo cuenta ella por la consola.
- `buscador-detalles.spec.mjs` (el mismo apartado), lo que se rompería sin que se notara: la rueda sobre la bienvenida de la primera vez, y su inercia al cerrar el
  panel o al llegar al inicio (**la hora de cada giro la pone la prueba**: con la página ocupada pasarían los 200 ms entre dos cualesquiera); el botón, que no se
  ve sin el foco; con el dedo, que no salga el teclado o que se vaya al bajar; la lista, desde el principio al escribir; y los nombres del panel con la letra al
  130 y al 160 %, en los cinco idiomas. Sus candados y su punto rojo, en `inicio.spec.mjs`, con los de las carpetas.
- `impulso.spec.mjs` (el mismo apartado): deslizar deprisa, sin parar el dedo, y tocar enseguida, al abrir el buscador, al cerrarlo, hacia abajo en el inicio,
  ordenando y en Ayuda. Y que un dedo sigue haciendo lo demás: pasar de página, ampliar, y desplazar la página tumbada y lo que se abre encima. Las otras paran el
  dedo antes de levantarlo (`arrastrar`); esta no (`lanzar`, con la hora puesta en cada movimiento, para que la velocidad sea siempre la misma).
- Las ocho comparten `ayudas-ventanas.mjs`; las tres de ordenar, `ayudas-ordenar.mjs`, y las del buscador e `inicio.spec.mjs`, `ayudas-buscador.mjs`. La
  app no tiene tantos iconos que poner: los que faltan los añade la prueba a `navegacion.js` al servirlo, y por eso van sin service worker.
- `explicaciones.spec.mjs` (`navegacion.md`, «Las explicaciones»): la nota se quita con la ×, no vuelve al recargar y el «?» la trae desde el final de
  una lista larga; a dónde va el foco cada vez, también con el teclado; en Peso, que lo que cuida de la salud no se va con ella; y a 320 px, que cada
  título cabe al lado del «?» en los cinco idiomas. Y que la nota de la lista de limpieza, quitada bajo el fregadero, tampoco sale en su pantalla.
- `avisos-fijos.spec.mjs` (los avisos que no se quitan): Cruzados y el Constructor dicen al pie que no sustituyen a un profesional; en Peso, la
  valoración del ciclo dice que es orientativa antes de ofrecer el cambio de calorías; y el lector de etiquetas, que la foto va a Google, antes de
  hacerla, de enviarla y de volver a leerla (la función se contesta desde la prueba: `contestarFuncion`). Los tres, enteros a 320 px en los cinco idiomas.
- `pantallas.spec.mjs` (cada pantalla en su sitio): Compra abre la lista del último menú usado, se puede pasar a la del otro y al volver el menú está
  en el mismo día; y se llega a todo lo de Informes, Perfil, Platos, Catálogo, Pasos y Ayuda, y se vuelve.
- `fecha-menu.spec.mjs` (la fecha del menú): se cambia en un aparato y se ve en el otro, también sin conexión y cerrando la pestaña; uno
  acabado se repite como nuevo y se deshace; uno sin fecha sigue sin ella hasta que se dice; y el Menú simple tiene la suya. Y la compra sin los
  días de antes del menú, con un menú y unas fechas fijas: lo que piden las dos listas, lo que se comparte, y que el menú sigue confirmado. **Una prueba
  que genera un menú y mira el día de hoy tiene que usar `estoyEnLaSemana(pagina, "Semana 1")`**: en sábado y domingo el menú nuevo
  empieza el lunes que viene, y sin eso fallaría solo los fines de semana.
- `atras.spec.mjs` (`navegacion.md`, «Volver atrás»): el «atrás» cierra una ventana, después deshace las pantallas de una en una, y en la primera
  sale de la app; una carpeta abierta y la casita; recargar; un aviso pulsado; la pregunta «¿Salir sin guardar?» con la flecha, la barra y varios «atrás» sin pausa (una rutina,
  la nota y el selector del entreno, «Cambié algo»); el alta, de paso en paso; y que cada pantalla vuelve como se dejó. Cuenta las entradas de
  la historia creadas sin que la persona toque la página, y exige cero: es lo que haría que Chrome se saliera de la app, y `page.goBack()` no lo
  ve.
- `avisos-pulsados.spec.mjs` (las notificaciones push): cada mensaje se enseña una sola vez, y al pulsarlo se abre su pantalla, con la
  app cerrada, abierta en otro sitio, en mitad de un entreno, cargando y sin sesión. Con algo a medio escribir (una comida, un alimento, una
  rutina, la nota de un entreno), espera y no se pierde. El mensaje lo entrega Chromium y lo recibe el `sw.js` de verdad; el envío, la
  bandeja del aparato y el dedo están simulados, con su porqué en la cabecera.
- `no-la-hice.spec.mjs` («No la hice»): una comida «Hecha» en uno pasa a «No comí» en el otro, con lo planificado guardado, la despensa
  devuelta y 0 kcal en los dos; la cena de ayer, sin conexión, con «Comí otra cosa»; las dos en «Descargar mis datos», y quitarla.
- `comi-algo-mas.spec.mjs` («+ Comí algo más»): se añade en uno, suma, descuenta de la despensa y sale en la descarga; el otro lo encuentra puesto, lo
  quita y vuelve a la despensa; y la comida de mañana no se puede marcar.
- `menu-un-dia.spec.mjs` (la pantalla del menú, con un dedo de verdad en un móvil): pasar de comida y de día arrastrando, con los botones y con el teclado; que un
  arrastre corto, el que empieza en el borde y el que va hacia arriba no pasen de comida; «Hecha» y «Deshacer» en la tarjeta; Completo / Simple; y compartir un solo día.
- `menus-despensa.spec.mjs` (la guía de S4, y la prueba 5 de S2b): generar y confirmar el menú en uno y verlo en el otro;
  la lista de la compra tachada sin conexión que entra en la despensa del otro; «Hecha» en uno que descuenta de la
  despensa del otro y desmarcarla que lo devuelve; un recuento sin conexión que llega a la nube después de un descuento
  en el otro (acaban en el recuento menos el descuento, el caso I1); la lista de limpieza; «Descargar mis datos» con el
  menú y la despensa. Y la lista del Menú simple tachada desde los dos, con lo tachado sin conexión en la lista de un menú
  que el otro ha cambiado (el aviso, y la lista nueva vacía en los dos).
- `borrar-alimento.spec.mjs`: borrar un alimento que está en dos platos cerrados (cambiarlo por otro con las mismas calorías; no se
  ofrece quitarlo donde es el único), quitarlo de uno con más cosas, y un plato al que ya le faltaba uno.
- `cocina-dibujada.spec.mjs`: el rótulo de la vitro (cabe en los cinco idiomas en un móvil estrecho, y desaparece tras el primer uso) y el
  frutero, que abre «Añadir» con la fruta la primera.
- `idiomas.spec.mjs`: un aparato en español estrena una cuenta en inglés (no sale antes en español), y sin conexión se pasa a euskera.
- `platos.spec.mjs`: repartir los hidratos arrastrando un punto del plato y con − y +, que no se guarde con el dedo puesto, que se guarde al parar y al salir,
  deshacer de uno en uno, añadir y quitar un plato; y una combinación: crearla, cambiar su nivel, deshacerlo y quitarla. Lo que comparten las que tocan Platos,
  en `ayudas-platos.mjs`.
- `grupos-catalogo.spec.mjs` (grupos del catálogo, pruebas 11-13): el primer plato cerrado crea el grupo; un grupo de
  proteína con sus pesos, «Distinto cada semana» con sus números, sus totales y el tope de 14, cambiar de frecuencia sin
  perder nada, y **el menú generado de punta a punta** (cuántas veces sale cada plato en cada semana, contado en los huecos
  de `menu-v1`); borrar un grupo mientras el otro, sin conexión, le añade un plato; un plato que llega con el grupo
  desplegado; guardar la hoja de un plato de un grupo que el otro acaba de borrar.
- `premium.spec.mjs` (lo premium, que a mano nunca se pudo probar en localhost): las pesadas desde los dos, una sin
  conexión (gana la apuntada más tarde), y la pausa del ciclo (S2b, prueba 2); «¿Qué cocino?» → «Guardar como plato
  cerrado» con la respuesta fija, en una cuenta sin grupo de cerrados (el plato lo crea, con el editor cambiando y
  quitando una sola fila) y otra vez con él (va al mismo: nunca dos grupos de cerrados) (S2b, prueba 9, y el paso 3 de
  la 11 de los grupos); las estrellas de los informes, de uno al otro y sin conexión (S1b, prueba 5).
- `pagar.spec.mjs` (`backend.md`, «Que nadie pague dos veces»): con la respuesta del premium frenada, la pantalla Premium no ofrece pagar, y al
  llegar sale lo de cada cuenta sin que nada se mueva; al pulsar «Suscribirme», lo que se dice si el servidor no abre el pago, y que no se va a
  pagar si el premium llega entretanto; y el foco del teclado. La función la contesta la prueba (`falloDeFuncion`, sus errores): nada va a Stripe.
- `entreno-dos-aparatos.spec.mjs` (la guía de S3): un entreno visto avanzar en el otro con la sesión abierta en los dos,
  con un descanso corto que acaba sin que ninguno escriba nada (el final de un descanso no se guarda), terminado sin
  conexión y cerrar sesión con él sin enviar; terminado en uno mientras el otro lo sigue tocando sin
  conexión (no vuelve a estar en curso, D3); la misma rutina cambiada en los dos (se quedan los dos campos); importar un
  CSV de Hevy en uno mientras el otro termina un entreno; corregir y borrar un entreno pasado desde aparatos distintos, y
  «Descargar mis datos» con él. Y lo planificado (C3): un entreno de una rutina empezado en España y acabado en Bogotá, saltándose,
  añadiendo, sustituyendo y volviendo a añadir cosas, con lo que se guarda, se ve y se descarga; y otro terminado en Bogotá escribiendo la hora a mano. Y, con
  un solo aparato, poner un calentamiento delante: sale vacío y las series de siempre conservan sus números.
- `cuerpo-dos-aparatos.spec.mjs` (S1b): la noche apuntada en uno llega al otro, también a su formulario, pero un
  formulario que se está tocando no se pisa; los pasos apuntados sin conexión en uno y la noche corregida en el otro se
  quedan los dos.
- `periodo.spec.mjs` (el período en la cuenta): el permiso, con todo lo que se firma escrito, lo que había en el móvil, marcar desde los dos, la descarga y retirarlo, con
  un toque sin conexión que se descarta y se avisa; sin conexión no se firma ni se borra nada, tampoco al volver la red; con perfil de
  hombre se puede borrar; y un documento estropeado no impide abrir la app. El registro de errores no recibe nada que lo cuente.
  Con la red cortada en un punto concreto (`cortar`, por lo que lleva dentro cada escritura): la copia que no sube lo dice y sube al volver
  la red (o cuando esta contesta por fin, si ni contestaba ni fallaba: `retener`), el permiso que tarda lo dice, el borrado que se queda sin firmar se firma al abrir Ajustes (sin entrar en Privacidad), el que no contesta deja cerrar la ventana a los 20 s, y con ella
  abierta mientras el otro aparato vuelve a dar permiso no se borra lo nuevo sin decirlo.
- `sueno-pasos.spec.mjs` (el sueño de 0 a 24 h y los pasos de otros días): una noche de 2 h y otra de 13 h, guardadas y vistas tal cual en
  los dos aparatos y en la descarga, con un tercero **sin actualizar** (la app de ahora, con la versión 1 del diario en
  `logica/versiones.js`, cambiada al servirla) que se para y no escribe; y los pasos corregidos en el día que se toca, con algo a medio
  escribir, con el cursor aún en el campo (como en un iPhone) y al pasar la medianoche (con el reloj de esa pestaña a las 23:59:55).
- `versiones.spec.mjs`: la mudanza de S5 (una cuenta con `data-v1` en la versión 1 y las comidas dentro; al abrir la
  app, cada comida va a su mes y no se pierde ninguna), y «Actualiza FoodDraft»: con una versión mayor en la cuenta (y un
  campo que esta copia no conoce), los aparatos abiertos se paran al momento, también uno que vuelve con un cambio sin
  enviar; `data-v1` se queda entero como lo dejó la otra copia (se compara el documento, no solo la versión), también al
  recargar, y la app vuelve cuando la cuenta vuelve a una versión que conoce.
- `tamano-datos.spec.mjs`: la alarma de tamaño de `data-v1` (R3-a). Con una cuenta normal no sale; al pasar de 700 KB
  sale una vez en la consola, sin recargar, y la app sigue guardando; al volver a abrir la app, otra vez. Al registro de
  errores va solo su código.
- `registro-errores.spec.mjs`: el registro de errores (R18), con rechazos de las reglas de verdad (el documento, a 5 caracteres
  del tope). Una sesión normal no cuenta nada; un `data-v1` que ya no cabe, el cambio que se rechaza por eso y una corrección de
  entreno rechazada dejan cada uno su aviso, con su código y su operación y sin nada de la cuenta. Se lee la línea de la consola
  (`avisosDeError`), que es lo que se habría enviado; el envío de verdad se prueba a mano. Y el aviso de que la política ha
  cambiado: una vez en cada aparato, y no a una cuenta nueva.

**Vídeos y trazas, siempre**: cada pestaña graba su vídeo y cada aparato su traza (lo que pasó, paso a paso), salga
bien o mal. En GitHub van en los artefactos **informe-app-1** e **informe-app-2** de la ejecución, uno por parte (14 días): se descarga, se descomprime y se
abre con `npx playwright show-report <carpeta>`. Cada prueba lleva «vídeo A», «vídeo B»… y «traza A»…: es lo que deja
ver si la prueba hace lo mismo que la prueba a mano (el punto de decisión de 15b-3a).

**Los tiempos**: sin reintentos (un fallo «a veces» hay que entenderlo, no esconderlo). Lo que tiene que llegar de un
aparato al otro tiene 20 s (a mano, «unos segundos»), y abrir la app, 30 s; cada prueba, 5 minutos como mucho. Las que
apuntan algo «de hoy» (una comida, una pesada, un entreno, una noche) y lo buscan después: si faltan menos de 3 minutos
para la medianoche de España, esperan a que pase (`noCruzarMedianoche`), para no apuntar un día y buscar en el siguiente.
En GitHub, la tanda entera pasaba de media hora, y por eso va **en dos partes a la vez**, de unos 17 minutos cada una. Cada parte tiene 45: con menos,
unas pocas pruebas más o un día lento la cortarían a medias. Con 30 pasó, porque instalar Chromium se atascó; ese paso tiene ahora su límite, 5 minutos (lo normal
es menos de medio). Si se corta ahí, no ha fallado ninguna prueba: se repite el trabajo.
- **Qué va en cada parte lo reparte Playwright** (`shard`, por archivos y en orden alfabético; `PARTE_APP` en `playwright.config.mjs`). No hay ninguna lista
  que mantener: una prueba nueva entra sola en una de las dos, y ninguna se queda fuera ni sale dos veces. Se comprueba con `npx playwright test --project=app
  --list`, con `PARTE_APP=1/2`, con `2/2` y sin ella.
- **No se publica con una en rojo ni a medias**: son un solo trabajo con dos partes (`matrix`), y «¿Sigue siendo lo último de main?» lo espera entero.
- Si un día una tarda mucho más que la otra, o las dos se alargan, se parte en tres: `parte` y el total de `PARTE_APP`, en `calidad.yml`.

## Cobertura y mutación

`validacion/` en verde dice que los casos que hay pasan, no que protejan lo nuevo: una línea que ningún caso recorre, o
una condición que ningún caso pone en su límite, puede estar mal sin que nada se ponga en rojo. Estas dos medidas lo
dicen, **solo de lo que cambia la rama** en `logica/` (la idea de Pablo: cada subtarea responde de lo suyo, y medir
toda la app en cada push serían horas). Lo de `ui/` lo cubren las pruebas de la app.

**Lo nuevo de la rama** (`ci/lineas-nuevas.mjs`): las líneas que se añaden o cambian en `logica/*.js` desde el punto
donde la rama sale de `main` (`git diff`), con la carpeta tal como está (también lo que aún no está en un commit) y un
módulo nuevo entero. Mover un archivo sin cambiarlo no trae nada (git ve el renombrado; en el ordenador, solo después de
`git add`: un `mv` sin más lo ve como un archivo nuevo y cuenta entero). Fuera quedan `logica/i18n-<idioma>.js`: son los
diccionarios, solo texto, y cada clave nueva saldría como «sin caso» sin decir nada (que existan en los cinco idiomas ya
lo mira ESLint). En `main` no hay nada nuevo que medir: lo de `main` se midió en su rama.

**Lo que la rama solo quita** no se puede medir: ya no hay línea que ejecutar ni que mutar, y quitar una línea también
cambia lo que hace el código (una guarda `if (…) return;`, un sumando). El informe lo dice («solo quita: en
`logica/x.js` (tras la línea N)», «al principio» o «borra `logica/x.js`»), para que no parezca que la rama no toca
`logica/`, y lo mira la revisión.

**Cobertura** (en «En el navegador», sin pasada extra): mientras corre `validacion/`, Chromium cuenta cuántas veces se
ejecuta cada trozo de cada módulo (la cobertura «precisa» de V8, por bloques: un `if` que no se cumple sale con 0
aunque su función se ejecute). `ci/cobertura.mjs` lo pasa a líneas y lo cruza con lo nuevo:
- el resumen de la ejecución trae una tabla por archivo con las líneas nuevas que ningún caso ejecuta, y cada tramo
  sale como aviso en su línea (en la página de la ejecución y en los cambios de la rama);
- no cuentan las líneas en blanco, las de solo comentario ni las de solo un cierre (`}`, `});`): no dicen nada. La que
  declara una función cuenta como ejecutada aunque nadie la llame (el módulo la crea al cargar): lo que avisa es que su
  cuerpo no se ejecuta;
- un módulo que `validacion/` no carga sale con todas sus líneas nuevas sin caso, y lo dice.

**Mutación** (trabajo propio, `ci/mutacion/`): Stryker cambia a propósito, una a una, las líneas nuevas (un `>=` por
`>`, un `&&` por `||`, una condición por `true`, el cuerpo de un bloque por uno vacío...) y pasa `validacion/` con cada cambio. Cada
cambio es un «mutante»:
- **muere** si algún caso falla con él (o la página no carga, o hay un error en la consola: lo mismo que pone en rojo
  «En el navegador»). Los casos lo notan;
- **muere por tiempo** si se queda en un bucle sin fin (Stryker cuenta las veces que pasa por el cambio y corta);
- **sobrevive** si todo sigue en verde. Ese cambio en el código pasaría sin que nada lo notara, y casi siempre falta un
  caso. El ejemplo: con casos de 30 y 10 años, `edad >= 18` y `edad > 18` dan lo mismo; falta el de 18 justos;
- **sin caso que lo recorra** si ningún caso pasa por esa línea (lo mismo que dice la cobertura, por otro lado);
- **error al ejecutar** si no se ha podido probar (el navegador no ha llegado a abrirse): no cuenta en la
  puntuación, y el resumen lo dice. Si son más que los probados, la puntuación no mediría casi nada: la ejecución sale en rojo, «no se ha podido medir», y se
  vuelve a lanzar.

El resumen trae la puntuación (los que mueren entre los que mueren y los que no), cuántos hay de cada clase y una tabla
con cada superviviente: dónde, qué cambio y por qué. Cada uno sale también como aviso en su línea. El informe completo
(cada mutante sobre su línea, con los casos que lo matan) va en el artefacto **informe-mutacion** de la ejecución (14
días): se descomprime y se abre `index.html`; `mutantes.json` trae lo mismo para mirarlo con un script.

Cómo se hace, por si hay que tocarlo:
- Stryker trabaja en una copia de la app, fuera del repositorio (la crea y la borra en cada ejecución), con todos los
  mutantes escritos a la vez, cada uno detrás de un interruptor. El corredor (`corredor-validacion.mjs`) sirve esa copia
  con un servidor propio en un puerto libre, abre `validacion/` en Chromium sin pantalla y **enciende el interruptor
  antes de que cargue nada**: así vale también para lo que se ejecuta al cargar un módulo.
- Cada mutante, en una página recién abierta, sin nada guardado: un mutante puede dejar datos o temporizadores rotos.
  Cargar la página cuesta ~2 s y no pide nada a internet, así que una web lenta no puede parecer un mutante colgado.
- Si un mutante rompe la carga de un módulo (lanza al evaluarlo), `validacion/` se queda en «Cargando…»: tras una
  excepción sin capturar, la pasada se corta a los 5 s sin casos nuevos (como «En el navegador») y el mutante muere por
  «la página carga», sin esperar el tiempo entero.
- **Cobertura por caso**: `validacion/index.html` tiene un gancho opcional (`window.ganchoValidacion`) que el corredor
  pone antes de cargarla. Dice qué caso está corriendo (su grupo y su nombre), deja pasar solo los casos pedidos y
  apunta su resultado. Con eso Stryker sabe qué casos pasan por cada mutante y lo prueba solo con esos; uno que no
  recorre ninguno sale «sin caso» sin gastar una pasada. Sin el gancho (a mano, en «En el navegador») la página hace lo
  de siempre. **Si se cambia cómo pinta los casos, el gancho tiene que seguir llamándose alrededor de cada uno**: si no,
  la pasada de prueba lo nota (los casos pintados no cuadran con los apuntados) y la mutación sale en rojo con ese
  motivo en el resumen, en vez de dar a casi todos por supervivientes.
- **Lo que no se muta**: la clave de `t(idioma, "clave")`. Cambiarla por `""` deja una clave que no existe, y eso ya lo
  marca ESLint (`clave-i18n`) en el mismo push; aquí sería un superviviente por cada mensaje (en `logica/peso.js`, 10).
  Lo que se pasa a la frase (las variables) sí se muta.
- **Cuánto tarda**: cada mutante, ~4-5 s (cargar la app y los casos que lo recorren), con dos navegadores a la vez. Una
  rama corriente da decenas de mutantes: un par de minutos. `logica/peso.js` entero son ~300 (unos 7 minutos con tres
  navegadores). El trabajo tiene 90 minutos (una rama apilada sobre otras sin fusionar lleva lo de todas: se compara con
  `main`); la que no quepa se mide a mano por partes. Una rama
  que no toca `logica/` no instala nada: un primer paso sin dependencias (`mutacion/hay-que-mutar.mjs`) dice «nada que
  mutar» en segundos. Con muchos navegadores a la vez (seis, en el ordenador de la revisión) unos casos de «Entreno:
  almacén» se colgaron una vez, sin poderse repetir; con dos o tres, no se ha visto.
- **A mano** («Run workflow» en Actions, **sobre una rama**), el campo **mutar** cambia lo nuevo de la rama por lo que
  se pida: `logica/peso.js`, `logica/peso.js:10-40` o `logica/peso.js:74`, varios separados por comas. Sirve para conocer
  el nivel de un módulo entero. Se comprueba antes de empezar: una ruta que no existe (con sus mayúsculas), un tramo que
  empieza después del final del archivo, solo comas o algo que no tiene esa forma sale en rojo con el motivo, en vez de
  «no da ningún mutante». En `main` no corre: allí la ejecución a
  mano comparte cola con los pushes y no se cancela, y una mutación larga dejaría un arreglo urgente esperando hasta 90
  minutos para publicarse. Para medir lo que hay en `main`, vale una rama que apunte a `main`, sin cambios.

**Qué se hace con lo que sale** (D5 del punto 15b: informa, no bloquea). Cada línea sin caso y cada superviviente de la
rama va a la revisión independiente de la subtarea, y se decide uno a uno:
- falta un caso: se añade a `validacion/tests.js` **con el valor esperado calculado a mano**, como siempre, y en la
  siguiente ejecución el mutante muere;
- el mutante es **equivalente** (el cambio no cambia nada de lo que importa: un `>=` por `>` donde los dos valores nunca
  pueden ser iguales, un texto de un `console.warn`) o no merece un caso: se dice en la revisión, con el porqué.

Sobrevivir no es un fallo de la rama, y no tiene que salir todo al 100 %: los casos de `logica/` miden lo que importa
(los números, lo que se guarda), no cada texto. Cuando se conozca el nivel normal, se pondrá un mínimo (D5).

Medido el día que se montó, para tener una referencia (con `validacion/` de entonces, 592 casos):
- **cobertura de todo `logica/`** (como si todo fuera nuevo, comparando con el árbol vacío de git): ~95 % de las líneas
  de código (8274 de 8675). Lo que menos: `menu-generador.js` (~50 %: `generateMenu` es aleatorio y `validacion/` no lo
  pasa, `CLAUDE.md`), `seleccion.js` (~46 %) y `comida-calculo.js` (~72 %);
- **mutación de `logica/peso.js` entero**: 141 de 292 mutantes mueren (~48 %; aparte, 10 claves de `t()` sin mutar).
  Sobreviven 113, y 76 de ellos son textos que ningún caso compara letra a letra (los nombres cortos de los meses y de
  los días, los motivos de una pesada rara). Aparte, 38 salen sin caso, casi todos en las ramas de `evaluarTendencia`
  que ningún caso recorre (líneas 139-173).

**La prueba de la subfase** (en una rama aparte, que no se fusionó y ya está borrada): una línea de `formatFechaCorta`
(`logica/peso.js`, el mes delante en euskera) reescrita sin cambiar lo que hace. Con su caso, sus 8 mutantes mueren. Con el
caso reducido al español (sin los otros cuatro idiomas), los que lo matan solo con el euskera (`idioma === "eu"` → `false`,
`"eu"` → `""`) pasan a **sobrevivir**, probados con ese caso, y la rama del euskera sale sin caso.

## CodeQL

Es el buscador de fallos de **seguridad** de GitHub. Lee el código sin ejecutarlo, como ESLint, pero mira otra cosa: por
dónde viaja un dato. Señala, por ejemplo, un texto que llega de fuera sin limpiar a un sitio peligroso, una expresión
regular que se puede colgar o un flujo de Actions que da permisos de más.

**No hay ningún archivo suyo en el repositorio**: se enciende en los ajustes de GitHub (configuración por defecto, con
JavaScript y GitHub Actions). Mira la app, `functions/`, `ci/`, `validacion/`, las páginas y los flujos de
`.github/workflows/`. No mira `firestore.rules` ni las librerías: las de
`librerias/` acaban en `.min.js`, que CodeQL se salta (de sus fallos conocidos, y de los de `functions/` y `ci/`, se encargan las
alertas de Dependabot: `backend.md`, «Dependencias al día»).

**Cuándo mira**: en cada push a `main`, en cada PR hacia `main` y una vez por semana (GitHub quita el repaso semanal
tras seis meses sin actividad). **Una rama sin PR no la mira**: si un cambio toca algo delicado (sesión, pagos,
permisos, datos que llegan de fuera), se abre la PR para que lo vea antes de fusionar. En una PR solo enseña lo de las
líneas que cambian: que ahí salga a cero no quiere decir que `main` no tenga avisos.

**No frena la publicación**: va aparte de «Calidad», que es lo único que espera Pages. En una PR, un aviso nuevo de
gravedad alta o crítica pone en rojo la comprobación «CodeQL», pero se podría fusionar igual: hay que mirarla.

**Dónde se ven**: en GitHub, en la pestaña de seguridad del repositorio, «Code scanning». Cada aviso trae el archivo, la
línea, la regla y su explicación. **Hay que ir a mirar**: la documentación de GitHub no dice que mande un correo por ellos
(por los de Dependabot, sí), así que se repasan después de fusionar algo delicado y al cerrar cada etapa. Desde la terminal:

```
gh api "repos/PabloDiazBlanco/Rueda-de-platos/code-scanning/alerts?state=open&per_page=100"
```

**Qué se hace con uno**: primero se comprueba, porque CodeQL avisa de lo que se parece a un fallo y no sabe para qué
sirve cada archivo.
- **Es un fallo**: se arregla como cualquier otro, en una rama. Con prisa si está en la app o en `functions/`; en `ci/`,
  que no se publica ni recibe nada de fuera, sin ella. El aviso se cierra solo cuando el arreglo llega a `main`.
- **Es una falsa alarma**: lo cierra Pablo en GitHub («Dismiss alert»), con el motivo escrito. Se puede volver a abrir. Si
  el código invita a «arreglarlo» otra vez, un comentario al lado dice por qué está bien (como en
  `ci/mutacion/mutar.mjs`).
- **No lo es, pero el arreglo deja el código igual de claro o más**: se cambia, y no hay nada que cerrar. Lo que no se hace es
  complicar el código solo para que CodeQL calle.

## Publicar

- **En GitHub, Settings → Pages → Source está en «GitHub Actions»**: Pages publica lo que manda este flujo y ya no
  compila él solo cada push a `main`. Si estuviera en «Deploy from a branch», cualquier push a `main` se publicaría
  sin esperar a las pruebas.
- **Pasar de un modo al otro**, en este orden: primero el ajuste y después el push. Si el push llegó antes,
  «Run workflow» sobre `main` cuando el ajuste ya esté puesto.
- **Salida de emergencia**: si Actions se rompe y urge publicar, se vuelve a poner «Deploy from a branch» (rama
  `main`, carpeta `/`) y Pages vuelve a publicar cada push como antes, sin pruebas. Cuando Actions vuelva, se
  deja otra vez en «GitHub Actions». Lo publicado así tampoco pasa por «Web publicada»: se mira a mano con `npm run
  publicada` («En el ordenador»). Y va sin traducir (`codigo-traducido.json` vacío, y esa comprobación lo dirá): la app abre
  igual, pero la primera vez tarda lo que tardaba antes.
- **Volver a publicar sin push**: Actions → Calidad → **«Run workflow» sobre `main`**, que siempre coge lo último de
  `main`. Volver a lanzar una ejecución vieja de `main` no publica nada si `main` ya va por otro commit (conserva su
  commit; lo comprueban «¿Sigue siendo lo último de main?» y, si se vuelve a lanzar solo «Publicar», su primer paso,
  que entonces falla con el motivo).
- **Tras un push forzado a `main`** (solo con permiso expreso de Pablo), lo publicado ya no está en ninguna rama: el
  flujo lo trae por su identificador para poder comparar. Si ni así se pudiera, cada push a `main` saldría en rojo
  («no está en este clon»); la salida es la de emergencia: «Deploy from a branch» una vez (crea una publicación
  nueva) y otra vez «GitHub Actions».
- El entorno `github-pages` de GitHub solo admite publicar desde `main` (Settings → Environments).

## La web publicada

«Calidad» prueba el commit **antes** de publicarlo, en una copia. El flujo **«Web publicada»** (`web-publicada.yml`) mira
después **lo que reciben los usuarios**. Arranca solo cuando «Calidad» termina en verde en `main`, con permisos de solo
lectura, y hace tres cosas (`ci/web-publicada.mjs`):

1. **Espera** a que `index.html` traiga una fecha `Last-Modified` igual o posterior al inicio de la publicación. Se mira la
   fecha porque `index.html` no cambia en todas las publicaciones. También falla si la cabecera no está: GitHub no la
   documenta, y de ella sale la `publicacion` de cada aviso del registro de errores (`backend.md`).
2. **Compara** cada archivo de la app que sirve la web con el del commit, por el identificador que git da a su contenido
   (si cambia un solo byte, cambia). Es la misma lista que «Construir la web».
   `codigo-traducido.json` no se compara con el del commit, que está vacío: se genera otra vez, con las fuentes, el cargador y el Babel
   **del commit**, y tiene que salir idéntico. Los que no coinciden se vuelven a pedir.
3. **Abre** las tres páginas sin sesión en la dirección real, con la misma prueba de arranque que «Calidad». Los errores de
   consola de App Check y reCAPTCHA salen en el informe, pero no cuentan: a un navegador automático pueden negarle el
   permiso. Una excepción sin capturar o un archivo nuestro que falta cuentan siempre. Además carga la
   interfaz y mira que no haya hecho falta Babel: es el único sitio que lo ve en la web de verdad. Con `USAR_TRADUCIDO` apagado, al revés.

La espera y la comparación tienen **12 minutos** entre las dos: Pages deja copias de cada archivo de hasta 10. **No hay forma
de saltárselas**: ni `?v=<commit>` ni `Cache-Control: no-cache` valen (una dirección nunca pedida recibe la misma copia, con
su misma edad). Por eso se piden las direcciones normales, que además son las que abre la gente.

- **Si falla**, la ejecución queda en rojo y GitHub avisa por correo a quien la lanzó, si tiene activados los avisos de
  Actions. No vuelve atrás (`CLAUDE.md`), ni frena ni hace esperar al push siguiente: por eso es un flujo aparte.
- **Si «Calidad» acaba en verde sin publicar** (`main` ya iba por otro commit), no comprueba nada y lo dice. **Si llega otra
  publicación mientras comprueba**, se cancela y vale la nueva.
- **Un cambio en `web-publicada.yml` no se puede probar en una rama**: GitHub solo arranca los flujos de este tipo con la
  versión de `main`. Lo que se prueba antes son los scripts, con `web-publicada.test.mjs` y a mano («En el ordenador»).
- Busca «Calidad» y «Publicar en GitHub Pages» **por su nombre**. Si cambiara el del flujo, dejaría de arrancar sin avisar:
  por eso un caso de `web-publicada.test.mjs` mira en cada push que los dos archivos dicen lo mismo.
- **Si GitHub no contesta** al preguntarle qué hay publicado, insiste durante un par de minutos; si sigue sin contestar, sale
  en rojo diciendo que la web no se ha comprobado.

**Qué había publicado a una hora**: `node ci/que-habia-publicado.mjs 2026-12-23T13:55:41Z`, sin instalar nada. Sirve para la
`publicacion` de un aviso de error, que es la hora de `Last-Modified`. Da el commit de la última publicación creada antes de
esa hora, contando solo las que acabaron **con éxito** (una que falló nunca llegó a la web). Sin la `Z`, es la hora del
ordenador. GitHub borra a los ~90 días cómo acabó cada publicación; más atrás, dice que no se puede saber.

## Ramas en GitHub

Cada subtarea sube **su rama** (nunca `main`) para que todo esto corra ahí sin llegar a nadie. A `main` solo llega
lo que tiene el «sí» de Pablo. El repositorio es público, así que las ramas también; las fusionadas se borran del
remoto (`git push origin --delete <rama>`).

## Cómo leer un fallo

1. En **Actions**, la ejecución en rojo; dentro, el trabajo en rojo.
2. **El resumen** de la ejecución ya dice mucho sin abrir nada: las comprobaciones fijas escriben allí cada error
   con su archivo; `validacion/`, el contador, los casos que fallan con su diferencia y los errores de consola; el
   arranque, cada página y sus errores. En `main`, si no se ha publicado por no ser lo último, también lo dice.
3. En el registro del paso en rojo, lo mismo con más detalle:
   - **Comprobaciones fijas**: una línea `ERROR archivo: qué pasa` por fallo (si es de mayúsculas, dice cómo se
     llama de verdad el archivo, en disco o en git).
   - **`validacion/`**: «N / M casos superados», cada caso que falla con su grupo, su nombre y lo esperado frente a
     lo obtenido, y cada error de consola con su archivo. Un 404 sale con su dirección (casi siempre, unas
     mayúsculas). Si no llega a cargar, el mensaje de «No se pudo cargar app.jsx»; si se queda a medias, la
     excepción que la paró.
   - **Arranque**: qué página no se pinta y la excepción o los errores de consola.
   - **`functions/`**: la salida de `node --test` de la prueba que falla.
   - **Construir la web**: qué archivo no se ha podido traducir, o cuál no llega igual a la web compilada.
   - **Web publicada** (su propio flujo): si la web sigue siendo la de antes, qué archivos no son los del commit y por qué
     (otro contenido, un 404...), o qué página no arranca, con el informe en el artefacto **informe-publicada**. Lo que
     falla ya está publicado, así que se mira primero la app real. Si allí va bien, suele ser algo pasajero (una copia
     vieja de Pages que ha durado más de lo normal): «Re-run failed jobs». Si no, se arregla hacia delante, con otro push.
   - **Pruebas de la app**: la prueba y la línea del paso que falla, con lo esperado y lo que había (el texto de un
     botón, por ejemplo), y una captura de cada pestaña abierta. «No se ha podido hablar con los emuladores» es que no
     estaban en marcha; «peticiones a la nube de Firebase», la red de seguridad: algo ha intentado hablar con el
     Firebase de verdad. **Si fallan de golpe unas quince y en las capturas sale «Hemos actualizado la política de privacidad»**, es
     que `POLITICA_ACTUALIZADA` (`logica/consentimientos.js`) es un día que aún no ha llegado (en la hora de GitHub, la UTC): para la
     app, las cuentas recién creadas firmaron la política de antes. A la gente le pasaría lo mismo: no se publica antes de ese día.
   - **Mutación de lo nuevo**: en rojo solo si no ha podido medir. Lo normal es que `validacion/` no esté en verde
     sin mutar (se mira primero «En el navegador», que lo dice mejor), que el navegador no se abra
     en casi todos los mutantes, o que el gancho de `validacion/index.html` ya no se llame alrededor de cada caso (el
     resumen da el motivo de la pasada sin mutar; el registro, en la línea `ERROR DryRunExecutor`), que **mutar** esté
     mal escrito (lo dice el paso «¿Hay algo que mutar?») o que no haya terminado en 90 minutos
     (demasiado que mutar: se mide a mano por partes, con «mutar»). Con supervivientes sigue en
     verde: no es un fallo, es el informe.
   - **Las librerías, iguales que las de npm**: qué copia no es igual o qué archivo sobra («Las copias de las librerías», arriba).
   - **En el motor de Safari**: lo mismo que el arranque. Si «En el navegador» está en verde, es algo que Safari hace distinto; el
     informe, en el artefacto **informe-safari**.
   - **ESLint**: `archivo:línea:columna  error  mensaje  (regla)`, agrupado por archivo. Cada mensaje de las reglas
     propias dice qué hacer. En GitHub, cada error sale además como anotación en la página de la ejecución (GitHub
     enseña las 10 primeras de cada paso), y el resumen trae los errores uno a uno y los avisos contados por regla,
     con la lista entera desplegable. Si falla «Las reglas, con sus casos», lo que está mal es una regla (o su
     prueba), no la app. Si el paso está en rojo **sin ningún error**, es que sobra algo en la lista de lo viejo: el paso
     siguiente, «Qué sobra en la lista de lo viejo», dice qué. Si lo que falla es «La lista de lo viejo de ESLint solo
     encoge» (en las comprobaciones fijas), alguien ha apuntado algo nuevo en vez de arreglarlo, o ha borrado o
     renombrado un archivo de la lista. Si sale «ci/eslint.config.mjs no ha podido cargar…», es que `logica/i18n.js`, uno de sus textos o
     `ui/estilos.js` ya no se pueden cargar en Node (un import por nombre corto, algo del navegador al cargarse): la
     configuración los necesita así, para leer los diccionarios y las fuentes.
4. Para ver qué pasó en el navegador: el artefacto **informe-navegador** (solo si falla) o **informe-app-1** e **informe-app-2** (siempre,
   con los vídeos) de la ejecución (14 días) trae el informe de Playwright con una captura y la **traza** (`npx playwright show-trace trace.zip`, o arrastrarla a
   `trace.playwright.dev`), que deja ver la página paso a paso.
5. Un fallo de una descarga (npm, el navegador de Playwright, los emuladores) sale como error de red y no tiene que ver con el cambio:
   se vuelve a lanzar con «Re-run failed jobs». En `main` también se puede: si mientras tanto llegó otro push, no
   publica (y lo dice; si lo que se vuelve a lanzar es «Publicar», falla con el motivo). Si el fallo se repite, ya
   no es casualidad.

Como siempre (`CLAUDE.md`): si un caso de `validacion/` falla, se arregla el código, nunca el valor esperado.

## Lo que no se comprueba

Que todo esté en verde no quiere decir que la app funcione. Hoy no se prueba:
- **lo de las pantallas que no está en ninguna guía**: las pruebas de la app repiten las guías de R4 y el alta, no cada
  pantalla. Lo que se ve (colores, dibujos, que algo quede tapado) tampoco: una prueba encuentra un botón aunque esté
  debajo de otra cosa;
- **lo de las guías que no se ha pasado a código**, cada cosa con su porqué en la cabecera de su archivo:
  - cerrar un ciclo de peso (pide semanas) y los grupos de las cuentas de antes del cuestionario del alta (una cuenta
    nueva no los tiene): los cubre `validacion/`;
  - dos entrenos distintos en curso a la vez (D1 de S3: se queda el último tocado y el otro se pierde entero, por
    decisión; `validacion/` lo fija con la hora de cada cambio puesta a mano, y aquí sería el mismo caso con relojes de
    verdad) y el cambio de mes con la app abierta (pide pasar la medianoche del último día del mes, justo lo que las
    pruebas evitan): los cubre `validacion/`, con la nube falsa y dos aparatos;
  - lo que el diseño de S4 pedía además para la prueba a mano (deshacer, cambiar raciones en los dos, «Cambié algo»,
    borrar un alimento con la despensa abierta en el otro, tachar la compra sin conexión mientras el otro marca una
    comida): cada uno tiene su caso con dos aparatos en `validacion/menus-despensa-sincro-pruebas.js`, con los gramos
    calculados a mano, que con un menú al azar no se pueden fijar aquí;
  - un plato sin alimento que se llama como uno de los básicos («Arroz») y sigue sin alimento al recargar (S2b, prueba
    3): lo decide la migración de cada foto, y `validacion/` prueba justo ese caso («AUTO_LINK no se aplica a un
    documento que ya va por el motor»);
- **el Firebase real y el móvil** (App Check, latencia, los índices, que el emulador no exige, las funciones de verdad,
  Gemini, Stripe y los avisos: que lleguen, que se vea uno y que al tocarlo el móvil abra la app; iPhone, la app instalada): para eso queda la prueba de humo de Pablo;
- **las alertas de Google Cloud**: `test:errores` comprueba las líneas que escriben las funciones, no que la alerta las vea
  ni que llegue el correo. Se prueba a mano al crearlas (`backend.md`, «Registro de errores y alertas»);
- **la web publicada, con sesión**: después de publicar se miran los archivos y que las páginas se pinten sin sesión, una vez.
  No se entra en ninguna cuenta, y no hay una comprobación diaria: si GitHub Pages se cae otro día, nadie avisa. Tampoco se vigila
  App Check: sus errores no cuentan, así que si se rompiera para todos (la clave, el dominio) seguiría en verde;
- **otros navegadores**: en WebKit (el motor de Safari, no es un iPhone), solo el arranque, la interfaz y el código ya traducido: ni `validacion/`, ni la app
  con sesión, ni el service worker. En Firefox, nada;
- **del service worker**, pasar de una versión publicada a otra (se prueba con copias viejas puestas a mano en el aparato, no con el
  `sw.js` de antes) ni la app instalada;
- **un `import` que no empieza la línea** o uno dinámico con una variable: el lector de las comprobaciones fijas no
  los ve (la app no escribe así, y el arranque y `validacion/` cubren lo que cargan);
- **que un import por nombre corto exista**: ESLint no conoce el importmap (lo cubren las comprobaciones fijas y
  `validacion/`);
- **una clave de texto que llega en una variable** desde fuera de `labelKey`, `textoKey` y `tituloKey` (la etiqueta de
  una pestaña, `a.etiqueta`…): solo la miran los prefijos de `validacion/` (la navegación y los bloques nuevos), no
  todas;
- **un uso al cargar escondido**: una función que se llama al cargar el módulo (`const X = crear()`) y usa lo importado
  de un archivo en ciclo, o un campo `static` de una clase. ESLint solo ve el uso directo;
- **el texto de un prop de un componente propio** (`<BackLink label="Volver" />`, `clave="…"`): los nombres de esos
  props son demasiado corrientes para mirarlos todos (los textos que de verdad se traducen van en `labelKey`,
  `textoKey` o `tituloKey`, que sí se miran);
- **el texto que se suma o se construye entre llaves** (`{n + " veces"}`, `{["Uno", "Dos"].join(", ")}`, un `.map` que
  devuelve texto): `texto-en-jsx` solo ve cadenas, plantillas y las ramas de `? :`, `&&` y `||`. Hoy la app no tiene
  ninguno;
- **que una función vieja ya enrevesada se enrede más**, y lo demás que no ven las reglas de Sonar («Las reglas de
  Sonar», «Lo que no ven»);
- **lo que no es nuevo en la rama**: la cobertura y la mutación miden solo lo que cambia la rama en `logica/`. Lo de
  antes, a mano, con «mutar»; `ui/` y el resto, nunca (lo cubren las pruebas de la app, y el resto no tiene lógica);
- **que un caso compruebe lo correcto**: un mutante que muere dice que algún caso nota el cambio, no que el valor
  esperado esté bien calculado. Eso sigue siendo cosa de calcularlo a mano y de la revisión.

Por eso `CLAUDE.md` mantiene que nada se sube sin verificarlo antes.

## En el ordenador

- **Comprobaciones fijas**: `node ci/comprobaciones-fijas.mjs`, desde cualquier carpeta. No necesita instalar
  nada. Mira la carpeta tal como está, también lo que aún no está en un commit, así que avisa antes de subir.
- **En el navegador**: lo de siempre (`preview_start` con `static` y abrir `validacion/index.html`). Para ejecutar
  las mismas pruebas que en GitHub, `ci/` se instala **fuera de OneDrive**: dentro, `npm ci` choca con los `.bin` de
  solo lectura (lo mismo que en `functions/`).
  ```
  # una carpeta fuera de OneDrive, con una copia de ci/
  npm ci
  npx playwright install chromium   # y webkit, para el grupo «webkit»
  RAIZ_APP=<ruta del repositorio> PUERTO_PRUEBAS=8431 npx playwright test --project navegador
  ```
  `RAIZ_APP` dice qué carpeta servir y `PUERTO_PRUEBAS` qué puerto usar. Playwright arranca siempre su propio
  servidor: si el puerto está ocupado (por ejemplo, la vista previa en el 8420), para con un error en vez de probar
  en silencio otra carpeta. Sin sesión, ninguna de las pruebas usa Firebase, así que vale cualquier puerto. En
  PowerShell, las variables se ponen antes con `$env:RAIZ_APP = "..."`.
- **La web publicada**: con la misma copia de `ci/`, `RAIZ_APP=<ruta del repositorio> npm run publicada` mira lo que haya
  publicado ahora (el clon tiene que tenerlo: `git fetch`). Solo pide páginas y archivos, como cualquier visita. Tarda unos
  15 segundos, y hasta 12 minutos si algo no coincide. Pregunta a GitHub cuál es la última publicación; sin token deja 60
  consultas por hora, de sobra. Sus casos: `node --test ci/web-publicada.test.mjs`, sin instalar nada.
- **ESLint**: con la misma copia de `ci/` fuera de OneDrive (y `npm ci`). ESLint se lanza **desde la raíz del
  repositorio**, porque con `--config` toma las rutas de la carpeta desde donde se lanza; `RAIZ_APP` le dice a la
  configuración dónde está la app (los diccionarios, el importmap, el tema):
  ```
  # desde la raíz del repositorio
  RAIZ_APP=. node <copia>/node_modules/eslint/bin/eslint.js --config <copia>/eslint.config.mjs --suppressions-location ci/eslint-suppressions.json --format <copia>/eslint-informe.mjs .
  # las pruebas de las reglas, desde la copia
  RAIZ_APP=<ruta del repositorio> node --test reglas-eslint.test.mjs
  ```
  Con `ci/` instalado en su sitio (en GitHub, o fuera de OneDrive), basta `npm run lint` y `npm run test:eslint`
  en `ci/`. Para que salga de la copia lo de la rama, copia antes los `.mjs` de `ci/` (la lista de lo viejo se lee del
  repositorio, no de la copia). Para podar la lista, la primera orden con `--prune-suppressions` al final;
  `node ci/supresiones.mjs` no necesita instalar nada.
- **Las pruebas de la app**: con la misma copia de `ci/` y los emuladores en marcha en otra terminal, con el `firebase` de
  la copia y Java 25, o con el del ordenador y el Java que pida su versión («Qué Java y qué emulador», abajo):
  ```
  # terminal 1: los emuladores de Auth y Firestore, con el firebase.json del repositorio
  firebase emulators:start --only auth,firestore --project demo-rueda-de-platos --config <ruta del repositorio>/firebase.json
  # terminal 2: desde la copia
  RAIZ_APP=<ruta del repositorio> PUERTO_PRUEBAS=8431 npx playwright test --project app
  ```
  Con `--headed` se ven las ventanas, y con `-g "prueba 3"` se lanza solo una. Con `ci/` instalado en su sitio,
  `npm run app` lo hace todo (arranca los emuladores, lanza las pruebas y los para). Cada prueba deja unos 5-10 MB de
  vídeo y traza en `test-results/`, y otro tanto en el informe: se borran después de mirarlos. Para repetirlas varias
  veces, cada ejecución con su carpeta (`--output resultados-1`, `resultados-2`...): Playwright vacía la suya al
  empezar, y una ejecución que falla perdería su detalle con la siguiente.
- **Qué Java y qué emulador**: el `firebase` de `ci/` pide Java 25, y uno de la 15 se conforma con el 21. Si el `java` del
  ordenador es anterior, el 25 se pone solo en la terminal de los emuladores, sin cambiar los ajustes de Windows. Lo que
  cuenta es el `PATH`: con otro `java` delante, `JAVA_HOME` no sirve. Cada versión descarga además su emulador de Firestore
  (unos 130 MB) en la carpeta común `~/.cache/firebase/emulators` y **borra el de la otra**: con dos versiones distintas, a la
  de `ci/` se le da una carpeta suya, y ninguna de las dos lo vuelve a descargar cada vez.
  ```
  # en PowerShell, en la terminal de los emuladores
  $env:PATH = "<carpeta del JDK 25>\bin;$env:PATH"
  $env:FIREBASE_EMULATORS_PATH = "<una carpeta aparte, fuera de OneDrive>"
  ```
- **La app con los emuladores, a mano**: con los emuladores en marcha, `localhost:8420/index.html?emulador=1`. La
  consola lo dice («FoodDraft con los emuladores de Firebase…», un `info`). La cuenta se crea como siempre; el enlace
  para verificar el correo (o recuperar la contraseña) sale en la terminal de los emuladores (no llega ningún correo) y
  vuelve a la app con `?emulador=1`. «Volver a FoodDraft» de `privacidad.html` y `terminos.html` vuelve sin él, al
  proyecto de pruebas: desde ahí, se vuelve a la pestaña de antes.
- **La cobertura de lo nuevo** sale sola al pasar «En el navegador» con la copia (arriba). Para medirla contra otra
  base, `BASE_COMPARACION=<commit>` (con el árbol vacío de git, `4b825dc642cb6eb9a060e54bf8d69288fbee4904`, todo
  `logica/` cuenta como nuevo).
- **La mutación**, con la misma copia de `ci/` (y sin nada en el 8420 que estorbe: usa un puerto libre):
  ```
  # desde la copia
  RAIZ_APP=<ruta del repositorio> node mutacion/mutar.mjs
  # lo que se pida en vez de lo nuevo, y con más navegadores a la vez
  RAIZ_APP=<ruta del repositorio> MUTAR=logica/peso.js:54-74 CONCURRENCIA=3 node mutacion/mutar.mjs
  ```
  El informe queda en `informe-mutacion/` de la copia. Para que salga de la copia lo de la rama, copia antes los
  archivos de `ci/` que hayan cambiado.
- **`functions/`**: como siempre (`npm run test:reglas` y las demás, en `functions/`, con el `firebase` instalado
  en el ordenador). `backend.md`.

## Cómo se añade una prueba

- **Un caso de cálculo o de migración**: en `validacion/tests.js`, como siempre, con el valor esperado calculado a
  mano. Lo ejecuta este flujo sin tocar nada más. Si viene de un superviviente de la mutación o de una línea sin caso,
  el siguiente push lo confirma: el mutante muere y la línea sale con caso.
- **Una regla de `CLAUDE.md` que se pueda mirar en los archivos**: si es de la estructura (rutas, registros,
  listas, versiones de caché), en `ci/comprobaciones-fijas.mjs`; si se ve leyendo el código (una llamada, un
  import, un texto), como regla de ESLint en `ci/reglas-eslint.mjs`, con sus casos en `ci/reglas-eslint.test.mjs`:
  lo que tiene que marcar y lo que no (casos parecidos que están bien). En los dos casos, con un mensaje que diga qué
  arreglar, y antes de darla por buena se prueba rompiendo a propósito lo que vigila (y deshaciéndolo): tiene que
  salir en rojo con un mensaje claro.
- **Una prueba en el navegador**: un `*.spec.mjs` en `ci/pruebas/`, con `vigilarErrores` y `esperar` de
  `ayudas.mjs`. Playwright los encuentra solos.
- **Una prueba de la app**: un `*.spec.mjs` en `ci/pruebas-app/`, que importa `test` y `expect` de `ayudas-app.mjs` (no
  de `@playwright/test`: el de las ayudas trae `aparatos`). Crea su cuenta con `crearCuentaVerificada()` (o
  `cuentaEnDosAparatos`), abre la app siempre con `APP` (o con `entrar`, que ya lo hace) y termina con `await
  aparatos.comprobarAlFinal()`. Busca las cosas como las ve una persona (por su papel y su texto en español), no por
  cómo está hecho el código. Antes de escribirla, se mira la pantalla de verdad con los emuladores
  (`localhost:8420/index.html?emulador=1`): una cuenta nueva no es la de Pablo (Entrenar se abre en el dibujo, un
  ejercicio sin historial trae 3 series...).
- **Con dos aparatos, el orden en que llegan las cosas a la nube decide lo que sale**, y la prueba va mucho más deprisa
  que una persona: entre un cambio y el siguiente pasan milisegundos, no segundos. Si lo que se prueba es que algo de B
  llegue antes que lo que A hizo sin conexión (un menú nuevo, un borrado), se espera a verlo en el emulador
  (`leerClave`) antes de devolverle la conexión a A. Si no, lo de A puede llegar primero, y la prueba mira otro caso,
  que también está bien pero no es el suyo (la prueba 5 de S2b daba así lo tachado por aplicado, sin el aviso, y la del
  recuento de S4 pasaba aunque el recuento se comiera el descuento).
- **Lo que depende del día también se cuida, no solo la medianoche**: una cuenta nueva tiene días de pesarse (lunes,
  miércoles y viernes), y esos días «Registro de peso» se abre con el aviso «Hoy toca pesarte» encima de todo; el menú
  enseña el día de hoy, y las cuentas de la semana del entreno empiezan el día que dicen sus ajustes. Una prueba que solo
  se ha visto pasar un martes puede quedarse parada otro día (la de las pesadas, 5 minutos, tres días de cada siete): si
  la pantalla cambia según el día, la prueba hace lo que haría una persona ese día (cerrar el aviso) y lo dice en un
  comentario.
- **Desde 15b-3b, cada subtarea que cambie la app trae sus pruebas** en la misma rama, y la revisión independiente las
  revisa con el código. Lo que no se pueda pasar a código se sigue escribiendo en la guía de Pablo, con su porqué; su
  prueba a mano se queda en una prueba de humo de unos 10 minutos con el Firebase de pruebas (que abre, que se ve bien,
  una acción con dos ventanas) y una vuelta por el móvil cuando cambie algo que se ve.

## Versiones

`ci/package.json` lleva versiones exactas (y el `package-lock.json`), para que una versión nueva de una herramienta
no cambie el resultado de un día para otro. Se suben a mano, de una en una, con su ejecución en verde en una rama.
Las acciones de GitHub (`actions/checkout`…) van por su versión mayor (`@v7`): son de GitHub y dentro de una
mayor no cambian nada que se use aquí.

`firebase-tools` arrastra dos cosas al subir: la versión mínima de Java de los emuladores (`java-version`, en los dos trabajos
de `calidad.yml` que los usan) y la del emulador de Firestore, que se descarga otra vez.

Las librerías de `ci/` tienen avisos de seguridad conocidos. Los vigilan las alertas de Dependabot
(`backend.md`, «Dependencias al día»); GitHub cierra solo, sin avisar, las de ciertos tipos en herramientas de
desarrollo (colgarse o gastar memoria), aunque sean altas, y `npm audit` en `ci/` las enseña todas. Los traen las
herramientas: Stryker (`qs`, por `typed-rest-client`, y `minimatch`), ESLint y `eslint-plugin-sonarjs` (`minimatch`) y
`firebase-tools` (`glob` y `minimatch`, por `archiver` y `exegesis`).

Se dejan a propósito: todo `ci/` corre solo en la máquina de GitHub o en el ordenador, con entradas propias (ni
datos de usuarios ni nada que llegue de fuera), y nada de `ci/` se publica. Se revisan al subir de versión cada
herramienta.

`eslint-plugin-sonarjs` es LGPL-3.0: se puede usar como herramienta sin que afecte a la licencia de FoodDraft, porque ni
se publica ni se copia nada suyo en la app. Al subirlo de versión, una regla puede ver más cosas que antes: si salen
hallazgos en código viejo, se miran, y si no son fallos la lista tendría que crecer, que es justo lo que
`supresiones.mjs` no deja. Se decide entonces, con Pablo.

**Qué corre prisa**: un fallo en `ci/` o en las herramientas de prueba de `functions/`, no (salvo el de
`firebase`, que puede ser también el de la app: `backend.md`); uno en lo que se despliega, sí. Una librería
**maliciosa**, siempre y en cualquier sitio: hace daño con solo instalarse, y en el ordenador están las sesiones
de `firebase` y de `gh`. No se instala nada más, se quita y se cambian las claves del ordenador donde haya estado.

## Lo que viene

Con la cobertura y la mutación de lo nuevo (15b-4) está todo el punto 15b del plan. Las guías de R4 están pasadas a
código (15b-3b), salvo lo que dice «Lo que no se comprueba», con su porqué; las pruebas nuevas llegan con cada subtarea
(«Cómo se añade una prueba»), y lo que la cobertura y la mutación digan de ellas lo mira su revisión. Pendiente: poner
un mínimo a la mutación cuando se conozca el nivel normal (D5).
