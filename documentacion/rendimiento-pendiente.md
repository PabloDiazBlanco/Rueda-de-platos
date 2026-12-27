# Rendimiento: lo que queda por mejorar

Léelo antes de tocar el arranque (`index.html`, `auth-bootstrap.jsx`, `cargador-ui.js`, `sw.js`), el
tamaño de `ui/comun/mapa-trazados.js`, o si alguien dice que la app «tarda en
encenderse». Es una lista de **ideas documentadas, no aplicadas**: ninguna está hecha. Lo que ya se ha hecho
y cómo funciona está en `arquitectura.md` (arranque, `cargador-ui.js`, service worker). El análisis completo
con todas las cifras (que no está en el repositorio) es `local/diagnostico-2026-10/04-rendimiento.md`.

## Regla de oro: medir antes de tocar

Todas las cifras de abajo se midieron **en un ordenador de escritorio** (Chrome, 8 núcleos, CPU libre). No se
ha medido en un móvil, que es donde más se nota (CPU varias veces más lenta, red peor) y donde más usuarios
van a estar. Antes de empezar cualquiera de estas mejoras:

1. Medir en un móvil real, con datos móviles: apertura **en frío** (la primera vez, o tras actualizar el
   código) y **en caliente**, y qué tarda hasta que se ve el menú.
2. Con eso, atacar lo que de verdad pese. Sin medir se puede arreglar lo que no era.

Los tiempos de la app en un móvil de gama media pueden ser varias veces los del escritorio. Con la CPU
ocupada, la transformación con Babel llegó a pasar de 6 s en el escritorio.

## Lo que ya está hecho (para no repetirlo)

| Mejora | Efecto medido (escritorio) |
|---|---|
| Caché del código ya transformado en IndexedDB (`cargador-ui.js`) | Arranque en caliente: de ~1,2 s de Babel a ~0,2 s |
| Carga inicial de Firestore en paralelo (`useCargaInicial`, y dentro de menús y entreno) | De ~11 idas y vueltas en serie a una sola antes de pintar: de ~840 ms a ~125 ms con 80 ms por lectura |
| Babel fijado (`7.29.11`) y marcador en `#root` | El HTML se pinta antes (de 29-67 ms a 13-15 ms hasta poder interactuar) y no hay redirección bloqueante |
| Babel solo si hay algo que transformar: `auth-bootstrap.jsx` también pasa por `cargador-ui.js` y su caché | Reabrir en un móvil simulado (80 ms, 12 Mb/s): de ~2,8 a ~2 s con el procesador ×2, de ~5,8 a ~3,2 s con ×4 y de ~6,9 a ~5 s con ×4 y mala red. Tras cambiar un archivo sigue haciendo falta |
| La interfaz se publica ya traducida (`codigo-traducido.json`) | La primera vez en un móvil simulado: de ~14 a ~4 s con el procesador ×2, de ~36 a ~6 s con ×4 y de ~32 a ~16 s con ×4 y mala red. Tras una publicación en la que cambian 25 archivos, de ~10 a ~5,6 s (×4). Con 8 o menos, lo mismo que antes |
| El service worker pide con `no-cache` (revalida; los archivos sin cambios vuelven como 304) | Ya no se descargan enteros ~140 archivos propios en cada apertura |
| Los textos, un archivo por idioma (`arquitectura.md`, «Los textos») | Antes de la primera pantalla se bajan ~50 KB de textos en español (~97 KB en otro idioma) en vez de ~236 KB. En tiempo, sin medir |
| Las librerías, copiadas en `librerias/`, y el service worker las sirve del aparato sin preguntar | La app arranca sin conexión y no depende de otras webs. Abrir por segunda vez: de 378 a 295 ms. La primera vez se baja lo mismo (~1,3 MB) |

## Pendiente, de más a menos recomendable

Cada punto: qué es, ahorro estimado, riesgo y esfuerzo (S pequeño, M mediano).

### 1. Trazados del mapa corporal bajo demanda · ahorro pequeño-medio · riesgo bajo · esfuerzo S-M
`ui/comun/mapa-trazados.js` (131 KB, ~57 KB por la red) se descarga y se evalúa en cada arranque, y solo se
usa al pintar un mapa (Progreso, ficha de ejercicio, rutinas, resumen del entreno), nunca en el menú de
arranque. Idea: moverlo a `logica/mapa-trazados.js` **sin cambiar su contenido ni su aviso MIT**, cargarlo con
`import()` desde `logica/mapa-corporal.js` y que `MapaCorporal` pinte un hueco del mismo tamaño hasta tenerlo.
- Hay que registrarlo en los importmaps (`index.html` y `validacion/index.html`), en `FILES_TO_CACHE`, quitarlo
  de `ui/archivos.json`, subir `CACHE_NAME`, y revisar que los textos de licencia (`licencias.jsx`, `LICENSE`,
  `terminos.propiedadTexto`, `mapa-corporal.md`) no citen la ruta antigua.
- No sirve un `import()` relativo desde un archivo de `ui/`: corre dentro de `new Function` y se resolvería
  contra otro sitio. Con nombre corto del importmap sí.

### 2. Preparar la interfaz sin esperar a que Auth resuelva la sesión · ahorro medio · riesgo bajo-medio · S-M
Hoy `loadMainApp()` espera a `onAuthStateChanged`, y dentro, a `migrateLocalDataIfNeeded`. Ningún archivo de
`ui/` lee `window.storage` ni `window.cuentaId` al cargarse (solo dentro de funciones), así que se podría
**preparar** (descargar, transformar, importar) desde el principio y solo **ejecutar y pintar** al tener
usuario. También se podrían lanzar las lecturas iniciales de Firestore en cuanto haya usuario, solapando App
Check, Firestore y la transformación.
- Cuidado: con la sesión cerrada se transformaría en segundo plano mientras se ve el login; es trabajo que luego
  se aprovecha, pero gasta batería.

### 3. Descubrir antes lo que se descarga · ahorro pequeño · riesgo bajo · S
- `cargador-ui.js` empieza a importar los módulos externos (React, lucide, los de `logica/`) **después** de
  transformar toda la interfaz; podría lanzar cada `import()` en cuanto se descubre y guardar la promesa.
- Pide `ui/archivos.json` y espera a tenerlo antes de pedir `app.jsx`: una ida y vuelta en serie que se puede
  solapar pidiendo la entrada a la vez.
- `modulepreload` en `index.html` (ya lo llevan `logica/i18n.js` y el español) para `cargador-ui.js`, los seis de Firebase, los adaptadores y
  los archivos de React y lucide. Sin soporte (Safari antiguo) se ignora sin daño.

### 4. `firebase/messaging` y `firebase/functions` bajo demanda · ahorro mínimo · riesgo bajo · S
Se cargan siempre y solo se usan al pedir notificaciones o llamar a una función. `await import(...)` dentro de
`requestPushPermission`, `disablePushNotifications` y los puentes de las funciones: ~53 KB sin comprimir
(~16 KB por la red) menos en el camino crítico.

### 5. Un `iconos.js` propio en lugar de `lucide-react` entero · ahorro medio · riesgo medio · esfuerzo M
La app usa 92 iconos y descarga el paquete entero (478 KB, ~124 KB por la red). Idea: un archivo propio con los nodos SVG de esos 92, apuntado por el **mismo nombre corto**
`lucide-react` en los importmaps, de modo que ninguna pantalla cambia. Ahorro estimado ~440 KB sin comprimir
(~115 KB por la red) y no crear todos los componentes al evaluar.
- Que todo nombre importado existe ya lo miran las comprobaciones fijas (ahora, contra la librería entera; habría que mirarlo
  contra ese archivo): si falta uno, esa pantalla falla al pintar.

## Cosas que no se pueden quitar

- **reCAPTCHA (App Check)**: ~850 KB de JavaScript de Google (~354 KB por la red) más un iframe. Con App Check
  aplicado no se puede evitar; solo se puede solapar con otras descargas (puntos 4 y 5).
- **Firestore**: el módulo pesa ~683 KB sin comprimir; no hay una versión más pequeña que sirva.

## Cómo comprobar cualquiera de estas mejoras

1. `validacion/` en verde.
2. Antes y después, en las mismas condiciones y con el panel de DevTools visible (con el panel oculto, el
   navegador frena la página y los tiempos salen inflados): tiempo hasta ver el menú en frío y en caliente, y
   bytes por la red en caliente (pestaña Network).
3. Probar el arranque sin conexión (ver «Service worker» en `arquitectura.md`).
4. Si se añade o mueve un archivo: registrarlo como dice `CLAUDE.md` y subir `CACHE_NAME`.
