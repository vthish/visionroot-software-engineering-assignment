import { db, identity } from "../../db/client.js";
import { Problem } from "../../shared/problem.js";
import type { User } from "@prisma/client";
export const insert = (data: Pick<User, "name" | "email" | "passwordHash">) =>
  db.user.create({ data, select: identity });
export const find = (email: string) => db.user.findUnique({ where: { email } });
export const lookup = (digest: string) =>
  db.session.findUnique({
    where: { digest },
    include: { user: { select: identity } },
  });
export const revoke = (digest: string) =>
  db.session.deleteMany({ where: { digest } });
export function rotate(
  userId: string,
  previous: string,
  digest: string,
  expiresAt: Date,
) {
  return db.$transaction(async (tx) => {
    // Serialize session creation with account deactivation on this user row.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
    const account = await tx.user.findUnique({
      where: { id: userId },
      select: identity,
    });
    if (!account?.active) throw new Problem(401, "Account unavailable");
    await tx.session.deleteMany({
      where: {
        OR: [{ digest: previous }, { expiresAt: { lte: new Date() } }],
      },
    });
    await tx.session.create({
      data: { digest, userId: userId, expiresAt },
    });
    return account;
  });
}
export function provision(email: string, passwordHash: string) {
  return db.user.upsert({
    where: { email },
    update: {},
    create: { email, passwordHash, name: "Administrator", role: "ADMIN" },
  });
}
