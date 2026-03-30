import { z } from "zod";
import prisma from "@/lib/db";

export const vehicleCreateSchema = z.object({
  tenantId: z.string(),
  customerId: z.string(),
  plate: z.string().min(1, "La matrícula es obligatoria").toUpperCase(),
  brand: z.string().min(1, "La marca es obligatoria"),
  model: z.string().min(1, "El modelo es obligatorio"),
  year: z.number().optional(),
  vin: z.string().optional(),
  engineType: z.enum(["GASOLINE", "DIESEL", "HYBRID", "ELECTRIC", "LPG", "CNG", "OTHER"]).optional(),
  color: z.string().optional(),
  currentKm: z.number().optional(),
  lastItvDate: z.date().optional(),
  nextItvDate: z.date().optional(),
  notes: z.string().optional(),
});

export const vehicleUpdateSchema = vehicleCreateSchema.partial().extend({
  id: z.string(),
});

export async function listVehicles(tenantId: string, search?: string) {
  return prisma.vehicle.findMany({
    where: {
      tenantId,
      ...(search
        ? {
            OR: [
              { plate: { contains: search, mode: "insensitive" } },
              { brand: { contains: search, mode: "insensitive" } },
              { model: { contains: search, mode: "insensitive" } },
              { customer: { name: { contains: search, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    include: {
      customer: { select: { id: true, name: true, phone: true } },
      _count: { select: { workOrders: true } },
    },
    orderBy: { updatedAt: "desc" },
  });
}

export async function getVehicle(id: string, tenantId: string) {
  return prisma.vehicle.findFirst({
    where: { id, tenantId },
    include: {
      customer: true,
      workOrders: {
        orderBy: { createdAt: "desc" },
        include: {
          lines: true,
          mechanic: { select: { id: true, name: true } },
        },
      },
    },
  });
}

export async function createVehicle(data: z.infer<typeof vehicleCreateSchema>) {
  return prisma.vehicle.create({ data });
}

export async function updateVehicle(data: z.infer<typeof vehicleUpdateSchema>) {
  const { id, ...rest } = data;
  return prisma.vehicle.update({ where: { id }, data: rest });
}

export async function deleteVehicle(id: string, tenantId: string) {
  return prisma.vehicle.delete({ where: { id, tenantId } });
}

export async function findByPlate(plate: string, tenantId: string) {
  return prisma.vehicle.findFirst({
    where: { plate: plate.toUpperCase(), tenantId },
    include: { customer: true },
  });
}
