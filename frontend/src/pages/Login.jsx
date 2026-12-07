import { useState, useEffect, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff, AlertCircle, ShieldCheck, MessageSquare, Headphones } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../api/axios";
import { Button } from "../components/ui/Primitives";

export default function Login() {
  const { login, loginAdmin, loginSupport, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [loginType, setLoginType] = useState("user"); // 'user' | 'support' | 'admin'
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleClientId, setGoogleClientId] = useState(null);
  const [googleProviderStatus, setGoogleProviderStatus] = useState("loading");
  const googleBtnRef = useRef(null);

  useEffect(() => {
    let active = true;
    api
      .get("/auth/providers")
      .then((res) => {
        if (active && res.data?.googleEnabled && res.data?.googleClientId) {
          setGoogleClientId(res.data.googleClientId);
        }
        if (active) setGoogleProviderStatus(res.data?.googleEnabled ? "available" : "unconfigured");
      })
      .catch(() => {
        if (active) setGoogleProviderStatus("error");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!googleClientId || loginType !== "user" || !googleBtnRef.current) return;
    const renderGoogle = () => {
      if (loginType !== "user" || !window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response) => {
          if (!response?.credential) return;
          setLoading(true);
          setError("");
          try {
            await loginWithGoogle(response.credential);
            navigate("/users", { replace: true });
          } catch (err) {
            setError(err.response?.data?.message || "Google sign-in failed");
            setLoading(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: "outline",
        size: "large",
        width: 360,
      });
    };

    if (window.google?.accounts?.id) {
      renderGoogle();
      return () => {};
    }

    let script = document.getElementById("google-identity-services");
    if (!script) {
      script = document.createElement("script");
      script.id = "google-identity-services";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onerror = () => setError("Google sign-in could not be loaded. Please try again later.");
      document.body.appendChild(script);
    }
    script.addEventListener("load", renderGoogle, { once: true });
    return () => script.removeEventListener("load", renderGoogle);
  }, [googleClientId, loginType, loginWithGoogle, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Please enter both your email address and password.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      if (loginType === "admin") {
        await loginAdmin(trimmedEmail, password);
        navigate("/admin", { replace: true });
      } else if (loginType === "support") {
        await loginSupport(trimmedEmail, password);
        navigate("/support", { replace: true });
      } else {
        const res = await login(trimmedEmail, password);
        const role = res?.user?.role;
        if (role === "admin") navigate("/admin", { replace: true });
        else if (role === "support") navigate("/support", { replace: true });
        else navigate("/users", { replace: true });
      }
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.error || "Invalid email or password.");
      setLoading(false);
    }
  };

  return (
    <div className="cz-auth-shell">
      {/* Left Brand Column */}
      <div className="cz-auth-brand-pane">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div className="cz-rail-brand" style={{ marginBottom: 0, cursor: "default" }}>
            <img src="/logo.jpeg" alt="" />
          </div>
          <span style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 700 }}>
            Chat_Z
          </span>
        </div>

        <div style={{ maxWidth: 460, display: "flex", flexDirection: "column", gap: 20 }}>
          <h1 style={{ fontSize: "clamp(1.75rem, 2.8vw, 2.35rem)", lineHeight: 1.2 }}>
            Clear, real-time messaging for teams and support.
          </h1>
          <p style={{ fontSize: "var(--text-base)", color: "var(--text-secondary)", lineHeight: 1.65 }}>
            Direct conversations, structured group channels, live customer support, and administrative controls in one unified workspace.
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 8 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <MessageSquare size={18} color="var(--accent)" style={{ marginTop: 2, flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: "var(--text-sm)", fontWeight: 600 }}>Instant messaging and groups</div>
                <div style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                  Real-time delivery, read receipts, replies, reactions, and role-managed groups.
                </div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <Headphones size={18} color="var(--accent)" style={{ marginTop: 2, flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: "var(--text-sm)", fontWeight: 600 }}>Live customer support desk</div>
                <div style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                  Two-way real-time conversations and ticket resolution synced across agents and users.
                </div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <ShieldCheck size={18} color="var(--accent)" style={{ marginTop: 2, flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: "var(--text-sm)", fontWeight: 600 }}>Role-based security</div>
                <div style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                  Server-verified sessions, mutual user blocking, and audited moderation tools.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", display: "flex", gap: 16 }}>
          <span>Chat_Z Platform</span>
          <span>·</span>
          <Link to="/about" style={{ color: "var(--text-secondary)", textDecoration: "none" }}>
            About
          </Link>
          <span>·</span>
          <Link to="/team" style={{ color: "var(--text-secondary)", textDecoration: "none" }}>
            Team
          </Link>
        </div>
      </div>

      {/* Right Form Column */}
      <div className="cz-auth-form-pane">
        <div className="cz-auth-card">
          <div>
            <h2 style={{ fontSize: "var(--text-xl)", marginBottom: 4 }}>Sign in to Chat_Z</h2>
            <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)" }}>
              Choose your workspace role and enter your account credentials.
            </p>
          </div>

          <div className="cz-segmented" role="tablist" aria-label="Account type">
            {[
              { id: "user", label: "Member" },
              { id: "support", label: "Support" },
              { id: "admin", label: "Admin" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={loginType === tab.id}
                className={`cz-segmented-btn ${loginType === tab.id ? "active" : ""}`}
                onClick={() => {
                  setLoginType(tab.id);
                  setError("");
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="cz-alert cz-alert-error" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }} noValidate>
            <div className="cz-field">
              <label className="cz-label" htmlFor="login-email">
                Email address
              </label>
              <div className="cz-input-wrap">
                <span className="cz-input-icon-left">
                  <Mail size={15} />
                </span>
                <input
                  id="login-email"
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

            <div className="cz-field">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label className="cz-label" htmlFor="login-password">
                  Password
                </label>
                {loginType === "user" && (
                  <Link
                    to="/forgot-password"
                    style={{ fontSize: "var(--text-xs)", color: "var(--accent)", textDecoration: "none", fontWeight: 500 }}
                  >
                    Forgot password?
                  </Link>
                )}
              </div>
              <div className="cz-input-wrap">
                <span className="cz-input-icon-left">
                  <Lock size={15} />
                </span>
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  className="cz-input cz-input-has-icon-left cz-input-has-icon-right"
                  placeholder="Enter your password"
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

            <Button type="submit" variant="primary" loading={loading} style={{ width: "100%", marginTop: 4 }}>
              {loginType === "admin"
                ? "Sign in as Administrator"
                : loginType === "support"
                ? "Sign in to Support Desk"
                : "Sign in"}
            </Button>
          </form>

          {loginType === "user" && googleClientId && (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 12, color: "var(--text-muted)", fontSize: "var(--text-xs)" }}>
                <div className="cz-divider" />
                <span style={{ whiteSpace: "nowrap" }}>or continue with</span>
                <div className="cz-divider" />
              </div>
              <div ref={googleBtnRef} style={{ display: "flex", justifyContent: "center" }} />
            </>
          )}
          {loginType === "user" && !googleClientId && googleProviderStatus !== "loading" && (
            <p style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", textAlign: "center" }} role="status">
              {googleProviderStatus === "error"
                ? "Google sign-in is temporarily unavailable."
                : "Google sign-in is not configured for this server yet."}
            </p>
          )}

          {loginType === "user" && (
            <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", textAlign: "center" }}>
              Don&apos;t have an account?{" "}
              <Link to="/register" style={{ color: "var(--accent)", fontWeight: 500, textDecoration: "none" }}>
                Create an account
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
