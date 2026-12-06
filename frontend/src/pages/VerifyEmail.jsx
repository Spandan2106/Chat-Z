import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import api from "../api/axios";
import { Button } from "../components/ui/Primitives";

export default function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [status, setStatus] = useState(token ? "loading" : "error");
  const [message, setMessage] = useState(
    token ? "Verifying your email address..." : "No verification token was provided."
  );

  useEffect(() => {
    if (!token) return;
    let active = true;
    api
      .post("/auth/verify-email", { token })
      .then((res) => {
        if (active) {
          setStatus("success");
          setMessage(res.data?.message || "Your email has been verified.");
        }
      })
      .catch((err) => {
        if (active) {
          setStatus("error");
          setMessage(err.response?.data?.message || "Verification link is invalid or has expired.");
        }
      });
    return () => {
      active = false;
    };
  }, [token]);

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
      <div className="cz-surface" style={{ width: "100%", maxWidth: 420, padding: 28, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
        {status === "loading" && <Loader2 size={28} className="cz-spin" color="var(--accent)" />}
        {status === "success" && <CheckCircle2 size={28} color="var(--success)" />}
        {status === "error" && <AlertCircle size={28} color="var(--danger)" />}

        <h1 style={{ fontSize: "var(--text-lg)" }}>
          {status === "loading"
            ? "Verifying email"
            : status === "success"
            ? "Email verified"
            : "Verification unsuccessful"}
        </h1>
        <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)" }}>{message}</p>

        <Link to="/" style={{ textDecoration: "none", marginTop: 6 }}>
          <Button variant="primary">Continue to sign in</Button>
        </Link>
      </div>
    </div>
  );
}
