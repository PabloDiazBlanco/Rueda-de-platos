// Pruebas de la decisión del premium (functions/estadoPremium.js): qué se escribe según cómo esté la suscripción en
// Stripe, y a quién se le puede abrir un pago (con la función entera, createCheckoutSession.js). Sin emulador ni red:
// `npm run test:premium` desde functions/. Las suscripciones de aquí imitan lo que devuelve
// `stripe.subscriptions.retrieve(id, { expand: ["latest_invoice"] })`, solo con los campos que mira la decisión.

const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

// Un Stripe de mentira, puesto antes de cargar las funciones: aquí no hay ninguna clave ni se llama nunca al de verdad.
// Apunta los pagos que se le piden.
let pagos = [];
let stripeFalla = null;
class StripeDeMentira {
  constructor() {
    this.checkout = { sessions: { create: async (datos) => {
      if (stripeFalla) throw stripeFalla;
      pagos.push(datos);
      return { url: `https://pago.test/${pagos.length}` };
    } } };
  }
}
require.cache[require.resolve("stripe")] = { id: require.resolve("stripe"), loaded: true, exports: StripeDeMentira };
process.env.GCLOUD_PROJECT = "demo-rueda-de-platos";
process.env.STRIPE_SECRET_KEY = "sk_test_de_mentira";

const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { estadoPremium, pagoQueYaTiene, suscripcionDelAviso, AVISOS_ATENDIDOS } = require("../estadoPremium");
const { createCheckoutSession } = require("../createCheckoutSession");

initializeApp();

const suscripcion = (status, factura) => ({ id: "sub_1", status, customer: "cus_1", latest_invoice: factura });
const primera = (status) => ({ billing_reason: "subscription_create", status });
const renovacion = (status) => ({ billing_reason: "subscription_cycle", status });
const PREMIUM = { activo: true, pendiente: false };
const PENDIENTE = { activo: false, pendiente: true };
const NADA = { activo: false, pendiente: false };

describe("Premium según la suscripción de Stripe", () => {
  it("pago con tarjeta: activa con la primera factura pagada → premium", () => {
    assert.deepEqual(estadoPremium(suscripcion("active", primera("paid"))), PREMIUM);
    assert.deepEqual(estadoPremium(suscripcion("trialing", primera("paid"))), PREMIUM);
  });

  it("domiciliación, primer pago aún sin cobrar → pendiente (Stripe puede dejarla active o incomplete)", () => {
    assert.deepEqual(estadoPremium(suscripcion("active", primera("open"))), PENDIENTE);
    assert.deepEqual(estadoPremium(suscripcion("incomplete", primera("open"))), PENDIENTE);
    assert.deepEqual(estadoPremium(suscripcion("active", primera("draft"))), PENDIENTE);
  });

  it("domiciliación, primer pago fallido: Stripe anula la factura y deja la suscripción active → sin premium", () => {
    assert.deepEqual(estadoPremium(suscripcion("active", primera("void"))), NADA);
    assert.deepEqual(estadoPremium(suscripcion("active", primera("uncollectible"))), NADA);
    assert.deepEqual(estadoPremium(suscripcion("incomplete", primera("void"))), NADA);
  });

  it("renovación todavía cobrándose → sigue siendo premium (no se le quita unos días cada mes)", () => {
    assert.deepEqual(estadoPremium(suscripcion("active", renovacion("open"))), PREMIUM);
    assert.deepEqual(estadoPremium(suscripcion("active", renovacion("paid"))), PREMIUM);
    assert.deepEqual(estadoPremium(suscripcion("active", { billing_reason: "subscription_update", status: "open" })), PREMIUM);
  });

  it("un cobro que falla de verdad o una suscripción terminada → sin premium", () => {
    for (const status of ["past_due", "unpaid", "canceled", "incomplete_expired", "paused", "inventado"]) {
      assert.deepEqual(estadoPremium(suscripcion(status, renovacion("open"))), NADA, status);
      assert.deepEqual(estadoPremium(suscripcion(status, primera("paid"))), NADA, status);
    }
  });

  it("sin factura expandida (solo el id) se decide por el estado, y nunca premium y pendiente a la vez", () => {
    assert.deepEqual(estadoPremium(suscripcion("active", "in_123")), PREMIUM);
    assert.deepEqual(estadoPremium(suscripcion("incomplete", "in_123")), NADA);
    assert.deepEqual(estadoPremium(null), NADA);
    assert.deepEqual(estadoPremium("sub_1"), NADA);
  });
});

// Las fichas (users/{uid}) que puede haber, como las deja el webhook, y si con cada una se puede abrir un pago.
const ficha = (active, pendiente) => ({ premium: { active, pendiente, stripeCustomerId: "cus_1", subscriptionId: "sub_1" } });
const PUEDEN_PAGAR = {
  "nunca ha pagado: no hay ficha": undefined,
  "la ficha solo tiene cuotas": { usoFotos: { mes: "2026-12", contador: 3 } },
  "canceló, o le falló el cobro": ficha(false, false),
  "una ficha de antes de que existiera «pendiente»": { premium: { active: false } },
  "un premium vacío": { premium: null },
};
const NO_PUEDEN = {
  "ya tiene premium": [ficha(true, false), "premium"],
  "ya lo tiene, con una ficha de antes de que existiera «pendiente»": [{ premium: { active: true } }, "premium"],
  "su primer pago se está cobrando": [ficha(false, true), "pendiente"],
};

describe("¿Se le puede abrir un pago?", () => {
  for (const [caso, valor] of Object.entries(PUEDEN_PAGAR)) {
    it(`sí: ${caso}`, () => assert.equal(pagoQueYaTiene(valor), null));
  }
  for (const [caso, [valor, motivo]] of Object.entries(NO_PUEDEN)) {
    it(`no: ${caso}`, () => assert.equal(pagoQueYaTiene(valor), motivo));
  }

  // Las dos decisiones, juntas: lo que el webhook escribe para cada suscripción es lo que aquí se lee.
  it("lo que escribe el webhook es lo que decide si se puede pagar", () => {
    const con = (s) => {
      const { activo, pendiente } = estadoPremium(s);
      return pagoQueYaTiene(ficha(activo, pendiente));
    };
    assert.equal(con(suscripcion("active", primera("paid"))), "premium");
    assert.equal(con(suscripcion("active", renovacion("open"))), "premium");
    assert.equal(con(suscripcion("incomplete", primera("open"))), "pendiente");
    assert.equal(con(suscripcion("canceled", renovacion("paid"))), null);
  });
});

describe("createCheckoutSession: abrir el pago", () => {
  const pedido = { auth: { uid: "uid-1", token: { email: "ana@ejemplo.com" } }, data: {} };
  let leidas;
  let leer;
  beforeEach(() => {
    pagos = [];
    stripeFalla = null;
    leidas = [];
    getFirestore().doc = (ruta) => ({ get: async () => { leidas.push(ruta); return { data: () => leer() }; } });
  });

  for (const [caso, valor] of Object.entries(PUEDEN_PAGAR)) {
    it(`${caso}: se abre uno, con la cuenta y su correo`, async () => {
      leer = () => valor;
      assert.deepEqual(await createCheckoutSession.run(pedido), { url: "https://pago.test/1" });
      assert.deepEqual(leidas, ["users/uid-1"]);
      assert.equal(pagos.length, 1);
      const { mode, client_reference_id: cuenta, subscription_data: suya, customer_email: correo, line_items: lineas } = pagos[0];
      assert.deepEqual({ mode, cuenta, suya, correo, cantidad: lineas.map((l) => l.quantity) }, {
        mode: "subscription", cuenta: "uid-1", suya: { metadata: { firebaseUID: "uid-1" } }, correo: "ana@ejemplo.com", cantidad: [1],
      });
    });
  }

  for (const [caso, [valor]] of Object.entries(NO_PUEDEN)) {
    it(`${caso}: no se abre otro, y se dice con su código`, async () => {
      leer = () => valor;
      await assert.rejects(() => createCheckoutSession.run(pedido), { code: "failed-precondition" });
      assert.deepEqual(pagos, []);
    });
  }

  it("si la ficha no se puede leer no se abre nada: se puede volver a probar", async () => {
    leer = () => { throw Object.assign(new Error("14 UNAVAILABLE"), { code: 14 }); };
    await assert.rejects(() => createCheckoutSession.run(pedido), { code: "unavailable" });
    assert.deepEqual(pagos, []);
    leer = () => undefined;
    assert.deepEqual(await createCheckoutSession.run(pedido), { url: "https://pago.test/1" });
  });

  it("sin sesión no se mira ninguna ficha ni se abre nada", async () => {
    leer = () => undefined;
    await assert.rejects(() => createCheckoutSession.run({ data: {} }), { code: "unauthenticated" });
    assert.deepEqual([leidas, pagos], [[], []]);
  });

  it("un fallo de Stripe sigue saliendo como hasta ahora, sin disfrazarlo de «ya tienes premium»", async () => {
    leer = () => undefined;
    stripeFalla = new Error("Stripe no contesta");
    await assert.rejects(() => createCheckoutSession.run(pedido), { message: "Stripe no contesta" });
  });
});

describe("De qué suscripción habla cada aviso", () => {
  const aviso = (type, object) => ({ type, data: { object } });

  it("checkout: el id de la suscripción (texto u objeto)", () => {
    assert.equal(suscripcionDelAviso(aviso("checkout.session.completed", { subscription: "sub_1" })), "sub_1");
    assert.equal(suscripcionDelAviso(aviso("checkout.session.async_payment_succeeded", { subscription: { id: "sub_2" } })), "sub_2");
    assert.equal(suscripcionDelAviso(aviso("checkout.session.completed", { subscription: null })), null);
  });

  it("suscripción: su propio id", () => {
    assert.equal(suscripcionDelAviso(aviso("customer.subscription.updated", { id: "sub_3" })), "sub_3");
  });

  it("factura: el id nuevo (parent.subscription_details) y, si no, el antiguo; nada si es un pago suelto", () => {
    assert.equal(suscripcionDelAviso(aviso("invoice.paid", { parent: { subscription_details: { subscription: "sub_4" } } })), "sub_4");
    assert.equal(suscripcionDelAviso(aviso("invoice.payment_failed", { subscription: "sub_5" })), "sub_5");
    assert.equal(suscripcionDelAviso(aviso("invoice.paid", { parent: null })), null);
  });

  it("los avisos atendidos son los siete que hay que marcar en Stripe", () => {
    assert.deepEqual([...AVISOS_ATENDIDOS].sort(), [
      "checkout.session.async_payment_failed", "checkout.session.async_payment_succeeded", "checkout.session.completed",
      "customer.subscription.deleted", "customer.subscription.updated", "invoice.paid", "invoice.payment_failed",
    ]);
  });
});
