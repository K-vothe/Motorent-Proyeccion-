import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",

  migrations: {
    path: "prisma/migrations",
  },

  datasource: {
    // Fallback seguro en fase de build (ej. `prisma generate` en CI/CD sin red);
    // en tiempo de ejecución `config/prisma.ts` exige el `DATABASE_URL` real.
    url:
      process.env.DATABASE_URL ??
      "postgresql://postgres:postgres@localhost:5432/motorent?schema=public",
  },
});
