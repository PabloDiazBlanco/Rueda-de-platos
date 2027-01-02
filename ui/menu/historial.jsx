// ---------- ui/menu/historial.jsx ----------
// «Menús anteriores»: los que se han generado, en una hoja que se abre desde «⋯» (la misma en el Menú completo y en el simple, cada uno con los suyos).
import React from "react";
import { inicioDeEntrada } from "menu-fechas";
import { t } from "i18n";
import { HojaInferior } from "../comun/hoja.jsx";
import { FilaDato, Grupo } from "../comun/filas.jsx";
import { diaYMes } from "../entreno/comun.jsx";
import { textoDelRango } from "./fecha-menu.jsx";
import { TituloDeHoja } from "./titulo-hoja.jsx";

const dosCifras = (n) => String(n).padStart(2, "0");

export function HojaDeAnteriores({ history, onCerrar, idioma }) {
  return (
    <HojaInferior titulo={t(idioma, "menuDia.anteriores")} cabecera={<TituloDeHoja>{t(idioma, "menuDia.anteriores")}</TituloDeHoja>} onCerrar={onCerrar} idioma={idioma}>
      <Grupo sinCaja pie={t(idioma, "menu.historial.explicacion")}>
        {history.map((h) => {
          const cerrado = h.slots.find((s) => s.closedDish);
          const cuando = new Date(h.generatedAt);
          const inicio = inicioDeEntrada(h);
          // Día y mes en el idioma de la app (diaYMes, con tablas propias si el navegador no trae gallego o euskera).
          const hecho = `${diaYMes(cuando, idioma, true)}, ${dosCifras(cuando.getHours())}:${dosCifras(cuando.getMinutes())}`;
          const detalles = [inicio && textoDelRango(inicio, idioma), cerrado && t(idioma, "menu.historial.platoCerrado", { nombre: cerrado.closedDish })].filter(Boolean);
          return <FilaDato key={h.id} destacada titulo={hecho} ayuda={detalles.join(" · ") || undefined} />;
        })}
      </Grupo>
    </HojaInferior>
  );
}
