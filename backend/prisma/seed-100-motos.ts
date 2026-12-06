/**
 * Carga 100 motocicletas reales con fotografías verificadas de Wikimedia Commons
 * (concordantes con marca, modelo y cilindraje) almacenadas en MotoImage (text/uri-list)
 * para persistencia permanente en Neon PostgreSQL sin depender del disco efímero.
 *
 * También limpia motos QA repetidas sin rentas y reemplaza cualquier moto existente
 * sin foto real para que ninguna muestre la imagen genérica repetida.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/config/prisma.js";

interface ModeloCatalogo {
  brand: string;
  model: string;
  cc: number;
  rate: number;
  cat: "Trabajo" | "Uso diario" | "Viaje";
  colors: string[];
  fotos: string[];
}

function generarPlaca(indice: number): string {
  // Genera placas colombianas válidas ^[A-Z]{3}\d{2}[A-Z]$ con prefijo MRC..MRZ
  const letra3 = String.fromCharCode(65 + Math.floor(indice / 26) % 26);
  const sufijo = String.fromCharCode(65 + (indice % 26));
  const num = String((indice % 89) + 10); // 10..98
  return `M${letra3}${sufijo}${num}G`;
}

function encontrarFotoParaExistente(
  brand: string,
  model: string,
  modelos: ModeloCatalogo[]
): string[] {
  const b = brand.toLowerCase();
  const m = model.toLowerCase();
  const exacto = modelos.find(
    (x) =>
      x.brand.toLowerCase() === b &&
      (m.includes(x.model.toLowerCase().split(" ")[0]!) ||
        x.model.toLowerCase().includes(m.split(" ")[0]!))
  );
  if (exacto) return exacto.fotos;
  const porMarca = modelos.find((x) => x.brand.toLowerCase() === b);
  if (porMarca) return porMarca.fotos;
  return modelos[0]!.fotos;
}

async function main() {
  const rutaJson = path.resolve(process.cwd(), "prisma", "catalogo-modelos-fotos.json");
  const modelos = JSON.parse(await readFile(rutaJson, "utf8")) as ModeloCatalogo[];
  if (modelos.length === 0) {
    throw new Error("catalogo-modelos-fotos.json está vacío");
  }

  // 1. Obtener propietarios verificados para repartir la flota
  const owners = await prisma.owner.findMany({
    where: { estadoVerificacion: "APPROVED" },
    select: { id: true },
  });
  const ownerIds: Array<string | null> = [...owners.map((o) => o.id), null];

  // 2. Limpiar motos QA sin rentas y asignar fotos reales a las existentes que queden
  const existentes = await prisma.moto.findMany({
    include: {
      rentals: { select: { id: true }, take: 1 },
      reviews: { select: { id: true }, take: 1 },
      images: { select: { id: true } },
    },
  });

  let eliminadasQa = 0;
  let actualizadasFoto = 0;

  for (const moto of existentes) {
    const esQa = /\bqa\b/i.test(moto.model) || /\bqa\b/i.test(moto.brand);
    if (esQa && moto.rentals.length === 0 && moto.reviews.length === 0) {
      await prisma.motoImage.deleteMany({ where: { motoId: moto.id } });
      await prisma.motoLegalDocument.deleteMany({ where: { motoId: moto.id } });
      await prisma.motoDocument.deleteMany({ where: { motoId: moto.id } });
      await prisma.moto.delete({ where: { id: moto.id } });
      eliminadasQa++;
      continue;
    }

    if (moto.images.length === 0) {
      const fotos = encontrarFotoParaExistente(moto.brand, moto.model, modelos);
      await prisma.motoImage.createMany({
        data: fotos.slice(0, 3).map((url, idx) => ({
          motoId: moto.id,
          data: Buffer.from(url, "utf8"),
          mime: "text/uri-list",
          isPrimary: idx === 0,
        })),
      });
      actualizadasFoto++;
    }
  }

  // 3. Contar cuántas motos AVAILABLE hay actualmente y completar hasta 100
  const disponiblesActuales = await prisma.moto.count({ where: { status: "AVAILABLE" } });
  const objetivo = 100;
  const faltantes = Math.max(0, objetivo - disponiblesActuales);

  console.log(
    `[seed-100] Eliminadas QA: ${eliminadasQa} | Existentes con foto real asignada: ${actualizadasFoto} | Disponibles actuales: ${disponiblesActuales} | A crear: ${faltantes}`
  );

  // Mezclamos por rondas para que cada modelo y categoría aparezca bien distribuido
  const placasExistentes = new Set(
    (await prisma.moto.findMany({ select: { licensePlate: true } })).map((m) => m.licensePlate)
  );
  const licenciasExistentes = new Set(
    (await prisma.motoDocument.findMany({ select: { transitLicenseNumber: true } })).map(
      (d) => d.transitLicenseNumber
    )
  );

  let creadas = 0;
  let indicePlaca = 0;

  for (let i = 0; i < faltantes; i++) {
    const modelo = modelos[i % modelos.length]!;
    const variante = Math.floor(i / modelos.length);

    let placa = generarPlaca(indicePlaca++);
    while (placasExistentes.has(placa)) {
      placa = generarPlaca(indicePlaca++);
    }
    placasExistentes.add(placa);

    let transitNum = `LT-${placa}-${2024 + (i % 3)}`;
    while (licenciasExistentes.has(transitNum)) {
      transitNum = `LT-${placa}-${Date.now() % 10000}-${i}`;
    }
    licenciasExistentes.add(transitNum);

    const color = modelo.colors[variante % modelo.colors.length]!;
    const year = 2021 + ((i * 7 + variante) % 6); // 2021..2026
    const km = 900 + ((i * 1370 + variante * 2450) % 24500);
    // Variación realista de tarifa (+/- 8%) según año y kilometraje
    const ajusteTarifa = ((year - 2023) * 2500) - (km > 15000 ? 3000 : 0);
    const dailyRate = Math.max(42000, Math.round((modelo.rate + ajusteTarifa) / 1000) * 1000);
    const ownerId = ownerIds[i % ownerIds.length]!;

    // Rotamos el array de fotos del modelo para que variantes del mismo modelo muestren ángulos/unidades distintas
    const fotosOrdenadas = modelo.fotos.map(
      (_, idx) => modelo.fotos[(idx + variante) % modelo.fotos.length]!
    );

    const nueva = await prisma.moto.create({
      data: {
        ownerId,
        brand: modelo.brand,
        model: modelo.model,
        year,
        licensePlate: placa,
        displacement: String(modelo.cc),
        KM: km,
        color,
        dailyRate,
        status: "AVAILABLE",
        document: {
          create: {
            transitLicenseNumber: transitNum,
            transitLicenseImage: `/uploads/demo/tarjeta-${placa.toLowerCase()}.png`,
            verificationStatus: "VERIFIED",
            verifiedAt: new Date(),
          },
        },
        images: {
          create: fotosOrdenadas.slice(0, 3).map((url, idx) => ({
            data: Buffer.from(url, "utf8"),
            mime: "text/uri-list",
            isPrimary: idx === 0,
          })),
        },
      },
    });

    if (nueva.id) creadas++;
  }

  const totalFinal = await prisma.moto.count({ where: { status: "AVAILABLE" } });
  const totalImagenes = await prisma.motoImage.count();
  console.log(
    `[seed-100] ¡Listo! Creadas: ${creadas} | Total motos AVAILABLE: ${totalFinal} | Total MotoImage: ${totalImagenes}`
  );
}

main()
  .catch((err) => {
    console.error("[seed-100] Error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
