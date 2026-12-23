import { expect, it } from "vitest";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { app } from "./app.js";
import { db } from "./db.js";
const headers = {
  Origin: process.env.APP_ORIGIN as string,
  "X-VisionRoot": "web",
};
const account = () => ({
  email: `${randomUUID()}@example.org`,
  password: randomUUID(),
  name: "Avery",
});
const http = request(app);
it("reports health without configuration", async () => {
  expect((await http.get("/api/health").expect(200)).body).toEqual({
    status: "ok",
  });
});
it("validates identity, blocks injection and revokes sessions", async () => {
  const a = account();
  const register = () => http.post("/api/auth/register").set(headers);
  await http.post("/api/auth/register").send(a).expect(403);
  await register()
    .send({ ...a, role: "ADMIN" })
    .expect(400);
  await register()
    .send({ ...a, password: "short" })
    .expect(400);
  const { body } = await register().send(a).expect(201);
  expect(body.passwordHash).toBeUndefined();
  await register()
    .send({ ...a, email: a.email.toUpperCase() })
    .expect(409);
  const login = (password = a.password) =>
    http
      .post("/api/auth/login")
      .set(headers)
      .send({ email: a.email, password });
  await login(randomUUID()).expect(401);
  const cookie = (await login().expect(200)).headers["set-cookie"][0].split(
    ";",
  )[0];
  const me = (c: string) => http.get("/api/auth/me").set("Cookie", c);
  await me(cookie).expect(200);
  await http
    .post("/api/auth/logout")
    .set(headers)
    .set("Cookie", cookie)
    .expect(204);
  await me(cookie).expect(401);
  const expired = (await login()).headers["set-cookie"][0].split(";")[0];
  await db.session.updateMany({
    where: { userId: body.id },
    data: { expiresAt: new Date(0) },
  });
  await me(expired).expect(401);
}, 15000);
