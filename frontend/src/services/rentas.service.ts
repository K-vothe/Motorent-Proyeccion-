import { API_URL } from "./motos.service";
import type {
  EscrowStatus,
  EstadoRenta,
  MetodoCheckoutWompi,
  MetodoPago,
  TipoIncidente,
} from "../utils/rentas.utils";

export interface ClausulaApi {
  id: string;
  title: string;
  body: string;
  version: number;
}

export interface ActaHandoverApi {
  id: string;
  type: "PICKUP" | "RETURN";
  mileage: number;
  fuelLevel: number;
  observations: string | null;
  createdAt: string;
  evidences: { id: string; fileUrl: string; description: string | null }[];
}

export interface RentaApi {
  id: string;
  status: EstadoRenta;
  startDate: string;
  endDate: string;
  subtotal: number;
  platformFee: number;
  ownerEarnings: number;
  total: number;
  rolEnRenta: "RENTER" | "OWNER" | "ADMIN";
  yaCalifico: boolean;
  requiereEvaluacion: boolean;
  tienePickup: boolean;
  tieneReturn: boolean;
  incidentType: TipoIncidente | null;
  incidentNotes: string | null;
  incidentAt: string | null;
  moto: {
    id: string;
    brand: string;
    model: string;
    year: number;
    licensePlate: string;
    KM: number;
    dailyRate: number;
    status: string;
  };
  propietario: { id: string; nombre: string; telefono?: string | null } | null;
  arrendatario: { id: string; nombre: string; telefono?: string | null };
  ownerApprovedAt: string | null;
  contract: {
    id: string;
    contractNumber: string;
    status: string;
    accepted: boolean;
    acceptedAt: string | null;
    signedAt: string | null;
    documentHash: string | null;
  } | null;
  payment: {
    id: string;
    amount: number;
    amountInCents?: number;
    currency?: string;
    provider?: string;
    method: string;
    reference: string;
    status: string;
    escrowStatus?: EscrowStatus;
    platformFeeAmount?: number;
    ownerNetAmount?: number;
    payoutReference?: string | null;
    failureReason?: string | null;
    paidAt: string | null;
    releasedAt?: string | null;
  } | null;
  handovers: ActaHandoverApi[];
}

export interface SesionCheckoutWompi {
  idempotentReplay: boolean;
  paymentId: string;
  rentalId: string;
  reference: string;
  currency: string;
  amount: number;
  amountInCents: number;
  platformFeeAmount: number;
  ownerNetAmount: number;
  publicKey: string;
  integritySignature: string;
  checkoutUrl: string;
  environment: "sandbox" | "production";
  sandboxAvailable: boolean;
}

export interface ResumenEscrowOwnerApi {
  retenidoEnEscrow: number;
  listoParaDispersar: number;
  transferidoACuenta: number;
  comisionPlataformaPorcentaje: number;
  participacionPropietarioPorcentaje: number;
}

export interface ResumenLiquidacionesAdminApi {
  kpis: {
    volumenBrutoAprobado: number;
    ingresosNetosMotoRent: number;
    custodiaActivaEscrow: number;
    pendienteLiquidarOwners: number;
    totalDispersadoOwners: number;
  };
}

interface RespuestaApi<T = unknown> {
  ok: boolean;
  mensaje: string;
  data?: T;
}

function headersAuth(): Record<string, string> {
  const token = localStorage.getItem("token");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function solicitarJson<T>(
  ruta: string,
  opciones: RequestInit = {}
): Promise<RespuestaApi<T>> {
  try {
    const res = await fetch(`${API_URL}${ruta}`, {
      ...opciones,
      headers: { ...headersAuth(), ...(opciones.headers as Record<string, string> | undefined) },
    });
    const json = (await res.json()) as {
      status?: string;
      mensaje?: string;
      message?: string;
      data?: T;
    };

    if (!res.ok) {
      return {
        ok: false,
        mensaje: json.mensaje || json.message || "No se pudo completar la operación.",
      };
    }

    return {
      ok: true,
      mensaje: json.mensaje || "Operación completada correctamente.",
      data: json.data,
    };
  } catch {
    return {
      ok: false,
      mensaje: "No fue posible conectar con el servidor. Verifica que el backend esté activo.",
    };
  }
}

export async function obtenerClausulas(): Promise<RespuestaApi<ClausulaApi[]>> {
  return solicitarJson<ClausulaApi[]>("/api/clausulas");
}

export async function obtenerMisRentas(): Promise<RespuestaApi<RentaApi[]>> {
  return solicitarJson<RentaApi[]>("/api/rentas/mias");
}

export async function solicitarRentaApi(
  motoId: string,
  startDate: string,
  endDate: string
): Promise<RespuestaApi<{ id: string }>> {
  return solicitarJson<{ id: string }>("/api/rentas", {
    method: "POST",
    body: JSON.stringify({ motoId, startDate, endDate }),
  });
}

export async function aprobarRentaApi(rentalId: string): Promise<RespuestaApi<{ id: string }>> {
  return solicitarJson(`/api/rentas/${rentalId}/aprobar`, {
    method: "POST",
  });
}

export async function firmarContratoApi(
  rentalId: string,
  accepted: boolean,
  observations?: string
): Promise<RespuestaApi<{ contractNumber: string; documentHash: string }>> {
  return solicitarJson(`/api/rentas/${rentalId}/contrato/firmar`, {
    method: "POST",
    body: JSON.stringify({ accepted, observations }),
  });
}

export async function pagarRentaApi(
  rentalId: string,
  method: MetodoPago
): Promise<RespuestaApi<{ reference: string; status: string }>> {
  return solicitarJson(`/api/rentas/${rentalId}/pago`, {
    method: "POST",
    body: JSON.stringify({ method }),
  });
}

export async function registrarEntregaApi(
  rentalId: string,
  payload: { mileage: number; fuelLevel: number; observations?: string; photos?: string[] }
): Promise<RespuestaApi<ActaHandoverApi>> {
  return solicitarJson(`/api/rentas/${rentalId}/entrega`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function registrarDevolucionApi(
  rentalId: string,
  payload: { mileage: number; fuelLevel: number; observations?: string; photos?: string[] }
): Promise<RespuestaApi<ActaHandoverApi>> {
  return solicitarJson(`/api/rentas/${rentalId}/devolucion`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function cancelarRentaApi(rentalId: string): Promise<RespuestaApi<{ id: string }>> {
  return solicitarJson(`/api/rentas/${rentalId}/cancelar`, {
    method: "POST",
  });
}

export async function reportarIncidenteApi(
  rentalId: string,
  type: TipoIncidente,
  notes: string
): Promise<RespuestaApi<unknown>> {
  return solicitarJson(`/api/rentas/${rentalId}/incidente`, {
    method: "POST",
    body: JSON.stringify({ type, notes }),
  });
}

export async function iniciarCheckoutWompiApi(
  rentalId: string,
  preferredMethod: MetodoCheckoutWompi,
  idempotencyKey?: string
): Promise<RespuestaApi<SesionCheckoutWompi>> {
  const llave =
    idempotencyKey ??
    `idem_${rentalId.slice(0, 12)}_${preferredMethod}_${crypto.randomUUID().slice(0, 12)}`;
  return solicitarJson<SesionCheckoutWompi>("/api/pagos/checkout", {
    method: "POST",
    headers: { "Idempotency-Key": llave },
    body: JSON.stringify({ rentalId, preferredMethod }),
  });
}

export async function confirmarSandboxWompiApi(
  rentalId: string,
  method: MetodoCheckoutWompi,
  outcome: "APPROVED" | "DECLINED"
): Promise<RespuestaApi<{ paymentStatus: string; escrowStatus: EscrowStatus; reference: string }>> {
  return solicitarJson(`/api/pagos/sandbox/confirmar/${rentalId}`, {
    method: "POST",
    body: JSON.stringify({ method, outcome }),
  });
}

export async function obtenerMisIngresosEscrowApi(): Promise<RespuestaApi<ResumenEscrowOwnerApi>> {
  return solicitarJson<ResumenEscrowOwnerApi>("/api/pagos/mis-ingresos");
}

export async function obtenerLiquidacionesAdminApi(): Promise<
  RespuestaApi<ResumenLiquidacionesAdminApi>
> {
  return solicitarJson<ResumenLiquidacionesAdminApi>("/api/pagos/admin/liquidaciones");
}

export async function liquidarPagoAdminApi(
  paymentId: string,
  payoutReference?: string
): Promise<RespuestaApi<{ payoutReference: string; escrowStatus: EscrowStatus }>> {
  return solicitarJson(`/api/pagos/${paymentId}/liquidar`, {
    method: "POST",
    body: JSON.stringify({ payoutReference }),
  });
}
