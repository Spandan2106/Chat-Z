import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Header() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  return (
    <header className="app-header">
      <div className="header-logo" onClick={() => navigate("/")}>
        <img src="/logo.jpeg" alt="Chat_Z Logo" className="logo-image" />
      </div>
      <nav className="header-nav">
        <button onClick={() => navigate("/users")}>Chats</button>
        <button onClick={() => navigate("/about")}>About</button>
        {user ? (
          <button onClick={() => { logout(); navigate("/"); }}>Logout</button>
        ) : (
          <button onClick={() => navigate("/")}>Login</button>
        )}
      </nav>
    </header>
  );
}