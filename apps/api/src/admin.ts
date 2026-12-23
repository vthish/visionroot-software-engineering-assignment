import { db } from "./db.js";
import { credentials } from "./auth.js";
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
const user = await db.user.upsert({
  where: { email },
  update: {},
  create: {
    email,
    passwordHash: await argon.hash(password),
    name: "Administrator",
    role: "ADMIN",
  },
});
if (user.role !== "ADMIN") throw Error("Email belongs to a regular user");
await db.$disconnect();
