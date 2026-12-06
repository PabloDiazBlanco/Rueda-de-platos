// ---------- Qué Firebase usa la app según dónde se abre: el real, el de pruebas o los emuladores ----------
// Módulo de lógica pura (sin JSX, sin React, sin Firebase). Lo usa auth-bootstrap.jsx al arrancar, y validacion/
// comprueba sus casos: es la única barrera entre las cuentas reales y lo que se prueba, así que no se deja a la vista.
//
// Tres entornos (documentacion/arquitectura.md, «Dos proyectos de Firebase»; documentacion/pruebas-automaticas.md):
// - «produccion»: cualquier host que no sea local (GitHub Pages). El proyecto `rueda-de-platos`, con las cuentas
//   reales. Un host desconocido cae siempre aquí, nunca al revés: ningún usuario real puede acabar en pruebas.
// - «pruebas»: `localhost`, `127.0.0.1` o `[::1]`, el ordenador de desarrollo. El proyecto `rueda-de-platos-dev`, con
//   cuentas y datos inventados (auditoría de noviembre de 2026, R24 y D9).
// - «emulador»: un host local **y** `?emulador=1` en la dirección (punto 15b-3a del plan, decisión D6). La app habla
//   con los emuladores de Firebase que corren en el mismo ordenador (o en la máquina de GitHub): un Firebase de
//   mentira, vacío al empezar, que se tira al acabar. Lo usan las pruebas de la app con código (ci/pruebas-app/), que
//   crean sus cuentas, quitan la conexión y abren dos ventanas sin tocar ni las cuentas reales ni las de pruebas.
//
// Por qué un parámetro en la dirección y no otra cosa: no hay build ni variables de entorno (CLAUDE.md, «No hay
// build»), así que la app solo puede saber dónde está por la dirección. El parámetro es explícito (abrir
// `localhost:8420` a mano sigue yendo al proyecto de pruebas de siempre) y, como exige además un host local, en
// producción no hace nada aunque alguien lo escriba: `pablodiazblanco.github.io/...?emulador=1` sigue en producción.
// La app no reescribe la dirección (no usa `history`), así que el parámetro aguanta las recargas; una pestaña nueva
// tiene que llevarlo también.
//
// El proyecto de los emuladores se llama `demo-…` a propósito: Firebase reserva ese prefijo para proyectos que solo
// existen en los emuladores. Si por un descuido una petición saliera hacia la nube con él, no encontraría nada (no
// hay proyecto con ese nombre), en vez de dar con datos de verdad. Es el mismo que usan las pruebas de functions/
// (`npm run test:reglas`).

// Los nombres de host del ordenador de desarrollo, tal como los da `location.hostname` (siempre en minúsculas; la
// dirección IPv6 de bucle local, entre corchetes).
export const HOSTS_LOCALES = ["localhost", "127.0.0.1", "[::1]"];

// El proyecto que reservan los emuladores, el mismo de functions/package.json y de ci/.
export const PROYECTO_EMULADOR = "demo-rueda-de-platos";

// Dónde escucha cada emulador: los puertos de `emulators` en firebase.json (si cambia uno, cambia el otro). 127.0.0.1 y
// no «localhost»: según la máquina, «localhost» va primero a la dirección IPv6 y los emuladores no contestan ahí.
// Las funciones no tienen emulador en marcha (Gemini y Stripe no se pueden emular): la app las llama ahí para que esas
// llamadas nunca salgan del ordenador, y la prueba que las necesite contesta por ellas con una respuesta fija.
export const EMULADORES = {
  auth: { host: "127.0.0.1", puerto: 9099 },
  firestore: { host: "127.0.0.1", puerto: 8080 },
  funciones: { host: "127.0.0.1", puerto: 5001 },
};

// «produccion», «pruebas» o «emulador», con `location` (o algo con su `hostname` y su `search`). El parámetro tiene
// que valer exactamente «1»: `?emulador=si`, `?emulador` o `?emulador=0` no cuentan, para que no haya dudas de qué
// abre una dirección.
export function entornoFirebase({ hostname, search } = {}) {
  if (!HOSTS_LOCALES.includes(hostname)) return "produccion";
  return new URLSearchParams(search || "").get("emulador") === "1" ? "emulador" : "pruebas";
}
