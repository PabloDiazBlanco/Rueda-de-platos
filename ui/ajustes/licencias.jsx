// ---------- ui/ajustes/licencias.jsx ----------
// Ajustes › Licencias, la pantalla «Licencias de terceros» (26-oct-2026; los términos de uso la citan por ese nombre). El texto
// del mapa corporal es el aprobado por el usuario el 26-oct (local/ideas/esteticas/registro.md, «Textos
// legales aprobados», B), en los cinco idiomas; la licencia MIT se enseña entera y **en inglés, sin
// traducir**, porque es el texto legal que obliga a conservar. Va de la mano del aviso de
// ui/comun/mapa-trazados.js, del párrafo de terceros del `LICENSE` y de terminos.propiedadTexto.
//
// Además, las librerías que carga la app, con su licencia comprobada el 26-oct-2026 (la de Firebase, el 23-dic-2026, al
// cambiar de versión) en el archivo LICENSE / package.json de la versión que carga index.html, en su importmap (React 18.3.1 y react-dom: MIT, Facebook;
// lucide-react 0.383.0: ISC, Lucide Contributors y Cole Bemis por Feather; Firebase JS SDK 12.19.0:
// Apache-2.0, Google) o que trae cargador-ui.js (Babel Standalone 7.29.11: MIT, Sebastian McKenzie y
// colaboradores). Son copias sin cambiar que se publican con la app, en librerias/, cada una con el texto de su licencia al
// lado y los de lo que lleva dentro (documentacion/arquitectura.md, «Las librerías»).
import React, { useState } from "react";
import { t } from "i18n";
import { FUENTE_MONO } from "../estilos.js";
import { Apartado, Fila, FilaAccion, FilaTexto, Grupo, Nota } from "./filas.jsx";

const MIT_MAPA = `MIT License

Copyright (c) 2022 ELABBASSI Hicham

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

// Nombre, licencia y titular de cada librería (nombres propios: no se traducen).
const LIBRERIAS = [
  { nombre: "React", licencia: "MIT", titular: "Facebook, Inc. and its affiliates" },
  { nombre: "Firebase JavaScript SDK", licencia: "Apache-2.0", titular: "Google LLC" },
  { nombre: "lucide-react", licencia: "ISC", titular: "Lucide Contributors; Cole Bemis (Feather)" },
  { nombre: "Babel Standalone", licencia: "MIT", titular: "Sebastian McKenzie and other contributors" },
];

export function LicenciasView({ params, idioma }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <Apartado params={params}>
      <Grupo titulo={t(idioma, "cuerpo.licencias.librerias")} pie={t(idioma, "cuerpo.licencias.intro")}>
        {LIBRERIAS.map((l, i) => (
          <Fila key={l.nombre} ajuste={i ? undefined : "librerias"} style={{ padding: "10px 14px" }}>
            {l.nombre}
            <Nota>{t(idioma, "cuerpo.licencias.licencia", { licencia: l.licencia })} · © {l.titular}</Nota>
          </Fila>
        ))}
      </Grupo>
      <Grupo titulo={t(idioma, "cuerpo.licencias.mapaTitulo")}>
        <FilaTexto>{t(idioma, "cuerpo.licencias.mapaTexto")}</FilaTexto>
        <FilaAccion ajuste="mapa" titulo={t(idioma, abierta ? "cuerpo.licencias.ocultar" : "cuerpo.licencias.ver")} desplegada={abierta} onClick={() => setAbierta((v) => !v)}>
          {abierta && (
            // El mismo texto, en párrafos: con los saltos de línea originales, en un móvil se cortaría a trozos.
            <div lang="en" style={{ fontFamily: FUENTE_MONO, fontSize: 10.5, lineHeight: 1.5, background: "var(--paper)", borderRadius: 8, padding: "10px 12px" }}>
              {MIT_MAPA.split("\n\n").map((parrafo, i) => <p key={i} style={{ margin: i ? "8px 0 0" : 0 }}>{parrafo.replace(/\n/g, " ")}</p>)}
            </div>
          )}
        </FilaAccion>
      </Grupo>
    </Apartado>
  );
}
