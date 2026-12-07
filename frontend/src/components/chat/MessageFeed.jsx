import { useState, useRef, useEffect, useLayoutEffect } from "react";
import {
  Check,
  CheckCheck,
  Reply,
  Pencil,
  Trash2,
  SmilePlus,
  FileText,
  Download,
  MessageSquare,
} from "lucide-react";
import { Avatar, Button, EmptyState, SkeletonRows, resolveAssetUrl } from "../ui/Primitives";

const QUICK_REACTIONS = ["👍", "❤️", "😂", "🎉", "👀"];

function formatClock(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDayLabel(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now.getTime() - 86400000);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

function groupReactions(reactions = []) {
  const map = new Map();
  reactions.forEach((r) => {
    const entry = map.get(r.emoji) || { emoji: r.emoji, count: 0, userIds: [] };
    entry.count += 1;
    entry.userIds.push(String(r.userId));
    map.set(r.emoji, entry);
  });
  return Array.from(map.values());
}

export default function MessageFeed({
  messages,
  loading,
  currentUserId,
  isGroupChat,
  typingUsers,
  searchTerm,
  onReply,
  onEdit,
  onDeleteForMe,
  onDeleteForEveryone,
  onReact,
  hasMore = false,
  loadingOlder = false,
  onLoadOlder,
}) {
  const viewportRef = useRef(null);
  const prependSnapshotRef = useRef(null);
  const wasNearBottomRef = useRef(true);
  const previousMessagesRef = useRef(messages);
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState("");
  const [reactOpenId, setReactOpenId] = useState(null);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const snapshot = prependSnapshotRef.current;
    if (snapshot) {
      const firstMessageId = String(messages[0]?._id || "");
      if (firstMessageId && firstMessageId !== snapshot.firstMessageId) {
        viewport.scrollTop = viewport.scrollHeight - snapshot.scrollHeight + snapshot.scrollTop;
        prependSnapshotRef.current = null;
        previousMessagesRef.current = messages;
        wasNearBottomRef.current = false;
        return;
      }
      if (!loadingOlder) prependSnapshotRef.current = null;
    }

    if (wasNearBottomRef.current && messages.length !== previousMessagesRef.current.length) {
      viewport.scrollTop = viewport.scrollHeight;
    }
    previousMessagesRef.current = messages;
  }, [messages, loadingOlder]);

  useEffect(() => {
    if (wasNearBottomRef.current && typingUsers.length > 0) {
      viewportRef.current?.scrollTo({ top: viewportRef.current.scrollHeight, behavior: "smooth" });
    }
  }, [typingUsers.length]);

  const handleViewportScroll = (event) => {
    const viewport = event.currentTarget;
    wasNearBottomRef.current =
      viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop < 120;

    if (
      viewport.scrollTop <= 48 &&
      hasMore &&
      !loadingOlder &&
      onLoadOlder &&
      !prependSnapshotRef.current
    ) {
      prependSnapshotRef.current = {
        scrollHeight: viewport.scrollHeight,
        scrollTop: viewport.scrollTop,
        firstMessageId: String(messages[0]?._id || ""),
      };
      onLoadOlder();
    }
  };

  const visibleMessages = searchTerm.trim()
    ? messages.filter((m) =>
        (m.content || "").toLowerCase().includes(searchTerm.trim().toLowerCase())
      )
    : messages;

  const commitEdit = async (messageId) => {
    if (!editDraft.trim()) return;
    await onEdit(messageId, editDraft.trim());
    setEditingId(null);
    setEditDraft("");
  };

  if (loading) {
    return (
      <div className="cz-messages-viewport">
        <SkeletonRows count={7} height={46} />
      </div>
    );
  }

  if (visibleMessages.length === 0) {
    return (
      <div className="cz-messages-viewport" ref={viewportRef} onScroll={handleViewportScroll} style={{ justifyContent: "center" }}>
        <EmptyState
          icon={<MessageSquare size={20} />}
          title={searchTerm ? "No matching messages" : "No messages yet"}
          description={
            searchTerm
              ? "No messages in this conversation matched your search query."
              : "Send the first message to start this conversation."
          }
        />
      </div>
    );
  }

  return (
    <div
      className="cz-messages-viewport"
      ref={viewportRef}
      onScroll={handleViewportScroll}
      role="log"
      aria-live="polite"
    >
      {visibleMessages.map((msg, idx) => {
        const senderId = String(msg.sender?._id || msg.sender || "");
        const isOwn = senderId === String(currentUserId);
        const dayLabel = formatDayLabel(msg.createdAt);
        const prevDayLabel = idx > 0 ? formatDayLabel(visibleMessages[idx - 1].createdAt) : "";
        const showDay = Boolean(dayLabel && dayLabel !== prevDayLabel);

        const groupedReactions = groupReactions(msg.reactions);
        const assetUrl = msg.type !== "text" ? resolveAssetUrl(msg.content) : "";

        return (
          <div key={msg._id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {showDay && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  margin: "10px 0 4px",
                  color: "var(--text-muted)",
                  fontSize: "var(--text-xs)",
                }}
              >
                <div className="cz-divider" />
                <span style={{ whiteSpace: "nowrap" }}>{dayLabel}</span>
                <div className="cz-divider" />
              </div>
            )}

            <div className={`cz-msg-row ${isOwn ? "own" : "other"}`}>
              {!isOwn && (
                <Avatar src={msg.sender?.avatar} name={msg.sender?.username} size={28} />
              )}

              <div style={{ display: "flex", flexDirection: "column", alignItems: isOwn ? "flex-end" : "flex-start", gap: 4, minWidth: 0 }}>
                {!isOwn && isGroupChat && (
                  <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-secondary)", paddingLeft: 2 }}>
                    {msg.sender?.username || "Member"}
                  </span>
                )}

                <div className="cz-msg-bubble">
                  {msg.replyTo && (
                    <div
                      style={{
                        padding: "6px 10px",
                        marginBottom: 8,
                        borderRadius: "var(--radius-sm)",
                        backgroundColor: isOwn ? "rgba(255,255,255,0.14)" : "var(--bg-subtle)",
                        fontSize: "var(--text-xs)",
                        maxWidth: 280,
                      }}
                    >
                      <div style={{ fontWeight: 600, marginBottom: 2 }}>
                        {msg.replyTo.sender?.username || "Reply"}
                      </div>
                      <div style={{ opacity: 0.85, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {msg.replyTo.isDeleted ? "Message deleted" : msg.replyTo.content}
                      </div>
                    </div>
                  )}

                  {editingId === msg._id ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 220 }}>
                      <input
                        className="cz-input"
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") commitEdit(msg._id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        style={{ minHeight: 34, color: "var(--text-primary)", backgroundColor: "var(--bg-surface)" }}
                        autoFocus
                      />
                      <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                        <Button size="sm" variant="secondary" onClick={() => setEditingId(null)}>
                          Cancel
                        </Button>
                        <Button size="sm" variant="primary" onClick={() => commitEdit(msg._id)}>
                          Save
                        </Button>
                      </div>
                    </div>
                  ) : msg.isDeleted ? (
                    <span style={{ fontStyle: "italic", opacity: 0.72 }}>This message was deleted</span>
                  ) : msg.type === "image" ? (
                    <img
                      src={assetUrl}
                      alt={msg.fileName || "Image attachment"}
                      referrerPolicy="no-referrer"
                      style={{ maxWidth: 280, maxHeight: 280, borderRadius: "var(--radius-md)", display: "block" }}
                    />
                  ) : msg.type === "audio" ? (
                    <audio controls src={assetUrl} style={{ maxWidth: 250 }} />
                  ) : msg.type === "video" ? (
                    <video controls src={assetUrl} style={{ maxWidth: 280, borderRadius: "var(--radius-md)" }} />
                  ) : msg.type === "file" ? (
                    <a
                      href={assetUrl}
                      download={msg.fileName || "attachment"}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                        color: "inherit",
                        textDecoration: "none",
                        fontWeight: 500,
                      }}
                    >
                      <FileText size={16} />
                      <span>{msg.fileName || "Download attachment"}</span>
                      <Download size={14} />
                    </a>
                  ) : (
                    <span style={{ whiteSpace: "pre-wrap" }}>{msg.content}</span>
                  )}

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      gap: 5,
                      marginTop: 4,
                      fontSize: 11,
                      opacity: 0.75,
                    }}
                  >
                    {msg.isEdited && !msg.isDeleted && <span>Edited</span>}
                    <span className="tabular-nums">{formatClock(msg.createdAt)}</span>
                    {isOwn && !msg.isDeleted && (
                      msg.status === "seen" ? (
                        <CheckCheck size={13} aria-label="Read" />
                      ) : msg.status === "delivered" ? (
                        <CheckCheck size={13} style={{ opacity: 0.65 }} aria-label="Delivered" />
                      ) : (
                        <Check size={13} style={{ opacity: 0.65 }} aria-label="Sent" />
                      )
                    )}
                  </div>
                </div>

                {groupedReactions.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                    {groupedReactions.map((r) => {
                      const reactedByMe = r.userIds.includes(String(currentUserId));
                      return (
                        <button
                          key={r.emoji}
                          type="button"
                          onClick={() => onReact(msg._id, r.emoji)}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            padding: "2px 7px",
                            borderRadius: "var(--radius-sm)",
                            border: `1px solid ${reactedByMe ? "var(--accent)" : "var(--border-default)"}`,
                            backgroundColor: reactedByMe ? "var(--accent-soft)" : "var(--bg-surface)",
                            fontSize: 12,
                            cursor: "pointer",
                          }}
                        >
                          <span>{r.emoji}</span>
                          <span className="tabular-nums" style={{ fontSize: 11 }}>
                            {r.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {!msg.isDeleted && (
                <div className="cz-msg-actions">
                  <div style={{ position: "relative" }}>
                    <button
                      type="button"
                      className="cz-btn cz-btn-ghost cz-btn-icon"
                      style={{ width: 28, height: 28, minHeight: 28 }}
                      title="Add reaction"
                      aria-label="Add reaction"
                      onClick={() => setReactOpenId(reactOpenId === msg._id ? null : msg._id)}
                    >
                      <SmilePlus size={14} />
                    </button>
                    {reactOpenId === msg._id && (
                      <div
                        style={{
                          position: "absolute",
                          bottom: "calc(100% + 4px)",
                          right: isOwn ? 0 : "auto",
                          left: isOwn ? "auto" : 0,
                          display: "flex",
                          gap: 2,
                          padding: 4,
                          backgroundColor: "var(--bg-surface)",
                          border: "1px solid var(--border-default)",
                          borderRadius: "var(--radius-md)",
                          boxShadow: "var(--shadow-md)",
                          zIndex: 40,
                        }}
                      >
                        {QUICK_REACTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            className="cz-btn cz-btn-ghost cz-btn-icon"
                            style={{ width: 28, height: 28, minHeight: 28, fontSize: 14 }}
                            onClick={() => {
                              setReactOpenId(null);
                              onReact(msg._id, emoji);
                            }}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    className="cz-btn cz-btn-ghost cz-btn-icon"
                    style={{ width: 28, height: 28, minHeight: 28 }}
                    title="Reply"
                    aria-label="Reply to message"
                    onClick={() => onReply(msg)}
                  >
                    <Reply size={14} />
                  </button>

                  {isOwn && msg.type === "text" && (
                    <button
                      type="button"
                      className="cz-btn cz-btn-ghost cz-btn-icon"
                      style={{ width: 28, height: 28, minHeight: 28 }}
                      title="Edit message"
                      aria-label="Edit message"
                      onClick={() => {
                        setEditingId(msg._id);
                        setEditDraft(msg.content);
                      }}
                    >
                      <Pencil size={13} />
                    </button>
                  )}

                  <button
                    type="button"
                    className="cz-btn cz-btn-ghost cz-btn-icon"
                    style={{ width: 28, height: 28, minHeight: 28, color: "var(--danger)" }}
                    title={isOwn ? "Delete for everyone" : "Delete for me"}
                    aria-label={isOwn ? "Delete for everyone" : "Delete for me"}
                    onClick={() => (isOwn ? onDeleteForEveryone(msg._id) : onDeleteForMe(msg._id))}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {typingUsers.length > 0 && (
        <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", paddingLeft: 4 }}>
          {typingUsers.map((u) => u.username).join(", ")}{" "}
          {typingUsers.length === 1 ? "is" : "are"} typing...
        </div>
      )}

    </div>
  );
}
