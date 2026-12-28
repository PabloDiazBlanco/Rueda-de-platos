// Casos de los grupos del catálogo (bloques) para cualquier cuenta (diseño 14, local/auditoria-2026-11/14-grupos-del-catalogo.md,
// que no está en el repositorio; lo que hace cada pantalla, documentacion/menu.md, «Grupos del catálogo»). Los importa
// validacion/tests.js. No forma parte de la app. Los casos de la migración (los números de cada plato que se ponen por
// posición) están con los demás de migrateData, en tests.js.
//
// - la regla común de logica/grupos.js (cuándo un grupo usa su patrón) y lo que de ella sacan las pantallas;
// - las operaciones nuevas del motor (logica/datos-operaciones.js), cada una sobre un documento pequeño escrito a mano, con
//   el registro de la app: deterministas, idempotentes (también tras una respuesta perdida), descartadas cuando falta el
//   grupo y con el patrón rehecho;
// - lo que manda cada pantalla (las op…);
// - dos aparatos con la nube falsa de validacion/sincro-pruebas.js y el registro de verdad (el de auth-bootstrap.jsx);
// - el generador, que es aleatorio: cada caso lo repite muchas veces y mira lo que tiene que pasar siempre.
// Los valores esperados se han calculado a mano a partir de las reglas, antes de ejecutar los casos (las cuentas, en el
// comentario de cada uno).

import { congelar } from "sincro-sellos";
import { aplicarOperacion } from "sincro-operaciones";
import { migrateData } from "migraciones";
import { REPARTO_COMIDAS } from "objetivos";
import { generateMenu, lastPicksFromHistory } from "menu-generador";
import {
  ID_GRUPO_CERRADOS, tienePatron, usaPatron, numerosDelPatron, patronesAlDia, grupoDeCerrados, lineaDelGrupo, numeroDelPlato,
  estadoEditorGrupo, totalesDeLaSemana,
} from "grupos";
import { CLAVE_DATOS, opGuardarEnCatalogo, opCrearGrupo, opGrupo, opQuitarGrupo } from "datos-operaciones";
import { CLAVE_DIARIO, CLAVE_FAVORITOS } from "cuerpo-diario";
import { registroDeLaApp } from "sincro-registro";
import { comparar, json, T0, MIN, HORA, crearMundo, crearNube, crearAparato, abrir, estadosCola, canon } from "./sincro-pruebas.js";

const D = CLAVE_DATOS;
const REG = registroDeLaApp();
const entrada = (id, op, args, creada) => congelar({ id, op, args, creada, claves: REG.clavesDe({ op, args }) || [], estado: "pendiente" });
// Aplica unas entradas en orden sobre un documento de data-v1 (null = no existe), como la transacción y la pantalla.
function aplicar(doc, entradas, ahora = T0 + HORA) {
  let e = { [D]: congelar(doc) };
  const res = [];
  for (const x of entradas) {
    const r = aplicarOperacion(REG, x, e, ahora);
    res.push(r.apartar ? "apartada:" + r.apartar : r.resultado);
    if (!r.apartar) e = r.estados;
  }
  return { doc: e[D], resultados: res.join(",") };
}
const ids = (xs) => (xs || []).map((x) => x.id).join(",");
const numeros = (doc) => json((doc.ingredients || []).map((i) => i.vecesSemanas ?? null));
const patron = (b) => json(b && b.weeklyPattern);
const ver = (o) => (o ? json(o) : "null");

// El «Pollo picado» de Pablo, ya con los números en cada plato (lo que deja la migración): carne picada 2 y 1,
// hamburguesa 0 y 1, peso 3 y 1, 4 veces cada 2 semanas.
const PICADA = { id: "p", name: "Carne picada de pollo", category: "proteina", ruleType: "bloque_miembro", blockId: "g", peso: 3, vecesSemanas: [2, 1] };
const HAMB = { id: "h", name: "Hamburguesa de pollo", category: "proteina", ruleType: "bloque_miembro", blockId: "g", peso: 1, vecesSemanas: [0, 1] };
const POLLO = { id: "g", name: "Pollo", category: "proteina", cicloFrecuencia: 4, weeklyPattern: [{ counts: [2, 0] }, { counts: [1, 1] }] };
const conPollo = (extra = {}) => ({ version: 1, blocks: [POLLO], ingredients: [PICADA, HAMB], ...extra });

export function gruposGruposCatalogo() {
  return [grupoRegla(), grupoOperaciones(), grupoPantallas(), grupoDosAparatos(), grupoGenerador()];
}

function grupoRegla() {
  return {
    grupo: "Grupos del catálogo: la regla común (logica/grupos.js)",
    casos: [
      {
        // Usa su patrón solo con un patrón de dos semanas, al menos un plato activo y todos con dos enteros ≥ 0: sin platos,
        // no; los dos con números, sí; uno sin, no; números mal formados (negativo, decimal, tres números), no; un plato
        // inactivo sin números no cuenta (sí); un patrón de una semana, o ninguno, no.
        nombre: "usaPatron: patrón de dos semanas, al menos un plato activo y todos con sus números",
        ejecutar: () => {
          const g = { id: "g", weeklyPattern: [{ counts: [] }, { counts: [] }] };
          const pl = (...v) => v.map((x, i) => ({ id: `i${i}`, blockId: "g", ...x }));
          return comparar(
            {
              sinPlatos: usaPatron(g, []), todos: usaPatron(g, pl({ vecesSemanas: [1, 0] }, { vecesSemanas: [0, 1] })),
              unoSin: usaPatron(g, pl({ vecesSemanas: [1, 0] }, {})), negativo: usaPatron(g, pl({ vecesSemanas: [1, -1] })),
              decimal: usaPatron(g, pl({ vecesSemanas: [1.5, 0] })), tres: usaPatron(g, pl({ vecesSemanas: [1, 0, 0] })),
              inactivo: usaPatron(g, pl({ vecesSemanas: [1, 0] }, { active: false })),
              unaSemana: usaPatron({ id: "g", weeklyPattern: [{ counts: [1] }] }, pl({ vecesSemanas: [1, 0] })),
              ninguno: usaPatron({ id: "g" }, pl({ vecesSemanas: [1, 0] })), tieneUnaSemana: tienePatron({ weeklyPattern: [{ counts: [1] }] }),
            },
            { sinPlatos: false, todos: true, unoSin: false, negativo: false, decimal: false, tres: false, inactivo: true, unaSemana: false, ninguno: false, tieneUnaSemana: false }
          );
        },
      },
      {
        // El grupo g tiene p (2 y 1) y h (0 y 1), con otro plato de otro grupo en medio: sus números son [[2, 0], [1, 1]].
        // Rehacerlo cambia los counts guardados (0, 0) y conserva el campo `nota` de la primera semana y el nombre; el grupo v
        // (sin patrón) se queda el mismo objeto. Rehacer otra vez devuelve el mismo documento, y uno sin grupos también.
        nombre: "numerosDelPatron y patronesAlDia: los números de los platos, en su orden; lo demás se conserva; sin nada que rehacer, el mismo documento",
        ejecutar: () => {
          const v = { id: "v", cicloFrecuencia: 2 };
          const doc = congelar({
            blocks: [{ id: "g", name: "G", weeklyPattern: [{ counts: [0, 0], nota: "a" }, { counts: [0, 0] }] }, v],
            ingredients: [{ id: "p", blockId: "g", vecesSemanas: [2, 1] }, { id: "x", blockId: "v" }, { id: "h", blockId: "g", vecesSemanas: [0, 1] }],
          });
          const r = patronesAlDia(doc);
          const vacio = congelar({});
          return comparar(
            {
              numeros: json(numerosDelPatron(doc.blocks[0], doc.ingredients)), rehecho: json(r.blocks[0]), mismoV: r.blocks[1] === v,
              otraVez: patronesAlDia(r) === r, sinGrupos: patronesAlDia(vacio) === vacio, nadaNoUsa: numerosDelPatron(v, doc.ingredients),
            },
            {
              numeros: json([[2, 0], [1, 1]]), rehecho: json({ id: "g", name: "G", weeklyPattern: [{ counts: [2, 0], nota: "a" }, { counts: [1, 1] }] }),
              mismoV: true, otraVez: true, sinGrupos: true, nadaNoUsa: null,
            }
          );
        },
      },
      {
        // La línea de la tarjeta: con patrón y sin platos, «semanal»; con patrón y un plato sin números, «faltanNumeros»;
        // completo, «semanal»; 1 vez, «unaVez»; 3, «veces»; el de cerrados, la suya, salga las veces que salga. El número de cada plato: con patrón, sus dos números (o null,
        // «—»); sin patrón, el peso (0 sin peso o si no es un número, como cuenta el sorteo). El estado del editor lleva todos
        // los platos del grupo, también los inactivos. Los totales de cada semana no cuentan un plato sin números ni uno mal
        // formado: 2 + 0 y 1 + 1. El grupo de cerrados es el primero de esa carpeta.
        nombre: "Para las pantallas: la línea de la tarjeta, el número de cada plato, el estado del editor, los totales y el grupo de cerrados",
        ejecutar: () => {
          const S = { id: "g", weeklyPattern: [{ counts: [] }, { counts: [] }] };
          const conUno = [{ id: "p", blockId: "g", vecesSemanas: [1, 0] }];
          const conOtro = [...conUno, { id: "h", blockId: "g" }];
          const lineas = [lineaDelGrupo(S, []), lineaDelGrupo(S, conOtro), lineaDelGrupo(S, conUno), lineaDelGrupo({ id: "g", cicloFrecuencia: 1 }, []), lineaDelGrupo({ id: "g", cicloFrecuencia: 3 }, []), lineaDelGrupo({ category: "cerrado", cicloFrecuencia: 1 }, []), lineaDelGrupo({ category: "cerrado", cicloFrecuencia: 4 }, [])].join(",");
          const nums = [numeroDelPlato(S, { vecesSemanas: [2, 1] }), numeroDelPlato(S, {}), numeroDelPlato({ id: "g" }, { peso: 3 }), numeroDelPlato({ id: "g" }, {}), numeroDelPlato({ id: "g" }, { peso: "x" })];
          const editor = estadoEditorGrupo(POLLO, [PICADA, { id: "o", blockId: "otro" }, { ...HAMB, active: false }]);
          return comparar(
            {
              lineas, nums: json(nums), editor: canon(editor), totales: json(totalesDeLaSemana([[2, 1], [0, 1], null, [1, "x"]])),
              cerrados: grupoDeCerrados([{ id: "a", category: "proteina" }, { id: "c1", category: "cerrado" }, { id: "c2", category: "cerrado" }]).id, sinCerrados: grupoDeCerrados([]),
            },
            {
              lineas: "semanal,faltanNumeros,semanal,unaVez,veces,cerrado,cerrado",
              nums: json([{ semanas: [2, 1] }, { semanas: null }, { peso: 3 }, { peso: 0 }, { peso: 0 }]),
              editor: canon({ name: "Pollo", cicloFrecuencia: 4, semanal: true, platos: { p: { peso: 3, vecesSemanas: [2, 1] }, h: { peso: 1, vecesSemanas: [0, 1] } } }),
              totales: json([2, 2]), cerrados: "c1", sinCerrados: null,
            }
          );
        },
      },
    ],
  };
}

function grupoOperaciones() {
  return {
    grupo: "Grupos del catálogo: las operaciones del motor",
    casos: [
      {
        // k1 crea «Carne» (2 veces) con su sello; repetida, hecha. k2, un grupo de carbohidratos: lanza (apartada). k3, uno
        // que empieza en «Distinto cada semana», con el patrón vacío (sin platos no se rehace).
        nombre: "crearBloque: un grupo de proteína con su sello; repetida, en silencio; de otra carpeta, lanza",
        ejecutar: () => {
          const x = aplicar({ version: 1, blocks: [], ingredients: [] }, [
            entrada("k1", "crearBloque", { bloque: { id: "g1", name: "Carne", category: "proteina", cicloFrecuencia: 2 } }, T0),
            entrada("k1", "crearBloque", { bloque: { id: "g1", name: "Carne", category: "proteina", cicloFrecuencia: 2 } }, T0),
            entrada("k2", "crearBloque", { bloque: { id: "g2", name: "X", category: "carbo", cicloFrecuencia: 2 } }, T0 + 1),
            entrada("k3", "crearBloque", { bloque: { id: "g3", name: "Pescado", category: "proteina", cicloFrecuencia: 2, weeklyPattern: [{ counts: [] }, { counts: [] }] } }, T0 + 2),
          ]);
          return comparar(
            { r: x.resultados, bloques: canon(x.doc.blocks), sello: json(x.doc._sellos["blocks.g1"]) },
            {
              r: "aplicada,hecha,apartada:lanza,aplicada",
              bloques: canon([{ id: "g1", name: "Carne", category: "proteina", cicloFrecuencia: 2 }, { id: "g3", name: "Pescado", category: "proteina", cicloFrecuencia: 2, weeklyPattern: [{ counts: [] }, { counts: [] }] }]),
              sello: json([T0, "k1"]),
            }
          );
        },
      },
      {
        // Una cuenta nueva (sin data-v1): c1 crea el grupo de cerrados (b_cerrados, 1 vez, con su sello) y mete el plato; c2
        // trae otro `blockId` (lo ignora) y va al mismo grupo; c1 repetida, hecha; c3, un plato que no es cerrado, lanza.
        // En la cuenta de Pablo, con su grupo de cerrados de antes (bc_viejo), c4 va a ese, sin crear otro.
        nombre: "crearPlatoCerrado: crea el grupo de cerrados con el primer plato (1 vez) y usa el que haya; uno solo; lo que no es cerrado, lanza",
        ejecutar: () => {
          const plato = (id, extra = {}) => ({ plato: { id, name: `Plato ${id}`, category: "cerrado", ruleType: "bloque_miembro", probabilidad: 25, composicion: [], ...extra } });
          const x = aplicar(null, [
            entrada("c1", "crearPlatoCerrado", plato("c1"), T0),
            entrada("c2", "crearPlatoCerrado", plato("c2", { blockId: "otro" }), T0 + 1),
            entrada("c1", "crearPlatoCerrado", plato("c1"), T0),
            entrada("c3", "crearPlatoCerrado", plato("c3", { category: "proteina" }), T0 + 2),
          ]);
          const pablo = aplicar({ version: 1, blocks: [{ id: "bc_viejo", name: "Platos cerrados", category: "cerrado", cicloFrecuencia: 1 }], ingredients: [] }, [entrada("c4", "crearPlatoCerrado", plato("c4"), T0)]);
          const cerrados = (d) => d.ingredients.filter((i) => i.category === "cerrado").map((i) => i.blockId).join(",");
          return comparar(
            { r: x.resultados, grupos: json(x.doc.blocks), platos: cerrados(x.doc), sello: json(x.doc._sellos[`blocks.${ID_GRUPO_CERRADOS}`]), pablo: `${pablo.resultados}|${ids(pablo.doc.blocks)}|${cerrados(pablo.doc)}` },
            {
              r: "aplicada,aplicada,hecha,apartada:lanza", grupos: json([{ id: "b_cerrados", category: "cerrado", cicloFrecuencia: 1 }]),
              platos: "b_cerrados,b_cerrados", sello: json([T0, "c1"]), pablo: "aplicada|bc_viejo|bc_viejo",
            }
          );
        },
      },
      {
        // Al «Pollo» (solo con la picada, 2 y 1) se le añade la hamburguesa (0 y 1): el patrón se rehace a [[2, 0], [1, 1]].
        // Repetida, hecha. m2, a un grupo que no existe: descartada. m3, un plato cerrado: lanza. m4, un carbohidrato en un
        // grupo de proteína: lanza.
        nombre: "crearMiembro: añade el plato y rehace el patrón; repetida, en silencio; sin el grupo, descartada; otra carpeta, lanza",
        ejecutar: () => {
          const doc = { version: 1, blocks: [{ ...POLLO, weeklyPattern: [{ counts: [2] }, { counts: [1] }] }], ingredients: [PICADA] };
          const x = aplicar(doc, [
            entrada("m1", "crearMiembro", { miembro: HAMB }, T0),
            entrada("m1", "crearMiembro", { miembro: HAMB }, T0),
            entrada("m2", "crearMiembro", { miembro: { ...HAMB, id: "z", blockId: "gx" } }, T0 + 1),
            entrada("m3", "crearMiembro", { miembro: { ...HAMB, id: "c", category: "cerrado" } }, T0 + 2),
            entrada("m4", "crearMiembro", { miembro: { ...HAMB, id: "k", category: "carbo" } }, T0 + 3),
          ]);
          return comparar(
            { r: x.resultados, platos: ids(x.doc.ingredients), patron: patron(x.doc.blocks[0]) },
            { r: "aplicada,hecha,descartada,apartada:lanza,apartada:lanza", platos: "p,h", patron: json([{ counts: [2, 0] }, { counts: [1, 1] }]) }
          );
        },
      },
      {
        // Una respuesta perdida con el grupo borrado en medio, en los dos órdenes (ronda 3 de la revisión del diseño, M13):
        // - n1 añade h (T0); q1 borra el grupo (T0+5), con el sello de h a [T0+5, q1]; la repetición de n1 no gana a ese
        //   sello: hecha, sin aviso;
        // - n2 añade h (T0+10); q2, un borrado hecho antes (T0+5) que llega después, se lo lleva, pero deja en h el sello más
        //   nuevo, el de n2; la repetición de n2 no lo supera (igual): hecha.
        nombre: "crearMiembro repetida tras borrar el grupo: en silencio en los dos órdenes; quitarBloque deja en cada plato el sello más nuevo",
        ejecutar: () => {
          const doc = { version: 1, blocks: [{ id: "g", category: "proteina", cicloFrecuencia: 2 }], ingredients: [] };
          const h = { miembro: { id: "h", name: "H", category: "proteina", blockId: "g", peso: 1, vecesSemanas: [1, 1] } };
          const uno = aplicar(doc, [entrada("n1", "crearMiembro", h, T0), entrada("q1", "quitarBloque", { id: "g" }, T0 + 5), entrada("n1", "crearMiembro", h, T0)]);
          const dos = aplicar(doc, [entrada("n2", "crearMiembro", h, T0 + 10), entrada("q2", "quitarBloque", { id: "g" }, T0 + 5), entrada("n2", "crearMiembro", h, T0 + 10)]);
          const fin = (x) => `${x.resultados}|${ids(x.doc.blocks)}|${ids(x.doc.ingredients)}|${json(x.doc._sellos["ingredients.h"])}`;
          return comparar(
            { uno: fin(uno), dos: fin(dos) },
            { uno: `aplicada,aplicada,hecha|||${json([T0 + 5, "q1"])}`, dos: `aplicada,aplicada,hecha|||${json([T0 + 10, "n2"])}` }
          );
        },
      },
      {
        // Sobre el «Pollo» (picada 2 y 1, hamburguesa 0 y 1):
        // e1 (T0): nombre «Pollo picado» y hamburguesa 1 y 1 → patrón [[2, 1], [1, 1]]. Repetida, hecha.
        // e2 (T0+1): a «X veces»: se quita el patrón. e3 (T0+2): picada 0 y 2 (se guarda; sin patrón no hay nada que rehacer).
        // e4 (T0+3): otra vez «Distinto cada semana»: patrón vacío, rehecho con picada 0 y 2 y hamburguesa 1 y 1 →
        // [[0, 1], [2, 1]]. e5 (T0−1): un nombre hecho antes de e1: no gana, hecha. e6: solo un plato que ya no está:
        // descartada. e7: un grupo que no existe: descartada. e8: editar la carpeta, y e9, un peso negativo: lanzan.
        nombre: "editarGrupo: nombre, modo y números con sus sellos; el patrón se rehace; lo superado, en silencio; sin el grupo o sin los platos, descartada",
        ejecutar: () => {
          const x = aplicar(conPollo(), [
            entrada("e1", "editarGrupo", { id: "g", cambios: { name: "Pollo picado" }, miembros: { h: { vecesSemanas: [1, 1] } } }, T0),
            entrada("e1", "editarGrupo", { id: "g", cambios: { name: "Pollo picado" }, miembros: { h: { vecesSemanas: [1, 1] } } }, T0),
            entrada("e2", "editarGrupo", { id: "g", cambios: {}, modo: "veces" }, T0 + 1),
            entrada("e3", "editarGrupo", { id: "g", cambios: {}, miembros: { p: { vecesSemanas: [0, 2] } } }, T0 + 2),
            entrada("e4", "editarGrupo", { id: "g", cambios: {}, modo: "semanal" }, T0 + 3),
            entrada("e5", "editarGrupo", { id: "g", cambios: { name: "Viejo" } }, T0 - 1),
            entrada("e6", "editarGrupo", { id: "g", cambios: {}, miembros: { zz: { peso: 2 } } }, T0 + 4),
            entrada("e7", "editarGrupo", { id: "gx", cambios: { name: "N" } }, T0 + 5),
            entrada("e8", "editarGrupo", { id: "g", cambios: { category: "carbo" } }, T0 + 6),
            entrada("e9", "editarGrupo", { id: "g", cambios: {}, miembros: { h: { peso: -1 } } }, T0 + 7),
          ]);
          const tras = aplicar(conPollo(), [entrada("e1", "editarGrupo", { id: "g", cambios: { name: "Pollo picado" }, miembros: { h: { vecesSemanas: [1, 1] } } }, T0)]).doc;
          const raro = aplicar({ version: 1, blocks: [{ id: "u", category: "proteina", cicloFrecuencia: 2, weeklyPattern: [{ counts: [1] }] }], ingredients: [{ id: "s", blockId: "u", category: "proteina", vecesSemanas: [1, 0] }] },
            [entrada("e10", "editarGrupo", { id: "u", cambios: {}, modo: "semanal" }, T0)]).doc;
          const g = x.doc.blocks[0];
          return comparar(
            {
              r: x.resultados, trasE1: patron(tras.blocks[0]), grupo: `${g.name}|${g.cicloFrecuencia}|${patron(g)}`, numeros: numeros(x.doc),
              selloModo: json(x.doc._sellos["blocks.g.weeklyPattern"]), raro: patron(raro.blocks[0]),
            },
            {
              r: "aplicada,hecha,aplicada,aplicada,aplicada,hecha,descartada,descartada,apartada:lanza,apartada:lanza",
              trasE1: json([{ counts: [2, 1] }, { counts: [1, 1] }]), grupo: `Pollo picado|4|${json([{ counts: [0, 1] }, { counts: [2, 1] }])}`,
              numeros: json([[0, 2], [1, 1]]), selloModo: json([T0 + 3, "e4"]), raro: json([{ counts: [1] }, { counts: [0] }]),
            }
          );
        },
      },
      {
        // q1 borra el «Pollo» con sus dos platos (p y h; x, suelto, y y, del grupo de cerrados, se quedan), con el sello del
        // grupo y el de cada plato. Repetida, hecha. q2, el grupo de cerrados: lanza. q3, un grupo que ya no está, con un
        // plato que aún lo nombra (o): lo borra igual.
        nombre: "quitarBloque: el grupo y todos sus platos, con sus sellos; repetida, en silencio; el de cerrados, lanza; sin el grupo, se lleva lo que lo nombre",
        ejecutar: () => {
          const doc = {
            version: 1,
            blocks: [POLLO, { id: "c", category: "cerrado", cicloFrecuencia: 1 }],
            ingredients: [PICADA, { id: "x", category: "carbo" }, HAMB, { id: "y", category: "cerrado", blockId: "c" }, { id: "o", category: "proteina", blockId: "viejo" }],
          };
          const x = aplicar(doc, [
            entrada("q1", "quitarBloque", { id: "g" }, T0),
            entrada("q1", "quitarBloque", { id: "g" }, T0),
            entrada("q2", "quitarBloque", { id: "c" }, T0 + 1),
            entrada("q3", "quitarBloque", { id: "viejo" }, T0 + 2),
          ]);
          const s = x.doc._sellos;
          return comparar(
            { r: x.resultados, grupos: ids(x.doc.blocks), platos: ids(x.doc.ingredients), sellos: json([s["blocks.g"], s["ingredients.p"], s["ingredients.h"]]) },
            { r: "aplicada,hecha,apartada:lanza,aplicada", grupos: "c", platos: "x,y", sellos: json([[T0, "q1"], [T0, "q1"], [T0, "q1"]]) }
          );
        },
      },
      {
        // Las operaciones de siempre también rehacen el patrón (en `aplicada`): quitar la hamburguesa deja [[2], [1]]; darle
        // a la picada 3 y 3 con el editor del plato (editarIngrediente) lo deja en [[3], [3]].
        nombre: "quitarIngrediente y editarIngrediente rehacen el patrón del grupo",
        ejecutar: () => {
          const x = aplicar(conPollo(), [entrada("i1", "quitarIngrediente", { id: "h" }, T0)]);
          const y = aplicar(x.doc, [entrada("i2", "editarIngrediente", { id: "p", cambios: { vecesSemanas: [3, 3] } }, T0 + 1)]);
          return comparar({ quitar: patron(x.doc.blocks[0]), editar: patron(y.doc.blocks[0]) }, { quitar: json([{ counts: [2] }, { counts: [1] }]), editar: json([{ counts: [3] }, { counts: [3] }]) });
        },
      },
    ],
  };
}

function grupoPantallas() {
  return {
    grupo: "Grupos del catálogo: lo que manda cada pantalla",
    casos: [
      {
        // Crear (el editor se abrió para crear, `antes` null): un plato cerrado, con o sin `blockId`, va a crearPlatoCerrado
        // (sin el `blockId`); uno con `blockId`, a crearMiembro; uno suelto, a crearIngrediente. Editar un plato cerrado
        // (`antes`, el que se abrió) manda solo lo cambiado: editarIngrediente.
        nombre: "opGuardarEnCatalogo: un plato cerrado va siempre a crearPlatoCerrado; uno de un grupo, a crearMiembro",
        ejecutar: () => {
          const cerrado = { id: "c1", name: "Lasaña", category: "cerrado", ruleType: "bloque_miembro", probabilidad: 25 };
          const vacio = { ingredients: [] };
          return comparar(
            {
              conGrupo: ver(opGuardarEnCatalogo(vacio, "ingredients", { ...cerrado, blockId: "bc" }, null)),
              sinGrupo: ver(opGuardarEnCatalogo(vacio, "ingredients", cerrado, null)),
              miembro: ver(opGuardarEnCatalogo(vacio, "ingredients", HAMB, null)).slice(0, 25),
              suelto: ver(opGuardarEnCatalogo(vacio, "ingredients", { id: "s", name: "Salmón", category: "proteina" }, null)).slice(0, 29),
              editar: ver(opGuardarEnCatalogo({ ingredients: [cerrado] }, "ingredients", { ...cerrado, probabilidad: 40 }, cerrado)),
            },
            {
              conGrupo: json({ nombre: "crearPlatoCerrado", args: { plato: cerrado } }), sinGrupo: json({ nombre: "crearPlatoCerrado", args: { plato: cerrado } }),
              miembro: '{"nombre":"crearMiembro",', suelto: '{"nombre":"crearIngrediente",',
              editar: json({ nombre: "editarIngrediente", args: { id: "c1", cambios: { probabilidad: 40 } } }),
            }
          );
        },
      },
      {
        // «Crear grupo»: sin patrón, el grupo tal cual; con «Distinto cada semana», con el patrón vacío; sin nombre o con 0
        // veces, nada. Borrar un grupo: quitarBloque, aunque ya no esté; sin id, nada.
        nombre: "opCrearGrupo y opQuitarGrupo",
        ejecutar: () => comparar(
          {
            veces: ver(opCrearGrupo({ id: "g", name: "Carne", cicloFrecuencia: 2, semanal: false })),
            semanal: ver(opCrearGrupo({ id: "g", name: "Carne", cicloFrecuencia: 2, semanal: true })),
            sinNombre: ver(opCrearGrupo({ id: "g", name: "", cicloFrecuencia: 2 })), cero: ver(opCrearGrupo({ id: "g", name: "C", cicloFrecuencia: 0 })),
            quitar: ver(opQuitarGrupo("g")), sinId: ver(opQuitarGrupo("")),
          },
          {
            veces: json({ nombre: "crearBloque", args: { bloque: { id: "g", name: "Carne", category: "proteina", cicloFrecuencia: 2 } } }),
            semanal: json({ nombre: "crearBloque", args: { bloque: { id: "g", name: "Carne", category: "proteina", cicloFrecuencia: 2, weeklyPattern: [{ counts: [] }, { counts: [] }] } } }),
            sinNombre: "null", cero: "null", quitar: json({ nombre: "quitarBloque", args: { id: "g" } }), sinId: "null",
          }
        ),
      },
      {
        // El editor del «Pollo» se abre con `antes` (lo que se ve). Sin cambiar nada, nada. Un número de la hamburguesa
        // (1 y 1): solo `miembros`, sin el modo (ronda 1 de la revisión del diseño, M1). El nombre y «X veces»: `cambios` y
        // `modo: "veces"`. Si otro aparato ya lo pasó a «X veces» (lo que se ve no tiene patrón) y aquí también, el modo no
        // se manda; si aquí no se tocó la opción, tampoco, aunque se cambie un número. Un plato que no estaba al abrir el
        // editor se ignora. Si el grupo ya no está, se compara con `antes`: se manda el nombre (se descartará con aviso).
        nombre: "opGrupo: solo lo cambiado; el modo, solo si se ha cambiado la opción y no es ya así; los números, en miembros",
        ejecutar: () => {
          const actual = { blocks: [POLLO], ingredients: [PICADA, HAMB] };
          const antes = estadoEditorGrupo(POLLO, actual.ingredients);
          const conH = (h) => ({ ...antes, platos: { ...antes.platos, h: { ...antes.platos.h, ...h } } });
          const sinPatron = { blocks: [{ ...POLLO, weeklyPattern: undefined }], ingredients: actual.ingredients };
          return comparar(
            {
              igual: ver(opGrupo(actual, "g", antes, antes)),
              numero: ver(opGrupo(actual, "g", antes, conH({ vecesSemanas: [1, 1] }))),
              nombreYModo: ver(opGrupo(actual, "g", antes, { ...antes, name: "P", semanal: false })),
              yaVisto: ver(opGrupo(sinPatron, "g", antes, { ...antes, semanal: false })),
              otroLoQuito: ver(opGrupo(sinPatron, "g", antes, conH({ vecesSemanas: [1, 1] }))),
              nuevo: ver(opGrupo(actual, "g", antes, { ...antes, platos: { ...antes.platos, z: { peso: 1 } } })),
              borrado: ver(opGrupo({ blocks: [], ingredients: [] }, "g", antes, { ...antes, name: "P" })),
            },
            {
              igual: "null", numero: json({ nombre: "editarGrupo", args: { id: "g", cambios: {}, miembros: { h: { vecesSemanas: [1, 1] } } } }),
              nombreYModo: json({ nombre: "editarGrupo", args: { id: "g", cambios: { name: "P" }, modo: "veces" } }), yaVisto: "null",
              otroLoQuito: json({ nombre: "editarGrupo", args: { id: "g", cambios: {}, miembros: { h: { vecesSemanas: [1, 1] } } } }),
              nuevo: "null", borrado: json({ nombre: "editarGrupo", args: { id: "g", cambios: { name: "P" } } }),
            }
          );
        },
      },
    ],
  };
}

function grupoDosAparatos() {
  // Dos aparatos con la misma cuenta y el registro de la app, con lo que decidirían las pantallas (las op…) sobre lo que ve
  // cada uno. `doc`: lo que ya hay en la nube.
  async function dos(doc) {
    const m = crearMundo();
    const nube = crearNube(m);
    if (doc) nube.escribirACiegas(D, JSON.stringify(doc));
    const A = crearAparato(m, nube, { nombre: "a" });
    const B = crearAparato(m, nube, { nombre: "b" });
    const claves = [D, CLAVE_DIARIO, CLAVE_FAVORITOS];
    const a = await abrir(m, A, { registro: REG }, claves);
    const b = await abrir(m, B, { registro: REG }, claves);
    return { m, nube, A, B, a, b };
  }
  const valor = (p) => p.motor.valor(D);
  const hacer = (p, o) => (o ? p.motor.hacer(o.nombre, o.args).resultado : "nada");
  const avisos = (p) => p.avisos.map((x) => `${x.tipo}:${x.op}`).join(",");
  const base = (extra = {}) => ({ version: 1, perfil: { nombre: "Ana" }, perfilOnboardingDone: true, ...extra });
  const cerradoNuevo = (id) => ({ id, name: `Plato ${id}`, category: "cerrado", ruleType: "bloque_miembro", probabilidad: 25, composicion: [] });
  const miembroNuevo = (id, v) => ({ id, name: id, category: "proteina", ruleType: "bloque_miembro", blockId: "g", active: true, peso: 1, vecesSemanas: v });
  const huerfanos = (d) => d.ingredients.filter((i) => i.blockId && !d.blocks.some((b) => b.id === i.blockId)).length;
  const editor = (p) => estadoEditorGrupo(valor(p).blocks.find((b) => b.id === "g"), valor(p).ingredients);
  return {
    grupo: "Grupos del catálogo: dos aparatos",
    casos: [
      {
        // Una cuenta sin grupo de cerrados. A y B, sin conexión, guardan su primer plato cerrado (cada uno ve su grupo
        // b_cerrados). Vuelve A y luego B: un solo grupo de cerrados en la nube y en las dos pantallas, con los dos platos.
        nombre: "Los dos guardan su primer plato cerrado sin conexión: un solo grupo de cerrados con los dos platos",
        ejecutar: async () => {
          const { m, nube, A, B, a, b } = await dos(base({ blocks: [], ingredients: [] }));
          A.desconectar();
          B.desconectar();
          await m.avanzar(0);
          hacer(a, opGuardarEnCatalogo(valor(a), "ingredients", cerradoNuevo("ca"), null));
          hacer(b, opGuardarEnCatalogo(valor(b), "ingredients", cerradoNuevo("cb"), null));
          await m.avanzar(MIN);
          A.conectar();
          await m.avanzar(10000);
          B.conectar();
          await m.avanzar(10000);
          const v = (d) => `${d.blocks.filter((x) => x.category === "cerrado").map((x) => x.id).join(",")}|${d.ingredients.map((i) => `${i.id}:${i.blockId}`).sort().join(",")}`;
          return comparar(
            { nube: v(nube.doc(D)), a: v(valor(a)), b: v(valor(b)), colas: estadosCola(a) + estadosCola(b), avisos: avisos(a) + avisos(b) },
            { nube: "b_cerrados|ca:b_cerrados,cb:b_cerrados", a: "b_cerrados|ca:b_cerrados,cb:b_cerrados", b: "b_cerrados|ca:b_cerrados,cb:b_cerrados", colas: "", avisos: "" }
          );
        },
      },
      {
        // A borra el «Pollo» (con sus platos). B, sin conexión y sin haberlo visto, le añade un plato (después). Al volver
        // B, su plato se descarta con el aviso de D-R4-2 y no queda ningún plato con un grupo que no existe. Segunda parte:
        // B añade otro plato a un grupo nuevo «Carne» (k) y su plato llega antes que el borrado de A, hecho sin conexión
        // antes: el borrado se lo lleva también, sin aviso.
        nombre: "Borrar un grupo mientras el otro aparato le añade un plato: si llega después, descartado con aviso; si llega antes, se va con el grupo",
        ejecutar: async () => {
          const { m, nube, A, B, a, b } = await dos(base({ blocks: [POLLO, { id: "k", name: "Carne", category: "proteina", cicloFrecuencia: 2 }], ingredients: [PICADA, HAMB] }));
          B.desconectar();
          await m.avanzar(0);
          hacer(a, opQuitarGrupo("g"));
          await m.avanzar(10000);
          hacer(b, opGuardarEnCatalogo(valor(b), "ingredients", miembroNuevo("x", [1, 1]), null));
          await m.avanzar(MIN);
          B.conectar();
          await m.avanzar(10000);
          const primera = `${ids(nube.doc(D).blocks)}|${ids(nube.doc(D).ingredients)}|${avisos(b)}|${huerfanos(valor(b))}`;
          A.desconectar();
          await m.avanzar(0);
          hacer(a, opQuitarGrupo("k"));
          await m.avanzar(MIN);
          hacer(b, opGuardarEnCatalogo(valor(b), "ingredients", { ...miembroNuevo("y", [1, 1]), blockId: "k" }, null));
          await m.avanzar(10000);
          const antesDelBorrado = ids(nube.doc(D).ingredients);
          A.conectar();
          await m.avanzar(10000);
          return comparar(
            { primera, antesDelBorrado, fin: `${ids(nube.doc(D).blocks)}|${ids(nube.doc(D).ingredients)}|${ids(valor(a).ingredients)}|${ids(valor(b).ingredients)}`, avisos: avisos(a) + "/" + avisos(b), colas: estadosCola(a) + estadosCola(b) },
            { primera: "k||descartada:crearMiembro|0", antesDelBorrado: "y", fin: "|||", avisos: "/descartada:crearMiembro", colas: "" }
          );
        },
      },
      {
        // A borra el «Pollo»; B, sin conexión, le cambia el nombre en el editor del grupo (abierto con lo de antes) y los
        // gramos a la hamburguesa en el editor del plato (editarIngrediente, de S2b). Al volver B: las dos ediciones,
        // descartadas con su aviso, y ni el grupo ni el plato vuelven.
        nombre: "Borrar un grupo mientras el otro aparato lo edita, o edita uno de sus platos: se descartan con aviso y nada vuelve",
        ejecutar: async () => {
          const { m, nube, B, a, b } = await dos(base({ blocks: [POLLO], ingredients: [PICADA, HAMB] }));
          const copiaB = editor(b);
          B.desconectar();
          await m.avanzar(0);
          hacer(a, opQuitarGrupo("g"));
          await m.avanzar(10000);
          hacer(b, opGrupo(valor(b), "g", copiaB, { ...copiaB, name: "Pollo de B" }));
          const hB = valor(b).ingredients.find((i) => i.id === "h");
          hacer(b, opGuardarEnCatalogo(valor(b), "ingredients", { ...hB, gramos: 200 }, hB));
          await m.avanzar(MIN);
          B.conectar();
          await m.avanzar(10000);
          return comparar(
            { nube: `${ids(nube.doc(D).blocks)}|${ids(nube.doc(D).ingredients)}`, b: `${ids(valor(b).blocks)}|${ids(valor(b).ingredients)}`, avisos: avisos(b), colas: estadosCola(a) + estadosCola(b) },
            { nube: "|", b: "|", avisos: "descartada:editarGrupo,descartada:editarIngrediente", colas: "" }
          );
        },
      },
      {
        // Los dos añaden un plato al «Pollo» (semanal): A, sin conexión, x con 0 y 1; B, conectado, y con 1 y 0 (llega
        // antes). En la nube: p, h, y, x, y el patrón rehecho con los cuatro: [[2, 0, 1, 0], [1, 1, 0, 1]]. Las dos
        // pantallas, igual, y el grupo usa su patrón.
        nombre: "Los dos añaden un plato al mismo grupo semanal: los dos platos, cada uno con sus números, y el patrón cuadra",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dos(base({ blocks: [POLLO], ingredients: [PICADA, HAMB] }));
          A.desconectar();
          await m.avanzar(0);
          hacer(a, opGuardarEnCatalogo(valor(a), "ingredients", miembroNuevo("x", [0, 1]), null));
          await m.avanzar(MIN);
          hacer(b, opGuardarEnCatalogo(valor(b), "ingredients", miembroNuevo("y", [1, 0]), null));
          await m.avanzar(10000);
          A.conectar();
          await m.avanzar(10000);
          const v = (d) => `${ids(d.ingredients)}|${patron(d.blocks[0])}|${usaPatron(d.blocks[0], d.ingredients)}`;
          const esperado = `p,h,y,x|${json([{ counts: [2, 0, 1, 0] }, { counts: [1, 1, 0, 1] }])}|true`;
          return comparar({ nube: v(nube.doc(D)), a: v(valor(a)), b: v(valor(b)), colas: estadosCola(a) + estadosCola(b) }, { nube: esperado, a: esperado, b: esperado, colas: "" });
        },
      },
      {
        // A, sin conexión, pone la picada en 1 y 1; B, la hamburguesa en 1 y 0: se quedan los dos, patrón [[1, 1], [1, 0]].
        // Después A, sin conexión, pone la picada en 3 y 3 y B (más tarde) en 0 y 0: gana el de B, el hecho más tarde, aunque
        // llegue antes: patrón [[0, 1], [0, 0]].
        nombre: "Cada aparato cambia los números de un plato: se quedan los dos; del mismo plato, gana el cambio hecho más tarde",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dos(base({ blocks: [POLLO], ingredients: [PICADA, HAMB] }));
          const cambiar = (p, id, v) => {
            const antes = editor(p);
            return hacer(p, opGrupo(valor(p), "g", antes, { ...antes, platos: { ...antes.platos, [id]: { ...antes.platos[id], vecesSemanas: v } } }));
          };
          A.desconectar();
          await m.avanzar(0);
          cambiar(a, "p", [1, 1]);
          await m.avanzar(MIN);
          cambiar(b, "h", [1, 0]);
          await m.avanzar(10000);
          A.conectar();
          await m.avanzar(10000);
          const distintos = patron(nube.doc(D).blocks[0]);
          A.desconectar();
          await m.avanzar(0);
          cambiar(a, "p", [3, 3]);
          await m.avanzar(MIN);
          cambiar(b, "p", [0, 0]);
          await m.avanzar(10000);
          A.conectar();
          await m.avanzar(10000);
          return comparar(
            { distintos, mismo: patron(nube.doc(D).blocks[0]), a: patron(valor(a).blocks[0]), colas: estadosCola(a) + estadosCola(b) },
            { distintos: json([{ counts: [1, 1] }, { counts: [1, 0] }]), mismo: json([{ counts: [0, 1] }, { counts: [0, 0] }]), a: json([{ counts: [0, 1] }, { counts: [0, 0] }]), colas: "" }
          );
        },
      },
      {
        // B pasa el «Pollo» a «X veces». A, sin conexión y sin haberlo visto, cambia un número de la hamburguesa (1 y 1) en
        // el editor del grupo, sin tocar la opción: el grupo se queda en «X veces» (A no manda el modo), y el número de A
        // se guarda para cuando vuelva. Segunda parte: A lo vuelve a poner en «Distinto cada semana» y B, a la vez, le pone 6
        // veces: se quedan las dos cosas, y el patrón se rehace con picada 2 y 1 y hamburguesa 1 y 1 → [[2, 1], [1, 1]].
        nombre: "Uno pasa el grupo a «X veces» y el otro cambia un número sin verlo: se queda en «X veces» con el número; modo y veces a la vez, los dos",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dos(base({ blocks: [POLLO], ingredients: [PICADA, HAMB] }));
          const copiaA = editor(a);
          A.desconectar();
          await m.avanzar(0);
          const copiaB = editor(b);
          hacer(b, opGrupo(valor(b), "g", copiaB, { ...copiaB, semanal: false }));
          await m.avanzar(10000);
          hacer(a, opGrupo(valor(a), "g", copiaA, { ...copiaA, platos: { ...copiaA.platos, h: { ...copiaA.platos.h, vecesSemanas: [1, 1] } } }));
          await m.avanzar(MIN);
          A.conectar();
          await m.avanzar(10000);
          const g1 = nube.doc(D).blocks[0];
          const primera = `${tienePatron(g1)}|${json(nube.doc(D).ingredients[1].vecesSemanas)}|${tienePatron(valor(a).blocks[0])}`;
          const ea = editor(a);
          const eb = editor(b);
          A.desconectar();
          await m.avanzar(0);
          hacer(a, opGrupo(valor(a), "g", ea, { ...ea, semanal: true }));
          await m.avanzar(MIN);
          hacer(b, opGrupo(valor(b), "g", eb, { ...eb, cicloFrecuencia: 6 }));
          await m.avanzar(10000);
          A.conectar();
          await m.avanzar(10000);
          const g2 = nube.doc(D).blocks[0];
          return comparar(
            { primera, segunda: `${g2.cicloFrecuencia}|${patron(g2)}`, colas: estadosCola(a) + estadosCola(b), avisos: avisos(a) + avisos(b) },
            { primera: "false|[1,1]|false", segunda: `6|${json([{ counts: [2, 1] }, { counts: [1, 1] }])}`, colas: "", avisos: "" }
          );
        },
      },
      {
        // Una copia de la app de antes de este cambio escribe el documento entero quitándole sus números a la hamburguesa
        // (su editor borra lo que no conoce), y con ellos los `_sellos` de siempre (los conserva: copia el documento entero),
        // entre ellos el de esos números, que se habían cambiado con el motor. La foto siguiente lo recompone en las
        // pantallas (0 y 1, por su posición) aunque haya sello (ronda 1 de la revisión del código, M1), sin escribir nada; la
        // siguiente operación de A ya lo guarda.
        nombre: "Una copia de antes quita los números de un plato: la foto siguiente los recompone y la siguiente operación los guarda",
        ejecutar: async () => {
          const { m, nube, a, b } = await dos(base({ blocks: [POLLO], ingredients: [PICADA, HAMB] }));
          const { vecesSemanas, ...sinNumeros } = HAMB;
          const escriturasAntes = nube.escrituras.length;
          nube.escribirACiegas(D, JSON.stringify(base({ blocks: [POLLO], ingredients: [PICADA, sinNumeros], _sellos: { "ingredients.h.vecesSemanas": [T0 - HORA, "antes"] } })));
          await m.avanzar(10000);
          const recompuesto = `${json(valor(a).ingredients[1].vecesSemanas)}|${json(valor(b).ingredients[1].vecesSemanas)}|${nube.doc(D).ingredients[1].vecesSemanas}|${nube.escrituras.length - escriturasAntes}`;
          const e = editor(a);
          hacer(a, opGrupo(valor(a), "g", e, { ...e, name: "Pollo picado" }));
          await m.avanzar(10000);
          return comparar({ recompuesto, guardado: json(nube.doc(D).ingredients[1].vecesSemanas) }, { recompuesto: "[0,1]|[0,1]|undefined|0", guardado: "[0,1]" });
        },
      },
    ],
  };
}

function grupoGenerador() {
  // Los datos como los recibe el generador (migrados), con una proteína base (para que una comida sin proteína se note) y
  // el reparto de siempre (Desayuno, Comida, Merienda y Cena: 14 comidas y cenas por semana).
  const POLLO_BASE = { id: "base", name: "Pollo", category: "proteina", ruleType: "base", foodId: "f_pechuga_pollo", gramos: 150 };
  const datos = (blocks, ingredients) => migrateData({ perfil: { repartoComidas: { ...REPARTO_COMIDAS } }, blocks, ingredients: [POLLO_BASE, ...ingredients] }).data;
  const veces = 60;
  const repetir = (d, fn) => {
    const vistos = new Set();
    for (let i = 0; i < veces; i++) vistos.add(fn(generateMenu(d)));
    return [...vistos].sort().join(" ");
  };
  const cuenta = (slots, nombre) => slots.filter((s) => s.protein === nombre).length;
  const semana = (slots, n) => slots.filter((s) => s.week === n);
  return {
    grupo: "Grupos del catálogo: el generador (aleatorio, repetido)",
    casos: [
      {
        // Un grupo de cerrados vacío (3 veces) ya no aparta huecos: ninguna comida ni cena se queda sin proteína ni plato
        // cerrado. Con un plato y 2 veces, salen exactamente 2 platos cerrados por ciclo.
        nombre: "Un grupo de cerrados vacío no deja comidas sin proteína; con platos, salen sus veces",
        ejecutar: () => {
          const vacio = datos([{ id: "bc", category: "cerrado", cicloFrecuencia: 3 }], []);
          const lleno = datos([{ id: "bc", category: "cerrado", cicloFrecuencia: 2 }], [{ id: "c1", name: "Lasaña", category: "cerrado", ruleType: "bloque_miembro", blockId: "bc", probabilidad: 25 }]);
          const huecos = (slots) => slots.filter((s) => (s.mealType === "Comida" || s.mealType === "Cena") && !s.protein && !s.closedDish).length;
          return comparar(
            { vacio: repetir(vacio, huecos), lleno: repetir(lleno, (s) => s.filter((x) => x.closedDish).length) },
            { vacio: "0", lleno: "2" }
          );
        },
      },
      {
        // El «Pollo» con picada 2 y 1 y hamburguesa 0 y 1 (pesos 1 y 0, para que el peso no decida nada): cada semana sale
        // «2 picadas y 0 hamburguesas» o «1 y 1», y en cada ciclo, una de cada (en cualquier orden).
        nombre: "Un grupo «Distinto cada semana» sale con los números de sus platos cada semana",
        ejecutar: () => {
          const d = datos([POLLO], [{ ...PICADA, peso: 1 }, { ...HAMB, peso: 0 }]);
          return comparar(
            { semanas: repetir(d, (s) => [1, 2].map((n) => `${cuenta(semana(s, n), "Carne picada de pollo")}+${cuenta(semana(s, n), "Hamburguesa de pollo")}`).sort().join("|")) },
            { semanas: "1+1|2+0" }
          );
        },
      },
      {
        // Los dos recorridos de I2 (ronda 2 de la revisión del diseño), con el patrón guardado [[2, 0], [1, 1]]:
        // 1. picada (peso 1) con 1 y 1 y hamburguesa (peso 0) sin números: el grupo no usa su patrón y cae a 4 veces por
        //    peso: 4 picadas y 0 hamburguesas siempre (con el patrón por posición saldría 1 hamburguesa);
        // 2. B (peso 0) con 0 y 1 y X (peso 1) sin números: cae a las veces: 0 B y 4 X (con el patrón por posición, B se
        //    llevaría los números de A, 3 veces).
        nombre: "Con algún plato sin números, el grupo cae a las veces aunque las longitudes coincidan (no lee números desplazados)",
        ejecutar: () => {
          const g = { id: "g", category: "proteina", cicloFrecuencia: 4, weeklyPattern: [{ counts: [2, 0] }, { counts: [1, 1] }] };
          const plato = (id, name, peso, v) => ({ id, name, category: "proteina", ruleType: "bloque_miembro", blockId: "g", peso, ...(v ? { vecesSemanas: v } : {}) });
          const uno = datos([g], [plato("p", "P", 1, [1, 1]), plato("h", "H", 0)]);
          const otro = datos([g], [plato("b", "B", 0, [0, 1]), plato("x", "X", 1)]);
          return comparar(
            { uno: repetir(uno, (s) => `${cuenta(s, "P")}/${cuenta(s, "H")}`), otro: repetir(otro, (s) => `${cuenta(s, "B")}/${cuenta(s, "X")}`) },
            { uno: "4/0", otro: "0/4" }
          );
        },
      },
      {
        // Evitar repetir el último plato (grupos de 1 vez): un grupo con patrón pero con un plato sin números cae a las
        // veces y lo evita (sale en blockLastPick); uno que usa su patrón, no.
        nombre: "lastPicksFromHistory: un grupo de 1 vez que no usa su patrón también evita repetir el último",
        ejecutar: () => {
          const g = (id) => ({ id, category: "proteina", cicloFrecuencia: 1, weeklyPattern: [{ counts: [1, 0] }, { counts: [0, 1] }] });
          const d = {
            blocks: [g("incompleto"), g("completo")],
            ingredients: [
              { id: "a", name: "A", blockId: "incompleto", vecesSemanas: [1, 0] }, { id: "b", name: "B", blockId: "incompleto" },
              { id: "c", name: "C", blockId: "completo", vecesSemanas: [1, 0] }, { id: "e", name: "E", blockId: "completo", vecesSemanas: [0, 1] },
            ],
          };
          const avoid = lastPicksFromHistory([{ slots: [{ protein: "B" }, { protein: "C" }] }], d);
          return comparar({ ultimos: json(avoid.blockLastPick) }, { ultimos: json({ incompleto: "B" }) });
        },
      },
    ],
  };
}
