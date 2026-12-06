import { Routes, Route, Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "./context/AuthContext";
import AppShell from "./components/AppShell";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";
import ResetPassword from "./pages/ResetPassword.jsx";
import VerifyEmail from "./pages/VerifyEmail.jsx";
import Users from "./pages/Users.jsx";
import Contacts from "./pages/Contacts.jsx";
import Support from "./pages/Support.jsx";
import Profile from "./pages/Profile.jsx";
import Admin from "./pages/Admin.jsx";
import Settings from "./pages/Settings.jsx";
import Notifications from "./pages/settings/Notifications.jsx";
import Privacy from "./pages/settings/Privacy.jsx";
import Security from "./pages/settings/Security.jsx";
import ChatHistory from "./pages/settings/ChatHistory.jsx";
import DeviceLinking from "./pages/settings/DeviceLinking.jsx";
import About from "./pages/About.jsx";
import Team from "./pages/Team.jsx";

function getUserRole(user) {
  if (!user) return null;
  if (user.role) return user.role;
  if (user.email === "customercare@gmail.com") return "support";
  if (user.isAdmin) return "admin";
  return "user";
}

function getDefaultRoute(user) {
  const role = getUserRole(user);
  if (role === "admin") return "/admin";
  if (role === "support") return "/support";
  return "/users";
}

const ProtectedRoute = ({ children, user, allowedRoles = null }) => {
  if (!user) return <Navigate to="/" replace />;
  if (allowedRoles && !allowedRoles.includes(getUserRole(user))) {
    return <Navigate to={getDefaultRoute(user)} replace />;
  }
  return <AppShell>{children}</AppShell>;
};

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          height: "100vh",
          gap: 12,
          backgroundColor: "var(--bg-canvas)",
          color: "var(--text-secondary)",
        }}
      >
        <Loader2 size={24} className="cz-spin" color="var(--accent)" />
        <span style={{ fontSize: "var(--text-sm)" }}>Loading workspace...</span>
      </div>
    );
  }

  return (
    <Routes>
      {/* Public Authentication Routes */}
      <Route path="/" element={user ? <Navigate to={getDefaultRoute(user)} replace /> : <Login />} />
      <Route path="/register" element={user ? <Navigate to={getDefaultRoute(user)} replace /> : <Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/verify-email" element={<VerifyEmail />} />

      {/* Informational Routes */}
      <Route path="/about" element={user ? <AppShell><About /></AppShell> : <About />} />
      <Route path="/team" element={user ? <AppShell><Team /></AppShell> : <Team />} />

      {/* Protected Workspace Routes */}
      <Route
        path="/users"
        element={
          <ProtectedRoute user={user}>
            <Users />
          </ProtectedRoute>
        }
      />
      <Route
        path="/contacts"
        element={
          <ProtectedRoute user={user}>
            <Contacts />
          </ProtectedRoute>
        }
      />
      <Route
        path="/support"
        element={
          <ProtectedRoute user={user}>
            <Support />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute user={user}>
            <Profile />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile/:userId"
        element={
          <ProtectedRoute user={user}>
            <Profile />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <ProtectedRoute user={user} allowedRoles={["admin"]}>
            <Admin />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute user={user}>
            <Settings />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/settings/notifications" replace />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="security" element={<Security />} />
        <Route path="chat-history" element={<ChatHistory />} />
        <Route path="device-linking" element={<DeviceLinking />} />
      </Route>

      <Route path="*" element={<Navigate to={user ? getDefaultRoute(user) : "/"} replace />} />
    </Routes>
  );
}
