// ---------- ui/menu/notas-compra.js ----------
// De qué son las notas de la compra: una por carpeta, con lo que pide cada menú, y «Limpieza y casa», que es la misma en los dos. Las pinta
// nevera-compra.jsx y las cuentas son de logica/compra-notas.js. Cada menú tiene las suyas:
//
// - El completo sabe cuánto hace falta y lo que hay en casa (logica/lista-compra-neta.js), por carpetas del catálogo, como la despensa. Con el menú
//   confirmado, tachar mete lo comprado en la despensa y destachar lo saca. Mientras no lo está es PROVISIONAL: se calcula igual pero no se tacha,
//   porque eso mete cosas en la despensa y solo tiene sentido con un menú decidido (decisión del usuario).
// - El simple no lleva cantidades ni mira la despensa: qué alimentos hacen falta, por categoría de plato. Lo tachado se guarda en
//   data.listaCompraSimple hasta que se genera otro (useMenu, ui/estado/menu.js).
//
// Ninguno cuenta los días anteriores a generar el menú: la regla, en logica/menu-fechas.js.
import { calcularListaCompra } from "comida-calculo";
import { cuentaDeLaCompra } from "compra-notas";
import { stockAlimento } from "despensa";
import { CATEGORIAS_ALIMENTOS } from "datos-iniciales";
import { menuEnUso } from "menu-en-uso";
import { huecosDeLaCompra, semanaAlAbrir } from "menu-fechas";
import { t } from "i18n";
import { CATEGORY_META, MACRO_CATS, ESPECIALES_CATS } from "../comun/categorias.js";
import { useHoy } from "../comun/hoy.js";
import { leerMenuEnUso } from "../estado/menu-en-uso.js";

// Gramos en kg a partir de 1 kg (con un decimal), en g por debajo — así se ha escrito siempre la
// lista de la compra.
function formatoCantidad(gramos) {
  const kg = gramos / 1000;
  return kg >= 1 ? `${Math.round(kg * 10) / 10} kg` : `${Math.round(gramos)} g`;
}

const necesitasTienes = (f, idioma) => t(idioma, "listaCompra.necesitasTienes", { necesito: formatoCantidad(f.necesito), tengo: formatoCantidad(f.tengo) });

// Las filas repartidas por carpeta, en el orden de las carpetas y sin las vacías. `carpetas`: `[clave, titulo]`.
const porCarpetas = (carpetas, filas, claveDe) => carpetas
  .map(([clave, titulo]) => ({ clave, titulo, filas: filas.filter((f) => claveDe(f) === clave) }))
  .filter((nota) => nota.filas.length);

// ---------- El completo ----------
const SIN_CATEGORIA = "__sin_categoria";
const hayQueComprar = (f) => f.comprado || (f.sinCantidad ? f.comprar : f.comprar > 0);

// Lo que falta de algo ya tachado, o null. Lo comprado para una semana sale tachado también en la otra, que puede pedir más. Se mira lo que hay de verdad en
// la despensa y no lo que se compró, porque puede estar ya comido.
//
// Unos gramos de menos no son que falte: lo que hace falta se redondea una vez, y cada comida hecha se descuenta ya redondeada, así que al ir cocinando se
// pierde hasta medio gramo en cada una. Se perdonan 10 g, pero no más de la mitad de lo que pide el menú: de 8 g de semillas, sin nada en casa, faltan 8.
const REDONDEO = 10;
function loQueFalta(f, despensa) {
  if (!f.comprado || f.sinCantidad || !f.foodId) return null;
  const falta = f.necesito - Math.round(stockAlimento(despensa, f.foodId).gramos);
  return falta > Math.min(REDONDEO, f.necesito / 2) ? formatoCantidad(falta) : null;
}

// Lo de la derecha es lo que hay que comprar o, tachada, lo que se compró. La verdura y la fruta, sin cantidad. Lo que ya se tiene se dice solo cuando hay
// algo: si no, comprar y necesitar son lo mismo. De lo tachado se dice cuánto falta todavía, si falta.
function filaPorComprar(f, despensa, idioma) {
  const comprado = (f.compra && f.compra.delta) || f.comprar;
  return {
    clave: f.key, nombre: f.nombre, categoria: f.categoria, tachada: !!f.comprado,
    cantidad: f.sinCantidad ? null : formatoCantidad(f.comprado ? comprado : f.comprar),
    falta: loQueFalta(f, despensa.despensa),
    debajo: !f.sinCantidad && !f.comprado && f.tengo > 0 ? necesitasTienes(f, idioma) : null,
    alternar: despensa.confirmado ? () => (f.comprado ? despensa.desComprar(f) : despensa.comprar(f)) : null,
  };
}

// `{ notas, enCasa }`: lo que hay que comprar y, aparte, lo que pide el menú y ya está en casa.
export function comidaDelCompleto(despensa, alcance, idioma) {
  const filas = despensa.listaNeta(alcance, idioma);
  const carpetas = [...CATEGORIAS_ALIMENTOS.map((c) => [c.key, t(idioma, c.labelKey)]), [SIN_CATEGORIA, t(idioma, "categoriaAlimento.sinCategoria")]];
  const claveDe = (f) => (CATEGORIAS_ALIMENTOS.some((c) => c.key === f.categoria) ? f.categoria : SIN_CATEGORIA);
  return {
    notas: porCarpetas(carpetas, filas.filter(hayQueComprar).map((f) => filaPorComprar(f, despensa, idioma)), claveDe),
    enCasa: filas.filter((f) => !hayQueComprar(f)).map((f) => ({
      clave: f.key, nombre: f.nombre, detalle: f.sinCantidad ? t(idioma, "listaCompra.loTienes") : necesitasTienes(f, idioma),
    })),
  };
}

// ---------- El simple ----------
const CATEGORIAS = [...MACRO_CATS, ...ESPECIALES_CATS];

export function comidaDelSimple(data, { menu, fecha, toggleMarcadoCompra }, alcance, idioma) {
  const marcados = (data.listaCompraSimple && data.listaCompraSimple.marcados) || {};
  const filas = calcularListaCompra(data, huecosDeLaCompra(menu, fecha), alcance, { conCantidades: false, idioma })
    .map((f) => ({ clave: f.key, nombre: f.nombre, categoria: f.categoria, tachada: !!marcados[f.key], alternar: () => toggleMarcadoCompra(f.key) }));
  return { notas: porCarpetas(CATEGORIAS.map((c) => [c, t(idioma, CATEGORY_META[c].labelKey)]), filas, (f) => f.categoria), enCasa: [] };
}

// ---------- Limpieza y casa ----------
// No depende del menú, así que se tacha aunque no esté confirmado. Es la misma lista que hay debajo del fregadero. Su nota está siempre, también vacía: es
// por donde se entra a apuntar.
export const notaDeLimpieza = ({ limpieza, alternarLimpieza }, idioma) => ({
  clave: "limpieza", titulo: t(idioma, "listaCompra.limpieza"), fija: true,
  filas: limpieza.map((c) => ({ clave: "limpieza:" + c.id, nombre: c.nombre, tachada: !!c.comprado, alternar: () => alternarLimpieza(c.id) })),
});

// ---------- Cuánto falta, para la nota de la nevera de «¿Qué tengo?» ----------
// Lo mismo que dirá la compra al abrirla desde ahí: la del menú en uso, en la semana en la que se está. Sin ningún menú, solo lo de limpieza.
export function useFaltanPorComprar({ data, menuCompleto, menuSimple, despensa, idioma }) {
  const hoy = useHoy();
  const { enUso } = menuEnUso({ apuntado: leerMenuEnUso(), completo: menuCompleto, simple: menuSimple });
  const ciclo = enUso === "simple" ? menuSimple : menuCompleto;
  const alcance = enUso && semanaAlAbrir(ciclo.fecha.inicio, hoy, ciclo.semana);
  const comida = enUso ? comidaDe(enUso, ciclo, { data, despensa, alcance, idioma }).notas : [];
  return cuentaDeLaCompra([...comida, notaDeLimpieza(despensa, idioma)]).quedan;
}

export const comidaDe = (menu, ciclo, { data, despensa, alcance, idioma }) => (menu === "simple"
  ? comidaDelSimple(data, ciclo, alcance, idioma)
  : comidaDelCompleto(despensa, alcance, idioma));
