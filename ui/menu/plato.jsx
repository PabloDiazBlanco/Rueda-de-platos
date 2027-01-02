// ---------- ui/menu/plato.jsx ----------
// El plato de una comida del menú, servido: cada alimento dibujado en su sitio y más grande cuantos más gramos (documentacion/servido.md). Es el único sitio en
// el que el menú pinta un plato. Solo adorna: la lista con sus gramos está siempre al lado, o el nombre de la comida debajo.
import React, { useMemo } from "react";
import { alimentosParaServir } from "servido";
import { PlatoServido } from "../servido/plato-servido.jsx";

// `alimentos`: los de `alimentosDeLaComida` (logica/menu-dia.js). `nombre`: el del plato, si la comida es uno entero (unas lentejas van en plato hondo). `lado`, en px;
// sin él, llena el ancho que le dejen.
export function PlatoDeComida({ data, alimentos, nombre, lado }) {
  // La lista se hace nueva en cada pintada, y al arrastrar la tarjeta se pinta mucho: el plato solo se vuelve a calcular si cambia lo que lleva.
  const loQueLleva = JSON.stringify(alimentosParaServir(data, alimentos));
  const servidos = useMemo(() => JSON.parse(loQueLleva), [loQueLleva]);
  return <PlatoServido alimentos={servidos} nombre={nombre || ""} tamano={lado} style={lado ? undefined : { width: "100%", height: "auto", aspectRatio: "1" }} />;
}
