import { useState } from "react";
import { Link } from "react-router-dom";
import { Mail, ArrowLeft, CheckCircle2, AlertCircle } from "lucide-react";
import api from "../api/axios";
import { Button } from "../components/ui/Primitives";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      setError("Please enter your registered email address.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");
    try {
      const { data } = await api.post("/auth/forgot-password", { email: email.trim() });
      setMessage(
        data.message ||
          "If an account exists for that email address, password reset instructions have been issued."
      );
    } catch (err) {
      setError(err.response?.data?.message || "Unable to submit password reset request.");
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
          <h1 style={{ fontSize: "var(--text-xl)", marginBottom: 6 }}>Reset your password</h1>
          <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", lineHeight: 1.5 }}>
            Enter the email address associated with your account and we will issue a single-use reset link.
          </p>
        </div>

        {message && (
          <div className="cz-alert cz-alert-success" role="status">
            <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{message}</span>
          </div>
        )}

        {error && (
          <div className="cz-alert cz-alert-error" role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }} noValidate>
          <div className="cz-field">
            <label className="cz-label" htmlFor="forgot-email">
              Email address
            </label>
            <div className="cz-input-wrap">
              <span className="cz-input-icon-left">
                <Mail size={15} />
              </span>
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                className="cz-input cz-input-has-icon-left"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
                required
              />
            </div>
          </div>

          <Button type="submit" variant="primary" loading={loading} style={{ width: "100%" }}>
            Send reset link
          </Button>
        </form>

        <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", textAlign: "center" }}>
          Already have a reset token?{" "}
          <Link to="/reset-password" style={{ color: "var(--accent)", textDecoration: "none", fontWeight: 500 }}>
            Enter reset token
          </Link>
        </div>
      </div>
    </div>
  );
}