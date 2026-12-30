// ---------- ui/estilos.js ----------
// Tipografías de la interfaz (y el estilo de lo que solo se oye), en un solo sitio. Hasta octubre de 2026 cada componente escribía el
// valor a mano (la de texto aparecía unas 250 veces): cambiar de fuente obligaba a tocar decenas de
// archivos. Los colores no están aquí porque ya son variables CSS de tema (--ink, --green...,
// definidas en Shell, ui/marco/cabecera.jsx).
// El CSS escrito como texto (el <style> de Shell) las mete con `${FUENTE_TEXTO}` dentro de la plantilla, y
// ESLint (ci/reglas-eslint.mjs, «fuente-a-mano», desde 15b-2) avisa si un nombre de fuente aparece a mano en
// ui/. Este archivo no importa nada: así cualquiera de ui/ puede usar estas constantes al cargarse (por
// ejemplo, las rayas de la báscula) sin riesgo de ciclos de imports.
export const FUENTE_TEXTO = "'Helvetica Neue', Arial, sans-serif";
export const FUENTE_TITULOS = "Georgia, 'Times New Roman', serif";
export const FUENTE_MONO = "'IBM Plex Mono', monospace";

// Un texto que no se ve y que un lector de pantalla sí lee. No vale `display: none`, que lo esconde también para él.
export const SOLO_LECTOR = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" };
