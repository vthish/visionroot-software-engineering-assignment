import { provision } from "./modules/auth/repository.js";
import { db } from "./db/client.js";
import { credentials } from "./modules/auth/validators.js";
import argon from "argon2";
const parsed = credentials.safeParse({
  email: process.env.ADMIN_EMAIL,
  password: process.env.ADMIN_PASSWORD,
});
if (!parsed.success)
  throw Error(
    "Supply valid ADMIN_EMAIL and ADMIN_PASSWORD (15-128 characters)",
  );
const { email, password } = parsed.data;

const user = await provision(email, await argon.hash(password));
if (user.role !== "ADMIN") throw Error("Email belongs to a regular user");
await db.$disconnect();
