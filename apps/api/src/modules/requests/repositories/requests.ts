import type { Prisma, ServiceRequest } from "@prisma/client";
import { db } from "../../../db/client.js";
import type { Query, Content } from "../validators/input.js";
import { visibility, type Actor } from "../models/policy.js";
const include = { owner: { select: { name: true, email: true } } };

export async function list(
  actor: Actor,
  { page, limit, search, status, category, priority, sort, order }: Query,
) {
  const match = {
    contains: search?.replace(/[\\%_]/g, "\\$&"),
    mode: "insensitive" as const,
  };
  const where: Prisma.ServiceRequestWhereInput = {
    ...visibility(actor),
    status,
    category,
    priority,
    ...(search ? { OR: [{ title: match }, { description: match }] } : {}),
  };
  const [items, total] = await db.$transaction(
    [
      db.serviceRequest.findMany({
        where,
        include,
        orderBy: [{ [sort]: order }, { id: order }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      db.serviceRequest.count({ where }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}
export const create = (ownerId: string, data: Content) =>
  db.serviceRequest.create({ data: { ...data, ownerId }, include });
export const find = (actor: Actor, id: string) =>
  db.serviceRequest.findFirst({ where: { id, ...visibility(actor) }, include });
export async function write(
  actor: Actor,
  row: ServiceRequest,
  version: number,
  data: Prisma.ServiceRequestUpdateManyMutationInput,
) {
  const [result] = await db.serviceRequest.updateManyAndReturn({
    where: { id: row.id, ...visibility(actor), status: row.status, version },
    data: { ...data, version: { increment: 1 } },
    include,
  });

  return result;
}
