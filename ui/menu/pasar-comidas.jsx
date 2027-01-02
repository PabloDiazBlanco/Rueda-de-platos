// ---------- ui/menu/pasar-comidas.jsx ----------
// La comida en grande, que se arrastra de lado para pasar a la siguiente o a la de antes; tras la última del día va una raya con el nombre del día siguiente y
// su primera comida. Arrastrar es un atajo: con la línea de arriba, las flechas del día y el teclado se llega a lo mismo.
//
// No choca con lo demás que hace un dedo:
// - **bajar por la pantalla** es del navegador (`touch-action: pan-y`), y aquí solo cuenta el que empieza de lado (`porDondeEmpieza`, logica/gestos.js);
// - **el «atrás» del móvil** empieza en el borde de la pantalla: un dedo que se pone ahí no arrastra la tarjeta. Si aun así el sistema se queda con él, llega
//   `pointercancel` y la tarjeta vuelve a su sitio. Pasar de comida no es un paso de la app: «atrás» sale del menú y no las recorre al revés;
// - **ampliar con dos dedos**: un segundo dedo lo anula, y con la pantalla ampliada el dedo sirve para moverse por ella.
//
// Solo se pintan tres, la que se ve y sus vecinas: las demás se ponen al pasar.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { porDondeEmpieza } from "gestos";
import { pasaDeComida } from "menu-dia";
import { t } from "i18n";
import { estaAmpliada } from "../comun/deslizar.js";
import { prefiereMenosMovimiento } from "../entreno/comun.jsx";
import { nombreDelDia } from "./selector-dia.jsx";
import { FUENTE_TEXTO } from "../estilos.js";

const BORDE = 24; // px desde el borde de la pantalla que son del «atrás» del móvil
const DURA = 240; // ms que tarda en acabar de pasar
const FRENO = 0.25; // lo que sigue al dedo la primera comida del menú hacia atrás y la última hacia delante, donde no hay más
// Lo que separa la tarjeta de sus vecinas: la siguiente asoma por el margen, para que se vea que hay otra; la de antes, no. De un día a otro, sitio para la raya.
const SEPARA = { antes: 26, despues: 5, otroDia: 58 };
const separacion = (vecina, sentido) => {
  if (vecina.cruza) return SEPARA.otroDia;
  return sentido > 0 ? SEPARA.despues : SEPARA.antes;
};

// Lo que no se puede escribir en línea. En reposo, las vecinas son algo más bajas que la que se ve; al arrastrar, enteras.
const ESTILOS = `
  html:not(.ampliada) .pasar-comidas { touch-action: pan-y pinch-zoom; }
  .pasar-comidas .vecina { top: 14px; max-height: calc(100% - 28px); overflow: hidden; border-radius: 20px; }
  .pasar-comidas.arrastrando .vecina { top: 0; max-height: none; }
  @media (prefers-reduced-motion: no-preference) {
    .pasar-comidas .comida-aparece { animation: comidaAparece 0.25s ease both; }
  }
  @keyframes comidaAparece { from { opacity: 0; } to { opacity: 1; } }
`;

// La raya entre dos días, con el nombre del que viene (o del de antes, hacia atrás).
function Raya({ nombre, lado }) {
  const raya = <span style={{ flex: 1, width: 2, background: "var(--mustard)" }} />;
  return (
    <span aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, [lado]: -SEPARA.otroDia, width: SEPARA.otroDia, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: 700, color: "var(--mustard-dark)" }}>
      {raya}
      <span style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", whiteSpace: "nowrap" }}>{nombre}</span>
      {raya}
    </span>
  );
}

// El dedo (o el ratón) sobre la tarjeta. `vecinaDe(sentido)`: la que hay a ese lado, o null. `alCruzar(vecina)`: se está arrastrando hacia otro día (null, ya no).
// `comida`: el id de la que se ve. Mientras la tarjeta acaba de pasar (`pendiente`) se puede tocar otra cosa: entonces termina en ese mismo instante, y lo que se ha
// tocado cuenta sobre la comida nueva. Si la comida cambia por otro lado (un menú nuevo en otro aparato), lo que quedaba por pasar se olvida.
function useArrastre({ caja, pista, comida, vecinaDe, onPasar, alCruzar }) {
  const ahora = useRef(null);
  const pendiente = useRef(null); // { reloj, acabar, olvidar }
  useLayoutEffect(() => { ahora.current = { vecinaDe, onPasar, alCruzar }; });
  useLayoutEffect(() => { if (pendiente.current) pendiente.current.olvidar(); }, [comida]);
  useEffect(() => {
    const donde = caja.current;
    const quien = pista.current;
    let dedo = null; // { id, x, y, desde, empieza }
    let sinClic = false; // el toque que arrastra no abre la comida ni pulsa el botón sobre el que empezó

    const mover = (x, suave) => {
      quien.style.transition = suave ? `transform ${DURA}ms ease-out` : "none";
      quien.style.transform = x ? `translateX(${x}px)` : "none";
    };
    const arrastrar = (si) => donde.classList.toggle("arrastrando", si);
    const hacia = (dx) => (dx < 0 ? 1 : -1);
    const recorrido = (dx) => (ahora.current.vecinaDe(hacia(dx)) ? dx : dx * FRENO);

    function terminar(x, despues) {
      const olvidar = () => {
        if (pendiente.current) clearTimeout(pendiente.current.reloj);
        pendiente.current = null;
        arrastrar(false);
        ahora.current.alCruzar(null);
      };
      const acabar = () => {
        olvidar();
        if (despues) despues(); // la pista vuelve a 0 al pintarse la otra comida
        else mover(0);
      };
      if (prefiereMenosMovimiento()) { acabar(); return; }
      mover(x, true);
      pendiente.current = { reloj: setTimeout(acabar, DURA), acabar, olvidar };
    }
    const acabarYa = () => { if (pendiente.current) pendiente.current.acabar(); };
    // El clic de un toque llega justo después de soltar. Más tarde ya es otro: con el teclado o un lector de pantalla no hay `pointerdown` que lo diga.
    const olvidarElClic = () => setTimeout(() => { sinClic = false; }, 50);
    function soltar(dx, ms) {
      const sentido = hacia(dx);
      const vecina = ahora.current.vecinaDe(sentido);
      const ancho = quien.clientWidth;
      if (!vecina || !pasaDeComida({ dx, ancho, ms })) { terminar(0); return; }
      terminar(-sentido * (ancho + separacion(vecina, sentido)), () => ahora.current.onPasar(sentido));
    }

    function alPulsar(e) {
      sinClic = false;
      const enElBorde = e.pointerType !== "mouse" && (e.clientX < BORDE || e.clientX > window.innerWidth - BORDE);
      if (!e.isPrimary || e.button !== 0) { if (dedo && dedo.empieza) terminar(0); dedo = null; return; }
      dedo = enElBorde || estaAmpliada() ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, desde: e.timeStamp, empieza: null };
    }
    function alMover(e) {
      if (!dedo || e.pointerId !== dedo.id) return;
      if (!dedo.empieza) {
        dedo.empieza = porDondeEmpieza(dedo, { x: e.clientX, y: e.clientY });
        if (dedo.empieza === "alto") dedo = null;
        if (!dedo || !dedo.empieza) return;
        sinClic = true;
        donde.setPointerCapture(e.pointerId);
        arrastrar(true);
      }
      const dx = e.clientX - dedo.x;
      const vecina = ahora.current.vecinaDe(hacia(dx));
      ahora.current.alCruzar(vecina && vecina.cruza ? vecina : null);
      mover(recorrido(dx));
    }
    function alSoltar(e) {
      if (!dedo || e.pointerId !== dedo.id) return;
      const { x, desde, empieza } = dedo;
      dedo = null;
      olvidarElClic();
      if (empieza) soltar(e.clientX - x, e.timeStamp - desde);
    }
    function alPerderlo(e) {
      if (!dedo || e.pointerId !== dedo.id) return;
      if (dedo.empieza) terminar(0);
      dedo = null;
      olvidarElClic();
    }
    // Sin esto, Chrome se guarda el impulso de un dedo que va deprisa y se come el toque siguiente (ui/comun/deslizar.js, «El impulso»).
    const sinImpulso = (e) => { if (dedo && dedo.empieza && e.cancelable) e.preventDefault(); };
    const alPinchar = (e) => { if (sinClic) { e.preventDefault(); e.stopPropagation(); sinClic = false; } };

    const escuchas = [["pointerdown", alPulsar], ["pointermove", alMover], ["pointerup", alSoltar], ["pointercancel", alPerderlo], ["click", alPinchar, true], ["touchmove", sinImpulso, { passive: false }]];
    escuchas.forEach(([que, funcion, como]) => donde.addEventListener(que, funcion, como));
    // En toda la página, y antes que nadie: lo que se toca puede ser otra comida de la línea, o esta misma tarjeta para volver a arrastrar.
    ["pointerdown", "keydown"].forEach((que) => document.addEventListener(que, acabarYa, true));
    return () => {
      if (pendiente.current) clearTimeout(pendiente.current.reloj);
      ["pointerdown", "keydown"].forEach((que) => document.removeEventListener(que, acabarYa, true));
      escuchas.forEach(([que, funcion, como]) => donde.removeEventListener(que, funcion, como));
    };
  }, [caja, pista]);
}

// `actual`, `antes`, `despues`: `{ semana, dia, comida, cruza, fecha }` (las vecinas, null en las puntas del menú). `onPasar(sentido)`: -1 o 1. `pintar(la)`: su tarjeta.
export function PasarComidas({ actual, antes, despues, onPasar, pintar, idioma }) {
  const caja = useRef(null);
  const pista = useRef(null);
  const [cruza, setCruza] = useState(null);
  useArrastre({ caja, pista, comida: actual.comida.id, vecinaDe: (sentido) => (sentido > 0 ? despues : antes), onPasar, alCruzar: setCruza });
  // Al cambiar la comida que se ve, la pista vuelve a su sitio antes de que se pinte: la que se ha arrastrado ya está en el centro.
  useLayoutEffect(() => {
    pista.current.style.transition = "none";
    pista.current.style.transform = "none";
  }, [actual.comida.id]);

  const vecina = (la, sentido) => {
    const aparte = `calc(100% + ${separacion(la, sentido)}px)`;
    const lado = sentido > 0 ? "left" : "right";
    return (
      <React.Fragment key={la.comida.id}>
        {/* `inert`: no se toca ni la lee nadie hasta que se pase a ella. Con «», porque React 18 no conoce el atributo y solo lo pone si es un texto. */}
        <div className="vecina comida-aparece" inert="" aria-hidden="true" style={{ position: "absolute", width: "100%", [lado]: aparte }}>{pintar(la)}</div>
        {la.cruza && <Raya nombre={nombreDelDia(la.dia, la.fecha, idioma)} lado={sentido > 0 ? "right" : "left"} />}
      </React.Fragment>
    );
  };
  return (
    <div ref={caja} className="pasar-comidas" style={{ position: "relative", zIndex: 1, margin: "0 calc(-1 * var(--margen)) 14px", padding: "0 var(--margen)", overflowX: "clip", userSelect: "none", WebkitUserSelect: "none" }}>
      <style>{ESTILOS}</style>
      <div ref={pista} style={{ position: "relative" }}>
        {antes && vecina(antes, -1)}
        <React.Fragment key={actual.comida.id}>
          <div className="comida-aparece" style={{ position: "relative" }}>{pintar(actual)}</div>
        </React.Fragment>
        {despues && vecina(despues, 1)}
      </div>
      {cruza && (
        <div aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top: "calc(100% + 6px)", textAlign: "center", fontFamily: FUENTE_TEXTO, fontSize: 13.5, color: "var(--ink-soft)" }}>
          <span style={{ display: "inline-block", padding: "7px 14px", borderRadius: 20, background: "var(--paper)", boxShadow: "0 1px 6px var(--borde-flotante)" }}>{t(idioma, "menuDia.sigue", { dia: t(idioma, "dia." + cruza.dia), diaMinuscula: t(idioma, "dia." + cruza.dia).toLowerCase() })}</span>
        </div>
      )}
    </div>
  );
}
