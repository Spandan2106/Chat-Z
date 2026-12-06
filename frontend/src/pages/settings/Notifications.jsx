import { useState, useEffect } from "react";
import { Check } from "lucide-react";
import api from "../../api/axios";
import { useToast } from "../../context/ToastContext";
import { Button, Switch, SkeletonRows } from "../../components/ui/Primitives";

const DEFAULT_NOTIFICATIONS = {
  messageNotifications: true,
  desktopEnabled: true,
  soundEnabled: true,
  emailNotifications: true,
  pushNotifications: true,
  friendRequestNotifications: true,
  muteGroupNotifications: false,
  muteCallNotifications: false,
  messageTone: "default",
  groupTone: "default",
  callTone: "default",
};

export default function Notifications() {
  const toast = useToast();
  const [prefs, setPrefs] = useState(DEFAULT_NOTIFICATIONS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get("/settings")
      .then((res) => {
        if (active && res.data?.notifications) {
          setPrefs({ ...DEFAULT_NOTIFICATIONS, ...res.data.notifications });
        }
      })
      .catch((err) => toast.error(err.response?.data?.message || "Failed to load notification settings."))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [toast]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const { data } = await api.put("/settings/notifications", prefs);
      if (data?.notifications) {
        setPrefs({ ...DEFAULT_NOTIFICATIONS, ...data.notifications });
      }
      toast.success("Notification preferences saved.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to save preferences.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <SkeletonRows count={5} height={44} />;

  const toggleRows = [
    { key: "messageNotifications", title: "Direct message alerts", desc: "Receive alerts for new incoming direct messages." },
    { key: "desktopEnabled", title: "Desktop notifications", desc: "Display browser notifications when Chat_Z is in the background." },
    { key: "soundEnabled", title: "Notification sounds", desc: "Play subtle audio cues for incoming activity." },
    { key: "emailNotifications", title: "Email digests", desc: "Receive account and missed-message summaries by email." },
    { key: "muteGroupNotifications", title: "Mute group alerts", desc: "Silence notifications from group channels by default." },
    { key: "muteCallNotifications", title: "Mute call alerts", desc: "Silence incoming call alerts while active in workspace." },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div>
        <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 600 }}>Notifications</h2>
        <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", marginTop: 2 }}>
          Control how and when Chat_Z alerts you about messages and mentions.
        </p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {toggleRows.map((row) => (
          <div
            key={row.key}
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
              <div style={{ fontSize: "var(--text-sm)", fontWeight: 500 }}>{row.title}</div>
              <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{row.desc}</div>
            </div>
            <Switch
              checked={prefs[row.key]}
              onChange={(val) => setPrefs((p) => ({ ...p, [row.key]: val }))}
              label={row.title}
            />
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
        {[
          { key: "messageTone", label: "Direct message tone" },
          { key: "groupTone", label: "Group tone" },
          { key: "callTone", label: "Call tone" },
        ].map((item) => (
          <div className="cz-field" key={item.key}>
            <label className="cz-label" htmlFor={item.key}>
              {item.label}
            </label>
            <select
              id={item.key}
              className="cz-select"
              value={prefs[item.key]}
              onChange={(e) => setPrefs((p) => ({ ...p, [item.key]: e.target.value }))}
            >
              <option value="default">Default</option>
              <option value="bell">Bell</option>
              <option value="chime">Chime</option>
              <option value="silent">Silent</option>
            </select>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <Button variant="primary" loading={saving} onClick={handleSave}>
          <Check size={15} /> Save preferences
        </Button>
      </div>
    </div>
  );
}
