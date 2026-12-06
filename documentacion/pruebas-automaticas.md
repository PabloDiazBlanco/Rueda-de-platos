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
ci/package.json                 proyecto Node aparte (como functions/), con versiones fijas: Playwright, firebase-tools
                                y ESLint (con @eslint/js, eslint-plugin-react-hooks y globals)
ci/package-lock.json
ci/comprobaciones-fijas.mjs     las comprobaciones sin navegador (solo Node y git, sin dependencias)
ci/playwright.config.mjs        Playwright: Chromium, el servidor de Python, de una prueba en una, informe y trazas
ci/pruebas/validacion.spec.mjs  validacion/ sin pantalla
ci/pruebas/arranque.spec.mjs    index.html, privacidad.html y terminos.html arrancan sin errores
ci/pruebas/ayudas.mjs           lo común: vigilar la consola, esperar sin colgarse, escribir en el resumen
ci/eslint.config.mjs            ESLint: qué reglas van con qué archivos, y las excepciones con su porqué
ci/reglas-eslint.mjs            las reglas propias: las de CLAUDE.md que se pueden mirar leyendo el código
ci/reglas-eslint.test.mjs       sus pruebas (lo que tienen que marcar y lo que no) y las de la configuración
ci/eslint-informe.mjs           cómo enseña ESLint lo que encuentra: consola, anotaciones y resumen de GitHub
```

- **La app nunca importa nada de `ci/` ni al revés**, como con `functions/`. `ci/` y `.github/` no se publican.
- Lo que deja Playwright al ejecutarse (`ci/test-results/`, `ci/playwright-report/`) está en `.gitignore`.

## Qué se comprueba en cada push

Cinco trabajos en paralelo (se ven en la pestaña **Actions** de GitHub, en la ejecución «Calidad» de cada push).
Los cuatro primeros son de 15b-1; ESLint, el quinto, de 15b-2 y tiene su apartado propio («ESLint», abajo):

1. **Comprobaciones fijas** (`node ci/comprobaciones-fijas.mjs`, unos segundos):
   - **Rutas con sus mayúsculas exactas**, letra a letra contra lo que hay en disco y contra lo que guarda git: las de
     los importmaps de las cuatro páginas (`index.html`, `validacion/index.html`, `privacidad.html`,
     `terminos.html`), sus `src` y `href`, `manifest.json`, `FILES_TO_CACHE` de `sw.js`, `ui/archivos.json` y todos
     los imports relativos. Windows no distingue `Modal.jsx` de `modal.jsx` y GitHub Pages sí: sin esto, el fallo
     solo se veía en la app real. Lo de git es por Windows: si se cambia solo una mayúscula en el Explorador, git
     sigue guardando el nombre viejo (se hace con `git mv`).
   - **Cada nombre corto está en el importmap de la página que carga el archivo.** El script sigue, página a página,
     todo lo que carga cada una (sus scripts, los imports y, a través de `cargador-ui.js`, `app.jsx` y la interfaz).
     Por ejemplo, `logica/i18n.js` también lo cargan las páginas legales: si importara otro módulo, tendría que
     estar también en sus importmaps. Esto cubre `auth-bootstrap.jsx` y las páginas legales, que `validacion/` no
     carga. Los `import()` con una variable (el de `cargador-ui.js`) no se pueden mirar sin ejecutar: los cubre
     `validacion/`. Y si el recorrido de una página no llega a sus archivos clave (`auth-bootstrap.jsx`, `app.jsx`…),
     es un error: o la página ya no los carga, o el script no ha sabido leer algún import.
   - **Cada módulo de `logica/`, registrado en sus tres sitios**: los dos importmaps (`./logica/x.js` y
     `../logica/x.js`) y `FILES_TO_CACHE`.
   - **Todo `.js`/`.jsx` de `ui/` está en `ui/archivos.json`**, sin repetidos.
   - **Las librerías, las mismas en todas partes**: lo que comparten los dos importmaps apunta a lo mismo, Babel es
     el mismo (dirección e `integrity`) en `index.html` y `validacion/index.html`, y Firebase va en una sola versión
     (importmap y `importScripts` de `sw.js`). Así `validacion/` prueba lo mismo que se publica.
   - **`sw.js` es JavaScript válido** (`node --check`). Nada más lo carga en las pruebas, y la página que lo registra
     se traga el fallo: con un error así, la app deja de actualizarse sola para quien la tiene instalada.
   - **`CACHE_NAME` sube si se añade un archivo que guarda el service worker** (de `FILES_TO_CACHE` o de
     `ui/archivos.json`), y **`CACHE_CDN`, si deja de usarse alguna dirección de los CDN** (otra versión de una
     librería: si no, las copias viejas se quedan en cada aparato; añadir una librería sin quitar nada no lo pide,
     porque no hay nada que podar y subirlo vacía la caché). Se compara con una base:
     - en una rama, el punto donde sale de `main`;
     - en `main`, **lo que está publicado ahora** en Pages (la última publicación correcta del entorno
       `github-pages`), no el push anterior: si un push se quedó en rojo y otro lo tapa, el archivo nuevo sigue
       contando como nuevo. Si en `main` no se sabe qué está publicado, es un error: no se publica a ciegas.
     Basta con que sea distinto: «una vez por push que añada archivos».
2. **En el navegador** (Playwright con Chromium, sin pantalla, de una prueba en una, menos de un minuto): sirve el
   repositorio con `python3 -m http.server` en Linux (que distingue mayúsculas, como Pages).
   - **`validacion/`**: espera al contador. Falla si no carga, si no dice «X / X» con los dos números iguales, o si la
     consola tiene algún error, una excepción sin capturar o un archivo con 4xx/5xx. Los avisos (el de Babel
     incluido) no cuentan. Si hay una excepción y la página lleva 5 segundos sin pintar casos nuevos (un error de
     sintaxis en `logica/` la deja en «Cargando…»), corta ahí, con la excepción en el informe; si la excepción no
     la para, espera al contador.
   - **El arranque**: abre `index.html` como alguien sin sesión y espera a que la pantalla de bienvenida sustituya al
     marcador de arranque; abre `privacidad.html` y `terminos.html` y espera a sus textos. Las tres, con la consola
     sin errores. Sin sesión, la app no lee ni escribe nada en Firebase. Así sale un error de sintaxis en
     `auth-bootstrap.jsx` o un import de algo que no existe, que dejarían la app en blanco para todos.
   - No hace falta desregistrar el service worker: cada prueba abre un navegador nuevo, sin nada guardado.
3. **Pruebas de `functions/`**: `npm run test:reglas`, `test:avisos` y `test:premium`, con el emulador de Firestore
   y el proyecto `demo-rueda-de-platos` (sin claves y sin hablar nunca con la nube). Se ejecutan las tres aunque
   falle una, para ver todos los fallos de una vez (salvo si falla la instalación). `firebase` es el de `ci/`
   (versión fija) y Java, el 21.
4. **Construir la web**: la misma compilación que hacía GitHub con «Deploy from a branch» (Jekyll, con los
   complementos de GitHub Pages), sin `ci/` ni `.github/`. Se publica exactamente lo mismo que antes, también los
   `.md` convertidos a `.html`. Después mira que **cada archivo de la app llega a la web compilada tal cual**, byte a
   byte: Jekyll deja fuera lo que empieza por `_` o `.` y cambia lo que empieza por `---`. En una rama también corre
   (sin publicar), para que un fallo se vea antes de llegar a `main`.
5. **ESLint** (unos segundos): primero las pruebas de las reglas propias (`npm run test:eslint`) y después ESLint
   sobre todo el repositorio (`npm run lint`). Corren las dos aunque falle la primera. Lo que mira, abajo.

Después, solo en `main`:
- **¿Sigue siendo lo último de main?** Espera a los cinco y no corre si alguno falla. Comprueba que el commit de
  esta ejecución sigue siendo la punta de `main`. Si no lo es (una ejecución vieja que se vuelve a lanzar, o una que
  esperaba mientras llegaba otro push), no se publica, y lo dice con un aviso: publicar un commit anterior encima
  del nuevo sería un «volver atrás», que `CLAUDE.md` no permite.
- **Publicar en GitHub Pages**, solo si lo anterior dice que sí. Si algo falla, la app real se queda como estaba.
  Al volver a lanzar solo este trabajo, GitHub no repite el anterior (reutiliza su «sí»), así que en un segundo
  intento lo vuelve a comprobar su primer paso, y si `main` ya va por otro commit, falla en vez de publicar.

Dos pushes seguidos a una rama: el segundo cancela el primero. En `main` nunca se cancela la ejecución en marcha; si
mientras tanto llegan varios pushes, GitHub deja en espera solo el último y cancela los de en medio sin correrlos (el
último los lleva dentro, y se compara con lo publicado).

## ESLint

Lee el código **sin ejecutarlo** y señala lo que casi seguro es un fallo. Así ve también lo que ninguna prueba
recorre (un botón que casi nadie pulsa, un caso raro). **Los errores ponen la ejecución en rojo** (y en `main` no se
publica); **los avisos solo se enseñan** en el resumen. Solo hay reglas que encuentran fallos, no gustos: sin
formateador (Prettier) y sin reglas de estilo.

Mira todo el JavaScript del repositorio, cada parte con lo suyo: la app y `validacion/` (navegador, módulos, JSX),
`sw.js` (service worker, con el `firebase` de `importScripts`), `functions/` (Node, CommonJS) y `ci/` (Node). Fuera
quedan `local/`, `.claude/` y lo que generan las herramientas.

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
| `clave-i18n` | Cada `t(idioma, "clave")` existe en los cinco diccionarios de `logica/i18n.js`. Con una plantilla o una suma (`` `feedback.${k}.asunto` ``), que alguna clave encaje (lo variable puede ir vacío) y que las que encajan estén en los cinco. También las claves que se escriben para pasarlas a `t()` más tarde en `labelKey`, `textoKey` y `tituloKey`, como propiedad de un objeto o como prop de un componente. Y `t("clave")` sin el idioma es un error | la app |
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
variables). La lista y el porqué de cada uno, en `eslint.config.mjs`. `ui/despensa/tema.js` y
`ui/entreno/gimnasio-tema.js` son de colores, como Shell: los dibujos leen de ellos.

**Excepciones en el código**: una línea que hace a propósito lo que una regla prohíbe lleva
`// eslint-disable-next-line <regla> -- <por qué>`, siempre con el porqué. Si la regla deja de marcar esa línea, el
comentario sobra y ESLint lo marca como error, para que no se acumulen excepciones viejas. Las que hay:
- `exhaustive-deps`, en cada efecto o `useMemo` que deja algo fuera a propósito (casi siempre: «solo al montar», o lo que
  falta sale de otra cosa que ya está en la lista, o se lee de un `ref`);
- `new Function` en `cargador-ui.js` (ejecuta lo que Babel acaba de transformar), la expresión regular de caracteres de
  control de `logica/xlsx.js` (quitarlos es lo que busca) y el bucle de `sesionDeEnvio` de `logica/sincro-motor.js`
  (`vivo` lo cambia `cerrar()` durante el `await`, y ESLint no lo ve);
- tres colores: `COLOR_HEX` de las gráficas (se mezclan con números), el tono calculado de la calidad del sueño y el velo
  del menú lateral.

**Hoy no hay ningún aviso**, así que cualquiera que salga es nuevo. Se mira cada uno: si es un fallo, se arregla; si
es a propósito, se deja con su excepción y su porqué.

## Publicar

- **En GitHub, Settings → Pages → Source está en «GitHub Actions»**: Pages publica lo que manda este flujo y ya no
  compila él solo cada push a `main`. Si estuviera en «Deploy from a branch», cualquier push a `main` se publicaría
  sin esperar a las pruebas.
- **Pasar de un modo al otro**, en este orden: primero el ajuste y después el push. Si el push llegó antes,
  «Run workflow» sobre `main` cuando el ajuste ya esté puesto.
- **Salida de emergencia**: si Actions se rompe y urge publicar, se vuelve a poner «Deploy from a branch» (rama
  `main`, carpeta `/`) y Pages vuelve a publicar cada push como antes, sin pruebas. Cuando Actions vuelva, se
  deja otra vez en «GitHub Actions».
- **Volver a publicar sin push**: Actions → Calidad → **«Run workflow» sobre `main`**, que siempre coge lo último de
  `main`. Volver a lanzar una ejecución vieja de `main` no publica nada si `main` ya va por otro commit (conserva su
  commit; lo comprueban «¿Sigue siendo lo último de main?» y, si se vuelve a lanzar solo «Publicar», su primer paso,
  que entonces falla con el motivo).
- **Tras un push forzado a `main`** (solo con permiso expreso de Pablo), lo publicado ya no está en ninguna rama: el
  flujo lo trae por su identificador para poder comparar. Si ni así se pudiera, cada push a `main` saldría en rojo
  («no está en este clon»); la salida es la de emergencia: «Deploy from a branch» una vez (crea una publicación
  nueva) y otra vez «GitHub Actions».
- El entorno `github-pages` de GitHub solo admite publicar desde `main` (Settings → Environments).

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
   - **Construir la web**: qué archivo de la app no llega igual a la web compilada.
   - **ESLint**: `archivo:línea:columna  error  mensaje  (regla)`, agrupado por archivo. Cada mensaje de las reglas
     propias dice qué hacer. En GitHub, cada error sale además como anotación en la página de la ejecución (GitHub
     enseña las 10 primeras de cada paso), y el resumen trae los errores uno a uno y los avisos contados por regla,
     con la lista entera desplegable. Si falla «Las reglas propias, con sus casos», lo que está mal es una regla (o su
     prueba), no la app. Si sale «ci/eslint.config.mjs no ha podido cargar…», es que `logica/i18n.js` o
     `ui/estilos.js` ya no se pueden cargar en Node (un import por nombre corto, algo del navegador al cargarse): la
     configuración los necesita así, para leer los diccionarios y las fuentes.
4. Para ver qué pasó en el navegador: el artefacto **informe-navegador** de la ejecución (14 días) trae el informe
   de Playwright con una captura y la **traza** (`npx playwright show-trace trace.zip`, o arrastrarla a
   `trace.playwright.dev`), que deja ver la página paso a paso.
5. Un fallo de un CDN (esm.sh, unpkg) o de una descarga sale como error de red y no tiene que ver con el cambio:
   se vuelve a lanzar con «Re-run failed jobs». En `main` también se puede: si mientras tanto llegó otro push, no
   publica (y lo dice; si lo que se vuelve a lanzar es «Publicar», falla con el motivo). Si el fallo se repite, ya
   no es casualidad.

Como siempre (`CLAUDE.md`): si un caso de `validacion/` falla, se arregla el código, nunca el valor esperado.

## Lo que no se comprueba

Que todo esté en verde no quiere decir que la app funcione. Hoy no se prueba:
- **la app con sesión**: entrar, las pantallas, guardar y leer de Firebase, dos aparatos, sin conexión. Lo que
  `validacion/` no cubre de la interfaz sigue siendo la prueba de Pablo; las pruebas con los emuladores llegan con
  15b-3;
- **el Firebase real y el móvil** (App Check, latencia, iPhone, la app instalada);
- **el service worker funcionando** (instalar, abrir sin conexión): solo su sintaxis y sus listas;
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
- **cobertura y mutación**: 15b-4.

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
  npx playwright install chromium
  RAIZ_APP=<ruta del repositorio> PUERTO_PRUEBAS=8431 npx playwright test
  ```
  `RAIZ_APP` dice qué carpeta servir y `PUERTO_PRUEBAS` qué puerto usar. Playwright arranca siempre su propio
  servidor: si el puerto está ocupado (por ejemplo, la vista previa en el 8420), para con un error en vez de probar
  en silencio otra carpeta. Sin sesión, ninguna de las pruebas usa Firebase, así que vale cualquier puerto. En
  PowerShell, las variables se ponen antes con `$env:RAIZ_APP = "..."`.
- **ESLint**: con la misma copia de `ci/` fuera de OneDrive (y `npm ci`). ESLint se lanza **desde la raíz del
  repositorio**, porque con `--config` toma las rutas de la carpeta desde donde se lanza; `RAIZ_APP` le dice a la
  configuración dónde está la app (los diccionarios, el importmap, el tema):
  ```
  # desde la raíz del repositorio
  RAIZ_APP=. node <copia>/node_modules/eslint/bin/eslint.js --config <copia>/eslint.config.mjs --format <copia>/eslint-informe.mjs .
  # las pruebas de las reglas, desde la copia
  RAIZ_APP=<ruta del repositorio> node --test reglas-eslint.test.mjs
  ```
  Con `ci/` instalado en su sitio (en GitHub, o fuera de OneDrive), basta `npm run lint` y `npm run test:eslint`
  en `ci/`. Para que salga de la copia lo de la rama, copia antes los cuatro archivos de ESLint de `ci/`.
- **`functions/`**: como siempre (`npm run test:reglas` y las demás, en `functions/`, con el `firebase` instalado
  en el ordenador). `backend.md`.

## Cómo se añade una prueba

- **Un caso de cálculo o de migración**: en `validacion/tests.js`, como siempre, con el valor esperado calculado a
  mano. Lo ejecuta este flujo sin tocar nada más.
- **Una regla de `CLAUDE.md` que se pueda mirar en los archivos**: si es de la estructura (rutas, registros,
  listas, versiones de caché), en `ci/comprobaciones-fijas.mjs`; si se ve leyendo el código (una llamada, un
  import, un texto), como regla de ESLint en `ci/reglas-eslint.mjs`, con sus casos en `ci/reglas-eslint.test.mjs`:
  lo que tiene que marcar y lo que no (casos parecidos que están bien). En los dos casos, con un mensaje que diga qué
  arreglar, y antes de darla por buena se prueba rompiendo a propósito lo que vigila (y deshaciéndolo): tiene que
  salir en rojo con un mensaje claro.
- **Una prueba en el navegador**: un `*.spec.mjs` en `ci/pruebas/`, con `vigilarErrores` y `esperar` de
  `ayudas.mjs`. Playwright los encuentra solos.

## Versiones

`ci/package.json` lleva versiones exactas (y el `package-lock.json`), para que una versión nueva de una herramienta
no cambie el resultado de un día para otro. Se suben a mano, de una en una, con su ejecución en verde en una rama.
Las acciones de GitHub (`actions/checkout`…) van por su versión mayor (`@v7`): son de GitHub y dentro de una
mayor no cambian nada que se use aquí.

## Lo que viene

Este documento lo amplía cada subfase del punto 15b del plan: las pruebas de la app con dos ventanas y sin conexión
contra los emuladores (15b-3), y la cobertura y la mutación sobre lo nuevo (15b-4).
