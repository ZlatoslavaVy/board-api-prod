import pino from "pino";

const env = process.env.NODE_ENV ?? "development";
const isProduction = env === "production";
const isTest = env === "test";

const logger = pino({
  level: isTest ? "silent" : "info",
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      'res.headers["set-cookie"]',
    ],
    censor: "[REDACTED]",
  },
  ...(!isProduction &&
    !isTest && {
      transport: {
        target: "pino-pretty",
      },
    }),
});

export default logger;