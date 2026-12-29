// ---------- ui/estado/ordenar.js ----------
// Hook de ordenar el inicio: qué iconos hay ahora mismo en cada ventana y en la barra, y todo lo que se puede hacer con ellos mientras se ordenan. Lo
// comparten la cabecera («Listo»), los iconos y la barra, y por eso vive en app.jsx. Cómo se guarda, en apariencia.js; las cuentas de cada movimiento, en
// logica/inicio-disposicion.js; los gestos, en ui/inicio/arrastre.js.
//
// - Cada movimiento se guarda al hacerlo. Entrar, mirar y salir sin mover nada no escribe nada.
// - Arrastrar enseña cómo quedaría sin guardarlo: se guarda al soltar. Lo que se apunta mientras tanto es el movimiento, no el resultado, y se vuelve a
//   hacer sobre lo que haya: si a mitad llega el orden de otro aparato, el icono sigue en el dedo, encima del orden nuevo.
// - Una ventana recién añadida solo está en la pantalla hasta que se le pone algo. «Listo» quita las que sigan vacías.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { t } from "i18n";
import {
  MAXIMO_DE_VENTANAS, MAXIMO_EN_LA_BARRA, accesosSinPoner, antesDeAlFinal, destinoEn, disposicion, enPaginas, intercambiar, llevarAVentana, mover, ordenEntero, ponerAcceso, quitarAcceso, soltar,
} from "inicio-disposicion";
import { useAtras } from "../comun/atras.js";
import { nombreHablado } from "../inicio/icono.jsx";
import { catalogoDelInicio, iconosDe } from "../marco/navegacion.js";

const delIcono = (clave) => `[data-zona] [data-icono="${clave}"]`;

// El icono más cercano a lo que se está viendo, para que la página no salte cuando desaparece el que la recordaba (`paginaDe`).
const cercano = ({ paginas, actual }, menos) =>
  [actual, actual - 1, actual + 1].flatMap((n) => (paginas[n] ? paginas[n].claves : [])).find((clave) => clave !== menos) || null;

// `apariencia`: lo de useApariencia. `enInicio`: se está viendo el inicio. Al salir de él, por donde sea, se deja de ordenar.
export function useOrdenar({ apariencia, perfil, enInicio, idioma }) {
  const [modo, setModo] = useState(null); // ordenando: { elegido, vacias, hoja }
  const [llevado, pintarLlevado] = useState(null); // lo que se arrastra: { icono, movimiento, motivo }
  const enElDedo = useRef(null); // lo mismo, al momento: un dedo rápido se mueve varias veces antes de que se pinte la primera
  const [aviso, setAviso] = useState(null); // { texto, aLaVista }
  const vista = useRef(null); // las páginas que se ven, `{ paginas, porPagina, actual, recordar }` (ui/inicio/ventanas.jsx)
  const foco = useRef(null); // a dónde va el foco cuando se pinte lo que se acaba de hacer
  const conVentana = useRef(false); // se ha entrado para añadir una
  const activo = enInicio && !!modo;
  function llevar(que) {
    enElDedo.current = que;
    pintarLlevado(que);
  }
  function terminar() {
    setModo(null);
    llevar(null);
    setAviso(null);
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `terminar` es nueva en cada pintada, pero hace siempre lo mismo
  useEffect(() => { if (!enInicio) terminar(); }, [enInicio]);

  // Lo que se pinta: lo guardado o, arrastrando, cómo quedaría; y detrás, las ventanas vacías.
  const catalogo = catalogoDelInicio(perfil);
  const guardado = apariencia.orden;
  const ensayo = (activo && llevado && llevado.movimiento && llevado.movimiento(guardado, catalogo).orden) || guardado;
  const cuantas = (orden) => ordenEntero(orden, catalogo).ventanas.length;
  const nacidas = (orden) => cuantas(orden) - cuantas(guardado); // la vacía en la que se ha puesto algo deja de serlo
  const { ventanas: conIconos, barra } = disposicion(ensayo, catalogo);
  const vacias = activo ? Math.max(0, modo.vacias - nacidas(ensayo)) : 0;
  const ventanas = [...conIconos, ...Array.from({ length: vacias }, (_, i) => ({ ventana: cuantas(ensayo) + i, claves: [] }))];
  const cabeOtra = ventanas.length < MAXIMO_DE_VENTANAS;

  const texto = (clave, variables) => t(idioma, "inicio.ordenar." + clave, variables);
  const nombre = (clave) => nombreHablado(iconosDe([clave], perfil)[0].etiqueta, {}, idioma);
  const decir = (que, aLaVista = false) => setAviso({ texto: que, aLaVista });
  const recordar = (icono, ventana = null) => vista.current.recordar({ ventana, icono });
  // La página que se está viendo, aunque de ella se vaya este icono.
  function quedarse(menos) {
    const { paginas, actual } = vista.current;
    recordar(paginas[actual].claves.length ? cercano(vista.current, menos) : null, paginas[actual].ventana);
  }
  // Dónde ha quedado un icono, y la página que lo enseña. Si está en la barra, la que se estuviera viendo.
  function seguirlo(orden, icono) {
    const queda = disposicion(orden, catalogo);
    if (queda.barra.includes(icono)) {
      quedarse(icono);
      return texto("enBarra", { icono: nombre(icono) });
    }
    recordar(icono);
    const paginas = enPaginas(queda.ventanas, vista.current.porPagina);
    const pagina = paginas.findIndex(({ claves }) => claves.includes(icono));
    const { claves } = paginas[pagina];
    return texto(paginas.length > 1 ? "enPagina" : "movido", { icono: nombre(icono), pagina: pagina + 1, n: claves.indexOf(icono) + 1, total: claves.length });
  }

  // `movimiento(orden, catalogo)`, guardado. `alAcabar(orden)`: con él hecho, qué se dice.
  function hacer(movimiento, alAcabar) {
    const hecho = apariencia.cambiarOrden(movimiento);
    if (hecho.motivo) decir(texto(hecho.motivo), true);
    if (hecho.orden) decir(alAcabar(hecho.orden));
    setModo((m) => ({ ...m, elegido: null, vacias: hecho.orden ? Math.max(0, m.vacias - nacidas(hecho.orden)) : m.vacias }));
    return !!hecho.orden;
  }
  function moverlo(icono, movimiento) {
    foco.current = delIcono(icono);
    return hacer(movimiento, (orden) => seguirlo(orden, icono));
  }

  // ---------- Entrar y salir ----------
  // `que`: «ventana» o «acceso», desde Ajustes, para entrar añadiendo una cosa o la otra.
  function entrar(que) {
    conVentana.current = que === "ventana";
    setModo({ elegido: null, vacias: 0, hoja: que === "acceso" });
    decir(texto("titulo"));
  }
  // «Atrás» y Escape, con un icono en el dedo, lo dejan donde estaba; sin él, terminan.
  function salir() {
    if (enElDedo.current) {
      cancelar();
      return;
    }
    if (!vista.current.paginas[vista.current.actual].claves.length) recordar(cercano(vista.current));
    terminar();
  }
  useAtras(salir, { activo });

  // ---------- Tocando ----------
  const { elegido, hoja } = modo || {};
  function tocar(icono) {
    if (!elegido || elegido === icono) {
      setModo((m) => ({ ...m, elegido: elegido ? null : icono }));
      return;
    }
    foco.current = delIcono(elegido);
    hacer((orden, c) => intercambiar(orden, c, elegido, icono), (orden) => {
      seguirlo(orden, elegido);
      return texto("cambiado", { uno: nombre(elegido), otro: nombre(icono) });
    });
  }
  const tocarPagina = (cual) => moverlo(elegido, (orden, c) => llevarAVentana(orden, c, elegido, vista.current, cual));
  const tocarHueco = () => (elegido ? moverlo(elegido, (orden, c) => mover(orden, c, elegido, { barra: true })) : decir(texto("primero"), true));

  // ---------- Ventanas y accesos directos ----------
  function anadirVentana() {
    if (!cabeOtra) {
      decir(texto("maximo"), true);
      return;
    }
    recordar(null, cuantas(ensayo) + vacias);
    setModo((m) => ({ ...m, vacias: m.vacias + 1 }));
    decir(texto("ventanaNueva"), true);
  }
  function cerrarHoja() {
    foco.current = "[data-anadir]";
    setModo((m) => ({ ...m, hoja: false }));
  }
  // El último de la página que se ve.
  function anadirAcceso(acceso) {
    const { paginas, porPagina, actual } = vista.current;
    const destino = { ventana: paginas[actual].ventana, antesDe: antesDeAlFinal(paginas, actual, acceso, porPagina) };
    cerrarHoja();
    moverlo(acceso, (orden, c) => ponerAcceso(orden, c, acceso, destino));
  }
  // El foco pasa al de al lado, en la misma ventana o en la barra.
  function quitar(acceso) {
    const suyos = [barra, ...ventanas.map(({ claves }) => claves)].find((claves) => claves.includes(acceso));
    const vecino = suyos[suyos.indexOf(acceso) + 1] || suyos[suyos.indexOf(acceso) - 1];
    foco.current = vecino ? delIcono(vecino) : "[data-anadir]";
    hacer((orden, c) => quitarAcceso(orden, c, acceso), () => {
      quedarse(acceso);
      return texto("quitado", { icono: nombre(acceso) });
    });
  }

  // ---------- Arrastrando ----------
  function cancelar() {
    quedarse(enElDedo.current.icono);
    llevar(null);
  }
  function ensayar(icono, movimiento) {
    const { orden, motivo } = movimiento(guardado, catalogo);
    llevar({ icono, movimiento: motivo ? null : movimiento, motivo });
    if (motivo) quedarse(icono);
    else seguirlo(orden || guardado, icono);
  }
  const deLlevar = {
    coger: (icono) => {
      setModo((m) => ({ ...m, elegido: null }));
      llevar({ icono, movimiento: null, motivo: null });
    },
    // `sitio`: lo que tiene debajo (`destinoEn`).
    pasarPor: (sitio) => {
      const { icono, motivo } = enElDedo.current;
      const claves = sitio.barra ? barra : vista.current.paginas[sitio.pagina].claves;
      const yaEsta = sitio.icono ? sitio.icono === icono : claves[claves.length - 1] === icono;
      if (yaEsta && motivo) llevar({ icono, movimiento: null, motivo: null }); // ha vuelto a su sitio: ya no hay nada que explicar
      if (yaEsta || (motivo && sitio.barra)) return;
      const destino = destinoEn(sitio, icono, { ...vista.current, barra });
      ensayar(icono, (orden, c) => soltar(orden, c, icono, destino));
    },
    // A la página de al lado (`lado`: -1 o 1), y después de la última, a una nueva, si aquí deja a alguien.
    pasarDePagina: (lado) => {
      const { icono } = enElDedo.current;
      const { paginas, porPagina, actual } = vista.current;
      const cual = actual + lado;
      if (cual < 0) return;
      const dejaAlguno = paginas.some((p) => p.ventana === paginas[actual].ventana && p.claves.some((clave) => clave !== icono));
      if (cual === paginas.length && !(cabeOtra && dejaAlguno)) return;
      const destino = cual < paginas.length ? { ventana: paginas[cual].ventana, antesDe: antesDeAlFinal(paginas, cual, icono, porPagina) } : { ventana: cuantas(ensayo) };
      ensayar(icono, (orden, c) => mover(orden, c, icono, destino));
    },
    soltar: () => {
      const { icono, movimiento, motivo } = enElDedo.current;
      llevar(null);
      if (movimiento) moverlo(icono, movimiento);
      if (motivo) decir(texto(motivo), true);
    },
    cancelar,
  };

  const seHaIdo = !!llevado && ![barra, ...ventanas.map(({ claves }) => claves)].some((claves) => claves.includes(llevado.icono));
  useLayoutEffect(() => {
    if (seHaIdo) cancelar(); // otro aparato ha quitado el acceso directo que se lleva en el dedo
    if (conVentana.current && activo && vista.current) {
      conVentana.current = false;
      anadirVentana();
    }
    if (!foco.current) return;
    const suyo = document.querySelector(foco.current);
    foco.current = null;
    if (suyo) suyo.focus({ preventScroll: true });
  });

  // Lo que cambia en el botón de un icono mientras se ordena. `n` y `total`: qué sitio ocupa en su página o en la barra.
  function deIcono({ clave, etiqueta }, n, total) {
    if (!activo) return null;
    const suyo = elegido === clave;
    const como = suyo ? "elegido" : "quieto";
    return {
      "aria-label": texto(elegido && !suyo ? "aqui" : "mover", { icono: nombreHablado(etiqueta, {}, idioma), n, total }), "aria-pressed": suyo, "aria-haspopup": undefined,
      "data-orden": llevado && llevado.icono === clave ? "llevado" : como, onClick: () => tocar(clave),
    };
  }

  return {
    activo, inicio: { ventanas, barra }, vista, elegido, llevando: !!llevado, hoja: activo && hoja, aviso, cabeOtra,
    hayHueco: activo && barra.length < MAXIMO_EN_LA_BARRA,
    sinPoner: activo ? iconosDe(accesosSinPoner(guardado, catalogo), perfil) : [],
    deIcono, entrar, salir, tocarPagina, tocarHueco, anadirVentana, abrirHoja: () => setModo((m) => ({ ...m, hoja: true })), cerrarHoja, anadirAcceso, quitar, ...deLlevar,
  };
}
