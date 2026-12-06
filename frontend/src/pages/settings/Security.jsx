import { useState, useEffect } from "react";
import { Check, LogOut } from "lucide-react";
import api from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { Button, ConfirmDialog, Switch, SkeletonRows } from "../../components/ui/Primitives";

const DEFAULT_SECURITY = {
  twoFactorAuth: false,
  loginAlerts: true,
  securityNotifications: true,
  sessionTimeout: 60,
};

export default function Security() {
  const { logout } = useAuth();
  const toast = useToast();

  const [security, setSecurity] = useState(DEFAULT_SECURITY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [updatingPass, setUpdatingPass] = useState(false);

  const [revokeOpen, setRevokeOpen] = useState(false);
  const [revoking, setRevoking] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get("/settings")
      .then((res) => {
        if (active && res.data?.security) {
          setSecurity({ ...DEFAULT_SECURITY, ...res.data.security });
        }
      })
      .catch((err) => toast.error(err.response?.data?.message || "Failed to load security settings."))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [toast]);

  const handleSaveSecurity = async () => {
    setSaving(true);
    try {
      const { data } = await api.put("/settings/security", security);
      if (data?.security) setSecurity({ ...DEFAULT_SECURITY, ...data.security });
      toast.success("Security settings saved.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save security settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    setUpdatingPass(true);
    try {
      await api.put("/users/change-password", { currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated successfully.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update password.");
    } finally {
      setUpdatingPass(false);
    }
  };

  const handleRevokeAll = async () => {
    setRevoking(true);
    try {
      await api.post("/settings/revoke-sessions");
      setRevokeOpen(false);
      toast.info("All sessions revoked. Please sign in again.");
      await logout();
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to revoke sessions.");
    } finally {
      setRevoking(false);
    }
  };

  if (loading) return <SkeletonRows count={5} height={44} />;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div>
        <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 600 }}>Security &amp; Password</h2>
        <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", marginTop: 2 }}>
          Manage session protection, security alerts, and your account password.
        </p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {[
          { key: "loginAlerts", title: "Sign-in alerts", desc: "Notify me when my account is accessed from a new session." },
          { key: "securityNotifications", title: "Security notifications", desc: "Receive alerts for password updates and session revocations." },
        ].map((item) => (
          <div
            key={item.key}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              paddingBottom: 14,
              borderBottom: "1px solid var(--border-subtle)",
            }}
          >
            <div>
              <div style={{ fontSize: "var(--text-sm)", fontWeight: 500 }}>{item.title}</div>
              <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{item.desc}</div>
            </div>
            <Switch
              checked={security[item.key]}
              onChange={(val) => setSecurity((s) => ({ ...s, [item.key]: val }))}
              label={item.title}
            />
          </div>
        ))}

        <div className="cz-field" style={{ maxWidth: 260 }}>
          <label className="cz-label" htmlFor="session-timeout">
            Idle session timeout (minutes)
          </label>
          <select
            id="session-timeout"
            className="cz-select"
            value={security.sessionTimeout}
            onChange={(e) => setSecurity((s) => ({ ...s, sessionTimeout: Number(e.target.value) }))}
          >
            <option value={15}>15 minutes</option>
            <option value={30}>30 minutes</option>
            <option value={60}>1 hour</option>
            <option value={240}>4 hours</option>
            <option value={1440}>24 hours</option>
          </select>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Button variant="primary" loading={saving} onClick={handleSaveSecurity}>
            <Check size={15} /> Save security settings
          </Button>
        </div>
      </div>

      <div className="cz-divider" />

      <form onSubmit={handleChangePassword} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <h3 style={{ fontSize: "var(--text-base)", fontWeight: 600 }}>Update Password</h3>
        <div className="cz-field">
          <label className="cz-label" htmlFor="sec-cur-pass">Current password</label>
          <input
            id="sec-cur-pass"
            type="password"
            className="cz-input"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12 }}>
          <div className="cz-field">
            <label className="cz-label" htmlFor="sec-new-pass">New password</label>
            <input
              id="sec-new-pass"
              type="password"
              className="cz-input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={6}
              required
            />
          </div>
          <div className="cz-field">
            <label className="cz-label" htmlFor="sec-conf-pass">Confirm new password</label>
            <input
              id="sec-conf-pass"
              type="password"
              className="cz-input"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={6}
              required
            />
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Button type="submit" variant="secondary" loading={updatingPass}>
            Change password
          </Button>
        </div>
      </form>

      <div className="cz-divider" />

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h3 style={{ fontSize: "var(--text-base)", fontWeight: 600 }}>Revoke Active Sessions</h3>
          <p style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginTop: 2 }}>
            Immediately invalidate all active authentication tokens across every device and browser.
          </p>
        </div>
        <Button variant="danger-outline" onClick={() => setRevokeOpen(true)}>
          <LogOut size={15} /> Sign out all sessions
        </Button>
      </div>

      <ConfirmDialog
        open={revokeOpen}
        onClose={() => setRevokeOpen(false)}
        onConfirm={handleRevokeAll}
        loading={revoking}
        title="Revoke all active sessions?"
        description="Every signed-in browser and Socket.IO connection for your account will be invalidated immediately, including this session."
        confirmLabel="Revoke all sessions"
        danger
      />
    </div>
  );
}
