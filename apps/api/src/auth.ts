import { createHash, randomBytes } from "node:crypto";
import { Router, type RequestHandler, type Request } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import argon from "argon2";
import { db, identity } from "./db.js";
import { Problem } from "./problem.js";

export const credentials = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z.string().min(15).max(128),
});
const register = credentials.extend({ name: z.string().trim().min(1).max(80) });
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const sessionKey = (req: Request) =>
  digest(
    req.headers.cookie?.match(/(?:^|; *)vr=([a-f0-9]{64})(?:;|$)/)?.[1] ?? "",
  );
const options = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;
export const protect: RequestHandler = async (req, res, next) => {
  const session = await db.session.findUnique({
    where: { digest: sessionKey(req) },
    include: { user: { select: identity } },
  });
  if (!session?.user.active || session.expiresAt <= new Date())
    throw new Problem(401, "Please sign in again");
  res.locals.user = session.user;
  next();
};
export const admin: RequestHandler = (_, res, next) => {
  if (res.locals.user.role !== "ADMIN")
    throw new Problem(403, "Administrator access required");
  next();
};
export const auth = Router();
auth.use(
  ["/register", "/login"],
  rateLimit({
    windowMs: 60000,
    limit: 30,
    message: { code: 429, message: "Please wait a minute before trying again" },
  }),
);
auth.post("/register", async (req, res) => {
  const { password, ...profile } = register.parse(req.body);
  const user = await db.user.create({
    data: {
      ...profile,
      passwordHash: await argon.hash(password, { type: argon.argon2id }),
    },
    select: identity,
  });
  res.status(201).json(user);
});
auth.post("/login", async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  const user = await db.user.findUnique({ where: { email } });
  if (!user?.active || !(await argon.verify(user.passwordHash, password)))
    throw new Problem(401, "Invalid email or password");
  const value = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 8 * 3600000);
  const profile = await db.$transaction(async (tx) => {
    // Serialize session creation with account deactivation on this user row.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id}::uuid FOR UPDATE`;
    const account = await tx.user.findUnique({
      where: { id: user.id },
      select: identity,
    });
    if (!account?.active) throw new Problem(401, "Account unavailable");
    await tx.session.deleteMany({
      where: {
        OR: [{ digest: sessionKey(req) }, { expiresAt: { lte: new Date() } }],
      },
    });
    await tx.session.create({
      data: { digest: digest(value), userId: user.id, expiresAt },
    });
    return account;
  });
  res.cookie("vr", value, { ...options, expires: expiresAt }).json(profile);
});
auth.get("/me", protect, (_, res) => res.json(res.locals.user));
auth.post("/logout", protect, async (req, res) => {
  await db.session.deleteMany({ where: { digest: sessionKey(req) } });
  res.clearCookie("vr", options).sendStatus(204);
});
