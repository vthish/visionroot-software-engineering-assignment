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
import { canMove } from "./policy.js";
import { Status } from "@prisma/client";
for (const from of Object.values(Status))
  for (const to of Object.values(Status)) {
    it(`${from} to ${to} across all roles`, () => {
      const cancel =
        ["PENDING", "IN_PROGRESS"].includes(from) && to === "CANCELLED";
      expect(canMove("USER", false, from, to)).toBe(false);
      expect(canMove("USER", true, from, to)).toBe(cancel);
      expect(canMove("ADMIN", false, from, to)).toBe(
        cancel ||
          (from === "PENDING" && to === "IN_PROGRESS") ||
          (from === "IN_PROGRESS" && to === "RESOLVED"),
      );
    });
  }
async function actor(admin = false) {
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
const payload = {
  title: "Broken monitor",
  description: "Vertical lines",
  category: "Technical",
  priority: "HIGH",
};
const base = "/api/requests";
it("scopes reads, validates writes and serializes edits against cancellation", async () => {
  const a = await actor(),
    b = await actor();
  const create = (extra: object) =>
    http
      .post(base)
      .set(a.h)
      .send({ ...payload, ...extra });
  for (const extra of [
    { ownerId: b.id },
    { title: "  " },
    { status: "RESOLVED" },
    { priority: "URGENT" },
    { createdAt: new Date() },
  ])
    await create(extra).expect(400);
  const url = `${base}/${(await create({}).expect(201)).body.id}`;
  await http.get(`${base}/bad`).set(a.h).expect(400);
  await http.get(`${base}/${randomUUID()}`).set(a.h).expect(404);
  await http.get(url).set(b.h).expect(404);
  expect((await http.get(base).set(b.h)).body.total).toBe(0);
  const edit = (actor: typeof a, v = 1) =>
    http
      .patch(url)
      .set(actor.h)
      .set("If-Match", String(v))
      .send({ title: "Changed" });
  const cancel = (actor: typeof a, v = 1) =>
    http
      .patch(`${url}/status`)
      .set(actor.h)
      .set("If-Match", String(v))
      .send({ status: "CANCELLED" });
  await http
    .patch(url)
    .set(a.h)
    .set("If-Match", "1")
    .send({ status: "RESOLVED" })
    .expect(400);
  await http
    .patch(`${url}/status`)
    .set(a.h)
    .set("If-Match", "1")
    .send({ status: "IN_PROGRESS" })
    .expect(403);
  await edit(b).expect(404);
  await cancel(b).expect(404);
  await edit(a).expect(200);
  await edit(a).expect(409);
  const race = await Promise.all([edit(a, 2), cancel(a, 2)]);
  expect(race.map((r) => r.status).sort()).toEqual([200, 409]);
  if (race[0].status === 200) await cancel(a, 3).expect(200);
  await edit(a, 4).expect(409);
  await cancel(a, 4).expect(409);
}, 15000);
it("protects administration, searches across fields, orders ties and revokes access", async () => {
  const a = await actor(),
    admin = await actor(true);
  const users = "/api/users";
  const toggle = (id: string, active: boolean, h = admin.h) =>
    http.patch(`${users}/${id}/active`).set(h).send({ active });
  await http.get(users).set(a.h).expect(403);
  await toggle(a.id, false, a.h).expect(403);
  await toggle(admin.id, false).expect(403);
  const people = await http.get(users).set(admin.h).expect(200);
  expect(people.body.items[0].passwordHash).toBeUndefined();
  const search = randomUUID();
  const createdAt = new Date();
  await db.serviceRequest.createMany({
    data: [{ title: search }, { description: search }].map((item) => ({
      ...payload,
      ...item,
      ownerId: a.id,
      createdAt,
      priority: "HIGH" as const,
      category: "Technical" as const,
    })),
  });
  const list = (page: number) =>
    http.get(base).set(admin.h).query({
      search,
      status: "PENDING",
      priority: "HIGH",
      category: "Technical",
      page,
      limit: 1,
    });
  const first = (await list(1)).body;
  expect(first.total).toBe(2);
  const id = first.items[0].id;
  expect((await list(2)).body.items[0].id).not.toBe(id);
  expect((await list(1)).body.items[0].id).toBe(id);
  expect((await list(3)).body.items).toEqual([]);
  for (const q of [{ limit: 101 }, { sort: "passwordHash" }, { page: 0 }])
    await http.get(base).set(a.h).query(q).expect(400);
  const change = (status: string, v: number) =>
    http
      .patch(`${base}/${id}/status`)
      .set(admin.h)
      .set("If-Match", String(v))
      .send({ status });
  await change("RESOLVED", 1).expect(409);
  await change("IN_PROGRESS", 1).expect(200);
  await change("RESOLVED", 2).expect(200);
  await toggle(a.id, false).expect(200);
  await http
    .post("/api/auth/login")
    .set(headers)
    .send(a.credentials)
    .expect(401);
  await http.get(base).set(a.h).expect(401);
  await toggle(a.id, true).expect(200);
  await http.get(base).set(a.h).expect(401);
}, 15000);
