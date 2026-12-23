import type { ErrorRequestHandler } from "express";
import { Problem } from "../shared/problem.js";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
export const errors: ErrorRequestHandler = (error, _req, res, _next) => {
  let e = error;
  if (e instanceof URIError && "status" in e && e.status === 400)
    e = new Problem(400, "Malformed request path");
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
