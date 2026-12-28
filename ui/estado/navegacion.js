// ---------- ui/estado/navegacion.js ----------
// Por dónde va la persona: la pila de pasos (logica/pila-navegacion.js), los «atrás» del móvil y de Escape, la pregunta «¿Salir sin guardar?» y la
// altura de la página. app.jsx lo monta, y a las pantallas les llega `entrar` y `volverA`. De quién cuelga cada una, en ui/marco/navegacion.js.
//
// Qué se usa en cada caso:
// - `empezar(destino, params, { deNuevo, alMoverse })`: la barra de abajo, un icono del inicio, la casita, un aviso pulsado. Olvida lo recorrido. `alMoverse()` se
//   llama solo si de verdad se cambia de pantalla: no si ya se estaba en ella, ni si se contesta «Seguir aquí».
// - `entrar(destino, params)`: un enlace dentro de una pantalla. Añade un paso, y la flecha vuelve a ella.
// - `volver()`: la flecha. El «atrás» del móvil, igual, si no hay nada abierto que cerrar antes.
// - `volverA(destino, params)`: la propia pantalla al terminar (guardar una rutina, borrar un entreno). No pregunta: en ese instante el formulario
//   aún cuenta como «a medias». Si mientras tanto se ha ido a otra (borrar un entreno espera a la red), no hace nada: se llevaría a la persona de
//   donde esté, y con ella lo que tenga a medias.
// - `abrirLoGuardado(destino, params)`: lo que se acaba de guardar en una capa que tapaba la pantalla (el entreno en curso). Debajo sigue la
//   pantalla de antes, quizá con una rutina a medias: por eso sí pregunta. Como `volverA`, nada si ya se ha ido a otra: un aviso que esperaba a que
//   se terminara el entreno se atiende al cerrarse la capa, y su pantalla manda sobre el detalle.
// Todos menos `volverA` preguntan si hay algo a medias (ui/comun/a-medias.js).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as pasos from "pila-navegacion";
import { BASE, antepasadosDe, tituloDe } from "../marco/navegacion.js";
import { hayAlgoAMedias } from "../comun/a-medias.js";
import { cerrarLaUltima, usePasosAbiertos } from "../comun/atras.js";
import { useHistoria } from "./historia.js";

// Los campos que se guardan al salir de ellos (los pasos, los gramos de la despensa) guardan ahora lo que se estuviera escribiendo.
function soltarElCampo() {
  const enfocado = document.activeElement;
  if (enfocado && enfocado.matches("input, textarea, select")) enfocado.blur();
}

// `enLaApp`: se ve la app, y no la carga, un error o el alta. Fuera de ella no hay pasos.
export function useNavegacion(enLaApp) {
  // `visita` cambia con cada movimiento: es la `key` de la pantalla, que así se monta siempre de nuevo.
  const [vista, setVista] = useState(() => ({ pila: pasos.pilaInicial(BASE), visita: 0 }));
  // Lo de ahora mismo, sin esperar a que se pinte: dos toques seguidos se cuentan los dos. Lo que apuntan las pantallas (`anotar`) se queda solo
  // aquí: no cambia nada de lo que se ve, y repintar la app entera con cada letra de un buscador sí se notaría.
  const ahora = useRef(vista);
  const [pregunta, setPregunta] = useState(null); // { salir }: lo que se hará si la respuesta es «Salir»

  function mover(transformar, alMoverse) {
    const { pila, visita } = ahora.current;
    if (transformar(pila) === pila) return;
    ahora.current = { pila: transformar(pasos.conScroll(pila, window.scrollY)), visita: visita + 1 };
    setVista(ahora.current);
    if (alMoverse) alMoverse();
  }
  const preguntar = (salir) => setPregunta({ salir });
  // Un instante después: el campo que se acaba de soltar, o la ventana que se cierra a la vez que se navega (al crear un ejercicio se abre su
  // ficha), aún cuentan como a medias hasta que React lo pinta.
  function pedir(transformar, alMoverse) {
    soltarElCampo();
    queueMicrotask(() => {
      const { pila } = ahora.current;
      if (hayAlgoAMedias() && transformar(pila) !== pila) preguntar(() => mover(transformar, alMoverse));
      else mover(transformar, alMoverse);
    });
  }

  const empezar = (destino, params, { deNuevo = false, alMoverse } = {}) =>
    pedir((pila) => pasos.empezar(pila, destino, params, antepasadosDe(destino), { deNuevo }), alMoverse);
  const entrar = (destino, params) => pedir((pila) => pasos.entrar(pila, destino, params));
  // Nadie se ha movido desde que se pintó lo que ahora termina.
  const sigueAhi = () => ahora.current.visita === vista.visita;
  const volverA = (destino, params) => mover((pila) => (sigueAhi() ? pasos.volverA(pila, destino, params, antepasadosDe(destino)) : pila));
  const abrirLoGuardado = (destino, params) => pedir((pila) => (sigueAhi() ? pasos.empezar(pila, destino, params, antepasadosDe(destino)) : pila));
  const volver = () => pedir(pasos.volver);

  const pasosAbiertos = usePasosAbiertos();
  useHistoria((enLaApp ? vista.pila.length - 1 : 0) + pasosAbiertos, () => { if (!cerrarLaUltima(preguntar)) volver(); });

  // Escape cierra lo mismo que «atrás», pero no sale de la pantalla.
  useEffect(() => {
    const alPulsar = (e) => { if (e.key === "Escape" && !e.defaultPrevented) cerrarLaUltima(preguntar); };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, []);

  // Al dejar de verse la app (se repite el cuestionario, aquí o desde otro aparato) no queda debajo una pila que no se ve.
  useEffect(() => {
    if (enLaApp) return;
    setPregunta(null);
    mover(pasos.alInicio);
  }, [enLaApp]);

  // Una pantalla nueva empieza arriba del todo; una a la que se vuelve, por donde iba. El navegador no toca la altura por su cuenta: la suya es la
  // de otra pantalla.
  useEffect(() => { window.history.scrollRestoration = "manual"; }, []);
  useLayoutEffect(() => { window.scrollTo(0, pasos.pasoActual(vista.pila).scroll); }, [vista, enLaApp]);

  // Lo que recuerda cada pantalla (ui/comun/recordado.js). Las dos valen solo para la visita en la que se dieron: una pantalla que se está
  // yendo no lee ni apunta nada en el paso de la que llega. Y las dos van a lo de ahora: `vista` no tiene lo apuntado desde que se entró.
  const recordado = useMemo(() => {
    const esLaMisma = () => ahora.current.visita === vista.visita;
    return {
      leer: () => (esLaMisma() ? pasos.pasoActual(ahora.current.pila).recuerdo : null),
      anotar: (datos) => {
        if (esLaMisma()) ahora.current = { ...ahora.current, pila: pasos.anotar(ahora.current.pila, datos) };
      },
    };
  }, [vista]);

  const { destino, params } = pasos.pasoActual(vista.pila);
  const enLaBase = vista.pila.length === 1;
  return {
    destino, params, enLaBase, recordado, visita: vista.visita,
    // El título de la pantalla de debajo, o null si debajo solo está el inicio: para volver a él está la casita.
    flecha: vista.pila.length > 2 ? tituloDe(vista.pila[vista.pila.length - 2].destino) : null,
    empezar, entrar, volver, volverA, abrirLoGuardado,
    pregunta: pregunta && {
      seguir: () => setPregunta(null),
      salir: () => { setPregunta(null); pregunta.salir(); },
    },
  };
}
