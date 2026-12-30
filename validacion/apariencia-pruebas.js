// Casos de cómo pone cada persona su inicio: la operación que lo guarda (logica/apariencia-operaciones.js) y qué se pinta con lo guardado
// (logica/inicio-disposicion.js). Los fondos, en fondos-pruebas.js. Los importa validacion/tests.js. No forma parte de la app. Los valores
// esperados, a mano. Lo que pide un navegador (elegir un fondo y verlo, recargar, otro aparato), en ci/pruebas-app/a-tu-gusto.spec.mjs.
import { aparienciaDe, opApariencia, opInicioDeSerie, OPERACIONES_APARIENCIA } from "apariencia-operaciones";
import { CLAVE_DATOS, migrarDatos, opPerfil } from "datos-operaciones";
import { construirExportacion } from "exportacion";
import { disposicion } from "inicio-disposicion";
import { migrateData } from "migraciones";
import { crearRegistro, aplicarOperacion } from "sincro-operaciones";
import { AREAS_DEL_MOTOR, juntarAreas, registroDeLaApp } from "sincro-registro";
import { congelar } from "sincro-sellos";
import { fondoCon } from "../ui/inicio/fondos.js";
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
    queda(aplicar({ ...DOC, apariencia: { futuro: [1, { a: 2 }] } }, cambiar("a1", { raro: "lo que sea" }, T0), cambiar("a2", { fondo: { ...MENTA, brillo: 3 } }, T0 + 1))),
  { apariencia: json({ futuro: [1, { a: 2 }], raro: "lo que sea", fondo: { ...MENTA, brillo: 3 } }), resultados: "aplicada aplicada" }),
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
const VOLVER = json({ nombre: "editarApariencia", args: { cambios: { orden: null, fondo: null } } });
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
  caso("Volver a como estaba al principio: el orden y el fondo, y no el avatar ni lo que no conoce. Con uno solo cambiado van los dos; sin ninguno, nada", () => {
    const manda = (apariencia) => json(opInicioDeSerie({ apariencia }));
    return {
      losDos: manda({ fondo: MENTA, orden: orden(["cuerpo"]), aspecto: { piel: "media" }, futuro: 1 }), soloFondo: manda({ fondo: MENTA }), soloOrden: manda({ orden: orden(["cuerpo"]), fondo: null }),
      nueva: opInicioDeSerie({ version: 2 }), yaVuelta: opInicioDeSerie({ apariencia: { fondo: null, orden: null } }), soloLoDemas: opInicioDeSerie({ apariencia: { aspecto: { piel: "media" }, futuro: 1 } }),
    };
  }, { losDos: VOLVER, soloFondo: VOLVER, soloOrden: VOLVER, nueva: null, yaVuelta: null, soloLoDemas: null }),
];

// ---------- Con dos aparatos ----------
// Moviendo los iconos con los movimientos de verdad, en ordenar-pruebas.js, que usa también estas ayudas.
export const hacer = (p, o) => (o ? p.motor.hacer(o.nombre, o.args).resultado : "nada");
export const valor = (p) => p.motor.valor(D);
const fondoEn = (p, fondo) => hacer(p, opApariencia(valor(p), { fondo }));
export async function dosAparatos(doc, registroDeB = REG) {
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
// En la nube y en los dos aparatos, los dos campos vacíos y las colas sin nada.
export const TRES_DE_SERIE = Array(3).fill(canon({ orden: null, fondo: null })).join(" ");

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
  // Lo que manda el botón de verdad (`opInicioDeSerie`), y con lo del otro aparato sin haber llegado aún: ahí no se ve que haya un orden que quitar.
  caso("Volver a como estaba gana a lo que el otro aparato cambió antes sin conexión, aunque aquí ese campo no se hubiera tocado", async () => {
    const vuelta = async (enA, enB) => {
      const { mundo, nube, B, a, b } = await dosAparatos(DOC);
      hacer(a, opApariencia(valor(a), enA));
      await mundo.avanzar(10000);
      B.desconectar();
      hacer(b, opApariencia(valor(b), enB));
      await mundo.avanzar(1000);
      hacer(a, opInicioDeSerie(valor(a)));
      await mundo.avanzar(1000);
      B.conectar();
      await mundo.avanzar(10000);
      return [aparienciaDe(nube.doc(D)), aparienciaDe(valor(a)), aparienciaDe(valor(b))].map(canon).join(" ") + estadosCola(a) + estadosCola(b);
    };
    return { conFondo: await vuelta({ fondo: MENTA }, { orden: orden(["cuerpo"]) }), conOrden: await vuelta({ orden: orden(["cuerpo"]) }, { fondo: NOCHE }) };
  }, { conFondo: TRES_DE_SERIE, conOrden: TRES_DE_SERIE }),
  caso("Y lo que se cambia después de volver a como estaba, en cualquiera de los dos, se queda", async () => {
    const { mundo, nube, B, a, b } = await dosAparatos(DOC);
    fondoEn(a, MENTA);
    await mundo.avanzar(10000);
    B.desconectar();
    hacer(a, opInicioDeSerie(valor(a)));
    await mundo.avanzar(1000);
    hacer(b, opApariencia(valor(b), { orden: orden(["cuerpo"]) }));
    B.conectar();
    await mundo.avanzar(10000);
    return { nube: canon(aparienciaDe(nube.doc(D))), enA: canon(aparienciaDe(valor(a))) };
  }, { nube: canon({ fondo: null, orden: orden(["cuerpo"]) }), enA: canon({ fondo: null, orden: orden(["cuerpo"]) }) }),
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
  return `${ventanas.map(({ claves }) => claves.join(" ")).join(" / ")} | ${barra.join(" ")}`;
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
  // La página que se mira se recuerda con ese número, y lo que se cambia con ella delante va a esa ventana y no a otra.
  caso("Cada ventana sabe qué puesto tiene en lo guardado, aunque alguna de antes no se pinte", () => {
    const puestos = (ventanas, sinVer = []) => disposicion({ ventanas, barra: BARRA }, { iconos: ICONOS, inicio: ["car", "inf", "reg"], barra: BARRA, seVe: (clave) => !sinVer.includes(clave) })
      .ventanas.map(({ ventana, claves }) => `${ventana}:${claves.join(" ")}`).join(" / ");
    return {
      todas: puestos([["car"], ["inf"], ["reg"]]), unaSinVerse: puestos([["reg"], ["car"], ["inf"]], ["reg"]), vaciaEnMedio: puestos([["car"], [], ["futuro"], ["inf", "reg"]]),
      nuevoTrasUnaVacia: puestos([["car"], ["inf"], []]), ningunaALaVista: puestos([["a-nada"], ["futuro"]]), soloLaBarra: puestos([]),
    };
  }, {
    todas: "0:car / 1:inf / 2:reg", unaSinVerse: "1:car / 2:inf", vaciaEnMedio: "0:car / 3:inf reg", nuevoTrasUnaVacia: "0:car / 1:inf reg", ningunaALaVista: "1:car inf reg", soloLaBarra: "0:car inf reg",
  }),
  caso("De una forma rara se aprovecha lo que se entienda", () => ({
    trozos: seVe({ ventanas: [null, "inf", ["inf", 7, {}, null]], barra: "per" }), soloLaBarra: seVe({ barra: ["ayu"] }),
  }), { trozos: "inf car reg | per aju ayu", soloLaBarra: "car inf reg | ayu per aju" }),
  caso("Y si no se entiende nada, lo de serie", () =>
    ["x", 5, [], [["car"]], {}, { ventanas: "x" }, { ventanas: [[]], barra: [] }, { ventanas: [["futuro"]], barra: [3, null] }].filter((x) => seVe(x) !== TODO_DE_SERIE).length, 0),
  caso("Con los iconos de verdad: lo de serie, y Período solo para quien lo usa", () => {
    const con = (perfil, guardadoAsi) => disposicion(guardadoAsi, catalogoDelInicio(perfil));
    return {
      mujer: json(con({ sexo: "mujer" })) === json({ ventanas: [{ ventana: 0, claves: DE_SERIE.inicio }], barra: DE_SERIE.barra }), hombre: con({ sexo: "hombre" }).ventanas[0].claves.includes("periodo"),
      sinPerfil: con(undefined).ventanas[0].claves.length, movido: con({ sexo: "mujer" }, { ventanas: [["periodo", "a-menu-hoy"]], barra: ["ayuda"] }).ventanas[0].claves.join(" "),
    };
  }, { mujer: true, hombre: false, sinPerfil: 7, movido: "periodo a-menu-hoy nutricion fitdraft cuerpo informes premium" }),
  // Quien ordenó su inicio antes de que hubiera icono del avatar.
  caso("El del avatar le sale al final de la barra a quien ya la tenía ordenada; y si está llena, al final de la última ventana", () => {
    const con = (barra) => {
      const { ventanas, barra: queda } = disposicion({ ventanas: [["nutricion", "fitdraft", "cuerpo"], ["informes", "periodo", "premium"]], barra: barra.split(" ") }, catalogoDelInicio({ sexo: "mujer" }));
      return `${ventanas.map(({ claves }) => claves.join(" ")).join(" / ")} | ${queda.join(" ")}`;
    };
    return { conSitio: con("ayuda perfil ajustes"), llena: con("perfil ajustes ayuda a-peso a-compra") };
  }, {
    conSitio: "nutricion fitdraft cuerpo / informes periodo premium | ayuda perfil ajustes avatar",
    llena: "nutricion fitdraft cuerpo / informes periodo premium avatar | perfil ajustes ayuda a-peso a-compra",
  }),
];

export const gruposApariencia = () => [
  { grupo: "El inicio a tu gusto: la operación que lo guarda", casos: casosDeLaOperacion },
  { grupo: "El inicio a tu gusto: lo que manda la pantalla", casos: casosDeLoQueSeManda },
  { grupo: "El inicio a tu gusto: con dos aparatos", casos: casosConDosAparatos },
  { grupo: "El inicio a tu gusto: lo guardado, al leerlo y al descargarlo", casos: casosDeLosDatos },
  { grupo: "El inicio a tu gusto: qué hay y en qué orden", casos: casosDeLaDisposicion },
];
