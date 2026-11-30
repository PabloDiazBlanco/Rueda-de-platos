# Pruebas automáticas: GitHub Actions y `ci/`

Léelo antes de tocar `ci/` o `.github/workflows/`, y cuando una ejecución salga en rojo. Las reglas generales
(cómo se verifica a mano, cómo se despliega) están en el `CLAUDE.md` de la raíz.

## Qué es y por qué

Un push a `main` llega a todos los usuarios en minutos. Hasta ahora, lo único que lo frenaba era haber pasado
`validacion/` a mano y la prueba de Pablo. Ahora, en cada push a cualquier rama, GitHub comprueba solo lo
mismo que se comprobaba a mano. **La web solo se publica desde `main` y solo con todo en verde.**

No sustituye la revisión independiente ni una prueba corta con el Firebase real y el móvil: el código solo ve lo
que se le pide mirar.

## Dónde está cada cosa

```
.github/workflows/calidad.yml   el flujo: qué se ejecuta en cada push y la publicación en Pages
ci/package.json                 proyecto Node aparte (como functions/), con versiones fijas: Playwright y firebase-tools
ci/package-lock.json
ci/comprobaciones-fijas.mjs     las comprobaciones sin navegador (solo Node y git, sin dependencias)
ci/playwright.config.mjs        Playwright: Chromium, el servidor de Python en el 8420, informe y trazas
ci/pruebas/validacion.spec.mjs  validacion/ sin pantalla
```

- **La app nunca importa nada de `ci/` ni al revés**, como con `functions/`. `ci/` y `.github/` no se publican.
- Lo que deja Playwright al ejecutarse (`ci/test-results/`, `ci/playwright-report/`) está en `.gitignore`.

## Qué se comprueba en cada push

Cuatro trabajos en paralelo (se ven en la pestaña **Actions** de GitHub, en la ejecución «Calidad» de cada push):

1. **Comprobaciones fijas** (`node ci/comprobaciones-fijas.mjs`, unos segundos):
   - **Rutas con sus mayúsculas exactas**, letra a letra contra lo que hay en disco: las de los importmaps de las
     cuatro páginas (`index.html`, `validacion/index.html`, `privacidad.html`, `terminos.html`), sus `src` y
     `href`, `FILES_TO_CACHE` de `sw.js`, `ui/archivos.json` y todos los imports relativos. Windows no distingue
     `Modal.jsx` de `modal.jsx` y GitHub Pages sí: sin esto, el fallo solo se veía en la app real.
   - **Cada nombre corto está en el importmap de la página que carga el archivo.** El script sigue, página a página,
     todo lo que carga cada una (sus scripts, los imports y, a través de `cargador-ui.js`, `app.jsx` y la interfaz).
     Por ejemplo, `logica/i18n.js` también lo cargan las páginas legales: si importara otro módulo, tendría que
     estar también en sus importmaps. Esto cubre `auth-bootstrap.jsx` y las páginas legales, que `validacion/` no
     carga. Los `import()` con una variable (el de `cargador-ui.js`) no se pueden mirar sin ejecutar: los cubre
     `validacion/`.
   - **Cada módulo de `logica/`, registrado en sus tres sitios**: los dos importmaps (`./logica/x.js` y
     `../logica/x.js`) y `FILES_TO_CACHE`.
   - **Todo `.js`/`.jsx` de `ui/` está en `ui/archivos.json`**, sin repetidos.
   - **`CACHE_NAME` sube si se añade un archivo que guarda el service worker** (de `FILES_TO_CACHE` o de
     `ui/archivos.json`). En una rama, se compara con el punto donde sale de `main`; en un push a `main`, con lo
     que había antes del push. Basta con que sea distinto: «una vez por push que añada archivos».
2. **`validacion/` en el navegador** (Playwright con Chromium, sin pantalla, menos de un minuto): sirve el repositorio
   con `python3 -m http.server` en Linux (que distingue mayúsculas, como Pages), abre `validacion/index.html` y espera
   al contador. Falla si no carga, si no dice «X / X» con los dos números iguales, o si la consola tiene algún
   error o una excepción sin capturar. Los avisos (el de Babel incluido) no cuentan. No hace falta desregistrar el
   service worker: cada ejecución abre un navegador nuevo y `validacion/` no lo registra.
3. **Pruebas de `functions/`**: `npm run test:reglas`, `test:avisos` y `test:premium`, con el emulador de Firestore
   y el proyecto `demo-rueda-de-platos` (sin claves y sin hablar nunca con la nube). Se ejecutan las tres aunque
   falle una, para ver todos los fallos de una vez. `firebase` es el de `ci/` (versión fija) y Java, el 21.
4. **Construir la web**: la misma compilación que hacía GitHub con «Deploy from a branch» (Jekyll, con los
   complementos de GitHub Pages), sin `ci/` ni `.github/`. Se publica exactamente lo mismo que antes, también los
   `.md` convertidos a `.html`. En una rama también corre (sin publicar), para que un fallo de la compilación se vea
   antes de llegar a `main`.

Después, solo en `main`, **Publicar en GitHub Pages**. Espera a los cuatro anteriores y no corre si alguno falla:
la app real se queda como estaba. Dos pushes seguidos a una rama: el segundo cancela el primero; en `main` no se
cancela nada.

## Publicar

- **En GitHub, Settings → Pages → Source está en «GitHub Actions»**: Pages publica lo que manda este flujo y ya no
  compila él solo cada push a `main`. Si estuviera en «Deploy from a branch», cualquier push a `main` se publicaría
  sin esperar a las pruebas.
- **Salida de emergencia**: si Actions se rompe y urge publicar, se vuelve a poner «Deploy from a branch» (rama
  `main`, carpeta `/`) y Pages vuelve a publicar cada push como antes, sin pruebas. Cuando Actions vuelva, se
  deja otra vez en «GitHub Actions».
- **Volver a publicar sin push** (por ejemplo, tras cambiar ese ajuste): Actions → Calidad → «Run workflow» sobre
  `main`, o «Re-run all jobs» en la última ejecución de `main`.
- El entorno `github-pages` de GitHub solo admite publicar desde `main` (Settings → Environments).

## Ramas en GitHub

Cada subtarea sube **su rama** (nunca `main`) para que todo esto corra ahí sin llegar a nadie. A `main` solo llega
lo que tiene el «sí» de Pablo. El repositorio es público, así que las ramas también; las fusionadas se borran del
remoto (`git push origin --delete <rama>`).

## Cómo leer un fallo

1. En **Actions**, la ejecución en rojo; dentro, el trabajo en rojo.
2. **El resumen** de la ejecución ya dice mucho sin abrir nada: las comprobaciones fijas escriben allí cada error
   con su archivo, y `validacion/`, el contador, los casos que fallan con su diferencia y los errores de consola.
3. En el registro del paso en rojo, lo mismo con más detalle:
   - **Comprobaciones fijas**: una línea `ERROR archivo: qué pasa` por fallo (si es de mayúsculas, dice cómo se
     llama de verdad el archivo).
   - **`validacion/`**: «N / M casos superados», cada caso que falla con su grupo, su nombre y lo esperado frente a
     lo obtenido, y cada error de consola con su archivo. Un 404 sale con su dirección (casi siempre, unas
     mayúsculas). Si no llega a cargar, el mensaje de «No se pudo cargar app.jsx».
   - **`functions/`**: la salida de `node --test` de la prueba que falla.
4. Para ver qué pasó en el navegador: el artefacto **informe-validacion** de la ejecución (14 días) trae el informe
   de Playwright con una captura y la **traza** (`npx playwright show-trace trace.zip`, o arrastrarla a
   `trace.playwright.dev`), que deja ver la página paso a paso.
5. Un fallo de un CDN (esm.sh, unpkg) o de una descarga sale como error de red y no tiene que ver con el cambio:
   se vuelve a lanzar («Re-run failed jobs»). Si se repite, ya no es casualidad.

Como siempre (`CLAUDE.md`): si un caso de `validacion/` falla, se arregla el código, nunca el valor esperado.

## En el ordenador

- **Comprobaciones fijas**: `node ci/comprobaciones-fijas.mjs`, desde cualquier carpeta. No necesita instalar
  nada. Mira la carpeta tal como está, también lo que aún no está en un commit, así que avisa antes de subir.
- **`validacion/`**: lo de siempre (`preview_start` con `static` y abrir `validacion/index.html`). Para ejecutar
  la misma prueba que en GitHub, ci/ se instala **fuera de OneDrive**: dentro, `npm ci` choca con los `.bin` de solo
  lectura (lo mismo que en `functions/`).
  ```
  # una carpeta fuera de OneDrive, con una copia de ci/
  npm ci
  npx playwright install chromium
  RAIZ_APP=<ruta del repositorio> PUERTO_PRUEBAS=8431 npx playwright test
  ```
  `RAIZ_APP` dice qué carpeta servir y `PUERTO_PRUEBAS` evita chocar con la vista previa del 8420 (si hay ya un
  servidor en ese puerto, se usa ese). `validacion/` no usa Firebase, así que vale cualquier puerto. En PowerShell,
  las variables se ponen antes con `$env:RAIZ_APP = "..."`.
- **`functions/`**: como siempre (`npm run test:reglas` y las demás, en `functions/`, con el `firebase` instalado
  en el ordenador). `backend.md`.

## Cómo se añade una prueba

- **Un caso de cálculo o de migración**: en `validacion/tests.js`, como siempre, con el valor esperado calculado a
  mano. Lo ejecuta este flujo sin tocar nada más.
- **Una regla de `CLAUDE.md` que se pueda mirar en los archivos**: en `ci/comprobaciones-fijas.mjs`, con un
  mensaje que diga qué arreglar. Antes de darla por buena, se prueba rompiendo a propósito lo que vigila (y
  deshaciéndolo): tiene que salir en rojo con un mensaje claro.
- **Una prueba en el navegador**: un `*.spec.mjs` en `ci/pruebas/`. Playwright los encuentra solos.

## Versiones

`ci/package.json` lleva versiones exactas (y el `package-lock.json`), para que una versión nueva de una herramienta
no cambie el resultado de un día para otro. Se suben a mano, de una en una, con su ejecución en verde en una rama.
Las acciones de GitHub (`actions/checkout`…) van por su versión mayor (`@v7`): son de GitHub y dentro de una
mayor no cambian nada que se use aquí.

## Lo que viene

Este documento lo amplía cada subfase del punto 15b del plan: ESLint con las reglas de `CLAUDE.md` (15b-2), las
pruebas de la app con dos ventanas y sin conexión contra los emuladores (15b-3), y la cobertura y la mutación sobre
lo nuevo (15b-4).
