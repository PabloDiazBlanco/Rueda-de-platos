// ---------- ui/perfil/perfil-raiz.jsx ----------
// Perfil: el muñeco, y las cinco tarjetas de todo lo que se dice de uno mismo y lo que sale de ello.
import React from "react";
import { User, Activity, Target, PieChart, TrendingUp } from "lucide-react";
import { t } from "i18n";
import { Retrato } from "../avatar/muneco.jsx";
import { BigCardGrid, TarjetaFila } from "../comun/tarjetas.jsx";

export function PerfilRaizView({ aspecto, entrar, idioma }) {
  return (
    <>
      <TarjetaFila dibujo={<Retrato aspecto={aspecto} lado={54} />} titulo={t(idioma, "avatar.titulo")} detalle={t(idioma, "avatar.desc")} onClick={() => entrar("avatar")} />
      <BigCardGrid
        onSelect={entrar}
        cards={[
          { key: "perfil-datos", label: t(idioma, "pantalla.tusDatos"), desc: t(idioma, "pantalla.tusDatos.desc"), icon: User, color: "var(--green)" },
          { key: "actividad-diaria", label: t(idioma, "pantalla.objetivoActividad"), desc: t(idioma, "pantalla.objetivoActividad.desc"), icon: Activity, color: "var(--rust)" },
          { key: "perfil-objetivos", label: t(idioma, "pantalla.tusObjetivos"), desc: t(idioma, "pantalla.tusObjetivos.desc"), icon: Target, color: "var(--olive)" },
          { key: "reparto-comidas", label: t(idioma, "perfilView.repartoComidas.titulo"), desc: t(idioma, "pantalla.repartoComidas.desc"), icon: PieChart, color: "var(--mustard-dark)" },
          { key: "perfil-etapas", label: t(idioma, "etapas.titulo"), desc: t(idioma, "pantalla.tusEtapas.desc"), icon: TrendingUp, color: "var(--coffee)" },
        ]}
      />
    </>
  );
}
