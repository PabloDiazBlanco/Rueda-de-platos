// ---------- ui/menu/fecha-menu.jsx ----------
// La fecha del menú en pantalla, igual en el Menú completo y en el simple: qué semana y qué día se enseñan (`useDiaDelMenu`), lo que se avisa
// de ella (`FechaDelMenu`: no se sabe, aún no ha empezado o ya ha acabado) y la hoja para cambiarla, que se abre ahí o en «⋯». Las cuentas, en
// logica/menu-fechas.js; guardarla, en ui/estado/menu.js.
//
// Quien no quiera pensar en fechas no toca nada: el menú sale con la suya puesta. Y para cambiarla no se pide una fecha en un
// calendario, sino lo que la persona sabe: «¿En qué semana estás?». Es la misma pregunta para un menú de antes, que no tiene ninguna.
import React from "react";
import { sePuedeRepetir, hechoDesde } from "menu-operaciones";
import { posicionEn, mandaLaFecha, semanaAlAbrir, posicionDelDiaPedido, finDelMenu, fechaDelDia, inicioPorDefecto, opcionesDeInicio } from "menu-fechas";
import { sumarDias } from "entreno-calculo";
import { t } from "i18n";
import { BotonPrincipal, BotonTexto } from "../comun/botones.jsx";
import { Nota } from "../comun/filas.jsx";
import { HojaInferior } from "../comun/hoja.jsx";
import { useHoy } from "../comun/hoy.js";
import { useRecordado } from "../comun/recordado.js";
import { diaYMes } from "../entreno/comun.jsx";
import { TituloDeHoja } from "./titulo-hoja.jsx";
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
  const conFecha = mandaLaFecha(donde);
  const partida = { ...donde, semana: semanaAlAbrir(inicio, hoy, semana) };
  const vista = elegido && elegido.clave === clave ? elegido : partida;

  function ver(nuevaSemana, dia) {
    if (!conFecha) setSemana(nuevaSemana);
    const esElDePartida = dia === partida.dia && (!conFecha || nuevaSemana === partida.semana);
    setElegido(esElDePartida ? null : { clave, semana: nuevaSemana, dia });
  }
  // Con fecha, hoy es un solo día de las dos semanas (o ninguno); sin ella, el de ese nombre en las dos.
  const esElDeHoy = (s, dia) => (inicio ? fechaDelDia(inicio, s, dia) === hoy : dia === donde.dia);
  return {
    hoy, semana: vista.semana, dia: vista.dia, irADia: ver, esElDeHoy,
    fechaDe: (dia) => fechaDelDia(inicio, vista.semana, dia),
    esHoy: esElDeHoy(vista.semana, vista.dia),
  };
}

// Lo que hay que decir de la fecha, encima del día: que no se sabe, que el menú aún no ha empezado o que ya ha acabado. En marcha no se dice nada: el día ya
// lleva su número, y cambiarla está en «⋯». Tampoco si el menú no está en su historial (un caso muy raro): no hay dónde guardarla.
// `abierta` y `setAbierta`: la hoja «¿En qué semana estás?», que también se abre desde «⋯». `nombre`: «completo» o «simple», como en las operaciones.
export function FechaDelMenu({ nombre, menu, fecha: { hayEntrada, inicio }, hoy, data, onInicio, onRepetir, abierta, setAbierta, idioma }) {
  if (!hayEntrada) return null;
  const puedeRepetir = sePuedeRepetir(menu, data);
  const opciones = opcionesDeInicio(inicio, hoy, puedeRepetir, hechoDesde(nombre, menu, inicio, data));
  const { estado } = posicionEn(inicio, hoy);
  const abrir = () => setAbierta(true);
  return (
    <>
      {estado === "despues" && <MenuAcabado inicio={inicio} hoy={hoy} onRepetir={puedeRepetir ? onRepetir : null} onCambiar={opciones.length ? abrir : null} idioma={idioma} />}
      {(estado === "sin" || estado === "antes") && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", justifyContent: "center", marginBottom: 6, fontFamily: FUENTE_TEXTO, fontSize: 13, color: "var(--ink-soft)" }}>
          <span>{estado === "sin" ? t(idioma, "menu.fecha.sinFecha") : t(idioma, "menu.fecha.empieza", { fecha: fechaDelMenuCorta(inicio, idioma) })}</span>
          <BotonTexto holgado onClick={abrir} style={{ textDecoration: "underline" }}>{t(idioma, estado === "sin" ? "menu.fecha.decirlo" : "menu.fecha.cambiar")}</BotonTexto>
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

// Al acabar las dos semanas no pasa nada solo: se dice, y se ofrece repetirlo. «Repetir» hace un menú nuevo con los mismos platos
// (`opRepetir`), y por eso no sale si alguno ya no está en el catálogo (se dice por qué: el menú guarda
// nombres, así que también pasa al renombrarlo); «Menú nuevo» sigue arriba.
function MenuAcabado({ inicio, hoy, onRepetir, onCambiar, idioma }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "8px 12px", flexWrap: "wrap", marginBottom: 16, background: "var(--mustard-soft)", borderRadius: 18, padding: "12px 10px 12px 15px", fontFamily: FUENTE_TEXTO }}>
      <span style={{ flex: "1 1 200px", fontSize: 13.5, color: "var(--ink)", lineHeight: 1.45 }}>
        {t(idioma, "menu.fecha.acabo", { fecha: fechaDelMenuCorta(finDelMenu(inicio), idioma) })}
        {!onRepetir && <span style={{ display: "block", fontSize: 12.5, color: "var(--ink-soft)", marginTop: 3 }}>{t(idioma, "menu.fecha.faltaPlato")}</span>}
      </span>
      {onRepetir && (
        <BotonPrincipal onClick={onRepetir} style={{ width: "auto", minHeight: 44, padding: "9px 15px", borderRadius: 14, fontSize: 13.5 }}>
          {t(idioma, "menu.fecha.repetir", { fecha: fechaDelMenuCorta(inicioPorDefecto(hoy), idioma) })}
        </BotonPrincipal>
      )}
      {onCambiar && <BotonTexto holgado onClick={onCambiar} style={{ textDecoration: "underline" }}>{t(idioma, "menu.fecha.cambiarFecha")}</BotonTexto>}
    </div>
  );
}

const nombreDeOpcion = { semana1: (i) => t(i, "menu.semana", { n: 1 }), semana2: (i) => t(i, "menu.semana", { n: 2 }), todavia: (i) => t(i, "menu.fecha.todavia") };

function EnQueSemana({ opciones, onElegir, onClose, idioma }) {
  return (
    <HojaInferior titulo={t(idioma, "menu.fecha.titulo")} cabecera={<TituloDeHoja>{t(idioma, "menu.fecha.titulo")}</TituloDeHoja>} onCerrar={onClose} idioma={idioma}>
      {/* Un menú acabado que no se puede repetir: cualquier respuesta sería otra vuelta. */}
      {!opciones.length && <Nota>{t(idioma, "menu.fecha.faltaPlato")}</Nota>}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {opciones.map((o) => (
          <button
            key={o.clave}
            onClick={() => onElegir(o.inicio)}
            aria-pressed={o.elegida}
            style={{
              textAlign: "left", fontFamily: FUENTE_TEXTO, padding: "12px 14px", borderRadius: 14, cursor: "pointer",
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
    </HojaInferior>
  );
}
