import { expect, it } from "vitest";
import request from "supertest";
import { app } from "./app.js";
it("reports health without configuration", async () => {
  expect((await request(app).get("/api/health").expect(200)).body).toEqual({
    status: "ok",
  });
});
