import { Link } from "react-router-dom";
import { Shield, Zap, Users, Headphones, ArrowLeft } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Button } from "../components/ui/Primitives";

export default function About() {
  const { user } = useAuth();

  const capabilities = [
    {
      icon: Zap,
      title: "Real-Time Messaging",
      desc: "Low-latency Socket.IO messaging with typing indicators, delivery and read receipts, replies, and reactions.",
    },
    {
      icon: Users,
      title: "Structured Group Channels",
      desc: "Create team spaces with custom descriptions, avatars, moderator roles, ownership transfer, and live member sync.",
    },
    {
      icon: Shield,
      title: "Security & Privacy Controls",
      desc: "JWT & HttpOnly session protection, server-enforced user blocking, rate limiting, and single-use password reset.",
    },
    {
      icon: Headphones,
      title: "Integrated Support Desk",
      desc: "Live customer support channels and tracked support requests synchronized in real time for users and support staff.",
    },
  ];

  return (
    <div className="cz-scroll-page">
      <div className="cz-container" style={{ maxWidth: 880, display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div>
            <h1 style={{ fontSize: "var(--text-2xl)", fontWeight: 700 }}>About Chat_Z</h1>
            <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", marginTop: 6, maxWidth: 620 }}>
              Chat_Z is a full-stack real-time communication platform built for direct conversations, collaborative group channels, and responsive customer support.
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

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
          {capabilities.map((cap) => {
            const Icon = cap.icon;
            return (
              <div key={cap.title} className="cz-surface" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 10 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: "var(--radius-md)",
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Icon size={18} />
                </div>
                <h2 style={{ fontSize: "var(--text-base)", fontWeight: 600 }}>{cap.title}</h2>
                <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", lineHeight: 1.55 }}>
                  {cap.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}