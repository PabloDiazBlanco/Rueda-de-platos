// ---------- ui/menu/lista-compra-simple.jsx ----------
// La lista de la compra del Menú simple: qué alimentos hacen falta, sin cantidades, agrupados por categoría de ingrediente. Las marcas de «ya lo
// tengo» se guardan en data.listaCompraSimple y sobreviven a cerrar la app: solo se olvidan cuando se genera un menú nuevo (ver useMenu,
// ui/estado/menu.js). No mira la despensa: para eso está la del completo (lista-compra-neta.jsx).
import React from "react";
import { calcularListaCompra } from "comida-calculo";
import { huecosDeLaCompra } from "menu-fechas";
import { t } from "i18n";
import { CATEGORY_META, MACRO_CATS, ESPECIALES_CATS } from "../comun/categorias.js";
import { MarcoLista, GrupoLista, FilaLista } from "./lista-compra-piezas.jsx";

const CATEGORIAS = [...MACRO_CATS, ...ESPECIALES_CATS];

export function ListaCompraSimple({ data, menu, fecha, alcance, setAlcance, onAlternar, idioma }) {
  const filas = calcularListaCompra(data, huecosDeLaCompra(menu, fecha), alcance, { conCantidades: false, idioma });
  const marcados = (data.listaCompraSimple && data.listaCompraSimple.marcados) || {};
  const marcada = (fila) => !!marcados[fila.key];
  const grupos = CATEGORIAS
    .map((categoria) => ({ categoria, filas: filas.filter((f) => f.categoria === categoria) }))
    .filter((g) => g.filas.length);
  const nombreDe = (categoria) => t(idioma, CATEGORY_META[categoria].labelKey);

  return (
    <MarcoLista
      alcance={alcance}
      setAlcance={setAlcance}
      fecha={fecha}
      vacia={filas.length === 0}
      resumen={t(idioma, "listaCompra.marcados", { marcados: filas.filter(marcada).length, total: filas.length })}
      // Para compartir, lo que no está marcado como «ya lo tengo».
      secciones={filas.length > 0 ? grupos.map((g) => ({ titulo: nombreDe(g.categoria), lineas: g.filas.filter((f) => !marcada(f)).map((f) => ({ texto: f.nombre })) })) : null}
      idioma={idioma}
    >
      {grupos.map(({ categoria, filas: delGrupo }) => {
        const { icon: Icono, color } = CATEGORY_META[categoria];
        return (
          <GrupoLista key={categoria} dibujo={<Icono size={13} color={color} />} nombre={nombreDe(categoria)} color={color}>
            {delGrupo.map((f) => <FilaLista key={f.key} nombre={f.nombre} tachada={marcada(f)} onCambiar={() => onAlternar(f.key)} />)}
          </GrupoLista>
        );
      })}
    </MarcoLista>
  );
}
