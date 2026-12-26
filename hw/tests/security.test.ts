import { describe, expect, it, vi } from "vitest";
import request from "supertest";

vi.mock("../prisma/client.ts", () => ({ default: {} }));

import app from "../app.ts";

describe("Rate limiting on /auth", () => {
  it("returns 429 after 10 requests from the same IP", async () => {
    for (let i = 0; i < 10; i++) {
      const res = await request(app).post("/auth/login").send({});
      expect(res.status).toBe(400);
    }

    const blocked = await request(app).post("/auth/login").send({});
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe(
      "Too many requests, please try again later",
    );
  });

  it("does not limit routes outside /auth", async () => {
    const res = await request(app).get("/api-docs/");
    expect(res.status).toBe(200);
  });
});
