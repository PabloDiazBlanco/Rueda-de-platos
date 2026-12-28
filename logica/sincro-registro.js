// ---------- Sincronización entre aparatos (R4): el registro de la app ----------
// Las claves y las operaciones que lleva el motor de sincronización (logica/sincro-motor.js), juntas en un solo sitio. Lo
// crea auth-bootstrap.jsx al entrar (`iniciarMotor`) y lo usa validacion/ tal cual, para que las pruebas de dos aparatos
// prueben exactamente el registro de la app y no una copia que se pueda quedar atrás (subtarea S2b; hasta entonces el
// registro se montaba dentro de auth-bootstrap.jsx, que validacion/ no puede importar).
//
// Qué lleva (documentacion/sincronizacion.md, «Qué claves van ya por el motor»):
// - el sueño, los pasos y los favoritos de los informes (logica/cuerpo-diario.js, desde S1b);
// - los datos principales, `data-v1` (logica/datos-operaciones.js, desde S2b);
// - cómo ha puesto cada persona su inicio, que también va en `data-v1` (logica/apariencia-operaciones.js);
// - el entreno: el catálogo, el índice, el borrador y los meses, estos con plantilla (logica/entreno-operaciones.js, desde
//   S3b);
// - los menús completo y simple y sus historiales (logica/menu-operaciones.js, desde S4a);
// - la despensa, y lo que toca a la vez data-v1 y la despensa (logica/despensa-operaciones.js, desde S4b);
// - las comidas hechas por meses, con plantilla, y la mudanza de las de data-v1 (logica/comidas-meses.js, desde S5b).
// - el período, con su permiso propio (logica/periodo.js, desde la etapa 6 de la auditoría).
// Con S4b ya no queda ninguna clave de la nube fuera del motor. Este módulo se carga con un import dinámico junto con el motor
// (auth-bootstrap.jsx, `cargarModulosMotor`), y con él los de las áreas.
import { crearRegistro } from "sincro-operaciones";
import { CLAVES_CUERPO, OPERACIONES_CUERPO } from "cuerpo-diario";
import { CLAVES_DATOS, OPERACIONES_DATOS } from "datos-operaciones";
import { OPERACIONES_APARIENCIA } from "apariencia-operaciones";
import { CLAVES_ENTRENO, PATRONES_ENTRENO, OPERACIONES_ENTRENO } from "entreno-operaciones";
import { CLAVES_MENUS, OPERACIONES_MENUS } from "menu-operaciones";
import { CLAVES_DESPENSA, OPERACIONES_DESPENSA } from "despensa-operaciones";
import { PATRONES_COMIDAS, OPERACIONES_COMIDAS_MESES } from "comidas-meses";
import { CLAVES_PERIODO, OPERACIONES_PERIODO } from "periodo";

// Las áreas que van por el motor, cada una con sus claves y sus operaciones.
export const AREAS_DEL_MOTOR = Object.freeze([
  { area: "cuerpo", claves: CLAVES_CUERPO, operaciones: OPERACIONES_CUERPO },
  { area: "datos", claves: CLAVES_DATOS, operaciones: OPERACIONES_DATOS },
  { area: "apariencia", claves: {}, operaciones: OPERACIONES_APARIENCIA },
  { area: "entreno", claves: CLAVES_ENTRENO, patrones: PATRONES_ENTRENO, operaciones: OPERACIONES_ENTRENO },
  { area: "menus", claves: CLAVES_MENUS, operaciones: OPERACIONES_MENUS },
  { area: "despensa", claves: CLAVES_DESPENSA, operaciones: OPERACIONES_DESPENSA },
  { area: "comidas", claves: {}, patrones: PATRONES_COMIDAS, operaciones: OPERACIONES_COMIDAS_MESES },
  { area: "periodo", claves: CLAVES_PERIODO, operaciones: OPERACIONES_PERIODO },
]);

// Junta las áreas en un registro. Una clave o una operación con el mismo nombre en dos áreas es un fallo del código:
// con un `{ ...a, ...b }` a secas, la segunda taparía a la primera sin que nadie lo notara, y las operaciones de la cola
// con ese nombre se aplicarían con el código de otra (una operación nunca cambia de significado: §5.1, regla 7). Por eso
// lanza, y el motor no arranca (la carga falla como sin conexión y validacion/ lo marca en rojo).
// Las claves con plantilla (`patrones`, los meses del entreno desde S3) también se juntan, y una clave fija de cualquier área
// que encaje en el patrón de otra (o de la suya) también lanza: el motor la daría por fija y por plantilla a la vez, y una
// misma clave tendría dos migraciones. Desde S5b hay dos patrones (los meses del entreno y los de las comidas), con prefijos distintos (`entreno-`, `comidas-`): esto no
// comprueba que dos patrones no se solapen (ganaría el primero), así que un patrón nuevo tiene que llevar su prefijo propio.
export function juntarAreas(areas) {
  const claves = {};
  const operaciones = {};
  const patrones = [];
  for (const { area, claves: c, patrones: p, operaciones: o } of areas) {
    for (const [nombre, def] of Object.entries(c || {})) {
      if (Object.prototype.hasOwnProperty.call(claves, nombre)) throw new Error(`La clave ${nombre} está en dos áreas del motor (la segunda, ${area})`);
      claves[nombre] = def;
    }
    for (const x of p || []) patrones.push({ ...x, area });
    for (const [nombre, def] of Object.entries(o || {})) {
      if (Object.prototype.hasOwnProperty.call(operaciones, nombre)) throw new Error(`La operación ${nombre} está en dos áreas del motor (la segunda, ${area})`);
      operaciones[nombre] = def;
    }
  }
  for (const nombre of Object.keys(claves)) {
    const p = patrones.find((x) => x.patron instanceof RegExp && x.patron.test(nombre));
    if (p) throw new Error(`La clave ${nombre} encaja en un patrón del motor (el del área ${p.area})`);
  }
  return { claves, patrones: patrones.map(({ area, ...x }) => x), operaciones };
}

// El registro del motor de la app (sincro-operaciones.js, `crearRegistro`).
export function registroDeLaApp() {
  return crearRegistro(juntarAreas(AREAS_DEL_MOTOR));
}
