# Guía de Despliegue a Producción — MotoRent Colombia

Este repositorio (`K-vothe/Motorent-Proyeccion-`) ya está endurecido para producción bajo estándares **PCI-DSS v4.0 SAQ-A** y **OWASP API Security Top 10** (CORS por lista blanca, HSTS, Rate Limiting anti fuerza bruta, validación temprana de secretos, sonda `/health`, compilación limpia a `dist/` y rewrites SPA).

---

## Paso 0 — Generar tus llaves criptográficas de producción (10 segundos)

Ejecuta este comando en tu terminal local para generar `JWT_SECRET` y `DATA_ENCRYPTION_KEY` (llave AES-256-GCM de 64 hex):

```bash
node -e "const c=require('crypto'); console.log('JWT_SECRET=' + c.randomBytes(48).toString('base64url')); console.log('DATA_ENCRYPTION_KEY=' + c.randomBytes(32).toString('hex'));"
```

Guarda esos dos valores; nunca los subas a Git.

---

## Opción A — Railway (Recomendada: Todo en un solo lugar, sin "sleep")

1. Entra a **railway.com** → **New Project** → **Deploy from GitHub repo** → selecciona `K-vothe/Motorent-Proyeccion-`.
2. **Base de datos:** clic en **+ New** → **Database** → **Add PostgreSQL**.
3. **Servicio Backend:**
   - En el servicio del repo abre **Settings** → **Root Directory:** `backend` *(Railway detectará automáticamente `backend/railway.json` con `npm run build`, `npm run start:prod` y healthcheck `/health`)*.
   - En **Variables**, agrega:
     - `NODE_ENV=production`
     - `DATABASE_URL=${{Postgres.DATABASE_URL}}`
     - `JWT_SECRET=<tu llave generada>`
     - `DATA_ENCRYPTION_KEY=<tus 64 caracteres hex>`
     - `FRONTEND_URL=https://<tu-dominio-frontend>`
     - *(Para probar con Sandbox de Wompi al inicio puedes usar temporalmente `NODE_ENV=staging` o cargar tus llaves reales de Wompi en `WOMPI_PUBLIC_KEY`, `WOMPI_INTEGRITY_SECRET` y `WOMPI_EVENTS_SECRET`).*
   - En **Settings → Networking**, pulsa **Generate Domain** (ej. `https://motorent-api.up.railway.app`).
4. **Servicio Frontend:**
   - Clic en **+ New** → **GitHub Repo** → mismo repositorio → **Root Directory:** `frontend`.
   - Variable: `VITE_API_URL=https://motorent-api.up.railway.app`
   - Genera dominio público y actualiza `FRONTEND_URL` en el backend.
5. *(Opcional — cargar catálogo y usuarios demo iniciales)*: ejecuta una vez desde Railway CLI o shell del backend `npx tsx prisma/seed.ts`.

---

## Opción B — Despliegue $0 Gratis (Neon + Render + Vercel)

1. **PostgreSQL gratis en Neon (`neon.tech`):**
   - Crea un proyecto → copia la cadena `DATABASE_URL` (incluye `?sslmode=require`).
2. **Backend en Render (`render.com`):**
   - **New → Web Service** → conecta `K-vothe/Motorent-Proyeccion-`.
   - **Root Directory:** `backend`
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm run start:prod`
   - **Health Check Path:** `/health`
   - Carga las variables de `backend/.env.example`.
3. **Frontend en Vercel (`vercel.com`) o Netlify:**
   - Importa `K-vothe/Motorent-Proyeccion-` → **Root Directory:** `frontend` *(ya incluye `vercel.json` y `public/_redirects` para rutas SPA y cabeceras de seguridad)*.
   - Variable de entorno: `VITE_API_URL=https://<tu-servicio>.onrender.com`
   - Despliega, copia tu URL `https://....vercel.app` y pégala en `FRONTEND_URL` del backend en Render.

---

## Cómo activar cobros reales en Wompi Colombia

1. Crea tu cuenta de comercio en **comercios.wompi.co**.
2. En **Desarrolladores → Seguimiento de transacciones (URL de Eventos / Webhook)** pega:
   ```text
   https://<tu-dominio-backend>/api/pagos/webhook/wompi
   ```
3. Copia tus 3 llaves (**Llave pública**, **Secreto de integridad** y **Secreto de eventos**) desde el panel de Wompi (primero *Sandbox* para pruebas reales con PSE/Nequi de prueba, luego *Producción*):
   - `WOMPI_ENV=production`
   - `WOMPI_PUBLIC_KEY=pub_prod_...`
   - `WOMPI_INTEGRITY_SECRET=prod_integrity_...`
   - `WOMPI_EVENTS_SECRET=prod_events_...`
4. Al pasar `WOMPI_ENV=production`, el endpoint simulador `/api/pagos/sandbox/confirmar/:rentalId` queda **bloqueado automáticamente (`403`)** y solo se aprueban pagos firmados criptográficamente por Wompi.
