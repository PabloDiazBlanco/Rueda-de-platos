// ---------- ui/ajustes/ajustes.jsx ----------
// La portada de Ajustes: el buscador, «Tu perfil» y los apartados, cada uno en su archivo de esta carpeta y con su destino (ui/marco/navegacion.js).
// En los apartados no hay botón de guardar, a diferencia de Perfil: cada ajuste se aplica al tocarlo.
import React from "react";
import { Search } from "lucide-react";
import { buscarAjuste } from "buscar-ajuste";
import { t, IDIOMAS_DISPONIBLES } from "i18n";
import { AvatarChibi, avatarDePerfil } from "../comun/avatar.jsx";
import { useRecordado } from "../comun/recordado.js";
import { Dibujo } from "../inicio/dibujos.jsx";
import { FUENTE_TEXTO } from "../estilos.js";
import { Apartado, FilaEntra, Grupo } from "./filas.jsx";
import { indiceEn } from "./indice.js";
import { avisoDeEsteAparato } from "./notificaciones.jsx";
import { hayPeriodoQueRetirar, useCompletarRetirada } from "./permiso-periodo.jsx";

export function AjustesView({ perfil, periodo, entrar, idioma }) {
  const [texto, setTexto] = useRecordado("busqueda", ""); // al volver de un resultado, los demás siguen ahí
  useCompletarRetirada(periodo);
  return (
    <Apartado>
      <Buscador texto={texto} onCambio={setTexto} idioma={idioma} />
      {texto.trim() ? (
        <Resultados texto={texto} hay={{ avisosSinLlegar: !!avisoDeEsteAparato(perfil), periodo: hayPeriodoQueRetirar(periodo) }} entrar={entrar} idioma={idioma} />
      ) : (
        <Portada perfil={perfil} entrar={entrar} idioma={idioma} />
      )}
    </Apartado>
  );
}

function Buscador({ texto, onCambio, idioma }) {
  return (
    <div style={{ position: "relative", marginBottom: 16 }}>
      <Search size={18} color="var(--ink-soft)" aria-hidden="true" style={{ position: "absolute", left: 14, top: 14 }} />
      <input
        type="search" value={texto} onChange={(e) => onCambio(e.target.value)}
        placeholder={t(idioma, "ajustes.buscador")} aria-label={t(idioma, "ajustes.buscador")}
        style={{ width: "100%", height: 46, padding: "0 12px 0 42px", borderRadius: 14, border: "1px solid var(--line)", background: "var(--card)", color: "var(--ink)", fontFamily: FUENTE_TEXTO, fontSize: 16 }}
      />
    </div>
  );
}

function Resultados({ texto, hay, entrar, idioma }) {
  const encontrados = buscarAjuste(texto, indiceEn(idioma, hay));
  if (!encontrados.length) return <p role="status" style={{ margin: "26px 0", textAlign: "center", fontSize: 13.5, color: "var(--ink-soft)" }}>{t(idioma, "ajustes.sinResultados")}</p>;
  return (
    <Grupo>
      {encontrados.map(({ clave, destino, etiqueta, apartado }) => (
        <FilaEntra key={clave} titulo={etiqueta} ayuda={`${t(idioma, "pantalla.ajustes")} › ${apartado}`} onClick={() => entrar(destino, { ajuste: clave })} />
      ))}
    </Grupo>
  );
}

function Portada({ perfil, entrar, idioma }) {
  const { label } = IDIOMAS_DISPONIBLES.find((i) => i.key === idioma);
  const fila = (destino, dibujo, titulo, valor) => <FilaEntra icono={<Redondel dibujo={dibujo} />} titulo={titulo} valor={valor} onClick={() => entrar(destino)} />;
  return (
    <>
      <Grupo>
        <FilaEntra icono={<Cara perfil={perfil} />} titulo={t(idioma, "ajustes.tuPerfil")} ayuda={t(idioma, "ajustes.tuPerfil.detalle")} onClick={() => entrar("perfil")} />
      </Grupo>
      <Grupo>
        {fila("ajustes-idioma", "globo", t(idioma, "ajustes.idioma"), label)}
        {fila("ajustes-notificaciones", "campana", t(idioma, "ajustes.notificaciones"))}
      </Grupo>
      <Grupo>{fila("ajustes-fitdraft", "pesas", t(idioma, "fitdraft.area"))}</Grupo>
      <Grupo>
        {fila("ajustes-privacidad", "escudo", t(idioma, "ajustes.filaPrivacidad"))}
        {fila("ajustes-licencias", "papeles", t(idioma, "ajustes.filaLicencias"))}
      </Grupo>
      <Grupo>{fila("ajustes-cuenta", "perfil", t(idioma, "ajustes.cuenta"))}</Grupo>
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
