// La interfaz, ya traducida (documentacion/arquitectura.md, «Publicar ya traducido»). El navegador no entiende el JSX, y traducirlo en
// el móvil es casi todo lo que tarda la app en abrir la primera vez. Al publicar, GitHub lo traduce antes y lo deja en
// codigo-traducido.json; cargador-ui.js lo usa cuando le compensa.
//
// Lo lanza el trabajo «Construir la web» (.github/workflows/calidad.yml) sobre su copia, justo antes de compilarla. En el
// repositorio el archivo está siempre vacío (`{}`; lo mira comprobaciones-fijas.mjs). ci/web-publicada.mjs lo genera otra vez, desde el
// commit publicado, para comparar.
//
// No instala nada ni tiene opciones propias: el Babel es el de librerias/, y quien traduce y calcula la clave son las funciones de
// cargador-ui.js, importadas. Así no puede salir algo distinto de lo que traduciría el navegador. Si falta un archivo o uno no se
// puede traducir, falla, y no se publica.
//
//   node ci/traducir.mjs             rellena codigo-traducido.json (¡no se sube así!)
//   node ci/traducir.mjs <archivo>   lo escribe en otro sitio: para las pruebas

import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Todo sale de `carpeta`: las fuentes, el cargador y Babel. Devuelve el texto del archivo.
export async function traducir(carpeta) {
  const leer = (ruta) => fs.readFileSync(path.join(carpeta, ruta));
  const { ARRANQUE, RUTA_BABEL, claveDe, transformar } = await import(pathToFileURL(path.join(carpeta, "cargador-ui.js")).href);
  // El cargador usa el Babel que haya en la página: aquí, este.
  globalThis.Babel = createRequire(import.meta.url)(path.join(carpeta, RUTA_BABEL));
  // Los archivos que pide el cargador al abrir la app.
  const rutas = [ARRANQUE, "app.jsx", ...JSON.parse(leer("ui/archivos.json"))];
  const archivos = {};
  for (const ruta of rutas) {
    // Como `Response.text()` en el navegador: la clave es la huella del texto, no la de los bytes.
    const fuente = new TextDecoder().decode(leer(ruta));
    archivos[ruta] = { clave: await claveDe(fuente), js: transformar(ruta, fuente) };
  }
  return JSON.stringify({ archivos });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const raiz = process.env.RAIZ_APP ? path.resolve(process.env.RAIZ_APP) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const destino = process.argv[2] ? path.resolve(process.argv[2]) : path.join(raiz, "codigo-traducido.json");
  const texto = await traducir(raiz);
  fs.writeFileSync(destino, texto);
  console.log(`${Object.keys(JSON.parse(texto).archivos).length} archivos traducidos en ${destino} (${Math.round(Buffer.byteLength(texto) / 1024)} KB)`);
}
