// Casos del muñeco de serie de quien estrena su perfil: cuándo se manda guardar (ui/estado/perfil.js) y qué hace la operación al llegar (`estrenarAspecto`,
// logica/apariencia-operaciones.js), que es ceder ante cualquier otro muñeco. Los importa validacion/tests.js. No forma parte de la app. Los valores esperados,
// a mano. Cambiar el muñeco y la pantalla para elegirlo, en avatar-elegir-pruebas.js; con dos aparatos de verdad, en ci/pruebas-app/avatar-elegir.spec.mjs.
import React from "react";
import { aparienciaDe, opAspecto, opEstrenarAspecto } from "apariencia-operaciones";
import { aspectoPuesto } from "avatar";
import { CLAVE_DATOS, CLAVES_DATOS, opPerfil } from "datos-operaciones";
import { cubre } from "sincro-cola";
import { aplicarOperacion, crearRegistro } from "sincro-operaciones";
import { AREAS_DEL_MOTOR, juntarAreas, registroDeLaApp } from "sincro-registro";
import { congelar } from "sincro-sellos";
import { usePerfil } from "../ui/estado/perfil.js";
import { dosAparatos, hacer, valor } from "./apariencia-pruebas.js";
import { caso, pintar } from "./navegacion-pruebas.js";
import { abrir, canon, estadosCola, json, T0 } from "./sincro-pruebas.js";

const D = CLAVE_DATOS;
const REG = registroDeLaApp();
const linea = (a) => (a ? `${a.piel} ${a.corte} ${a.tipo} ${a.colorPelo} [${a.cara.join(" ")}] ${a.ropa} ${a.colorRopa}` : "nada");
const DE_SERIE = "morena media-melena rizado negro [gafas] sudadera verde";
const TRENZAS = "morena trenzas rizado negro [gafas] sudadera verde"; // quien ve el de serie y toca «Trenzas»
const COLETA = "clara coleta liso negro [] camiseta verde"; // el de antes de quien tiene «mujer» en `perfil.avatar`
const ANA = { piel: "oscura", corte: "trenzas", tipo: "afro", colorPelo: "azul", cara: ["pecas"], ropa: "tirantes", colorRopa: "morado" };

// ---------- La operación, sobre un documento ----------
const DOC = { version: 2, perfil: { nombre: "Ana", sexo: "mujer" }, perfilOnboardingDone: true };
const estreno = (id, creada, args = opEstrenarAspecto().args) => ({ id, op: "estrenarAspecto", args, creada });
const cambio = (id, creada, aspecto) => ({ id, op: "editarApariencia", args: { cambios: { aspecto } }, creada });
function aplicar(doc, ...entradas) {
  let estados = { [D]: congelar(doc) };
  const resultados = entradas.map((entrada) => {
    const r = aplicarOperacion(REG, congelar(entrada), estados, T0);
    if (r.estados) estados = r.estados;
    return r.resultado || `${r.apartar} ${r.error}`;
  });
  return { doc: estados[D], resultados: resultados.join(" ") };
}
const tras = (doc, ...entradas) => { const r = aplicar(doc, ...entradas); return `${r.resultados}: ${linea(aparienciaDe(r.doc).aspecto)}`; };

const casosDeLaOperacion = [
  caso("Pone el de serie, sin tocar nada más y sin sello", () => {
    const { doc } = aplicar({ ...DOC, apariencia: { fondo: { cual: "menta", dibujos: true } } }, estreno("a1", T0));
    const { apariencia, ...resto } = doc;
    return { aspecto: linea(apariencia.aspecto), fondo: apariencia.fondo.cual, resto: canon(resto) };
  }, { aspecto: DE_SERIE, fondo: "menta", resto: canon(DOC) }),
  // Lo de «robot» no es de nadie: esa persona ya ve el de serie. Lo que hay y no se entiende puede ser de una versión más nueva.
  caso("Cede ante uno elegido, uno de los de antes, lo que esta copia no entiende y el sello de quien lo tocó; y si no hay nada de eso, no", () => ({
    elegido: tras({ ...DOC, apariencia: { aspecto: ANA } }, estreno("a1", T0)), coleta: tras({ ...DOC, perfil: { avatar: "mujer" } }, estreno("a1", T0)), corto: tras({ ...DOC, perfil: { avatar: "hombre" } }, estreno("a1", T0)),
    delFuturo: aplicar({ ...DOC, apariencia: { aspecto: "otra cosa" } }, estreno("a1", T0)).resultados, conSello: tras({ ...DOC, apariencia: { aspecto: null }, _sellos: { "apariencia.aspecto": [T0 - 9, "b1"] } }, estreno("a1", T0)),
    raro: tras({ ...DOC, perfil: { avatar: "robot" } }, estreno("a1", T0)), vacio: tras({ ...DOC, apariencia: { aspecto: null } }, estreno("a1", T0)), otroSello: tras({ ...DOC, _sellos: { "apariencia.fondo": [T0, "b1"] } }, estreno("a1", T0)),
  }), {
    elegido: "hecha: oscura trenzas afro azul [pecas] tirantes morado", coleta: "hecha: nada", corto: "hecha: nada", delFuturo: "hecha", conSello: "hecha: nada",
    raro: "aplicada: " + DE_SERIE, vacio: "aplicada: " + DE_SERIE, otroSello: "aplicada: " + DE_SERIE,
  }),
  caso("Repetida, o hecha en los dos aparatos, no cambia nada la segunda vez", () => tras(DOC, estreno("a1", T0 - 5), estreno("a1", T0 - 5), estreno("b1", T0)), "aplicada hecha hecha: " + DE_SERIE),
  caso("Cualquier elección le gana, hecha antes o después, y llegue antes o después", () => ({
    antesYDespues: tras(DOC, estreno("a1", T0 - 5), cambio("b1", T0 - 9, ANA)), antesYAntes: tras(DOC, cambio("b1", T0 - 9, ANA), estreno("a1", T0 - 5)), despues: tras(DOC, estreno("a1", T0 - 5), cambio("a2", T0, ANA)),
  }), {
    antesYDespues: "aplicada aplicada: oscura trenzas afro azul [pecas] tirantes morado", antesYAntes: "aplicada hecha: oscura trenzas afro azul [pecas] tirantes morado",
    despues: "aplicada aplicada: oscura trenzas afro azul [pecas] tirantes morado",
  }),
  // Si contara como un cambio más del muñeco, al compactar la cola quitaría el elegido sin haberse aplicado siquiera.
  caso("En la cola no sustituye a una elección que espera", () => cubre(REG, { ...estreno("a2", T0), estado: "pendiente" }, { ...cambio("a1", T0 - 5, ANA), estado: "pendiente" }), false),
  caso("Uno sin su forma se aparta", () => [undefined, {}, { aspecto: "trenzas" }, { aspecto: { piel: "clara" } }].map((args) => aplicar(DOC, { ...estreno("a1", T0), args }).resultados).join(" "), Array(4).fill("lanza estrenarAspecto: el muñeco no tiene su forma").join(" ")),
];

// ---------- Con dos aparatos ----------
const NUEVO = { nombre: "Ana", sexo: "mujer" };
const HOY = { anio: 2026, fecha: "2026-11-19" };
const SALTADA = { version: 2, perfilOnboardingDone: true }; // la cuenta de quien se saltó el alta
const RECIEN = { version: 2 }; // la de quien no la ha hecho
const estrenar = (p, resultado) => (resultado === "aplicada" ? hacer(p, opEstrenarAspecto()) : resultado);
const crearEnTusDatos = (p) => estrenar(p, hacer(p, opPerfil(valor(p), NUEVO, null, HOY)));
const altaEn = (p, perfil = NUEVO) => estrenar(p, hacer(p, { nombre: "guardarPerfilInicial", args: { perfil, ...HOY } }));
const elegirTrenzas = (p) => hacer(p, opAspecto(valor(p), { corte: "trenzas" }));
const pintado = (doc) => linea(aspectoPuesto(aparienciaDe(doc).aspecto, doc.perfil && doc.perfil.avatar));
const enTodas = ({ nube, a, b }) => ({ nube: pintado(nube.doc(D)), a: pintado(valor(a)), b: pintado(valor(b)), colas: estadosCola(a) + estadosCola(b) });
const todas = (cual) => ({ nube: cual, a: cual, b: cual, colas: "" });

// La app publicada antes de esta: no sabe de la apariencia y, a todo perfil sin `avatar`, le pone al leerlo el que le parece por el sexo.
const conElDeSuSexo = (doc) => (doc.perfil && !doc.perfil.avatar ? { ...doc, perfil: { ...doc.perfil, avatar: doc.perfil.sexo === "mujer" ? "mujer" : "hombre" } } : doc);
const COPIA_VIEJA = crearRegistro(juntarAreas([
  ...AREAS_DEL_MOTOR.filter(({ area }) => area !== "apariencia" && area !== "datos"),
  { ...AREAS_DEL_MOTOR.find(({ area }) => area === "datos"), claves: { [D]: { ...CLAVES_DATOS[D], migrar: (guardado, clave) => conElDeSuSexo(CLAVES_DATOS[D].migrar(guardado, clave)) } } },
]));

const casosConDosAparatos = [
  caso("Elegido en un aparato, y el perfil creado después en el otro, sin conexión: se queda el elegido", async () => {
    const todo = await dosAparatos(SALTADA);
    todo.A.desconectar();
    elegirTrenzas(todo.b);
    await todo.mundo.avanzar(10000);
    crearEnTusDatos(todo.a);
    const mientras = pintado(valor(todo.a));
    todo.A.conectar();
    await todo.mundo.avanzar(10000);
    return { mientras, ...enTodas(todo), nombre: todo.nube.doc(D).perfil.nombre };
  }, { mientras: DE_SERIE, ...todas(TRENZAS), nombre: "Ana" }),
  caso("Elegido sin conexión, y el perfil creado después en el otro, con ella: al volver la red se queda el elegido", async () => {
    const todo = await dosAparatos(SALTADA);
    todo.B.desconectar();
    elegirTrenzas(todo.b);
    await todo.mundo.avanzar(1000);
    crearEnTusDatos(todo.a);
    await todo.mundo.avanzar(10000);
    const mientras = pintado(valor(todo.a));
    todo.B.conectar();
    await todo.mundo.avanzar(10000);
    return { mientras, ...enTodas(todo) };
  }, { mientras: DE_SERIE, ...todas(TRENZAS) }),
  caso("El alta en los dos a la vez, y uno elegido en el primero o en el segundo que llega: se queda el elegido", async () => {
    const elegido = async (primero) => {
      const todo = await dosAparatos(RECIEN);
      const { a, b, A, mundo } = todo;
      A.desconectar();
      altaEn(b, { ...NUEVO, nombre: "B" });
      await mundo.avanzar(1000);
      altaEn(a, { ...NUEVO, nombre: "A" });
      elegirTrenzas(primero ? b : a);
      await mundo.avanzar(10000);
      A.conectar();
      await mundo.avanzar(10000);
      return { ...enTodas(todo), nombre: todo.nube.doc(D).perfil.nombre, avisos: a.avisos.map(({ tipo, op }) => `${tipo} ${op}`).join() };
    };
    return { enElPrimero: json(await elegido(true)), enElSegundo: json(await elegido(false)) };
  }, Object.fromEntries(["enElPrimero", "enElSegundo"].map((cual) => [cual, json({ ...todas(TRENZAS), nombre: "B", avisos: "descartada guardarPerfilInicial" })]))),
  caso("El alta con la coleta en una copia vieja, y otra sin conexión en la nueva: se queda la coleta, y no se guarda otro", async () => {
    const todo = await dosAparatos(RECIEN, COPIA_VIEJA);
    todo.A.desconectar();
    hacer(todo.b, { nombre: "guardarPerfilInicial", args: { perfil: { ...NUEVO, avatar: "mujer" }, ...HOY } });
    await todo.mundo.avanzar(1000);
    altaEn(todo.a);
    todo.A.conectar();
    await todo.mundo.avanzar(10000);
    return { ...enTodas(todo), guardado: "apariencia" in todo.nube.doc(D) };
  }, { ...todas(COLETA), guardado: false }),
  // Para esto se guarda el de serie. La copia vieja escribe su `perfil.avatar` con lo primero que cambia.
  caso("El alta de siempre, y después una copia vieja que guarda algo: el muñeco no cambia; y el que se elija luego, se queda", async () => {
    const todo = await dosAparatos(RECIEN, COPIA_VIEJA);
    altaEn(todo.a);
    await todo.mundo.avanzar(10000);
    hacer(todo.b, opPerfil(valor(todo.b), { ...valor(todo.b).perfil, nombre: "Ana B." }, undefined, HOY));
    await todo.mundo.avanzar(10000);
    const { nombre, avatar } = todo.nube.doc(D).perfil, tras = pintado(valor(todo.a));
    elegirTrenzas(todo.a);
    await todo.mundo.avanzar(10000);
    hacer(todo.b, opPerfil(valor(todo.b), { ...valor(todo.b).perfil, nombre: "Ana C." }, undefined, HOY));
    await todo.mundo.avanzar(10000);
    return { nombre, avatar, tras, ...enTodas(todo) };
  }, { nombre: "Ana B.", avatar: "mujer", tras: DE_SERIE, ...todas(TRENZAS) }),
];

// ---------- Sin sello, el motor sabe igual si ya está hecha ----------
const casosDelMotor = [
  caso("Con el perfil va en una sola escritura, y sale de la cola al verse en una foto, aunque tarde", async () => {
    const { mundo, A, a, b, nube, escritas } = await dosAparatos(RECIEN);
    A.retenerFotos = true;
    altaEn(a);
    await mundo.avanzar(10000);
    const esperando = `${estadosCola(a)} | ${pintado(valor(a))}`;
    A.soltarFotos();
    await mundo.avanzar(10 * 60 * 1000); // pasado el rato en el que una confirmada que no aparece en la nube se reenvía
    return { esperando, escritas: escritas(), sellos: "apariencia.aspecto" in nube.doc(D)._sellos, ...enTodas({ nube, a, b }) };
  }, { esperando: `guardarPerfilInicial:confirmada,estrenarAspecto:confirmada | ${DE_SERIE}`, escritas: 1, sellos: false, ...todas(DE_SERIE) }),
  caso("Si se pierde la respuesta, repetirla no hace nada; tampoco si entre medias se ha elegido otro", async () => {
    const conPerdida = async (como, entreMedias) => {
      const todo = await dosAparatos(RECIEN);
      todo.nube.perderRespuesta = como;
      altaEn(todo.a);
      await todo.mundo.avanzar(1500);
      if (entreMedias) elegirTrenzas(todo.b);
      await todo.mundo.avanzar(20000);
      return json({ ...enTodas(todo), escritas: todo.escritas(), avisos: todo.a.avisos.length });
    };
    return { repite: await conPerdida("repetir", false), falla: await conPerdida("fallar", false), conOtro: await conPerdida("fallar", true) };
  }, {
    repite: json({ ...todas(DE_SERIE), escritas: 1, avisos: 0 }), falla: json({ ...todas(DE_SERIE), escritas: 1, avisos: 0 }), conOtro: json({ ...todas(TRENZAS), escritas: 2, avisos: 0 }),
  }),
  caso("Con la foto de lo escrito sin llegar aún, la elección del otro aparato aparece en cuanto llega, y no se vuelve atrás", async () => {
    const todo = await dosAparatos(RECIEN);
    const { mundo, A, a, b } = todo;
    A.retenerFotos = true;
    altaEn(a);
    await mundo.avanzar(10000);
    elegirTrenzas(b);
    await mundo.avanzar(10000);
    const antes = pintado(valor(a)), vistos = [];
    a.motor.suscribir(D, (doc) => vistos.push(pintado(doc)));
    A.soltarFotos();
    await mundo.avanzar(10 * 60 * 1000);
    return { antes, vistos: vistos.join(" / "), ...enTodas(todo) };
  }, { antes: DE_SERIE, vistos: TRENZAS, ...todas(TRENZAS) }),
  caso("Dos pestañas, y recargar antes de que salga: se guarda una vez, y no deja nada en la cola", async () => {
    const todo = await dosAparatos(RECIEN);
    const { mundo, A, a, b, nube } = todo;
    const otra = await abrir(mundo, A, { registro: REG, ids: "c" }, [D]);
    A.desconectar();
    altaEn(a);
    await mundo.avanzar(100);
    const enLaOtra = pintado(valor(otra));
    a.motor.cerrar();
    otra.motor.cerrar();
    A.conectar();
    const recargada = await abrir(mundo, A, { registro: REG, ids: "d" }, [D]);
    await mundo.avanzar(20000);
    return { enLaOtra, escritas: todo.escritas(), ...enTodas({ nube, a: recargada, b }) };
  }, { enLaOtra: DE_SERIE, escritas: 1, ...todas(DE_SERIE) }),
];

// ---------- Cuándo se manda ----------
// `perfil`: el que hay antes. Devuelve cuántas veces se ha pedido guardar el muñeco, y detrás de qué.
async function alHacer(perfil, resultado, que) {
  const hecho = [];
  const datos = { actual: () => ({ ...DOC, perfil }), hacer: (nombre) => { hecho.push(nombre); return resultado; }, apuntarDecisiones: () => {} };
  let devuelto = null;
  function Usa() {
    const acciones = usePerfil(datos, { alCrear: () => hecho.push("muñeco") });
    React.useEffect(() => { devuelto = que(acciones); }, []); // eslint-disable-line react-hooks/exhaustive-deps
    return null;
  }
  await pintar(React.createElement(Usa));
  return `${hecho.join(" ")} | ${devuelto}`;
}
const casosDeCuando = [
  caso("El muñeco se manda detrás del perfil que se estrena, y solo si el perfil se ha guardado", async () => ({
    alta: await alHacer(null, "aplicada", (p) => p.guardarPerfilInicial(NUEVO)), otroAparato: await alHacer(null, "descartada", (p) => p.guardarPerfilInicial(NUEVO)),
    altaSaltada: await alHacer(null, "aplicada", (p) => p.savePerfil(NUEVO, null)), sinPoder: await alHacer(null, "bloqueado", (p) => p.savePerfil(NUEVO, null)),
    yaHabia: await alHacer({ nombre: "A" }, "aplicada", (p) => p.savePerfil(NUEVO, { nombre: "A" })), sinCambios: await alHacer(NUEVO, "aplicada", (p) => p.savePerfil(NUEVO, NUEVO)),
    saltar: await alHacer(null, "aplicada", (p) => p.skipPerfil()),
  }), {
    alta: "guardarPerfilInicial muñeco | aplicada", otroAparato: "guardarPerfilInicial | descartada", altaSaltada: "editarPerfil muñeco | aplicada", sinPoder: "editarPerfil | bloqueado",
    yaHabia: "editarPerfil | aplicada", sinCambios: " | hecha", saltar: "saltarPerfil | aplicada",
  }),
];

export const gruposEstrenarAvatar = () => [{ grupo: "El muñeco de quien estrena perfil", casos: [...casosDeLaOperacion, ...casosConDosAparatos, ...casosDelMotor, ...casosDeCuando] }];
