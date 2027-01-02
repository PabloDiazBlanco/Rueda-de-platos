// ---------- ui/catalogo/grupo.jsx ----------
// Los grupos de proteína: lo que se abre dentro de la lista al tocar uno (boceto 42), la hoja de crearlo o cambiarle el nombre, y el aviso de borrarlo.
// Diseño 14 (grupos del catálogo, local/auditoria-2026-11/14-grupos-del-catalogo.md); lo que se guarda y por qué, logica/grupos.js.
//
// Lo de dentro se guarda solo, campo a campo (ui/catalogo/guardado-solo.js). Hasta enero de 2027 era una ventana con una tabla que se rellenaba entera: por
// eso había que tener en cuenta qué platos había al abrirla. Cambiar cómo sale el grupo no borra nada: el peso y los números de cada semana se quedan
// guardados aunque no se vean, y al volver ahí están.
import React, { useState } from "react";
import { Plus } from "lucide-react";
import { t } from "i18n";
import { lineaDelGrupo, numerosDelPatron, tienePatron, totalesDeLaSemana, numerosValidos, VECES_MIN, VECES_MAX } from "grupos";
import { conVecesDeSemana, deCadaCuantas, topesDeSemana } from "platos";
import { ModalShell, ModalBtn, inputStyle } from "../comun/modal.jsx";
import { HojaInferior } from "../comun/hoja.jsx";
import { FilaDato, Grupo } from "../comun/filas.jsx";
import { MasMenos } from "../comun/mas-menos.jsx";
import { BotonPrincipal, BotonSecundario, BotonTexto } from "../comun/botones.jsx";
import { FUENTE_TEXTO } from "../estilos.js";
import { DibujoPlato } from "./dibujos.jsx";
import { FilaPlato, Opciones, avisoDelPlato } from "./piezas.jsx";

// El nombre de un grupo, para todo sitio que lo enseña. El de platos cerrados no se puede renombrar (es la pantalla entera) y el que crea la app no guarda
// nombre: siempre «Platos cerrados» en el idioma de la app (decisión de Pablo, D9), también el suyo de antes, que lo guarda en español. Los de proteína,
// el que les puso quien los creó (dato del usuario: no se traduce).
export function nombreDeGrupo(bloque, idioma) {
  if (bloque && bloque.category === "cerrado") return t(idioma, "categoria.cerrado");
  return (bloque && bloque.name) || "";
}

// Un peso puede llevar decimales (el sorteo los entiende): se escriben, aunque los botones vayan de uno en uno.
const PESO_MAX = 99;

// Los números de un plato en «Distinto cada semana»: uno por semana, cada uno con su rótulo encima.
function NumerosDeSemana({ bloque, plato, ingredientes, onNumeros, idioma }) {
  const topes = topesDeSemana(bloque, ingredientes, plato);
  const veces = numerosValidos(plato.vecesSemanas) ? plato.vecesSemanas : [null, null];
  return (
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "2px 6px", paddingBottom: 8 }}>
      {["grupoModal.unaSemana", "grupoModal.laOtra"].map((rotulo, s) => (
        <div key={rotulo} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", flex: "1 1 9em" }}>
          <span style={{ flex: "1 1 auto", fontSize: 12.5, color: "var(--ink-soft)", textAlign: "center" }}>{t(idioma, rotulo)}</span>
          <MasMenos
            valor={veces[s]} onCambio={(n) => onNumeros(conVecesDeSemana(plato.vecesSemanas, s, n))} min={0} max={topes[s]} empiezaEn={Math.min(1, topes[s])} fondo="var(--card)"
            etiqueta={`${plato.name} · ${t(idioma, rotulo)}`} idioma={idioma}
          />
        </div>
      ))}
    </div>
  );
}

// Qué hace el menú con el grupo, en una línea: «De cada 3 veces que toca» si los pesos se pueden leer así, o lo que toque (lineaDelGrupo).
function lineaDentro(bloque, ingredientes, idioma) {
  const cuantas = tienePatron(bloque) ? null : deCadaCuantas(bloque, ingredientes);
  return cuantas ? t(idioma, "platos.grupo.deCada", { n: cuantas }) : t(idioma, `catalogo.grupo.linea.${lineaDelGrupo(bloque, ingredientes)}`, { n: bloque.cicloFrecuencia });
}

// - `onModo(semanal)`, `onPlato(id, campos)`: lo que se guarda solo.
// - `onAbrir(plato)`, `onAnadir`, `onNombre`, `onBorrar`: lo que abre una hoja o una pregunta.
export function GrupoAbierto({ bloque, platos, data, onModo, onPlato, onAbrir, onAnadir, onNombre, onBorrar, idioma }) {
  const semanal = tienePatron(bloque);
  const numeros = numerosDelPatron(bloque, data.ingredients);
  const totales = totalesDeLaSemana(platos.filter((p) => p.active !== false).map((p) => p.vecesSemanas));
  return (
    <div style={{ margin: "2px 0 12px", padding: "10px 12px 6px", borderRadius: 16, background: "var(--mustard-soft)" }}>
      <Opciones
        etiqueta={t(idioma, "grupoModal.frecuencia")} valor={semanal} onCambio={onModo}
        opciones={[[false, t(idioma, "platos.grupo.igual")], [true, t(idioma, "grupoModal.opcionSemanal")]]}
      />
      <p style={{ margin: "9px 0 2px", fontSize: 12.5, lineHeight: 1.45, color: "var(--ink-soft)" }}>
        {platos.length ? lineaDentro(bloque, data.ingredients, idioma) : t(idioma, "platos.grupo.sinPlatos")}
      </p>
      {platos.map((plato, i) => (
        <div key={plato.id}>
          <FilaPlato
            primera={i === 0} nombre={plato.name} onClick={() => onAbrir(plato)} aviso={avisoDelPlato(data, plato, idioma)}
            dibujo={<DibujoPlato data={data} plato={plato} tamano={34} />}
          >
            {!semanal && (
              <MasMenos
                valor={Number(plato.peso) || 0} onCambio={(n) => onPlato(plato.id, { peso: n })} min={0} max={PESO_MAX} decimales={2} fondo="var(--card)"
                etiqueta={`${plato.name} · ${t(idioma, "grupoModal.peso")}`} idioma={idioma}
              />
            )}
          </FilaPlato>
          {semanal && <NumerosDeSemana bloque={bloque} plato={plato} ingredientes={data.ingredients} onNumeros={(vecesSemanas) => onPlato(plato.id, { vecesSemanas })} idioma={idioma} />}
        </div>
      ))}
      {numeros && platos.length > 1 && (
        <p style={{ margin: "4px 0", fontSize: 13, fontWeight: 700 }}>{t(idioma, "platos.grupo.total", { a: totales[0], b: totales[1] })}</p>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0 18px", borderTop: platos.length ? "1px solid var(--line)" : "none" }}>
        <BotonTexto holgado onClick={onAnadir}><Plus size={14} strokeWidth={3} aria-hidden="true" /> {t(idioma, "catalogo.anadirAlGrupo")}</BotonTexto>
        <BotonTexto holgado onClick={onNombre}>{t(idioma, "platos.grupo.cambiarNombre")}</BotonTexto>
        <BotonTexto holgado onClick={onBorrar} color="var(--rust)">{t(idioma, "grupoBorrar.titulo")}</BotonTexto>
      </div>
    </div>
  );
}

// Crear un grupo (su nombre, sus veces y cómo sale) o cambiarle el nombre, que es lo único que no se toca en la lista. `state`: `{ mode: "new" }` o
// `{ mode: "edit", block }`. Los platos se le añaden después, desde la lista.
export function GroupEditModal({ state, onClose, onSave, idioma }) {
  const nuevo = state.mode === "new";
  const alAbrir = nuevo ? "" : state.block.name || "";
  const [name, setName] = useState(alAbrir);
  const [veces, setVeces] = useState(2);
  const [semanal, setSemanal] = useState(false);
  const limpio = name.trim();
  const guardar = () => onSave(nuevo ? { nuevo: true, name: limpio, cicloFrecuencia: veces, semanal } : { name: limpio });
  return (
    <HojaInferior
      titulo={t(idioma, nuevo ? "grupoModal.tituloNuevo" : "platos.grupo.cambiarNombre")} onCerrar={onClose} hayCambios={name !== alAbrir || veces !== 2 || semanal} idioma={idioma}
      pie={
        <div style={{ display: "flex", gap: 10 }}>
          <BotonSecundario relleno onClick={onClose}>{t(idioma, "common.cancelar")}</BotonSecundario>
          <BotonPrincipal onClick={guardar} disabled={!limpio} style={{ flex: 1 }}>{t(idioma, "common.guardar")}</BotonPrincipal>
        </div>
      }
    >
      <label style={{ display: "block", margin: "4px 0 14px", fontFamily: FUENTE_TEXTO, fontSize: 13.5, fontWeight: 700 }}>
        {t(idioma, "grupoModal.nombre")}
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t(idioma, "grupoModal.nombrePlaceholder")} style={{ ...inputStyle, minHeight: 44, marginTop: 6, fontSize: 16 }} />
      </label>
      {nuevo && (
        <>
          <Opciones
            etiqueta={t(idioma, "grupoModal.frecuencia")} valor={semanal} onCambio={setSemanal}
            opciones={[[false, t(idioma, "platos.grupo.igual")], [true, t(idioma, "grupoModal.opcionSemanal")]]}
          />
          {!semanal && (
            <Grupo sinCaja>
              <FilaDato destacada titulo={t(idioma, "platos.ficha.cuantasVeces")} ayuda={t(idioma, "catalogo.cada2Semanas")}>
                <MasMenos valor={veces} onCambio={setVeces} min={VECES_MIN} max={VECES_MAX} etiqueta={t(idioma, "platos.ficha.cuantasVeces")} idioma={idioma} />
              </FilaDato>
            </Grupo>
          )}
          <p style={{ margin: "10px 0 4px", fontFamily: FUENTE_TEXTO, fontSize: 12.5, lineHeight: 1.45, color: "var(--ink-soft)" }}>{t(idioma, "platos.grupo.sinPlatos")}</p>
        </>
      )}
    </HojaInferior>
  );
}

// El aviso de borrar un grupo (decisión de Pablo: sus platos se borran con él, y el aviso dice cuáles). La lista va en
// viñetas para no tener que unir nombres con «y» en cinco idiomas.
export function ConfirmGroupDeleteModal({ block, platos, onCancel, onConfirm, idioma }) {
  const nombre = nombreDeGrupo(block, idioma);
  return (
    <ModalShell onClose={onCancel} title={t(idioma, "grupoBorrar.titulo")}>
      <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, color: "var(--ink)", margin: 0 }}>
        {t(idioma, platos.length ? "grupoBorrar.texto" : "grupoBorrar.textoSinPlatos", { nombre })}
      </p>
      {platos.length > 0 && (
        <ul style={{ fontFamily: FUENTE_TEXTO, fontSize: 13, color: "var(--ink)", margin: "10px 0 0", paddingLeft: 20 }}>
          {platos.map((p) => <li key={p.id}>{p.name}</li>)}
        </ul>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20 }}>
        <ModalBtn onClick={onCancel} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
        <ModalBtn onClick={onConfirm} variant="danger">{t(idioma, "grupoBorrar.boton")}</ModalBtn>
      </div>
    </ModalShell>
  );
}
