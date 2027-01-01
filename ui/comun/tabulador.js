// ---------- ui/comun/tabulador.js ----------
// El tabulador da vueltas dentro de una capa que tapa lo de detrás (una carpeta abierta del inicio, el buscador de apps, una hoja): del último sitio al
// primero, y al revés. Se pone en su `onKeyDown`, con la propia capa, que es quien tiene el foco al abrirse.
const SITIOS = "button, input, select, textarea, a[href], [tabindex]";
const seLlega = (e) => e.tabIndex >= 0 && !e.disabled && e.getClientRects().length > 0;

export function darLaVuelta(e, capa) {
  if (e.key !== "Tab") return;
  const sitios = [...capa.querySelectorAll(SITIOS)].filter(seLlega);
  if (!sitios.length) { e.preventDefault(); return; }
  const [salida, entrada] = e.shiftKey ? [sitios[0], sitios[sitios.length - 1]] : [sitios[sitios.length - 1], sitios[0]];
  if (document.activeElement !== salida && !(e.shiftKey && document.activeElement === capa)) return;
  e.preventDefault();
  entrada.focus();
}
