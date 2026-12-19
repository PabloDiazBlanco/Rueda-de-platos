// ¿Hay algo que mutar? (15b-4). El primer paso del trabajo «Mutación de lo nuevo» de GitHub, antes de instalar ci/ y
// Chromium: solo Node y git (que-mutar.mjs no tiene dependencias). Escribe `hay=true` o `hay=false` en la salida del paso;
// si no hay nada, deja ya el resumen («nada que mutar» y por qué), y si MUTAR está mal escrito, sale en rojo con el
// motivo: lo pedido no se puede medir.

import fs from "node:fs";
import { queMutar } from "./que-mutar.mjs";

function alResumen(texto) {
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, texto);
}
function salida(hay) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `hay=${hay}\n`);
}

const plan = queMutar();
if (plan.error) {
  console.error(`Mutación de lo nuevo: ${plan.error}`);
  alResumen(`### Mutación de lo nuevo en logica/\n\n❌ ${plan.error.replace(/\n {2}/g, "\n")}\n\n`);
  salida(false);
  process.exit(1);
}
if (!plan.patrones.length) {
  const texto = `Mutación de lo nuevo: ${plan.explicacion}.`;
  console.log(texto);
  alResumen(`### Mutación de lo nuevo en logica/\n\n${plan.sinBase ? "⚠️ " : ""}${texto}\n\n`);
  salida(false);
} else {
  console.log(`Mutación de lo nuevo: hay que mutar ${plan.como}:\n  ${plan.patrones.join("\n  ")}`);
  salida(true);
}
