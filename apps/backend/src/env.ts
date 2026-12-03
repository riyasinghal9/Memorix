import "dotenv/config";

const DEFAULT_SECRET = "dev_secret_change_me";

if (
  process.env.NODE_ENV === "production" &&
  (process.env.JWT_SECRET ?? DEFAULT_SECRET) === DEFAULT_SECRET
) {
  throw new Error(
    "[startup] JWT_SECRET is not set. Set a strong random secret in your environment before running in production."
  );
}

export const env = {
  PORT: Number(process.env.PORT ?? 4000),
  JWT_SECRET: process.env.JWT_SECRET ?? DEFAULT_SECRET,
  DATABASE_URL: process.env.DATABASE_URL ?? "file:./dev.db",
  RESEND_API_KEY: process.env.RESEND_API_KEY ?? "",
  SENTRY_DSN: process.env.SENTRY_DSN ?? "",
  APP_BASE_URL: process.env.APP_BASE_URL ?? "http://localhost:4000",
  DASHBOARD_BASE_URL: process.env.DASHBOARD_BASE_URL ?? "http://localhost:5173",
  TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID ?? "",
  TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN ?? "",
  TWILIO_PHONE_NUMBER: process.env.TWILIO_PHONE_NUMBER ?? "",
};
