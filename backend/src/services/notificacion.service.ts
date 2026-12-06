import { prisma } from "../config/prisma.js";
import { obtenerCalificacionesPendientes } from "./resena.service.js";

export interface NotificacionReal {
  id: string;
  titulo: string;
  mensaje: string;
  tiempo: string;
  ruta: string;
}

function formatearTiempoRelativo(fecha: Date, ahora: Date): string {
  const diffMs = Math.max(0, ahora.getTime() - fecha.getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Ahora";
  if (mins < 60) return `Hace ${mins} min`;
  const horas = Math.floor(mins / 60);
  if (horas < 24) return `Hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  return dias === 1 ? "Ayer" : `Hace ${dias} días`;
}

export async function listarNotificacionesUsuario(
  userId: string,
  role: string
): Promise<NotificacionReal[]> {
  const ahora = new Date();
  const rol = role.toUpperCase();
  const items: NotificacionReal[] = [];

  // 1. Rentas activas/pendientes del usuario (como arrendatario o propietario)
  const rentas = await prisma.rental.findMany({
    where: {
      status: { in: ["PENDING", "PAID", "ACTIVE"] },
      OR: [
        { renter: { idUser: userId } },
        { moto: { owner: { idUser: userId } } },
      ],
    },
    orderBy: { updatedAt: "desc" },
    take: 12,
    include: {
      renter: { select: { idUser: true, user: { select: { fullName: true } } } },
      moto: {
        select: {
          brand: true,
          model: true,
          owner: { select: { idUser: true } },
        },
      },
      contract: { select: { accepted: true } },
    },
  });

  for (const r of rentas) {
    const motoNombre = `${r.moto.brand} ${r.moto.model}`;
    const esOwner = r.moto.owner?.idUser === userId;
    const esRenter = r.renter.idUser === userId;
    const tiempo = formatearTiempoRelativo(r.updatedAt, ahora);

    if (esOwner && r.status === "PENDING" && !r.ownerApprovedAt) {
      items.push({
        id: `req-owner-${r.id}`,
        titulo: "Nueva solicitud de renta",
        mensaje: `${r.renter.user.fullName} solicitó tu ${motoNombre}. Aprueba o rechaza en Mis Rentas.`,
        tiempo,
        ruta: "/rentas",
      });
    } else if (esOwner && r.status === "PAID") {
      items.push({
        id: `pickup-owner-${r.id}`,
        titulo: "Pago confirmado · Lista para entrega",
        mensaje: `Coordina con ${r.renter.user.fullName} y registra el acta PICKUP de tu ${motoNombre}.`,
        tiempo,
        ruta: "/rentas",
      });
    } else if (esOwner && r.status === "ACTIVE") {
      items.push({
        id: `return-owner-${r.id}`,
        titulo: "Renta en curso",
        mensaje: `Tu ${motoNombre} está en ruta. Al recibirla, registra el acta de devolución.`,
        tiempo,
        ruta: "/rentas",
      });
    }

    if (esRenter && r.status === "PENDING" && r.ownerApprovedAt && !r.contract?.accepted) {
      items.push({
        id: `approved-renter-${r.id}`,
        titulo: "Solicitud aprobada por el propietario",
        mensaje: `Ya puedes coordinar por WhatsApp, firmar el contrato y pagar tu ${motoNombre}.`,
        tiempo,
        ruta: "/rentas",
      });
    } else if (esRenter && r.status === "PENDING" && r.contract?.accepted) {
      items.push({
        id: `pay-renter-${r.id}`,
        titulo: "Contrato firmado · Falta pago",
        mensaje: `Completa el pago en Wompi para confirmar tu reserva de ${motoNombre}.`,
        tiempo,
        ruta: "/rentas",
      });
    }
  }

  // 2. Reseñas obligatorias pendientes
  const pendientesResena = await obtenerCalificacionesPendientes(userId);
  if (pendientesResena.tienePendientes) {
    items.push({
      id: `reviews-pending-${pendientesResena.cantidad}`,
      titulo: "Calificación obligatoria pendiente",
      mensaje: `Tienes ${pendientesResena.cantidad} renta(s) completada(s) por calificar antes de nuevas operaciones.`,
      tiempo: "Pendiente",
      ruta: "/rentas",
    });
  }

  // 3. Cola administrativa para ADMIN
  if (rol === "ADMIN") {
    const [rentersPend, ownersPend, motosPend, pagosPend] = await Promise.all([
      prisma.renter.count({ where: { estadoVerificacion: "PENDING" } }),
      prisma.owner.count({ where: { estadoVerificacion: "PENDING" } }),
      prisma.moto.count({ where: { status: "PENDING_APPROVAL" } }),
      prisma.payment.count({ where: { escrowStatus: "READY_FOR_PAYOUT" } }),
    ]);

    const totalKyc = rentersPend + ownersPend;
    if (totalKyc > 0) {
      items.push({
        id: `admin-kyc-${totalKyc}`,
        titulo: "Verificaciones KYC por revisar",
        mensaje: `Hay ${totalKyc} solicitud(es) de verificación esperando aprobación.`,
        tiempo: "Cola Admin",
        ruta: "/dashboard",
      });
    }
    if (motosPend > 0) {
      items.push({
        id: `admin-motos-${motosPend}`,
        titulo: "Motos pendientes de aprobación",
        mensaje: `Hay ${motosPend} motocicleta(s) nueva(s) esperando revisión para salir al catálogo.`,
        tiempo: "Cola Admin",
        ruta: "/dashboard",
      });
    }
    if (pagosPend > 0) {
      items.push({
        id: `admin-payouts-${pagosPend}`,
        titulo: "Liquidaciones 85 % listas",
        mensaje: `Hay ${pagosPend} pago(s) listo(s) para dispersar al propietario.`,
        tiempo: "Escrow",
        ruta: "/rentas",
      });
    }
  }

  return items;
}
