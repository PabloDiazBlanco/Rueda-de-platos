// ---------- logica/buscar-ajuste.js ----------
// El buscador de Ajustes (ui/ajustes/ajustes.jsx). Quien busca no sabe cómo hemos llamado a cada cosa: escribe «kilos» y el ajuste se llama
// «Peso». Por eso cada uno trae, además de su nombre, otras palabras con las que se le busca (`ajustes.buscar.<clave>`, en los cinco idiomas).
//
// `indice`: los ajustes que se pueden encontrar ahora mismo, ya en el idioma de la app: `{ etiqueta, apartado, otras }` (ui/ajustes/indice.js).
import { normalizarTexto } from "entreno-ejercicios";

// Los que tienen **todas** las palabras escritas, en el orden de Ajustes, y delante los que se llaman así: quien escribe «peso» busca antes
// «Peso» que «Recordatorio de pesaje». Vale con el principio o con un trozo de cada palabra («congelar» encuentra «descongelar»), porque se
// busca mientras se escribe. Sin mayúsculas, tildes ni signos.
export function buscarAjuste(texto, indice) {
  const buscado = normalizarTexto(texto);
  if (!buscado) return [];
  const palabras = buscado.split(" ");
  const encontrados = indice.filter((a) => {
    const suyo = normalizarTexto(`${a.etiqueta} ${a.apartado} ${a.otras}`);
    return palabras.every((palabra) => suyo.includes(palabra));
  });
  const seLlamaAsi = (a) => normalizarTexto(a.etiqueta).startsWith(buscado);
  return [...encontrados.filter(seLlamaAsi), ...encontrados.filter((a) => !seLlamaAsi(a))];
}
