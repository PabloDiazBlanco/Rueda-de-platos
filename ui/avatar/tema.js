// ---------- ui/avatar/tema.js ----------
// Los colores del muñeco. Son los de una ilustración, como los de la nevera (ui/despensa/tema.js), y no variables del tema de la app: una piel o un pelo
// no cambian con él. Salen del boceto que aprobó Pablo. Los de lo que se elige van por su palabra (logica/avatar.js), una por cada opción.

export const PIEL = {
  "muy-clara": "#fbdfca", clara: "#f0c5a0", media: "#d9a477", morena: "#b67c52", oscura: "#875435", "muy-oscura": "#583624",
};
export const PELO = {
  negro: "#2b211d", "castano-oscuro": "#5d3c28", castano: "#9b6439", rubio: "#dcab55", pelirrojo: "#b84a32", gris: "#a3a8a8", rosa: "#e58bac", azul: "#4c78b8",
};
// El pelo que se confunde con la piel sale en esa piel con el mismo color un tono más claro o más oscuro: sin eso, una melena castaña oscura en la piel más
// oscura era una mancha con ojos. Son las cuatro parejas de color parecido (a 20 de distancia o menos) que además son igual de claras (menos de 10 de
// diferencia). El castaño oscuro en la piel oscura no está: queda a 16, pero es bastante más oscuro que ella y se ve. Se descartó un filete alrededor de la
// cara: el muñeco es todo de colores planos, y con él parecía de otro dibujo.
const OTRO_TONO = { media: { rubio: "#efcf86" }, morena: { castano: "#7f4d29" }, oscura: { castano: "#ab7443" }, "muy-oscura": { "castano-oscuro": "#7f543a" } };
export const tonoDePelo = (colorPelo, piel) => OTRO_TONO[piel]?.[colorPelo] || PELO[colorPelo];

// El rapado deja ver la piel, y así el pelo se le acerca todavía más: en las parejas en las que no se notaría, casi no la deja ver.
const RAPADO = 0.55, RAPADO_TUPIDO = 0.9;
const TUPIDOS = { media: ["rubio"], morena: ["castano"], oscura: ["castano-oscuro", "castano"], "muy-oscura": ["negro", "castano-oscuro"] };
export const fuerzaDelRapado = (colorPelo, piel) => (TUPIDOS[piel]?.includes(colorPelo) ? RAPADO_TUPIDO : RAPADO);

export const ROPA = { verde: "#2f6b4f", mostaza: "#d9a441", azul: "#3b86c8", rojo: "#c2452d", morado: "#6f63c4", gris: "#39444c" };

// Detrás del muñeco, en la pantalla de elegirlo (editor.jsx).
export const ESCENARIO = { pared: "#dfeae0", suelo: "#e2bf8c" };

// Lo que no se elige.
export const DETALLE = {
  suelo: "#000", // la sombra bajo los pies
  pantalon: "#4a5560", zapatilla: "#fffdf7", suela: "#c9c3b2",
  goma: "#d9a441", // la de la coleta, el moño y las trenzas
  costura: "#fff", pliegue: "#000", // encima de cualquier color de ropa, así que van medio transparentes
  tinta: "#26302a", brillo: "#fff", bocaClara: "#f3d9c6",
  sombra: "#7d63b8", raya: "#1c1a18", labios: "#c23a55", colorete: "#e0566a", montura: "#26282a", cristal: "#fff",
};

// Las pecas son más oscuras que la piel, así que en las dos últimas tienen que serlo todavía más, o no se ven.
export const PECAS = { "muy-clara": "#6d3f22", clara: "#6d3f22", media: "#6d3f22", morena: "#5a3019", oscura: "#3a1f10", "muy-oscura": "#26130a" };

// Los del muñeco de antes (ui/avatar/de-antes.jsx).
export const DE_ANTES = {
  piel: "#e8c9a6", mofletes: "#e8a68a", pelo: "#3a3d38", pantalon: "#3a3d38", zapatilla: "#fffdf7", camiseta: "#2f6b4f", cuello: "#9fc1ad", tinta: "#2b2b26", goma: "#d9a441",
};
