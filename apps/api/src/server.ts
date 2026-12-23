import { app } from "./app.js";
import { port } from "./config/environment.js";
import { db } from "./db/client.js";
const server = app.listen(port, "127.0.0.1");
export function shutdown() {
  server.close(async () => {
    await db.$disconnect();
  });
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
