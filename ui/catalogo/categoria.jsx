// ---------- ui/catalogo/categoria.jsx ----------
// Una carpeta de la pestaña Platos por dentro: su plato de cerca, repartido, y debajo la lista con un − y + por plato (bocetos 34, 42 y 43). Hay dos clases
// (logica/platos.js): las que se reparten en %, que siempre suman 100, y las que van por veces. Todo se guarda solo y se puede deshacer
// (ui/catalogo/guardado-solo.js); tocar el nombre de un plato abre su hoja (ui/catalogo/platos.jsx).
import React, { useEffect, useRef } from "react";
import { composedMacros } from "macros";
import { grupoDeCerrados, tienePatron, VECES_MAX, VECES_MIN } from "grupos";
import { cantidadPara, esPorSemana, partesDe, platosDelReparto, repartir, repartoDeProteinas, tieneReparto, vecesDelPlato, HUECOS } from "platos";
import { t } from "i18n";
import { MasMenos } from "../comun/mas-menos.jsx";
import { BotonSecundario } from "../comun/botones.jsx";
import { useRecordado } from "../comun/recordado.js";
import { CATEGORY_META, MACRO_CATS } from "../comun/categorias.js";
import { FUENTE_TEXTO } from "../estilos.js";
import { DibujoAlimento, DibujoPlato, DibujosJuntos, alimentosDe } from "./dibujos.jsx";
import { Base } from "./mesa.jsx";
import { Arriba, FilaPlato, Guardado, Pagina, Tarjeta, avisoDelPlato, enPlatos } from "./piezas.jsx";
import { GrupoAbierto, nombreDeGrupo } from "./grupo.jsx";
import { PlatoRepartido } from "./plato-repartido.jsx";
import { useGuardadoSolo } from "./guardado-solo.js";

// Cada pantalla: la línea de arriba. `juntas`: las que llevan los botones para pasar de una a otra.
const LIGERAS = ["desayuno", "media_manana", "merienda"];
export const PANTALLAS_CATEGORIA = {
  proteina: { texto: "platos.sub.proteina", juntas: MACRO_CATS },
  carbo: { texto: "platos.sub.reparto", juntas: MACRO_CATS },
  verdura: { texto: "platos.sub.reparto", juntas: MACRO_CATS },
  grasa: { texto: "platos.sub.reparto", juntas: MACRO_CATS },
  desayuno: { texto: "platos.sub.reparto", juntas: LIGERAS },
  media_manana: { texto: "platos.sub.reparto", juntas: LIGERAS },
  merienda: { texto: "platos.sub.reparto", juntas: LIGERAS },
  cerrado: { texto: "platos.sub.cerrado" },
  especial: { texto: "platos.sub.especial" },
};

// Los botones de arriba, para pasar a otra parte sin volver a la mesa. Se cambia de pantalla y no se apila: la flecha vuelve siempre a la mesa.
function Partes({ categoria, juntas, empezar, idioma }) {
  return (
    <nav aria-label={t(idioma, "platos.partes")} style={{ display: "flex", flexWrap: "wrap", gap: "0 6px", marginBottom: 8 }}>
      {juntas.map((otra) => {
        const esta = otra === categoria;
        return (
          <button
            key={otra} type="button" aria-current={esta ? "page" : undefined} onClick={() => { if (!esta) empezar(otra); }}
            style={{ minHeight: 44, padding: "5px 0", border: "none", background: "none", fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: 700 }}
          >
            <span style={{ display: "block", padding: "8px 11px", borderRadius: 17, background: esta ? "var(--green)" : "var(--line)", color: esta ? "#fff" : "var(--ink)" }}>{t(idioma, CATEGORY_META[otra].labelKey)}</span>
          </button>
        );
      })}
    </nav>
  );
}

const Vacio = ({ children }) => <p style={{ margin: "10px 0", fontSize: 13.5, lineHeight: 1.5, color: "var(--ink-soft)" }}>{children}</p>;

// El orden de la lista y del plato se decide al entrar, de más a menos, y no cambia mientras se está: si no, la fila se iría de debajo del dedo al subirla.
// Lo que llegue después (de la hoja, o de otro aparato) va al final.
function useOrdenFijo(filas, cuanto) {
  const orden = useRef(null);
  if (!orden.current) orden.current = [...filas].sort((a, b) => cuanto(b) - cuanto(a)).map((f) => f.id);
  const sitio = (f) => { const i = orden.current.indexOf(f.id); return i < 0 ? orden.current.length : i; };
  return [...filas].sort((a, b) => sitio(a) - sitio(b));
}

// ---------- Las que se reparten en % ----------
// Los toques seguidos en un plato parten todos de lo que había al primero, aunque se haya guardado entre medias. Si cada uno partiera del anterior, los
// redondeos irían torciendo la proporción de los demás (subir uno a 97 y volver los dejaría iguales), y escribir «40» los pasaría antes por lo que da un «4».
// Se empieza de nuevo al tocar otro, o si el reparto ya no es el que dejó el último toque («Deshacer», una hoja, otro aparato).
function useReparto(platos, guardado) {
  const partida = useRef(null);
  const partes = partesDe(platos);
  const guardar = (nuevas, opciones) => guardado.poner({ ingredients: platos.map((p, i) => ({ id: p.id, campos: { probabilidad: nuevas[i] } })) }, opciones);
  function poner(i, n) {
    const ids = platos.map((p) => p.id).join();
    const p = partida.current;
    if (!p || p.i !== i || p.ids !== ids || p.dejado !== partes.join()) partida.current = { i, ids, partes };
    const nuevas = repartir(partida.current.partes, i, n);
    partida.current.dejado = nuevas.join();
    guardar(nuevas);
  }
  function mover(nuevas, { sigue }) {
    if (nuevas.length !== platos.length) return; // otro aparato ha añadido o quitado uno con el dedo puesto
    partida.current = null;
    guardar(nuevas, { sigue });
  }
  return { partes, poner, mover };
}

const gramosDe = (plato) => (plato.gramos ? `${plato.gramos} g` : null);
// Debajo del nombre: los gramos de una ración (o las kcal, en uno de varios alimentos) y la nota que le haya puesto la persona.
function detalleDelPlato(data, plato) {
  const m = plato.composicion ? composedMacros(data, plato, 1) : null;
  return [m ? `${Math.round(m.kcal)} kcal` : gramosDe(plato), plato.cantidad].filter(Boolean).join(" · ") || null;
}
function detalleDelCerrado(data, plato, idioma) {
  const n = (plato.composicion || []).length;
  const m = composedMacros(data, plato, 1);
  return [t(idioma, n === 1 ? "platos.alimentos.uno" : "platos.alimentos.varios", { n }), m && `${Math.round(m.kcal)} kcal`, plato.cantidad].filter(Boolean).join(" · ");
}

function VecesDeCerrados({ grupo, guardado, idioma }) {
  const etiqueta = t(idioma, "platos.cerrado.veces");
  return (
    <Tarjeta>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0 10px", minHeight: 56 }}>
        <span style={{ flex: "1 1 9em" }}>
          <span style={{ display: "block", fontSize: 15, fontWeight: 700 }}>{etiqueta}</span>
          <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>{t(idioma, "platos.cerrado.vecesAyuda")}</span>
        </span>
        <MasMenos
          valor={Number(grupo.cicloFrecuencia) || 0} onCambio={(n) => guardado.poner({ blocks: [{ id: grupo.id, campos: { cicloFrecuencia: n } }] })}
          min={VECES_MIN} max={VECES_MAX} etiqueta={etiqueta} idioma={idioma}
        />
      </div>
    </Tarjeta>
  );
}

function CarpetaEnPartes({ categoria, guardado, abrir, idioma }) {
  const { data } = guardado;
  const sinOrden = platosDelReparto(data, categoria);
  const deAntes = partesDe(sinOrden);
  const platos = useOrdenFijo(sinOrden, (p) => deAntes[sinOrden.indexOf(p)]);
  const { partes, poner, mover } = useReparto(platos, guardado);
  const cerrado = categoria === "cerrado";
  const grupo = cerrado ? grupoDeCerrados(data.blocks) : null;
  const solo = platos.length === 1;
  if (!platos.length) return <Tarjeta><Vacio>{t(idioma, "platos.vacio")}</Vacio></Tarjeta>;
  const dibujo = (plato) => (cerrado ? null : <DibujoPlato data={data} plato={plato} tamano={38} />);
  return (
    <>
      {grupo && <VecesDeCerrados grupo={grupo} guardado={guardado} idioma={idioma} />}
      <PlatoRepartido
        etiqueta={t(idioma, CATEGORY_META[categoria].labelKey)} onPartes={cerrado ? undefined : mover} onTocar={(id) => abrir(platos.find((p) => p.id === id))} idioma={idioma}
        porciones={platos.map((plato, i) => ({
          id: plato.id, nombre: plato.name, parte: partes[i], texto: `${partes[i]} %`, dibujo: (sitio) => <DibujoPlato data={data} plato={plato} {...sitio} />,
        }))}
      />
      <Guardado guardado={guardado} ayuda={t(idioma, cerrado || solo ? "platos.tocaElNombre" : "platos.arrastra")} idioma={idioma} />
      <Tarjeta>
        {platos.map((plato, i) => (
          <FilaPlato
            key={plato.id} primera={i === 0} nombre={plato.name} onClick={() => abrir(plato)} aviso={avisoDelPlato(data, plato, idioma)} dibujo={dibujo(plato)}
            detalle={cerrado ? <ConDibujos data={data} plato={plato}>{detalleDelCerrado(data, plato, idioma)}</ConDibujos> : detalleDelPlato(data, plato)}
          >
            <MasMenos
              valor={partes[i]} onCambio={(n) => poner(i, n)} min={solo ? 100 : 0} max={100} paso={5} unidad="%"
              etiqueta={t(idioma, "platos.cuantoSaleDe", { nombre: plato.name })} idioma={idioma}
            />
          </FilaPlato>
        ))}
      </Tarjeta>
      <p style={{ margin: "0 0 14px", fontSize: 13.5, fontWeight: 700, textAlign: "center", color: "var(--green)" }}>✓ {t(idioma, "platos.suma100")}</p>
    </>
  );
}
const ConDibujos = ({ data, plato, children }) => (
  <span style={{ display: "flex", alignItems: "center", gap: 9 }}><DibujosJuntos foods={alimentosDe(data, plato)} tamano={30} /><span style={{ minWidth: 0 }}>{children}</span></span>
);

// ---------- Las que van por veces ----------
// Las veces de un plato suelto, siempre contadas en las dos semanas. Uno «por semana» sube de dos en dos, una por semana.
function VecesDelPlato({ plato, guardado, idioma }) {
  const paso = esPorSemana(plato) ? 2 : 1;
  return (
    <MasMenos
      valor={vecesDelPlato(plato)} onCambio={(n) => guardado.poner({ ingredients: [{ id: plato.id, campos: { freqCantidad: cantidadPara(plato, n) } }] })}
      min={paso} max={HUECOS} paso={paso} soloPasos etiqueta={t(idioma, "platos.vecesDe", { nombre: plato.name })} idioma={idioma}
    />
  );
}
const cadaCuanto = (plato, idioma) => (esPorSemana(plato) ? t(idioma, "platos.cadaSemana", { n: plato.freqCantidad }) : t(idioma, "catalogo.cada2Semanas"));

// Un grupo en la lista: sus veces y, al tocarlo, lo de dentro. «Distinto cada semana» no tiene unas veces suyas: son la suma de las de sus platos.
function FilaGrupo({ fila, abierto, onAbrirlo, guardado, catalogo, abrir, idioma }) {
  const { bloque, platos } = fila;
  const { data } = guardado;
  const semanal = tienePatron(bloque);
  const nombre = nombreDeGrupo(bloque, idioma);
  // Lo que ve quien lo cambia es lo de ahora, así que se manda solo el modo: ni el nombre ni los platos.
  const ponerModo = (valor) => catalogo.saveGroup(bloque.id, { semanal: !valor }, { semanal: valor });
  return (
    <>
      <FilaPlato
        nombre={nombre} abierto={abierto} onClick={onAbrirlo} punta={<span aria-hidden="true" style={{ marginLeft: 7, fontSize: 10, color: "var(--ink-soft)" }}>{abierto ? "▲" : "▼"}</span>}
        dibujo={<DibujosJuntos foods={platos.flatMap((p) => alimentosDe(data, p).slice(0, 1))} tamano={34} max={2} />}
        detalle={semanal ? t(idioma, "platos.grupo.distinto") : enPlatos(platos.length, idioma)}
      >
        {semanal
          ? <span style={{ display: "inline-block", width: 60, marginRight: 44, fontSize: 16, fontWeight: 700, textAlign: "center" }}>{fila.veces}</span>
          : (
            <MasMenos
              valor={fila.veces} onCambio={(n) => guardado.poner({ blocks: [{ id: bloque.id, campos: { cicloFrecuencia: n } }] })} min={VECES_MIN} max={VECES_MAX}
              etiqueta={t(idioma, "platos.vecesDe", { nombre })} idioma={idioma}
            />
          )}
      </FilaPlato>
      {abierto && (
        <GrupoAbierto
          bloque={bloque} platos={platos} data={data} idioma={idioma} onAbrir={abrir}
          onModo={(valor) => guardado.hacerYa(() => ponerModo(valor), {
            alReves: () => ponerModo(!valor), sigueAsi: (d) => d.blocks.some((b) => b.id === bloque.id && tienePatron(b) === valor),
          })}
          onPlato={(id, campos) => guardado.poner({ ingredients: [{ id, campos }] })}
          onAnadir={() => { guardado.guardarYa(); catalogo.setEditing({ mode: "new", category: "proteina", blockId: bloque.id }); }}
          onNombre={() => catalogo.setEditingGroup({ mode: "edit", block: bloque })} onBorrar={() => catalogo.setConfirmDeleteGroup(bloque)}
        />
      )}
    </>
  );
}

// Lo que ocupa cada cosa en el plato de las proteínas, y al final lo que queda: para la base o, sin ella, sin llenar.
function porcionesDeProteina(data, filas, { base, quedan }, idioma) {
  const deFila = (fila) => {
    const foods = (fila.platos || [fila.plato]).flatMap((p) => alimentosDe(data, p)).slice(0, 1);
    return {
      id: fila.id, nombre: fila.bloque ? nombreDeGrupo(fila.bloque, idioma) : fila.plato.name, parte: fila.veces, texto: String(fila.veces),
      dibujo: (sitio) => <DibujoAlimento food={foods[0]} {...sitio} />,
    };
  };
  const resto = base
    ? { id: base.id, nombre: base.name, parte: quedan, texto: t(idioma, "platos.base"), dibujo: (sitio) => <DibujoPlato data={data} plato={base} {...sitio} /> }
    : { id: "sin-base", nombre: "", parte: quedan, texto: String(quedan), sinNada: true };
  return [resto, ...filas.filter((f) => !f.base && f.cuentan && f.veces > 0).map(deFila)].filter((p) => p.parte > 0);
}
const avisoDelReparto = ({ base, quedan, sobran }, idioma) => {
  if (sobran) return t(idioma, "platos.noCaben", { n: sobran });
  return !base && quedan ? t(idioma, "platos.sinBase", { n: quedan }) : null;
};

function Proteinas({ guardado, catalogo, abrir, grupoAbierto, idioma }) {
  const { data } = guardado;
  const reparto = repartoDeProteinas(data);
  const filas = useOrdenFijo(reparto.filas, (f) => (f.base ? Infinity : f.veces));
  const [abierto, setAbierto] = useRecordado("grupo", grupoAbierto || null);
  // Uno recién creado sale ya desplegado: lo siguiente es añadirle platos.
  const grupos = filas.filter((f) => f.bloque).map((f) => f.id).join();
  const habia = useRef(null); // los que había al tocar «Crear grupo»
  useEffect(() => {
    const nuevo = habia.current && grupos.split(",").find((id) => id && !habia.current.includes(id));
    if (!nuevo) return;
    habia.current = null;
    setAbierto(nuevo);
  }, [grupos, setAbierto]);
  const aviso = filas.length > 0 && avisoDelReparto(reparto, idioma);
  const porciones = porcionesDeProteina(data, filas, reparto, idioma);
  function tocar(id) {
    const fila = filas.find((f) => f.id === id);
    if (fila.bloque) setAbierto(id);
    else abrir(fila.plato);
  }
  return (
    <>
      {filas.length > 0 && <PlatoRepartido etiqueta={t(idioma, "categoria.proteina")} porciones={porciones} onTocar={tocar} idioma={idioma} />}
      {filas.length > 0 && <Guardado guardado={guardado} ayuda={t(idioma, "platos.tocaElNombre")} idioma={idioma} />}
      {aviso && <p style={{ margin: "0 0 12px", padding: "10px 14px", borderRadius: 14, background: "var(--mustard-soft)", fontSize: 13, lineHeight: 1.45 }}>{aviso}</p>}
      <Tarjeta>
        {!filas.length && <Vacio>{t(idioma, "platos.vacio")}</Vacio>}
        {filas.map((fila, i) => (fila.bloque
          ? <FilaGrupo key={fila.id} fila={fila} abierto={abierto === fila.id} onAbrirlo={() => setAbierto(abierto === fila.id ? null : fila.id)} guardado={guardado} catalogo={catalogo} abrir={abrir} idioma={idioma} />
          : (
            <FilaPlato
              key={fila.id} primera={i === 0} nombre={fila.plato.name} onClick={() => abrir(fila.plato)} dibujo={<DibujoPlato data={data} plato={fila.plato} tamano={38} />}
              detalle={fila.base ? t(idioma, "platos.baseDentro") : cadaCuanto(fila.plato, idioma)} aviso={avisoDelPlato(data, fila.plato, idioma)}
            >
              {fila.base ? <Base idioma={idioma} /> : <VecesDelPlato plato={fila.plato} guardado={guardado} idioma={idioma} />}
            </FilaPlato>
          )))}
      </Tarjeta>
      <BotonSecundario relleno onClick={() => { habia.current = grupos.split(","); catalogo.setEditingGroup({ mode: "new" }); }} style={{ width: "100%", borderRadius: 16, background: "var(--line)" }}>{t(idioma, "catalogo.crearGrupo")}</BotonSecundario>
    </>
  );
}

// Los especiales no se reparten nada: se añaden a la comida que toque, así que no llevan plato, solo sus veces.
function Especiales({ guardado, abrir, idioma }) {
  const { data } = guardado;
  const platos = data.ingredients.filter((i) => i.category === "especial");
  return (
    <>
      <Tarjeta>
        {!platos.length && <Vacio>{t(idioma, "platos.vacio")}</Vacio>}
        {platos.map((plato, i) => (
          <FilaPlato
            key={plato.id} primera={i === 0} nombre={plato.name} onClick={() => abrir(plato)} dibujo={<DibujoPlato data={data} plato={plato} tamano={38} />}
            detalle={[gramosDe(plato), cadaCuanto(plato, idioma)].filter(Boolean).join(" · ")} aviso={avisoDelPlato(data, plato, idioma)}
          >
            <VecesDelPlato plato={plato} guardado={guardado} idioma={idioma} />
          </FilaPlato>
        ))}
      </Tarjeta>
      {platos.length > 0 && <Guardado guardado={guardado} ayuda={t(idioma, "catalogo.especial.extraNote")} idioma={idioma} />}
    </>
  );
}

// `params.grupo`: el grupo que se abre al entrar (tocado en la lista de la mesa).
export function PantallaCategoria({ categoria, data, catalogo, params, empezar, idioma }) {
  const { texto, juntas } = PANTALLAS_CATEGORIA[categoria];
  const guardado = useGuardadoSolo(data, catalogo);
  // La hoja parte de lo guardado: lo que se acaba de tocar se guarda antes de abrirla.
  const abrir = (plato) => { guardado.guardarYa(); catalogo.setEditing({ mode: "edit", category: categoria, ingredient: plato, blockId: plato.blockId }); };
  const anadir = () => { guardado.guardarYa(); catalogo.setEditing({ mode: "new", category: categoria }); };
  const comunes = { guardado, abrir, idioma };
  return (
    <Pagina>
      <Arriba texto={t(idioma, texto)} boton={t(idioma, "platos.anadir")} onAnadir={anadir} />
      {juntas && <Partes categoria={categoria} juntas={juntas} empezar={empezar} idioma={idioma} />}
      {tieneReparto(categoria) && <CarpetaEnPartes categoria={categoria} {...comunes} />}
      {categoria === "proteina" && <Proteinas catalogo={catalogo} grupoAbierto={params && params.grupo} {...comunes} />}
      {categoria === "especial" && <Especiales {...comunes} />}
    </Pagina>
  );
}
