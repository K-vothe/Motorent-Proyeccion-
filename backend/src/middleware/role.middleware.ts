import type { NextFunction, Response } from "express";
import type { AuthRequest } from "./auth.middleware.js";
import { prisma } from "../config/prisma.js";

export type RolSistema = "USER" | "RENTER" | "OWNER" | "ADMIN";

/**
 * Middleware de control de acceso basado en roles (RBAC).
 *
 * Debe ejecutarse siempre DESPUÉS de `verificarToken`, ya que depende de
 * `req.usuario` (decodificado del JWT).
 *
 * Ejemplo de uso:
 *   router.post("/create/moto", verificarToken, permitirRoles("OWNER", "ADMIN"), createMoto);
 */
export const permitirRoles = (...rolesPermitidos: RolSistema[]) => {
  const rolesNormalizados = rolesPermitidos.map((rol) => rol.toUpperCase());

  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.usuario) {
      return res.status(401).json({
        ok: false,
        status: "error",
        mensaje: "Acceso denegado. No se encontró una sesión autenticada.",
        data: null,
        error: null,
        code: 401,
      });
    }

    const rolUsuario = String(req.usuario.role || "").toUpperCase();

    if (!rolesNormalizados.includes(rolUsuario)) {
      return res.status(403).json({
        ok: false,
        status: "error",
        mensaje:
          "No tienes permisos suficientes para realizar esta acción con tu rol actual.",
        data: null,
        error: {
          rolActual: rolUsuario || "DESCONOCIDO",
          rolesRequeridos: rolesNormalizados,
        },
        code: 403,
      });
    }

    return next();
  };
};

/**
 * Permite el acceso a usuarios con rol OWNER o ADMIN, y también a usuarios
 * con perfil DUAL (rol base USER o RENTER que cuentan con un perfil Owner APPROVED).
 */
export const crearPermitirPropietarioOAdmin = (
  buscarOwnerAprobado: (userId: string) => Promise<boolean>
) => {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.usuario) {
      return res.status(401).json({
        ok: false,
        status: "error",
        mensaje: "Acceso denegado. No se encontró una sesión autenticada.",
        data: null,
        error: null,
        code: 401,
      });
    }

    const rolUsuario = String(req.usuario.role || "").toUpperCase();
    if (rolUsuario === "OWNER" || rolUsuario === "ADMIN") {
      return next();
    }

    try {
      const tienePerfilOwnerAprobado = await buscarOwnerAprobado(req.usuario.id);
      if (tienePerfilOwnerAprobado) {
        return next();
      }
    } catch {
      // Si falla la consulta, aplicamos denegación segura por defecto
    }

    return res.status(403).json({
      ok: false,
      status: "error",
      mensaje:
        "Necesitas un perfil de Propietario aprobado para publicar o administrar motocicletas.",
      data: null,
      error: {
        rolActual: rolUsuario || "DESCONOCIDO",
        rolesRequeridos: ["OWNER", "ADMIN"],
      },
      code: 403,
    });
  };
};

export const permitirPropietarioOAdmin = crearPermitirPropietarioOAdmin(async (userId: string) => {
  const owner = await prisma.owner.findUnique({
    where: { idUser: userId },
    select: { estadoVerificacion: true },
  });
  return owner?.estadoVerificacion === "APPROVED";
});
