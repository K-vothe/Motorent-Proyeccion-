import { Router } from "express";
import { verificarToken } from "../middleware/auth.middleware.js";
import {
  crearCheckout,
  webhookWompi,
  confirmarSandbox,
  misIngresosEscrow,
  listarLiquidacionesAdmin,
  liquidarPago,
} from "../controllers/pago.controller.js";

const router = Router();

// Webhook público autenticado criptográficamente con SHA-256 + timingSafeEqual (Wompi Events)
router.post("/pagos/webhook/wompi", webhookWompi);

// Creación de sesión de pago firmada (PCI-DSS SAQ-A + Idempotency-Key)
router.post("/pagos/checkout", verificarToken, crearCheckout);

// Simulador de confirmación vía Webhook firmado (solo entorno Sandbox, bloqueado en producción)
router.post("/pagos/sandbox/confirmar/:rentalId", verificarToken, confirmarSandbox);

// Consulta de balance en custodia (escrow 85%) para propietarios
router.get("/pagos/mis-ingresos", verificarToken, misIngresosEscrow);

// Panel contable y dispersión de fondos para administradores (15% MotoRent / 85% Owner)
router.get("/pagos/admin/liquidaciones", verificarToken, listarLiquidacionesAdmin);
router.post("/pagos/:paymentId/liquidar", verificarToken, liquidarPago);

export default router;
