// ---------- ui/cuerpo/pie-informes.jsx ----------
// El pie de los informes que interpretan los datos del cuerpo (Cruzados y Constructor): que una relación no es una causa, y que nada de esto sustituye a
// un profesional. Es un aviso de salud: va siempre escrito, y no en la explicación que se quita con la × (documentacion/navegacion.md, «Las
// explicaciones»). En una sola pieza, para que ninguna de las dos pantallas pueda llevar uno sin el otro: el segundo se perdió así una vez, al
// rehacer Cruzados, y no lo notó nadie. Ahora lo miran validacion/explicaciones-pruebas.js y ci/pruebas-app/explicaciones.spec.mjs.
import React from "react";
import { t } from "i18n";
import { TextoSuave } from "../entreno/comun.jsx";

export function PieInformes({ idioma }) {
  return (
    <TextoSuave style={{ fontSize: 11.5, marginTop: 10 }}>
      <p style={{ margin: 0 }}>{t(idioma, "cuerpo.inf.honestidad")}</p>
      <p style={{ margin: "6px 0 0" }}>{t(idioma, "cuerpo.informes.aviso")}</p>
    </TextoSuave>
  );
}
