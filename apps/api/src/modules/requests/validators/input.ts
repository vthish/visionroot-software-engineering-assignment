import { z } from "zod";
import { Category, Priority, Status } from "@prisma/client";
import { paging } from "../../../shared/paging.js";
export const fields = z.strictObject({
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().min(1).max(5000),
  priority: z.enum(Priority),
  category: z.enum(Category),
});

export const query = paging.extend({
  search: z.string().trim().max(150).optional(),
  status: z.enum(Status).optional(),
  category: z.enum(Category).optional(),
  priority: z.enum(Priority).optional(),
  sort: z.enum(["createdAt", "updatedAt"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export const editBody = fields
  .partial()
  .refine((v) => Object.keys(v).length > 0);
export const transition = z.strictObject({ status: z.enum(Status) });
export const requestId = z.uuid();
export const revision = z.coerce.number().int().positive().max(2147483647);
export type Query = z.infer<typeof query>;
export type Content = z.infer<typeof fields>;
