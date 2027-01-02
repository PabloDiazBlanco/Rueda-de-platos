// ---------- ui/pantallas/cuerpo.jsx ----------
// Las pantallas de Cuerpo: el peso, el sueño, los pasos y el período. Cómo funciona la tabla, en ui/pantallas.jsx.
import React from "react";
import { defaultPesoTracking } from "peso";
import { t } from "i18n";
import { PesoView } from "../peso/seguimiento.jsx";
import { ProgresionPeso } from "../peso/progresion.jsx";
import { SuenoView } from "../cuerpo/sueno.jsx";
import { Pasos } from "../cuerpo/pasos.jsx";
import { PeriodoView } from "../cuerpo/periodo.jsx";
import { PremiumRequiredNotice } from "../premium/premium.jsx";

// El peso es premium, y su progresión también: a ella se llega desde Peso, pero el premium puede acabarse estando dentro.
const PesoPremium = ({ premium, entrar, idioma, children }) => (premium.active ? children : (
  <PremiumRequiredNotice
    premium={premium}
    titulo={t(idioma, "premiumNotice.peso.titulo")}
    texto={t(idioma, "premiumNotice.peso.texto")}
    onGoPremium={() => entrar("perfil-premium")}
    idioma={idioma}
  />
));

export const PANTALLAS_CUERPO = {
  "perfil-peso": ({ data, idioma, entrar, premium, peso }) => (
    <PesoPremium premium={premium} entrar={entrar} idioma={idioma}>
      <PesoView
        perfil={data.perfil}
        pesoTracking={data.pesoTracking || defaultPesoTracking()}
        onAddPeso={peso.addPesoEntrada}
        onUpdateConfig={peso.actualizarConfigPeso}
        onDismissReminder={peso.descartarRecordatorioHoy}
        onCerrarCiclo={peso.cerrarCicloPeso}
        onPausarCiclo={peso.pausarCiclo}
        onReanudarCiclo={peso.reanudarCiclo}
        entrar={entrar}
        idioma={idioma}
      />
    </PesoPremium>
  ),

  "perfil-peso-progresion": ({ data, idioma, entrar, premium }) => (
    <PesoPremium premium={premium} entrar={entrar} idioma={idioma}>
      <ProgresionPeso pesoTracking={data.pesoTracking || defaultPesoTracking()} idioma={idioma} />
    </PesoPremium>
  ),

  "cuerpo-sueno": ({ idioma, cuerpo, entrar }) => <SuenoView cuerpo={cuerpo} idioma={idioma} entrar={entrar} />,

  "cuerpo-pasos": ({ idioma, cuerpo, apariencia, entrar }) => <Pasos cuerpo={cuerpo} aspecto={apariencia.aspecto} idioma={idioma} entrar={entrar} />,

  // Período (I1): solo para perfiles con sexo femenino; en la cuenta, con su permiso propio.
  "cuerpo-periodo": ({ data, idioma, cuerpo }) => <PeriodoView perfil={data.perfil} periodo={cuerpo.periodo} idioma={idioma} />,
};
