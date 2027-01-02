// ---------- ui/inicio/indice.js ----------
// Lo que enseña y lo que encuentra el buscador de apps (ui/inicio/panel-buscar.jsx): los iconos, las pantallas que no tienen uno, los accesos directos y los
// ajustes. Sale todo de las tablas (ui/marco/navegacion.js, ui/ajustes/indice.js): una pantalla o un icono nuevos aparecen aquí solos, y validacion/ (grupo
// «Buscador de apps») comprueba que se encuentran por su nombre. Las otras palabras con las que se busca cada uno, en los textos: `buscar.<clave>`.
import { t, tSinCortes } from "i18n";
import { buscarPorPalabras } from "buscar-por-palabras";
import { indiceEn } from "../ajustes/indice.js";
import { BARRAS, BASE, DESTINOS_NAV, ICONOS, antepasadosDe, barraDe, iconosDe, pestanaDe, tituloDe } from "../marco/navegacion.js";

// Todos los iconos que se ven con este perfil, estén o no puestos en su inicio, en el orden de la app. Las carpetas no: sus iconos ya salen juntos.
export const iconosDeLaApp = (perfil) => iconosDe(Object.keys(ICONOS), perfil).filter((icono) => !icono.carpeta);

// ---------- Los grupos ----------
const GENERAL = "general"; // donde van los que no son de ningún área: la barra del inicio se llama así
const ACCESOS = { clave: "accesos", etiqueta: "buscador.accesos" };
const grupoDe = ({ acceso, destino }) => (acceso ? ACCESOS.clave : (barraDe(destino) || { clave: GENERAL }).clave);

// Los iconos repartidos: cada área, los generales y los accesos directos. No sale un acceso que se llama igual que su app («Progreso», «Historial»): los dos
// abren lo mismo, y aquí están los dos a la vista.
export function gruposDeLaApp(idioma, perfil) {
  const iconos = iconosDeLaApp(perfil);
  const nombre = (icono) => tSinCortes(idioma, icono.etiqueta);
  const estaRepetido = (acceso) => iconos.some((app) => !app.acceso && app.destino === acceso.destino && nombre(app) === nombre(acceso));
  const areas = BARRAS.filter(({ clave }) => clave !== GENERAL);
  return [...areas, BARRAS.find(({ clave }) => clave === GENERAL), ACCESOS].map(({ clave, etiqueta }) => ({
    clave, etiqueta, iconos: iconos.filter((icono) => grupoDe(icono) === clave && !(icono.acceso && estaRepetido(icono))),
  }));
}

// ---------- Lo que se encuentra ----------
// Cada cosa: `id`, `etiqueta`, `apartado` (dónde está), `otras` (las demás palabras) y `dibujo`; y a dónde lleva: `icono`, o `destino` y `params`.
const enCamino = (idioma, destinos) => destinos.map((destino) => t(idioma, tituloDe(destino))).join(" › ");

const deIconos = (idioma, grupos) => grupos.flatMap(({ etiqueta, iconos }) => iconos.map((icono) => ({
  id: icono.clave, icono, dibujo: icono.dibujo, etiqueta: tSinCortes(idioma, icono.etiqueta), apartado: t(idioma, etiqueta),
  otras: icono.acceso ? "" : t(idioma, "buscar." + icono.clave),
})));

const deAjustes = (idioma, hay) => indiceEn(idioma, hay).map(({ clave, destino, etiqueta, apartado, otras }) => ({
  id: "ajuste-" + clave, destino, params: { ajuste: clave }, dibujo: ICONOS.ajustes.dibujo, etiqueta, apartado: `${t(idioma, tituloDe("ajustes"))} › ${apartado}`, otras,
}));

// Las pantallas a las que se llega desde otra: Proteínas, Tus etapas, los apartados de Ajustes. Se quitan los destinos de **todos** los iconos, se vean o no: si
// no, Período saldría por aquí a quien no lo ve. Menos el de Menús, que no es fijo (`menuDeHoy`): el Menú completo y el simple se buscan cada uno por su nombre.
// Llevan el dibujo de la app de la que cuelgan o, si no cuelgan de ninguna, el de su pestaña, que también dice dónde están.
function dePantallas(idioma) {
  const dibujos = Object.fromEntries(Object.values(ICONOS).filter((icono) => !icono.acceso && !icono.carpeta && !icono.menuDeHoy).map(({ destino, dibujo }) => [destino, dibujo]));
  return Object.keys(DESTINOS_NAV).filter((destino) => destino !== BASE && !dibujos[destino] && !DESTINOS_NAV[destino].conDatos).map((destino) => {
    const camino = antepasadosDe(destino);
    const pestana = camino.length ? null : ICONOS[pestanaDe(destino)];
    return {
      id: "pantalla-" + destino, destino, dibujo: pestana ? pestana.dibujo : dibujos[camino[0]], etiqueta: t(idioma, tituloDe(destino)),
      apartado: pestana ? t(idioma, pestana.etiqueta) : enCamino(idioma, camino), otras: t(idioma, "buscar." + destino),
    };
  });
}

// Todo, en el orden en el que sale: las apps, las pantallas, los accesos y los ajustes. `hay`: el de `ajustesQueHay` (ui/ajustes/que-hay.js). Un ajuste que es
// todo su apartado (Idioma) saldría dos veces: se queda la pantalla, que se encuentra también con las palabras de él.
export function partesDeLaApp(idioma, { perfil, hay }) {
  const deUnGrupo = (acceso) => deIconos(idioma, gruposDeLaApp(idioma, perfil).filter(({ clave }) => (clave === ACCESOS.clave) === acceso));
  const ajustes = deAjustes(idioma, hay);
  const pantallas = dePantallas(idioma).map((pantalla) => {
    const mismo = ajustes.find(({ destino, etiqueta }) => destino === pantalla.destino && etiqueta === pantalla.etiqueta);
    return mismo ? { ...pantalla, otras: `${pantalla.otras} ${mismo.otras}`, sustituyeA: mismo.id } : pantalla;
  });
  const sustituidos = pantallas.map(({ sustituyeA }) => sustituyeA);
  return [deUnGrupo(false), pantallas, deUnGrupo(true), ajustes.filter(({ id }) => !sustituidos.includes(id))];
}

// En cada parte, delante los que se llaman como lo escrito (logica/buscar-por-palabras.js).
export const buscarEnLaApp = (texto, idioma, que) => partesDeLaApp(idioma, que).flatMap((parte) => buscarPorPalabras(texto, parte));
