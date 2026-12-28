// ---------- ui/informes/entreno.jsx ----------
// El informe de entreno de un mes (Informes › Entreno): entrenos, días, volumen, tiempo, récords, la comparación con el mes anterior y las series
// por músculo en el mapa corporal. Es gratis: es información de la propia persona que se calcula en el móvil (ver nutricion.jsx).
import React from "react";
import { resumenEntrenoMes, seriesPorMusculo, sumarMeses } from "entreno-calculo";
import { t } from "i18n";
import { useRecordado } from "../comun/recordado.js";
import { MapaCorporal } from "../comun/mapa-corporal.jsx";
import { nombreMes, textoPeso, duracionTexto, formatoNumero, useMesesDelEntreno } from "../entreno/comun.jsx";
import { SelectorMes, Apartado, Fila, Resumido, Nota } from "./mes.jsx";

const conSigno = (n, texto = String(n)) => `${n >= 0 ? "+" : ""}${texto}`;

export function InformeEntrenoView({ data, entreno, idioma }) {
  const actual = entreno.mesActual();
  const [mes, setMes] = useRecordado("mes", actual);
  const anterior = sumarMeses(mes, -1);
  // Los entrenos se guardan por meses: este mes y el anterior (para comparar) se escuchan mientras se ve el resumen (R4,
  // S3b: lo que se termina o se corrige en otro aparato aparece solo) y se sueltan al cambiar de mes o salir.
  useMesesDelEntreno(entreno, [mes, anterior]);
  const sesiones = entreno.sesionesDeMes(mes);
  const cifras = resumenEntrenoMes(sesiones, entreno.ejercicioDe, entreno.pesoCorporal, { indice: entreno.indice, mes });
  const deAntes = resumenEntrenoMes(entreno.sesionesDeMes(anterior), entreno.ejercicioDe, entreno.pesoCorporal);
  const porMusculo = seriesPorMusculo(sesiones, entreno.ejercicioDe, null, null);

  return (
    <>
      <SelectorMes mes={mes} setMes={setMes} actual={actual} idioma={idioma} />
      <Apartado titulo={t(idioma, "cuerpo.resumen.entreno")}>
        {cifras.sesiones ? (
          <>
            <Fila etiqueta={t(idioma, "cuerpo.resumen.entrenos")} valor={cifras.sesiones} />
            <Fila etiqueta={t(idioma, "cuerpo.resumen.dias")} valor={cifras.dias} />
            <Fila etiqueta={t(idioma, "entreno.sesion.volumen")} valor={textoPeso(cifras.volumen, entreno.ajustes, idioma)} />
            <Fila etiqueta={t(idioma, "cuerpo.resumen.tiempo")} valor={duracionTexto(cifras.duracionSeg, idioma)} />
            <Fila etiqueta={t(idioma, "cuerpo.resumen.records")} valor={cifras.records} />
            {cifras.topMusculos.length > 0 && (
              <Fila etiqueta={t(idioma, "cuerpo.resumen.musculos")} valor={cifras.topMusculos.map((m) => t(idioma, "musculo." + m.musculo)).join(", ")} />
            )}
            {deAntes.sesiones > 0 && <Comparacion cifras={cifras} deAntes={deAntes} anterior={anterior} idioma={idioma} />}
          </>
        ) : (
          <Nota>{t(idioma, "cuerpo.resumen.sinEntrenos")}</Nota>
        )}
      </Apartado>

      {/* El reparto por músculo, en el mapa corporal (criterio de gráficas): tocar un músculo escribe sus series. */}
      {Object.keys(porMusculo).length > 0 && (
        <Apartado titulo={t(idioma, "cuerpo.resumen.porMusculo")}>
          <div style={{ marginBottom: 6 }}><Nota tam={12}>{t(idioma, "cuerpo.resumen.porMusculoAyuda")}</Nota></div>
          <MapaCorporal valores={porMusculo} perfil={data.perfil} idioma={idioma} etiqueta={t(idioma, "cuerpo.resumen.porMusculo")}
            textoDe={(m, n) => t(idioma, "cuerpo.mapa.series", { n: formatoNumero(n, idioma) })} />
        </Apartado>
      )}
    </>
  );
}

function Comparacion({ cifras, deAntes, anterior, idioma }) {
  const cambioVolumen = ((cifras.volumen - deAntes.volumen) / deAntes.volumen) * 100;
  return (
    <Resumido>
      {t(idioma, "cuerpo.resumen.comparacion", {
        // A media frase, el mes va en minúscula (salvo en inglés, que lo escribe siempre con mayúscula).
        mes: idioma === "en" ? nombreMes(anterior, idioma) : nombreMes(anterior, idioma).toLowerCase(),
        entrenos: conSigno(cifras.sesiones - deAntes.sesiones),
        volumen: deAntes.volumen > 0 ? `${conSigno(cambioVolumen, formatoNumero(cambioVolumen, idioma, 0))} %` : "—",
      })}
    </Resumido>
  );
}
