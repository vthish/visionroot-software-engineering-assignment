import { db, identity } from "../../db/client.js";
import type { Paging } from "../../shared/paging.js";
export async function list({ page, limit }: Paging) {
  const [items, total] = await db.$transaction(
    [
      db.user.findMany({
        select: identity,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      db.user.count(),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
}
export const find = (id: string) =>
  db.user.findUnique({ where: { id }, select: identity });
export function update(id: string, active: boolean) {
  return db.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id, role: "USER" },
      data: { active },
      select: identity,
    });
    if (!active) await tx.session.deleteMany({ where: { userId: id } });
    return updated;
  });
}
