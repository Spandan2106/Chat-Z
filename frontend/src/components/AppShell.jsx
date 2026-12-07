import { useState, useRef, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  MessageSquare,
  Users,
  Headphones,
  Shield,
  Settings,
  User,
  Sun,
  Moon,
  LogOut,
  ChevronDown,
  Info,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { Avatar } from "./ui/Primitives";

function getPageMeta(pathname, role) {
  if (pathname.startsWith("/admin")) return { title: "Administration", subtitle: "Platform overview and moderation" };
  if (pathname.startsWith("/support"))
    return {
      title: role === "support" || role === "admin" ? "Support Desk" : "Customer Support",
      subtitle: "Real-time assistance and requests",
    };
  if (pathname.startsWith("/contacts")) return { title: "Contacts", subtitle: "People and groups" };
  if (pathname.startsWith("/settings")) return { title: "Settings", subtitle: "Account, privacy, and preferences" };
  if (pathname.startsWith("/profile")) return { title: "Profile", subtitle: "Identity and account details" };
  if (pathname.startsWith("/about")) return { title: "About Chat_Z", subtitle: "Platform overview" };
  if (pathname.startsWith("/team")) return { title: "Team", subtitle: "People behind Chat_Z" };
  return { title: "Messages", subtitle: "Direct conversations and groups" };
}

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const role = user?.role || (user?.email === "customercare@gmail.com" ? "support" : user?.isAdmin ? "admin" : "user");
  const pageMeta = getPageMeta(location.pathname, role);

  useEffect(() => {
    const onOutsideClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutsideClick);
    return () => document.removeEventListener("mousedown", onOutsideClick);
  }, []);

  const navItems = [
    { key: "chats", label: "Messages", path: "/users", icon: MessageSquare, visible: true },
    { key: "contacts", label: "Contacts", path: "/contacts", icon: Users, visible: true },
    { key: "support", label: role === "support" ? "Support Desk" : "Support", path: "/support", icon: Headphones, visible: true },
    { key: "admin", label: "Admin", path: "/admin", icon: Shield, visible: role === "admin" },
    { key: "settings", label: "Settings", path: "/settings", icon: Settings, visible: true },
  ].filter((item) => item.visible);

  const isActive = (path) =>
    location.pathname === path || (path !== "/users" && location.pathname.startsWith(path));

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate("/", { replace: true });
  };

  return (
    <div className="cz-shell">
      {/* Desktop Left Navigation Rail */}
      <aside className="cz-rail" aria-label="Primary navigation">
        <button
          type="button"
          className="cz-rail-brand"
          onClick={() => navigate(role === "admin" ? "/admin" : role === "support" ? "/support" : "/users")}
          title="Chat_Z"
          aria-label="Chat_Z Home"
        >
          <img src="/logo.jpeg" alt="" />
        </button>

        <nav className="cz-rail-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path);
            return (
              <button
                key={item.key}
                type="button"
                className={`cz-rail-item ${active ? "active" : ""}`}
                onClick={() => navigate(item.path)}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={20} strokeWidth={active ? 2.1 : 1.75} />
              </button>
            );
          })}
        </nav>

        <div className="cz-rail-footer">
          <button
            type="button"
            className="cz-rail-item"
            onClick={toggleTheme}
            title={resolvedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            aria-label="Toggle color theme"
          >
            {resolvedTheme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            type="button"
            className={`cz-rail-item ${isActive("/profile") ? "active" : ""}`}
            onClick={() => navigate("/profile")}
            title="Profile"
            aria-label="Profile"
          >
            <Avatar src={user?.avatar} name={user?.username} size={30} />
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="cz-shell-main">
        <header className="cz-topbar">
          <div className="cz-topbar-left">
            <span className="cz-topbar-title">{pageMeta.title}</span>
            <span
              style={{
                color: "var(--text-muted)",
                fontSize: "var(--text-xs)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {pageMeta.subtitle}
            </span>
          </div>

          <div className="cz-topbar-right">
            <button
              type="button"
              className="cz-btn cz-btn-ghost cz-btn-icon"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              title="Toggle theme"
            >
              {resolvedTheme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            <div className="cz-dropdown-wrap" ref={menuRef}>
              <button
                type="button"
                className="cz-btn cz-btn-ghost"
                onClick={() => setMenuOpen((prev) => !prev)}
                style={{ padding: "4px 8px", minHeight: 36 }}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
              >
                <Avatar src={user?.avatar} name={user?.username} size={26} />
                <span
                  style={{
                    fontSize: "var(--text-sm)",
                    fontWeight: 500,
                    color: "var(--text-primary)",
                    maxWidth: 130,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {user?.username || "Account"}
                </span>
                <ChevronDown size={14} color="var(--text-muted)" />
              </button>

              {menuOpen && (
                <div className="cz-dropdown" role="menu">
                  <div style={{ padding: "8px 10px", borderBottom: "1px solid var(--border-subtle)", marginBottom: 4 }}>
                    <div style={{ fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--text-primary)" }}>
                      {user?.username}
                    </div>
                    <div
                      style={{
                        fontSize: "var(--text-xs)",
                        color: "var(--text-muted)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {user?.email} · {role.charAt(0).toUpperCase() + role.slice(1)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="cz-dropdown-item"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate("/profile");
                    }}
                  >
                    <User size={15} /> Profile
                  </button>
                  <button
                    type="button"
                    className="cz-dropdown-item"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate("/settings");
                    }}
                  >
                    <Settings size={15} /> Settings
                  </button>
                  <button
                    type="button"
                    className="cz-dropdown-item"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate("/about");
                    }}
                  >
                    <Info size={15} /> About Chat_Z
                  </button>
                  <div className="cz-divider" style={{ margin: "4px 0" }} />
                  <button type="button" className="cz-dropdown-item danger" role="menuitem" onClick={handleLogout}>
                    <LogOut size={15} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="cz-shell-content">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="cz-mobile-nav" aria-label="Mobile navigation">
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = isActive(item.path);
          return (
            <button
              key={item.key}
              type="button"
              className={`cz-mobile-nav-btn ${active ? "active" : ""}`}
              onClick={() => navigate(item.path)}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={19} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
