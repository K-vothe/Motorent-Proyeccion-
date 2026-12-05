import * as service from "../services/pago.service.js";
import { responseSuccess } from "../utils/response.util.js";
import { ejecutar, exigirUsuario } from "../utils/handler.util.js";

export const crearCheckout = ejecutar(async (req, res) => {
  const u = exigirUsuario(req);
  const idempotencyHeader =
    typeof req.headers["idempotency-key"] === "string"
      ? req.headers["idempotency-key"]
      : undefined;

  const data = await service.crearSesionCheckoutWompi(
    u,
    (req.body ?? {}) as Record<string, unknown>,
    idempotencyHeader
  );
  return responseSuccess(
    res,
    "Sesión de pago firmada con SHA-256 generada correctamente",
    data,
    data.idempotentReplay ? 200 : 201
  );
});

export const webhookWompi = ejecutar(async (req, res) => {
  const data = await service.procesarWebhookWompi(
    (req.body ?? {}) as Record<string, unknown>,
    req.headers
  );
  return responseSuccess(res, "Evento webhook procesado", data, 200);
});

export const confirmarSandbox = ejecutar(async (req, res) => {
  const u = exigirUsuario(req);
  const data = await service.simularConfirmacionSandboxWompi(
    u,
    String(req.params.rentalId ?? ""),
    (req.body ?? {}) as Record<string, unknown>
  );
  return responseSuccess(res, "Transacción Sandbox procesada vía Webhook firmado", data, 200);
});

export const misIngresosEscrow = ejecutar(async (req, res) => {
  const u = exigirUsuario(req);
  const data = await service.obtenerResumenIngresosOwner(u);
  return responseSuccess(res, "Resumen de ingresos y custodia escrow", data, 200);
});

export const listarLiquidacionesAdmin = ejecutar(async (req, res) => {
  const u = exigirUsuario(req);
  const data = await service.obtenerLiquidacionesAdmin(u);
  return responseSuccess(res, " Libro contable y cola de liquidaciones obtenida", data, 200);
});

export const liquidarPago = ejecutar(async (req, res) => {
  const u = exigirUsuario(req);
  const data = await service.liquidarPagoPropietario(
    u,
    String(req.params.paymentId ?? ""),
    (req.body ?? {}) as Record<string, unknown>
  );
  return responseSuccess(
    res,
    "Fondos de escrow liberados y dispersión registrada al propietario",
    data,
    200
  );
});
