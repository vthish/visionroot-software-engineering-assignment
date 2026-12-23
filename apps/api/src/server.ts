import { config } from "dotenv";
import { app } from "./app.js";
config({ path: "../../.env" });
app.listen(Number(process.env.PORT ?? 3000), "127.0.0.1");
