import { Router } from "express";
import { z } from "zod";
import { admin } from "./auth.js";
import { db, identity } from "./db.js";
import { Problem } from "./problem.js";
import { paging } from "./requests.js";
export const users = Router();
users.use(admin);
users.get("/", async (req, res) => {
  const { page, limit } = paging.parse(req.query);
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
  res.json({ items, total, page, limit, totalPages: Math.ceil(total / limit) });
});
users.patch("/:id/active", async (req, res) => {
  const { active } = z.strictObject({ active: z.boolean() }).parse(req.body);
  const id = z.uuid().parse(req.params.id);
  const user = await db.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id },
      select: identity,
    });
    if (!target) throw new Problem(404, "User not found");
    if (target.role !== "USER")
      throw new Problem(403, "Administrator accounts are protected");
    const updated = await tx.user.update({
      where: { id, role: "USER" },
      data: { active },
      select: identity,
    });
    if (!active) await tx.session.deleteMany({ where: { userId: id } });
    return updated;
  });
  res.json(user);
});
