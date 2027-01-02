// ---------- ui/menu/un-dia.jsx ----------
// Un día del menú, igual en los dos: su nombre con las flechas, la línea de sus comidas y la que se ve en grande, que se arrastra para pasar a otra. Cada menú
// pone lo suyo: qué tarjeta lleva cada comida, qué se dice del día y qué va debajo. Lo que hay que decidir está en logica/menu-dia.js.
import React, { useState } from "react";
import { comidaDeAlLado, comidasDelDia } from "menu-dia";
import { fechaDelDia } from "menu-fechas";
import { LineaPreentreno } from "../perfil/preentreno.jsx";
import { useRecordado } from "../comun/recordado.js";
import { LineaDeComidas } from "./linea-comidas.jsx";
import { PasarComidas } from "./pasar-comidas.jsx";
import { CabeceraDelDia, HojaDeDias } from "./selector-dia.jsx";

// La hora del aparato, en horas: 16,5 son las 16:30 (`comidaQueToca`, logica/menu-dia.js).
export const horaDeAhora = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };

// Qué comida se ve. `donde`: lo que da `useDiaDelMenu`. `alLlegar(comidas)`: la que se enseña en un día si no se ha elegido ninguna; en el de hoy va cambiando
// (se marca una en otro aparato, pasa la hora), hasta que se elige. Lo elegido vale solo en su día.
export function useComidaDelDia({ menu, donde, alLlegar }) {
  const [elegida, setElegida] = useRecordado("comida", null);
  const { semana, dia, irADia } = donde;
  const comidas = comidasDelDia(menu, semana, dia);
  const comida = comidas.find((h) => h.id === elegida) || alLlegar(comidas);
  const vecina = (sentido) => comida && comidaDeAlLado(menu, { semana, dia, id: comida.id }, sentido);
  return {
    comidas, comida, vecina, elegir: setElegida,
    irADia: (s, d) => { setElegida(null); irADia(s, d); },
    pasar: (sentido) => {
      const otra = vecina(sentido);
      if (!otra) return;
      setElegida(otra.comida.id);
      if (otra.cruza) irADia(otra.semana, otra.dia);
    },
  };
}

// - `deLaLinea(comida)`: lo que lleva su círculo (`{ alimentos, registro, kcal }`). `tarjeta(comida)`: la suya, en grande.
// - `medias`: lo que se cuenta de la semana que se ve, en la hoja de los días.
export function UnDia({ data, inicio, donde, delDia, subtitulo, deLaLinea, tarjeta, medias, idioma }) {
  const [eligiendo, setEligiendo] = useState(false);
  const { semana, dia } = donde;
  const { comidas, comida, vecina, elegir, pasar, irADia } = delDia;
  const conFecha = (la) => la && { ...la, fecha: fechaDelDia(inicio, la.semana, la.dia) };
  return (
    <>
      <CabeceraDelDia semana={semana} dia={dia} fecha={donde.fechaDe(dia)} subtitulo={subtitulo} irADia={irADia} onVerDias={() => setEligiendo(true)} idioma={idioma} />
      {/* D3: en los días de entreno, la recomendación de preentreno en una línea. */}
      <LineaPreentreno perfil={data.perfil} day={dia} idioma={idioma} />
      {comida && (
        <>
          <LineaDeComidas data={data} comidas={comidas.map((h) => ({ comida: h, ...deLaLinea(h) }))} elegida={comida.id} onElegir={elegir} onPasar={pasar} idioma={idioma} />
          <PasarComidas
            actual={{ semana, dia, comida }} antes={conFecha(vecina(-1))} despues={conFecha(vecina(1))} onPasar={pasar}
            pintar={(la) => tarjeta(la.comida)} idioma={idioma}
          />
        </>
      )}
      {eligiendo && (
        <HojaDeDias inicio={inicio} semana={semana} dia={dia} esHoy={donde.esElDeHoy} irADia={irADia} onCerrar={() => setEligiendo(false)} idioma={idioma}>{medias}</HojaDeDias>
      )}
    </>
  );
}
