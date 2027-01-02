// ---------- ui/cuerpo/tema.js ----------
// Los colores de los dibujos de Cuerpo: el cielo de Sueño, el paseo de Pasos y el baño de Peso. No son variables de tema de la app (las de Shell, en
// ui/marco/cabecera.jsx): son los de una ilustración, como los de la cocina (ui/despensa/tema.js). El azul y el naranja son los de sus iconos en el inicio
// (ui/inicio/tema.js); los de las tarjetas de debajo salen también de aquí, para que se vea que son de lo mismo.

export const CIELO = {
  fondo: "linear-gradient(#242b5e, #434d9c 62%, #8a7fb8)",
  azul: "#434d9c",
  luna: "#f4e6b8",
  ladoOscuro: "#2c3470",      // el círculo de detrás de la luna, con la noche ya apuntada
  estrella: "#fff6d8",
  arco: "rgba(255,255,255,0.18)",
  boton: "rgba(255,255,255,0.15)",
  texto: "#dcd7ee",
  limites: "#cfd2ee",
  marca: "var(--mustard)",          // las 7 h recomendadas
  marcaTexto: "#f5c95f",
  tarjeta: "#dfe1f0",
  // Cuánto se durmió, del menos al más: [fondo del círculo, su número].
  tonos: [["#e4e1f0", "#26302a"], ["#a9aedb", "#26302a"], ["#434d9c", "#ffffff"]],
};

// Las cinco caras, de «fatal» a «genial».
export const CARAS = ["var(--rust)", "#c77b52", "var(--mustard)", "#7fa656", "var(--green)"];

export const PASEO = {
  fondo: "linear-gradient(#a9d8e6, #dff0ea 72%)",
  naranja: "#df7b31",
  naranjaTexto: "#8f4712",
  tarjeta: "#fbe5d3",
  raya: "#8a6414",            // lo que sueles andar
  // Cuánto se anduvo al lado de lo de siempre: menos, lo de siempre y más.
  tonos: [["#fbe5d3", "#26302a"], ["#f3b98d", "#26302a"], ["#df7b31", "#26302a"]],
  sol: "#f5c95f",
  nube: "#ffffff",
  monteLejos: "#b7d3a4",
  monteCerca: "#8fbb80",
  camino: "#e7d3b0",
  bordeCamino: "#d3ba8e",
  barra: "var(--card)",
  tronco: "#8a5a33",
  copas: ["#4f8a57", "#5f9a62"],
  ventana: "#dff0f2",
  casas: [["#f3dfc0", "#b5603c"], ["#e6ecd9", "#4f7d8a"]], // [pared, tejado]
  bandera: "var(--mustard)",
  tinta: "#26302a",
  sombraZapatilla: "#f3d3ba",
};

// Peso: el verde azulado de su báscula (ui/peso/bascula.jsx).
export const BANO = {
  verde: "#418479",
  claro: "#dcefe9",
  rara: "#f0cf8a",            // una pesada que no cuenta
  raraTexto: "#8a6414",
  falta: "#cfc8b0",
  baldosa: "#e9e4d6",
  junta: "#d8d1bd",
};
