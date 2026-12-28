// ---------- ui/menu/lista-compra-neta.jsx ----------
// La lista de la compra del Menú completo: «necesitas · tienes · comprar» por alimento, agrupada por carpeta del catálogo, como la despensa. Resta
// lo que ya hay en casa (logica/lista-compra-neta.js) y llega ya sin los días anteriores a generar el menú (useDespensa). Arriba, lo que hay que
// comprar; después, la limpieza y las cosas de casa, para tenerlo todo junto en el súper; y abajo, plegado, lo que ya está en casa.
//
// Con el menú confirmado, tachar una fila mete lo comprado en la despensa y destacharla lo saca. Mientras no lo está es PROVISIONAL: se calcula
// igual (contra lo que hay hoy en casa) pero sin casillas, porque tachar mete cosas en la despensa y eso solo tiene sentido con un menú decidido
// (decisión del usuario).
import React from "react";
import { Check } from "lucide-react";
import { t } from "i18n";
import { CATEGORIAS_ALIMENTOS } from "datos-iniciales";
import { useRecordado } from "../comun/recordado.js";
import { MarcoLista, GrupoLista, FilaLista, formatoCantidad, textoSinCompra } from "./lista-compra-piezas.jsx";
import { FUENTE_TEXTO } from "../estilos.js";

const SIN_CATEGORIA = { key: "__sin_categoria", labelKey: "categoriaAlimento.sinCategoria", emoji: "🗂️" };
const hayQueComprar = (f) => f.comprado || (f.sinCantidad ? f.comprar : f.comprar > 0);

// Las filas, por carpeta del catálogo y en su orden. Las de un alimento sin carpeta (o con una que ya no existe), al final.
function porCarpetas(filas) {
  const claveDe = (f) => (CATEGORIAS_ALIMENTOS.some((c) => c.key === f.categoria) ? f.categoria : SIN_CATEGORIA.key);
  return [...CATEGORIAS_ALIMENTOS, SIN_CATEGORIA]
    .map((carpeta) => ({ carpeta, filas: filas.filter((f) => claveDe(f) === carpeta.key) }))
    .filter((g) => g.filas.length);
}

const necesitasTienes = (f, idioma) => (f.sinCantidad ? null : t(idioma, "listaCompra.necesitasTienes", { necesito: formatoCantidad(f.necesito), tengo: formatoCantidad(f.tengo) }));

function textoResumen({ porComprar, confirmado, fecha, alcance, idioma }) {
  if (porComprar.length === 0) return textoSinCompra(fecha, alcance, idioma);
  if (!confirmado) return t(idioma, "listaCompra.resumenProvisional", { total: porComprar.length });
  return t(idioma, "listaCompra.resumenNeto", { comprados: porComprar.filter((f) => f.comprado).length, total: porComprar.length });
}

export function ListaCompraNeta({ fecha, alcance, setAlcance, despensa, idioma }) {
  const { confirmado, limpieza } = despensa;
  const filas = despensa.listaNeta(alcance, idioma);
  const porComprar = filas.filter(hayQueComprar);
  const enCasa = filas.filter((f) => !hayQueComprar(f));
  const grupos = porCarpetas(porComprar);

  // Para compartir: lo que queda por comprar (sin lo ya tachado), con lo que hay que comprar de cada cosa, y al final la limpieza pendiente.
  const secciones = [
    ...grupos.map((g) => ({
      titulo: t(idioma, g.carpeta.labelKey),
      lineas: g.filas.filter((f) => !f.comprado).map((f) => ({ texto: f.nombre, detalle: f.sinCantidad ? null : formatoCantidad(f.comprar) })),
    })),
    { titulo: t(idioma, "listaCompra.limpieza"), lineas: limpieza.filter((c) => !c.comprado).map((c) => ({ texto: c.nombre })) },
  ];

  return (
    <MarcoLista
      alcance={alcance}
      setAlcance={setAlcance}
      fecha={fecha}
      aviso={!confirmado && <AvisoProvisional onConfirmar={despensa.confirmar} idioma={idioma} />}
      vacia={filas.length === 0 && limpieza.length === 0}
      resumen={textoResumen({ porComprar, confirmado, fecha, alcance, idioma })}
      secciones={secciones}
      idioma={idioma}
    >
      {grupos.map(({ carpeta, filas: delGrupo }) => (
        <GrupoLista key={carpeta.key} dibujo={carpeta.emoji} nombre={t(idioma, carpeta.labelKey)}>
          {delGrupo.map((f) => <FilaPorComprar key={f.key} fila={f} confirmado={confirmado} despensa={despensa} idioma={idioma} />)}
        </GrupoLista>
      ))}

      {/* Limpieza y casa: no depende del menú, así que se puede tachar aunque no esté confirmado.
          Tachar aquí es lo mismo que tacharlo debajo del fregadero. */}
      {limpieza.length > 0 && (
        <GrupoLista dibujo="🧽" nombre={t(idioma, "listaCompra.limpieza")}>
          {limpieza.map((c) => <FilaLista key={c.id} nombre={c.nombre} tachada={c.comprado} onCambiar={() => despensa.alternarLimpieza(c.id)} />)}
        </GrupoLista>
      )}

      {enCasa.length > 0 && <YaEnCasa filas={enCasa} idioma={idioma} />}
    </MarcoLista>
  );
}

function AvisoProvisional({ onConfirmar, idioma }) {
  return (
    <div style={{ background: "var(--mustard-soft)", borderRadius: 9, padding: "9px 11px", marginBottom: 12, fontFamily: FUENTE_TEXTO }}>
      <div style={{ fontSize: 12, color: "var(--ink)", lineHeight: 1.45 }}>{t(idioma, "listaCompra.provisional")}</div>
      <button
        onClick={onConfirmar}
        style={{
          marginTop: 8, fontFamily: FUENTE_TEXTO, fontSize: 12, fontWeight: 700, color: "#fff", background: "var(--green)",
          border: "none", borderRadius: 7, padding: "6px 11px", cursor: "pointer",
        }}
      >
        {t(idioma, "menu.confirmar.boton")}
      </button>
    </div>
  );
}

// Una fila de lo que hay que comprar. Con el menú confirmado lleva casilla: tacharla mete en la despensa la cantidad de «comprar» (o marca «tengo»
// en verdura y fruta) y la fila se queda tachada enseñando lo comprado; destacharla lo deshace. Sin confirmar, la misma fila pero sin casilla.
function FilaPorComprar({ fila, confirmado, despensa, idioma }) {
  const alternar = () => (fila.comprado ? despensa.desComprar(fila) : despensa.comprar(fila));
  return (
    <FilaLista
      nombre={fila.nombre}
      debajo={necesitasTienes(fila, idioma)}
      derecha={textoComprar(fila, idioma)}
      tachada={fila.comprado}
      onCambiar={confirmado ? alternar : null}
    />
  );
}

function textoComprar(fila, idioma) {
  if (fila.sinCantidad) return t(idioma, fila.comprado ? "listaCompra.compradoSinCantidad" : "listaCompra.aComprar");
  if (!fila.comprado) return t(idioma, "listaCompra.comprar", { n: formatoCantidad(fila.comprar) });
  return t(idioma, "listaCompra.comprado", { n: formatoCantidad((fila.compra && fila.compra.delta) || fila.comprar) });
}

// Lo que ya está en casa, plegado: solo interesa a quien quiera comprobarlo.
function YaEnCasa({ filas, idioma }) {
  const [abierto, setAbierto] = useRecordado("verEnCasa", false);
  return (
    <div>
      <button
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        style={{
          background: "none", border: "none", padding: 0, cursor: "pointer", marginBottom: 4,
          fontFamily: FUENTE_TEXTO, fontSize: 11, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.5,
        }}
      >
        {abierto ? "▾" : "▸"} {t(idioma, "listaCompra.yaEnCasa", { n: filas.length })}
      </button>
      {abierto && (
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {filas.map((f) => (
            <div key={f.key} style={{ display: "flex", alignItems: "center", gap: 9, padding: "5px 8px", fontFamily: FUENTE_TEXTO }}>
              <Check size={14} color="var(--green)" style={{ flexShrink: 0 }} />
              <span style={{ flex: 1, fontSize: 12.5, color: "var(--ink-soft)" }}>{f.nombre}</span>
              <span style={{ fontSize: 11, color: "var(--ink-soft)", textAlign: "right" }}>{necesitasTienes(f, idioma) || t(idioma, "listaCompra.loTienes")}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
