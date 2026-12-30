// ---------- El muñeco de cada persona ----------
// Qué se puede elegir y qué muñeco toca pintar. Sin género (decisión de Pablo): cualquier opción vale para cualquiera, nada se separa en «de mujer» o «de
// hombre» y no se mira el sexo del perfil, que solo sirve para calcular las calorías. Cómo se dibuja cada opción, en ui/avatar/.
//
// Se guarda en `apariencia.aspecto` de los datos principales (logica/apariencia-operaciones.js):
//   { piel: "media", corte: "coleta", tipo: "liso", colorPelo: "castano", cara: ["gafas"], ropa: "camiseta", colorRopa: "verde" }
// Son palabras y no números para que añadir un color en medio de la lista no le cambie el suyo a nadie. Una palabra de aquí no se cambia ni se quita: hay
// cuentas que la tienen guardada. Las listas van en el orden en el que se enseñan.

export const OPCIONES = {
  piel: ["muy-clara", "clara", "media", "morena", "oscura", "muy-oscura"],
  corte: ["rapado", "corto", "media-melena", "melena", "coleta", "mono", "trenzas", "cresta"], // «mono» es moño, sin la eñe
  tipo: ["liso", "ondulado", "rizado", "afro"],
  colorPelo: ["negro", "castano-oscuro", "castano", "rubio", "pelirrojo", "gris", "rosa", "azul"],
  cara: ["sombra", "raya", "labios", "colorete", "pecas", "barba", "bigote", "gafas"], // la única de la que se eligen varias, o ninguna
  ropa: ["camiseta", "sudadera", "tirantes", "chaqueta"],
  colorRopa: ["verde", "mostaza", "azul", "rojo", "morado", "gris"],
};

const fijo = (aspecto) => Object.freeze({ ...aspecto, cara: Object.freeze(aspecto.cara) });

// El de quien no ha elegido ninguno: el del boceto.
export const DE_SERIE = fijo({ piel: "morena", corte: "media-melena", tipo: "rizado", colorPelo: "negro", cara: ["gafas"], ropa: "sudadera", colorRopa: "verde" });

const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);

// Lo guardado, listo para pintar: lo que no se conoce (lo ha elegido una versión más nueva de la app en otro aparato, o está estropeado) cae a lo de
// serie. Devuelve otro objeto y no toca el guardado: escribirlo así le quitaría a esa persona lo que eligió en el otro aparato. En la cara, lo que no se
// conoce se salta sin poner nada en su lugar, porque ahí no elegir nada también es una elección.
export function normalizar(guardado) {
  const hay = esObjeto(guardado) ? guardado : {};
  const uno = (campo) => (OPCIONES[campo].includes(hay[campo]) ? hay[campo] : DE_SERIE[campo]);
  return {
    piel: uno("piel"), corte: uno("corte"), tipo: uno("tipo"), colorPelo: uno("colorPelo"),
    cara: Array.isArray(hay.cara) ? OPCIONES.cara.filter((cosa) => hay.cara.includes(cosa)) : DE_SERIE.cara,
    ropa: uno("ropa"), colorRopa: uno("colorRopa"),
  };
}

// ---------- Los de antes ----------
// Hasta la tanda 4 del inicio nuevo solo había dos, y se elegía en el alta: `perfil.avatar`, «mujer» (con coleta) u «hombre» (con el pelo corto). Ese campo
// no se toca, porque una copia vieja de la app lo sigue leyendo; el muñeco se deduce de él al leer, y no se escribe nada.
//
// Quien lo tenga lo ve igual que siempre hasta que lo cambie, y por eso se pinta con su dibujo de entonces (ui/avatar/de-antes.jsx). Estas opciones son
// las más parecidas de ahora: por dónde empieza a cambiarlo.
const DE_ANTES = Object.fromEntries([["mujer", "coleta"], ["hombre", "corto"]].map(([avatar, corte]) =>
  [avatar, fijo({ piel: "clara", corte, tipo: "liso", colorPelo: "negro", cara: [], ropa: "camiseta", colorRopa: "verde" })]));

// El que le toca a quien tenía ese `perfil.avatar`, o null si no es ninguno de los dos.
export const desdeElAntiguo = (avatar) => (avatar === "mujer" || avatar === "hombre" ? DE_ANTES[avatar] : null);

// ¿Es uno de los de antes, sin cambiar? Se mira que sea ese mismo objeto y no lo que lleva dentro: en cuanto se cambia algo hay otro objeto, y ya se pinta
// con los dibujos de ahora. Así no hace falta ninguna marca, que acabaría guardada en la cuenta.
export const esElDeAntes = (aspecto) => aspecto === DE_ANTES.mujer || aspecto === DE_ANTES.hombre;

// El muñeco que se pinta. `guardado`: `apariencia.aspecto`, si hay; `antiguo`: `perfil.avatar`, si hay.
export const aspectoPuesto = (guardado, antiguo) => (esObjeto(guardado) ? normalizar(guardado) : desdeElAntiguo(antiguo) || DE_SERIE);

// ---------- Elegir ----------
// ¿Se nota el tipo de pelo con este corte? Rapado, no.
export const tieneTipo = (corte) => corte !== "rapado";

// De la cara se eligen varias a la vez: tocar una la pone, y tocarla otra vez la quita.
export const conCosaDeLaCara = (cara, cosa) => (cara.includes(cosa) ? cara.filter((otra) => otra !== cosa) : [...cara, cosa]);

// ---------- Lo que se guarda ----------
// La forma que tiene que tener, que es lo que comprueba la operación que lo guarda: una palabra en cada campo y una lista de palabras en la cara. No se mira
// que la palabra sea de las de aquí, ni que no haya campos de más: con la cola del motor compartida entre pestañas, lo que ha elegido una versión más nueva
// de la app puede pasar por esta, y no es ella quien tiene que tirarlo.
const esPalabra = (x) => typeof x === "string" && x.length > 0;
const tieneSuForma = (campo, valor) => (campo === "cara" ? Array.isArray(valor) && valor.every(esPalabra) : esPalabra(valor));
export const formaDeAspecto = (aspecto) => esObjeto(aspecto) && Object.keys(OPCIONES).every((campo) => tieneSuForma(campo, aspecto[campo]));

// Lo que hay que guardar para cambiar `cambios` ({ corte: "melena" }, o { cara: [todas las que se lleva] }), o null si ya se ve así. `guardado` y
// `antiguo`, como en `aspectoPuesto`. Se guarda siempre entero: con solo lo tocado, lo demás dependería de cuál sea el de serie en cada versión de la app.
// Se parte de lo guardado tal cual, y no de lo que se pinta: así, cambiar aquí el corte no se lleva por delante un sombrero o un color de pelo que solo
// conoce la app más nueva del otro aparato. Lo que no tiene su forma sí se arregla, o no se podría volver a guardar.
export function aspectoCon(guardado, antiguo, cambios) {
  const puesto = aspectoPuesto(guardado, antiguo), hay = esObjeto(guardado) ? guardado : {};
  if (Object.entries(cambios).every(([campo, valor]) => seVeIgual(campo, puesto[campo], valor))) return null;
  const sano = Object.keys(OPCIONES).map((campo) => [campo, tieneSuForma(campo, hay[campo]) ? hay[campo] : puesto[campo]]);
  const nuevo = { ...hay, ...Object.fromEntries(sano), ...cambios };
  return cambios.cara ? { ...nuevo, cara: [...cambios.cara, ...deOtraVersion(hay.cara)] } : nuevo;
}
const seVeIgual = (campo, uno, otro) => (campo === "cara" ? uno.length === otro.length && uno.every((cosa) => otro.includes(cosa)) : uno === otro);
const deOtraVersion = (cara) => (tieneSuForma("cara", cara) ? cara.filter((cosa) => !OPCIONES.cara.includes(cosa)) : []);

// Uno al azar. `sorteo()` da un número de 0 a 1 sin llegar a 1, como Math.random: en las pruebas, siempre los mismos. Cada cosa de la cara tiene su propio
// sorteo y sale pocas veces, para que lo normal sea que salgan una o dos y no una cara llena.
const SALE_EN_LA_CARA = 0.22;
export function alAzar(sorteo) {
  const una = (campo) => OPCIONES[campo][Math.floor(sorteo() * OPCIONES[campo].length)];
  return {
    piel: una("piel"), corte: una("corte"), tipo: una("tipo"), colorPelo: una("colorPelo"),
    cara: OPCIONES.cara.filter(() => sorteo() < SALE_EN_LA_CARA),
    ropa: una("ropa"), colorRopa: una("colorRopa"),
  };
}
