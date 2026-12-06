import { Sun, Moon, Monitor, LogOut } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import api from "../../api/axios";
import { Button } from "../../components/ui/Primitives";
import { useState } from "react";

export default function DeviceLinking() {
  const { themeMode, setTheme } = useTheme();
  const { user, logout } = useAuth();
  const toast = useToast();
  const [revoking, setRevoking] = useState(false);

  const handleRevoke = async () => {
    setRevoking(true);
    try {
      await api.post("/settings/revoke-sessions");
      toast.info("All active sessions have been signed out.");
      await logout();
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to revoke sessions.");
    } finally {
      setRevoking(false);
    }
  };

  const themes = [
    { id: "light", label: "Light", icon: Sun, desc: "Crisp cool slate surfaces for daytime workspaces." },
    { id: "dark", label: "Dark", icon: Moon, desc: "Low-glare charcoal surfaces for low-light environments." },
    { id: "system", label: "System", icon: Monitor, desc: "Automatically match your operating system appearance." },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div>
        <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 600 }}>Appearance &amp; Sessions</h2>
        <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", marginTop: 2 }}>
          Choose your preferred interface theme and manage your signed-in workspace session.
        </p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
        {themes.map((item) => {
          const Icon = item.icon;
          const active = themeMode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTheme(item.id);
                toast.success(`Theme set to ${item.label}.`);
              }}
              style={{
                textAlign: "left",
                padding: 16,
                borderRadius: "var(--radius-md)",
                border: `1px solid ${active ? "var(--accent)" : "var(--border-default)"}`,
                backgroundColor: active ? "var(--accent-soft)" : "var(--bg-surface)",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: "var(--text-sm)", color: active ? "var(--accent)" : "var(--text-primary)" }}>
                <Icon size={16} />
                {item.label}
              </div>
              <p style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)", lineHeight: 1.45 }}>
                {item.desc}
              </p>
            </button>
          );
        })}
      </div>

      <div className="cz-divider" />

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h3 style={{ fontSize: "var(--text-base)", fontWeight: 600 }}>Current Session</h3>
        <div
          style={{
            padding: 16,
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--border-default)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: "var(--text-sm)", fontWeight: 600 }}>
              Web Browser Session ({user?.email})
            </div>
            <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginTop: 2 }}>
              Authenticated with HttpOnly session cookie and live WebSocket transport.
            </div>
          </div>
          <Button variant="danger-outline" size="sm" loading={revoking} onClick={handleRevoke}>
            <LogOut size={14} /> Revoke all sessions
          </Button>
        </div>
      </div>
    </div>
  );
}
