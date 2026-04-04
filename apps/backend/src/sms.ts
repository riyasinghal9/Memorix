import { env } from "./env.js";

/** Returns a Twilio client if all 3 credentials are set, null otherwise. */
function getTwilioClient() {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER } = env;
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_PHONE_NUMBER) return null;
  return import("twilio").then(({ default: twilio }) =>
    twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
  );
}

/**
 * Send an SMS via Twilio.
 * Gracefully no-ops if Twilio credentials are not configured.
 */
export async function sendSms(to: string, body: string): Promise<void> {
  const clientPromise = getTwilioClient();
  if (!clientPromise) return;
  const client = await clientPromise;
  await client.messages.create({
    from: env.TWILIO_PHONE_NUMBER,
    to,
    body,
  });
}

/**
 * Send a 6-digit OTP to a phone number.
 * Returns the plain OTP string.
 */
export async function sendOtpSms(to: string, otp: string): Promise<void> {
  await sendSms(to, `Your Memorix verification code is: ${otp}. Valid for 10 minutes. Do not share this code.`);
}
