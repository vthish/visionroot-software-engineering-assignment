import type { Request } from "express";
import { createHash } from "node:crypto";
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const sessionKey = (req: Request) =>
  digest(
    req.headers.cookie?.match(/(?:^|; *)vr=([a-f0-9]{64})(?:;|$)/)?.[1] ?? "",
  );
export const options = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;
