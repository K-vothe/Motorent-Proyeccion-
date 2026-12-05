import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  generarFirmaIntegridadWompi,
  extraerPropiedadSegura,
  calcularChecksumWebhookWompi,
  verificarChecksumTiempoConstante,
  validarVentanaTimestampWebhook,
  crearSesionCheckoutWompi,
  procesarWebhookWompi,
  simularConfirmacionSandboxWompi,
  liquidarPagoPropietario,
  type ConfigPasarelaWompi,
  type DependenciasPago,
} from "../services/pago.service.js";
import { AppError } from "../utils/handler.util.js";

const AHORA_FIJO = new Date("2026-12-04T15:00:00Z");
const TS_FIJO = Math.floor(AHORA_FIJO.getTime() / 1000);

const CFG_SANDBOX: ConfigPasarelaWompi = {
  env: "sandbox",
  nodeEnv: "test",
  publicKey: "pub_test_MotoRentKey",
  integritySecret: "test_integrity_secret_xyz",
  eventsSecret: "test_events_secret_abc",
  checkoutBaseUrl: "https://checkout.wompi.co/p/",
  frontendUrl: "http://localhost:5173",
};

function crearDepsPagoMock(
  overrides: Partial<Record<keyof DependenciasPago["repo"], unknown>> = {},
  cfgOverride: Partial<ConfigPasarelaWompi> = {}
): DependenciasPago {
  const repoBase: Record<string, unknown> = {
    buscarRentaParaPago: async () => ({
      id: "rental-1",
      status: "PENDING",
      total: 200000,
      platformFee: 30000,
      ownerEarnings: 170000,
      renter: {
        id: "renter-1",
        idUser: "u-renter",
        user: { id: "u-renter", email: "mateo@motorent.co", fullName: "Mateo Renter" },
      },
      moto: {
        id: "moto-1",
        brand: "Yamaha",
        model: "NMAX",
        licensePlate: "NMX15G",
        status: "AVAILABLE",
        owner: {
          id: "owner-1",
          idUser: "u-owner",
          user: { id: "u-owner", fullName: "Carlos Owner", email: "carlos@motorent.co" },
        },
      },
      contract: { id: "ctr-1", contractNumber: "MR-2026-0001", accepted: true },
      payment: null,
    }),
    buscarPagoPorIdempotencia: async () => null,
    buscarPagoPorReferencia: async () => ({
      id: "pay-1",
      rentalId: "rental-1",
      amount: 200000,
      amountInCents: 20000000,
      currency: "COP",
      provider: "WOMPI",
      method: "PSE",
      reference: "MRPAY-20261204-ABCDEF123456",
      status: "PENDING",
      escrowStatus: "NONE",
      platformFeeAmount: 30000,
      ownerNetAmount: 170000,
      rental: {
        id: "rental-1",
        motoId: "moto-1",
        status: "PENDING",
        total: 200000,
        platformFee: 30000,
        ownerEarnings: 170000,
      },
    }),
    buscarPagoPorId: async () => ({
      id: "pay-1",
      status: "APPROVED",
      escrowStatus: "READY_FOR_PAYOUT",
      ownerNetAmount: 170000,
      platformFeeAmount: 30000,
      rental: {
        id: "rental-1",
        status: "COMPLETED",
        moto: {
          brand: "Yamaha",
          model: "NMAX",
          licensePlate: "NMX15G",
          owner: { id: "owner-1", idUser: "u-owner", user: { fullName: "Carlos", email: "c@m.co" } },
        },
      },
    }),
    guardarIntentoCheckout: async (datos: Record<string, unknown>) => ({
      id: "pay-1",
      ...datos,
      status: "PENDING",
      escrowStatus: "NONE",
    }),
    existeEventoWebhook: async () => false,
    aplicarResultadoWebhook: async (params: { nuevoEstadoPago: string }) => ({
      id: "pay-1",
      status: params.nuevoEstadoPago,
      escrowStatus: params.nuevoEstadoPago === "APPROVED" ? "HELD_IN_ESCROW" : "NONE",
    }),
    liquidarEscrowEnBd: async (
      paymentId: string,
      _adminId: string,
      payoutReference: string,
      releasedAt: Date
    ) => ({
      id: paymentId,
      escrowStatus: "RELEASED_TO_OWNER",
      payoutReference,
      releasedAt,
      ownerNetAmount: 170000,
      platformFeeAmount: 30000,
    }),
    listarPagosPropietario: async () => [],
    listarPagosAdmin: async () => [],
    ...overrides,
  };

  return {
    repo: repoBase as unknown as DependenciasPago["repo"],
    obtenerConfig: () => ({ ...CFG_SANDBOX, ...cfgOverride }),
    ahora: () => AHORA_FIJO,
  };
}

test("generarFirmaIntegridadWompi calcula SHA-256 exacto según especificación Wompi", () => {
  const esperado = crypto
    .createHash("sha256")
    .update("MRPAY-00120000000COPtest_integrity_secret_xyz", "utf8")
    .digest("hex");
  const firma = generarFirmaIntegridadWompi(
    "MRPAY-001",
    20000000,
    "COP",
    "test_integrity_secret_xyz"
  );
  assert.equal(firma, esperado);
  assert.equal(firma.length, 64);
});

test("extraerPropiedadSegura bloquea intentos de Prototype Pollution (__proto__, constructor)", () => {
  const data = { transaction: { id: "tx_1" } };
  assert.throws(
    () => extraerPropiedadSegura(data, "__proto__.polluted"),
    (err: unknown) => err instanceof AppError && err.status === 400
  );
  assert.throws(
    () => extraerPropiedadSegura(data, "transaction.constructor.name"),
    (err: unknown) => err instanceof AppError && err.status === 400
  );
});

test("verificarChecksumTiempoConstante acepta hash auténtico (case-insensitive) y rechaza forjado", () => {
  const data = {
    transaction: { id: "tx_99", status: "APPROVED", amount_in_cents: 20000000 },
  };
  const props = ["transaction.id", "transaction.status", "transaction.amount_in_cents"];
  const real = calcularChecksumWebhookWompi(data, props, TS_FIJO, CFG_SANDBOX.eventsSecret);

  assert.equal(verificarChecksumTiempoConstante(real, real.toUpperCase()), true);
  const alterado = real.slice(0, 63) + (real.endsWith("a") ? "b" : "a");
  assert.equal(verificarChecksumTiempoConstante(real, alterado), false);
  assert.equal(verificarChecksumTiempoConstante(real, "no-hex"), false);
});

test("validarVentanaTimestampWebhook bloquea replay de eventos expirados o del futuro", () => {
  assert.doesNotThrow(() => validarVentanaTimestampWebhook(TS_FIJO - 120, AHORA_FIJO.getTime()));
  assert.throws(
    () => validarVentanaTimestampWebhook(TS_FIJO - 3600, AHORA_FIJO.getTime()),
    (err: unknown) => err instanceof AppError && err.status === 401
  );
  assert.throws(
    () => validarVentanaTimestampWebhook(TS_FIJO + 900, AHORA_FIJO.getTime()),
    (err: unknown) => err instanceof AppError && err.status === 401
  );
});

test("crearSesionCheckoutWompi respeta Idempotency-Key y bloquea reutilización cruzada", async () => {
  const depsReplay = crearDepsPagoMock({
    buscarPagoPorIdempotencia: async () => ({
      id: "pay-prev",
      rentalId: "rental-1",
      amount: 200000,
      amountInCents: 20000000,
      currency: "COP",
      reference: "MRPAY-EXISTING",
      status: "PENDING",
      integritySignature: "a".repeat(64),
      platformFeeAmount: 30000,
      ownerNetAmount: 170000,
    }),
  });

  const sesion = await crearSesionCheckoutWompi(
    { id: "u-renter", role: "RENTER" },
    { rentalId: "rental-1", preferredMethod: "NEQUI" },
    "idem_key_valida_12345",
    depsReplay
  );
  assert.equal(sesion.idempotentReplay, true);
  assert.equal(sesion.reference, "MRPAY-EXISTING");

  const depsCruzada = crearDepsPagoMock({
    buscarPagoPorIdempotencia: async () => ({
      id: "pay-other",
      rentalId: "otra-renta-distinta",
      status: "PENDING",
    }),
  });
  await assert.rejects(
    () =>
      crearSesionCheckoutWompi(
        { id: "u-renter", role: "RENTER" },
        { rentalId: "rental-1" },
        "idem_key_valida_12345",
        depsCruzada
      ),
    (err: unknown) => err instanceof AppError && err.status === 409
  );
});

test("procesarWebhookWompi detecta adulteración de monto (TAMPERED -> 422) y nunca aprueba la renta", async () => {
  let estadoGuardado = "";
  const deps = crearDepsPagoMock({
    aplicarResultadoWebhook: async (params: { nuevoEstadoPago: string }) => {
      estadoGuardado = params.nuevoEstadoPago;
      return { id: "pay-1", status: params.nuevoEstadoPago, escrowStatus: "NONE" };
    },
  });

  const dataAdulterada = {
    transaction: {
      id: "tx_fraud_1",
      reference: "MRPAY-20261204-ABCDEF123456",
      status: "APPROVED",
      amount_in_cents: 10000, // Pagó $100 COP en vez de $200.000 COP
      currency: "COP",
      payment_method_type: "PSE",
    },
  };
  const props = ["transaction.id", "transaction.status", "transaction.amount_in_cents"];
  const checksum = calcularChecksumWebhookWompi(
    dataAdulterada,
    props,
    TS_FIJO,
    CFG_SANDBOX.eventsSecret
  );

  await assert.rejects(
    () =>
      procesarWebhookWompi(
        {
          id: "evt_fraud_1",
          event: "transaction.updated",
          data: dataAdulterada,
          signature: { properties: props, checksum },
          timestamp: TS_FIJO,
        },
        {},
        deps
      ),
    (err: unknown) => err instanceof AppError && err.status === 422
  );
  assert.equal(estadoGuardado, "TAMPERED");
});

test("simularConfirmacionSandboxWompi está bloqueado en producción y aprueba vía webhook real en sandbox", async () => {
  const depsProd = crearDepsPagoMock({}, { env: "production", nodeEnv: "production" });
  await assert.rejects(
    () =>
      simularConfirmacionSandboxWompi(
        { id: "u-renter", role: "RENTER" },
        "rental-1",
        { method: "PSE", outcome: "APPROVED" },
        depsProd
      ),
    (err: unknown) => err instanceof AppError && err.status === 403
  );

  const depsSbx = crearDepsPagoMock();
  const ok = await simularConfirmacionSandboxWompi(
    { id: "u-renter", role: "RENTER" },
    "rental-1",
    { method: "NEQUI", outcome: "APPROVED" },
    depsSbx
  );
  assert.equal(ok.paymentStatus, "APPROVED");
  assert.equal(ok.escrowStatus, "HELD_IN_ESCROW");
});

test("liquidarPagoPropietario exige rol ADMIN y estado READY_FOR_PAYOUT tras devolución", async () => {
  const deps = crearDepsPagoMock();

  await assert.rejects(
    () => liquidarPagoPropietario({ id: "u-owner", role: "OWNER" }, "pay-1", {}, deps),
    (err: unknown) => err instanceof AppError && err.status === 403
  );

  const depsEnCurso = crearDepsPagoMock({
    buscarPagoPorId: async () => ({
      id: "pay-1",
      status: "APPROVED",
      escrowStatus: "HELD_IN_ESCROW",
      rental: { id: "rental-1", status: "ACTIVE" },
    }),
  });
  await assert.rejects(
    () => liquidarPagoPropietario({ id: "u-admin", role: "ADMIN" }, "pay-1", {}, depsEnCurso),
    (err: unknown) => err instanceof AppError && err.status === 409
  );

  const liquidado = await liquidarPagoPropietario(
    { id: "u-admin", role: "ADMIN" },
    "pay-1",
    { payoutReference: "NEQUI-DISPERSION-001" },
    deps
  );
  assert.equal(liquidado.escrowStatus, "RELEASED_TO_OWNER");
  assert.equal(liquidado.payoutReference, "NEQUI-DISPERSION-001");
  assert.equal(liquidado.ownerNetAmount, 170000);
  assert.equal(liquidado.platformFeeAmount, 30000);
});
