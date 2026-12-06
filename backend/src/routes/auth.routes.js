const router = require("express").Router();
const {
  getProviders,
  register,
  login,
  logout,
  getMe,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerification,
  googleAuth,
} = require("../controllers/auth.controller");
const auth = require("../middlewares/auth.middleware");
const { authRateLimiter, passwordResetLimiter } = require("../middlewares/rateLimit.middleware");

router.get("/providers", getProviders);
router.post("/register", authRateLimiter, register);
router.post("/login", authRateLimiter, login);
router.post("/logout", logout);
router.post("/google", authRateLimiter, googleAuth);
router.get("/me", auth, getMe);
router.post("/forgot-password", passwordResetLimiter, forgotPassword);
router.post("/reset-password", passwordResetLimiter, resetPassword);
router.post("/verify-email", authRateLimiter, verifyEmail);
router.post("/resend-verification", auth, passwordResetLimiter, resendVerification);

module.exports = router;
