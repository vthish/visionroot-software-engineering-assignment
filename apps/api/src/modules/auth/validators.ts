import { z } from "zod";
export const credentials = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z.string().min(15).max(128),
});
export const register = credentials.extend({
  name: z.string().trim().min(1).max(80),
});

export type Login = z.infer<typeof credentials>;
export type Registration = z.infer<typeof register>;
