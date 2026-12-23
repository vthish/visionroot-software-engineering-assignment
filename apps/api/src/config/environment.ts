import { fileURLToPath } from "node:url";
import { config } from "dotenv";
config({
  path: fileURLToPath(new URL("../../../../.env", import.meta.url)),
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

if (!["postgresql:", "postgres:"].includes(new URL(connectionString).protocol))
  throw Error("Expected a PostgreSQL URL");
const origin = process.env.APP_ORIGIN;
if (
  !origin ||
  !/^https?:\/\//.test(origin) ||
  new URL(origin).origin !== origin
)
  throw Error("Set APP_ORIGIN to an exact HTTP or HTTPS origin");
export { connectionString, origin };

export const port = Number(process.env.API_PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw Error("Invalid API_PORT");
