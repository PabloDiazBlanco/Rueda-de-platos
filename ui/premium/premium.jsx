// ---------- ui/premium/premium.jsx ----------
// Pantalla de Premium (ventajas, pago y gestión de la suscripción) y el aviso que se enseña en
// las funciones premium sin suscripción.
import React, { useEffect, useRef, useState } from "react";
import { Sparkles, CalendarDays, Camera, Scale } from "lucide-react";
import { t } from "i18n";
import { mensajeErrorFuncion } from "../comun/errores.js";
import { TextoSuave } from "../entreno/comun.jsx";
import { FUENTE_TEXTO, FUENTE_TITULOS } from "../estilos.js";
import { useNoPerderElFoco } from "../inicio/pagina.js";

// ---------- Premium ----------

// Lo que añade el premium. Hasta noviembre de 2026 había una quinta ventaja, «Sin anuncios», que se
// quitó al decidir Pablo (15-nov) que la app no tendrá anuncios para nadie: anunciarla como ventaja del
// premium habría sido vender algo que ya tiene todo el mundo.
const VENTAJAS_PREMIUM = [
  { icon: Camera, textoKey: "premiumView.ventaja1" },
  { icon: Scale, textoKey: "premiumView.ventaja2" },
  { icon: Sparkles, textoKey: "premiumView.ventaja3" },
  { icon: CalendarDays, textoKey: "premiumView.ventaja4" },
];

// Lo que se dice mientras no se sabe si se tiene premium (`sabido`, usePremium): «Cargando…» y, si tarda, que no se ha podido comprobar.
const textoDeEspera = (premium, idioma) => t(idioma, premium.tarda ? "premiumNotice.sinComprobar" : "loading.cargando");

// En qué situación está la cuenta. Antes de que conteste el servidor, `active: false` solo quiere decir que aún no se sabe: tratarlo como «sin
// premium» era ofrecer otro pago a quien ya paga.
function situacionDe(premium) {
  if (!premium.sabido) return "espera";
  if (premium.active) return "premium";
  return premium.pendiente ? "pendiente" : "sinPremium";
}

const TITULOS = { premium: "premiumView.yaEres", pendiente: "premiumView.pendienteTitulo", sinPremium: "premiumView.hazte" };

// Lo de arriba: el título y, sin premium, el precio; o la espera. Es siempre el mismo elemento, también al llegar la respuesta: un lector de pantalla
// solo lee los cambios de un `role="status"` que ya estaba. Y con el alto reservado de lo que más ocupa (un título de dos líneas, 24 × 1,3 × 2 px, que
// son 4,8 veces la letra de 13), las ventajas de debajo no se mueven al pasar de una cosa a otra.
function Situacion({ situacion, premium, idioma }) {
  return (
    <div
      role="status"
      style={{
        minHeight: "4.8em", display: "flex", flexDirection: "column", justifyContent: "center",
        fontFamily: FUENTE_TEXTO, fontSize: 13, lineHeight: 1.5, color: "var(--ink-soft)",
      }}
    >
      {situacion === "espera" ? textoDeEspera(premium, idioma) : (
        <h2 style={{ fontFamily: FUENTE_TITULOS, fontSize: 24, lineHeight: 1.3, color: "var(--green-dark)", margin: 0 }}>
          {t(idioma, TITULOS[situacion])}
        </h2>
      )}
      {situacion === "sinPremium" && <div style={{ marginTop: 4 }}>{t(idioma, "premiumView.precio")}</div>}
    </div>
  );
}

// El botón que lleva a Stripe (a pagar o a gestionar la suscripción), con su espera y su error. Si desaparece mientras se pide la dirección, ya no se
// va a ella: es lo que pasa si el premium llega justo entonces (se acaba de pagar y se vuelve a pulsar, o se ha pagado en otra pestaña), y seguir
// abriría un segundo pago. Mientras espera se apaga sin `disabled`: con él, quien lo acaba de pulsar con el teclado perdería el foco, y si el pago
// falla tendría que volver a buscarlo desde el principio de la página.
function BotonDeStripe({ crearSesion, contexto, texto, estilo, idioma }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const sigue = useRef(true);
  useEffect(() => {
    sigue.current = true;
    return () => { sigue.current = false; };
  }, []);

  async function ir() {
    setError("");
    setLoading(true);
    try {
      const url = await crearSesion();
      if (sigue.current) window.location.href = url;
    } catch (err) {
      setLoading(false);
      setError(mensajeErrorFuncion(err, idioma, contexto));
    }
  }

  return (
    <>
      {error && (
        <div
          role="alert"
          style={{
            fontFamily: FUENTE_TEXTO, fontSize: 12, lineHeight: 1.5, color: "var(--rust)",
            background: "var(--rust-soft)", borderRadius: 8, padding: "9px 12px", marginBottom: 12,
          }}
        >
          {error}
        </div>
      )}
      <button
        type="button" onClick={loading ? undefined : ir} aria-disabled={loading || undefined}
        style={{
          width: "100%", fontFamily: FUENTE_TEXTO, fontSize: 14, fontWeight: 700,
          borderRadius: 9, padding: "12px", cursor: loading ? "default" : "pointer", ...estilo,
        }}
      >
        {loading ? t(idioma, "premiumView.unMomento") : texto}
      </button>
    </>
  );
}

// Pantalla única para hacerse premium o gestionar la suscripción ya activa — la diferencia entre
// las dos la decide "premium.active", que llega desde Firestore en vivo (ver
// window.subscribePremiumStatus en auth-bootstrap.jsx). El botón redirige entero a Stripe
// (Checkout o el portal de facturación, según el caso) — no hay formulario de tarjeta propio en
// ningún sitio de esta app.
// Cuatro situaciones (auditoría de noviembre de 2026, R9, decisión de Pablo del 12-nov; la espera, de diciembre):
// - no se sabe todavía → «Cargando…» o, si tarda, que no se ha podido comprobar. Ni el precio ni ningún botón: a quien ya paga se le ofrecería pagar
//   otra vez. Cuando llega la respuesta, la pantalla cambia sola;
// - premium activo → «Ya eres premium» y gestionar la suscripción;
// - `premium.pendiente`: el primer pago se está cobrando (domiciliación u otro pago que tarda; lo decide el webhook,
//   functions/estadoPremium.js) → se explica que se activará solo y se puede gestionar la suscripción (cancelarla);
// - nada → hacerse premium, con el aviso de antes de pagar de que los pagos lentos tardan unos días en activarlo.
// El servidor tampoco abre un pago a quien ya tiene premium o uno en marcha (functions/createCheckoutSession.js).
export function PremiumView({ premium, idioma }) {
  const situacion = situacionDe(premium);
  const botones = useRef(null);
  const delFoco = useNoPerderElFoco(situacion, () => botones.current.querySelector("button"));

  return (
    <div style={{ maxWidth: 480 }}>
      <div style={{ textAlign: "center", marginBottom: 20 }}>
        <Sparkles size={30} color="var(--mustard-dark)" style={{ marginBottom: 8 }} />
        <Situacion situacion={situacion} premium={premium} idioma={idioma} />
      </div>

      <div style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, padding: "18px 18px 20px", marginBottom: 16 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {VENTAJAS_PREMIUM.map(({ icon: Icon, textoKey }) => (
            <div key={textoKey} style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
              <Icon size={16} color="var(--mustard-dark)" style={{ flexShrink: 0, marginTop: 1 }} />
              <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 13.5, color: "var(--ink)" }}>{t(idioma, textoKey)}</div>
            </div>
          ))}
        </div>
      </div>

      {situacion === "pendiente" && (
        <div
          role="status"
          style={{
            fontFamily: FUENTE_TEXTO, fontSize: 13, lineHeight: 1.5, color: "var(--ink)",
            background: "var(--mustard-soft)", borderRadius: 10, padding: "12px 14px", marginBottom: 12,
          }}
        >
          {t(idioma, "premiumView.pendienteTexto")}
        </div>
      )}

      {/* Son dos botones y no uno que cambia: al llegar el premium, el de pagar desaparece con su espera y su error. Si tenía el foco, pasa al otro. */}
      <div ref={botones} {...delFoco}>
        {(situacion === "premium" || situacion === "pendiente") && (
          <BotonDeStripe
            crearSesion={() => window.createPortalSession()}
            contexto="portal"
            texto={t(idioma, "premiumView.gestionarSuscripcion")}
            estilo={{ color: "var(--green-dark)", background: "#fff", border: "1px solid var(--line)" }}
            idioma={idioma}
          />
        )}
        {situacion === "sinPremium" && (
          <>
            <BotonDeStripe
              crearSesion={() => window.createCheckoutSession()}
              contexto="pago"
              texto={t(idioma, "premiumView.suscribirme")}
              estilo={{ color: "#fff", background: "var(--mustard-dark)", border: "none" }}
              idioma={idioma}
            />
            {/* Antes de pagar: los pagos que tardan (domiciliación) no activan el premium al momento. */}
            <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 11.5, lineHeight: 1.5, color: "var(--ink-soft)", marginTop: 10 }}>
              {t(idioma, "premiumView.avisoMetodos")}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// Lo que sale en lugar de algo premium cuando `premium.active` no lo es: Peso, «¿Qué cocino?», el apartado de peso de Nutrición, Cruzados y el
// Constructor. Mientras no se sabe si se tiene (`sabido`, usePremium) no se dice «es premium», que a quien paga le daría un susto: «Cargando…», y si
// tarda demasiado, que no se ha podido comprobar.
export function PremiumRequiredNotice({ premium, titulo, texto, onGoPremium, idioma }) {
  if (!premium.sabido) {
    return <div role="status"><TextoSuave>{textoDeEspera(premium, idioma)}</TextoSuave></div>;
  }
  return (
    <div
      style={{
        background: "var(--mustard-soft)", border: "1px dashed var(--mustard-dark)", borderRadius: 12,
        padding: "24px 20px", textAlign: "center", maxWidth: 460,
      }}
    >
      <Sparkles size={26} color="var(--mustard-dark)" style={{ marginBottom: 10 }} />
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 14, fontWeight: 700, color: "var(--ink)", marginBottom: 6 }}>
        {titulo}
      </div>
      <div style={{ fontFamily: FUENTE_TEXTO, fontSize: 12.5, color: "var(--ink-soft)", marginBottom: 16, lineHeight: 1.5 }}>
        {texto}
      </div>
      <button
        onClick={onGoPremium}
        style={{
          fontFamily: FUENTE_TEXTO, fontSize: 13, fontWeight: 700,
          color: "#fff", background: "var(--mustard-dark)", border: "none", borderRadius: 8,
          padding: "9px 16px", cursor: "pointer",
        }}
      >
        {t(idioma, "premiumNotice.verPremium")}
      </button>
    </div>
  );
}
