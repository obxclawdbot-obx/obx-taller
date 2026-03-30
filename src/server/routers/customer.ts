import { z } from "zod";
import prisma from "@/lib/db";

// Input schemas
export const customerCreateSchema = z.object({
  tenantId: z.string(),
  name: z.string().min(1, "El nombre es obligatorio"),
  nif: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  phone2: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  postalCode: z.string().optional(),
  notes: z.string().optional(),
});

export const customerUpdateSchema = customerCreateSchema.partial().extend({
  id: z.string(),
});

// Service functions
export async function listCustomers(tenantId: string, search?: string) {
  return prisma.customer.findMany({
    where: {
      tenantId,
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { phone: { contains: search } },
              { nif: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      vehicles: {
        select: { id: true, plate: true, brand: true, model: true },
      },
      _count: { select: { invoices: true } },
    },
    orderBy: { name: "asc" },
  });
}

export async function getCustomer(id: string, tenantId: string) {
  return prisma.customer.findFirst({
    where: { id, tenantId },
    include: {
      vehicles: {
        include: {
          workOrders: {
            orderBy: { createdAt: "desc" },
            take: 5,
            select: {
              id: true,
              orderNumber: true,
              status: true,
              createdAt: true,
            },
          },
        },
      },
      invoices: {
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          invoiceNumber: true,
          total: true,
          status: true,
          issueDate: true,
        },
      },
    },
  });
}

export async function createCustomer(data: z.infer<typeof customerCreateSchema>) {
  return prisma.customer.create({ data });
}

export async function updateCustomer(data: z.infer<typeof customerUpdateSchema>) {
  const { id, ...rest } = data;
  return prisma.customer.update({ where: { id }, data: rest });
}

export async function deleteCustomer(id: string, tenantId: string) {
  return prisma.customer.delete({ where: { id, tenantId } });
}
