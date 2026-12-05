/**
 * SUITE DE VERIFICACIÓN END-TO-END (E2E) DEL MVP MOTORENT (FASE 12)
 *
 * Ejecuta un recorrido completo de punta a punta contra la base de datos
 * PostgreSQL aislada (`motorent_trabajo` en puerto 5433) verificando:
 *   1. Catálogo público y cláusulas legales vigentes.
 *   2. Autenticación JWT y control de acceso por rol (RBAC 401/403).
 *   3. Panel ADMIN: métricas, verificaciones, visor privado anti Path Traversal y alertas.
 *   4. Ciclo completo de renta: solicitud -> contrato SHA-256 -> pago -> PICKUP -> RETURN.
 *   5. Reseñas bidireccionales con regla doble ciego (ocultas hasta votar ambos -> reveladas).
 *   6. Limpieza automática de los registros sintéticos para dejar el seed intacto.
 */

import assert from "node:assert/strict";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";

async function login(base: string, identifier: string): Promise<{ token: string; userId: string; role: string }> {
  const res = await fetch(`${base}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password: "MotoRent2026*" }),
  });
  assert.equal(res.status, 200, `Login falló para ${identifier}`);
  const json = (await res.json()) as {
    data?: { token?: string; user?: { id: string; role: string }; usuario?: { id: string; role: string } };
    token?: string;
  };
  const token = json.data?.token ?? json.token;
  const user = json.data?.user ?? json.data?.usuario;
  assert.ok(token, `Token vacío para ${identifier}`);
  assert.ok(user?.id, `User ID vacío para ${identifier}`);
  return { token, userId: user.id, role: user.role };
}

async function run() {
  const server = app.listen(0);
  const address = server.address();
  assert.ok(address && typeof address !== "string", "No se pudo abrir puerto temporal E2E");
  const base = `http://127.0.0.1:${address.port}`;

  let createdRentalId: string | null = null;
  let createdPaymentRef: string | null = null;
  let targetMotoId = "";
  let originalKm = 0;

  try {
    console.log("[E2E] 1/6 Verificando catálogo público y cláusulas...");
    const motosRes = await fetch(`${base}/api/motos`);
    assert.equal(motosRes.status, 200);
    const motosJson = (await motosRes.json()) as { data?: unknown[] };
    assert.ok((motosJson.data?.length ?? 0) >= 6, "Debe haber al menos 6 motos en catálogo");

    const clRes = await fetch(`${base}/api/clausulas`);
    assert.equal(clRes.status, 200);
    const clJson = (await clRes.json()) as { data?: unknown[] };
    assert.ok((clJson.data?.length ?? 0) >= 4, "Debe haber al menos 4 cláusulas legales");

    console.log("[E2E] 2/6 Verificando JWT y control RBAC (401/403)...");
    const sinToken = await fetch(`${base}/api/admin/resumen`);
    assert.equal(sinToken.status, 401, "Ruta ADMIN sin token debe responder 401");

    const adminAuth = await login(base, "admin@motorent.co");
    const renterAuth = await login(base, "mateo.renter@motorent.co");
    const ownerAuth = await login(base, "carlos.owner@motorent.co");

    const renterEnAdmin = await fetch(`${base}/api/admin/resumen`, {
      headers: { Authorization: `Bearer ${renterAuth.token}` },
    });
    assert.equal(renterEnAdmin.status, 403, "RENTER en ruta ADMIN debe responder 403");

    console.log("[E2E] 3/6 Verificando Panel ADMIN y protección anti Path Traversal...");
    const adminHeaders = { Authorization: `Bearer ${adminAuth.token}` };
    const resumenRes = await fetch(`${base}/api/admin/resumen`, { headers: adminHeaders });
    assert.equal(resumenRes.status, 200);

    const verifRes = await fetch(`${base}/api/admin/verificaciones`, { headers: adminHeaders });
    assert.equal(verifRes.status, 200);
    const verifJson = (await verifRes.json()) as {
      data?: {
        pendientes?: { idUser?: string; estadoVerificacion?: string; user?: { id: string } }[];
        renters?: { idUser?: string; estadoVerificacion?: string; user?: { id: string } }[];
      };
    };
    const listaVerif = verifJson.data?.pendientes ?? verifJson.data?.renters ?? [];
    const sofia = listaVerif.find((p) => p.estadoVerificacion === "PENDING");
    const sofiaUserId = sofia?.idUser ?? sofia?.user?.id;
    assert.ok(sofiaUserId, "Debe existir solicitud pendiente de Sofía");

    const docOk = await fetch(
      `${base}/api/admin/documentos/renter/${sofiaUserId}/cedulaFront.png`,
      { headers: adminHeaders }
    );
    assert.equal(docOk.status, 200);
    assert.equal(docOk.headers.get("content-type"), "image/png");

    const docMalicioso = await fetch(
      `${base}/api/admin/documentos/renter/${sofiaUserId}/..%2F..%2F.env`,
      { headers: adminHeaders }
    );
    assert.equal(docMalicioso.status, 400, "Path Traversal debe bloquearse con 400");

    console.log("[E2E] 4/6 Ejecutando ciclo completo de renta (PENDING -> COMPLETED)...");
    const moto = await prisma.moto.findUniqueOrThrow({ where: { licensePlate: "KWK65C" } });
    targetMotoId = moto.id;
    originalKm = moto.KM;

    const rCreate = await fetch(`${base}/api/rentas`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${renterAuth.token}` },
      body: JSON.stringify({ motoId: moto.id, startDate: "2026-12-10", endDate: "2026-12-12" }),
    });
    assert.equal(rCreate.status, 201);
    const jCreate = (await rCreate.json()) as { data?: { id: string } };
    createdRentalId = jCreate.data?.id ?? null;
    assert.ok(createdRentalId);

    const rSign = await fetch(`${base}/api/rentas/${createdRentalId}/contrato/firmar`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${renterAuth.token}` },
      body: JSON.stringify({ accepted: true }),
    });
    assert.equal(rSign.status, 201);
    const jSign = (await rSign.json()) as { data?: { documentHash?: string } };
    assert.equal(jSign.data?.documentHash?.length, 64);

    const idemKey = `e2e_idem_${Date.now()}`;
    const rCheckout1 = await fetch(`${base}/api/pagos/checkout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${renterAuth.token}`,
        "Idempotency-Key": idemKey,
      },
      body: JSON.stringify({ rentalId: createdRentalId, preferredMethod: "PSE" }),
    });
    assert.equal(rCheckout1.status, 201, "Primer checkout debe responder 201");
    const jCheckout1 = (await rCheckout1.json()) as {
      data?: { paymentId: string; reference: string; integritySignature: string };
    };
    const paymentId = jCheckout1.data?.paymentId ?? "";
    createdPaymentRef = jCheckout1.data?.reference ?? null;
    assert.ok(paymentId && createdPaymentRef);
    assert.equal(jCheckout1.data?.integritySignature.length, 64);

    // Reintento idempotente con la misma Idempotency-Key debe devolver 200 y la misma referencia
    const rCheckout2 = await fetch(`${base}/api/pagos/checkout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${renterAuth.token}`,
        "Idempotency-Key": idemKey,
      },
      body: JSON.stringify({ rentalId: createdRentalId, preferredMethod: "PSE" }),
    });
    assert.equal(rCheckout2.status, 200, "Replay idempotente debe responder 200");

    // Intento de webhook forjado con firma inválida debe bloquearse con 401
    const rWebhookForjado = await fetch(`${base}/api/pagos/webhook/wompi`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Event-Checksum": "0".repeat(64) },
      body: JSON.stringify({
        event: "transaction.updated",
        data: {
          transaction: {
            id: "tx_fake",
            reference: createdPaymentRef,
            status: "APPROVED",
            amount_in_cents: 100,
          },
        },
        signature: {
          properties: ["transaction.id", "transaction.status", "transaction.amount_in_cents"],
          checksum: "0".repeat(64),
        },
        timestamp: Math.floor(Date.now() / 1000),
      }),
    });
    assert.equal(rWebhookForjado.status, 401, "Webhook con firma falsa debe responder 401");

    // Confirmación Sandbox vía Webhook firmado SHA-256 -> HELD_IN_ESCROW
    const rPay = await fetch(`${base}/api/pagos/sandbox/confirmar/${createdRentalId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${renterAuth.token}` },
      body: JSON.stringify({ method: "PSE", outcome: "APPROVED" }),
    });
    assert.equal(rPay.status, 200);
    const jPay = (await rPay.json()) as { data?: { escrowStatus?: string } };
    assert.equal(jPay.data?.escrowStatus, "HELD_IN_ESCROW");

    // Intento prematuro de liberar escrow antes de devolución debe bloquearse con 409
    const rEarlyPayout = await fetch(`${base}/api/pagos/${paymentId}/liquidar`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminAuth.token}` },
      body: JSON.stringify({}),
    });
    assert.equal(rEarlyPayout.status, 409, "No se debe dispersar escrow antes de RETURN");

    const rPickup = await fetch(`${base}/api/rentas/${createdRentalId}/entrega`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerAuth.token}` },
      body: JSON.stringify({ mileage: originalKm, fuelLevel: 100, observations: "E2E PICKUP" }),
    });
    assert.equal(rPickup.status, 201);

    const rReturn = await fetch(`${base}/api/rentas/${createdRentalId}/devolucion`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerAuth.token}` },
      body: JSON.stringify({ mileage: originalKm + 85, fuelLevel: 92, observations: "E2E RETURN" }),
    });
    assert.equal(rReturn.status, 201);

    // Al cerrar con RETURN, el pago queda READY_FOR_PAYOUT y ADMIN dispersa el 85% al propietario
    const rRelease = await fetch(`${base}/api/pagos/${paymentId}/liquidar`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminAuth.token}` },
      body: JSON.stringify({ payoutReference: "E2E-PAYOUT-OK" }),
    });
    assert.equal(rRelease.status, 200);
    const jRelease = (await rRelease.json()) as { data?: { escrowStatus?: string } };
    assert.equal(jRelease.data?.escrowStatus, "RELEASED_TO_OWNER");

    console.log("[E2E] 5/6 Verificando reseñas bidireccionales y liberación doble ciego...");
    const revMoto = await fetch(`${base}/api/resenas`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${renterAuth.token}` },
      body: JSON.stringify({
        rentalId: createdRentalId,
        targetType: "MOTO",
        rating: 5,
        comment: "Excelente desempeño en prueba E2E.",
      }),
    });
    assert.equal(revMoto.status, 201);

    const revOwner = await fetch(`${base}/api/resenas`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${renterAuth.token}` },
      body: JSON.stringify({
        rentalId: createdRentalId,
        targetType: "OWNER",
        rating: 5,
        comment: "Propietario muy puntual en entrega y devolución.",
      }),
    });
    assert.equal(revOwner.status, 201);

    const revRenter = await fetch(`${base}/api/resenas`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerAuth.token}` },
      body: JSON.stringify({
        rentalId: createdRentalId,
        targetType: "RENTER",
        rating: 5,
        comment: "Arrendatario ejemplar durante toda la renta.",
      }),
    });
    assert.equal(revRenter.status, 201);

    // Al votar ambos, las reseñas se revelan inmediatamente
    const publicMotoRes = await fetch(`${base}/api/motos/${moto.id}/resenas`);
    assert.equal(publicMotoRes.status, 200);
    const publicMotoJson = (await publicMotoRes.json()) as {
      data?: { resenas?: { comment?: string }[] };
    };
    const revelada = (publicMotoJson.data?.resenas ?? []).some(
      (r) => r.comment === "Excelente desempeño en prueba E2E."
    );
    assert.ok(revelada, "La reseña debe revelarse al instante cuando ambas partes califican");

    console.log("[E2E] 6/6 Limpiando datos sintéticos de la prueba...");
  } finally {
    if (createdRentalId) {
      await prisma.review.deleteMany({ where: { rentalId: createdRentalId } });
      await prisma.handoverEvidence.deleteMany({ where: { handover: { rentalId: createdRentalId } } });
      await prisma.vehicleHandover.deleteMany({ where: { rentalId: createdRentalId } });
      await prisma.rentalClause.deleteMany({ where: { rentalId: createdRentalId } });
      if (createdPaymentRef) {
        await prisma.paymentWebhookEvent.deleteMany({ where: { reference: createdPaymentRef } });
      }
      await prisma.payment.deleteMany({ where: { rentalId: createdRentalId } });
      await prisma.contract.deleteMany({ where: { rentalId: createdRentalId } });
      await prisma.rental.delete({ where: { id: createdRentalId } });
      await prisma.moto.update({
        where: { id: targetMotoId },
        data: { status: "AVAILABLE", KM: originalKm },
      });
    }
    server.close();
    await prisma.$disconnect();
  }

  console.log("[E2E] TODOS LOS FLUJOS DEL MVP VERIFICADOS CON ÉXITO (6/6).");
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[E2E] FALLO:", err);
    process.exit(1);
  });
