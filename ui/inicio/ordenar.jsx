// ---------- ui/inicio/ordenar.jsx ----------
// Lo que solo se ve mientras se ordenan los iconos: el contorno de cada uno, la × de los accesos directos, el hueco de la barra, los botones de los lados de
// los puntos y el aviso. «Listo» está en la cabecera (ui/marco/cabecera.jsx). Qué hace cada cosa, en ui/estado/ordenar.js.
//
// **Nada de esto cambia el alto de nada**: si lo hiciera, cabrían más o menos filas, y al entrar a ordenar los iconos cambiarían de página.
import React, { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { t } from "i18n";
import { FUENTE_TEXTO, SOLO_LECTOR } from "../estilos.js";
import { nombreHablado } from "./icono.jsx";
import { COLOR_ORDENAR } from "./tema.js";

// Los contornos, por fuera del cuadro y sin ocupar sitio. Los iconos no tiemblan. `oscuro`: si el fondo lo es, el del elegido va más claro.
// Lo de mantener pulsado, siempre: sin eso el móvil selecciona el nombre o saca su menú. Y al ordenar, el dedo sobre un icono, o sobre su ×, lo arrastra a
// él y no a la página; para pasar de página están los puntos, el borde y los huecos. Con dos dedos se sigue pudiendo ampliar la pantalla. La copia que
// sigue al dedo (arrastre.js), si sale de la barra, se lleva su verde: sin él sería un dibujo claro sobre papel.
export const EstiloDeOrdenar = ({ oscuro }) => (
  <style>{`
    [data-zona] [data-icono] { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
    [data-zona] [data-orden], [data-quitar] { touch-action: pinch-zoom; }
    [data-orden] [data-cuadro] { outline: 2px dashed ${COLOR_ORDENAR.guiones}; outline-offset: 3px; }
    [data-zona="barra"] [data-orden] [data-cuadro] { outline-color: ${COLOR_ORDENAR.guionesDeLaBarra}; outline-offset: 1px; }
    [data-orden="elegido"] [data-cuadro] { outline: 3px solid var(${oscuro ? "--mustard" : "--mustard-dark"}); }
    [data-zona="barra"] [data-orden="elegido"] [data-cuadro] { outline-color: var(--mustard); }
    [data-orden="llevado"] { opacity: 0.28; }
    [data-copia="barra"] [data-cuadro] { background: var(--green-dark) !important; }
  `}</style>
);

// Un icono en su sitio, y encima, si es un acceso directo que se puede quitar, la ×. La caja está siempre: si saliera al empezar a ordenar, el botón que se
// está pulsando sería otro, y el gesto se perdería. `lado`: lo que mide su cuadro. `fuera`: cuánto se puede tocar la × por fuera de él, `{ izquierda, arriba }`.
export function Celda({ icono, lado, fuera, ordenar, idioma, children, style }) {
  return (
    <div data-celda={icono.clave} style={{ position: "relative", minWidth: 0, ...style }}>
      {children}
      {ordenar.activo && icono.acceso && <Quitar nombre={nombreHablado(icono.etiqueta, {}, idioma)} lado={lado} fuera={fuera} onClick={() => ordenar.quitar(icono.clave)} idioma={idioma} />}
    </div>
  );
}

// Dentro del cuadro, la × es solo su círculo: lo demás es del icono, que si no se quitaría al ir a elegirlo o a arrastrarlo. Lo que le falta hasta los 44 px
// de un dedo lo tiene por fuera, en forma de L. Por eso no recibe los toques el botón, sino lo que lleva dentro. El centro del botón cae en el círculo, que
// es donde toca un lector de pantalla.
const CIRCULO = { asoma: 9, mide: 25 };
function Quitar({ nombre, lado, fuera: { izquierda, arriba }, onClick, idioma }) {
  return (
    <button
      type="button"
      data-quitar=""
      onClick={onClick}
      aria-label={t(idioma, "inicio.ordenar.quitar", { icono: nombre })}
      style={{ position: "absolute", left: `calc(50% - ${lado / 2 + izquierda}px)`, top: -arriba, width: 44, height: 44, padding: 0, border: "none", background: "none", pointerEvents: "none" }}
    >
      <span style={{ position: "absolute", inset: 0, pointerEvents: "auto", clipPath: `polygon(0 0, 100% 0, 100% ${arriba}px, ${izquierda}px ${arriba}px, ${izquierda}px 100%, 0 100%)` }} />
      <span
        style={{
          position: "absolute", left: izquierda - CIRCULO.asoma, top: arriba - CIRCULO.asoma, width: CIRCULO.mide, height: CIRCULO.mide, borderRadius: "50%", display: "grid", placeItems: "center",
          background: "var(--rust)", color: "#fff", border: "2px solid var(--card)", boxSizing: "border-box", pointerEvents: "auto",
        }}
      >
        <X size={14} strokeWidth={3} aria-hidden="true" />
      </span>
    </button>
  );
}

// El sitio libre de la barra. La letra, algo menor que la de los demás en los móviles estrechos: en dos líneas, la barra crecería. Por lo mismo, si con la
// letra muy grande no cabe, se corta: el «+» ya lo dice, y a un lector de pantalla, su nombre entero.
export const Hueco = ({ onClick, dibujo, idioma }) => (
  <button
    type="button" data-hueco="" onClick={onClick} aria-label={t(idioma, "inicio.ordenar.enElHueco")}
    style={{ flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 3, padding: 0, border: "none", background: "none", color: "var(--green-soft)", fontFamily: FUENTE_TEXTO, fontWeight: 700, fontSize: "clamp(9.5px, 3vw, 11.5px)", lineHeight: 13 / 11.5, whiteSpace: "nowrap" }}
  >
    <span style={{ ...dibujo, display: "grid", placeItems: "center", boxSizing: "border-box", border: `2px dashed ${COLOR_ORDENAR.guionesDeLaBarra}`, background: "none" }}><Plus size={20} aria-hidden="true" /></span>
    <span style={{ maxWidth: "100%", overflowX: "clip", textOverflow: "ellipsis" }}>{t(idioma, "inicio.ordenar.aquiCorto")}</span>
  </button>
);

// «+ Añadir» y «+ Ventana». Su sitio mide lo mismo a los dos lados, para que los puntos sigan en el centro, y se queda aunque no haya botón (sin `onClick`).
// Si el nombre no cabe, baja a una segunda línea que no se ve, y queda el «+» con su dibujo: así no hay que medir cada idioma.
export const ANCHO_DE_LADO = 60;
export function BotonDeLado({ dibujo: DibujoDeLado, texto, nombre, onClick, ...resto }) {
  return (
    <div style={{ flex: "1 1 0", minWidth: ANCHO_DE_LADO, boxSizing: "border-box", padding: "0 6px", display: "flex", justifyContent: "center" }}>
      {onClick && (
        <button type="button" {...resto} onClick={onClick} aria-label={nombre} style={{ maxWidth: "100%", height: 44, padding: "4px 0", border: "none", background: "none", fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: 700 }}>
          <span style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", columnGap: 5, height: 36, boxSizing: "border-box", padding: "0 8px", overflow: "hidden", borderRadius: 18, border: "1px solid var(--borde-flotante)", background: "var(--card)", color: "var(--green-dark)" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 1, height: 34 }}><Plus size={15} strokeWidth={2.6} aria-hidden="true" /><DibujoDeLado size={15} aria-hidden="true" /></span>
            <span style={{ lineHeight: "34px", whiteSpace: "nowrap" }}>{texto}</span>
          </span>
        </button>
      )}
    </div>
  );
}

// Qué ha pasado con lo último. Siempre se le dice a un lector de pantalla; a la vista, solo lo que hay que explicar (por qué una carpeta no va a la barra), un
// rato y sin mover nada de su sitio. **La caja está siempre, y cada aviso la encuentra vacía**: un lector no lee una que aparece ya con su texto (al entrar
// desde Ajustes sale a la vez que el inicio), ni uno igual al que había.
const [UN_MOMENTO, UN_RATO] = [150, 6000];
export function AvisoDeOrdenar({ aviso }) {
  const [puesto, setPuesto] = useState(null);
  const [pasado, setPasado] = useState(null);
  useEffect(() => {
    const relojes = [setTimeout(() => setPuesto(aviso), UN_MOMENTO), setTimeout(() => setPasado(aviso), UN_RATO)];
    return () => relojes.forEach(clearTimeout);
  }, [aviso]);
  const ahora = aviso && aviso === puesto ? aviso : { texto: "" };
  const aLaVista = ahora.aLaVista && ahora !== pasado;
  return (
    <div style={{ position: "absolute", left: 14, right: 14, bottom: "100%", display: "flex", justifyContent: "center", pointerEvents: "none" }}>
      <span
        role="status"
        style={aLaVista ? { maxWidth: 420, padding: "9px 14px", borderRadius: 14, background: "var(--ink)", color: "#fff", textShadow: "none", textAlign: "center", fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: 600, lineHeight: 1.35 } : SOLO_LECTOR}
      >
        {ahora.texto}
      </span>
    </div>
  );
}
