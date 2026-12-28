// ---------- ui/ajustes/idioma.jsx ----------
// Ajustes › Idioma: los cinco, a la vista, cada uno con su bandera y escrito en su propia lengua. Se aplica al tocarlo.
import React, { useState } from "react";
import { guardarIdiomaLocal, IDIOMAS_DISPONIBLES } from "i18n";
import { Apartado, FilaElegible, Grupo } from "./filas.jsx";

// El que sale como puesto. Uno que esta copia de la app no conoce (se ha elegido en otro aparato, con una más nueva) se ve en español, que es en lo que
// están entonces los textos (`t`, logica/i18n.js). Sin esto, Ajustes no abriría, y es donde se cambia.
export const idiomaPuesto = (idioma) => IDIOMAS_DISPONIBLES.find((i) => i.key === idioma) || IDIOMAS_DISPONIBLES[0];

// ---------- Bandera de un idioma, dibujada a mano en SVG ----------
// No se usan los emoji de bandera (🇪🇸, 🇬🇧...) a propósito: catalán, gallego y euskera no tienen
// código de país ISO, así que su emoji de bandera no existe — y aunque se construyera "a mano" con
// las secuencias de subdivisión de Unicode, no son secuencias reconocidas oficialmente (RGI) fuera
// de las de Reino Unido, así que no se pintarían como bandera en la mayoría de sistemas (aparecería
// un icono roto o nada). Dibujarlas en SVG garantiza que se vean igual en cualquier navegador.
// Las banderas autonómicas (Senyera, la de Galicia, la Ikurriña) son las oficiales de cada
// comunidad, no símbolos partidistas — mismo criterio que usan las webs de sus propios gobiernos.
function FlagIcon({ lang, size = 20 }) {
  const w = Math.round(size * 1.5);
  const vb = "0 0 30 20";
  const wrapStyle = { borderRadius: 3, display: "block", flexShrink: 0 };
  if (lang === "es") {
    return (
      <svg width={w} height={size} viewBox={vb} style={wrapStyle} aria-hidden="true">
        <rect width="30" height="20" fill="#AA151B" />
        <rect y="5" width="30" height="10" fill="#F1BF00" />
      </svg>
    );
  }
  if (lang === "en") {
    return (
      <svg width={w} height={size} viewBox={vb} style={wrapStyle} aria-hidden="true">
        <rect width="30" height="20" fill="#00247D" />
        <line x1="0" y1="0" x2="30" y2="20" stroke="#fff" strokeWidth="4" />
        <line x1="30" y1="0" x2="0" y2="20" stroke="#fff" strokeWidth="4" />
        <line x1="0" y1="0" x2="30" y2="20" stroke="#CF142B" strokeWidth="1.8" />
        <line x1="30" y1="0" x2="0" y2="20" stroke="#CF142B" strokeWidth="1.8" />
        <line x1="15" y1="0" x2="15" y2="20" stroke="#fff" strokeWidth="6" />
        <line x1="0" y1="10" x2="30" y2="10" stroke="#fff" strokeWidth="6" />
        <line x1="15" y1="0" x2="15" y2="20" stroke="#CF142B" strokeWidth="3" />
        <line x1="0" y1="10" x2="30" y2="10" stroke="#CF142B" strokeWidth="3" />
      </svg>
    );
  }
  if (lang === "ca") {
    return (
      <svg width={w} height={size} viewBox={vb} style={wrapStyle} aria-hidden="true">
        <rect width="30" height="20" fill="#FCDD09" />
        {[1, 3, 5, 7].map((i) => (
          <rect key={i} y={(20 / 9) * i} width="30" height={20 / 9} fill="#DA121A" />
        ))}
      </svg>
    );
  }
  if (lang === "gl") {
    return (
      <svg width={w} height={size} viewBox={vb} style={wrapStyle} aria-hidden="true">
        <rect width="30" height="20" fill="#fff" />
        <line x1="0" y1="0" x2="30" y2="20" stroke="#0090C4" strokeWidth="5" />
      </svg>
    );
  }
  if (lang === "eu") {
    return (
      <svg width={w} height={size} viewBox={vb} style={wrapStyle} aria-hidden="true">
        <rect width="30" height="20" fill="#D52B1E" />
        <line x1="0" y1="0" x2="30" y2="20" stroke="#009B48" strokeWidth="4.5" />
        <line x1="30" y1="0" x2="0" y2="20" stroke="#009B48" strokeWidth="4.5" />
        <line x1="15" y1="0" x2="15" y2="20" stroke="#fff" strokeWidth="5" />
        <line x1="0" y1="10" x2="30" y2="10" stroke="#fff" strokeWidth="5" />
      </svg>
    );
  }
  return null;
}

// `perfil` va también como segundo argumento de `onSave`: así se manda solo el idioma (ui/estado/perfil.js, `savePerfil`).
export function IdiomaView({ perfil, onSave, params, idioma }) {
  const puesto = idiomaPuesto(idioma).key;
  const [alEntrar] = useState(puesto); // la fila a la que lleva el buscador, que no salta a otra al elegir
  function elegir(nuevo) {
    guardarIdiomaLocal(nuevo);
    onSave({ ...perfil, idioma: nuevo }, perfil);
  }
  return (
    <Apartado params={params}>
      <Grupo>
        {IDIOMAS_DISPONIBLES.map(({ key, label }) => (
          <FilaElegible
            key={key} ajuste={key === alEntrar ? "idioma" : undefined} icono={<FlagIcon lang={key} size={17} />} titulo={label} lengua={key}
            elegida={key === puesto} onClick={() => elegir(key)}
          />
        ))}
      </Grupo>
    </Apartado>
  );
}
