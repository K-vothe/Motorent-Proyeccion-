import app from './app.js';
import { prisma } from './config/prisma.js';
import { validarSecretosProduccion } from './middleware/security.middleware.js';

validarSecretosProduccion();

const rawPort = process.env.PORT ?? 3000;
const port = Number(rawPort);

if (!Number.isInteger(port) || port <= 0 || port > 65535) {
  throw new Error(
    `Invalid port number: ${rawPort} — el puerto debe ser un entero positivo entre 1 y 65535`
  );
}

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`server is running on port ${port}`);
});

const apagarLimpiamente = (senal: string) => {
  console.log(`[server] Señal ${senal} recibida. Cerrando conexiones...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
};

process.on('SIGTERM', () => apagarLimpiamente('SIGTERM'));
process.on('SIGINT', () => apagarLimpiamente('SIGINT'));
