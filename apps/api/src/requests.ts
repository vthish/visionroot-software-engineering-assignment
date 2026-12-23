import { Router } from "express";
import { z } from "zod";
import { Category, Priority, Status, type Prisma } from "@prisma/client";
import { db } from "./db.js";
import { Problem } from "./problem.js";
import { canMove } from "./policy.js";
const fields = z.strictObject({
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().min(1).max(5000),
  priority: z.enum(Priority),
  category: z.enum(Category),
});
export const paging = z.strictObject({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});
const query = paging.extend({
  search: z.string().trim().max(150).optional(),
  status: z.enum(Status).optional(),
  category: z.enum(Category).optional(),
  priority: z.enum(Priority).optional(),
  sort: z.enum(["createdAt", "updatedAt"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});
const include = { owner: { select: { name: true, email: true } } };
export const requests = Router();
requests.use((_, res, next) => {
  const actor = res.locals.user;
  res.locals.scope = actor.role === "ADMIN" ? {} : { ownerId: actor.id };
  next();
});
requests.get("/", async (req, res) => {
  const { page, limit, search, status, category, priority, sort, order } =
    query.parse(req.query);
  const match = {
    contains: search?.replace(/[\\%_]/g, "\\$&"),
    mode: "insensitive" as const,
  };
  const where: Prisma.ServiceRequestWhereInput = {
    ...res.locals.scope,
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
  res.json({ items, page, limit, total, totalPages: Math.ceil(total / limit) });
});
requests.post("/", async (req, res) => {
  if (res.locals.user.role !== "USER")
    throw new Problem(403, "Only users can submit requests");
  const data = fields.parse(req.body);
  res.status(201).json(
    await db.serviceRequest.create({
      data: { ...data, ownerId: res.locals.user.id },
      include,
    }),
  );
});
requests.use("/:id", async (req, res, next) => {
  const id = z.uuid().parse(req.params.id);
  const row = await db.serviceRequest.findFirst({
    where: { id, ...res.locals.scope },
    include,
  });
  if (!row) throw new Problem(404, "Request not found");
  res.locals.row = row;
  next();
});
requests.get("/:id", (_, res) => res.json(res.locals.row));
requests.patch(["/:id", "/:id/status"], async (req, res) => {
  const { row, user, scope } = res.locals;
  const owner = user.id === row.ownerId;
  let data: Prisma.ServiceRequestUpdateManyMutationInput;
  if (req.path.toLowerCase().replace(/\/$/, "").endsWith("/status")) {
    const { status } = z
      .strictObject({ status: z.enum(Status) })
      .parse(req.body);
    if (user.role === "USER" && status !== "CANCELLED")
      throw new Problem(403, "Only cancellation is available");
    if (!canMove(user.role, owner, row.status, status))
      throw new Problem(409, "Transition unavailable");
    data = { status };
  } else {
    if (!owner || user.role !== "USER")
      throw new Problem(403, "Only the owner can edit");
    if (row.status !== "PENDING")
      throw new Problem(409, "Only pending requests can be edited");
    data = fields
      .partial()
      .refine((v) => Object.keys(v).length > 0)
      .parse(req.body);
  }
  const version = z.coerce
    .number()
    .int()
    .positive()
    .max(2147483647)
    .parse(req.get("If-Match"));
  const [result] = await db.serviceRequest.updateManyAndReturn({
    where: { id: row.id, ...scope, status: row.status, version },
    data: { ...data, version: { increment: 1 } },
    include,
  });
  if (!result)
    throw new Problem(
      409,
      "Request changed. Reopen it for the latest version.",
    );
  res.json(result);
});
