// Casos de cómo pone cada persona su inicio: la operación que lo guarda (logica/apariencia-operaciones.js), qué se pinta con lo guardado
// (logica/inicio-disposicion.js) y los ocho fondos (ui/inicio/fondos.js). Los importa validacion/tests.js. No forma parte de la app. Los valores
// esperados, a mano. Lo que pide un navegador (elegir un fondo y verlo, recargar, otro aparato), en ci/pruebas-app/a-tu-gusto.spec.mjs.
import { aparienciaDe, opApariencia, opInicioDeSerie, OPERACIONES_APARIENCIA } from "apariencia-operaciones";
import { CLAVE_DATOS, migrarDatos, opPerfil } from "datos-operaciones";
import { construirExportacion } from "exportacion";
import { tieneTraduccion, IDIOMAS_DISPONIBLES } from "i18n";
import { disposicion } from "inicio-disposicion";
import { migrateData } from "migraciones";
import { crearRegistro, aplicarOperacion } from "sincro-operaciones";
import { AREAS_DEL_MOTOR, juntarAreas, registroDeLaApp } from "sincro-registro";
import { congelar } from "sincro-sellos";
import { FONDOS, FONDO_DE_SERIE, fondoCon, fondoPuesto, pintura } from "../ui/inicio/fondos.js";
import { catalogoDelInicio, DE_SERIE } from "../ui/marco/navegacion.js";
import { caso } from "./navegacion-pruebas.js";
import { abrir, canon, crearAparato, crearMundo, crearNube, escriturasDe, estadosCola, json, T0, HORA } from "./sincro-pruebas.js";

const MENTA = { cual: "menta", dibujos: true };
const NOCHE = { cual: "noche", dibujos: false };
const orden = (...ventanas) => ({ ventanas, barra: ["perfil"] });

// ---------- La operación, sobre un documento ----------
const D = CLAVE_DATOS;
const REG = registroDeLaApp();
const DOC = { version: 2, perfil: { nombre: "Ana", sexo: "mujer" }, objetivos: { kcal: 1800 }, perfilOnboardingDone: true };
const cambiar = (id, cambios, creada) => ({ id, op: "editarApariencia", args: { cambios }, creada });
function aplicar(doc, ...entradas) {
  let estados = { [D]: congelar(doc) };
  const resultados = entradas.map((entrada) => {
    const r = aplicarOperacion(REG, congelar(entrada), estados, T0 + HORA);
    if (r.estados) estados = r.estados;
    return r.resultado || `apartada:${r.apartar}`;
  });
  return { doc: estados[D], resultados: resultados.join(" ") };
}
const queda = (r) => ({ apariencia: json(aparienciaDe(r.doc)), resultados: r.resultados });

const casosDeLaOperacion = [
  caso("Pone el fondo con su sello, y no toca nada más: ni el perfil, ni los objetivos, ni el historial de decisiones", () => {
    const { doc } = aplicar(DOC, cambiar("a1", { fondo: MENTA }, T0));
    const { apariencia, _sellos, ...resto } = doc;
    return { apariencia: canon(apariencia), sellos: canon(_sellos), resto: canon(resto) };
  }, { apariencia: canon({ fondo: MENTA }), sellos: canon({ "apariencia.fondo": [T0, "a1"] }), resto: canon(DOC) }),
  caso("Repetida no cambia nada; una más vieja del mismo campo pierde, y la de otro campo se queda", () =>
    queda(aplicar(DOC, cambiar("a1", { fondo: MENTA }, T0), cambiar("a1", { fondo: MENTA }, T0), cambiar("b1", { fondo: NOCHE }, T0 - 5), cambiar("b2", { orden: orden(["cuerpo"]) }, T0 - 5))),
  { apariencia: json({ fondo: MENTA, orden: orden(["cuerpo"]) }), resultados: "aplicada hecha hecha aplicada" }),
  caso("Volver a lo de serie deja su sello: un fondo elegido antes en otro aparato, que llega después, no lo deshace", () =>
    queda(aplicar(DOC, cambiar("a1", { fondo: MENTA }, T0), cambiar("a2", { fondo: null, orden: null }, T0 + 20), cambiar("b1", { fondo: NOCHE }, T0 + 10))),
  { apariencia: json({ fondo: null, orden: null }), resultados: "aplicada aplicada hecha" }),
  caso("En una cuenta sin datos en el servidor, los crea con los de partida y sin perfil", () => {
    const { doc } = aplicar(null, cambiar("a1", { fondo: MENTA }, T0));
    return { fondo: json(doc.apariencia.fondo), perfil: "perfil" in doc, alimentos: doc.foods.length > 0, alta: !!doc.perfilOnboardingDone };
  }, { fondo: json(MENTA), perfil: false, alimentos: true, alta: false }),
  // Lo manda desde otra pestaña una versión más nueva, que comparte la cola. Y lo guardado con campos de más se queda.
  caso("Un campo que esta copia no conoce se guarda sin mirarlo, y los que ya había se quedan", () =>
    queda(aplicar({ ...DOC, apariencia: { futuro: [1, { a: 2 }] } }, cambiar("a1", { aspecto: "lo que sea" }, T0), cambiar("a2", { fondo: { ...MENTA, brillo: 3 } }, T0 + 1))),
  { apariencia: json({ futuro: [1, { a: 2 }], aspecto: "lo que sea", fondo: { ...MENTA, brillo: 3 } }), resultados: "aplicada aplicada" }),
  caso("Si lo guardado no es lo que tiene que ser, lo nuevo lo sustituye", () =>
    json(["roto", 7, [1], null].map((apariencia) => aparienciaDe(aplicar({ ...DOC, apariencia }, cambiar("a1", { fondo: MENTA }, T0)).doc))),
  json([1, 2, 3, 4].map(() => ({ fondo: MENTA })))),
  caso("Un fondo o un orden sin su forma no se guardan: la operación se aparta", () => {
    const malos = [
      { fondo: "menta" }, { fondo: { cual: "", dibujos: true } }, { fondo: { cual: 3, dibujos: true } }, { fondo: { cual: ["menta"], dibujos: true } }, { fondo: { cual: "menta" } }, { fondo: ["menta"] },
      { orden: ["cuerpo"] }, { orden: { ventanas: [["cuerpo"]] } }, { orden: { ventanas: ["cuerpo"], barra: [] } }, { orden: { ventanas: [["cuerpo", 1]], barra: [] } },
      { orden: { ventanas: [["cuerpo"]], barra: ["perfil", 1] } }, { orden: { ventanas: [["cuerpo"], "informes"], barra: ["perfil"] } }, { orden: { ventanas: [["cuerpo", ["informes"]]], barra: ["perfil"] } },
      { orden: { ventanas: [[""]], barra: [] } }, { orden: { ventanas: "cuerpo", barra: [] } }, { orden: { ventanas: [[]], barra: [null] } }, { fondo: MENTA, orden: 5 },
    ];
    return malos.filter((cambios) => aplicar(DOC, cambiar("a1", cambios, T0)).resultados !== "apartada:lanza").length;
  }, 0),
  caso("Varias sin enviar se quedan en la última, campo a campo", () => ({
    fondo: json(OPERACIONES_APARIENCIA.editarApariencia.datos({ cambios: { fondo: MENTA } })),
    losDos: OPERACIONES_APARIENCIA.editarApariencia.datos({ cambios: { fondo: MENTA, orden: null } }).length,
  }), { fondo: json([`${D}|apariencia.fondo`]), losDos: 2 }),
];

// ---------- Lo que manda la pantalla ----------
const casosDeLoQueSeManda = [
  caso("Solo lo que cambia: para esto, «null» y que no haya nada son lo mismo", () => {
    const conMenta = { apariencia: { fondo: MENTA, orden: null } };
    return {
      nuevo: json(opApariencia({}, { fondo: MENTA })), igual: opApariencia(conMenta, { fondo: { ...MENTA } }), soloUno: json(opApariencia(conMenta, { fondo: null, orden: null })),
      nadaDeNada: opApariencia({}, { fondo: null }), sinDatos: opApariencia(null, { orden: undefined }),
    };
  }, {
    nuevo: json({ nombre: "editarApariencia", args: { cambios: { fondo: MENTA } } }), igual: null, soloUno: json({ nombre: "editarApariencia", args: { cambios: { fondo: null } } }),
    nadaDeNada: null, sinDatos: null,
  }),
  caso("Volver a como estaba al principio: el orden y el fondo, y no el avatar ni lo que no conoce. Sin haber cambiado nada, no hay nada que mandar", () => {
    const actual = { apariencia: { fondo: MENTA, orden: orden(["cuerpo"]), aspecto: { piel: "media" }, futuro: 1 } };
    return { manda: json(opInicioDeSerie(actual).args.cambios), nueva: opInicioDeSerie({ version: 2 }), yaVuelta: opInicioDeSerie({ apariencia: { fondo: null, orden: null } }) };
  }, { manda: json({ orden: null, fondo: null }), nueva: null, yaVuelta: null }),
];

// ---------- Con dos aparatos ----------
const hacer = (p, o) => (o ? p.motor.hacer(o.nombre, o.args).resultado : "nada");
const valor = (p) => p.motor.valor(D);
const fondoEn = (p, fondo) => hacer(p, opApariencia(valor(p), { fondo }));
async function dosAparatos(doc, registroDeB = REG) {
  const mundo = crearMundo();
  const nube = crearNube(mundo);
  nube.escribirACiegas(D, json(doc));
  const antes = escriturasDe(nube, D);
  const [A, B] = ["a", "b"].map((nombre) => crearAparato(mundo, nube, { nombre }));
  const a = await abrir(mundo, A, { registro: REG }, [D]);
  const b = await abrir(mundo, B, { registro: registroDeB }, [D]);
  return { mundo, nube, A, B, a, b, escritas: () => escriturasDe(nube, D) - antes };
}
const guardado = (nube) => json(aparienciaDe(nube.doc(D)));

const casosConDosAparatos = [
  caso("Abrir, mirar, tocar el fondo que ya está puesto y volver a lo de serie sin haber cambiado nada: no se escribe", async () => {
    const { mundo, nube, a, b, escritas } = await dosAparatos(DOC);
    const actual = valor(a);
    const pedidos = [fondoCon(aparienciaDe(actual).fondo, { cual: "crema" }), fondoCon(aparienciaDe(actual).fondo, { dibujos: true }), opInicioDeSerie(actual)];
    await mundo.avanzar(10000);
    return { pedidos: json(pedidos), escritas: escritas(), colas: estadosCola(a) + estadosCola(b), hay: "apariencia" in nube.doc(D) };
  }, { pedidos: "[null,null,null]", escritas: 0, colas: "", hay: false }),
  caso("El fondo de uno y el orden del otro, cambiados sin conexión, se quedan los dos", async () => {
    const { mundo, nube, B, a, b } = await dosAparatos(DOC);
    B.desconectar();
    hacer(b, opApariencia(valor(b), { orden: orden(["cuerpo"], ["premium"]) }));
    fondoEn(a, MENTA);
    await mundo.avanzar(10000);
    B.conectar();
    await mundo.avanzar(10000);
    const esperado = canon({ fondo: MENTA, orden: orden(["cuerpo"], ["premium"]) });
    return { nube: canon(aparienciaDe(nube.doc(D))) === esperado, a: canon(aparienciaDe(valor(a))) === esperado, b: canon(aparienciaDe(valor(b))) === esperado, colas: estadosCola(a) + estadosCola(b) };
  }, { nube: true, a: true, b: true, colas: "" }),
  // B ordena sin conexión después que A, y sale después: se queda entero lo de B. No es la mezcla de los dos.
  caso("Los dos ordenan: se queda entero el orden del que lo hizo más tarde", async () => {
    const { mundo, nube, B, a, b } = await dosAparatos(DOC);
    B.desconectar();
    hacer(a, opApariencia(valor(a), { orden: orden(["cuerpo", "informes"]) }));
    await mundo.avanzar(1000);
    hacer(b, opApariencia(valor(b), { orden: orden(["premium"], ["cuerpo"]) }));
    B.conectar();
    await mundo.avanzar(10000);
    return { nube: guardado(nube), enA: json(aparienciaDe(valor(a))) };
  }, { nube: json({ orden: orden(["premium"], ["cuerpo"]) }), enA: json({ orden: orden(["premium"], ["cuerpo"]) }) }),
  caso("Tres fondos seguidos sin conexión esperan como uno solo, y se escribe una vez", async () => {
    const { mundo, nube, A, a, escritas } = await dosAparatos(DOC);
    A.desconectar();
    for (const cual of ["cielo", "tarde", "noche"]) {
      fondoEn(a, { cual, dibujos: true });
      await mundo.avanzar(100);
    }
    const enCola = estadosCola(a);
    A.conectar();
    await mundo.avanzar(10000);
    return { enCola, escritas: escritas(), nube: guardado(nube) };
  }, { enCola: "editarApariencia:pendiente", escritas: 1, nube: json({ fondo: { cual: "noche", dibujos: true } }) }),
  // El registro de la app de antes, sin esta operación. Lo demás de data-v1 lo guarda como siempre.
  caso("Una copia de la app sin actualizar, abierta en el otro aparato, guarda lo suyo sin borrar la apariencia ni su sello", async () => {
    const vieja = crearRegistro(juntarAreas(AREAS_DEL_MOTOR.filter(({ area }) => area !== "apariencia")));
    const { mundo, nube, a, b } = await dosAparatos(DOC, vieja);
    fondoEn(a, MENTA);
    await mundo.avanzar(10000);
    hacer(b, opPerfil(valor(b), { ...valor(b).perfil, nombre: "Ana B." }, undefined, { anio: 2026 }));
    await mundo.avanzar(10000);
    const doc = nube.doc(D);
    return { nombre: doc.perfil.nombre, apariencia: json(doc.apariencia), sello: Array.isArray(doc._sellos["apariencia.fondo"]), enA: json(aparienciaDe(valor(a))) };
  }, { nombre: "Ana B.", apariencia: json({ fondo: MENTA }), sello: true, enA: json({ fondo: MENTA }) }),
];

// ---------- Lo guardado, al leerlo y al descargarlo ----------
const casosDeLosDatos = [
  caso("La migración conserva la apariencia, también lo que no conoce, y no la inventa si falta", () => {
    const apariencia = { fondo: { cual: "galaxia", dibujos: false, brillo: 2 }, orden: { ventanas: [["cuerpo", "del-futuro"]], barra: [] }, futuro: { a: [1] } };
    const con = { ...DOC, version: 1, apariencia };
    return {
      migrateData: canon(migrateData(con).data.apariencia) === canon(apariencia), migrarDatos: canon(migrarDatos(con).apariencia) === canon(apariencia),
      sin: "apariencia" in migrateData({ ...DOC, version: 1 }).data || "apariencia" in migrarDatos({ ...DOC, version: 1 }),
    };
  }, { migrateData: true, migrarDatos: true, sin: false }),
  caso("Al descargar los datos sale tal cual, sin los sellos", () => {
    const { doc } = aplicar(DOC, cambiar("a1", { fondo: MENTA }, T0));
    const { datos } = construirExportacion({ ahora: T0, datos: doc });
    return { apariencia: json(datos.apariencia), sellos: "_sellos" in datos };
  }, { apariencia: json({ fondo: MENTA }), sellos: false }),
];

// ---------- Qué hay en el inicio, y en qué orden ----------
// Un catálogo pequeño: «car» es una carpeta y «dentro» está en ella; «a-…», los accesos directos.
const ICONOS = {
  car: { carpeta: true }, inf: {}, reg: {}, dentro: {}, per: {}, aju: {}, ayu: {}, "a-uno": { acceso: true }, "a-dos": { acceso: true }, "a-tres": { acceso: true },
};
// «ventana / ventana | barra».
function seVe(guardadoAsi, sinVer = []) {
  const { ventanas, barra } = disposicion(congelar(guardadoAsi), {
    iconos: ICONOS, inicio: ["car", "inf", "reg", "a-uno", "a-dos"], barra: ["per", "aju", "ayu"], seVe: (clave) => !sinVer.includes(clave),
  });
  return `${ventanas.map((v) => v.join(" ")).join(" / ")} | ${barra.join(" ")}`;
}
const BARRA = ["per", "aju", "ayu"];
const TODO_DE_SERIE = "car inf reg a-uno a-dos | per aju ayu";

const casosDeLaDisposicion = [
  caso("Sin nada guardado, lo de serie, sin hueco donde iría lo que no se ve", () => ({ sin: seVe(undefined), devuelto: seVe(null), sinRegla: seVe(null, ["reg", "aju"]) }),
    { sin: TODO_DE_SERIE, devuelto: TODO_DE_SERIE, sinRegla: "car inf a-uno a-dos | per ayu" }),
  caso("Como lo ha puesto la persona. Un acceso directo que no está es que lo ha quitado, y no vuelve", () =>
    seVe({ ventanas: [["a-uno", "car"], ["inf", "reg", "a-tres"]], barra: ["ayu", "per", "aju"] }), "a-uno car / inf reg a-tres | ayu per aju"),
  caso("Lo que esta copia no conoce no se pinta. Tampoco lo de dentro de una carpeta, ni un nombre de los de JavaScript", () => ({
    futuro: seVe({ ventanas: [["car", "futuro", "inf"], ["reg"]], barra: ["per", "del-futuro", "aju", "ayu"] }),
    dentro: seVe({ ventanas: [["dentro", "car", "inf", "reg", "toString", "__proto__"]], barra: BARRA }),
  }), { futuro: "car inf / reg | per aju ayu", dentro: "car inf reg | per aju ayu" }),
  caso("Lo que se conoce pero ahora no se ve guarda su sitio: ni sale, ni cuenta como nuevo al volver a verse", () => {
    const suyo = { ventanas: [["reg"], ["car", "inf"]], barra: BARRA };
    return { sin: seVe(suyo, ["reg"]), con: seVe(suyo) };
  }, { sin: "car inf | per aju ayu", con: "reg / car inf | per aju ayu" }),
  caso("Un icono nuevo va al final de la última ventana; si es de la barra, a la barra mientras quepa", () => ({
    nuevos: seVe({ ventanas: [["car"], ["a-uno"]], barra: ["per"] }), nuevoSinVerse: seVe({ ventanas: [["car"], ["a-uno"]], barra: ["per"] }, ["reg", "ayu"]),
    llena: seVe({ ventanas: [["car", "inf", "reg"]], barra: ["a-uno", "a-dos", "a-tres", "per", "aju"] }),
  }), { nuevos: "car / a-uno inf reg | per aju ayu", nuevoSinVerse: "car / a-uno inf | per aju", llena: "car inf reg ayu | a-uno a-dos a-tres per aju" }),
  caso("En la barra no caben más de cinco, ni las carpetas: lo que no puede estar pasa al final, y no se pierde", () => ({
    seis: seVe({ ventanas: [["inf", "reg"]], barra: ["car", "a-uno", "a-dos", "a-tres", "per", "aju", "ayu"] }),
    unoSinVerse: seVe({ ventanas: [["car", "inf", "reg"]], barra: ["a-uno", "a-dos", "a-tres", "per", "aju", "ayu"] }, ["per"]),
  }), { seis: "inf reg car ayu | a-uno a-dos a-tres per aju", unoSinVerse: "car inf reg | a-uno a-dos a-tres aju ayu" }),
  caso("Lo repetido sale una vez, donde aparece primero, y las ventanas vacías no salen, tampoco la última para un icono nuevo", () => ({
    repetido: seVe({ ventanas: [["inf", "inf", "car"], [], ["car"], ["reg"]], barra: ["inf", "per", "aju", "ayu", "per"] }),
    ultima: seVe({ ventanas: [["car", "inf"], ["futuro"], []], barra: BARRA }),
  }), { repetido: "inf car / reg | per aju ayu", ultima: "car inf reg | per aju ayu" }),
  caso("De una forma rara se aprovecha lo que se entienda", () => ({
    trozos: seVe({ ventanas: [null, "inf", ["inf", 7, {}, null]], barra: "per" }), soloLaBarra: seVe({ barra: ["ayu"] }),
  }), { trozos: "inf car reg | per aju ayu", soloLaBarra: "car inf reg | ayu per aju" }),
  caso("Y si no se entiende nada, lo de serie", () =>
    ["x", 5, [], [["car"]], {}, { ventanas: "x" }, { ventanas: [[]], barra: [] }, { ventanas: [["futuro"]], barra: [3, null] }].filter((x) => seVe(x) !== TODO_DE_SERIE).length, 0),
  caso("Con los iconos de verdad: lo de serie, y Período solo para quien lo usa", () => {
    const con = (perfil, guardadoAsi) => disposicion(guardadoAsi, catalogoDelInicio(perfil));
    return {
      mujer: json(con({ sexo: "mujer" })) === json({ ventanas: [DE_SERIE.inicio], barra: DE_SERIE.barra }), hombre: con({ sexo: "hombre" }).ventanas.flat().includes("periodo"),
      sinPerfil: con(undefined).ventanas.flat().length, movido: con({ sexo: "mujer" }, { ventanas: [["periodo", "a-menu-hoy"]], barra: ["ayuda"] }).ventanas.flat().join(" "),
    };
  }, { mujer: true, hombre: false, sinPerfil: 7, movido: "periodo a-menu-hoy nutricion fitdraft cuerpo informes premium" }),
];

// ---------- Los fondos ----------
const CLAVES_DE_FONDO = Object.keys(FONDOS);
const IGUAL_QUE_DE_SERIE = [undefined, null, "menta", 7, [], ["cual"], {}, { cual: "" }, { cual: 3 }, { dibujos: "sí" }, { cual: "galaxia", dibujos: true }, { cual: "toString" }];

// La luminancia y el contraste de WCAG 2, y un color con transparencia puesto encima de otro. Los colores, de 0 a 255.
const aRGB = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const encima = (de, color, alfa) => de.map((c, i) => c * (1 - alfa) + color[i] * alfa);
const luminancia = (rgb) => [0.2126, 0.7152, 0.0722].reduce((suma, peso, i) => {
  const c = rgb[i] / 255;
  return suma + peso * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
}, 0);
const contraste = (a, b) => {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (oscuro + 0.05);
};
const TINTA = "#2b2b26"; // --ink, el de los nombres en los claros
// Todo lo que puede caer detrás de una letra: cada color liso del fondo, con cualquier combinación de los que lo cubren a medias y de los dibujitos.
function detrasDeLasLetras({ capas, trazo, fuerza }) {
  const lisos = [...capas.matchAll(/#[0-9a-f]{6}(?![0-9a-f])/g)].map(([hex]) => aRGB(hex));
  const aMedias = [...capas.matchAll(/#[0-9a-f]{8}/g)].map(([hex]) => [aRGB(hex), parseInt(hex.slice(7), 16) / 255]);
  return [...aMedias, [aRGB(trazo), fuerza]].reduce((todos, [color, alfa]) => [...todos, ...todos.map((de) => encima(de, color, alfa))], lisos);
}
const peorContraste = (cual) => {
  const letra = aRGB(FONDOS[cual].oscuro ? "#ffffff" : TINTA);
  return Math.min(...detrasDeLasLetras(FONDOS[cual]).map((de) => contraste(letra, de)));
};

const casosDeLosFondos = [
  // Van en la cuenta: cambiar una dejaría a quien la eligió con el de serie.
  caso("Los ocho, con claves que no cambian nunca, y con su nombre en los cinco idiomas", () => ({
    claves: CLAVES_DE_FONDO.join(" "), deSerie: json(FONDO_DE_SERIE),
    sinNombre: IDIOMAS_DISPONIBLES.flatMap(({ key }) => CLAVES_DE_FONDO.filter((cual) => !tieneTraduccion(key, "ajustes.fondo." + cual)).map((cual) => `${key}:${cual}`)).join(" "),
  }), { claves: "crema menta azulejo mantel tarde cielo gimnasio noche", deSerie: json({ cual: "crema", dibujos: true }), sinNombre: "" }),
  caso("Lo guardado que falta, que no tiene sentido o que esta copia no conoce se ve como lo de serie", () => ({
    malos: IGUAL_QUE_DE_SERIE.filter((x) => json(fondoPuesto(x)) !== json(FONDO_DE_SERIE)).length, bueno: json(fondoPuesto(NOCHE)), sinDibujos: json(fondoPuesto({ cual: "galaxia", dibujos: false })),
  }), { malos: 0, bueno: json(NOCHE), sinDibujos: json({ cual: "crema", dibujos: false }) }),
  caso("Al tocar algo se guarda entero, sin perder lo que no se ha tocado; y si ya se ve así, no se guarda", () => ({
    primero: json(fondoCon(undefined, { cual: "menta" })), dibujos: json(fondoCon(MENTA, { dibujos: false })), yaEsta: fondoCon(MENTA, { cual: "menta" }), deSerie: fondoCon(null, { cual: "crema" }),
    vuelta: json(fondoCon(MENTA, { cual: "crema" })), roto: json(fondoCon("abc", { dibujos: false })),
    // Los dibujitos, con un fondo de una versión más nueva: el fondo sigue siendo el suyo.
    masNuevo: json(fondoCon({ cual: "galaxia", dibujos: true, brillo: 2 }, { dibujos: false })),
  }), {
    primero: json(MENTA), dibujos: json({ cual: "menta", dibujos: false }), yaEsta: null, deSerie: null, vuelta: json({ cual: "crema", dibujos: true }),
    roto: json({ cual: "crema", dibujos: false }), masNuevo: json({ brillo: 2, cual: "galaxia", dibujos: false }),
  }),
  // Blanco sobre negro, 21; y el gris #767676 sobre blanco es el ejemplo de siempre: 4,54.
  caso("Los nombres de los iconos se leen en los ocho, también encima de un dibujito: 4,5 a 1 o más", () => ({
    cuenta: contraste([0, 0, 0], [255, 255, 255]).toFixed(2), gris: contraste(aRGB("#767676"), aRGB("#ffffff")).toFixed(2),
    noSeLeen: CLAVES_DE_FONDO.filter((cual) => !(peorContraste(cual) >= 4.5)).join(" "),
  }), { cuenta: "21.00", gris: "4.54", noSeLeen: "" }),
  caso("La letra es blanca solo en los dos oscuros; los dibujitos, una imagen más que se pone o se quita", () => {
    const [con, sin] = [true, false].map((dibujos) => CLAVES_DE_FONDO.map((cual) => pintura({ cual, dibujos })));
    return {
      blanca: CLAVES_DE_FONDO.filter((_, i) => con[i].letra === "#fff" && con[i].sombra !== "none").join(" "), oscura: con.filter((p) => p.letra === "var(--ink)" && p.sombra === "none").length,
      conDibujos: con.filter((p, i) => p.background.endsWith(", " + sin[i].background) && p.background.startsWith('url("data:image/svg+xml,')).length,
      sinDibujos: sin.filter((p) => !p.background.includes("url(")).length,
    };
  }, { blanca: "gimnasio noche", oscura: 6, conDibujos: 8, sinDibujos: 8 }),
  // Una imagen mal escrita no da ningún error: simplemente no sale. 8 columnas y 15 filas, con las del borde repetidas al otro lado.
  caso("La imagen de los dibujitos está bien escrita: 120 puestos, y cada uno es uno de los doce", () => {
    const [, codificada] = /^url\("data:image\/svg\+xml,([^"]*)"\)/.exec(pintura(FONDO_DE_SERIE).background);
    const svg = new DOMParser().parseFromString(decodeURIComponent(codificada), "image/svg+xml");
    const puestos = [...svg.querySelectorAll("use")];
    return {
      error: svg.querySelectorAll("parsererror").length, puestos: puestos.length, sinDibujo: puestos.filter((u) => !svg.getElementById(u.getAttribute("href").slice(1))).length,
      distintos: new Set(puestos.map((u) => u.getAttribute("href"))).size, valido: CSS.supports("background", pintura(FONDO_DE_SERIE).background),
    };
  }, { error: 0, puestos: 120, sinDibujo: 0, distintos: 12, valido: true }),
  caso("Los ocho son CSS que el navegador entiende", () => CLAVES_DE_FONDO.filter((cual) => !CSS.supports("background", pintura({ cual, dibujos: true }).background)).join(" "), ""),
];

export const gruposApariencia = () => [
  { grupo: "El inicio a tu gusto: la operación que lo guarda", casos: casosDeLaOperacion },
  { grupo: "El inicio a tu gusto: lo que manda la pantalla", casos: casosDeLoQueSeManda },
  { grupo: "El inicio a tu gusto: con dos aparatos", casos: casosConDosAparatos },
  { grupo: "El inicio a tu gusto: lo guardado, al leerlo y al descargarlo", casos: casosDeLosDatos },
  { grupo: "El inicio a tu gusto: qué hay y en qué orden", casos: casosDeLaDisposicion },
  { grupo: "El inicio a tu gusto: los fondos", casos: casosDeLosFondos },
];
