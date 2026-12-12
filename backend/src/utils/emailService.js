const nodemailer = require("nodemailer");

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASSWORD || process.env.SMTP_PASS;
  const port = Number(process.env.SMTP_PORT || 587);

  if (!host || !user || !pass || !Number.isInteger(port) || port < 1 || port > 65535) {
    return null;
  }

  return {
    host,
    port,
    secure: process.env.SMTP_SECURE
      ? process.env.SMTP_SECURE.toLowerCase() === "true"
      : port === 465,
    auth: { user, pass },
    from: process.env.EMAIL_FROM?.trim() || user,
  };
}

function isEmailDeliveryConfigured() {
  if (process.env.RESEND_API_KEY?.trim()) {
    return true;
  }

  return Boolean(getSmtpConfig() || process.env.EMAIL_WEBHOOK_URL?.trim());
}

async function sendAuthEmail({ to, subject, text, html }) {
  const resendApiKey = process.env.RESEND_API_KEY?.trim();

  if (resendApiKey) {
    const from = process.env.EMAIL_FROM?.trim();
    if (!from) {
      throw new Error("EMAIL_FROM is required when RESEND_API_KEY is configured");
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to, subject, html, text }),
    });

    if (!response.ok) {
      throw new Error(`Resend API returned HTTP ${response.status}`);
    }
    return;
  }

  const smtp = getSmtpConfig();

  if (smtp) {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: smtp.auth,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
    const result = await transporter.sendMail({
      from: `Chat_Z <${smtp.from}>`,
      to,
      subject,
      text,
      html,
    });

    if (!result.accepted?.length || result.rejected?.length) {
      throw new Error("SMTP server did not accept the email");
    }
    return;
  }

  const webhookUrl = process.env.EMAIL_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.EMAIL_API_KEY ? { Authorization: `Bearer ${process.env.EMAIL_API_KEY}` } : {}),
      },
      body: JSON.stringify({ to, subject, text, html }),
    });
    if (!response.ok) {
      throw new Error(`Email webhook returned HTTP ${response.status}`);
    }
    return;
  }

  throw new Error("Email delivery is not configured");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

function createAuthEmailHtml({ heading, description, actionLabel, actionUrl, expiry }) {
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#f4f7fb;font-family:Arial,Helvetica,sans-serif;color:#17233b;">
    <div style="max-width:560px;margin:32px auto;padding:32px 24px;background:#ffffff;border:1px solid #e4eaf2;border-radius:12px;">
      <div style="font-size:20px;font-weight:700;color:#174ea6;margin-bottom:24px;">Chat_Z</div>
      <h1 style="font-size:22px;line-height:1.3;margin:0 0 14px;">${escapeHtml(heading)}</h1>
      <p style="font-size:15px;line-height:1.6;color:#4b5870;margin:0 0 24px;">${escapeHtml(description)}</p>
      <p style="margin:0 0 24px;">
        <a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:12px 20px;background:#1769e0;color:#ffffff;text-decoration:none;border-radius:7px;font-size:15px;font-weight:600;">${escapeHtml(actionLabel)}</a>
      </p>
      <p style="font-size:13px;line-height:1.6;color:#68758a;margin:0 0 12px;">${escapeHtml(expiry)}</p>
      <p style="font-size:13px;line-height:1.6;color:#68758a;margin:0;">If you did not request this, you can safely ignore this email.</p>
    </div>
  </body>
</html>`;
}

async function sendPasswordResetEmail(email, resetUrl) {
  const expiry = "This single-use link expires in 15 minutes.";
  await sendAuthEmail({
    to: email,
    subject: "Reset your Chat_Z password",
    text: `We received a request to reset your Chat_Z password. Use this single-use link within 15 minutes: ${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
    html: createAuthEmailHtml({
      heading: "Reset your password",
      description: "We received a request to reset the password for your Chat_Z account.",
      actionLabel: "Reset password",
      actionUrl: resetUrl,
      expiry,
    }),
  });
}

async function sendVerificationEmail(email, verificationUrl) {
  const expiry = "This verification link expires in 24 hours.";
  await sendAuthEmail({
    to: email,
    subject: "Verify your Chat_Z email address",
    text: `Confirm your Chat_Z email address using this single-use link within 24 hours: ${verificationUrl}\n\nIf you did not create this account, you can safely ignore this email.`,
    html: createAuthEmailHtml({
      heading: "Verify your email address",
      description: "Confirm your email address to keep your Chat_Z account details up to date.",
      actionLabel: "Verify email address",
      actionUrl: verificationUrl,
      expiry,
    }),
  });
}

module.exports = {
  isEmailDeliveryConfigured,
  sendPasswordResetEmail,
  sendVerificationEmail,
};
