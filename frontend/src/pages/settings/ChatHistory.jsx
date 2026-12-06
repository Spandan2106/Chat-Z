import { useState, useEffect, useCallback } from "react";
import { Check, Trash2 } from "lucide-react";
import api from "../../api/axios";
import { useToast } from "../../context/ToastContext";
import { Button, ConfirmDialog, Switch, SkeletonRows } from "../../components/ui/Primitives";

export default function ChatHistory() {
  const toast = useToast();
  const [historyPrefs, setHistoryPrefs] = useState({ saveHistory: true, autoDeleteAfter: 365 });
  const [stats, setStats] = useState({ totalChats: 0, totalMessages: 0, mediaMessages: 0 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmDeleteChatsOpen, setConfirmDeleteChatsOpen] = useState(false);
  const [busyDanger, setBusyDanger] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, storageRes] = await Promise.all([
        api.get("/settings"),
        api.get("/settings/storage"),
      ]);
      if (settingsRes.data?.chatHistory) {
        setHistoryPrefs({
          saveHistory: settingsRes.data.chatHistory.saveHistory ?? true,
          autoDeleteAfter: settingsRes.data.chatHistory.autoDeleteAfter ?? 365,
        });
      }
      if (storageRes.data) {
        setStats({
          totalChats: storageRes.data.totalChats || 0,
          totalMessages: storageRes.data.totalMessages || 0,
          mediaMessages: storageRes.data.mediaMessages || 0,
        });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load chat history settings.");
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
      await api.put("/settings/chat-history", historyPrefs);
      toast.success("Chat history preferences saved.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save chat history preferences.");
    } finally {
      setSaving(false);
    }
  };

  const handleClearAllMessages = async () => {
    setBusyDanger(true);
    try {
      await api.delete("/messages/clear-all");
      setConfirmClearOpen(false);
      await loadData();
      toast.info("All messages cleared from your view.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to clear messages.");
    } finally {
      setBusyDanger(false);
    }
  };

  const handleDeleteDirectChats = async () => {
    setBusyDanger(true);
    try {
      await api.delete("/messages/chats/all");
      setConfirmDeleteChatsOpen(false);
      await loadData();
      toast.info("All direct conversations deleted.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete conversations.");
    } finally {
      setBusyDanger(false);
    }
  };

  if (loading) return <SkeletonRows count={4} height={48} />;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div>
        <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 600 }}>Chat History &amp; Storage</h2>
        <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", marginTop: 2 }}>
          Review live storage counts from your conversations and manage retention preferences.
        </p>
      </div>

      {/* Real Database Counts */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
        <div className="cz-stat-cell">
          <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>Conversations</span>
          <span className="tabular-nums" style={{ fontSize: "var(--text-xl)", fontWeight: 700 }}>
            {stats.totalChats}
          </span>
        </div>
        <div className="cz-stat-cell">
          <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>Visible messages</span>
          <span className="tabular-nums" style={{ fontSize: "var(--text-xl)", fontWeight: 700 }}>
            {stats.totalMessages}
          </span>
        </div>
        <div className="cz-stat-cell">
          <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>Media attachments</span>
          <span className="tabular-nums" style={{ fontSize: "var(--text-xl)", fontWeight: 700 }}>
            {stats.mediaMessages}
          </span>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div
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
            <div style={{ fontSize: "var(--text-sm)", fontWeight: 500 }}>Save conversation history</div>
            <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
              Keep your message archive available across sessions.
            </div>
          </div>
          <Switch
            checked={historyPrefs.saveHistory}
            onChange={(val) => setHistoryPrefs((p) => ({ ...p, saveHistory: val }))}
            label="Save conversation history"
          />
        </div>

        <div className="cz-field" style={{ maxWidth: 260 }}>
          <label className="cz-label" htmlFor="retention-window">
            Retention period (days)
          </label>
          <select
            id="retention-window"
            className="cz-select"
            value={historyPrefs.autoDeleteAfter}
            onChange={(e) => setHistoryPrefs((p) => ({ ...p, autoDeleteAfter: Number(e.target.value) }))}
          >
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
            <option value={180}>180 days</option>
            <option value={365}>1 year</option>
            <option value={3650}>Indefinite (10 years)</option>
          </select>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Button variant="primary" loading={saving} onClick={handleSave}>
            <Check size={15} /> Save retention settings
          </Button>
        </div>
      </div>

      <div className="cz-divider" />

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h3 style={{ fontSize: "var(--text-base)", fontWeight: 600 }}>History Cleanup</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <Button variant="secondary" onClick={() => setConfirmClearOpen(true)}>
            <Trash2 size={15} /> Clear all messages from my view
          </Button>
          <Button variant="danger-outline" onClick={() => setConfirmDeleteChatsOpen(true)}>
            <Trash2 size={15} /> Delete all direct chats
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={handleClearAllMessages}
        loading={busyDanger}
        title="Clear all messages?"
        description="This hides all existing messages across your conversations from your view. Other participants keep their copy."
        confirmLabel="Clear all messages"
        danger
      />

      <ConfirmDialog
        open={confirmDeleteChatsOpen}
        onClose={() => setConfirmDeleteChatsOpen(false)}
        onConfirm={handleDeleteDirectChats}
        loading={busyDanger}
        title="Delete all direct conversations?"
        description="All 1-to-1 conversations will be permanently removed. Group chats are unaffected."
        confirmLabel="Delete direct chats"
        danger
      />
    </div>
  );
}
