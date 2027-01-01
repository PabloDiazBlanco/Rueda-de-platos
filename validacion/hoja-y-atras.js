// La hoja y lo que hace «atrás», cargados a la vez: cada `cargarApp` trae su propia copia de cada archivo, y por separado «atrás» no vería la hoja que
// se ha pintado. Lo carga validacion/piezas-pruebas.js. No forma parte de la app.
export { HojaInferior } from "../ui/comun/hoja.jsx";
export { cerrarLaUltima } from "../ui/comun/atras.js";
