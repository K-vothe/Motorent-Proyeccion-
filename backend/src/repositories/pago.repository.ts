import { prisma } from "../config/prisma.js";

/**
 * REPOSITORIO FINANCIERO DE PAGOS, WEBHOOKS E IDEMPOTENCIA (WOMPI + ESCROW)
 *
 * Centraliza todas las lecturas y transacciones ACID sobre `Payment` y
 * `PaymentWebhookEvent` para garantizar integridad financiera y trazabilidad.
 */

export const buscarRentaParaPago = async (rentalId: string) =>
  prisma.rental.findUnique({
    where: { id: rentalId },
    include: {
      renter: {
        select: {
          id: true,
          idUser: true,
          user: { select: { id: true, email: true, fullName: true } },
        },
      },
      moto: {
        select: {
          id: true,
          brand: true,
          model: true,
          licensePlate: true,
          status: true,
          owner: {
            select: {
              id: true,
              idUser: true,
              user: { select: { id: true, fullName: true, email: true } },
            },
          },
        },
      },
      contract: {
        select: {
          id: true,
          contractNumber: true,
          accepted: true,
        },
      },
      payment: true,
    },
  });

export const buscarPagoPorIdempotencia = async (idempotencyKey: string) =>
  prisma.payment.findUnique({
    where: { idempotencyKey },
  });

export const buscarPagoPorReferencia = async (reference: string) =>
  prisma.payment.findUnique({
    where: { reference },
    include: {
      rental: {
        select: {
          id: true,
          motoId: true,
          status: true,
          total: true,
          platformFee: true,
          ownerEarnings: true,
        },
      },
    },
  });

export const buscarPagoPorId = async (paymentId: string) =>
  prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      rental: {
        select: {
          id: true,
          status: true,
          moto: {
            select: {
              brand: true,
              model: true,
              licensePlate: true,
              owner: {
                select: {
                  id: true,
                  idUser: true,
                  user: { select: { fullName: true, email: true } },
                },
              },
            },
          },
        },
      },
    },
  });

export const guardarIntentoCheckout = async (datos: {
  rentalId: string;
  amount: number;
  amountInCents: number;
  currency: string;
  provider: string;
  method: string;
  reference: string;
  idempotencyKey: string | null;
  integritySignature: string;
  platformFeeAmount: number;
  ownerNetAmount: number;
}) =>
  prisma.payment.upsert({
    where: { rentalId: datos.rentalId },
    create: {
      rentalId: datos.rentalId,
      amount: datos.amount,
      amountInCents: datos.amountInCents,
      currency: datos.currency,
      provider: datos.provider,
      method: datos.method,
      reference: datos.reference,
      idempotencyKey: datos.idempotencyKey,
      integritySignature: datos.integritySignature,
      status: "PENDING",
      escrowStatus: "NONE",
      platformFeeAmount: datos.platformFeeAmount,
      ownerNetAmount: datos.ownerNetAmount,
      failureReason: null,
    },
    update: {
      amount: datos.amount,
      amountInCents: datos.amountInCents,
      currency: datos.currency,
      provider: datos.provider,
      method: datos.method,
      reference: datos.reference,
      idempotencyKey: datos.idempotencyKey,
      integritySignature: datos.integritySignature,
      status: "PENDING",
      escrowStatus: "NONE",
      platformFeeAmount: datos.platformFeeAmount,
      ownerNetAmount: datos.ownerNetAmount,
      failureReason: null,
    },
  });

export const existeEventoWebhook = async (eventId: string) => {
  const existente = await prisma.paymentWebhookEvent.findUnique({
    where: { eventId },
    select: { id: true },
  });
  return Boolean(existente);
};

export const aplicarResultadoWebhook = async (params: {
  evento: {
    eventId: string;
    provider: string;
    eventType: string;
    reference: string;
    transactionId: string;
    status: string;
    checksum: string;
    timestamp: number;
    rawPayload: string;
  };
  paymentId: string;
  rentalId: string;
  motoId: string;
  nuevoEstadoPago: "APPROVED" | "DECLINED" | "VOIDED" | "ERROR" | "TAMPERED";
  metodoPago: string;
  externalTransactionId: string;
  failureReason: string | null;
  paidAt: Date | null;
}) =>
  prisma.$transaction(async (tx) => {
    await tx.paymentWebhookEvent.create({
      data: params.evento,
    });

    if (params.nuevoEstadoPago === "APPROVED") {
      const pago = await tx.payment.update({
        where: { id: params.paymentId },
        data: {
          status: "APPROVED",
          escrowStatus: "HELD_IN_ESCROW",
          method: params.metodoPago,
          externalTransactionId: params.externalTransactionId,
          failureReason: null,
          paidAt: params.paidAt ?? new Date(),
        },
      });
      await tx.rental.update({
        where: { id: params.rentalId },
        data: { status: "PAID" },
      });
      await tx.moto.update({
        where: { id: params.motoId },
        data: { status: "RESERVED" },
      });
      return pago;
    }

    return tx.payment.update({
      where: { id: params.paymentId },
      data: {
        status: params.nuevoEstadoPago,
        escrowStatus: "NONE",
        method: params.metodoPago,
        externalTransactionId: params.externalTransactionId,
        failureReason: params.failureReason,
      },
    });
  });

export const liquidarEscrowEnBd = async (
  paymentId: string,
  adminUserId: string,
  payoutReference: string,
  releasedAt: Date
) =>
  prisma.payment.update({
    where: { id: paymentId },
    data: {
      escrowStatus: "RELEASED_TO_OWNER",
      payoutReference,
      releasedAt,
      releasedByUserId: adminUserId,
    },
  });

export const listarPagosPropietario = async (ownerUserId: string) =>
  prisma.payment.findMany({
    where: {
      status: "APPROVED",
      rental: {
        moto: {
          owner: { idUser: ownerUserId },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    include: {
      rental: {
        select: {
          id: true,
          status: true,
          startDate: true,
          endDate: true,
          moto: {
            select: {
              brand: true,
              model: true,
              licensePlate: true,
            },
          },
          renter: {
            select: {
              user: { select: { fullName: true } },
            },
          },
        },
      },
    },
  });

export const listarPagosAdmin = async () =>
  prisma.payment.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      rental: {
        select: {
          id: true,
          status: true,
          startDate: true,
          endDate: true,
          moto: {
            select: {
              brand: true,
              model: true,
              licensePlate: true,
              owner: {
                select: {
                  user: { select: { fullName: true, email: true } },
                },
              },
            },
          },
          renter: {
            select: {
              user: { select: { fullName: true, email: true } },
            },
          },
        },
      },
    },
  });
