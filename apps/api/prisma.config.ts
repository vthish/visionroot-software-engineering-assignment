import { defineConfig } from "prisma/config";
import { connectionString } from "./src/config/environment.js";
export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: { url: connectionString },
});
