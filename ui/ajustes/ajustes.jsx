// ---------- ui/ajustes/ajustes.jsx ----------
// La portada de Ajustes: el buscador, «Tu perfil» y los apartados, cada uno en su archivo de esta carpeta y con su destino (ui/marco/navegacion.js).
// En los apartados no hay botón de guardar, a diferencia de Perfil: cada ajuste se aplica al tocarlo.
import React from "react";
import { buscarPorPalabras } from "buscar-por-palabras";
import { t } from "i18n";
import { AvatarChibi, avatarDePerfil } from "../comun/avatar.jsx";
import { Buscador, cuantosHay } from "../comun/buscador.jsx";
import { useRecordado } from "../comun/recordado.js";
import { Dibujo } from "../inicio/dibujos.jsx";
import { Apartado, FilaEntra, Grupo } from "./filas.jsx";
import { idiomaPuesto } from "./idioma.jsx";
import { filaDe, indiceEn } from "./indice.js";
import { useCompletarRetirada } from "./periodo.jsx";
import { ajustesQueHay } from "./que-hay.js";

const CUANTOS = { nada: "ajustes.sinResultados", uno: "ajustes.encontradoUno", varios: "ajustes.encontrados" };

export function AjustesView({ perfil, periodo, entrar, idioma }) {
  const [texto, setTexto] = useRecordado("busqueda", ""); // al volver de un resultado, los demás siguen ahí
  useCompletarRetirada(periodo);
  const buscando = !!texto.trim();
  const encontrados = buscando ? buscarPorPalabras(texto, indiceEn(idioma, ajustesQueHay(perfil, periodo))) : [];
  return (
    <Apartado>
      <Buscador texto={texto} onCambio={setTexto} nombre={t(idioma, "ajustes.buscador")} resumen={buscando ? cuantosHay(encontrados.length, CUANTOS, idioma) : ""} />
      {buscando ? <Resultados encontrados={encontrados} entrar={entrar} idioma={idioma} /> : <Portada perfil={perfil} entrar={entrar} idioma={idioma} />}
    </Apartado>
  );
}

function Resultados({ encontrados, entrar, idioma }) {
  // Sin avisar aquí a un lector de pantalla: lo dice ya el buscador.
  if (!encontrados.length) return <p aria-hidden="true" style={{ margin: "26px 0", textAlign: "center", fontSize: 13.5, color: "var(--ink-soft)" }}>{t(idioma, "ajustes.sinResultados")}</p>;
  return (
    <Grupo>
      {encontrados.map(({ clave, destino, etiqueta, apartado }) => (
        <FilaEntra key={clave} titulo={etiqueta} ayuda={`${t(idioma, "pantalla.ajustes")} › ${apartado}`} onClick={() => entrar(destino, { ajuste: clave })} />
      ))}
    </Grupo>
  );
}

function Portada({ perfil, entrar, idioma }) {
  const fila = (destino, dibujo, valor) => <FilaEntra icono={<Redondel dibujo={dibujo} />} titulo={filaDe(idioma, destino)} valor={valor} onClick={() => entrar(destino)} />;
  return (
    <>
      <Grupo>
        <FilaEntra icono={<Cara perfil={perfil} />} titulo={t(idioma, "ajustes.tuPerfil")} ayuda={t(idioma, "ajustes.tuPerfil.detalle")} onClick={() => entrar("perfil")} />
      </Grupo>
      <Grupo>
        {fila("ajustes-idioma", "globo", idiomaPuesto(idioma).label)}
        {fila("ajustes-notificaciones", "campana")}
      </Grupo>
      <Grupo>{fila("ajustes-inicio", "menu")}</Grupo>
      <Grupo>{fila("ajustes-fitdraft", "pesas")}</Grupo>
      <Grupo>
        {fila("ajustes-privacidad", "escudo")}
        {fila("ajustes-licencias", "papeles")}
      </Grupo>
      <Grupo>{fila("ajustes-cuenta", "perfil")}</Grupo>
    </>
  );
}

const estiloRedondel = { flexShrink: 0, display: "grid", placeItems: "center", borderRadius: "50%", background: "var(--green-soft)", color: "var(--green-dark)", overflow: "hidden" };
const Redondel = ({ dibujo }) => <span style={{ ...estiloRedondel, width: 32, height: 32 }}><Dibujo nombre={dibujo} size={22} soloLinea /></span>;
// La cabeza del avatar (ui/comun/avatar.jsx), y un poco de los hombros.
const Cara = ({ perfil }) => (
  <span style={{ ...estiloRedondel, width: 54, height: 54, margin: "3px 0" }}>
    <svg viewBox="-13 -43 26 26" width={54} height={54} aria-hidden="true"><AvatarChibi genero={avatarDePerfil(perfil)} /></svg>
  </span>
);
