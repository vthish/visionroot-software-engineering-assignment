import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
config({
  path: fileURLToPath(new URL("../../../.env", import.meta.url)),
  quiet: true,
});
const { DATABASE_URL, TEST_DATABASE_URL, NODE_ENV } = process.env;
const testing = NODE_ENV === "test";
const connectionString = testing ? TEST_DATABASE_URL : DATABASE_URL;
if (!connectionString) throw Error("Database configuration missing");
if (testing) {
  const url = new URL(connectionString);
  if (
    url.pathname !== "/visionroot_test" ||
    url.search ||
    !DATABASE_URL ||
    new URL(DATABASE_URL).pathname === url.pathname
  )
    throw Error("Use a dedicated visionroot_test database");
}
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
