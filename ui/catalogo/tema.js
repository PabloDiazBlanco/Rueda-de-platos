// ---------- ui/catalogo/tema.js ----------
// Los colores de los dibujos de la pestaña Platos: la mesa puesta, el plato y sus partes. Como los de la nevera (ui/despensa/tema.js), son los de una
// ilustración y no variables del tema de la app. Salen de los bocetos que aprobó Pablo (34, 42, 43 y 46 de Nutrición).
export const MESA = {
  madera: "#e8d3af",
  veta: "#dcc59d",
  mantel: "#cfdfd1",
  costura: "#ecf3ec",
  cubierto: "#b9bfc2",
  plato: "#ffffff",
  borde: "#e5dcc6",
  fondo: "#f8f4e8", // el de dentro de un platito
};

// Las tres partes del plato de la entrada, y el platito de las grasas.
export const PARTES = { proteina: "#e4ecdf", carbo: "#f0e4d9", verdura: "#eef0da", grasa: "#f3edcb" };

// Las porciones del plato repartido, por orden. Se repiten a partir de la novena: lo que dice cuál es cada una es su dibujo, no el color.
export const PORCIONES = ["#f1e5d9", "#f5ebc9", "#e8d9c2", "#e4ecdf", "#f4dacb", "#dfe8ec", "#eef0da", "#efdcea"];
export const BASTANTE = "#8fb39c"; // el verde a medias de las combinaciones, entre ninguno y el de «Siempre»
export const SIN_NADA = "#ece7d8"; // las comidas que se quedan sin proteína
export const porcionDe = (i, cuantas) => (cuantas > PORCIONES.length && i === cuantas - 1 && i % PORCIONES.length === 0 ? PORCIONES[1] : PORCIONES[i % PORCIONES.length]);
