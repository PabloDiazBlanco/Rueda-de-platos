// ---------- ui/comun/numeros.js ----------
// Los números de las piezas que se tocan (`MasMenos`, `LineaArrastrable`): escribirlos con la coma o el punto del idioma, leer los que teclea la
// persona y moverlos de paso en paso. Sin React ni imports, para que validacion/ lo pruebe tal cual (validacion/piezas-pruebas.js).

// No todos los navegadores traen los datos de formato de gallego y euskera (algunos solo incluyen los
// idiomas «grandes»): entonces Intl cae al inglés y saldría «5,842.5 kg» en mitad de una pantalla en euskera. Si el
// idioma no está, los números usan el formato español (el mismo separador decimal y de miles que el gallego y el euskera).
export const LOCALES = { es: "es-ES", en: "en-GB", ca: "ca-ES", gl: "gl-ES", eu: "eu-ES" };
const soportados = {};
export function soportado(locale) {
  if (soportados[locale] === undefined) {
    try {
      soportados[locale] = Intl.DateTimeFormat.supportedLocalesOf([locale]).length > 0 && Intl.NumberFormat.supportedLocalesOf([locale]).length > 0;
    } catch (e) {
      soportados[locale] = false;
    }
  }
  return soportados[locale];
}
export const localeDe = (idioma) => {
  const l = LOCALES[idioma] || "es-ES";
  return soportado(l) ? l : "es-ES";
};

// Número con los separadores del idioma (6.420 / 6,420; 61,3 / 61.3) y como mucho `decimales`.
export function formatoNumero(n, idioma, decimales = 1) {
  if (n === null || n === undefined || n === "" || Number.isNaN(Number(n))) return "";
  return new Intl.NumberFormat(localeDe(idioma), { maximumFractionDigits: decimales }).format(Number(n));
}

// El de una casilla en la que se escribe: sin el punto de los miles, que al volver a leerlo parecería un decimal.
export function numeroEditable(n, idioma, decimales = 0) {
  if (n === null || n === undefined) return "";
  return new Intl.NumberFormat(localeDe(idioma), { maximumFractionDigits: decimales, useGrouping: false }).format(n);
}

// Lo que ha escrito la persona, con coma o con punto en cualquier idioma: el teclado del móvil pone el suyo. `null` si no es un número. Donde no
// hay decimales, «1.800» son mil ochocientos y no casi dos.
export function leerNumero(texto, decimales = 2) {
  let limpio = String(texto ?? "").replace(/\s/g, "");
  if (decimales === 0 && /^\d{1,3}([.,]\d{3})+$/.test(limpio)) limpio = limpio.replace(/[.,]/g, "");
  limpio = limpio.replace(",", ".");
  return /^(\d+\.?\d*|\.\d+)$/.test(limpio) ? Number(limpio) : null;
}

// Cuántos decimales pide un paso: 5 → 0; 0,5 → 1; 0,25 → 2.
export function decimalesDe(paso) {
  const [, decimales = ""] = String(paso).split(".");
  return decimales.length;
}

// Quita la cola de los decimales binarios (0,1 + 0,2).
export const redondear = (n, decimales) => Number(n.toFixed(decimales));
export const entre = (n, min, max) => Math.min(max, Math.max(min, n));

// Al paso más cercano, contando los pasos desde el 0, y dentro de los límites.
export const alPaso = (n, { min, max, paso }) => entre(redondear(Math.round(n / paso) * paso, decimalesDe(paso)), min, max);

// Lo que da tocar + (`sentido` 1) o − (`sentido` -1). De un número que no cae en un paso va al siguiente que sí: 183, de 5 en 5, sube a 185 y baja
// a 180. El margen evita que un 7,25 guardado como 7,2500000001 se quede donde estaba.
export function siguientePaso(n, sentido, { min, max, paso }) {
  const pasos = n / paso;
  const siguiente = sentido > 0 ? Math.floor(pasos + 1e-6) + 1 : Math.ceil(pasos - 1e-6) - 1;
  return entre(redondear(siguiente * paso, decimalesDe(paso)), min, max);
}

// Por dónde empieza lo que aún está sin contestar si no se dice otra cosa: por el medio, que no empuja hacia ningún lado. Sin
// límite por arriba no hay medio: por el de abajo.
export const elMedio = ({ min, max, paso }) => (Number.isFinite(max) ? alPaso((min + max) / 2, { min, max, paso }) : min);
