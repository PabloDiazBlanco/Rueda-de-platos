// ---------- ui/menu/menu-completo.jsx ----------
// Pantalla de Menú completo: un día cada vez y, de él, una comida en grande con sus gramos, sus kcal y sus macros, que se da por hecha o se cambia ahí mismo; y
// debajo, el día contra sus objetivos. Desde la Fase A de la despensa, un menú recién generado es un borrador hasta que se confirma: solo entonces su lista de
// la compra se puede tachar (y llena la despensa) y las comidas hechas descuentan de ella (ver useDespensa, ui/estado/despensa.js).
//
// Aquí se decide qué se enseña de cada comida y qué se guarda al marcarla; lo que se ve, en sus piezas: un-dia.jsx (el día), tarjeta-comida.jsx, estadisticas.jsx
// y hoja-menu.jsx («⋯»). Lo que se guarda no ha cambiado con esta pantalla.
import React, { useState, useEffect } from "react";
import { registroComida, registroNoHecha, huecoDeNoHecha, motivoSinHueco, fechaDeNoHecha, esLaComidaDeHoy, estaHecha, respuestaDe, tieneCambios, indiceRegistros, totalesComidaReal, totalesDiaReal, NO_COMI } from "comida-real";
import { alimentosDeLaComida, comidaAlLlegar, comidaQueToca, comidoHoy, datosQueFaltan, marcadaYa, marcasDeEstaVuelta, marcasDelMenu } from "menu-dia";
import { fechaISO } from "peso";
import { sumarDias } from "entreno-calculo";
import { t } from "i18n";
import { entradaActual } from "menu-operaciones";
import { mesDeFechaComida, mesesDelMenu } from "comidas-meses";
import { fechaDelHueco } from "menu-fechas";
import { useMesesDeComidas } from "../comun/meses-comidas.js";
import { useApuntarMenuEnUso } from "../estado/menu-en-uso.js";
import { BarraDelMenu, SinConfirmar, SinMenu } from "./arriba.jsx";
import { conMiles } from "./cifras.js";
import { MealDetailModal } from "./detalle-comida.jsx";
import { DayStatsPanel, HojaDeObjetivos, ResumenSaludPublica } from "./estadisticas.jsx";
import { FechaDelMenu, useDiaDelMenu } from "./fecha-menu.jsx";
import { GenerandoMenu } from "./generando.jsx";
import { HojaDeCompartir, HojaDelMenu } from "./hoja-menu.jsx";
import { HojaDeAnteriores } from "./historial.jsx";
import { PlatoDeComida } from "./plato.jsx";
import { diaDeHoy, nombreDelDia } from "./selector-dia.jsx";
import { Acciones, Marcada, TarjetaComida, platoDe } from "./tarjeta-comida.jsx";
import { UnDia, horaDeAhora, useComidaDelDia } from "./un-dia.jsx";

const diaSemana = (f) => diaDeHoy(new Date(f + "T12:00:00"));

// «Ahora toca», «Hecha»... o qué día es, si no es el de hoy. `toca`: el id de la que toca, o null.
function pastillaDe(meal, { registro, esLaDeHoy, toca, hoy, inicio, idioma }) {
  if (estaHecha(registro)) return { texto: t(idioma, "menuDia.hecha"), tono: "verde" };
  if (respuestaDe(registro)) return { texto: t(idioma, "menuDia.noHecha"), tono: "cafe" };
  if (esLaDeHoy) return meal.id === toca ? { texto: t(idioma, "menuDia.ahoraToca"), tono: "mostaza" } : null;
  const fecha = fechaDelHueco(inicio, meal);
  const cerca = { [sumarDias(hoy, 1)]: "menuDia.manana", [sumarDias(hoy, -1)]: "menuDia.ayer" }[fecha];
  return { texto: cerca ? t(idioma, cerca) : nombreDelDia(meal.day, fecha, idioma, true), tono: cerca === "menuDia.manana" ? "mostaza" : "gris" };
}

// Lo que conviene saber de la comida antes de abrirla. «Ajustada», solo si ha tocado sus raciones la persona (llevan la marca `_t`, logica/menu-operaciones.js):
// las de la app salen distintas de 1 en casi todas, y aquí ya se ven los gramos.
function etiquetasDe(meal, totales, idioma) {
  const ajustada = Object.keys(meal._t || {}).length > 0 && Object.values(meal.raciones || {}).some((v) => Number(v) !== 1);
  return [
    meal.garbanzos && { texto: t(idioma, "menu.garbanzos5050"), tono: "mostaza" },
    ajustada && { texto: t(idioma, "menu.ajustada"), tono: "verde" },
    totales.cambiada && { texto: t(idioma, "menu.cambiada"), tono: "mostaza" },
  ].filter(Boolean);
}

// El día en una línea: «Hoy · 383 de 1.800 kcal» con lo que se lleva comido, o lo que suma el menú.
function subtituloDelDia({ esHoy, loComido, kcal, objetivo, semana, conFecha, idioma }) {
  const n = conMiles(kcal, idioma);
  const total = objetivo && conMiles(objetivo, idioma);
  const delDia = () => {
    if (esHoy && !loComido) return t(idioma, "menuDia.enElMenu", { n });
    return total ? t(idioma, "menuDia.deTotal", { n, total }) : t(idioma, "menu.kcal", { n });
  };
  // Sin fecha, el nombre del día vale para las dos semanas: hay que decir cuál.
  return [esHoy && t(idioma, "menuDia.hoy"), !conFecha && t(idioma, "menu.semana", { n: semana }), delDia()].filter(Boolean).join(" · ");
}

// El mes de `generatedAt` (UTC) se saca en hora local, como las fechas de las comidas: si no, un menú generado en América la última tarde de un mes
// empezaría un mes tarde (ronda 1 de la revisión del diseño de S5, S4).
function mesEnQueSeGenero(menu, history) {
  const idEntrada = entradaActual(menu, history);
  const entrada = (history || []).find((e) => e && e.id === idEntrada);
  const generadoEn = entrada && typeof entrada.generatedAt === "string" ? new Date(entrada.generatedAt) : null;
  return generadoEn && !Number.isNaN(generadoEn.getTime()) ? mesDeFechaComida(fechaISO(generadoEn)) : null;
}

export function MenuView({ menu, onGenerate, generando, onUndo, puedeDeshacer, menuWeek: semanaGuardada, setMenuWeek: guardarSemana, fecha, diaPedido, onInicio, onRepetir, history, data, datos, onUpdateMeal, objetivos, onUpsertRule, despensa, irA, onListaCompra, idioma }) {
  useApuntarMenuEnUso("completo");
  // La semana y el día que se enseñan (uno solo a la vez); al abrir la pantalla, hoy.
  const donde = useDiaDelMenu({ fecha, semana: semanaGuardada, setSemana: guardarSemana, diaPedido });
  const { hoy: hoyISO } = donde;
  // Las comidas van por meses desde R4 · S5b: lo marcado de cada hueco del menú puede estar en cualquier mes desde que se generó
  // (con «Deshacer» vuelve un menú más viejo). Se usan esos meses mientras se ve el menú (el actual y el anterior ya los tiene
  // useDatos).
  useMesesDeComidas(datos, mesesDelMenu(mesEnQueSeGenero(menu, history), hoyISO));
  const [hoja, setHoja] = useState(null); // «menu» («⋯») o lo que se abre desde ella: «compartir», «objetivos», «fechas», «anteriores»
  const [abierta, setAbierta] = useState(null); // `{ id, cambiar }`: la comida cuyo detalle está abierto, y si se abre ya en «Cambié algo»

  // Todo lo que se enseña sale de lo marcado en esta vuelta del menú (`deEstaVuelta`, los datos de la cuenta con solo esas marcas). Lo guardado de cada comida, por su
  // id (B1+B3: para enseñar lo comido de verdad), y lo marcado de cada una, para su ✓.
  const marcas = marcasDeEstaVuelta(data.comidasCompletadas, hoyISO, fecha.inicio);
  const deEstaVuelta = { ...data, comidasCompletadas: marcas };
  const registros = indiceRegistros(marcas);
  const marcaDe = marcasDelMenu(marcas, hoyISO);
  const esDeHoy = (meal) => esLaComidaDeHoy(meal, hoyISO, diaSemana, fecha.inicio);
  // Y un «No la hice» de ayer del que no se sabe de qué comida del menú era (huecoDeNoHecha): no cambia las kcal, pero quien lo ha contestado tiene que verlo.
  function registroDe(meal) {
    const registro = marcaDe(meal, esDeHoy(meal));
    if (registro || esDeHoy(meal)) return registro;
    const suDia = marcas[fechaDeNoHecha(meal, hoyISO, diaSemana, fecha.inicio)];
    const suelto = suDia && suDia[meal.mealType];
    return respuestaDe(suelto) && !suelto.slotId ? suelto : null;
  }
  const marcada = (meal) => marcadaYa(registroDe(meal));
  const delDia = useComidaDelDia({ menu, donde, alLlegar: (comidas) => comidaAlLlegar(comidas, { esHoy: donde.esHoy, marcada, hora: horaDeAhora() }) });
  const toca = donde.esHoy ? comidaQueToca(delDia.comidas, marcada, horaDeAhora()) : null;

  // Se busca la comida por id en cada render en vez de guardar una copia en el estado: así, al cambiar las raciones, el detalle
  // refleja el valor nuevo inmediatamente.
  const selectedMeal = abierta && menu ? menu.find((s) => s.id === abierta.id) : null;
  // Desde R4 (S4a) el menú se escucha en vivo: si otro aparato genera otro menú (o deshace) con el detalle de una comida
  // abierto aquí, su hueco deja de existir y el detalle se cierra solo. Se olvida también el id: si después se deshiciera
  // hasta ese menú, el detalle se volvería a abrir sin que nadie lo pidiera.
  useEffect(() => {
    if (abierta && !selectedMeal) setAbierta(null);
  }, [abierta, selectedMeal]);

  // «Hecha», y quitarla: la marca y lo que descuenta (o devuelve) la despensa son una sola operación (despensa.marcarComida, R4 · S4b). La comida marcada se
  // queda delante, con su «Deshacer»: si no, al marcarla la pantalla saltaría a la que toca después.
  function marcar(meal, registro, fechaDeLaMarca) {
    delDia.elegir(meal.id);
    despensa.marcarComida(meal, registro, fechaDeLaMarca);
  }
  const darPorHecha = (meal) => marcar(meal, registroComida(data, meal, null, history), hoyISO);
  function abrir(meal, cambiar = false) {
    delDia.elegir(meal.id);
    setAbierta({ id: meal.id, cambiar });
  }

  // Lo de debajo de la tarjeta: marcarla, si es la de hoy; o qué se contestó. Una de otro día se mira y se ajusta, pero no se marca: solo se puede quitar un
  // «No la hice» de ayer, que es el otro día que se puede contestar.
  function pieDe(meal, registro, esLaDeHoy) {
    const respuesta = respuestaDe(registro);
    if (!registro || (!esLaDeHoy && !respuesta)) return esLaDeHoy ? <Acciones onHecha={() => darPorHecha(meal)} onCambieAlgo={() => abrir(meal, true)} idioma={idioma} /> : null;
    const fechaDeLaMarca = esLaDeHoy ? hoyISO : fechaDeNoHecha(meal, hoyISO, diaSemana, fecha.inicio);
    const onDeshacer = fechaDeLaMarca ? () => marcar(meal, null, fechaDeLaMarca) : null;
    if (!respuesta) {
      const consumo = despensa.consumoDeHoy(meal.mealType);
      const nota = consumo && t(idioma, consumo.items.length ? "menuDia.descontado" : "mealDetail.despensa.nadaQueDescontar");
      return <Marcada hecha texto={t(idioma, "menuDia.hecha")} onDeshacer={onDeshacer} nota={nota} idioma={idioma} />;
    }
    // «0 kcal» solo si es de esta comida: contestado en la de la otra semana (un menú sin fecha), esta sigue contando lo suyo.
    const noComi = registro.slotId === meal.id ? "menuDia.noComiste" : "menuDia.noComisteSolo";
    return <Marcada texto={t(idioma, respuesta === NO_COMI ? noComi : "menuDia.otraCosa")} onDeshacer={onDeshacer} idioma={idioma} />;
  }

  function tarjeta(meal) {
    const esLaDeHoy = esDeHoy(meal);
    const registro = registroDe(meal);
    // Las kcal de verdad si la comida se marcó con cambios (B1+B3), 0 con «No comí»; si no, las del menú (0 si se bajó todo a 0).
    const totales = totalesComidaReal(data, meal, registros);
    const alimentos = alimentosDeLaComida(data, meal, registros.get(meal.id));
    return (
      <TarjetaComida
        data={data} comida={meal} alimentos={alimentos} conCantidades plato={platoDe(meal, alimentos)} cerrado={!!meal.closedDish}
        pastilla={pastillaDe(meal, { registro, esLaDeHoy, toca: toca && toca.id, hoy: hoyISO, inicio: fecha.inicio, idioma })} etiquetas={etiquetasDe(meal, totales, idioma)}
        totales={totales.conCifra && !totales.noComida ? totales : null} apagada={!!respuestaDe(registro)} onAbrir={() => abrir(meal)} idioma={idioma}
      >
        {pieDe(meal, registro, esLaDeHoy)}
      </TarjetaComida>
    );
  }
  const deLaLinea = (meal) => {
    const { conCifra, kcal } = totalesComidaReal(data, meal, registros);
    return { alimentos: alimentosDeLaComida(data, meal, registros.get(meal.id)), registro: registroDe(meal), kcal: conCifra ? kcal : null };
  };

  // Los números del día: el menú entero, con lo comido de verdad donde se sabe; y hoy, en cuanto se marca algo, lo que se lleva.
  const plan = totalesDiaReal(deEstaVuelta, menu, donde.semana, donde.dia);
  const llevo = donde.esHoy ? comidoHoy(deEstaVuelta, delDia.comidas, hoyISO) : null;
  const loComido = !!llevo && llevo.marcadas > 0;
  const totales = loComido ? llevo : plan;
  const lasQueCuentan = delDia.comidas.filter((h) => !loComido || estaHecha(marcaDe(h, true)));
  const faltan = datosQueFaltan(data, lasQueCuentan.flatMap((h) => alimentosDeLaComida(data, h, registros.get(h.id))));
  const objetivoKcal = (objetivos && objetivos.kcal) || null;
  const platos = Object.fromEntries(delDia.comidas.map((h) => [h.mealType, <PlatoDeComida key={h.id} data={data} alimentos={alimentosDeLaComida(data, h)} lado={46} />]));
  const cerrarHoja = () => setHoja(null);

  return (
    <div style={{ maxWidth: 560, margin: "0 auto" }}>
      <BarraDelMenu cual="completo" irA={irA} onNuevo={menu ? onGenerate : null} generando={generando} onMas={() => setHoja("menu")} idioma={idioma} />

      {/* Mientras «se genera» (C11), la animación ocupa el sitio del menú. */}
      {generando && <GenerandoMenu generando={generando} idioma={idioma} />}
      {!menu && !generando && <SinMenu onGenerar={onGenerate} idioma={idioma} />}

      {menu && !generando && (
        <>
          {!despensa.confirmado && <SinConfirmar onConfirmar={despensa.confirmar} idioma={idioma} />}
          <FechaDelMenu
            nombre="completo" menu={menu} fecha={fecha} hoy={hoyISO} data={data} onInicio={onInicio} onRepetir={onRepetir}
            abierta={hoja === "fechas"} setAbierta={(si) => setHoja(si ? "fechas" : null)} idioma={idioma}
          />
          <UnDia
            data={data} inicio={fecha.inicio} donde={donde} delDia={delDia} deLaLinea={deLaLinea} tarjeta={tarjeta}
            subtitulo={subtituloDelDia({ esHoy: donde.esHoy, loComido, kcal: totales.kcal, objetivo: objetivoKcal, semana: donde.semana, conFecha: !!fecha.inicio, idioma })}
            medias={<ResumenSaludPublica data={data} menu={menu} week={donde.semana} objetivos={objetivos} idioma={idioma} />} idioma={idioma}
          />
          <DayStatsPanel totales={totales} plan={plan} esHoy={donde.esHoy} loComido={loComido} faltan={faltan} objetivos={objetivos} idioma={idioma} />
          {hoja === "compartir" && (
            <HojaDeCompartir data={data} menu={menu} semana={donde.semana} dia={donde.dia} inicio={fecha.inicio} fechaDelDiaQueSeVe={donde.fechaDe(donde.dia)} conCantidades onCerrar={cerrarHoja} idioma={idioma} />
          )}
        </>
      )}

      {hoja === "menu" && (
        <HojaDelMenu
          hayMenu={!!menu && !generando} fecha={fecha} conObjetivos kcal={objetivoKcal} hayAnteriores={!!(history && history.length)} abrir={setHoja} semana={donde.semana} onCompra={() => onListaCompra(donde.semana)}
          onVolver={puedeDeshacer && !generando ? onUndo : null} onQuitar={menu && despensa.confirmado ? despensa.quitarConfirmacion : null} onCerrar={cerrarHoja} idioma={idioma}
        />
      )}
      {hoja === "objetivos" && <HojaDeObjetivos perfil={data.perfil} platos={platos} onCerrar={cerrarHoja} idioma={idioma} />}
      {hoja === "anteriores" && <HojaDeAnteriores history={history} onCerrar={cerrarHoja} idioma={idioma} />}

      {selectedMeal && (
        <DetalleAbierto
          key={abierta.id + abierta.cambiar} meal={selectedMeal} directoACambiar={abierta.cambiar} onClose={() => setAbierta(null)}
          {...{ data, history, despensa, registros, hoyISO, fecha, onUpdateMeal, onUpsertRule, idioma }}
        />
      )}
    </div>
  );
}

// El detalle de una comida, con lo que se guarda desde él: qué se marca, para qué día y con qué.
function DetalleAbierto({ meal, directoACambiar, onClose, data, history, despensa, registros, hoyISO, fecha, onUpdateMeal, onUpsertRule, idioma }) {
  // Lo marcado hoy para ese tipo de comida (la comida se marca para HOY, y por eso solo se ofrece en la de hoy: `deHoy`).
  const marcadaEl = (dia) => (dia ? ((data.comidasCompletadas || {})[dia] || {})[meal.mealType] || null : null);
  const registroHoy = marcadaEl(hoyISO);
  const completadaHoy = estaHecha(registroHoy);
  const deHoy = esLaComidaDeHoy(meal, hoyISO, diaSemana, fecha.inicio);
  // «No la hice»: el día (hoy o ayer) sale de la comida abierta (fechaDeNoHecha); null en las demás, y el enlace no sale. Se
  // guarda para el día que dice el texto en pantalla, aunque entre pintarlo y tocarlo haya pasado la medianoche.
  const fechaNoHecha = fechaDeNoHecha(meal, hoyISO, diaSemana, fecha.inicio);
  // Con qué se decide de qué comida es la respuesta, igual para lo que dice el recuadro y para lo que se guarda.
  const opcionesNoHecha = { historial: history, fecha: fechaNoHecha, hoy: hoyISO, anterior: marcadaEl(fechaNoHecha) };

  // La línea que explica qué pasa con la despensa al marcarla.
  function avisoDespensa() {
    if (!deHoy) return null;
    if (completadaHoy) {
      const consumo = despensa.consumoDeHoy(meal.mealType);
      if (!consumo) return null;
      return t(idioma, consumo.items.length ? "mealDetail.despensa.descontado" : "mealDetail.despensa.nadaQueDescontar");
    }
    return t(idioma, despensa.confirmado ? "mealDetail.despensa.seDescontara" : "mealDetail.despensa.sinConfirmar");
  }

  return (
    <MealDetailModal
      meal={meal}
      data={data}
      onUpdateMeal={onUpdateMeal}
      onUpsertRule={onUpsertRule}
      onClose={onClose}
      directoACambiar={directoACambiar}
      completadaHoy={completadaHoy}
      registro={registros.get(meal.id) || null}
      hoy={deHoy ? hoyISO : null}
      marcaHoy={registroHoy && registroHoy.slotId === meal.id && tieneCambios(registroHoy) ? registroHoy : null}
      onToggleCompletada={() => {
        // «Hecha»: guarda qué comida era y sus macros (lo del menú, tal cual); quitarla la borra.
        despensa.marcarComida(meal, completadaHoy ? null : registroComida(data, meal, null, history), hoyISO);
      }}
      onGuardarCambios={(cambios, extras, fechaDeLaMarca) => {
        // «Cambié algo»: la comida queda hecha con lo comido de verdad, y la despensa devuelve lo que
        // hubiera descontado y descuenta eso (sin tocar el menú ni el ciclo).
        despensa.marcarComida(meal, registroComida(data, meal, cambios, history, extras), fechaDeLaMarca);
      }}
      noHecha={fechaNoHecha && {
        dia: meal.day,
        esHoy: fechaNoHecha === hoyISO,
        semana: huecoDeNoHecha(data, meal, opcionesNoHecha)?.semana ?? null,
        motivo: motivoSinHueco(data, meal, opcionesNoHecha),
        registro: marcadaEl(fechaNoHecha),
        // `respuesta` null la quita. Si ese día estaba «Hecha», la sustituye y la despensa devuelve lo descontado.
        onResponder: (respuesta) => despensa.marcarComida(
          meal,
          respuesta ? registroNoHecha(data, meal, respuesta, opcionesNoHecha) : null,
          fechaNoHecha,
        ),
      }}
      avisoDespensa={avisoDespensa()}
      idioma={idioma}
    />
  );
}
