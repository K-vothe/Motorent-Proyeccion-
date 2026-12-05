/**
 * UTILIDADES PURAS DEL CICLO DE VIDA DE RENTAS (FASE 9)
 *
 * Centraliza etiquetas, cálculo de avance del stepper (1 a 5) y validaciones
 * de formularios de actas e incidentes para mantener los componentes limpios
 * y fáciles de probar.
 */

export type EstadoRenta =
  | "PENDING"
  | "PAID"
  | "ACTIVE"
  | "COMPLETED"
  | "CANCELLED"
  | "INCIDENT";

export type TipoIncidente = "ACCIDENT" | "THEFT" | "DISAPPEARANCE";

export type MetodoPago = "PSE" | "NEQUI" | "DAVIPLATA" | "TARJETA" | "EFECTIVO";

export type MetodoCheckoutWompi = "PSE" | "NEQUI" | "CARD" | "BANCOLOMBIA_TRANSFER";

export type EscrowStatus =
  | "NONE"
  | "HELD_IN_ESCROW"
  | "READY_FOR_PAYOUT"
  | "RELEASED_TO_OWNER"
  | "REFUNDED_ON_CANCEL"
  | "FROZEN_INCIDENT";

export const METODOS_CHECKOUT_WOMPI: { valor: MetodoCheckoutWompi; etiqueta: string }[] = [
  { valor: "PSE", etiqueta: "PSE · Débito bancario (todos los bancos)" },
  { valor: "NEQUI", etiqueta: "Nequi · Aprobación en app" },
  { valor: "CARD", etiqueta: "Tarjeta crédito o débito (Visa / Mastercard)" },
  { valor: "BANCOLOMBIA_TRANSFER", etiqueta: "Botón Bancolombia" },
];

export const ETIQUETAS_ESCROW: Record<
  EscrowStatus,
  { texto: string; clase: string }
> = {
  NONE: { texto: "Sin fondos retenidos", clase: "escrow-none" },
  HELD_IN_ESCROW: { texto: "En custodia Escrow MotoRent", clase: "escrow-held" },
  READY_FOR_PAYOUT: { texto: "Listo para dispersar (85% dueño)", clase: "escrow-ready" },
  RELEASED_TO_OWNER: { texto: "Dispersado al propietario", clase: "escrow-released" },
  REFUNDED_ON_CANCEL: { texto: "Reembolsado por cancelación", clase: "escrow-refunded" },
  FROZEN_INCIDENT: { texto: "Retenido por incidente", clase: "escrow-frozen" },
};

export const METODOS_PAGO: { valor: MetodoPago; etiqueta: string }[] = [
  { valor: "PSE", etiqueta: "PSE (Transferencia bancaria)" },
  { valor: "NEQUI", etiqueta: "Nequi" },
  { valor: "DAVIPLATA", etiqueta: "Daviplata" },
  { valor: "TARJETA", etiqueta: "Tarjeta débito / crédito" },
  { valor: "EFECTIVO", etiqueta: "Efectivo contra entrega" },
];

export const ETIQUETAS_ESTADO_RENTA: Record<
  EstadoRenta,
  { texto: string; clase: string }
> = {
  PENDING: { texto: "Pendiente", clase: "status-pending" },
  PAID: { texto: "Pagada · Por entregar", clase: "status-paid" },
  ACTIVE: { texto: "En curso", clase: "status-active" },
  COMPLETED: { texto: "Completada", clase: "status-completed" },
  CANCELLED: { texto: "Cancelada", clase: "status-cancelled" },
  INCIDENT: { texto: "Incidente reportado", clase: "status-incident" },
};

export const ETIQUETAS_INCIDENTE: Record<TipoIncidente, string> = {
  ACCIDENT: "Accidente de tránsito o caída",
  THEFT: "Hurto de la motocicleta",
  DISAPPEARANCE: "Desaparición / no devolución",
};

export const PASOS_CICLO_RENTA = [
  "Solicitud",
  "Aprobación",
  "Contrato",
  "Pago",
  "Entrega",
  "Devolución",
] as const;

/**
 * Devuelve el número de paso completado (1 a 6) dentro del flujo normal de renta.
 * Retorna 0 si la renta fue cancelada o presenta incidente.
 */
export function calcularPasoCicloRenta(renta: {
  status: EstadoRenta;
  ownerApprovedAt?: string | null;
  contract?: { accepted?: boolean } | null;
  tienePickup?: boolean;
  tieneReturn?: boolean;
}): number {
  if (renta.status === "CANCELLED" || renta.status === "INCIDENT") return 0;
  if (renta.status === "COMPLETED" || renta.tieneReturn) return 6;
  if (renta.status === "ACTIVE" || renta.tienePickup) return 5;
  if (renta.status === "PAID") return 4;
  if (renta.contract?.accepted) return 3;
  if (renta.ownerApprovedAt) return 2;
  return 1;
}

/** Valida los datos del formulario de acta de entrega (PICKUP) o devolución (RETURN). */
export function validarFormularioActa(
  mileageRaw: string | number,
  kmMinimo: number,
  fuelLevelRaw: string | number
): string | null {
  const mileage = Number(mileageRaw);
  const fuelLevel = Number(fuelLevelRaw);

  if (!Number.isFinite(mileage) || !Number.isInteger(mileage) || mileage < 0) {
    return "Ingresa un kilometraje válido (número entero positivo).";
  }
  if (mileage < kmMinimo) {
    return `El kilometraje (${mileage} km) no puede ser menor al anterior (${kmMinimo} km).`;
  }
  if (!Number.isFinite(fuelLevel) || fuelLevel < 0 || fuelLevel > 100) {
    return "El nivel de combustible debe estar entre 0% y 100%.";
  }
  return null;
}

/** Valida el reporte de un incidente de seguridad. */
export function validarFormularioIncidente(
  tipo: string,
  notas: string
): string | null {
  if (tipo !== "ACCIDENT" && tipo !== "THEFT" && tipo !== "DISAPPEARANCE") {
    return "Selecciona el tipo de incidente ocurrido.";
  }
  if (notas.trim().length < 10) {
    return "Describe lo ocurrido con al menos 10 caracteres para el registro de soporte.";
  }
  return null;
}
