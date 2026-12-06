import { useState } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { Lock, KeyRound, Eye, EyeOff, ArrowLeft, CheckCircle2, AlertCircle } from "lucide-react";
import api from "../api/axios";
import { Button } from "../components/ui/Primitives";

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialToken = searchParams.get("token") || "";

  const [token, setToken] = useState(initialToken);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!token.trim()) {
      setError("A valid password reset token is required.");
      return;
    }
    if (password.length < 6) {
      setError("New password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const { data } = await api.post("/auth/reset-password", {
        token: token.trim(),
        password,
        confirmPassword,
      });
      setSuccess(data.message || "Password reset successfully.");
      setTimeout(() => navigate("/", { replace: true }), 1800);
    } catch (err) {
      setError(err.response?.data?.message || "Reset link is invalid or has expired.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        backgroundColor: "var(--bg-canvas)",
      }}
    >
      <div className="cz-surface" style={{ width: "100%", maxWidth: 420, padding: 28, display: "flex", flexDirection: "column", gap: 18 }}>
        <Link
          to="/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: "var(--text-xs)",
            color: "var(--text-secondary)",
            textDecoration: "none",
            fontWeight: 500,
          }}
        >
          <ArrowLeft size={14} /> Back to sign in
        </Link>

        <div>
          <h1 style={{ fontSize: "var(--text-xl)", marginBottom: 6 }}>Set a new password</h1>
          <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", lineHeight: 1.5 }}>
            Your reset link is single-use and invalidates previous sessions once completed.
          </p>
        </div>

        {success && (
          <div className="cz-alert cz-alert-success" role="status">
            <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{success}</span>
          </div>
        )}

        {error && (
          <div className="cz-alert cz-alert-error" role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }} noValidate>
          {!initialToken && (
            <div className="cz-field">
              <label className="cz-label" htmlFor="reset-token">
                Reset token
              </label>
              <div className="cz-input-wrap">
                <span className="cz-input-icon-left">
                  <KeyRound size={15} />
                </span>
                <input
                  id="reset-token"
                  type="text"
                  className="cz-input cz-input-has-icon-left"
                  placeholder="Paste your reset token"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  disabled={loading}
                  required
                />
              </div>
            </div>
          )}

          <div className="cz-field">
            <label className="cz-label" htmlFor="reset-password">
              New password
            </label>
            <div className="cz-input-wrap">
              <span className="cz-input-icon-left">
                <Lock size={15} />
              </span>
              <input
                id="reset-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                className="cz-input cz-input-has-icon-left cz-input-has-icon-right"
                placeholder="Minimum 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                required
              />
              <span className="cz-input-icon-right">
                <button
                  type="button"
                  className="cz-btn cz-btn-ghost cz-btn-icon"
                  style={{ width: 28, height: 28, minHeight: 28 }}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </span>
            </div>
          </div>

          <div className="cz-field">
            <label className="cz-label" htmlFor="reset-confirm">
              Confirm new password
            </label>
            <div className="cz-input-wrap">
              <span className="cz-input-icon-left">
                <Lock size={15} />
              </span>
              <input
                id="reset-confirm"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                className="cz-input cz-input-has-icon-left"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={loading}
                required
              />
            </div>
          </div>

          <Button type="submit" variant="primary" loading={loading} style={{ width: "100%" }}>
            Reset password
          </Button>
        </form>
      </div>
    </div>
  );
}
