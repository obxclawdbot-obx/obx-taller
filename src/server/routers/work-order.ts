import { z } from "zod";
import prisma from "@/lib/db";

export const workOrderCreateSchema = z.object({
  tenantId: z.string(),
  vehicleId: z.string(),
  mechanicId: z.string().optional(),
  entryKm: z.number().optional(),
  customerNotes: z.string().optional(),
  estimatedHours: z.number().optional(),
  estimatedDate: z.date().optional(),
});

export const workOrderLineSchema = z.object({
  workOrderId: z.string(),
  type: z.enum(["LABOR", "PART", "OTHER"]),
  description: z.string().min(1),
  quantity: z.number().default(1),
  unitPrice: z.number(),
  discount: z.number().default(0),
  vatRate: z.number().default(21),
  partId: z.string().optional(),
});

// Generate next order number for tenant
async function getNextOrderNumber(tenantId: string): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.workOrder.count({
    where: {
      tenantId,
      createdAt: {
        gte: new Date(`${year}-01-01`),
        lt: new Date(`${year + 1}-01-01`),
      },
    },
  });
  return `OR-${year}-${String(count + 1).padStart(4, "0")}`;
}

export async function listWorkOrders(
  tenantId: string,
  filters?: { status?: string; mechanicId?: string; search?: string }
) {
  return prisma.workOrder.findMany({
    where: {
      tenantId,
      ...(filters?.status ? { status: filters.status as any } : {}),
      ...(filters?.mechanicId ? { mechanicId: filters.mechanicId } : {}),
      ...(filters?.search
        ? {
            OR: [
              { orderNumber: { contains: filters.search, mode: "insensitive" } },
              { vehicle: { plate: { contains: filters.search, mode: "insensitive" } } },
              { vehicle: { customer: { name: { contains: filters.search, mode: "insensitive" } } } },
            ],
          }
        : {}),
    },
    include: {
      vehicle: {
        include: { customer: { select: { id: true, name: true, phone: true } } },
      },
      mechanic: { select: { id: true, name: true } },
      _count: { select: { lines: true, photos: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getWorkOrder(id: string, tenantId: string) {
  return prisma.workOrder.findFirst({
    where: { id, tenantId },
    include: {
      vehicle: { include: { customer: true } },
      mechanic: true,
      lines: { include: { part: true }, orderBy: { createdAt: "asc" } },
      photos: { orderBy: { takenAt: "desc" } },
      invoices: true,
    },
  });
}

export async function createWorkOrder(data: z.infer<typeof workOrderCreateSchema>) {
  const orderNumber = await getNextOrderNumber(data.tenantId);

  // Update vehicle km if provided
  if (data.entryKm && data.vehicleId) {
    await prisma.vehicle.update({
      where: { id: data.vehicleId },
      data: { currentKm: data.entryKm },
    });
  }

  return prisma.workOrder.create({
    data: { ...data, orderNumber },
    include: {
      vehicle: { include: { customer: true } },
      mechanic: true,
    },
  });
}

export async function updateWorkOrderStatus(
  id: string,
  tenantId: string,
  status: string,
) {
  const updateData: any = { status };

  if (status === "COMPLETED") updateData.completedAt = new Date();
  if (status === "DELIVERED") updateData.deliveredAt = new Date();

  return prisma.workOrder.update({
    where: { id, tenantId },
    data: updateData,
  });
}

export async function addWorkOrderLine(data: z.infer<typeof workOrderLineSchema>) {
  const line = await prisma.workOrderLine.create({ data });

  // If it's a part, decrease stock
  if (data.partId && data.type === "PART") {
    await prisma.part.update({
      where: { id: data.partId },
      data: { stock: { decrement: data.quantity } },
    });
  }

  return line;
}
