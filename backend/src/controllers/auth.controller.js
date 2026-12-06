const bcrypt = require("bcryptjs");
const User = require("../models/User.model");
const generateToken = require("../utils/generateToken");
const {
  serializeUser,
  isCleanString,
  isValidEmail,
  hashToken,
  generateSecureToken,
  verifyPassword,
  setAuthCookie,
  clearAuthCookie,
} = require("../utils/authHelpers");

async function dispatchEmailWebhook({ to, subject, text }) {
  // Never log raw secrets or passwords; if an email webhook is configured, call it server-side.
  const webhookUrl = process.env.EMAIL_WEBHOOK_URL;
  if (webhookUrl) {
    try {
      await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.EMAIL_API_KEY ? { Authorization: `Bearer ${process.env.EMAIL_API_KEY}` } : {}),
        },
        body: JSON.stringify({ to, subject, text }),
      });
      return true;
    } catch (err) {
      console.error("Email webhook dispatch failed:", err.message);
      return false;
    }
  }
  return false;
}

async function dispatchPasswordResetEmail({ email, resetUrl }) {
  return dispatchEmailWebhook({
    to: email,
    subject: "Chat_Z Password Reset Request",
    text: `Reset your Chat_Z password using this single-use link (expires in 15 minutes): ${resetUrl}`,
  });
}

exports.getProviders = (req, res) => {
  res.json({
    googleEnabled: Boolean(process.env.GOOGLE_CLIENT_ID),
    googleClientId: process.env.GOOGLE_CLIENT_ID || null,
    emailDeliveryConfigured: Boolean(process.env.EMAIL_WEBHOOK_URL),
  });
};

exports.register = async (req, res) => {
  try {
    const { username, email, password, confirmPassword, country } = req.body || {};

    if (!isCleanString(username, 50) || !username.trim()) {
      return res.status(400).json({ message: "A valid username is required" });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: "A valid email address is required" });
    }
    if (!isCleanString(password, 128) || password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({ message: "Passwords do not match" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username.trim();

    const hashedPassword = await bcrypt.hash(password, 10);
    const verifyToken = generateSecureToken();

    // Always assign least-privilege 'user' role on public self-registration
    const user = await User.create({
      username: normalizedUsername,
      email: normalizedEmail,
      password: hashedPassword,
      country: isCleanString(country, 80) ? country.trim() : "",
      isAdmin: false,
      role: "user",
      isEmailVerified: false,
      emailVerificationTokenHash: hashToken(verifyToken),
      emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    const token = generateToken(user._id, user.tokenVersion || 0);
    setAuthCookie(req, res, token);

    res.status(201).json({
      token,
      user: serializeUser(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: "An account with this email or username already exists" });
    }
    res.status(500).json({ message: "Registration failed" });
  }
};

exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select(
      "-password -resetPasswordTokenHash -emailVerificationTokenHash"
    );
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    res.json({ user: serializeUser(user) });
  } catch (error) {
    res.status(500).json({ message: "Failed to load user profile" });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (!isValidEmail(email) || !isCleanString(password, 128) || !password) {
      return res.status(400).json({ message: "Valid email and password are required" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user || !(await verifyPassword(password, user.password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (user.isSuspended) {
      return res.status(403).json({ message: "Your account has been suspended. Please contact support." });
    }

    user.lastSeen = new Date();
    await user.save();

    const token = generateToken(user._id, user.tokenVersion || 0);
    setAuthCookie(req, res, token);

    res.json({
      token,
      user: serializeUser(user),
    });
  } catch (error) {
    res.status(500).json({ message: "Login failed" });
  }
};

exports.logout = async (req, res) => {
  clearAuthCookie(req, res);
  res.json({ message: "Logged out successfully" });
};

exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: "Please provide a valid email address" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    // Always respond with the same generic message to avoid account enumeration
    const genericMessage =
      "If an account exists for that email address, password reset instructions have been issued.";

    if (!user) {
      return res.json({ message: genericMessage });
    }

    const rawToken = generateSecureToken();
    user.resetPasswordTokenHash = hashToken(rawToken);
    user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
    await user.save();

    const baseOrigin =
      process.env.FRONTEND_URL ||
      `${req.headers["x-forwarded-proto"] || req.protocol}://${req.headers["x-forwarded-host"] || req.headers.host}`;
    const resetUrl = `${baseOrigin.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(rawToken)}`;

    await dispatchPasswordResetEmail({ email: user.email, resetUrl });

    return res.json({ message: genericMessage });
  } catch (error) {
    return res.status(500).json({ message: "Unable to process password reset request" });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const { token, password, confirmPassword } = req.body || {};

    if (!isCleanString(token, 256) || !token.trim()) {
      return res.status(400).json({ message: "Reset token is required" });
    }
    if (!isCleanString(password, 128) || password.length < 6) {
      return res.status(400).json({ message: "New password must be at least 6 characters" });
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({ message: "Passwords do not match" });
    }

    const tokenHash = hashToken(token.trim());
    const user = await User.findOne({
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpires: { $gt: new Date() },
    });

    if (!user) {
      return res.status(400).json({ message: "Reset link is invalid or has expired" });
    }

    user.password = await bcrypt.hash(password, 10);
    user.resetPasswordTokenHash = null;
    user.resetPasswordExpires = null;
    user.tokenVersion = (user.tokenVersion || 0) + 1; // Invalidate all existing JWT sessions
    await user.save();

    clearAuthCookie(req, res);
    return res.json({ message: "Password has been reset successfully. You can now sign in." });
  } catch (error) {
    return res.status(500).json({ message: "Failed to reset password" });
  }
};

exports.verifyEmail = async (req, res) => {
  try {
    const token = req.body?.token || req.query?.token;
    if (!isCleanString(token, 256) || !token.trim()) {
      return res.status(400).json({ message: "Verification token is required" });
    }

    const tokenHash = hashToken(token.trim());
    const user = await User.findOne({
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpires: { $gt: new Date() },
    });

    if (!user) {
      return res.status(400).json({ message: "Verification link is invalid or has expired" });
    }

    user.isEmailVerified = true;
    user.emailVerificationTokenHash = null;
    user.emailVerificationExpires = null;
    await user.save();

    return res.json({ message: "Email verified successfully" });
  } catch (error) {
    return res.status(500).json({ message: "Failed to verify email" });
  }
};

exports.resendVerification = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.isEmailVerified) {
      return res.json({ message: "Your email address is already verified." });
    }

    const rawToken = generateSecureToken();
    user.emailVerificationTokenHash = hashToken(rawToken);
    user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await user.save();

    const baseOrigin =
      process.env.FRONTEND_URL ||
      `${req.headers["x-forwarded-proto"] || req.protocol}://${req.headers["x-forwarded-host"] || req.headers.host}`;
    const verifyUrl = `${baseOrigin.replace(/\/$/, "")}/verify-email?token=${encodeURIComponent(rawToken)}`;

    const dispatched = await dispatchEmailWebhook({
      to: user.email,
      subject: "Verify your Chat_Z email address",
      text: `Confirm your Chat_Z email address using this single-use link (expires in 24 hours): ${verifyUrl}`,
    });

    return res.json({
      message: dispatched
        ? "A fresh verification link has been sent to your email address."
        : "Verification token generated. Configure EMAIL_WEBHOOK_URL to enable outbound email delivery.",
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to issue verification email" });
  }
};

exports.googleAuth = async (req, res) => {
  try {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      return res.status(501).json({
        message: "Google OAuth is not configured on this server. Set GOOGLE_CLIENT_ID to enable it.",
      });
    }

    const { credential } = req.body || {};
    if (!isCleanString(credential, 4096) || !credential.trim()) {
      return res.status(400).json({ message: "Google OAuth credential is required" });
    }

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential.trim())}`
    );
    if (!verifyRes.ok) {
      return res.status(401).json({ message: "Invalid Google OAuth token" });
    }

    const payload = await verifyRes.json();
    if (payload.aud !== clientId || payload.email_verified !== "true" || !payload.email) {
      return res.status(401).json({ message: "Google token verification failed" });
    }

    const normalizedEmail = String(payload.email).toLowerCase();
    let user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      const baseName = (payload.name || normalizedEmail.split("@")[0]).replace(/[^a-zA-Z0-9 _.-]/g, "").trim() || "User";
      const uniqueUsername = await User.exists({ username: baseName })
        ? `${baseName}_${generateSecureToken().slice(0, 4)}`
        : baseName;
      const randomPasswordHash = await bcrypt.hash(generateSecureToken(), 10);
      user = await User.create({
        username: uniqueUsername,
        email: normalizedEmail,
        password: randomPasswordHash,
        avatar: typeof payload.picture === "string" && payload.picture.startsWith("https://") ? payload.picture : "",
        isEmailVerified: true,
        isAdmin: false,
        role: "user",
      });
    }

    if (user.isSuspended) {
      return res.status(403).json({ message: "Your account has been suspended. Please contact support." });
    }

    user.lastSeen = new Date();
    await user.save();

    const token = generateToken(user._id, user.tokenVersion || 0);
    setAuthCookie(req, res, token);

    return res.json({
      token,
      user: serializeUser(user),
    });
  } catch (error) {
    return res.status(500).json({ message: "Google sign-in failed" });
  }
};
