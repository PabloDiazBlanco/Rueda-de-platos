// ---------- Alarma de tamaño de data-v1: enterarse antes de que deje de caber ----------
// Módulo de lógica pura (sin JSX, sin React, sin Firebase). Auditoría de datos de noviembre de 2026, R3-a (punto 17 del
// plan de trabajo, local/auditoria-2026-11/).
//
// El problema: Firestore no admite documentos de más de 1 MiB, y los datos principales de una cuenta (perfil, catálogo,
// objetivos, historial de peso, listas) van todos en uno, `data-v1`. Al llegar al tope, lo guardado sigue ahí y se puede
// leer, pero los cambios que lo hagan pasarse se rechazan: se quedan en el aparato, con la cabecera en «Sin guardar» y
// sin decir por qué. Se arregla repartiendo el documento en varios (como las comidas hechas, que van por meses desde R4 ·
// S5), y eso es una migración con sus semanas de trabajo. Esta alarma da ese tiempo: avisa mucho antes del tope.
//
// Desde que las comidas van aparte, llegar aquí es muy improbable (un año de uso son unas decenas de KB, medido en
// validacion/): hace falta un catálogo enorme o un fallo que hinche el documento, y pillar ese fallo es para lo que más
// sirve. Por eso el aviso es para quien mantiene la app y no para quien la usa, que no podría hacer nada con él: hoy sale
// en la consola (auth-bootstrap.jsx); el registro de errores (R18, punto 19) lo mandará a donde se vea.
//
// Solo mide y avisa: nunca frena, cambia ni retrasa una lectura o un guardado.

// El nombre de siempre de los datos principales (CLAVE_DATOS, logica/datos-operaciones.js). Se repite aquí en vez de
// importarlo porque este módulo se carga en el arranque, y aquel trae detrás medio motor de sincronización, que se pide
// aparte; un caso de validacion/ comprueba que son iguales.
export const CLAVE_VIGILADA = "rueda-de-platos:data-v1";

// El tope de un documento de Firestore, en bytes (1 MiB). Cuenta también el nombre del documento y del campo, que aquí no
// llegan a 200 bytes: con el margen del aviso, no cambian nada.
export const TOPE_DOCUMENTO = 1024 * 1024;

// Desde dónde se avisa: 700 KB, algo más de dos tercios del tope. Con el uso normal, lo que queda hasta el tope son años.
export const AVISO_DESDE = 700 * 1024;

// null si lo guardado en `clave` no pasa del aviso (o no es la clave que se vigila), o `{ clave, bytes, tope }`.
// Se mide en **bytes** y no en caracteres, porque así cuenta Firestore: una tilde o una eñe ocupan 2, y un emoji, 4
// (`length` los cuenta como 1 y 2). Un carácter de `length` nunca pasa de 3 bytes, así que un texto que ni con 3 por
// carácter llegaría al aviso no se mide: es lo de casi todas las cuentas, y data-v1 se lee entero con cada cambio.
export function revisarTamano(clave, texto) {
  if (clave !== CLAVE_VIGILADA || typeof texto !== "string" || texto.length * 3 <= AVISO_DESDE) return null;
  const bytes = new TextEncoder().encode(texto).length;
  return bytes > AVISO_DESDE ? { clave, bytes, tope: TOPE_DOCUMENTO } : null;
}

// Envuelve un almacén con la forma de window.storage (`get`, `set`, `delete`, `transaccion`, `escuchar`) y devuelve otro
// que hace exactamente lo mismo y, la primera vez que ve pasar un data-v1 por encima del aviso, llama a
// `alSuperar(info)`. Una sola vez por sesión: el documento pasa entero con cada cambio, y repetirlo llenaría la consola
// (y, cuando exista, el registro de errores).
// Mira lo que se lee **y** lo que se va a escribir. Con lo leído bastaría casi siempre (lo que se escribe vuelve por la
// escucha), menos en el peor caso: un cambio que salta de golpe por encima del tope lo rechaza el servidor, así que nunca
// vuelve, y es justo el que hay que ver. Por eso `info` lleva además `leido`: true si es lo que hay guardado; false si es
// lo que se iba a escribir, que puede no llegar a guardarse nunca (decir que «ocupa» eso sería falso: revisión, M1).
// `alSuperar` puede lanzar un error sin romper nada, pero si un día es asíncrona, su fallo lo tiene que recoger ella.
export function vigilarTamano(almacen, alSuperar) {
  let avisado = false;
  const mirar = (clave, texto, leido) => {
    if (avisado) return;
    try {
      const info = revisarTamano(clave, texto);
      if (!info) return;
      avisado = true;
      alSuperar({ ...info, leido });
    } catch (e) {
      // Medir o avisar no puede romper una lectura ni un guardado.
    }
  };
  return {
    ...almacen,
    async get(clave, ...resto) {
      const res = await almacen.get(clave, ...resto);
      mirar(clave, res && res.value, true);
      return res;
    },
    set(clave, valor, ...resto) {
      mirar(clave, valor, false);
      return almacen.set(clave, valor, ...resto);
    },
    transaccion(claves, fn, ...resto) {
      return almacen.transaccion(claves, (leidos) => {
        const r = fn(leidos);
        for (const [clave, texto] of Object.entries((r && r.escribir) || {})) mirar(clave, texto, false);
        return r;
      }, ...resto);
    },
    escuchar(clave, alFoto, ...resto) {
      return almacen.escuchar(clave, (foto) => {
        mirar(clave, foto && foto.texto, true);
        alFoto(foto);
      }, ...resto);
    },
  };
}
