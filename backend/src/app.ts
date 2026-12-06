import express from 'express';
import path from 'node:path';
import type { Application } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import motoRoutes from './routes/moto.routes.js';
import authroutes from './routes/auth.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import documentoRoutes from './routes/documento.routes.js';
import rentaRoutes from './routes/renta.routes.js';
import pagoRoutes from './routes/pago.routes.js';
import verificacionPerfilRoutes from './routes/verificacion-perfil.routes.js';
import resenaRoutes from './routes/resena.routes.js';
import adminRoutes from './routes/admin.routes.js';
import notificacionRoutes from './routes/notificacion.routes.js';
import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './config/swagger.js';
import { prisma } from './config/prisma.js';
import {
  cabecerasSeguridadHttp,
  construirOpcionesCors,
  crearRateLimiter,
} from './middleware/security.middleware.js';

// Cargar variables de entorno
dotenv.config();

// Inicializar la aplicación de Express
const app: Application = express();

// Necesario detrás de proxies inversos (Railway, Render, Cloudflare) para obtener IP real
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Cabeceras defensivas OWASP y lista blanca CORS
app.use(cabecerasSeguridadHttp);
app.use(cors(construirOpcionesCors()));

// Límite amplio (35 MB) restringido exclusivamente a endpoints que reciben imágenes/PDFs Base64
const jsonGrande = express.json({ limit: '35mb' });
const rutasConArchivos = [
  '/api/renter/verificar',
  '/api/owner/verificar',
  '/api/clientes/me/documentos',
  '/api/motos/:motoId/documentos/:tipo',
  '/api/motos/:motoId/imagenes',
  '/api/motos/:id/galeria',
  '/api/rentas/:id/entrega',
  '/api/rentas/:id/devolucion',
  '/api/rentas/:id/contrato/firmar',
];
app.use(rutasConArchivos, jsonGrande);
// Límite estricto por defecto (1 MB) para el resto de la API (protección DoS OWASP API4)
app.use(express.json({ limit: '1mb' }));

// Limitadores de tasa anti fuerza bruta (OWASP API4)
const limitadorAuth = crearRateLimiter({
  ventanaMs: 15 * 60 * 1000,
  maxPeticiones: 40,
  mensaje: 'Demasiados intentos de autenticación. Espera unos minutos antes de reintentar.',
});

const limitadorPagos = crearRateLimiter({
  ventanaMs: 5 * 60 * 1000,
  maxPeticiones: 80,
  mensaje: 'Demasiadas operaciones de pago en poco tiempo. Espera un momento.',
});

// Fotos públicas de motos. IMPORTANTE: solo se expone /uploads/motos;
// los documentos de verificación (/uploads/verificaciones) siguen siendo privados.
app.use('/uploads/motos', express.static(path.resolve(process.cwd(), 'uploads', 'motos')));

// Swagger público deshabilitado por defecto en producción salvo ENABLE_SWAGGER=true (OWASP API9)
const esProduccion = (process.env.NODE_ENV || 'development').toLowerCase() === 'production';
if (!esProduccion || process.env.ENABLE_SWAGGER === 'true') {
  app.use('/doc_swagger', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
}

// Ruta principal y sonda de salud (Healthcheck para Railway / Render)
app.get('/', (_req, res) => {
  res.send('Servidor MotoRent con TypeScript funcionando');
});

app.get('/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      ok: true,
      status: 'healthy',
      environment: process.env.NODE_ENV || 'development',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      ok: false,
      status: 'degraded',
      mensaje: 'Sin conexión a PostgreSQL',
      timestamp: new Date().toISOString(),
    });
  }
});

app.use('/auth', limitadorAuth, authroutes);
app.use('/dashboard', dashboardRoutes);

// Rutas de la API
app.use('/api/pagos', limitadorPagos);
app.use('/api', motoRoutes);
app.use('/api', verificacionPerfilRoutes);
app.use('/api', resenaRoutes);
app.use('/api', adminRoutes);
app.use('/api', notificacionRoutes);
app.use('/api', documentoRoutes);
app.use('/api', rentaRoutes);
app.use('/api', pagoRoutes);

export default app;
