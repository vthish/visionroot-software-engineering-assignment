import { defineConfig } from "prisma/config";
import { connectionString } from "./src/config.js";
export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: { url: connectionString },
});
