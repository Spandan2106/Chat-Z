import { useState, useEffect, useCallback } from "react";
import { Check, ShieldCheck } from "lucide-react";
import api from "../../api/axios";
import { useToast } from "../../context/ToastContext";
import { Avatar, Button, Switch, SkeletonRows } from "../../components/ui/Primitives";

const DEFAULT_PRIVACY = {
  profileVisibility: "public",
  lastSeen: "everyone",
  profilePhoto: "everyone",
  onlineStatus: "everyone",
  showOnlineStatus: true,
  allowFriendRequests: true,
  readReceipts: true,
  disappearingMessages: false,
  disappearingTime: 7,
};

export default function Privacy() {
  const toast = useToast();
  const [privacy, setPrivacy] = useState(DEFAULT_PRIVACY);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, blockedRes] = await Promise.all([
        api.get("/settings"),
        api.get("/users/blocked"),
      ]);
      if (settingsRes.data?.privacy) {
        setPrivacy({ ...DEFAULT_PRIVACY, ...settingsRes.data.privacy });
      }
      setBlockedUsers(Array.isArray(blockedRes.data) ? blockedRes.data : []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load privacy settings.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const { data } = await api.put("/settings/privacy", privacy);
      if (data?.privacy) setPrivacy({ ...DEFAULT_PRIVACY, ...data.privacy });
      toast.success("Privacy settings saved.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save privacy settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleUnblock = async (userId) => {
    try {
      await api.put("/users/unblock", { userId });
      setBlockedUsers((prev) => prev.filter((u) => String(u._id) !== String(userId)));
      toast.info("User unblocked.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to unblock user.");
    }
  };

  if (loading) return <SkeletonRows count={5} height={44} />;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div>
        <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 600 }}>Privacy &amp; Blocking</h2>
        <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", marginTop: 2 }}>
          Decide who can see your profile details, presence status, and read receipts.
        </p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
        <div className="cz-field">
          <label className="cz-label" htmlFor="priv-vis">Profile visibility</label>
          <select
            id="priv-vis"
            className="cz-select"
            value={privacy.profileVisibility}
            onChange={(e) => setPrivacy((p) => ({ ...p, profileVisibility: e.target.value }))}
          >
            <option value="public">Everyone</option>
            <option value="friends">Contacts only</option>
            <option value="private">Private</option>
          </select>
        </div>

        <div className="cz-field">
          <label className="cz-label" htmlFor="priv-lastseen">Last seen</label>
          <select
            id="priv-lastseen"
            className="cz-select"
            value={privacy.lastSeen}
            onChange={(e) => setPrivacy((p) => ({ ...p, lastSeen: e.target.value }))}
          >
            <option value="everyone">Everyone</option>
            <option value="contacts">Contacts only</option>
            <option value="nobody">Nobody</option>
          </select>
        </div>

        <div className="cz-field">
          <label className="cz-label" htmlFor="priv-photo">Profile photo</label>
          <select
            id="priv-photo"
            className="cz-select"
            value={privacy.profilePhoto}
            onChange={(e) => setPrivacy((p) => ({ ...p, profilePhoto: e.target.value }))}
          >
            <option value="everyone">Everyone</option>
            <option value="contacts">Contacts only</option>
            <option value="nobody">Nobody</option>
          </select>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {[
          { key: "showOnlineStatus", title: "Show online presence", desc: "Display a green status dot when you are active." },
          { key: "readReceipts", title: "Read receipts", desc: "Let recipients see when you have read their messages." },
          { key: "allowFriendRequests", title: "Allow contact requests", desc: "Permit other users to add you to their contacts." },
          { key: "disappearingMessages", title: "Disappearing messages default", desc: "Apply an automatic message retention window to new threads." },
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
              checked={privacy[item.key]}
              onChange={(val) => setPrivacy((p) => ({ ...p, [item.key]: val }))}
              label={item.title}
            />
          </div>
        ))}

        {privacy.disappearingMessages && (
          <div className="cz-field" style={{ maxWidth: 240 }}>
            <label className="cz-label" htmlFor="disappear-days">Retention duration</label>
            <select
              id="disappear-days"
              className="cz-select"
              value={privacy.disappearingTime}
              onChange={(e) => setPrivacy((p) => ({ ...p, disappearingTime: Number(e.target.value) }))}
            >
              <option value={1}>24 hours</option>
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
            </select>
          </div>
        )}
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <Button variant="primary" loading={saving} onClick={handleSave}>
          <Check size={15} /> Save privacy settings
        </Button>
      </div>

      <div className="cz-divider" />

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div>
          <h3 style={{ fontSize: "var(--text-base)", fontWeight: 600 }}>
            Blocked Accounts ({blockedUsers.length})
          </h3>
          <p style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginTop: 2 }}>
            Blocked users cannot send you messages, start direct chats, or trigger typing events.
          </p>
        </div>

        {blockedUsers.length === 0 ? (
          <p style={{ fontSize: "var(--text-sm)", color: "var(--text-muted)" }}>
            You have not blocked any users.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {blockedUsers.map((u) => (
              <div
                key={u._id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "10px 12px",
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--border-default)",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Avatar src={u.avatar} name={u.username} size={34} />
                  <div>
                    <div style={{ fontSize: "var(--text-sm)", fontWeight: 500 }}>{u.username}</div>
                    <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{u.email}</div>
                  </div>
                </div>
                <Button size="sm" variant="secondary" onClick={() => handleUnblock(u._id)}>
                  <ShieldCheck size={14} /> Unblock
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
