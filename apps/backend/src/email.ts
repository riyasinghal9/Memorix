import { env } from "./env.js";

// Lazy-load Resend only when an API key is present so the server starts
// even without the key configured.
async function getResend() {
  if (!env.RESEND_API_KEY) return null;
  const { Resend } = await import("resend");
  return new Resend(env.RESEND_API_KEY);
}

function fromAddress(): string {
  try {
    const url = new URL(env.APP_BASE_URL);
    return `Memorix <noreply@${url.hostname}>`;
  } catch {
    return "Memorix <noreply@memorix.app>";
  }
}

function unsubscribeFooter(unsubscribeToken: string): string {
  const link = `${env.APP_BASE_URL}/auth/unsubscribe?token=${unsubscribeToken}`;
  return `
    <hr style="margin:32px 0;border:none;border-top:1px solid #eee;" />
    <p style="font-size:12px;color:#999;text-align:center;">
      You're receiving this email because you have a Memorix account.<br/>
      <a href="${link}" style="color:#999;">Unsubscribe from email updates</a>
    </p>
  `;
}

export async function sendVerificationEmail(
  email: string,
  displayName: string | null,
  verifyLink: string
): Promise<void> {
  const resend = await getResend();
  if (!resend) return;

  const name = displayName ?? email;
  await resend.emails.send({
    from: fromAddress(),
    to: email,
    subject: "Verify your Memorix email address",
    html: `
      <h1>Hi ${name}, please verify your email</h1>
      <p>Click the button below to confirm your email address and activate your account.</p>
      <p>
        <a href="${verifyLink}" style="
          display:inline-block;padding:12px 24px;background:#FF6B6B;
          color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;
        ">Verify Email</a>
      </p>
      <p>This link expires in <strong>24 hours</strong>.</p>
      <p>If you didn't create a Memorix account, you can safely ignore this email.</p>
      <p>The Memorix Team</p>
    `,
  });
}

export async function sendWelcomeEmail(
  email: string,
  displayName: string | null,
  unsubscribeToken?: string
): Promise<void> {
  const resend = await getResend();
  if (!resend) return;

  const name = displayName ?? email;
  const footer = unsubscribeToken ? unsubscribeFooter(unsubscribeToken) : "";
  await resend.emails.send({
    from: fromAddress(),
    to: email,
    subject: "Welcome to Memorix!",
    html: `
      <h1>Welcome to Memorix, ${name}!</h1>
      <p>Your account is ready. Start studying smarter with spaced repetition.</p>
      <p>Head to the app to create your first deck and begin your learning journey.</p>
      <p>Happy studying!<br>The Memorix Team</p>
      ${footer}
    `,
  });
}

export async function sendPasswordResetEmail(
  email: string,
  resetLink: string,
  expiryMinutes: number
): Promise<void> {
  const resend = await getResend();
  if (!resend) return;

  await resend.emails.send({
    from: fromAddress(),
    to: email,
    subject: "Reset your Memorix password",
    html: `
      <h1>Password Reset Request</h1>
      <p>We received a request to reset your Memorix password.</p>
      <p>
        <a href="${resetLink}" style="
          display:inline-block;padding:12px 24px;background:#6C63FF;
          color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;
        ">Reset Password</a>
      </p>
      <p>This link expires in <strong>${expiryMinutes} minutes</strong>.</p>
      <p>If you didn't request this, you can safely ignore this email.</p>
      <p>The Memorix Team</p>
    `,
  });
}

export async function sendInactivityReminderEmail(
  email: string,
  displayName: string | null,
  daysSince: number,
  unsubscribeToken: string
): Promise<void> {
  const resend = await getResend();
  if (!resend) return;

  const name = displayName ?? "there";
  await resend.emails.send({
    from: fromAddress(),
    to: email,
    subject: `Hey ${name}, your cards miss you!`,
    html: `
      <h1>It's been ${daysSince} days!</h1>
      <p>Hi ${name},</p>
      <p>You haven't studied in ${daysSince} days. Your spaced repetition schedule is waiting for you!</p>
      <p>Jump back in to keep your streak alive and reinforce what you've learned.</p>
      <p>The Memorix Team</p>
      ${unsubscribeFooter(unsubscribeToken)}
    `,
  });
}

export async function sendWeeklyProgressEmail(
  email: string,
  displayName: string | null,
  stats: { cardsReviewed: number; streak: number; accuracy: number },
  unsubscribeToken: string
): Promise<void> {
  const resend = await getResend();
  if (!resend) return;

  const name = displayName ?? "there";
  await resend.emails.send({
    from: fromAddress(),
    to: email,
    subject: "Your Memorix weekly progress report",
    html: `
      <h1>Weekly Progress for ${name}</h1>
      <table style="border-collapse:collapse;width:300px;">
        <tr>
          <td style="padding:8px;border:1px solid #ddd;">Cards Reviewed</td>
          <td style="padding:8px;border:1px solid #ddd;font-weight:bold;">${stats.cardsReviewed}</td>
        </tr>
        <tr>
          <td style="padding:8px;border:1px solid #ddd;">Current Streak</td>
          <td style="padding:8px;border:1px solid #ddd;font-weight:bold;">${stats.streak} days</td>
        </tr>
        <tr>
          <td style="padding:8px;border:1px solid #ddd;">Accuracy</td>
          <td style="padding:8px;border:1px solid #ddd;font-weight:bold;">${stats.accuracy}%</td>
        </tr>
      </table>
      <p>Keep it up! Consistency is the key to long-term memory retention.</p>
      <p>The Memorix Team</p>
      ${unsubscribeFooter(unsubscribeToken)}
    `,
  });
}
