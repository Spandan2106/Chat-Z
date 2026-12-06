import { useState, useEffect } from "react";
import { Search, Check, X } from "lucide-react";
import api from "../../api/axios";
import { useToast } from "../../context/ToastContext";
import { Avatar, Button, Modal } from "../ui/Primitives";

export function NewDirectChatModal({ open, onClose, onChatReady }) {
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creatingId, setCreatingId] = useState(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const { data } = await api.get(`/users?search=${encodeURIComponent(query.trim())}&limit=20`);
        if (active) setUsers(Array.isArray(data) ? data : []);
      } catch {
        if (active) setUsers([]);
      } finally {
        if (active) setLoading(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, query]);

  const startChat = async (userId) => {
    setCreatingId(userId);
    try {
      const { data } = await api.post("/messages/chat", { userId });
      onChatReady(data);
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to start conversation.");
    } finally {
      setCreatingId(null);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="New direct message">
      <div className="cz-input-wrap">
        <span className="cz-input-icon-left">
          <Search size={15} />
        </span>
        <input
          type="search"
          className="cz-input cz-input-has-icon-left"
          placeholder="Search people by name or email..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 300, overflowY: "auto" }}>
        {loading ? (
          <p style={{ fontSize: "var(--text-sm)", color: "var(--text-muted)", padding: 12 }}>Searching...</p>
        ) : users.length === 0 ? (
          <p style={{ fontSize: "var(--text-sm)", color: "var(--text-muted)", padding: 12 }}>
            No users found matching your search.
          </p>
        ) : (
          users.map((u) => (
            <button
              key={u._id}
              type="button"
              className="cz-chat-row"
              disabled={creatingId === u._id}
              onClick={() => startChat(u._id)}
            >
              <Avatar src={u.avatar} name={u.username} size={36} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: "var(--text-sm)", fontWeight: 500 }}>{u.username}</div>
                <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {u.email}
                </div>
              </div>
              <span style={{ fontSize: "var(--text-xs)", color: "var(--accent)", fontWeight: 500 }}>
                {creatingId === u._id ? "Opening..." : "Message"}
              </span>
            </button>
          ))
        )}
      </div>
    </Modal>
  );
}

export function CreateGroupModal({ open, onClose, onGroupCreated }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get(`/users?search=${encodeURIComponent(query.trim())}&limit=20`);
        if (active) setUsers(Array.isArray(data) ? data : []);
      } catch {
        if (active) setUsers([]);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, query]);

  const toggleMember = (userObj) => {
    setSelected((prev) =>
      prev.some((u) => u._id === userObj._id)
        ? prev.filter((u) => u._id !== userObj._id)
        : [...prev, userObj]
    );
  };

  const handleCreate = async () => {
    if (!name.trim()) {
      toast.error("Please enter a group name.");
      return;
    }
    if (selected.length === 0) {
      toast.error("Select at least one member for the group.");
      return;
    }
    setSubmitting(true);
    try {
      const { data } = await api.post("/messages/group", {
        name: name.trim(),
        description: description.trim(),
        users: selected.map((u) => u._id),
      });
      onGroupCreated(data);
      setName("");
      setDescription("");
      setSelected([]);
      setQuery("");
      onClose();
      toast.success("Group created.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to create group.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create group conversation"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={submitting} onClick={handleCreate}>
            Create group
          </Button>
        </>
      }
    >
      <div className="cz-field">
        <label className="cz-label" htmlFor="group-name">
          Group name
        </label>
        <input
          id="group-name"
          className="cz-input"
          placeholder="Engineering, Launch Planning..."
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
        />
      </div>

      <div className="cz-field">
        <label className="cz-label" htmlFor="group-desc">
          Description (optional)
        </label>
        <input
          id="group-desc"
          className="cz-input"
          placeholder="Short summary of this group's purpose"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={300}
        />
      </div>

      {selected.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {selected.map((u) => (
            <button
              key={u._id}
              type="button"
              onClick={() => toggleMember(u)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "4px 10px",
                borderRadius: "var(--radius-sm)",
                border: "1px solid var(--border-default)",
                backgroundColor: "var(--bg-subtle)",
                fontSize: "var(--text-xs)",
                cursor: "pointer",
              }}
            >
              <span>{u.username}</span>
              <X size={12} />
            </button>
          ))}
        </div>
      )}

      <div className="cz-field">
        <label className="cz-label">Add members</label>
        <div className="cz-input-wrap">
          <span className="cz-input-icon-left">
            <Search size={14} />
          </span>
          <input
            type="search"
            className="cz-input cz-input-has-icon-left"
            placeholder="Search people..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 200, overflowY: "auto" }}>
        {users.map((u) => {
          const isPicked = selected.some((s) => s._id === u._id);
          return (
            <button
              key={u._id}
              type="button"
              className={`cz-chat-row ${isPicked ? "active" : ""}`}
              onClick={() => toggleMember(u)}
            >
              <Avatar src={u.avatar} name={u.username} size={32} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: "var(--text-sm)", fontWeight: 500 }}>{u.username}</div>
                <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{u.email}</div>
              </div>
              {isPicked && <Check size={16} color="var(--accent)" />}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
