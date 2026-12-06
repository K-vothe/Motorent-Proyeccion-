import { listarNotificacionesUsuario } from "../services/notificacion.service.js";
import { ejecutar, exigirUsuario } from "../utils/handler.util.js";
import { responseSuccess } from "../utils/response.util.js";

export const obtenerMisNotificaciones = ejecutar(async (req, res) => {
  const usuario = exigirUsuario(req);
  const data = await listarNotificacionesUsuario(usuario.id, usuario.role);
  return responseSuccess(res, "Notificaciones obtenidas", data, 200);
});
