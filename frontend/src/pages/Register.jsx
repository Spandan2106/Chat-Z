import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { User, Mail, Lock, Globe, Eye, EyeOff, AlertCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { countries } from "../constants.js";
import { Button } from "../components/ui/Primitives";

export default function Register() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [country, setCountry] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!username.trim() || !email.trim() || !password || !confirmPassword) {
      setError("Please fill in all required fields.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const result = await register(username.trim(), email.trim(), password, confirmPassword, country.trim());
      toast.success(
        result.emailVerificationSent
          ? "Account created. A verification link has been sent to your email."
          : "Account created. Email verification could not be sent; you can request a new link from your profile."
      );
      navigate("/users", { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || "Unable to create account.");
      setLoading(false);
    }
  };

  return (
    <div className="cz-auth-shell">
      <div className="cz-auth-brand-pane">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div className="cz-rail-brand" style={{ marginBottom: 0, cursor: "default" }}>
            <img src="/logo.jpeg" alt="" />
          </div>
          <span style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 700 }}>
            Chat_Z
          </span>
        </div>

        <div style={{ maxWidth: 440, display: "flex", flexDirection: "column", gap: 16 }}>
          <h1 style={{ fontSize: "clamp(1.75rem, 2.8vw, 2.25rem)", lineHeight: 1.2 }}>
            Create your Chat_Z workspace account.
          </h1>
          <p style={{ fontSize: "var(--text-base)", color: "var(--text-secondary)", lineHeight: 1.65 }}>
            Start direct conversations, collaborate in groups, manage privacy preferences, and reach customer support in real time.
          </p>
        </div>

        <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
          Protected by server-side password hashing and session verification.
        </div>
      </div>

      <div className="cz-auth-form-pane">
        <div className="cz-auth-card">
          <div>
            <h2 style={{ fontSize: "var(--text-xl)", marginBottom: 4 }}>Create an account</h2>
            <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)" }}>
              Enter your details to get started with Chat_Z.
            </p>
          </div>

          {error && (
            <div className="cz-alert cz-alert-error" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }} noValidate>
            <div className="cz-field">
              <label className="cz-label" htmlFor="reg-username">
                Username
              </label>
              <div className="cz-input-wrap">
                <span className="cz-input-icon-left">
                  <User size={15} />
                </span>
                <input
                  id="reg-username"
                  type="text"
                  autoComplete="username"
                  className="cz-input cz-input-has-icon-left"
                  placeholder="Alex Morgan"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={loading}
                  required
                />
              </div>
            </div>

            <div className="cz-field">
              <label className="cz-label" htmlFor="reg-email">
                Email address
              </label>
              <div className="cz-input-wrap">
                <span className="cz-input-icon-left">
                  <Mail size={15} />
                </span>
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  className="cz-input cz-input-has-icon-left"
                  placeholder="alex@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  required
                />
              </div>
            </div>

            <div className="cz-field">
              <label className="cz-label" htmlFor="reg-password">
                Password
              </label>
              <div className="cz-input-wrap">
                <span className="cz-input-icon-left">
                  <Lock size={15} />
                </span>
                <input
                  id="reg-password"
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
              <label className="cz-label" htmlFor="reg-confirm">
                Confirm password
              </label>
              <div className="cz-input-wrap">
                <span className="cz-input-icon-left">
                  <Lock size={15} />
                </span>
                <input
                  id="reg-confirm"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  className="cz-input cz-input-has-icon-left"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={loading}
                  required
                />
              </div>
            </div>

            <div className="cz-field">
              <label className="cz-label" htmlFor="reg-country">
                Country (optional)
              </label>
              <div className="cz-input-wrap">
                <span className="cz-input-icon-left">
                  <Globe size={15} />
                </span>
                <select
                  id="reg-country"
                  className="cz-select cz-input-has-icon-left"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  disabled={loading}
                >
                  <option value="">Select country</option>
                  {countries.map((c) => (
                    <option key={c.code} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <Button type="submit" variant="primary" loading={loading} style={{ width: "100%", marginTop: 4 }}>
              Create account
            </Button>
          </form>

          <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", textAlign: "center" }}>
            Already have an account?{" "}
            <Link to="/" style={{ color: "var(--accent)", fontWeight: 500, textDecoration: "none" }}>
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
