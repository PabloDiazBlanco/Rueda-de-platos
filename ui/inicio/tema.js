// ---------- ui/inicio/tema.js ----------
// Los colores del inicio: el de cada icono y los de las carpetas. No son variables del tema de la app (las de Shell, ui/marco/cabecera.jsx) sino
// los de una ilustración, como los de la nevera (ui/despensa/tema.js): cada cosa tiene el suyo, y es el mismo en el inicio y dentro de su carpeta.
// Salen del boceto que aprobó Pablo («Mis dibujos», de color liso).

// Por el nombre del dibujo (ui/inicio/dibujos.jsx).
export const COLOR_ICONO = {
  menu: "#2f8558",
  nevera: "#3389c9",
  compra: "#e88f22",
  cocino: "#dd5f37",
  platos: "#7f9730",
  combos: "#8659b8",
  alimentos: "#d2484f",
  pesas: "#36424b",
  rutinas: "#d47a2c",
  ejercicios: "#6159bd",
  historial: "#2f8d9d",
  progreso: "#2f8a5a",
  peso: "#418479",
  sueno: "#434d9c",
  pasos: "#df7b31",
  periodo: "#d6566f",
  informes: "#5563c0",
  resumen: "#2b7da3", // Cruzados
  piezas: "#cf5b7d", // Constructor
  premium: "#e2a01f",
  // Los cuatro de la barra no llevan color en ella, pero sí si la persona los saca a una ventana.
  perfil: "#2f8d63",
  avatar: "#d9704c",
  ajustes: "#6d7771",
  ayuda: "#2f86c8",
};

export const COLOR_CARPETA = {
  borde: "#d5cdb4",
  hoja: "#f6f2e6", // la carpeta abierta
  velo: "rgba(31,49,38,0.62)", // lo que oscurece el resto, que además se desenfoca (`DESENFOQUE`, carpeta.jsx)
};

// El contorno de cada icono mientras se ordenan.
export const COLOR_ORDENAR = { guiones: "#a49b7d", guionesDeLaBarra: "rgba(255,255,255,0.5)" };

export const COLOR_AVISO = "#c2452d"; // el punto rojo

// La sombra, del marrón del papel, de lo que parece posado encima.
export const SOMBRA = {
  icono: "0 5px 10px -4px rgba(60,54,36,0.5)",
  carpeta: "0 5px 10px -5px rgba(60,54,36,0.45)",
  barra: "0 8px 22px -8px rgba(60,54,36,0.5)", // las de las áreas (ui/marco/barra-inferior.jsx)
};
