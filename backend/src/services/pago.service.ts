import crypto from "node:crypto";
import * as repo from "../repositories/pago.repository.js";
import { AppError } from "../utils/handler.util.js";

/**
 * SERVICIO CRIPTOGRÁFICO DE PAGOS, ESCROW Y WEBHOOKS (WOMPI COLOMBIA · PCI-DSS SAQ-A)
 *
 * Estándares internacionales implementados:
 * 1. PCI-DSS v4.0 SAQ-A: cero recepción/almacenamiento de PAN o CVV; montos y moneda
 *    firmados en servidor con SHA-256 (`signature:integrity`).
 * 2. OWASP API Security Top 10:
 *    - Monto calculado exclusivamente desde BD (`amountInCents`), nunca desde el cliente.
 *    - Comparación criptográfica en tiempo constante (`crypto.timingSafeEqual`) del checksum.
 *    - Ventana anti-replay por `timestamp` + registro único `PaymentWebhookEvent.eventId`.
 *    - Mitigación de Prototype Pollution al navegar `signature.properties`.
 *    - Soporte de `Idempotency-Key` en creación de checkout.
 * 3. Modelo Marketplace Escrow (15% MotoRent / 85% Propietario):
 *    - `HELD_IN_ESCROW` al aprobar pago -> `READY_FOR_PAYOUT` al devolver la moto ->
 *      `RELEASED_TO_OWNER` al liquidar transferencia bancaria.
 */

export interface RequesterPago {
  id: string;
  role: string;
}

export interface ConfigPasarelaWompi {
  env: "sandbox" | "production";
  nodeEnv: string;
  publicKey: string;
  integritySecret: string;
  eventsSecret: string;
  checkoutBaseUrl: string;
  frontendUrl: string;
}

export interface DependenciasPago {
  repo: typeof repo;
  obtenerConfig: () => ConfigPasarelaWompi;
  ahora: () => Date;
}

const PROPIEDADES_PROHIBIDAS = new Set(["__proto__", "constructor", "prototype"]);
const MAX_DESFASE_PASADO_SEG = 15 * 60; // 15 minutos
const MAX_DESFASE_FUTURO_SEG = 5 * 60; // 5 minutos
const METODOS_CHECKOUT_PERMITIDOS = ["PSE", "CARD", "NEQUI", "BANCOLOMBIA_TRANSFER"] as const;

export function leerConfigPasarelaDesdeEnv(): ConfigPasarelaWompi {
  const nodeEnv = (process.env.NODE_ENV || "development").toLowerCase();
  const envRaw = (process.env.WOMPI_ENV || "sandbox").toLowerCase();
  const env: "sandbox" | "production" = envRaw === "production" ? "production" : "sandbox";

  const publicKey = process.env.WOMPI_PUBLIC_KEY?.trim() || "pub_test_MotoRentSandboxKey2026";
  const integritySecret =
    process.env.WOMPI_INTEGRITY_SECRET?.trim() ||
    "test_integrity_motorent_sandbox_secret_2026_sha256";
  const eventsSecret =
    process.env.WOMPI_EVENTS_SECRET?.trim() ||
    "test_events_motorent_sandbox_webhook_secret_2026";
  const checkoutBaseUrl =
    process.env.WOMPI_CHECKOUT_URL?.trim() || "https://checkout.wompi.co/p/";
  const frontendUrl = process.env.FRONTEND_URL?.trim() || "http://localhost:5173";

  if (nodeEnv === "production" || env === "production") {
    if (
      !process.env.WOMPI_PUBLIC_KEY ||
      !process.env.WOMPI_INTEGRITY_SECRET ||
      !process.env.WOMPI_EVENTS_SECRET ||
      publicKey.startsWith("pub_test_") ||
      integritySecret.startsWith("test_") ||
      eventsSecret.startsWith("test_")
    ) {
      throw new AppError(
        "Configuración de pasarela insegura para producción: define llaves productivas de Wompi",
        500
      );
    }
  }

  return {
    env,
    nodeEnv,
    publicKey,
    integritySecret,
    eventsSecret,
    checkoutBaseUrl,
    frontendUrl,
  };
}

const dependenciasPorDefecto: DependenciasPago = {
  repo,
  obtenerConfig: leerConfigPasarelaDesdeEnv,
  ahora: () => new Date(),
};

// ============================================================================
// PRIMITIVAS CRIPTOGRÁFICAS PURAS (WOMPI SHA-256 + TIMING-SAFE EQUAL)
// ============================================================================

/**
 * Firma de integridad oficial de Wompi Checkout:
 * SHA256(reference + amountInCents + currency + integritySecret)
 */
export function generarFirmaIntegridadWompi(
  reference: string,
  amountInCents: number,
  currency: string,
  integritySecret: string
): string {
  if (!reference || !Number.isInteger(amountInCents) || amountInCents <= 0 || !currency) {
    throw new AppError("Parámetros inválidos para firma de integridad", 400);
  }
  const cadena = `${reference}${amountInCents}${currency}${integritySecret}`;
  return crypto.createHash("sha256").update(cadena, "utf8").digest("hex");
}

/** Extrae un valor anidado de `data` bloqueando rutas de Prototype Pollution. */
export function extraerPropiedadSegura(data: unknown, ruta: string): string {
  if (!ruta || typeof ruta !== "string") {
    throw new AppError("Propiedad de firma de webhook inválida", 400);
  }
  const segmentos = ruta.split(".");
  let actual: unknown = data;
  for (const seg of segmentos) {
    if (!seg || PROPIEDADES_PROHIBIDAS.has(seg)) {
      throw new AppError("Ruta de propiedad prohibida en firma de webhook", 400);
    }
    if (actual === null || typeof actual !== "object" || !(seg in actual)) {
      throw new AppError(`Campo requerido '${ruta}' ausente en payload de webhook`, 400);
    }
    actual = (actual as Record<string, unknown>)[seg];
  }
  if (actual === null || actual === undefined || typeof actual === "object") {
    throw new AppError(`Valor escalar inválido en '${ruta}'`, 400);
  }
  return String(actual);
}

/**
 * Checksum oficial de eventos Webhook de Wompi:
 * SHA256(valores(signature.properties) + timestamp + eventsSecret)
 */
export function calcularChecksumWebhookWompi(
  data: unknown,
  properties: string[],
  timestamp: number,
  eventsSecret: string
): string {
  if (!Array.isArray(properties) || properties.length === 0) {
    throw new AppError("signature.properties debe contener al menos una propiedad", 400);
  }
  if (!Number.isInteger(timestamp) || timestamp <= 0) {
    throw new AppError("timestamp de webhook inválido", 400);
  }

  let concatenado = "";
  for (const prop of properties) {
    concatenado += extraerPropiedadSegura(data, prop);
  }
  concatenado += String(timestamp);
  concatenado += eventsSecret;

  return crypto.createHash("sha256").update(concatenado, "utf8").digest("hex");
}

/** Comparación en tiempo constante para evitar ataques laterales de temporización. */
export function verificarChecksumTiempoConstante(
  calculadoHex: string,
  recibidoHex: string
): boolean {
  const limpioCalc = calculadoHex.trim().toLowerCase();
  const limpioRec = recibidoHex.trim().toLowerCase();

  if (!/^[a-f0-9]{64}$/.test(limpioCalc) || !/^[a-f0-9]{64}$/.test(limpioRec)) {
    return false;
  }

  const bufA = Buffer.from(limpioCalc, "hex");
  const bufB = Buffer.from(limpioRec, "hex");
  if (bufA.length !== bufB.length) return false;

  return crypto.timingSafeEqual(bufA, bufB);
}

/** Valida que el evento webhook esté dentro de la ventana temporal anti-replay. */
export function validarVentanaTimestampWebhook(
  timestampSegundos: number,
  ahoraMs: number
): void {
  if (!Number.isInteger(timestampSegundos) || timestampSegundos <= 0) {
    throw new AppError("Timestamp de evento inválido", 400);
  }
  const ahoraSeg = Math.floor(ahoraMs / 1000);
  const edadSeg = ahoraSeg - timestampSegundos;

  if (edadSeg > MAX_DESFASE_PASADO_SEG) {
    throw new AppError("Evento webhook expirado (fuera de ventana anti-replay)", 401);
  }
  if (edadSeg < -MAX_DESFASE_FUTURO_SEG) {
    throw new AppError("Timestamp de evento en el futuro no permitido", 401);
  }
}

function normalizarIdempotencyKey(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.trim() === "") return null;
  const limpia = raw.trim();
  if (!/^[A-Za-z0-9_.:-]{8,128}$/.test(limpia)) {
    throw new AppError(
      "Idempotency-Key inválida: usa entre 8 y 128 caracteres alfanuméricos o guiones",
      400
    );
  }
  return limpia;
}

function construirUrlCheckoutWompi(params: {
  baseUrl: string;
  publicKey: string;
  currency: string;
  amountInCents: number;
  reference: string;
  integritySignature: string;
  redirectUrl: string;
  customerEmail?: string;
  customerName?: string;
}): string {
  const url = new URL(params.baseUrl);
  url.searchParams.set("public-key", params.publicKey);
  url.searchParams.set("currency", params.currency);
  url.searchParams.set("amount-in-cents", String(params.amountInCents));
  url.searchParams.set("reference", params.reference);
  url.searchParams.set("signature:integrity", params.integritySignature);
  url.searchParams.set("redirect-url", params.redirectUrl);
  if (params.customerEmail) {
    url.searchParams.set("customer-data:email", params.customerEmail);
  }
  if (params.customerName) {
    url.searchParams.set("customer-data:full-name", params.customerName);
  }
  return url.toString();
}

// ============================================================================
// CASOS DE USO TRANSACCIONALES
// ============================================================================

export async function crearSesionCheckoutWompi(
  requester: RequesterPago,
  body: Record<string, unknown>,
  idempotencyHeader?: string,
  deps: DependenciasPago = dependenciasPorDefecto
) {
  const cfg = deps.obtenerConfig();
  const rentalId = typeof body?.rentalId === "string" ? body.rentalId.trim() : "";
  if (!rentalId) {
    throw new AppError("El identificador de la renta (rentalId) es obligatorio", 400);
  }

  const metodoPreferidoRaw =
    typeof body?.preferredMethod === "string"
      ? body.preferredMethod.trim().toUpperCase()
      : "PSE";
  const metodoPreferido = (METODOS_CHECKOUT_PERMITIDOS as readonly string[]).includes(
    metodoPreferidoRaw
  )
    ? metodoPreferidoRaw
    : "PSE";

  const idempotencyKey = normalizarIdempotencyKey(idempotencyHeader ?? body?.idempotencyKey);

  const renta = await deps.repo.buscarRentaParaPago(rentalId);
  if (!renta) throw new AppError("Renta no encontrada", 404);
  if (renta.renter.idUser !== requester.id && requester.role !== "ADMIN") {
    throw new AppError("Solo el titular de la reserva puede iniciar el pago", 403);
  }
  if (renta.status !== "PENDING") {
    throw new AppError("Esta renta ya fue pagada o no se encuentra pendiente de pago", 409);
  }
  if (!renta.contract || !renta.contract.accepted) {
    throw new AppError("Debes firmar el contrato digital antes de iniciar el pago", 400);
  }
  if (renta.payment?.status === "APPROVED") {
    throw new AppError("Esta renta ya cuenta con un pago aprobado", 409);
  }

  const redirectUrl = `${cfg.frontendUrl.replace(/\/$/, "")}/rentas`;

  // Idempotencia estricta: si ya existe un intento PENDING con la misma llave para esta renta, se reutiliza
  if (idempotencyKey) {
    const previo = await deps.repo.buscarPagoPorIdempotencia(idempotencyKey);
    if (previo) {
      if (previo.rentalId !== rentalId) {
        throw new AppError("La llave Idempotency-Key ya fue utilizada en otra operación", 409);
      }
      if (previo.status === "PENDING" && previo.integritySignature) {
        return {
          idempotentReplay: true,
          paymentId: previo.id,
          rentalId,
          reference: previo.reference,
          currency: previo.currency,
          amount: Number(previo.amount),
          amountInCents: previo.amountInCents,
          platformFeeAmount: Number(previo.platformFeeAmount),
          ownerNetAmount: Number(previo.ownerNetAmount),
          publicKey: cfg.publicKey,
          integritySignature: previo.integritySignature,
          checkoutUrl: construirUrlCheckoutWompi({
            baseUrl: cfg.checkoutBaseUrl,
            publicKey: cfg.publicKey,
            currency: previo.currency,
            amountInCents: previo.amountInCents,
            reference: previo.reference,
            integritySignature: previo.integritySignature,
            redirectUrl,
            customerEmail: renta.renter.user.email,
            customerName: renta.renter.user.fullName,
          }),
          environment: cfg.env,
          sandboxAvailable: cfg.env === "sandbox" && cfg.nodeEnv !== "production",
        };
      }
    }
  }

  const amount = Number(renta.total);
  const amountInCents = Math.round(amount * 100);
  const platformFeeAmount = Number(renta.platformFee);
  const ownerNetAmount = Number(renta.ownerEarnings);
  const currency = "COP";

  const hoyCompacto = deps.ahora().toISOString().slice(0, 10).replace(/-/g, "");
  const sufijo = crypto.randomBytes(6).toString("hex").toUpperCase();
  const reference = `MRPAY-${hoyCompacto}-${sufijo}`;

  const integritySignature = generarFirmaIntegridadWompi(
    reference,
    amountInCents,
    currency,
    cfg.integritySecret
  );

  const pago = await deps.repo.guardarIntentoCheckout({
    rentalId,
    amount,
    amountInCents,
    currency,
    provider: "WOMPI",
    method: metodoPreferido,
    reference,
    idempotencyKey,
    integritySignature,
    platformFeeAmount,
    ownerNetAmount,
  });

  return {
    idempotentReplay: false,
    paymentId: pago.id,
    rentalId,
    reference: pago.reference,
    currency,
    amount,
    amountInCents,
    platformFeeAmount,
    ownerNetAmount,
    publicKey: cfg.publicKey,
    integritySignature,
    checkoutUrl: construirUrlCheckoutWompi({
      baseUrl: cfg.checkoutBaseUrl,
      publicKey: cfg.publicKey,
      currency,
      amountInCents,
      reference: pago.reference,
      integritySignature,
      redirectUrl,
      customerEmail: renta.renter.user.email,
      customerName: renta.renter.user.fullName,
    }),
    environment: cfg.env,
    sandboxAvailable: cfg.env === "sandbox" && cfg.nodeEnv !== "production",
  };
}

export async function procesarWebhookWompi(
  payload: Record<string, unknown>,
  headers: Record<string, string | string[] | undefined>,
  deps: DependenciasPago = dependenciasPorDefecto
) {
  const cfg = deps.obtenerConfig();

  const eventType = typeof payload?.event === "string" ? payload.event.trim() : "";
  const timestamp = Number(payload?.timestamp);
  const signatureObj =
    payload?.signature && typeof payload.signature === "object"
      ? (payload.signature as { properties?: unknown; checksum?: unknown })
      : null;

  if (!eventType || !signatureObj || !Array.isArray(signatureObj.properties)) {
    throw new AppError("Estructura de webhook inválida", 400);
  }

  validarVentanaTimestampWebhook(timestamp, deps.ahora().getTime());

  const headerChecksumRaw = headers["x-event-checksum"];
  const headerChecksum = Array.isArray(headerChecksumRaw)
    ? headerChecksumRaw[0]
    : headerChecksumRaw;
  const recibidoChecksum = String(headerChecksum ?? signatureObj.checksum ?? "");

  const calculadoChecksum = calcularChecksumWebhookWompi(
    payload.data,
    signatureObj.properties.map(String),
    timestamp,
    cfg.eventsSecret
  );

  if (!verificarChecksumTiempoConstante(calculadoChecksum, recibidoChecksum)) {
    throw new AppError("Firma criptográfica de webhook inválida", 401);
  }

  if (eventType !== "transaction.updated") {
    return { ignored: true, reason: `Evento ${eventType} no requiere acción` };
  }

  const txData = (payload.data as { transaction?: Record<string, unknown> } | undefined)
    ?.transaction;
  if (!txData || typeof txData !== "object") {
    throw new AppError("Payload sin objeto data.transaction", 400);
  }

  const transactionId = String(txData.id ?? "").trim();
  const reference = String(txData.reference ?? "").trim();
  const statusRaw = String(txData.status ?? "").trim().toUpperCase();
  const amountInCents = Number(txData.amount_in_cents);
  const currency = String(txData.currency ?? "").trim().toUpperCase();
  const paymentMethodType = String(txData.payment_method_type ?? "WOMPI").trim().toUpperCase();
  const statusMessage =
    typeof txData.status_message === "string" ? txData.status_message.slice(0, 250) : null;

  if (!transactionId || !reference) {
    throw new AppError("Transacción sin id o referencia", 400);
  }

  // Idempotencia de eventos: combinación única por transacción + estado reportado
  const eventId =
    typeof payload.id === "string" && payload.id.trim().length > 0
      ? payload.id.trim()
      : `${transactionId}:${statusRaw}:${timestamp}`;

  if (await deps.repo.existeEventoWebhook(eventId)) {
    return { duplicate: true, eventId, reference, status: statusRaw };
  }

  const pagoExistente = await deps.repo.buscarPagoPorReferencia(reference);
  if (!pagoExistente) {
    throw new AppError("Referencia de pago desconocida", 404);
  }

  // Si ya estaba aprobado, registramos idempotencia sin re-mutar la renta
  if (pagoExistente.status === "APPROVED") {
    return {
      duplicate: true,
      alreadyApproved: true,
      reference,
      status: "APPROVED",
    };
  }

  // Verificación anti-manipulación de monto y moneda (OWASP API6)
  let estadoAplicar: "APPROVED" | "DECLINED" | "VOIDED" | "ERROR" | "TAMPERED";
  let motivoFallo: string | null = statusMessage;

  if (currency !== pagoExistente.currency || amountInCents !== pagoExistente.amountInCents) {
    estadoAplicar = "TAMPERED";
    motivoFallo = `Discrepancia de monto/moneda detectada (${amountInCents} ${currency} vs esperado ${pagoExistente.amountInCents} ${pagoExistente.currency})`;
  } else if (statusRaw === "APPROVED") {
    estadoAplicar = "APPROVED";
    motivoFallo = null;
  } else if (statusRaw === "DECLINED" || statusRaw === "VOIDED" || statusRaw === "ERROR") {
    estadoAplicar = statusRaw;
    motivoFallo = motivoFallo || `Transacción ${statusRaw} reportada por la pasarela`;
  } else {
    return { ignored: true, reference, status: statusRaw };
  }

  const rawPayload = JSON.stringify(payload).slice(0, 8000);

  const actualizado = await deps.repo.aplicarResultadoWebhook({
    evento: {
      eventId,
      provider: "WOMPI",
      eventType,
      reference,
      transactionId,
      status: estadoAplicar,
      checksum: calculadoChecksum,
      timestamp,
      rawPayload,
    },
    paymentId: pagoExistente.id,
    rentalId: pagoExistente.rental.id,
    motoId: pagoExistente.rental.motoId,
    nuevoEstadoPago: estadoAplicar,
    metodoPago: paymentMethodType,
    externalTransactionId: transactionId,
    failureReason: motivoFallo,
    paidAt: estadoAplicar === "APPROVED" ? deps.ahora() : null,
  });

  if (estadoAplicar === "TAMPERED") {
    throw new AppError(motivoFallo ?? "Integridad de monto vulnerada", 422);
  }

  return {
    duplicate: false,
    reference,
    paymentStatus: actualizado.status,
    escrowStatus: actualizado.escrowStatus,
    transactionId,
  };
}

/**
 * Simulador de confirmación Sandbox de Wompi (DESHABILITADO EN PRODUCCIÓN).
 * Construye un evento `transaction.updated` firmado con SHA-256 real y lo pasa
 * por `procesarWebhookWompi` para ejercitar el pipeline criptográfico completo.
 */
export async function simularConfirmacionSandboxWompi(
  requester: RequesterPago,
  rentalId: string,
  body: Record<string, unknown>,
  deps: DependenciasPago = dependenciasPorDefecto
) {
  const cfg = deps.obtenerConfig();
  if (cfg.env === "production" || cfg.nodeEnv === "production") {
    throw new AppError("El simulador Sandbox está deshabilitado en producción", 403);
  }

  const renta = await deps.repo.buscarRentaParaPago(rentalId);
  if (!renta) throw new AppError("Renta no encontrada", 404);
  if (renta.renter.idUser !== requester.id && requester.role !== "ADMIN") {
    throw new AppError("Solo el titular de la reserva o un ADMIN puede confirmar en Sandbox", 403);
  }

  // Si aún no había checkout iniciado, lo generamos automáticamente antes de simular el webhook
  let reference = renta.payment?.reference;
  let amountInCents = renta.payment?.amountInCents ?? 0;
  let metodo =
    typeof body?.method === "string" && body.method.trim()
      ? body.method.trim().toUpperCase()
      : renta.payment?.method || "PSE";

  if (!renta.payment || renta.payment.status !== "PENDING" || !reference || amountInCents <= 0) {
    const checkout = await crearSesionCheckoutWompi(
      requester,
      { rentalId, preferredMethod: metodo },
      undefined,
      deps
    );
    reference = checkout.reference;
    amountInCents = checkout.amountInCents;
  }

  const resultadoDeseadoRaw = String(body?.outcome ?? "APPROVED").trim().toUpperCase();
  const outcome = resultadoDeseadoRaw === "DECLINED" ? "DECLINED" : "APPROVED";

  const timestamp = Math.floor(deps.ahora().getTime() / 1000);
  const transactionId = `wompi_sbx_${crypto.randomBytes(6).toString("hex")}`;
  const eventId = `evt_sbx_${crypto.randomBytes(8).toString("hex")}`;

  const data = {
    transaction: {
      id: transactionId,
      amount_in_cents: amountInCents,
      reference,
      currency: "COP",
      payment_method_type: metodo,
      status: outcome,
      status_message:
        outcome === "APPROVED"
          ? "Transacción aprobada en Wompi Sandbox"
          : "Fondos insuficientes / Rechazo simulado en Sandbox",
    },
  };

  const properties = [
    "transaction.id",
    "transaction.status",
    "transaction.amount_in_cents",
  ];
  const checksum = calcularChecksumWebhookWompi(data, properties, timestamp, cfg.eventsSecret);

  const eventoFirmado = {
    id: eventId,
    event: "transaction.updated",
    data,
    environment: "test",
    signature: {
      properties,
      checksum,
    },
    timestamp,
  };

  return procesarWebhookWompi(
    eventoFirmado,
    { "x-event-checksum": checksum },
    deps
  );
}

export async function liquidarPagoPropietario(
  requester: RequesterPago,
  paymentId: string,
  body: Record<string, unknown>,
  deps: DependenciasPago = dependenciasPorDefecto
) {
  if (requester.role !== "ADMIN") {
    throw new AppError("Solo un administrador puede liberar fondos de escrow al propietario", 403);
  }

  const pago = await deps.repo.buscarPagoPorId(paymentId);
  if (!pago) throw new AppError("Registro de pago no encontrado", 404);
  if (pago.status !== "APPROVED") {
    throw new AppError("Solo se pueden liquidar pagos aprobados", 409);
  }
  if (pago.escrowStatus === "RELEASED_TO_OWNER") {
    throw new AppError("Este pago ya fue dispersado al propietario", 409);
  }
  if (pago.escrowStatus !== "READY_FOR_PAYOUT" || pago.rental.status !== "COMPLETED") {
    throw new AppError(
      "Los fondos siguen protegidos en escrow hasta que se registre el acta de devolución (RETURN)",
      409
    );
  }

  const refManual =
    typeof body?.payoutReference === "string" ? body.payoutReference.trim().slice(0, 80) : "";
  const hoy = deps.ahora().toISOString().slice(0, 10).replace(/-/g, "");
  const payoutReference =
    refManual || `PAYOUT-${hoy}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

  const actualizado = await deps.repo.liquidarEscrowEnBd(
    paymentId,
    requester.id,
    payoutReference,
    deps.ahora()
  );

  return {
    id: actualizado.id,
    escrowStatus: actualizado.escrowStatus,
    payoutReference: actualizado.payoutReference,
    releasedAt: actualizado.releasedAt,
    ownerNetAmount: Number(actualizado.ownerNetAmount),
    platformFeeAmount: Number(actualizado.platformFeeAmount),
  };
}

export async function obtenerResumenIngresosOwner(
  requester: RequesterPago,
  deps: DependenciasPago = dependenciasPorDefecto
) {
  const pagos = await deps.repo.listarPagosPropietario(requester.id);

  let retenidoEnEscrow = 0;
  let listoParaDispersar = 0;
  let transferidoACuenta = 0;

  const detalle = pagos.map((p) => {
    const neto = Number(p.ownerNetAmount);
    if (p.escrowStatus === "HELD_IN_ESCROW" || p.escrowStatus === "FROZEN_INCIDENT") {
      retenidoEnEscrow += neto;
    } else if (p.escrowStatus === "READY_FOR_PAYOUT") {
      listoParaDispersar += neto;
    } else if (p.escrowStatus === "RELEASED_TO_OWNER") {
      transferidoACuenta += neto;
    }

    return {
      paymentId: p.id,
      rentalId: p.rental.id,
      reference: p.reference,
      method: p.method,
      grossAmount: Number(p.amount),
      platformFeeAmount: Number(p.platformFeeAmount),
      ownerNetAmount: neto,
      escrowStatus: p.escrowStatus,
      payoutReference: p.payoutReference,
      paidAt: p.paidAt,
      releasedAt: p.releasedAt,
      moto: `${p.rental.moto.brand} ${p.rental.moto.model} (${p.rental.moto.licensePlate})`,
      arrendatario: p.rental.renter.user.fullName,
      rentalStatus: p.rental.status,
    };
  });

  return {
    retenidoEnEscrow,
    listoParaDispersar,
    transferidoACuenta,
    comisionPlataformaPorcentaje: 15,
    participacionPropietarioPorcentaje: 85,
    pagos: detalle,
  };
}

export async function obtenerLiquidacionesAdmin(
  requester: RequesterPago,
  deps: DependenciasPago = dependenciasPorDefecto
) {
  if (requester.role !== "ADMIN") {
    throw new AppError("Acceso exclusivo para administradores", 403);
  }

  const pagos = await deps.repo.listarPagosAdmin();

  let volumenBrutoAprobado = 0;
  let ingresosNetosMotoRent = 0;
  let custodiaActivaEscrow = 0;
  let pendienteLiquidarOwners = 0;
  let totalDispersadoOwners = 0;

  const items = pagos.map((p) => {
    const bruto = Number(p.amount);
    const fee = Number(p.platformFeeAmount);
    const netoOwner = Number(p.ownerNetAmount);

    if (p.status === "APPROVED") {
      volumenBrutoAprobado += bruto;
      ingresosNetosMotoRent += fee;
      if (p.escrowStatus === "HELD_IN_ESCROW" || p.escrowStatus === "FROZEN_INCIDENT") {
        custodiaActivaEscrow += netoOwner;
      } else if (p.escrowStatus === "READY_FOR_PAYOUT") {
        pendienteLiquidarOwners += netoOwner;
      } else if (p.escrowStatus === "RELEASED_TO_OWNER") {
        totalDispersadoOwners += netoOwner;
      }
    }

    return {
      id: p.id,
      rentalId: p.rental.id,
      reference: p.reference,
      provider: p.provider,
      method: p.method,
      status: p.status,
      escrowStatus: p.escrowStatus,
      amount: bruto,
      platformFeeAmount: fee,
      ownerNetAmount: netoOwner,
      payoutReference: p.payoutReference,
      failureReason: p.failureReason,
      paidAt: p.paidAt,
      releasedAt: p.releasedAt,
      rentalStatus: p.rental.status,
      moto: `${p.rental.moto.brand} ${p.rental.moto.model} (${p.rental.moto.licensePlate})`,
      propietario: p.rental.moto.owner?.user.fullName ?? "Flota propia MotoRent",
      arrendatario: p.rental.renter.user.fullName,
    };
  });

  return {
    kpis: {
      volumenBrutoAprobado,
      ingresosNetosMotoRent,
      custodiaActivaEscrow,
      pendienteLiquidarOwners,
      totalDispersadoOwners,
    },
    pagos: items,
  };
}
