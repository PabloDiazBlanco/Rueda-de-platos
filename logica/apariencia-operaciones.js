// ---------- La apariencia de la app como operación del motor de sincronización ----------
// Cómo ha puesto cada persona su pantalla de inicio. Va dentro de los datos principales, en `apariencia` (documentacion/diccionario-datos.md, §5.8):
//   { orden: { ventanas: [[claves], …], barra: [claves] }, fondo: { cual, dibujos }, aspecto: { el muñeco: logica/avatar.js } }
// Todo es opcional. Que un campo falte es «como viene de serie». `null` es «lo volvió a poner como estaba»: se pinta igual, pero deja su sello, para
// ganar a un cambio más viejo que llegue después desde otro aparato.
//
// Cada campo se manda entero y lleva su sello: el fondo que se cambia en un aparato y el orden que se cambia en otro se quedan los dos. Si los dos
// ordenan los iconos, se queda entero el orden del último, porque mezclar dos daría uno que no ha hecho nadie. Y con el muñeco pasa igual.
import { aspectoCon, aspectoPuesto, DE_SERIE, formaDeAspecto } from "avatar";
import { CLAVE_DATOS, camposEditados, datosDeEdicion, datosNuevos, editarCampos } from "datos-operaciones";
import { sinVentanasVacias } from "inicio-disposicion";
import { iguales } from "sincro-sellos";
import { APLICADA, HECHA } from "sincro-operaciones";

const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const sonClaves = (x) => Array.isArray(x) && x.every((clave) => typeof clave === "string" && clave.length > 0);

// Lo guardado, o nada si no hay (o si no es lo que tiene que ser). `data`: data-v1.
export const aparienciaDe = (data) => (esObjeto(data && data.apariencia) ? data.apariencia : {});

const rutaApariencia = (campo) => `apariencia.${campo}`;

// La forma de cada campo que esta copia conoce. Uno que no conoce se guarda sin mirarlo: lo manda una versión más nueva de la app desde otra pestaña,
// que comparte la cola, y no es esta quien tiene que tirarlo.
const FORMAS = {
  orden: (o) => esObjeto(o) && Array.isArray(o.ventanas) && o.ventanas.every(sonClaves) && sonClaves(o.barra),
  fondo: (f) => esObjeto(f) && typeof f.cual === "string" && f.cual.length > 0 && typeof f.dibujos === "boolean",
  aspecto: formaDeAspecto,
};
const tieneSuForma = ([campo, valor]) => valor === null || !Object.prototype.hasOwnProperty.call(FORMAS, campo) || FORMAS[campo](valor);

export const OPERACIONES_APARIENCIA = {
  // { cambios }: los campos que cambian, cada uno entero, o `null` para volver a lo de serie. No toca el perfil ni lo crea, así que no pasa por los
  // objetivos ni por el historial de decisiones. Lo de un campo que no tiene sentido es un fallo del código, y lanza.
  editarApariencia: {
    claves: () => [CLAVE_DATOS],
    datos: (a) => datosDeEdicion(a, rutaApariencia),
    aplicar(estados, a, ctx) {
      const campos = camposEditados(a, "editarApariencia");
      if (!campos.cambios.every(tieneSuForma)) throw new Error("editarApariencia: un campo no tiene su forma");
      const doc = esObjeto(estados[CLAVE_DATOS]) ? estados[CLAVE_DATOS] : datosNuevos();
      const r = editarCampos(aparienciaDe(doc), doc, campos, ctx, rutaApariencia);
      return r.cambia ? { resultado: APLICADA, estados: { [CLAVE_DATOS]: { ...r.doc, apariencia: r.objeto } } } : { resultado: HECHA };
    },
  },
};

// La operación que deja la apariencia con esos `cambios`, o null si ya está así. Para ella, `null` y que el campo no exista son lo mismo: volver a
// como estaba, en una cuenta que nunca ha cambiado nada, no escribe. `actual`: data-v1 tal como se ve.
export function opApariencia(actual, cambios) {
  const hay = aparienciaDe(actual);
  const nuevos = Object.entries(cambios).filter(([campo, valor]) => !iguales(hay[campo] ?? null, valor ?? null));
  return nuevos.length ? { nombre: "editarApariencia", args: { cambios: Object.fromEntries(nuevos) } } : null;
}

// Ordenar los iconos. `movimiento(orden, catalogo)`: uno de los de logica/inicio-disposicion.js, con lo suyo ya puesto, que se hace sobre lo que hay en
// `actual`. Devuelve lo que diga él (`{ orden }`, `{ motivo }` o `{}`) y la `operacion` que lo guarda, o null si no hay nada que guardar.
export function opOrdenar(actual, catalogo, movimiento) {
  const hecho = movimiento(aparienciaDe(actual).orden, catalogo);
  return { ...hecho, operacion: hecho.orden ? opApariencia(actual, { orden: sinVentanasVacias(hecho.orden) }) : null };
}

// Cambiar el muñeco. `cambios`: los de `aspectoCon` (logica/avatar.js). Tocar lo que ya estaba puesto no escribe.
export function opAspecto(actual, cambios) {
  const nuevo = aspectoCon(aparienciaDe(actual).aspecto, avatarDeAntes(actual), cambios);
  return nuevo && opApariencia(actual, { aspecto: nuevo });
}
const avatarDeAntes = (data) => data && data.perfil && data.perfil.avatar;

// El muñeco de quien acaba de crear su perfil: el de serie, que ya es el que ve, pero guardado. Si no se guardara, una copia de la app de antes de esta tanda
// abierta en otro aparato completaría `perfil.avatar` según el sexo, y el muñeco le cambiaría solo. Si ya tiene uno, elegido o de los de antes, null.
export function opAspectoDeSerie(actual) {
  const puesto = aspectoPuesto(aparienciaDe(actual).aspecto, avatarDeAntes(actual));
  return puesto === DE_SERIE ? opApariencia(actual, { aspecto: DE_SERIE }) : null;
}

// Volver a como estaba al principio: el orden, las ventanas, los accesos directos y el fondo. El avatar no es del inicio y se queda. Si hay algo que
// quitar van los dos campos, también el que aquí ya está de serie: otro aparato pudo cambiarlo antes sin conexión, y sin su sello aparecería después,
// cuando la persona ya ha dicho que quiere el del primer día. Sin nada que quitar, no se escribe.
export function opInicioDeSerie(actual) {
  const cambios = { orden: null, fondo: null };
  return opApariencia(actual, cambios) && { nombre: "editarApariencia", args: { cambios } };
}
