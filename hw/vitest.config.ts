import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    env: {
      NODE_ENV: "test",
      JWT_SECRET: "test-jwt-secret-key-at-least-256-bits-long",
      ALLOWED_ORIGINS: "http://localhost:5173,http://localhost:3000",
      DATABASE_URL: "postgresql://test:test@localhost:5432/test",
    },
  },
});
