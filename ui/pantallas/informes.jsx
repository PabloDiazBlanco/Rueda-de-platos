// ---------- ui/pantallas/informes.jsx ----------
// Las pantallas de Informes: los del mes (nutrición y entreno), los cruzados y el constructor. Cómo funciona la tabla, en ui/pantallas.jsx.
import React from "react";
import { InformesRaizView } from "../informes/raiz.jsx";
import { InformeNutricionView } from "../informes/nutricion.jsx";
import { InformeEntrenoView } from "../informes/entreno.jsx";
import { InformesView } from "../cuerpo/informes.jsx";
import { ConstructorView } from "../cuerpo/constructor.jsx";

export const PANTALLAS_INFORMES = {
  informes: ({ idioma, entrar, premium }) => <InformesRaizView entrar={entrar} premium={premium} idioma={idioma} />,

  "informes-nutricion": ({ data, datos, idioma, entrar, premium }) => (
    <InformeNutricionView data={data} datos={datos} premium={premium} onGoPremium={() => entrar("perfil-premium")} idioma={idioma} />
  ),

  "informes-entreno": ({ data, idioma, entreno }) => <InformeEntrenoView data={data} entreno={entreno} idioma={idioma} />,

  // Informes cruzados (premium): los 15 predefinidos y los favoritos (26-oct-2026).
  "cuerpo-informes": ({ data, datos, idioma, entrar, premium, entreno, cuerpo }) => (
    <InformesView data={data} datos={datos} premium={premium} entreno={entreno} cuerpo={cuerpo} idioma={idioma} entrar={entrar} onGoPremium={() => entrar("perfil-premium")} />
  ),

  // Constructor de informes (premium): con `params.spec` se abre un informe ya montado: un favorito, o el de los enlaces de Sueño y Pasos.
  "cuerpo-constructor": ({ data, datos, idioma, entrar, premium, entreno, cuerpo, params }) => (
    <ConstructorView data={data} datos={datos} premium={premium} entreno={entreno} cuerpo={cuerpo} idioma={idioma} params={params} onGoPremium={() => entrar("perfil-premium")} />
  ),
};
