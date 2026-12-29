// ---------- ui/comun/tabulador.js ----------
// El tabulador da vueltas dentro de una capa que tapa lo de detrás (una carpeta abierta del inicio, el buscador de apps): del último sitio al primero, y al
// revés. Se pone en su `onKeyDown`, con la propia capa, que es quien tiene el foco al abrirse.
export function darLaVuelta(e, capa) {
  if (e.key !== "Tab") return;
  const sitios = [...capa.querySelectorAll("button, input")];
  const [salida, entrada] = e.shiftKey ? [sitios[0], sitios[sitios.length - 1]] : [sitios[sitios.length - 1], sitios[0]];
  if (document.activeElement !== salida && !(e.shiftKey && document.activeElement === capa)) return;
  e.preventDefault();
  entrada.focus();
}
