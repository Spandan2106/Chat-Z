import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Bell, Lock, Shield, History, Sliders } from "lucide-react";

const SETTINGS_ITEMS = [
  { path: "/settings/notifications", label: "Notifications", icon: Bell },
  { path: "/settings/privacy", label: "Privacy & Blocking", icon: Lock },
  { path: "/settings/security", label: "Security & Password", icon: Shield },
  { path: "/settings/chat-history", label: "Chat History & Storage", icon: History },
  { path: "/settings/device-linking", label: "Appearance & Sessions", icon: Sliders },
];

export default function Settings() {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <div className="cz-scroll-page">
      <div className="cz-container" style={{ maxWidth: 1040, display: "flex", flexDirection: "column", gap: 20 }}>
        <div>
          <h1 style={{ fontSize: "var(--text-xl)", fontWeight: 600 }}>Settings</h1>
          <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", marginTop: 2 }}>
            All preferences are saved to your account and synchronized across sessions.
          </p>
        </div>

        <div className="cz-settings-layout">
          <nav className="cz-surface" style={{ padding: 8, display: "flex", flexDirection: "column", gap: 2 }} aria-label="Settings sections">
            {SETTINGS_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className="cz-dropdown-item"
                  style={{
                    backgroundColor: active ? "var(--bg-active)" : "transparent",
                    color: active ? "var(--accent)" : "var(--text-primary)",
                    fontWeight: active ? 600 : 500,
                    padding: "10px 12px",
                  }}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <main className="cz-surface" style={{ padding: 24, minWidth: 0 }}>
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
