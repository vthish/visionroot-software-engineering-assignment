import { z } from "zod";
export const paging = z.strictObject({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export type Paging = z.infer<typeof paging>;
