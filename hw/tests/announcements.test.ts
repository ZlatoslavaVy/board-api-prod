import fs from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

const FAKE_URL =
  "https://res.cloudinary.com/demo/image/upload/v1/announcements/bike.png";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    announcement: {
      create: vi.fn(),
    },
  },
}));

vi.mock("../prisma/client.ts", () => ({
  default: prismaMock,
}));

vi.mock("cloudinary", () => ({
  v2: {
    config: vi.fn(),
    uploader: {
      upload: vi.fn(async () => ({
        secure_url: FAKE_URL,
        public_id: "announcements/bike",
      })),
      destroy: vi.fn(),
    },
  },
}));

import app from "../app.ts";
import { generateTokens } from "../src/controllers/auth.controller.ts";
import { UPLOAD_DIR } from "../src/middleware/upload.ts";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const getTempFiles = () =>
  fs.readdirSync(UPLOAD_DIR).filter((file) => file !== ".gitkeep");

describe("POST /announcements photo upload", () => {
  const { accessToken } = generateTokens(1);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uploads photo to Cloudinary, saves URL and removes temp file", async () => {
    prismaMock.announcement.create.mockResolvedValueOnce({
      id: 1,
      title: "Продам велосипед",
      description: "Trek у відмінному стані, розмір рами L",
      price: 8500,
      category: "sale",
      imageUrl: FAKE_URL,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      user: {
        id: 1,
        username: "ivan_petrenko",
        email: "ivan@example.com",
        name: "Іван",
      },
    });

    const res = await request(app)
      .post("/announcements")
      .set("Authorization", `Bearer ${accessToken}`)
      .field("title", "Продам велосипед")
      .field("description", "Trek у відмінному стані, розмір рами L")
      .field("price", "8500")
      .field("category", "sale")
      .attach("image", PNG, "bike.png");

    expect(res.status).toBe(201);
    expect(res.body.imageUrl).toBe(FAKE_URL);
    expect(getTempFiles()).toEqual([]);
  });

  it("rejects SVG/non-image files with 400 and leaves no temp files", async () => {
    const res = await request(app)
      .post("/announcements")
      .set("Authorization", `Bearer ${accessToken}`)
      .field("title", "Продам велосипед")
      .field("description", "Trek у відмінному стані, розмір рами L")
      .field("price", "8500")
      .field("category", "sale")
      .attach("image", Buffer.from("<svg></svg>"), {
        filename: "xss.svg",
        contentType: "image/svg+xml",
      });

    expect(res.status).toBe(400);
    expect(getTempFiles()).toEqual([]);
  });
});
