import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Avatar, Button } from "../components/ui/Primitives";

const TEAM_ROLES = [
  {
    name: "Platform Engineering",
    role: "Real-Time Architecture & APIs",
    summary: "Maintains the Express REST API, MongoDB data layer, and authenticated Socket.IO messaging transport.",
  },
  {
    name: "Product & Design Systems",
    role: "Interface Architecture",
    summary: "Designs consistent light and dark theme tokens, accessible controls, and responsive messaging layouts.",
  },
  {
    name: "Trust & Operations",
    role: "Security & Customer Support",
    summary: "Operates moderation review workflows, account security controls, and the live customer support desk.",
  },
];

export default function Team() {
  const { user } = useAuth();

  return (
    <div className="cz-scroll-page">
      <div className="cz-container" style={{ maxWidth: 880, display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div>
            <h1 style={{ fontSize: "var(--text-2xl)", fontWeight: 700 }}>Chat_Z Team</h1>
            <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", marginTop: 6 }}>
              The engineering, design, and operations groups behind the Chat_Z platform.
            </p>
          </div>
          {!user && (
            <Link to="/" style={{ textDecoration: "none" }}>
              <Button variant="secondary">
                <ArrowLeft size={15} /> Back to sign in
              </Button>
            </Link>
          )}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
          {TEAM_ROLES.map((member) => (
            <div key={member.name} className="cz-surface" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
              <Avatar name={member.name} size={46} />
              <div>
                <h2 style={{ fontSize: "var(--text-base)", fontWeight: 600 }}>{member.name}</h2>
                <div style={{ fontSize: "var(--text-xs)", color: "var(--accent)", fontWeight: 500, marginTop: 2 }}>
                  {member.role}
                </div>
              </div>
              <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", lineHeight: 1.55 }}>
                {member.summary}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}