// ---------- ui/menu/fecha-menu.jsx ----------
// La fecha del menú en pantalla, igual en el Menú completo y en el simple: qué semana y qué día se enseñan (`useDiaDelMenu`), la línea
// de encima de los días que dice de cuándo a cuándo va, la ventana para cambiarlo y el recuadro de cuando se acaba. Las cuentas, en
// logica/menu-fechas.js; guardarla, en ui/estado/menu.js.
//
// Quien no quiera pensar en fechas no toca nada: el menú sale con la suya puesta. Y para cambiarla no se pide una fecha en un
// calendario, sino lo que la persona sabe: «¿En qué semana estás?». Es la misma pregunta para un menú de antes, que no tiene ninguna.
import React, { useState } from "react";
import { sePuedeRepetir, hechoDesde } from "menu-operaciones";
import { posicionEn, posicionDelDiaPedido, finDelMenu, fechaDelDia, inicioPorDefecto, opcionesDeInicio } from "menu-fechas";
import { sumarDias } from "entreno-calculo";
import { t } from "i18n";
import { ModalShell } from "../comun/modal.jsx";
import { useHoy } from "../comun/hoy.js";
import { useRecordado } from "../comun/recordado.js";
import { diaYMes } from "../entreno/comun.jsx";
import { FUENTE_TEXTO } from "../estilos.js";

// «28 dic», en el idioma de la app.
export const fechaDelMenuCorta = (fecha, idioma) => diaYMes(new Date(fecha + "T12:00:00"), idioma, true);

// «Semana 1 · 28 dic – 3 ene» (`alcance`: 1, 2 o "todo", las dos), o solo su nombre si el menú no tiene fecha.
export function semanaConFechas(nombre, inicio, alcance, idioma) {
  if (!inicio) return nombre;
  const desde = alcance === 2 ? sumarDias(inicio, 7) : inicio;
  const hasta = alcance === 1 ? sumarDias(inicio, 6) : finDelMenu(inicio);
  return `${nombre} · ${fechaDelMenuCorta(desde, idioma)} – ${fechaDelMenuCorta(hasta, idioma)}`;
}

// Qué semana y qué día se enseñan. Con el menú en marcha (o sin empezar) manda la fecha: hoy (o el primer día), hasta que se elige otro;
// lo elegido vale mientras se esté en la pantalla (o se vuelva a ella con «atrás») con el mismo menú y la misma fecha, y si era el de hoy se sigue pasando solo a
// medianoche. Sin fecha, o ya acabado, como siempre: la semana que se dejó puesta (`semana`, del hook del menú) y el día de hoy.
// `diaPedido`: al llegar desde un aviso, el día del que habla. Es como haberlo elegido al entrar; si no cae en el menú, no cuenta.
export function useDiaDelMenu({ fecha: { hueco, inicio }, semana, setSemana, diaPedido }) {
  const hoy = useHoy();
  const clave = `${hueco}|${inicio}`;
  const [elegido, setElegido] = useRecordado("elegido", () => {
    const pedido = posicionDelDiaPedido(inicio, diaPedido);
    return pedido && { clave, ...pedido };
  });
  const donde = posicionEn(inicio, hoy);
  const mandaLaFecha = donde.estado === "antes" || donde.estado === "dentro";
  const partida = mandaLaFecha ? donde : { ...donde, semana };
  const vista = elegido && elegido.clave === clave ? elegido : partida;

  function ver(nuevaSemana, dia) {
    if (!mandaLaFecha) setSemana(nuevaSemana);
    const esElDePartida = dia === partida.dia && (!mandaLaFecha || nuevaSemana === partida.semana);
    setElegido(esElDePartida ? null : { clave, semana: nuevaSemana, dia });
  }
  const fechaDe = (dia) => fechaDelDia(inicio, vista.semana, dia);
  return {
    hoy, semana: vista.semana, dia: vista.dia, fechaDe,
    // Con fecha, hoy es un solo día de las dos semanas (o ninguno); sin ella, el de ese nombre en las dos.
    esHoy: (dia) => (inicio ? fechaDe(dia) === hoy : dia === donde.dia),
    elegirSemana: (s) => ver(s, vista.dia),
    elegirDia: (d) => ver(vista.semana, d),
  };
}

const enlace = {
  background: "none", border: "none", padding: "6px 4px", margin: "-6px 0", cursor: "pointer",
  fontFamily: FUENTE_TEXTO, fontSize: 12, fontWeight: 700, color: "var(--green-dark)", textDecoration: "underline",
};

// La línea, o el recuadro si el menú ha acabado. Nada si el menú no está en su historial (un caso muy raro): no hay dónde guardarla.
// `nombre`: «completo» o «simple», como en las operaciones.
export function FechaDelMenu({ nombre, menu, fecha: { hayEntrada, inicio }, hoy, data, onInicio, onRepetir, idioma }) {
  const [abierta, setAbierta] = useState(false);
  if (!hayEntrada) return null;
  const puedeRepetir = sePuedeRepetir(menu, data);
  const opciones = opcionesDeInicio(inicio, hoy, puedeRepetir, hechoDesde(nombre, menu, inicio, data));
  const { estado } = posicionEn(inicio, hoy);
  const abrir = () => setAbierta(true);
  return (
    <>
      {estado === "despues"
        ? <MenuAcabado inicio={inicio} hoy={hoy} onRepetir={puedeRepetir ? onRepetir : null} onCambiar={opciones.length ? abrir : null} idioma={idioma} />
        : (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "baseline", marginBottom: 12, fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--ink-soft)" }}>
            <span>{textoDeLaFecha(estado, inicio, idioma)}</span>
            <button onClick={abrir} style={enlace}>{t(idioma, estado === "sin" ? "menu.fecha.decirlo" : "menu.fecha.cambiar")}</button>
          </div>
        )}
      {abierta && (
        <EnQueSemana
          opciones={opciones}
          onElegir={(lunes) => { onInicio(lunes); setAbierta(false); }}
          onClose={() => setAbierta(false)}
          idioma={idioma}
        />
      )}
    </>
  );
}

// «Del 28 dic al 10 ene».
export const textoDelRango = (inicio, idioma) =>
  t(idioma, "menu.fecha.rango", { desde: fechaDelMenuCorta(inicio, idioma), hasta: fechaDelMenuCorta(finDelMenu(inicio), idioma) });

function textoDeLaFecha(estado, inicio, idioma) {
  if (estado === "sin") return t(idioma, "menu.fecha.sinFecha");
  if (estado === "antes") return t(idioma, "menu.fecha.empieza", { fecha: fechaDelMenuCorta(inicio, idioma) });
  return textoDelRango(inicio, idioma);
}

// Al acabar las dos semanas no pasa nada solo: se dice, y se ofrece repetirlo. «Repetir» hace un menú nuevo con los mismos platos
// (`opRepetir`), y por eso no sale si alguno ya no está en el catálogo (se dice por qué: el menú guarda
// nombres, así que también pasa al renombrarlo); «Generar otro menú» sigue arriba.
function MenuAcabado({ inicio, hoy, onRepetir, onCambiar, idioma }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 14, background: "var(--mustard-soft)", borderRadius: 10, padding: "10px 12px", fontFamily: FUENTE_TEXTO }}>
      <span style={{ flex: "1 1 200px", fontSize: 12.5, color: "var(--ink)", lineHeight: 1.45 }}>
        {t(idioma, "menu.fecha.acabo", { fecha: fechaDelMenuCorta(finDelMenu(inicio), idioma) })}
        {!onRepetir && <span style={{ display: "block", fontSize: 12, color: "var(--ink-soft)", marginTop: 3 }}>{t(idioma, "menu.fecha.faltaPlato")}</span>}
      </span>
      {onRepetir && (
        <button
          onClick={onRepetir}
          style={{ fontFamily: FUENTE_TEXTO, fontSize: 12.5, fontWeight: 700, color: "#fff", background: "var(--green)", border: "none", borderRadius: 8, padding: "8px 13px", cursor: "pointer" }}
        >
          {t(idioma, "menu.fecha.repetir", { fecha: fechaDelMenuCorta(inicioPorDefecto(hoy), idioma) })}
        </button>
      )}
      {onCambiar && <button onClick={onCambiar} style={enlace}>{t(idioma, "menu.fecha.cambiarFecha")}</button>}
    </div>
  );
}

const nombreDeOpcion = { semana1: (i) => t(i, "menu.semana", { n: 1 }), semana2: (i) => t(i, "menu.semana", { n: 2 }), todavia: (i) => t(i, "menu.fecha.todavia") };

function EnQueSemana({ opciones, onElegir, onClose, idioma }) {
  return (
    <ModalShell onClose={onClose} title={t(idioma, "menu.fecha.titulo")}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {opciones.map((o) => (
          <button
            key={o.clave}
            onClick={() => onElegir(o.inicio)}
            aria-pressed={o.elegida}
            style={{
              textAlign: "left", fontFamily: FUENTE_TEXTO, padding: "11px 13px", borderRadius: 9, cursor: "pointer",
              border: `1px solid ${o.elegida ? "var(--green-dark)" : "var(--line)"}`,
              background: o.elegida ? "var(--green-soft)" : "var(--card)", color: "var(--ink)",
            }}
          >
            <span style={{ display: "block", fontSize: 13.5, fontWeight: 700 }}>{nombreDeOpcion[o.clave](idioma)}</span>
            <span style={{ display: "block", fontSize: 12, color: "var(--ink-soft)", marginTop: 2 }}>
              {t(idioma, o.empezado ? "menu.fecha.opEmpezo" : "menu.fecha.opEmpieza", { fecha: fechaDelMenuCorta(o.inicio, idioma) })}
            </span>
            {o.repite && <span style={{ display: "block", fontSize: 11.5, color: "var(--mustard-dark)", marginTop: 3 }}>{t(idioma, "menu.fecha.otraVuelta")}</span>}
          </button>
        ))}
      </div>
    </ModalShell>
  );
}
