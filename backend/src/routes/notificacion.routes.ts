import { Router } from "express";
import { verificarToken } from "../middleware/auth.middleware.js";
import { obtenerMisNotificaciones } from "../controllers/notificacion.controller.js";

const router = Router();

router.get("/notificaciones", verificarToken, obtenerMisNotificaciones);

export default router;
