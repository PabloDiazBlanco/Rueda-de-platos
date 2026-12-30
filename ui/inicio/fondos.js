// ---------- ui/inicio/fondos.js ----------
// Los ocho fondos del inicio y sus dibujitos, del boceto que aprobó Pablo. Se eligen en Ajustes › Pantalla de inicio › Fondo, y no cambian ninguna otra
// pantalla. Sus colores, como los de los iconos (ui/inicio/tema.js), son los de una ilustración y no los del tema de la app.
import { DIBUJOS, GIRO } from "./trazos.js";

// Por la clave con la que se guarda en la cuenta, que no se cambia nunca. En el orden en que se enseñan.
// - `capas`: lo que se pinta, de CSS, de arriba abajo. `puntos`: motas sueltas que van encima, llenas hasta 1 px del centro y borradas antes de los 2.
// - `oscuro`: los nombres de los iconos, en blanco, y los iconos, con una raya fina (`BORDE_DEL_ICONO`). En todos se tienen que leer los nombres
//   (contraste de 4,5 a 1, también encima de un dibujito): lo comprueba validacion/, con estos colores. Los puntos no cuentan, y por eso comprueba
//   también lo que miden: así no llegan a tapar un trazo de una letra, que además lleva su sombra.
// - `detras`: el color liso que más se le parece, para el borde del punto rojo.
// - `trazo` y `fuerza`: el color de los dibujitos y cuánto se notan.
export const FONDOS = {
  crema: { capas: "#f1ede0", detras: "#f1ede0", trazo: "#49634f", fuerza: 0.075 },
  menta: { capas: "linear-gradient(170deg, #eaf3e8, #bcd8c5)", detras: "#d8e8d9", trazo: "#2f6b4f", fuerza: 0.12 },
  azulejo: {
    capas: "linear-gradient(#ffffffcc 2px, transparent 2px) 0 0 / 44px 30px, linear-gradient(90deg, #ffffffcc 2px, transparent 2px) 0 0 / 44px 30px, linear-gradient(#cfe9e2, #b7ddd3)",
    detras: "#c8e5dd", trazo: "#2f6b4f", fuerza: 0.1,
  },
  mantel: {
    capas: "repeating-linear-gradient(0deg, #d9a44126 0 22px, transparent 22px 44px), repeating-linear-gradient(90deg, #d9a44126 0 22px, transparent 22px 44px), #fdf6e4",
    detras: "#faebcd", trazo: "#8a6420", fuerza: 0.08,
  },
  tarde: { capas: "linear-gradient(175deg, #fbe3bd, #f3b99b 60%, #dd958f)", detras: "#f7ceac", trazo: "#7a3b2c", fuerza: 0.12 },
  cielo: { capas: "linear-gradient(175deg, #e4f1f8, #a9cfe4)", detras: "#cfe4f0", trazo: "#22566f", fuerza: 0.11 },
  gimnasio: {
    puntos: "radial-gradient(#ffffff2e 1px, transparent 1.6px) 0 0 / 13px 13px, radial-gradient(#d9a44155 1px, transparent 1.6px) 6px 7px / 29px 23px",
    capas: "#3a3d38", detras: "#3a3d38", oscuro: true, trazo: "#f1ede0", fuerza: 0.07,
  },
  noche: {
    puntos: "radial-gradient(#ffffffb0 1px, transparent 1.7px) 11px 17px / 71px 83px, radial-gradient(#ffffff70 1px, transparent 1.5px) 40px 52px / 59px 67px",
    capas: "linear-gradient(175deg, #16283a, #2b4660)", detras: "#1e3448", oscuro: true, trazo: "#dbe8f2", fuerza: 0.07,
  },
};
export const FONDO_DE_SERIE = { cual: "crema", dibujos: true };

// ---------- Lo guardado ----------

// Lo guardado (`apariencia.fondo`), con lo que falte o no tenga sentido como de serie. Un fondo que esta copia no conoce se queda con su nombre.
const leer = (guardado) => {
  const { cual, dibujos, ...resto } = guardado && typeof guardado === "object" && !Array.isArray(guardado) ? guardado : {};
  return {
    ...resto,
    cual: typeof cual === "string" && cual ? cual : FONDO_DE_SERIE.cual,
    dibujos: typeof dibujos === "boolean" ? dibujos : FONDO_DE_SERIE.dibujos,
  };
};

// El que se ve: `{ cual, dibujos }`. Uno que esta copia no conoce, elegido en otro aparato con una más nueva, se ve como el de serie.
export function fondoPuesto(guardado) {
  const { cual, dibujos } = leer(guardado);
  return { cual: Object.prototype.hasOwnProperty.call(FONDOS, cual) ? cual : FONDO_DE_SERIE.cual, dibujos };
}

// Lo que hay que guardar al tocar algo (`cambio`: `{ cual }` o `{ dibujos }`), o null si ya se ve así. Lo que no se ha tocado se queda como está
// guardado, también si esta copia no lo conoce.
export function fondoCon(guardado, cambio) {
  const puesto = fondoPuesto(guardado);
  const cambia = Object.entries(cambio).some(([campo, valor]) => puesto[campo] !== valor);
  return cambia ? { ...leer(guardado), ...cambio } : null;
}

// ---------- Los dibujitos ----------
// Los dibujos de los iconos, solo con la línea, repartidos y girados como en el boceto. Son una imagen que se repite: siete de ancho y catorce de alto,
// a su tamaño en cualquier pantalla (estirada, en un ordenador saldrían enormes).
const REPARTIDOS = ["alimentos", "pesas", "sueno", "compra", "periodo", "cocino", "pasos", "peso", "platos", "historial", "nevera", "premium"];
const PASO = 50;
const COLUMNAS = 7;
const FILAS = 14;

function formaEnSvg(forma) {
  if (typeof forma === "string") return `<path d="${forma}"/>`;
  if (forma.length === 3) return `<circle cx="${forma[0]}" cy="${forma[1]}" r="${forma[2]}"/>`;
  const [x, y, ancho, alto, radio] = forma;
  return `<rect x="${x}" y="${y}" width="${ancho}" height="${alto}" rx="${radio}"/>`;
}

// Los de los bordes se pintan en los dos lados, para que al repetirse no quede ninguno cortado.
function mosaico(color, fuerza) {
  const piezas = REPARTIDOS.map((nombre) => `<g id="${nombre}"><g transform="${GIRO[nombre] || "rotate(0)"}">${DIBUJOS[nombre].map(([, forma]) => formaEnSvg(forma)).join("")}</g></g>`);
  const puestos = [];
  for (let fila = 0; fila <= FILAS; fila++) {
    for (let columna = 0; columna <= COLUMNAS; columna++) {
      const [y, x] = [fila % FILAS, columna % COLUMNAS];
      const orden = y * COLUMNAS + x;
      const nombre = REPARTIDOS[(x * 5 + y * 7 + ((y * y) % 5) * 3) % REPARTIDOS.length];
      const giro = ((orden * 47) % 70) - 35;
      const escala = (0.62 + ((orden * 7) % 5) * 0.05).toFixed(2);
      puestos.push(`<use href="#${nombre}" transform="translate(${columna * PASO - 14 + (y % 2) * 24} ${fila * PASO - 8}) rotate(${giro} 20 20) scale(${escala})"/>`);
    }
  }
  const [ancho, alto] = [COLUMNAS * PASO, FILAS * PASO];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}"><defs>${piezas.join("")}</defs>`
    + `<g fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" opacity="${fuerza}">${puestos.join("")}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 50% 0 / ${ancho}px ${alto}px`;
}

// ---------- Cómo se pinta ----------
const SOMBRA_DE_LA_LETRA = "0 1px 3px rgba(0,0,0,0.5)";
// En los oscuros, por dentro del icono: el de «Empezar entreno» es casi del color del fondo, y sin ella parecía un dibujo suelto. En todos igual, para
// que no parezca una marca de ese. Con menos fuerza no llega a 3 a 1 contra el fondo, lo que se pide a lo que no es letra (lo comprueba validacion/).
const BORDE_DEL_ICONO = "inset 0 0 0 1.5px rgba(255,255,255,0.5)";
// Los puntos de las páginas (puntos.jsx) son del color de los nombres; con esta fuerza, los que no son el de la que se está viendo. Con menos tampoco
// llegan a ese 3 a 1.
export const FUERZA_DEL_PUNTO = 0.7;
const hechas = new Map(); // el mosaico son miles de letras, y el inicio se pinta a menudo

// `fondo`: el de `fondoPuesto`. Devuelve lo de detrás de todo (`background`), el color y la sombra de los nombres (`letra`, `sombra`), la raya de los
// iconos si la llevan (`borde`) y `detras`.
export function pintura({ cual, dibujos }) {
  const clave = `${cual} ${dibujos}`;
  if (!hechas.has(clave)) {
    const { puntos, capas, oscuro, detras, trazo, fuerza } = FONDOS[cual];
    hechas.set(clave, {
      background: [dibujos && mosaico(trazo, fuerza), puntos, capas].filter(Boolean).join(", "),
      letra: oscuro ? "#fff" : "var(--ink)", sombra: oscuro ? SOMBRA_DE_LA_LETRA : "none", borde: oscuro ? BORDE_DEL_ICONO : null, detras,
    });
  }
  return hechas.get(clave);
}
