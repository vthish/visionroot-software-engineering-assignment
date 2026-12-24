import { z } from "zod";
export const activeBody = z.strictObject({ active: z.boolean() });
export const userId = z.uuid();
