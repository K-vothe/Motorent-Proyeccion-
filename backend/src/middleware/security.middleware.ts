import type { Request, Response, NextFunction } from "express";
import type { CorsOptions } from "cors";

/**
 * MIDDLEWARES DE ENDURECIMIENTO PARA PRODUCCIÓN (OWASP API SECURITY TOP 10)
 *
 * 1. Cabeceras HTTP defensivas (HSTS, nosniff, DENY framing, Permissions-Policy).
 * 2. Lista blanca estricta de orígenes CORS en producción.
 * 3. Limitador de tasa (Rate Limiter) en memoria con ventana deslizante y limpieza automática.
 * 4. Validación temprana (Fail-Fast) de secretos criptográficos al iniciar en producción.
 */

export function obtenerOrigenesPermitidos(): string[] {
  const crudos = [
    process.env.FRONTEND_URL || "",
    ...(process.env.CORS_ORIGINS || "").split(","),
  ]
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean);

  if ((process.env.NODE_ENV || "development").toLowerCase() !== "production") {
    crudos.push(
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "http://localhost:5174",
      "http://127.0.0.1:5174",
      "http://localhost:4173",
      "http://127.0.0.1:4173"
    );
  }

  return Array.from(new Set(crudos));
}

export function construirOpcionesCors(): CorsOptions {
  const esProd = (process.env.NODE_ENV || "development").toLowerCase() === "production";
  const permitidos = new Set(obtenerOrigenesPermitidos());

  return {
    origin(origin, callback) {
      // Permite peticiones servidor-a-servidor sin cabecera Origin (Webhooks Wompi, healthchecks)
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalizado = origin.trim().replace(/\/$/, "");
      if (!esProd || permitidos.has(normalizado)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origen CORS no autorizado: ${origin}`));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "X-Event-Checksum"],
    maxAge: 86400,
  };
}

export function cabecerasSeguridadHttp(_req: Request, res: Response, next: NextFunction) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

  if ((process.env.NODE_ENV || "development").toLowerCase() === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
}

export function crearRateLimiter(opciones: {
  ventanaMs: number;
  maxPeticiones: number;
  mensaje?: string;
}) {
  const registro = new Map<string, { conteo: number; expiraEn: number }>();

  const intervalo = setInterval(() => {
    const ahora = Date.now();
    for (const [ip, entrada] of registro.entries()) {
      if (entrada.expiraEn <= ahora) registro.delete(ip);
    }
  }, Math.max(30_000, opciones.ventanaMs));
  intervalo.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const env = (process.env.NODE_ENV || "development").toLowerCase();
    if (env === "test") {
      next();
      return;
    }

    const llave = req.ip || req.socket.remoteAddress || "unknown";
    const ahora = Date.now();
    const actual = registro.get(llave);

    if (!actual || actual.expiraEn <= ahora) {
      registro.set(llave, { conteo: 1, expiraEn: ahora + opciones.ventanaMs });
      next();
      return;
    }

    actual.conteo += 1;
    if (actual.conteo > opciones.maxPeticiones) {
      const segundosRestantes = Math.max(1, Math.ceil((actual.expiraEn - ahora) / 1000));
      res.setHeader("Retry-After", String(segundosRestantes));
      res.status(429).json({
        ok: false,
        status: "error",
        mensaje:
          opciones.mensaje ||
          "Demasiadas solicitudes desde esta dirección. Intenta nuevamente en unos minutos.",
      });
      return;
    }

    next();
  };
}

export function validarSecretosProduccion(): void {
  const esProd = (process.env.NODE_ENV || "development").toLowerCase() === "production";
  if (!esProd) return;

  const errores: string[] = [];
  const dbUrl = process.env.DATABASE_URL?.trim() || "";
  const jwtSecret = process.env.JWT_SECRET?.trim() || "";
  const encKey = process.env.DATA_ENCRYPTION_KEY?.trim() || "";
  const frontendUrl = process.env.FRONTEND_URL?.trim() || "";

  if (!dbUrl || dbUrl.includes("Admin123@localhost")) {
    errores.push("DATABASE_URL debe apuntar a una instancia PostgreSQL de producción");
  }
  if (jwtSecret.length < 32 || jwtSecret === "motorent_default_secret_key_dev") {
    errores.push("JWT_SECRET debe tener al menos 32 caracteres aleatorios en producción");
  }
  if (!/^[a-fA-F0-9]{64}$/.test(encKey)) {
    errores.push("DATA_ENCRYPTION_KEY debe ser una llave hexadecimal exacta de 64 caracteres (32 bytes AES-256)");
  }
  if (!frontendUrl || frontendUrl.includes("localhost")) {
    errores.push("FRONTEND_URL debe ser el dominio HTTPS público del frontend");
  }

  if (errores.length > 0) {
    throw new Error(
      `[Seguridad Producción] Arranque abortado por configuración insegura:\n - ${errores.join("\n - ")}`
    );
  }
}
