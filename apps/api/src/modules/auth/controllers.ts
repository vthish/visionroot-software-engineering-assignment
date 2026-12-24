import type { RequestHandler } from "express";
import * as service from "./service.js";
import { register, credentials } from "./validators.js";
import { sessionKey, options } from "./cookies.js";
export const signup: RequestHandler = async (req, res) => {
  res.status(201).json(await service.signup(register.parse(req.body)));
};
export const login: RequestHandler = async (req, res) => {
  const { value, expiresAt, profile } = await service.login(
    credentials.parse(req.body),
    sessionKey(req),
  );
  res.cookie("vr", value, { ...options, expires: expiresAt }).json(profile);
};
export const me: RequestHandler = (_, res) => res.json(res.locals.user);
export const logout: RequestHandler = async (req, res) => {
  await service.revoke(sessionKey(req));
  res.clearCookie("vr", options).sendStatus(204);
};
