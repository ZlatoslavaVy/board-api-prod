import { beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import request from "supertest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    user: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    refreshToken: {
      create: vi.fn(),
      deleteMany: vi.fn(),
    },
  },
}));

vi.mock("../prisma/client.ts", () => ({
  default: prismaMock,
}));

import app from "../app.ts";
import { generateTokens } from "../src/controllers/auth.controller.ts";

describe("Unit: tokens and password hashing", () => {
  it("generateTokens creates valid access (15m) and refresh (7d) tokens", () => {
    const { accessToken, refreshToken } = generateTokens(42);

    const accessPayload = jwt.verify(
      accessToken,
      process.env.JWT_SECRET!,
    ) as jwt.JwtPayload;
    const refreshPayload = jwt.verify(
      refreshToken,
      process.env.JWT_SECRET!,
    ) as jwt.JwtPayload;

    expect(accessPayload.sub).toBe("42");
    expect(accessPayload.type).toBe("access");
    expect(accessPayload.exp! - accessPayload.iat!).toBe(15 * 60);
    expect(refreshPayload.type).toBe("refresh");
  });

  it("bcrypt hashes password and verifies it correctly", async () => {
    const hash = await bcrypt.hash("secret123", 10);

    expect(hash).not.toBe("secret123");
    expect(await bcrypt.compare("secret123", hash)).toBe(true);
    expect(await bcrypt.compare("wrong-password", hash)).toBe(false);
  });
});

describe("Integration: Auth endpoints", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("POST /auth/register returns 201 and tokens for valid data", async () => {
    prismaMock.user.findFirst.mockResolvedValueOnce(null);
    prismaMock.user.create.mockResolvedValueOnce({
      id: 1,
      username: "ivan_petrenko",
      email: "ivan@example.com",
      name: "Іван",
    });
    prismaMock.refreshToken.create.mockResolvedValueOnce({});

    const res = await request(app).post("/auth/register").send({
      username: "ivan_petrenko",
      email: "ivan@example.com",
      password: "secret123",
      name: "Іван",
    });

    expect(res.status).toBe(201);
    expect(res.body.user.username).toBe("ivan_petrenko");
    expect(res.body.user).not.toHaveProperty("password");
    expect(res.body).toHaveProperty("accessToken");
    expect(res.body).toHaveProperty("refreshToken");
  });

  it("POST /auth/login returns 401 for an invalid password", async () => {
    const hashedPassword = await bcrypt.hash("correct123", 10);
    prismaMock.user.findUnique.mockResolvedValueOnce({
      id: 1,
      username: "ivan_petrenko",
      email: "ivan@example.com",
      name: "Іван",
      password: hashedPassword,
    });

    const res = await request(app).post("/auth/login").send({
      username: "ivan_petrenko",
      password: "wrong_password",
    });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Invalid credentials");
  });
});

describe("Integration: Helmet & CORS", () => {
  it("adds Helmet security headers and hides X-Powered-By", async () => {
    const res = await request(app).get("/api-docs/");

    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(res.headers).not.toHaveProperty("x-powered-by");
  });

  it("CORS allows origin from ALLOWED_ORIGINS and blocks unknown with 403", async () => {
    const allowed = await request(app)
      .get("/api-docs/")
      .set("Origin", "http://localhost:5173");
    expect(allowed.headers["access-control-allow-origin"]).toBe(
      "http://localhost:5173",
    );

    const blocked = await request(app)
      .get("/api-docs/")
      .set("Origin", "https://evil.example.com");
    expect(blocked.status).toBe(403);
  });
});
