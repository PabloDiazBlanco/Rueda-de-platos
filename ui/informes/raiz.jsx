// ---------- ui/informes/raiz.jsx ----------
// Informes: las tarjetas de los del mes (nutrición y entreno, gratis) y de los cruzados (premium), que juntan unos datos con otros.
import React from "react";
import { Utensils, Dumbbell, Sparkles } from "lucide-react";
import { t } from "i18n";
import { BigCardGrid } from "../comun/tarjetas.jsx";
import { ICONOS, conCandado } from "../marco/navegacion.js";

export function InformesRaizView({ entrar, premium, idioma }) {
  return (
    <BigCardGrid
      onSelect={entrar}
      cards={[
        { key: "informes-nutricion", label: t(idioma, "cuerpo.resumen.nutricion"), desc: t(idioma, "informes.nutricion.desc"), icon: Utensils, color: "var(--green)" },
        { key: "informes-entreno", label: t(idioma, "cuerpo.resumen.entreno"), desc: t(idioma, "informes.entreno.desc"), icon: Dumbbell, color: "var(--rust)" },
        { key: "cuerpo-informes", label: t(idioma, "barra.cruzados"), desc: t(idioma, "informes.cruzados.desc"), icon: Sparkles, color: "var(--mustard-dark)", candado: conCandado(ICONOS.cruzados, premium) && t(idioma, "inicio.esPremium") },
      ]}
    />
  );
}
