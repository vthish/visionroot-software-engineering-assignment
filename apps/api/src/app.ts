import express from "express";
import { users } from "./modules/users/routes.js";
import { requests } from "./modules/requests/routes/index.js";
import { auth } from "./modules/auth/routes.js";
import { trusted, protect } from "./middleware/access.js";
import { errors } from "./middleware/errors.js";
import { Problem } from "./shared/problem.js";
export const app = express();
app.disable("x-powered-by");
app.get("/api/health", (_, res) => res.json({ status: "ok" }));

app.use(trusted);
app.use(express.json({ limit: "64kb" }));
app.use("/api/auth", auth);
app.use("/api", protect);
app.use("/api/requests", requests);
app.use("/api/users", users);
app.use(() => {
  throw new Problem(404, "Not found");
});

app.use(errors);
