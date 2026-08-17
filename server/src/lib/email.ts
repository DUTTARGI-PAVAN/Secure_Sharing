import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM_EMAIL = "onboarding@resend.dev"; // Resend's test sender — works without domain setup

export async function sendWelcomeEmail(to: string, name: string) {
  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to,
      subject: "Welcome to Secure File Share!",
      html: `
        <div style="font-family: sans-serif; max-width: 480px; margin: auto;">
          <h2>Welcome, ${name || "there"}! 👋</h2>
          <p>Your account has been created successfully. You can now upload, organize, and securely share files.</p>
          <p>Happy sharing!</p>
        </div>
      `,
    });
  } catch (err) {
    console.error("Failed to send welcome email:", err);
    // Don't throw — email failure shouldn't break signup
  }
}

export async function sendShareNotificationEmail(
  to: string,
  fileName: string,
  shareUrl: string,
  hasPassword: boolean
) {
  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to,
      subject: `A file was shared with you: ${fileName}`,
      html: `
        <div style="font-family: sans-serif; max-width: 480px; margin: auto;">
          <h2>📄 A file has been shared with you</h2>
          <p><strong>${fileName}</strong> is ready for you to download.</p>
          ${hasPassword ? "<p>🔒 This file is password-protected — the sender should provide the password separately.</p>" : ""}
          <a href="${shareUrl}" style="display: inline-block; background: black; color: white; padding: 10px 20px; border-radius: 6px; text-decoration: none; margin-top: 12px;">
            View & Download
          </a>
        </div>
      `,
    });
  } catch (err) {
    console.error("Failed to send share notification email:", err);
  }
}