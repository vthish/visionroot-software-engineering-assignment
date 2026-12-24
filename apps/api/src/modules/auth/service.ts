import { randomBytes } from "node:crypto";
import argon from "argon2";
import { Problem } from "../../shared/problem.js";
import * as accounts from "./repository.js";
import type { Login, Registration } from "./validators.js";
import { digest } from "./cookies.js";
export async function signup({ password, ...profile }: Registration) {
  return accounts.insert({
    ...profile,
    passwordHash: await argon.hash(password, { type: argon.argon2id }),
  });
}
export async function current(key: string) {
  const session = await accounts.lookup(key);
  if (!session?.user.active || session.expiresAt <= new Date())
    throw new Problem(401, "Please sign in again");
  return session.user;
}
export async function login({ email, password }: Login, previous: string) {
  const user = await accounts.find(email);
  if (!user?.active || !(await argon.verify(user.passwordHash, password)))
    throw new Problem(401, "Invalid email or password");
  const value = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 8 * 3600000);

  const profile = await accounts.rotate(
    user.id,
    previous,
    digest(value),
    expiresAt,
  );
  return { value, expiresAt, profile };
}
export { revoke } from "./repository.js";
