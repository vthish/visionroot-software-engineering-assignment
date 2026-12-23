import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { connectionString } from "../config/environment.js";
export const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});
export const identity = {
  id: true,
  name: true,
  email: true,
  role: true,
  active: true,
} as const;
