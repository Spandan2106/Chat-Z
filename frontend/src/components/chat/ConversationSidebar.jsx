import { Search, Plus, Users as UsersIcon, MessageSquarePlus } from "lucide-react";
import { Avatar, Button, EmptyState, SkeletonRows } from "../ui/Primitives";

function formatShortTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  if (isToday) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

// eslint-disable-next-line react-refresh/only-export-components
export function getChatDisplay(chat, currentUserId) {
  if (!chat) return { title: "", avatar: "", otherUser: null, isGroup: false };
  if (chat.isGroupChat) {
    return {
      title: chat.chatName || "Untitled Group",
      avatar: chat.avatar || "",
      otherUser: null,
      isGroup: true,
    };
  }
  const other = (chat.users || []).find((u) => String(u._id) !== String(currentUserId)) || chat.users?.[0] || null;
  return {
    title: other?.username || chat.chatName || "Direct Message",
    avatar: other?.avatar || "",
    otherUser: other,
    isGroup: false,
  };
}

function getPreviewText(msg) {
  if (!msg) return "No messages yet";
  if (msg.isDeleted) return "Message deleted";
  if (msg.type === "image") return "Photo attachment";
  if (msg.type === "audio") return "Audio message";
  if (msg.type === "video") return "Video attachment";
  if (msg.type === "file") return msg.fileName || "File attachment";
  return msg.content || "";
}

export default function ConversationSidebar({
  chats,
  loading,
  selectedChat,
  onSelectChat,
  currentUserId,
  onlineUserIds,
  searchQuery,
  onSearchChange,
  filter,
  onFilterChange,
  onOpenNewChat,
  onOpenNewGroup,
  hiddenOnMobile,
}) {
  const filteredChats = chats.filter((chat) => {
    if (filter === "direct" && chat.isGroupChat) return false;
    if (filter === "groups" && !chat.isGroupChat) return false;
    if (!searchQuery.trim()) return true;
    const { title, otherUser } = getChatDisplay(chat, currentUserId);
    const q = searchQuery.trim().toLowerCase();
    return (
      title.toLowerCase().includes(q) ||
      (otherUser?.email && otherUser.email.toLowerCase().includes(q)) ||
      (chat.latestMessage?.content && chat.latestMessage.content.toLowerCase().includes(q))
    );
  });

  return (
    <aside className={`cz-chat-sidebar ${hiddenOnMobile ? "mobile-hidden" : ""}`} aria-label="Conversations">
      <div className="cz-chat-sidebar-head">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <h2 style={{ fontSize: "var(--text-base)", fontWeight: 600 }}>Conversations</h2>
          <div style={{ display: "flex", gap: 4 }}>
            <Button
              variant="ghost"
              size="icon"
              onClick={onOpenNewChat}
              title="New direct message"
              aria-label="New direct message"
            >
              <MessageSquarePlus size={17} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={onOpenNewGroup}
              title="Create group"
              aria-label="Create group"
            >
              <UsersIcon size={17} />
            </Button>
          </div>
        </div>

        <div className="cz-input-wrap">
          <span className="cz-input-icon-left">
            <Search size={15} />
          </span>
          <input
            type="search"
            className="cz-input cz-input-has-icon-left"
            placeholder="Search conversations..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search conversations"
            style={{ minHeight: 36 }}
          />
        </div>

        <div className="cz-segmented" role="tablist" aria-label="Conversation filter">
          {[
            { id: "all", label: "All" },
            { id: "direct", label: "Direct" },
            { id: "groups", label: "Groups" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              className={`cz-segmented-btn ${filter === tab.id ? "active" : ""}`}
              onClick={() => onFilterChange(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="cz-chat-list">
        {loading ? (
          <SkeletonRows count={6} height={58} />
        ) : filteredChats.length === 0 ? (
          <EmptyState
            icon={<MessageSquarePlus size={20} />}
            title={searchQuery ? "No matching chats" : "No conversations yet"}
            description={
              searchQuery
                ? "Try searching with a different name or keyword."
                : "Start a direct conversation or create a group channel."
            }
            action={
              !searchQuery && (
                <Button variant="primary" size="sm" onClick={onOpenNewChat}>
                  <Plus size={14} /> New message
                </Button>
              )
            }
          />
        ) : (
          filteredChats.map((chat) => {
            const { title, avatar, otherUser, isGroup } = getChatDisplay(chat, currentUserId);
            const active = selectedChat && String(selectedChat._id) === String(chat._id);
            const isOnline = !isGroup && otherUser && onlineUserIds.includes(String(otherUser._id));
            const unread = chat.unreadCount || 0;
            const timeLabel = formatShortTime(chat.latestMessage?.createdAt || chat.updatedAt);

            return (
              <button
                key={chat._id}
                type="button"
                className={`cz-chat-row ${active ? "active" : ""}`}
                onClick={() => onSelectChat(chat)}
              >
                <Avatar src={avatar} name={title} size={40} online={isOnline} isGroup={isGroup} />
                <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <span
                      style={{
                        fontSize: "var(--text-sm)",
                        fontWeight: unread > 0 ? 600 : 500,
                        color: "var(--text-primary)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {title}
                    </span>
                    <span
                      className="tabular-nums"
                      style={{ fontSize: 11, color: "var(--text-muted)", flexShrink: 0 }}
                    >
                      {timeLabel}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <span
                      style={{
                        fontSize: "var(--text-xs)",
                        color: unread > 0 ? "var(--text-primary)" : "var(--text-secondary)",
                        fontWeight: unread > 0 ? 500 : 400,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {getPreviewText(chat.latestMessage)}
                    </span>
                    {unread > 0 && (
                      <span
                        className="tabular-nums"
                        style={{
                          minWidth: 18,
                          height: 18,
                          padding: "0 5px",
                          borderRadius: "var(--radius-full)",
                          backgroundColor: "var(--accent)",
                          color: "#ffffff",
                          fontSize: 11,
                          fontWeight: 600,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        {unread > 99 ? "99+" : unread}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
