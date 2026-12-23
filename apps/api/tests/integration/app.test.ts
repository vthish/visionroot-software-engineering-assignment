import { it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "../../src/db/client.js";
import { account, actor, base, payload, headers, http } from "../helpers.js";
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

it("tracks timestamps, version and final states through HTTP", async () => {
  const user = await actor(),
    staff = await actor(true);
  await http.get(base).expect(401);
  const { body: created } = await http
    .post(base)
    .set(user.h)
    .send(payload)
    .expect(201);
  expect(created).toMatchObject({
    ...payload,
    version: 1,
    status: "PENDING",
    ownerId: user.id,
  });
  expect(Date.parse(created.createdAt)).toBeGreaterThan(0);
  expect(created.owner).toEqual({
    name: "Avery",
    email: user.credentials.email,
  });
  const url = `${base}/${created.id}`;
  const patch = (v: number, h = staff.h) =>
    http.patch(`${url}/status`).set(h).set("If-Match", String(v));
  await http
    .patch(url)
    .set(staff.h)
    .set("If-Match", "1")
    .send({ title: "Denied" })
    .expect(403);
  await http
    .patch(url)
    .set(user.h)
    .send({ title: "Missing version" })
    .expect(400);
  const { body: started } = await patch(1)
    .send({ status: "IN_PROGRESS" })
    .expect(200);
  expect(started.createdAt).toBe(created.createdAt);
  expect(Date.parse(started.updatedAt)).toBeGreaterThan(
    Date.parse(created.updatedAt),
  );
  expect(started.version).toBe(2);
  await http
    .patch(url)
    .set(user.h)
    .set("If-Match", "2")
    .send({ title: "Denied" })
    .expect(409);
  await patch(2, user.h).send({ status: "CANCELLED" }).expect(200);
  for (const status of ["PENDING", "IN_PROGRESS", "RESOLVED"])
    await patch(3).send({ status }).expect(409);
  expect((await http.get(url).set(user.h).expect(200)).body.status).toBe(
    "CANCELLED",
  );
}, 15000);

it("counts individual filters and returns safe validation errors", async () => {
  const user = await actor();
  await http.post(base).set(user.h).send(payload).expect(201);
  await http
    .post(base)
    .set(user.h)
    .send({ ...payload, priority: "LOW", category: "Billing" })
    .expect(201);
  for (const [key, value, total] of [
    ["category", "Billing", 1],
    ["priority", "HIGH", 1],
    ["status", "PENDING", 2],
    ["status", "RESOLVED", 0],
  ] as const) {
    const { body } = await http
      .get(base)
      .set(user.h)
      .query({ [key]: value, limit: 1 })
      .expect(200);
    expect(body).toMatchObject({ page: 1, limit: 1, total, totalPages: total });
    if (total) expect(body.items[0][key]).toBe(value);
  }
  const { body } = await http
    .post(base)
    .set(user.h)
    .send({ ...payload, title: " " })
    .expect(400);
  expect(Object.keys(body).sort()).toEqual(["code", "fieldErrors", "message"]);
  expect(body.fieldErrors.title.length).toBeGreaterThan(0);
  await http.get(`${base}/%ZZ`).set(user.h).expect(400);
}, 15000);
