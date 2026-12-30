// ---------- ui/inicio/trazos.js ----------
// Las formas de los dibujos del inicio, de las barras y de Ajustes. Los pinta ui/inicio/dibujos.jsx. Solo datos y sin imports, para que validacion/ compruebe
// que ningún icono pide un dibujo que no existe.

// Cada dibujo son sus piezas, en una rejilla de 48 × 48: [relleno, forma].
// - relleno: "medio", "suave" o "nada".
// - forma: un trazo (el `d` de <path>), un círculo [cx, cy, radio] o un rectángulo [x, y, ancho, alto, radio de las esquinas].
export const DIBUJOS = {
  menu: [
    ["suave", [7, 10, 34, 31, 7]], ["medio", "M7 19v-2a7 7 0 0 1 7-7h20a7 7 0 0 1 7 7v2z"], ["nada", "M16 6v8M32 6v8"],
    ["medio", [16, 27, 2.6]], ["medio", [24, 27, 2.6]], ["medio", [32, 27, 2.6]], ["medio", [16, 34.5, 2.6]], ["medio", [24, 34.5, 2.6]],
  ],
  nevera: [
    ["medio", [11, 5, 26, 37, 6]], ["suave", "M11 19v-8a6 6 0 0 1 6-6h14a6 6 0 0 1 6 6v8z"], ["nada", "M17 11v4M17 24v7M16 42v2M32 42v2"],
  ],
  compra: [
    ["medio", "M12 14h29l-4.5 15.5H16z"], ["nada", "M5 8h5.5l6 27h19"], ["nada", "M21 14l1.5 15M31.5 14L30 29.5"],
    ["medio", [19.5, 39.5, 3]], ["medio", [33, 39.5, 3]],
  ],
  cocino: [
    ["medio", "M9 22h30v11a8 8 0 0 1-8 8H17a8 8 0 0 1-8-8z"], ["suave", [7, 18, 34, 6, 3]],
    ["nada", "M9 29H5M39 29h4M17 6c-3 3 3 5 0 8M24 6c-3 3 3 5 0 8M31 6c-3 3 3 5 0 8"],
  ],
  platos: [
    ["suave", "M14 34V27.5a8 8 0 0 1 1.5-15.3 9.5 9.5 0 0 1 17 0A8 8 0 0 1 34 27.5V34z"], ["medio", [13, 33, 22, 8, 2.5]], ["nada", "M20 27v-4M28 27v-4"],
  ],
  combos: [
    ["medio", [17.5, 24, 11.5]], ["medio", [30.5, 24, 11.5]], ["medio", "M24 14.5a11.5 11.5 0 0 1 0 19 11.5 11.5 0 0 1 0-19z"],
  ],
  alimentos: [
    ["medio", "M24 16c-4-4.5-15.5-3.5-15.5 8.5C8.5 33 14.5 42 19 42c2 0 3-1.2 5-1.2S27 42 29 42c4.5 0 10.5-9 10.5-17.5C39.5 12.5 28 11.5 24 16z"],
    ["medio", "M25 11c0-4 3.5-7 9-6.5 0 4.5-3.5 7.5-9 6.5z"], ["nada", "M24 16c0-2 0-3.5-1-6"],
  ],
  pesas: [
    ["medio", [18, 21, 12, 6, 1]], ["medio", [11, 12, 8, 24, 3.5]], ["medio", [29, 12, 8, 24, 3.5]],
    ["medio", [5.5, 17, 6, 14, 2.5]], ["medio", [36.5, 17, 6, 14, 2.5]],
  ],
  rutinas: [
    ["suave", [9, 9, 30, 33, 6]], ["medio", [16, 5, 16, 9, 3.5]], ["nada", "M16 22h16M16 29h16M16 36h9"],
  ],
  ejercicios: [
    ["medio", [24, 11, 5.5]], ["nada", "M10 22h28M24 22v9M24 31l-7 11M24 31l7 11"], ["medio", [6, 15, 5, 14, 2]], ["medio", [37, 15, 5, 14, 2]],
  ],
  historial: [
    ["medio", [24, 24, 17]], ["suave", [24, 24, 12]], ["nada", "M24 16v8l5.5 3.5"],
  ],
  progreso: [
    ["medio", [8, 30, 8, 11, 2]], ["medio", [20, 24, 8, 17, 2]], ["medio", [32, 18, 8, 23, 2]], ["nada", "M8 21l10-8 7 4L39 7M32.5 6.5H39V13"],
  ],
  peso: [
    ["medio", [7, 8, 34, 33, 9]], ["suave", "M14 25a10 10 0 0 1 20 0z"], ["nada", "M24 25l4-6"], ["medio", [24, 25, 1.4]],
  ],
  sueno: [
    ["medio", "M38 30A17 17 0 1 1 20 8a14 14 0 0 0 18 22z"], ["nada", "M35 7v7M31.5 10.5h7M40 18.5v4M38 20.5h4"],
  ],
  pasos: [
    ["medio", "M6 34V17c3.5 3.5 9 3 11.5-1.5L31 27.5c3.5 2 11 1.5 11 8.5z"], ["suave", [5, 34, 38, 6, 3]],
    ["nada", "M20 24l4-4M25 28l4-4M7 25c4 0 7 2 8 9"],
  ],
  periodo: [
    ["suave", [7, 10, 34, 31, 7]], ["medio", "M7 19v-2a7 7 0 0 1 7-7h20a7 7 0 0 1 7 7v2z"], ["nada", "M16 6v8M32 6v8"],
    ["medio", "M24 22c3.8 4.5 5.7 6.8 5.7 9.5a5.7 5.7 0 0 1-11.4 0c0-2.7 1.9-5 5.7-9.5z"],
  ],
  informes: [
    ["medio", [20.5, 20.5, 14]], ["nada", "M15 26v-5M20.5 26V14.5M26 26v-8"], ["medio", "M30.5 33.5l3-3 8 8a2.1 2.1 0 0 1-3 3z"],
  ],
  resumen: [
    ["suave", [9, 5, 30, 38, 6]], ["medio", [24, 18, 8]], ["medio", "M24 18v-8a8 8 0 0 1 8 8z"], ["nada", "M16 32h16M16 37h9"],
  ],
  piezas: [
    ["medio", [16, 6, 16, 16, 3.5]], ["medio", [7, 25, 16, 16, 3.5]], ["medio", [26, 25, 16, 16, 3.5]],
  ],
  premium: [
    ["medio", "M24 5.5l5.7 11.8 12.9 1.8-9.4 9 2.3 12.9L24 34.8 12.5 41l2.3-12.9-9.4-9 12.9-1.8z"],
  ],
  perfil: [
    ["medio", [24, 24, 18]], ["suave", "M11 36.5c1.5-6.5 7-9.5 13-9.5s11.5 3 13 9.5A18 18 0 0 1 11 36.5z"], ["medio", [24, 18.5, 6.5]],
  ],
  avatar: [
    ["medio", [24, 27, 14]], ["suave", "M9.5 27C8 13 15 7 24 7s16 6 14.5 20C36 20 31 18 27 18c-4 3-13 2-17.5 9z"], ["nada", "M19 28v.1M29 28v.1M19.5 34c2.5 2.5 6.5 2.5 9 0"],
  ],
  ajustes: [
    ["medio", "M37.0 20.4L41.7 21.0L41.7 27.0L37.0 27.6L35.7 30.7L38.7 34.4L34.4 38.7L30.7 35.7L27.6 37.0L27.0 41.7L21.0 41.7L20.4 37.0L17.3 35.7L13.6 38.7L9.3 34.4L12.3 30.7L11.0 27.6L6.3 27.0L6.3 21.0L11.0 20.4L12.3 17.3L9.3 13.6L13.6 9.3L17.3 12.3L20.4 11.0L21.0 6.3L27.0 6.3L27.6 11.0L30.7 12.3L34.4 9.3L38.7 13.6L35.7 17.3z"], ["suave", [24, 24, 6]],
  ],
  ayuda: [
    ["medio", "M15 8h18a9 9 0 0 1 9 9v8a9 9 0 0 1-9 9h-8l-9 8v-8h-1a9 9 0 0 1-9-9v-8a9 9 0 0 1 9-9z"],
    ["nada", "M20 18a4 4 0 1 1 5.7 3.6c-1.2.6-1.7 1.3-1.7 2.6M24 28.8v.1"],
  ],

  // Los de las filas de Ajustes (ui/ajustes/ajustes.jsx), siempre solo con la línea.
  globo: [
    ["medio", [24, 24, 17]], ["nada", "M7 24h34M24 7c6 5 7 11 7 17s-1 12-7 17c-6-5-7-11-7-17s1-12 7-17z"],
  ],
  campana: [
    ["medio", "M10 34c3-3 3.5-6 3.5-13a10.5 10.5 0 0 1 21 0c0 7 .5 10 3.5 13z"], ["nada", "M20 39a4.5 4.5 0 0 0 8 0M24 7V5"],
  ],
  escudo: [
    ["medio", "M24 5l15 5v12c0 10-6 17-15 21C15 39 9 32 9 22V10z"], ["nada", "M17 24l5 5 9.5-10"],
  ],
  papeles: [
    ["suave", "M15 5h13l10 10v23a5 5 0 0 1-5 5H15a5 5 0 0 1-5-5V10a5 5 0 0 1 5-5z"], ["medio", "M28 5v7a3 3 0 0 0 3 3h7z"], ["nada", "M17 23h14M17 29.5h14M17 36h8"],
  ],
};

// Las que van inclinadas.
export const GIRO = { pesas: "rotate(-38 24 24)" };
