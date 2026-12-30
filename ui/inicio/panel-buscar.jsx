// ---------- ui/inicio/panel-buscar.jsx ----------
// El buscador de apps: una capa a pantalla completa con todo lo que se puede abrir. Sin escribir nada, los iconos por grupos y arriba «Lo más usado»; al
// escribir, una lista de lo que se llama así, con dónde está cada cosa. Cuándo se abre, en ui/estado/buscador.js; qué hay en él, en ui/inicio/indice.js.
//
// Se cierra con la ×, con «atrás», con Escape y deslizando un dedo hacia abajo desde la franja fija de arriba. Desde la lista no, que ahí ese gesto es del
// navegador y la desplaza. Se cierra a la primera aunque haya algo escrito: buscar otra vez cuesta menos que dos «atrás».
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { t } from "i18n";
import { FilaEntra, Apartado, Grupo } from "../ajustes/filas.jsx";
import { ajustesQueHay } from "../ajustes/que-hay.js";
import { useAtras } from "../comun/atras.js";
import { useBloqueoScroll } from "../comun/bloqueo-scroll.js";
import { Buscador, cuantosHay } from "../comun/buscador.jsx";
import { estaAmpliada, useDeslizar, useSinImpulso } from "../comun/deslizar.js";
import { darLaVuelta } from "../comun/tabulador.js";
import { iconosMasUsados } from "../estado/mas-usado.js";
import { FUENTE_TEXTO, FUENTE_TITULOS, SOLO_LECTOR } from "../estilos.js";
import { marcasDe } from "../marco/navegacion.js";
import { Candado, CuadroDeColor, Icono, PuntoRojo } from "./icono.jsx";
import { buscarEnLaApp, gruposDeLaApp, iconosDeLaApp } from "./indice.js";

const CUANTOS = { nada: "buscador.nada", uno: "buscador.uno", varios: "buscador.varios" };
const FONDO = "var(--paper)";
const ANCHO = { width: "100%", maxWidth: 480, margin: "0 auto" };
const estaQuieta = () => true; // la página de detrás, siempre (`useBloqueoScroll`)

// El foco entra en el panel, y al cerrarlo vuelve a donde estaba, si sigue ahí. `alCampo`: al campo de escribir; si no, al panel, para que no salga el teclado.
function useFocoDentro(alCampo, campo, panel) {
  useEffect(() => {
    const antes = document.activeElement;
    (alCampo ? campo : panel).current.focus({ preventScroll: true });
    return () => { if (antes.isConnected) antes.focus({ preventScroll: true }); };
  }, [alCampo, campo, panel]);
}

// `buscador`: el de `useBuscador` (ui/estado/buscador.js). `ctx`: el de las pantallas (app.jsx).
export function PanelBuscar({ buscador, ctx }) {
  const { data: { perfil }, cuerpo: { periodo }, premium, avisos, irAlIcono, empezar, idioma } = ctx;
  const { alCampo, cerrar } = buscador;
  const [texto, setTexto] = useState("");
  const panel = useRef(null);
  const franja = useRef(null);
  const campo = useRef(null);
  const lista = useRef(null);
  useAtras(cerrar);
  useBloqueoScroll();
  useFocoDentro(alCampo, campo, panel);
  useDeslizar("abajo", cerrar, (e) => franja.current.contains(e.target) && !estaAmpliada());
  useSinImpulso(franja, estaQuieta);
  // Lo que se encuentra empieza siempre por el principio.
  useLayoutEffect(() => { lista.current.scrollTop = 0; }, [texto]);

  const buscando = !!texto.trim();
  const encontrados = buscando ? buscarEnLaApp(texto, idioma, { perfil, hay: ajustesQueHay(perfil, periodo) }) : [];
  // Se cierra a mano, y no solo por cambiar de pantalla: puede que ya se esté en ella (Ayuda, abierto desde Ayuda).
  const irA = (icono) => { cerrar(); irAlIcono(icono); };
  function abrir({ icono, destino, params }) {
    if (icono) irA(icono);
    else { cerrar(); empezar(destino, params); }
  }
  const marcas = (icono) => marcasDe(icono, { avisos, premium });
  function alPulsarIntro(e) {
    e.preventDefault();
    if (encontrados.length) abrir(encontrados[0]);
  }

  return (
    <div
      ref={panel} className="panel-buscar" role="dialog" aria-modal="true" aria-label={t(idioma, "buscador.nombre")} tabIndex={-1} onKeyDown={(e) => darLaVuelta(e, panel.current)}
      style={{ position: "fixed", inset: 0, zIndex: 45, display: "flex", flexDirection: "column", outline: "none", background: FONDO }}
    >
      <style>{`
        @media (prefers-reduced-motion: no-preference) { .panel-buscar { animation: buscador-sube 220ms cubic-bezier(0.2, 0.85, 0.25, 1); } }
        @keyframes buscador-sube { from { transform: translateY(100%); } }
        /* Con la letra grande no cabe entero lo que pone en el campo vacío: con puntos suspensivos, y no con media letra. */
        .panel-buscar input { text-overflow: ellipsis; }
      `}</style>
      <div ref={franja} className="franja-buscador" style={{ flexShrink: 0, padding: "calc(8px + env(safe-area-inset-top)) 14px 12px" }}>
        {/* La rayita de lo que se cierra tirando de ello, como en las hojas de abajo. */}
        <div style={{ width: 40, height: 4, margin: "0 auto 10px", borderRadius: 2, background: "var(--line)" }} />
        <form role="search" onSubmit={alPulsarIntro} style={{ ...ANCHO, display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Buscador
              texto={texto} onCambio={setTexto} nombre={t(idioma, "buscador.nombre")} resumen={buscando ? cuantosHay(encontrados.length, CUANTOS, idioma) : ""}
              campo={campo} margen={0} enterKeyHint="go"
            />
          </div>
          <button type="button" onClick={cerrar} aria-label={t(idioma, "common.cerrar")} style={{ flexShrink: 0, display: "grid", placeItems: "center", width: 44, height: 44, padding: 0, border: "none", background: "none", color: "var(--ink-soft)" }}>
            <X size={22} aria-hidden="true" />
          </button>
        </form>
      </div>
      {/* Al ir a desplazar la lista se va el teclado del móvil, que tapa lo último. Con el dedo y no al desplazarse: al escribir, la lista cambia de largo, y eso
          también la desplaza. */}
      <div
        ref={lista} onTouchMove={() => campo.current.blur()}
        style={{ flex: 1, overflowY: "auto", overscrollBehavior: "contain", padding: "4px 14px calc(24px + env(safe-area-inset-bottom))" }}
      >
        <div style={ANCHO}>
          {buscando
            ? <Encontrados encontrados={encontrados} marcas={marcas} onAbrir={abrir} idioma={idioma} />
            : <Todo perfil={perfil} marcas={marcas} onIr={irA} idioma={idioma} />}
        </div>
      </div>
    </div>
  );
}

// ---------- Sin escribir nada ----------
function Todo({ perfil, marcas, onIr, idioma }) {
  // Se cuentan al abrir, y ya no se mueven.
  const [masUsados] = useState(() => iconosMasUsados(iconosDeLaApp(perfil)));
  const comunes = { marcas, onIr, idioma };
  return (
    <>
      {masUsados.length > 0 && <Iconos titulo="buscador.masUsado" iconos={masUsados} {...comunes} />}
      {gruposDeLaApp(idioma, perfil).map(({ clave, etiqueta, iconos }) => <Iconos key={clave} titulo={etiqueta} iconos={iconos} {...comunes} />)}
    </>
  );
}

const Iconos = ({ titulo, iconos, marcas, onIr, idioma }) => (
  <section style={{ marginBottom: 24 }}>
    <h3 style={{ margin: "0 0 12px 3px", fontFamily: FUENTE_TITULOS, fontWeight: 400, fontSize: 18, color: "var(--green-dark)" }}>{t(idioma, titulo)}</h3>
    {/* Sin sus puntos, Safari deja de decir que es una lista: por eso se le dice. */}
    <ul role="list" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "17px 0", alignItems: "start", margin: 0, padding: 0, listStyle: "none" }}>
      {iconos.map((icono) => (
        // Con la letra grande, un nombre que no cabe se parte: si no, pisaría al de al lado («Combinaciones», «Catálogo»). `anywhere`, porque el icono centra su
        // nombre y le da el ancho de su palabra más larga: con `break-word`, el de la barra, no se partiría.
        <li key={icono.clave} style={{ minWidth: 0, overflowWrap: "anywhere" }}>
          <Icono icono={icono} marcas={marcas(icono)} fondo={FONDO} idioma={idioma} onClick={() => onIr(icono)} />
        </li>
      ))}
    </ul>
  </section>
);

// ---------- Al escribir ----------
const SIN_MARCAS = {};

function Encontrados({ encontrados, marcas, onAbrir, idioma }) {
  // Sin avisar aquí a un lector de pantalla: lo dice ya el buscador.
  if (!encontrados.length) return <p aria-hidden="true" style={{ margin: "26px 0", textAlign: "center", fontFamily: FUENTE_TEXTO, fontSize: 14, color: "var(--ink-soft)" }}>{t(idioma, "buscador.nada")}</p>;
  return (
    <Apartado>
      <Grupo>
        {encontrados.map((este) => {
          const { aviso, candado } = este.icono ? marcas(este.icono) : SIN_MARCAS;
          return (
            <FilaEntra
              key={este.id} ayuda={este.apartado} onClick={() => onAbrir(este)}
              titulo={<>{este.etiqueta}{candado && <Dicho>{t(idioma, "inicio.esPremium")}</Dicho>}{aviso && <Dicho>{t(idioma, "inicio.seAcaba")}</Dicho>}</>}
              icono={(
                <span aria-hidden="true" style={{ position: "relative", flexShrink: 0 }}>
                  <CuadroDeColor dibujo={este.dibujo} lado={36} radio={11} size={25} />
                  {aviso && <PuntoRojo fondo="var(--card)" />}
                  {candado && <Candado size={18} fuera={5} />}
                </span>
              )}
            />
          );
        })}
      </Grupo>
    </Apartado>
  );
}

// Lo que dicen el candado y el punto rojo, para quien no los ve.
const Dicho = ({ children }) => <span style={SOLO_LECTOR}>, {children}</span>;
