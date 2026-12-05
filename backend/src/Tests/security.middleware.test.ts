import test from "node:test";
import assert from "node:assert/strict";
import type { Request, Response } from "express";
import {
  cabecerasSeguridadHttp,
  construirOpcionesCors,
  crearRateLimiter,
  validarSecretosProduccion,
} from "../middleware/security.middleware.js";

test("cabecerasSeguridadHttp inyecta nosniff, DENY y HSTS en producción", () => {
  const prev = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";

  const headers = new Map<string, string>();
  const resMock = {
    setHeader(k: string, v: string) {
      headers.set(k.toLowerCase(), v);
    },
  } as unknown as Response;

  let llamadoNext = false;
  cabecerasSeguridadHttp({} as Request, resMock, () => {
    llamadoNext = true;
  });

  process.env.NODE_ENV = prev;

  assert.equal(llamadoNext, true);
  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.equal(headers.get("x-frame-options"), "DENY");
  assert.match(headers.get("strict-transport-security") ?? "", /max-age=31536000/);
});

test("construirOpcionesCors bloquea dominios ajenos en producción y permite lista blanca y webhooks sin Origin", (_, done) => {
  const prevEnv = process.env.NODE_ENV;
  const prevFront = process.env.FRONTEND_URL;
  process.env.NODE_ENV = "production";
  process.env.FRONTEND_URL = "https://motorent.vercel.app/";

  const corsCfg = construirOpcionesCors();
  const originFn = corsCfg.origin as (
    origin: string | undefined,
    cb: (err: Error | null, allow?: boolean) => void
  ) => void;

  originFn(undefined, (err1, ok1) => {
    assert.equal(err1, null);
    assert.equal(ok1, true);

    originFn("https://motorent.vercel.app", (err2, ok2) => {
      assert.equal(err2, null);
      assert.equal(ok2, true);

      originFn("https://sitio-malicioso.evil", (err3) => {
        process.env.NODE_ENV = prevEnv;
        process.env.FRONTEND_URL = prevFront;
        assert.ok(err3 instanceof Error);
        done();
      });
    });
  });
});

test("crearRateLimiter bloquea con 429 y Retry-After al superar el umbral en producción", () => {
  const prev = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";

  const limiter = crearRateLimiter({ ventanaMs: 60_000, maxPeticiones: 2 });
  const reqMock = { ip: "198.51.100.42", socket: {} } as unknown as Request;

  let ultimoStatus = 200;
  let retryAfter = "";
  const resMock = {
    setHeader(k: string, v: string) {
      if (k.toLowerCase() === "retry-after") retryAfter = v;
    },
    status(c: number) {
      ultimoStatus = c;
      return this;
    },
    json() {
      return this;
    },
  } as unknown as Response;

  let pasos = 0;
  limiter(reqMock, resMock, () => {
    pasos++;
  });
  limiter(reqMock, resMock, () => {
    pasos++;
  });
  limiter(reqMock, resMock, () => {
    pasos++;
  });

  process.env.NODE_ENV = prev;
  assert.equal(pasos, 2);
  assert.equal(ultimoStatus, 429);
  assert.ok(Number(retryAfter) > 0);
});

test("validarSecretosProduccion aborta arranque si JWT_SECRET o DATA_ENCRYPTION_KEY son inseguros", () => {
  const backup = { ...process.env };
  process.env.NODE_ENV = "production";
  process.env.DATABASE_URL = "postgresql://postgres:Admin123@localhost:5433/motorent_trabajo";
  process.env.JWT_SECRET = "corto";
  process.env.DATA_ENCRYPTION_KEY = "invalida";
  process.env.FRONTEND_URL = "http://localhost:5173";

  assert.throws(() => validarSecretosProduccion(), /Seguridad Producción/);

  process.env.DATABASE_URL = "postgresql://user:strong@ep-neon.aws.neon.tech/motorent?sslmode=require";
  process.env.JWT_SECRET = "a_very_strong_random_production_jwt_secret_key_2026";
  process.env.DATA_ENCRYPTION_KEY = "a".repeat(64);
  process.env.FRONTEND_URL = "https://motorent.vercel.app";

  assert.doesNotThrow(() => validarSecretosProduccion());
  process.env = backup;
});
