// ---------- ui/inicio/arrastre.js ----------
// Los gestos de ordenar: mantener pulsado un icono para empezar, y arrastrarlo. Aquí se sabe del dedo; qué se mueve y a dónde, en ui/estado/ordenar.js.
//
// - El icono que se arrastra se queda en su sitio, casi transparente, y al dedo lo sigue **una copia**. Al pasar de página el de verdad se quita y se pone
//   otro en la nueva: si el dedo llevara el de verdad, se le escaparía.
// - Por lo mismo, los toques se escuchan en la caja del icono que se pulsó: al quitarla de la página, un dedo sigue mandándoselos a ella, y a nadie más. El
//   ratón no, y se escucha en la ventana.
// - En la caja está también la × de un acceso directo: si el dedo se mueve, lleva el icono; si no, el clic es de la ×, y lo quita.
// - Mientras no se arrastre, el desplazamiento es del navegador, como siempre. Un dedo que se mueve antes de tiempo está pasando de página.
import { useEffect, useLayoutEffect, useRef } from "react";

const PULSACION = 550; // ms sin moverse para empezar a ordenar
const TEMBLOR = 7; // px que se puede mover un dedo quieto
const BORDE = 24; // px
const EN_EL_BORDE = 420; // ms para pasar de página
const Y_OTRA = 900; // y a la siguiente, si no se aparta: da tiempo a ver en cuál se está
const SIN_CLIC = 60; // ms en los que el clic que llega al soltar no es de nadie

const puntoDe = (e) => (e.touches ? e.touches[0] : e);
const evitar = (e) => { if (e.cancelable) e.preventDefault(); };

// Lo que sigue al dedo: el cuadro del icono, sin su nombre, que en la barra y fuera de ella no se leería con el mismo color. Va dentro del marco de la app,
// que es donde existen sus colores, y debajo de las capas a pantalla completa.
function copiar(boton) {
  const { width, height } = boton.querySelector("[data-cuadro]").getBoundingClientRect();
  const copia = document.createElement("div");
  const dentro = boton.cloneNode(true);
  dentro.lastElementChild.remove();
  dentro.removeAttribute("data-icono");
  dentro.removeAttribute("data-orden");
  copia.append(dentro);
  copia.setAttribute("aria-hidden", "true");
  copia.dataset.copia = boton.closest("[data-zona]").dataset.zona;
  copia.inert = true;
  Object.assign(copia.style, { position: "fixed", left: `${-width / 2}px`, top: `${-height / 2}px`, width: `${width}px`, zIndex: 40, pointerEvents: "none" });
  boton.closest(".marco").append(copia);
  return copia;
}

// ¿Está después del último icono de la página? Ahí va al final.
function trasElUltimo(pagina, x, y) {
  const celdas = pagina.querySelectorAll("[data-celda]");
  if (!celdas.length) return true;
  const { right, top, bottom } = celdas[celdas.length - 1].getBoundingClientRect();
  return y > bottom || (y >= top && x > right);
}

// Lo que hay debajo del dedo (`destinoEn`, logica/inicio-disposicion.js), o null si nada de eso sirve. La × no cuenta: asoma por encima del sitio de al lado, y
// el icono que se lleva bailaría entre los dos.
function sitioEn(x, y) {
  const debajo = document.elementsFromPoint(x, y).find((e) => !e.closest("[data-quitar]"));
  const zona = debajo && debajo.closest("[data-zona]");
  if (!zona) return null;
  const celda = debajo.closest("[data-celda]");
  const icono = celda ? celda.dataset.celda : null;
  if (zona.dataset.zona === "barra") return icono || debajo.closest("[data-hueco]") ? { barra: true, icono } : null;
  return icono || trasElUltimo(zona, x, y) ? { pagina: Number(zona.dataset.pagina), icono } : null;
}

// En qué borde está: -1, 1 o 0. En la barra no hay bordes: sus iconos llegan hasta ellos.
function bordeEn(x, y) {
  const barra = document.querySelector('[data-zona="barra"]');
  if (barra && y >= barra.getBoundingClientRect().top) return 0;
  if (x < BORDE) return -1;
  return x > window.innerWidth - BORDE ? 1 : 0;
}

// Escucha los gestos hasta que se le diga (`terminar`). `ordenar()`: lo de `useOrdenar`, el de ahora mismo.
function escucharGestos(ordenar) {
  let dedo = null; // el que está puesto: { caja, boton, x, y, ordena, mantenido, copia, lado, espera, enElBorde }

  function dejar() {
    if (!dedo) return;
    const { caja, copia, espera, enElBorde } = dedo;
    dedo = null;
    clearTimeout(espera);
    clearTimeout(enElBorde);
    if (copia) copia.remove();
    caja.removeEventListener("touchmove", alMover);
    caja.removeEventListener("touchend", alSoltar);
    caja.removeEventListener("touchcancel", cancelar);
    window.removeEventListener("pointermove", alMover);
    window.removeEventListener("pointerup", alSoltar);
  }
  function cancelar() {
    if (dedo && dedo.copia) ordenar().cancelar();
    dejar();
  }
  // El clic que da el navegador al levantar el dedo abriría el icono, o elegiría el que se acaba de soltar. Se espera a que llegue, si llega: arrastrando con
  // el dedo no hay ninguno. Y se deja de esperar en cuanto se vuelve a pulsar (`alPulsar`), porque el que venga ya es de otro toque: con la página ocupada, el
  // reloj se retrasa y se lo tragaría.
  let esperando;
  const tragar = (e) => { e.stopPropagation(); e.preventDefault(); };
  function conClic() {
    clearTimeout(esperando);
    document.removeEventListener("click", tragar, { capture: true });
  }
  function sinClic() {
    document.addEventListener("click", tragar, { capture: true, once: true });
    esperando = setTimeout(conClic, SIN_CLIC);
  }

  function pasarDePagina() {
    ordenar().pasarDePagina(dedo.lado);
    dedo.enElBorde = setTimeout(pasarDePagina, Y_OTRA);
  }
  function llevar(x, y) {
    dedo.copia.style.transform = `translate(${x}px, ${y}px) scale(1.12)`;
    const lado = bordeEn(x, y);
    if (lado !== dedo.lado) {
      clearTimeout(dedo.enElBorde);
      dedo.lado = lado;
      if (lado) dedo.enElBorde = setTimeout(pasarDePagina, EN_EL_BORDE);
    }
    const sitio = lado ? null : sitioEn(x, y);
    if (sitio) ordenar().pasarPor(sitio);
  }

  function alMover(e) {
    if (e.touches && e.touches.length > 1) { // un segundo dedo: está ampliando la pantalla
      cancelar();
      return;
    }
    const { clientX: x, clientY: y } = puntoDe(e);
    const lejos = Math.hypot(x - dedo.x, y - dedo.y) > TEMBLOR;
    if (!dedo.ordena) {
      if (lejos) dejar();
      return;
    }
    if (!dedo.copia && lejos) {
      dedo.copia = copiar(dedo.boton);
      ordenar().coger(dedo.boton.dataset.icono);
    }
    if (dedo.copia) llevar(x, y);
  }
  function alSoltar() {
    if (dedo.copia || dedo.mantenido) sinClic();
    if (dedo.copia) ordenar().soltar();
    dejar();
  }
  function alPulsar(e) {
    conClic();
    cancelar(); // si había otro, ya no vale ninguno
    const caja = e.isPrimary && e.button === 0 && e.target.closest("[data-zona] [data-celda]");
    if (!caja) return;
    dedo = { caja, boton: caja.querySelector("[data-icono]"), x: e.clientX, y: e.clientY, ordena: ordenar().activo, lado: 0 };
    if (!dedo.ordena) {
      dedo.espera = setTimeout(() => {
        Object.assign(dedo, { ordena: true, mantenido: true });
        ordenar().entrar();
      }, PULSACION);
    }
    if (e.pointerType === "touch") {
      caja.addEventListener("touchmove", alMover);
      caja.addEventListener("touchend", alSoltar);
      caja.addEventListener("touchcancel", cancelar);
    } else {
      window.addEventListener("pointermove", alMover);
      window.addEventListener("pointerup", alSoltar);
    }
  }
  // Al mantener pulsado, el móvil saca su menú; con el botón derecho del ratón no hay ningún dedo puesto, y sale el de siempre.
  const sinMenu = (e) => { if (dedo) e.preventDefault(); };
  // Con el icono ya en el dedo, la página no se desplaza. Se escucha desde el principio, y no al pulsar: el navegador decide si puede desplazarse sin
  // preguntar en cuanto toca el dedo, y entonces ya sería tarde.
  const sinDesplazar = (e) => { if (dedo && dedo.ordena) evitar(e); };
  // El navegador se ha quedado con el dedo, para desplazar la página.
  const alPerderlo = () => { if (dedo && !dedo.copia) dejar(); };

  const escuchas = [
    [document, "pointerdown", alPulsar], [window, "pointercancel", alPerderlo], [document, "contextmenu", sinMenu],
    [document, "touchmove", sinDesplazar, { passive: false }],
  ];
  escuchas.forEach(([donde, que, funcion, opciones]) => donde.addEventListener(que, funcion, opciones));
  return {
    // Ya no lleva nada, aunque el dedo siga puesto: «atrás» lo ha dejado donde estaba, u otro aparato lo ha quitado.
    vaciar: () => { if (dedo && dedo.copia) dejar(); },
    terminar: () => {
      dejar();
      escuchas.forEach(([donde, que, funcion, opciones]) => donde.removeEventListener(que, funcion, opciones));
    },
  };
}

// `ordenar`: lo de `useOrdenar` (ui/estado/ordenar.js).
export function useArrastre(ordenar) {
  const ahora = useRef(ordenar);
  const gestos = useRef(null);
  useLayoutEffect(() => { ahora.current = ordenar; });
  useEffect(() => {
    gestos.current = escucharGestos(() => ahora.current);
    return gestos.current.terminar;
  }, []);
  // En la misma pintada, y no después: en medio podría moverse el dedo, y ya no lleva nada.
  const { llevando } = ordenar;
  useLayoutEffect(() => { if (!llevando && gestos.current) gestos.current.vaciar(); }, [llevando]);
}
