import request from "supertest";
import { randomUUID } from "node:crypto";
import { app } from "../src/app.js";
import { db } from "../src/db/client.js";
export const headers = {
  Origin: process.env.APP_ORIGIN as string,
  "X-VisionRoot": "web",
};
export const account = () => ({
  email: `${randomUUID()}@example.org`,
  password: randomUUID(),
  name: "Avery",
});
export const http = request(app);
export async function actor(admin = false) {
  const a = account();
  const { body } = await http
    .post("/api/auth/register")
    .set(headers)
    .send(a)
    .expect(201);
  if (admin)
    await db.user.update({ where: { id: body.id }, data: { role: "ADMIN" } });
  const { name, ...credentials } = a;
  const result = await http
    .post("/api/auth/login")
    .set(headers)
    .send(credentials)
    .expect(200);
  return {
    credentials,
    id: body.id,
    h: { ...headers, Cookie: result.headers["set-cookie"][0].split(";")[0] },
  };
}
export const payload = {
  title: "Broken monitor",
  description: "Vertical lines",
  category: "Technical",
  priority: "HIGH",
};
export const base = "/api/requests";
