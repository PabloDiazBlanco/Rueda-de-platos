// ---------- ui/catalogo/grupo.jsx ----------
// El editor de un grupo de proteína («Crear grupo» y el lápiz de su tarjeta) y el aviso de borrarlo. Diseño 14 (grupos del
// catálogo, local/auditoria-2026-11/14-grupos-del-catalogo.md, §2.3 y §2.5); lo que se guarda y por qué,
// logica/grupos.js. El estado (qué grupo se edita o se va a borrar) vive en useCatalogo (ui/estado/catalogo.js), que
// manda las operaciones (opCrearGrupo, opGrupo, opQuitarGrupo de logica/datos-operaciones.js).
//
// El editor enseña el nombre, la frecuencia («Un número de veces cada 2 semanas» o «Distinto cada semana») y una tabla con
// los platos del grupo: su peso, o sus números de «Una semana» y «La otra». Cambiar de frecuencia no borra nada: el editor
// guarda lo que hay en los dos sitios (un peso o unos números que no se ven se quedan como estaban), así que al volver a
// la otra se recupera. Lo obligatorio es lo que se ve: con «Distinto cada semana», los dos números de cada plato, y el
// total de cada semana como mucho 14 (TOPE_SEMANA: la comida y la cena de los 7 días).
import React, { useState, useRef } from "react";
import { t } from "i18n";
import { estadoEditorGrupo, platosDelGrupo, totalesDeLaSemana, esNumeroDeVeces, VECES_MIN, VECES_MAX, TOPE_SEMANA } from "grupos";
import { ModalShell, Field, inputStyle, ModalBtn } from "../comun/modal.jsx";
import { useHaCambiado } from "../comun/a-medias.js";
import { FUENTE_TEXTO } from "../estilos.js";

// El nombre de un grupo, para todo sitio que lo enseña (tarjeta, ventana de la frecuencia, editor, aviso de borrar). El de
// platos cerrados no se puede renombrar (es la pantalla entera) y el que crea la app no guarda nombre: siempre «Platos
// cerrados» en el idioma de la app (decisión de Pablo, D9), también el suyo de antes, que lo guarda en español. Los de
// proteína, el que les puso quien los creó (dato del usuario: no se traduce).
export function nombreDeGrupo(bloque, idioma) {
  if (bloque && bloque.category === "cerrado") return t(idioma, "categoria.cerrado");
  return (bloque && bloque.name) || "";
}

// La línea de explicación de un grupo de proteína según sus veces (la misma de la tarjeta: con 1 vez y dos platos, el peso
// no decide, porque alternan; una ayuda del tipo «cuanto más peso, más sale» prometería lo que no pasa).
export function lineaDeVeces(veces, idioma) {
  return t(idioma, veces === 1 ? "catalogo.grupo.linea.unaVez" : "catalogo.grupo.linea.veces");
}

// Un número escrito en un campo: entero ≥ 0, o null si no lo es (vacío, decimal, negativo).
const entero = (texto) => {
  if (typeof texto !== "string" || texto.trim() === "") return null;
  const n = Number(texto);
  return esNumeroDeVeces(n) ? n : null;
};
// Un peso escrito: un número ≥ 0 (puede tener decimales, como el sorteo), o null.
const peso = (texto) => {
  if (typeof texto !== "string" || texto.trim() === "") return null;
  const n = Number(texto);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const comoTexto = (x) => (x === undefined || x === null ? "" : String(x));

export function GroupEditModal({ state, data, onClose, onSave, idioma }) {
  const nuevo = state.mode === "new";
  const bloque = nuevo ? null : state.block;
  // Lo que enseñaba el editor al abrirse: con eso se compara al guardar (opGrupo manda solo lo cambiado desde aquí).
  const antes = useRef(null);
  if (!antes.current) antes.current = nuevo ? null : estadoEditorGrupo(bloque, data.ingredients);
  // Las filas de la tabla son los platos del grupo **al abrir el editor** (los que entran en el sorteo, como la regla de
  // logica/grupos.js), no los de cada momento: con la escucha en vivo, `data` cambia mientras está abierto. Con filas en vivo,
  // un plato que otro aparato añadía no tenía campos y la pantalla entera se caía; y una fila que otro aparato borraba
  // desaparecía con lo escrito en ella sin avisar (revisión del código, ronda 1, I1 y M2). Así, lo cambiado en un plato o
  // un grupo que ya no están se manda igual, editarGrupo lo descarta y sale el aviso de D-R4-2; y un plato que llega después
  // sale la próxima vez que se abra el editor (opGrupo ya ignora los que no estaban al abrirlo).
  const platosAlAbrir = useRef(null);
  if (!platosAlAbrir.current) platosAlAbrir.current = nuevo ? [] : platosDelGrupo(data.ingredients, bloque.id);
  const platos = platosAlAbrir.current;
  const [name, setName] = useState(nuevo ? "" : bloque.name || "");
  const [veces, setVeces] = useState(nuevo ? "2" : comoTexto(bloque.cicloFrecuencia));
  const [semanal, setSemanal] = useState(nuevo ? false : antes.current.semanal);
  const [campos, setCampos] = useState(() => {
    const c = {};
    platos.forEach((p) => {
      const v = Array.isArray(p.vecesSemanas) ? p.vecesSemanas : [];
      c[p.id] = { peso: comoTexto(p.peso), a: comoTexto(v[0]), b: comoTexto(v[1]) };
    });
    return c;
  });
  const cambiar = (id, campo, valor) => setCampos((c) => ({ ...c, [id]: { ...c[id], [campo]: valor } }));

  const vecesN = entero(veces);
  const vecesValidas = vecesN !== null && vecesN >= VECES_MIN && vecesN <= VECES_MAX;
  const numeros = platos.map((p) => [entero(campos[p.id].a), entero(campos[p.id].b)]);
  const totales = totalesDeLaSemana(numeros);
  const faltanNumeros = semanal && numeros.some(([a, b]) => a === null || b === null);
  const pasaDelTope = semanal && (totales[0] > TOPE_SEMANA || totales[1] > TOPE_SEMANA);
  // Un peso vacío se puede dejar (un plato de antes sin peso: cuenta 0, como en el sorteo); uno escrito tiene que valer.
  const pesoMal = !semanal && platos.some((p) => campos[p.id].peso.trim() !== "" && peso(campos[p.id].peso) === null);
  // Las veces solo se exigen si se ven: con «Distinto cada semana» se guardan las de antes (o 2, en un grupo nuevo).
  const puedeGuardar = !!name.trim() && (semanal || vecesValidas) && !faltanNumeros && !pasaDelTope && !pesoMal;
  const vecesAGuardar = vecesValidas ? vecesN : nuevo ? 2 : bloque.cicloFrecuencia;

  function guardar() {
    if (!puedeGuardar) return;
    if (nuevo) {
      onSave({ nuevo: true, name: name.trim(), cicloFrecuencia: vecesAGuardar, semanal });
      return;
    }
    // Cada plato con su peso y sus números: lo escrito si es válido; si no, lo de antes (un campo que no se ve). Un peso
    // que se ve y se deja vacío es 0, lo que enseña la tarjeta («peso 0»), salvo en un plato que ya venía sin peso, que se
    // queda sin él (sin mandar nada: también cuenta 0). Ronda 1 de la revisión del código, S1.
    const despues = { name: name.trim(), cicloFrecuencia: vecesAGuardar, semanal, platos: {} };
    platos.forEach((p, i) => {
      const previo = antes.current.platos[p.id] || {};
      const pe = peso(campos[p.id].peso);
      const vacioQueSeVe = !semanal && campos[p.id].peso.trim() === "";
      const [a, b] = numeros[i];
      despues.platos[p.id] = {
        peso: pe !== null ? pe : vacioQueSeVe && previo.peso !== undefined ? 0 : previo.peso,
        vecesSemanas: a !== null && b !== null ? [a, b] : previo.vecesSemanas,
      };
    });
    onSave({ antes: antes.current, despues });
  }

  const celda = { fontFamily: FUENTE_TEXTO, fontSize: 12.5, color: "var(--ink)", padding: "5px 4px", verticalAlign: "middle" };
  const cabecera = { ...celda, fontSize: 10.5, fontWeight: 700, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: 0.4, textAlign: "left" };
  const numero = { ...inputStyle, width: 58, padding: "6px 7px", textAlign: "center" };
  const opcion = (valor, etiqueta) => (
    <label style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: FUENTE_TEXTO, fontSize: 13, color: "var(--ink)", cursor: "pointer" }}>
      <input type="radio" name="frecuencia-grupo" checked={semanal === valor} onChange={() => setSemanal(valor)} />
      {etiqueta}
    </label>
  );

  const hayCambios = useHaCambiado([name, veces, semanal, campos]);
  return (
    <ModalShell onClose={onClose} hayCambios={hayCambios} title={t(idioma, nuevo ? "grupoModal.tituloNuevo" : "grupoModal.tituloEditar")}>
      <Field label={t(idioma, "grupoModal.nombre")}>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} style={inputStyle} placeholder={t(idioma, "grupoModal.nombrePlaceholder")} />
      </Field>

      <Field label={t(idioma, "grupoModal.frecuencia")}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            {opcion(false, t(idioma, "grupoModal.opcionVeces"))}
            {!semanal && (
              <input type="number" min={VECES_MIN} max={VECES_MAX} value={veces} onChange={(e) => setVeces(e.target.value)} style={numero} aria-label={t(idioma, "frequencyModal.vecesCada2Semanas")} />
            )}
          </div>
          {opcion(true, t(idioma, "grupoModal.opcionSemanal"))}
        </div>
      </Field>

      {platos.length === 0 ? (
        <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--ink-soft)", margin: "0 0 4px" }}>{t(idioma, "grupoModal.sinPlatos")}</p>
      ) : (
        <div style={{ background: "var(--paper)", border: "1px solid var(--line)", borderRadius: 8, padding: "8px 10px", marginBottom: 6 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={cabecera}>{t(idioma, "grupoModal.plato")}</th>
                {semanal ? (
                  <>
                    <th style={{ ...cabecera, textAlign: "center" }}>{t(idioma, "grupoModal.unaSemana")}</th>
                    <th style={{ ...cabecera, textAlign: "center" }}>{t(idioma, "grupoModal.laOtra")}</th>
                  </>
                ) : (
                  <th style={{ ...cabecera, textAlign: "center" }}>{t(idioma, "grupoModal.peso")}</th>
                )}
              </tr>
            </thead>
            <tbody>
              {platos.map((p) => (
                <tr key={p.id}>
                  <td style={celda}>{p.name}</td>
                  {semanal ? (
                    <>
                      <td style={{ ...celda, textAlign: "center" }}>
                        <input type="number" min={0} max={TOPE_SEMANA} value={campos[p.id].a} onChange={(e) => cambiar(p.id, "a", e.target.value)} style={numero} aria-label={`${p.name} · ${t(idioma, "grupoModal.unaSemana")}`} />
                      </td>
                      <td style={{ ...celda, textAlign: "center" }}>
                        <input type="number" min={0} max={TOPE_SEMANA} value={campos[p.id].b} onChange={(e) => cambiar(p.id, "b", e.target.value)} style={numero} aria-label={`${p.name} · ${t(idioma, "grupoModal.laOtra")}`} />
                      </td>
                    </>
                  ) : (
                    <td style={{ ...celda, textAlign: "center" }}>
                      <input type="number" min={0} value={campos[p.id].peso} onChange={(e) => cambiar(p.id, "peso", e.target.value)} style={numero} aria-label={`${p.name} · ${t(idioma, "grupoModal.peso")}`} />
                    </td>
                  )}
                </tr>
              ))}
              {semanal && (
                <tr>
                  <td style={{ ...celda, fontWeight: 700, color: "var(--ink-soft)" }}>{t(idioma, "grupoModal.total")}</td>
                  <td style={{ ...celda, textAlign: "center", fontWeight: 700 }}>{totales[0]}</td>
                  <td style={{ ...celda, textAlign: "center", fontWeight: 700 }}>{totales[1]}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <p style={{ fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--ink-soft)", margin: "4px 0 0" }}>
        {semanal ? t(idioma, "catalogo.grupo.linea.semanal") : lineaDeVeces(vecesN, idioma)}
      </p>
      {(() => {
        // Lo que impide guardar, salvo el nombre vacío (se ve solo): un aviso a la vez, el primero que toque.
        const aviso = !semanal && !vecesValidas ? "grupoModal.vecesMal" : faltanNumeros ? "grupoModal.faltanNumeros" : pasaDelTope ? "grupoModal.tope" : pesoMal ? "grupoModal.pesoMal" : null;
        return aviso ? (
          <p role="alert" style={{ fontFamily: FUENTE_TEXTO, fontSize: 12, color: "var(--rust)", margin: "8px 0 0" }}>
            {t(idioma, aviso, { n: TOPE_SEMANA, min: VECES_MIN, max: VECES_MAX })}
          </p>
        ) : null;
      })()}

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20 }}>
        <ModalBtn onClick={onClose} variant="ghost">{t(idioma, "common.cancelar")}</ModalBtn>
        <ModalBtn onClick={guardar} variant="solid" disabled={!puedeGuardar}>{t(idioma, "common.guardar")}</ModalBtn>
      </div>
    </ModalShell>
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
