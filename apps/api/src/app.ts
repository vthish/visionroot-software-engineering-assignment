import { users } from "./users.js";
import { requests } from "./requests.js";
import express, { type ErrorRequestHandler } from "express";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { auth, protect } from "./auth.js";
import { Problem } from "./problem.js";
export const app = express();
app.disable("x-powered-by");
app.get("/api/health", (_, res) => res.json({ status: "ok" }));
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (
    !["GET", "HEAD"].includes(req.method) &&
    (req.get("origin") !== process.env.APP_ORIGIN ||
      !process.env.APP_ORIGIN ||
      req.get("X-VisionRoot") !== "web")
  )
    throw new Problem(403, "Untrusted request");
  next();
});
app.use(express.json({ limit: "64kb" }));
app.use("/api/auth", auth);
app.use("/api", protect);
app.use("/api/requests", requests);
app.use("/api/users", users);
app.use(() => {
  throw new Problem(404, "Not found");
});
const errors: ErrorRequestHandler = (error, _req, res, _next) => {
  let e = error;
  if (e instanceof ZodError)
    e = new Problem(
      400,
      "Check the highlighted fields",
      e.flatten().fieldErrors,
    );
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
    e = new Problem(409, "Email already registered");
  if (e.type === "entity.parse.failed" || e.type === "entity.too.large")
    e = new Problem(400, "Invalid JSON or request size");
  if (!(e instanceof Problem)) {
    console.error("Request failed", error?.name);
    e = new Problem(500, "Unexpected server error");
  }
  res
    .status(e.status)
    .json({ code: e.status, message: e.message, fieldErrors: e.fields });
};
app.use(errors);
