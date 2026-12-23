import type { RequestHandler } from "express";
import { origin } from "../config/environment.js";
import { Problem } from "../shared/problem.js";
import { current } from "../modules/auth/service.js";
import { sessionKey } from "../modules/auth/cookies.js";
export const trusted: RequestHandler = (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (
    !["GET", "HEAD"].includes(req.method) &&
    (req.get("origin") !== origin || req.get("X-VisionRoot") !== "web")
  )
    throw new Problem(403, "Untrusted request");
  next();
};
export const protect: RequestHandler = async (req, res, next) => {
  res.locals.user = await current(sessionKey(req));
  next();
};
export const admin: RequestHandler = (_, res, next) => {
  if (res.locals.user.role !== "ADMIN")
    throw new Problem(403, "Administrator access required");
  next();
};
