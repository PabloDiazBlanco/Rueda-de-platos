// ---------- react-dom/client, como módulo ----------
// Lo mismo que react.js con react-dom: su archivo oficial (UMD) lee React de `globalThis.React` y deja lo suyo en
// `globalThis.ReactDOM`. El orden de los dos `import` importa: primero React.
//
// `react-dom/client` son solo estas dos funciones. Si un día hiciera falta otra (`createPortal`, `flushSync`), son de
// `react-dom` a secas: otro adaptador y otra línea en los importmaps.
import "./react.js";
import "../librerias/react-dom-18.3.1/react-dom.production.min.js";

const { createRoot, hydrateRoot } = globalThis.ReactDOM;

export default { createRoot, hydrateRoot };
export { createRoot, hydrateRoot };
