import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "react-router-dom";
import {
  ArrowLeft,
  Info,
  Paperclip,
  Search,
  Send,
  X,
  Ban,
  MessageSquare,
  Plus,
} from "lucide-react";
import api from "../api/axios";
import { socket } from "../socket/socket";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Avatar, Button, ConfirmDialog, EmptyState } from "../components/ui/Primitives";
import ConversationSidebar, { getChatDisplay } from "../components/chat/ConversationSidebar";
import MessageFeed from "../components/chat/MessageFeed";
import VirtualKeyboard from "../components/VirtualKeyboard";
import ConversationInfoPanel from "../components/chat/ConversationInfoPanel";
import { NewDirectChatModal, CreateGroupModal } from "../components/chat/NewChatModals";

export default function Users() {
  const { user } = useAuth();
  const toast = useToast();
  const location = useLocation();

  const [chats, setChats] = useState([]);
  const [chatsLoading, setChatsLoading] = useState(true);
  const [selectedChat, setSelectedChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);

  const [sidebarSearch, setSidebarSearch] = useState("");
  const [sidebarFilter, setSidebarFilter] = useState("all");
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearchTerm, setChatSearchTerm] = useState("");
  const [infoOpen, setInfoOpen] = useState(false);

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [replyTo, setReplyTo] = useState(null);

  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [blockedIds, setBlockedIds] = useState([]);
  const [blockedByOtherIds, setBlockedByOtherIds] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const selectedChatRef = useRef(null);
  const messageRequestRef = useRef(0);
  const nextMessageCursorRef = useRef(null);
  const loadingOlderMessagesRef = useRef(false);
  const typingTimerRef = useRef(null);
  const isTypingRef = useRef(false);
  const fileInputRef = useRef(null);
  const draftInputRef = useRef(null);

  const currentUserId = String(user?._id || "");

  useEffect(() => {
    selectedChatRef.current = selectedChat;
  }, [selectedChat]);

  const fetchChats = useCallback(async () => {
    try {
      const { data } = await api.get("/messages/chat");
      const list = Array.isArray(data) ? data : [];
      setChats(list);
      const incomingBlocked = [];
      list.forEach((c) => {
        if (!c.isGroupChat && c.blockedByOther) {
          const other = (c.users || []).find((u) => String(u._id || u) !== currentUserId);
          if (other) incomingBlocked.push(String(other._id || other));
        }
      });
      setBlockedByOtherIds(incomingBlocked);
      return list;
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to load conversations.");
      return [];
    } finally {
      setChatsLoading(false);
    }
  }, [currentUserId, toast]);

  const fetchBlocked = useCallback(async () => {
    try {
      const { data } = await api.get("/users/blocked");
      const ids = (Array.isArray(data) ? data : []).map((u) => String(u._id || u));
      setBlockedIds(ids);
    } catch {
      // non-fatal
    }
  }, []);

  const fetchMessages = useCallback(
    async (chatId) => {
      if (!chatId) return;
      const requestId = ++messageRequestRef.current;
      loadingOlderMessagesRef.current = false;
      nextMessageCursorRef.current = null;
      setLoadingOlderMessages(false);
      setHasMoreMessages(false);
      setMessagesLoading(true);
      setMessages([]);
      try {
        const { data } = await api.get(`/messages/${chatId}`);
        if (requestId !== messageRequestRef.current) return;
        setMessages(Array.isArray(data?.messages) ? data.messages : []);
        nextMessageCursorRef.current = data?.nextCursor || null;
        setHasMoreMessages(Boolean(data?.hasMore && data?.nextCursor));
        socket.emit("join-chat", chatId);
        await api.put("/messages/read", { chatId }).catch(() => null);
        setChats((prev) =>
          prev.map((c) => (String(c._id) === String(chatId) ? { ...c, unreadCount: 0 } : c))
        );
      } catch (err) {
        if (requestId === messageRequestRef.current) {
          toast.error(err.response?.data?.message || "Unable to load messages.");
          setMessages([]);
        }
      } finally {
        if (requestId === messageRequestRef.current) setMessagesLoading(false);
      }
    },
    [toast]
  );

  const loadOlderMessages = useCallback(async () => {
    const chatId = String(selectedChatRef.current?._id || "");
    const cursor = nextMessageCursorRef.current;
    if (!chatId || !cursor || loadingOlderMessagesRef.current) return;

    const requestId = messageRequestRef.current;
    loadingOlderMessagesRef.current = true;
    setLoadingOlderMessages(true);
    try {
      const { data } = await api.get(`/messages/${chatId}`, { params: cursor });
      if (
        requestId !== messageRequestRef.current ||
        String(selectedChatRef.current?._id || "") !== chatId
      ) {
        return;
      }

      const olderMessages = Array.isArray(data?.messages) ? data.messages : [];
      setMessages((prev) => {
        const existingIds = new Set(prev.map((message) => String(message._id)));
        return [
          ...olderMessages.filter((message) => !existingIds.has(String(message._id))),
          ...prev,
        ];
      });
      nextMessageCursorRef.current = data?.nextCursor || null;
      setHasMoreMessages(Boolean(data?.hasMore && data?.nextCursor));
    } catch (err) {
      if (requestId === messageRequestRef.current) {
        toast.error(err.response?.data?.message || "Unable to load older messages.");
      }
    } finally {
      if (requestId === messageRequestRef.current) {
        loadingOlderMessagesRef.current = false;
        setLoadingOlderMessages(false);
      }
    }
  }, [toast]);

  // Initial load + handle navigation state (e.g. from Contacts page)
  useEffect(() => {
    let active = true;
    (async () => {
      const list = await fetchChats();
      await fetchBlocked();
      if (!active) return;

      const requestedChatId = location.state?.selectedChatId;
      if (requestedChatId) {
        const found = list.find((c) => String(c._id) === String(requestedChatId));
        if (found) {
          setSelectedChat(found);
          fetchMessages(found._id);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchChats, fetchBlocked, fetchMessages, location.state]);

  // Real-time Socket.IO listeners
  useEffect(() => {
    const handleOnlineUsers = (ids) => {
      if (Array.isArray(ids)) setOnlineUserIds(ids.map(String));
    };
    const handleUserOnline = ({ userId }) => {
      if (!userId) return;
      setOnlineUserIds((prev) => {
        const id = String(userId);
        return prev.includes(id) ? prev : [...prev, id];
      });
    };
    const handleUserOffline = ({ userId }) => {
      if (!userId) return;
      setOnlineUserIds((prev) => prev.filter((id) => id !== String(userId)));
    };

    const handleMessageReceived = (incoming) => {
      if (!incoming || !incoming._id) return;
      const incomingChatId = String(incoming.chatId?._id || incoming.chatId || "");
      const activeChat = selectedChatRef.current;
      const isCurrent = activeChat && String(activeChat._id) === incomingChatId;

      if (isCurrent) {
        setMessages((prev) => {
          if (prev.some((m) => String(m._id) === String(incoming._id))) return prev;
          return [...prev, incoming];
        });
        if (String(incoming.sender?._id || incoming.sender) !== currentUserId) {
          api.put("/messages/read", { chatId: incomingChatId }).catch(() => null);
        }
      }

      setChats((prev) => {
        const idx = prev.findIndex((c) => String(c._id) === incomingChatId);
        if (idx === -1) {
          fetchChats();
          return prev;
        }
        const existing = prev[idx];
        const isFromOther = String(incoming.sender?._id || incoming.sender) !== currentUserId;
        const updated = {
          ...existing,
          latestMessage: incoming,
          updatedAt: incoming.createdAt || new Date().toISOString(),
          unreadCount: isCurrent ? 0 : (existing.unreadCount || 0) + (isFromOther ? 1 : 0),
        };
        const rest = prev.filter((_, i) => i !== idx);
        return [updated, ...rest];
      });
    };

    const handleMessageUpdated = (updatedMsg) => {
      if (!updatedMsg?._id) return;
      setMessages((prev) =>
        prev.map((m) => (String(m._id) === String(updatedMsg._id) ? updatedMsg : m))
      );
    };

    const handleMessageDeleted = (deletedMsg) => {
      if (!deletedMsg?._id) return;
      setMessages((prev) =>
        prev.map((m) => (String(m._id) === String(deletedMsg._id) ? deletedMsg : m))
      );
    };

    const handleMessagesRead = ({ chatId, readerId }) => {
      if (String(readerId) === currentUserId) return;
      if (selectedChatRef.current && String(selectedChatRef.current._id) === String(chatId)) {
        setMessages((prev) =>
          prev.map((m) =>
            String(m.sender?._id || m.sender) === currentUserId ? { ...m, status: "seen" } : m
          )
        );
      }
    };

    const handleTyping = ({ userId, username, chatId }) => {
      if (String(userId) === currentUserId) return;
      if (!selectedChatRef.current || String(selectedChatRef.current._id) !== String(chatId)) return;
      setTypingUsers((prev) =>
        prev.some((u) => String(u.userId) === String(userId))
          ? prev
          : [...prev, { userId: String(userId), username: username || "Someone" }]
      );
    };

    const handleStopTyping = ({ userId, chatId }) => {
      if (!selectedChatRef.current || String(selectedChatRef.current._id) !== String(chatId)) return;
      setTypingUsers((prev) => prev.filter((u) => String(u.userId) !== String(userId)));
    };

    const handleGroupUpdate = (updatedChat) => {
      if (!updatedChat?._id) return;
      const stillMember = (updatedChat.users || []).some(
        (u) => String(u._id || u) === currentUserId
      );
      if (!stillMember) {
        setChats((prev) => prev.filter((c) => String(c._id) !== String(updatedChat._id)));
        if (selectedChatRef.current && String(selectedChatRef.current._id) === String(updatedChat._id)) {
          messageRequestRef.current += 1;
          loadingOlderMessagesRef.current = false;
          nextMessageCursorRef.current = null;
          setLoadingOlderMessages(false);
          setHasMoreMessages(false);
          setSelectedChat(null);
          setMessages([]);
          setInfoOpen(false);
          toast.info("You are no longer a member of this group.");
        }
        return;
      }
      setChats((prev) => {
        const exists = prev.some((c) => String(c._id) === String(updatedChat._id));
        if (!exists) return [updatedChat, ...prev];
        return prev.map((c) =>
          String(c._id) === String(updatedChat._id) ? { ...c, ...updatedChat } : c
        );
      });
      if (selectedChatRef.current && String(selectedChatRef.current._id) === String(updatedChat._id)) {
        setSelectedChat((prev) => ({ ...prev, ...updatedChat }));
      }
    };

    const handleGroupDeleted = (payload) => {
      const deletedId = typeof payload === "string" ? payload : payload?.chatId;
      if (!deletedId) return;
      setChats((prev) => prev.filter((c) => String(c._id) !== String(deletedId)));
      if (selectedChatRef.current && String(selectedChatRef.current._id) === String(deletedId)) {
        messageRequestRef.current += 1;
        loadingOlderMessagesRef.current = false;
        nextMessageCursorRef.current = null;
        setLoadingOlderMessages(false);
        setHasMoreMessages(false);
        setSelectedChat(null);
        setMessages([]);
        setInfoOpen(false);
        toast.info("This group conversation was removed.");
      }
    };

    const handleBlockStatus = (payload) => {
      fetchBlocked();
      if (payload?.direction === "incoming" && payload?.targetUserId) {
        const target = String(payload.targetUserId);
        setBlockedByOtherIds((prev) =>
          payload.blocked
            ? prev.includes(target)
              ? prev
              : [...prev, target]
            : prev.filter((id) => id !== target)
        );
      }
    };

    const syncOnlinePresence = () => {
      if (socket.connected) {
        socket.emit("get-online-users", (ids) => {
          if (Array.isArray(ids)) setOnlineUserIds(ids.map(String));
        });
      }
    };

    const handleReconnect = () => {
      syncOnlinePresence();
      fetchChats();
      fetchBlocked();
      if (selectedChatRef.current?._id) {
        fetchMessages(selectedChatRef.current._id);
      }
    };

    syncOnlinePresence();

    socket.on("online-users", handleOnlineUsers);
    socket.on("user-online", handleUserOnline);
    socket.on("user-offline", handleUserOffline);
    socket.on("message received", handleMessageReceived);
    socket.on("message-updated", handleMessageUpdated);
    socket.on("message-deleted", handleMessageDeleted);
    socket.on("messages-read", handleMessagesRead);
    socket.on("user-typing", handleTyping);
    socket.on("stop-typing", handleStopTyping);
    socket.on("chat-group-update", handleGroupUpdate);
    socket.on("chat-group-deleted", handleGroupDeleted);
    socket.on("block-status-updated", handleBlockStatus);
    socket.on("connect", handleReconnect);

    return () => {
      socket.off("online-users", handleOnlineUsers);
      socket.off("user-online", handleUserOnline);
      socket.off("user-offline", handleUserOffline);
      socket.off("message received", handleMessageReceived);
      socket.off("message-updated", handleMessageUpdated);
      socket.off("message-deleted", handleMessageDeleted);
      socket.off("messages-read", handleMessagesRead);
      socket.off("user-typing", handleTyping);
      socket.off("stop-typing", handleStopTyping);
      socket.off("chat-group-update", handleGroupUpdate);
      socket.off("chat-group-deleted", handleGroupDeleted);
      socket.off("block-status-updated", handleBlockStatus);
      socket.off("connect", handleReconnect);
    };
  }, [currentUserId, fetchBlocked, fetchChats, fetchMessages, toast]);

  const handleSelectChat = (chat) => {
    setSelectedChat(chat);
    setReplyTo(null);
    setTypingUsers([]);
    setChatSearchOpen(false);
    setChatSearchTerm("");
    fetchMessages(chat._id);
  };

  const handleDraftChange = (value) => {
    setDraft(value);
    if (!selectedChat) return;

    if (!isTypingRef.current && value.trim()) {
      isTypingRef.current = true;
      socket.emit("typing", { chatId: selectedChat._id });
    }
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      if (isTypingRef.current && selectedChatRef.current) {
        socket.emit("stop-typing", { chatId: selectedChatRef.current._id });
        isTypingRef.current = false;
      }
    }, 1800);
  };

  const handleVirtualKey = (key) => {
    const input = draftInputRef.current;
    const start = input?.selectionStart ?? draft.length;
    const end = input?.selectionEnd ?? start;
    const next = key === "Backspace"
      ? start === end
        ? `${draft.slice(0, Math.max(0, start - 1))}${draft.slice(end)}`
        : `${draft.slice(0, start)}${draft.slice(end)}`
      : `${draft.slice(0, start)}${key}${draft.slice(end)}`;
    const cursor = key === "Backspace" ? (start === end ? Math.max(0, start - 1) : start) : start + key.length;
    handleDraftChange(next);
    requestAnimationFrame(() => {
      draftInputRef.current?.focus();
      draftInputRef.current?.setSelectionRange(cursor, cursor);
    });
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!selectedChat || !draft.trim() || sending) return;

    const text = draft.trim();
    setSending(true);
    if (isTypingRef.current) {
      socket.emit("stop-typing", { chatId: selectedChat._id });
      isTypingRef.current = false;
    }

    try {
      const { data } = await api.post("/messages", {
        chatId: selectedChat._id,
        content: text,
        replyTo: replyTo?._id || undefined,
      });
      setDraft("");
      setReplyTo(null);
      setMessages((prev) =>
        prev.some((m) => String(m._id) === String(data._id)) ? prev : [...prev, data]
      );
      setChats((prev) => {
        const rest = prev.filter((c) => String(c._id) !== String(selectedChat._id));
        return [
          { ...selectedChat, latestMessage: data, updatedAt: data.createdAt, unreadCount: 0 },
          ...rest,
        ];
      });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !selectedChat) return;

    const formData = new FormData();
    formData.append("chatId", selectedChat._id);
    formData.append("file", file);

    setUploading(true);
    try {
      const { data } = await api.post("/messages/media", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setMessages((prev) =>
        prev.some((m) => String(m._id) === String(data._id)) ? prev : [...prev, data]
      );
      toast.success("Attachment sent.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to upload attachment.");
    } finally {
      setUploading(false);
    }
  };

  const handleEditMessage = async (messageId, newContent) => {
    try {
      const { data } = await api.put(`/messages/${messageId}`, { content: newContent });
      setMessages((prev) => prev.map((m) => (String(m._id) === String(messageId) ? data : m)));
      toast.success("Message updated.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to edit message.");
    }
  };

  const handleReactMessage = async (messageId, emoji) => {
    try {
      const { data } = await api.put(`/messages/${messageId}/react`, { emoji });
      setMessages((prev) => prev.map((m) => (String(m._id) === String(messageId) ? data : m)));
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to add reaction.");
    }
  };

  const handleDeleteForMe = async (messageId) => {
    try {
      await api.delete(`/messages/${messageId}/delete-for-me`);
      setMessages((prev) => prev.filter((m) => String(m._id) !== String(messageId)));
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to delete message.");
    }
  };

  const handleDeleteForEveryone = async (messageId) => {
    try {
      const { data } = await api.delete(`/messages/${messageId}/delete-for-everyone`);
      setMessages((prev) => prev.map((m) => (String(m._id) === String(messageId) ? data : m)));
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to delete message.");
    }
  };

  const handleToggleBlock = async (targetUserId, shouldBlock) => {
    try {
      await api.put(shouldBlock ? "/users/block" : "/users/unblock", { userId: targetUserId });
      await fetchBlocked();
      toast.info(shouldBlock ? "User blocked." : "User unblocked.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to update block status.");
    }
  };

  const handleClearHistory = async () => {
    if (!selectedChat) return;
    try {
      await api.delete(`/messages/${selectedChat._id}`);
      messageRequestRef.current += 1;
      loadingOlderMessagesRef.current = false;
      setMessages([]);
      setHasMoreMessages(false);
      setLoadingOlderMessages(false);
      nextMessageCursorRef.current = null;
      setClearConfirmOpen(false);
      toast.info("Conversation cleared from your view.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to clear history.");
    }
  };

  const handleChatCreatedOrOpened = (chat) => {
    setChats((prev) => {
      const exists = prev.some((c) => String(c._id) === String(chat._id));
      return exists ? prev : [chat, ...prev];
    });
    handleSelectChat(chat);
  };

  const activeDisplay = getChatDisplay(selectedChat, currentUserId);
  const isOtherOnline =
    !activeDisplay.isGroup &&
    activeDisplay.otherUser &&
    onlineUserIds.includes(String(activeDisplay.otherUser._id));
  const isBlockedByMe =
    !activeDisplay.isGroup &&
    activeDisplay.otherUser &&
    blockedIds.includes(String(activeDisplay.otherUser._id));
  const isBlockedByOther =
    !activeDisplay.isGroup &&
    activeDisplay.otherUser &&
    blockedByOtherIds.includes(String(activeDisplay.otherUser._id));

  return (
    <div className="cz-chat-layout">
      <ConversationSidebar
        chats={chats}
        loading={chatsLoading}
        selectedChat={selectedChat}
        onSelectChat={handleSelectChat}
        currentUserId={currentUserId}
        onlineUserIds={onlineUserIds}
        searchQuery={sidebarSearch}
        onSearchChange={setSidebarSearch}
        filter={sidebarFilter}
        onFilterChange={setSidebarFilter}
        onOpenNewChat={() => setNewChatOpen(true)}
        onOpenNewGroup={() => setNewGroupOpen(true)}
        hiddenOnMobile={Boolean(selectedChat)}
      />

      <section
        className={`cz-chat-main ${!selectedChat ? "mobile-hidden" : ""}`}
        aria-label="Active conversation"
      >
        {!selectedChat ? (
          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <EmptyState
              icon={<MessageSquare size={22} />}
              title="Select a conversation"
              description="Choose an existing chat from the sidebar or start a new direct or group conversation."
              action={
                <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                  <Button variant="primary" onClick={() => setNewChatOpen(true)}>
                    <Plus size={15} /> New message
                  </Button>
                  <Button variant="secondary" onClick={() => setNewGroupOpen(true)}>
                    Create group
                  </Button>
                </div>
              }
            />
          </div>
        ) : (
          <>
            <header className="cz-chat-header">
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <Button
                  variant="ghost"
                  size="icon"
                  className="cz-mobile-back"
                  onClick={() => {
                    setSelectedChat(null);
                    setInfoOpen(false);
                  }}
                  aria-label="Back to conversations"
                >
                  <ArrowLeft size={18} />
                </Button>
                <Avatar
                  src={activeDisplay.avatar}
                  name={activeDisplay.title}
                  size={36}
                  isGroup={activeDisplay.isGroup}
                  online={isOtherOnline}
                />
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: "var(--text-sm)",
                      fontWeight: 600,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {activeDisplay.title}
                  </div>
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                    {activeDisplay.isGroup
                      ? `${selectedChat.users?.length || 0} members`
                      : isOtherOnline
                      ? "Online"
                      : "Offline"}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <Button
                  variant={chatSearchOpen ? "secondary" : "ghost"}
                  size="icon"
                  onClick={() => {
                    setChatSearchOpen((o) => !o);
                    if (chatSearchOpen) setChatSearchTerm("");
                  }}
                  title="Search in conversation"
                  aria-label="Search in conversation"
                >
                  <Search size={16} />
                </Button>
                <Button
                  variant={infoOpen ? "secondary" : "ghost"}
                  size="icon"
                  onClick={() => setInfoOpen((o) => !o)}
                  title="Conversation details"
                  aria-label="Conversation details"
                >
                  <Info size={16} />
                </Button>
              </div>
            </header>

            {chatSearchOpen && (
              <div
                style={{
                  padding: "8px 18px",
                  borderBottom: "1px solid var(--border-default)",
                  backgroundColor: "var(--bg-surface)",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <Search size={14} color="var(--text-muted)" />
                <input
                  type="search"
                  className="cz-input"
                  style={{ minHeight: 34 }}
                  placeholder="Filter messages in this conversation..."
                  value={chatSearchTerm}
                  onChange={(e) => setChatSearchTerm(e.target.value)}
                  autoFocus
                />
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setChatSearchOpen(false);
                    setChatSearchTerm("");
                  }}
                  aria-label="Close message search"
                >
                  <X size={15} />
                </Button>
              </div>
            )}

            <MessageFeed
              messages={messages}
              loading={messagesLoading}
              hasMore={hasMoreMessages}
              loadingOlder={loadingOlderMessages}
              onLoadOlder={loadOlderMessages}
              currentUserId={currentUserId}
              isGroupChat={activeDisplay.isGroup}
              typingUsers={typingUsers}
              searchTerm={chatSearchTerm}
              onReply={(msg) => setReplyTo(msg)}
              onEdit={handleEditMessage}
              onDeleteForMe={handleDeleteForMe}
              onDeleteForEveryone={handleDeleteForEveryone}
              onReact={handleReactMessage}
            />

            <div className="cz-composer">
              {isBlockedByMe ? (
                <div
                  className="cz-alert cz-alert-warning"
                  style={{ justifyContent: "space-between", alignItems: "center" }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Ban size={15} />
                    You have blocked {activeDisplay.title}. Unblock to resume messaging.
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleToggleBlock(activeDisplay.otherUser._id, false)}
                  >
                    Unblock
                  </Button>
                </div>
              ) : isBlockedByOther ? (
                <div className="cz-alert cz-alert-warning" style={{ alignItems: "center" }}>
                  <Ban size={15} />
                  <span>You cannot send messages in this conversation because this user has blocked you.</span>
                </div>
              ) : (
                <>
                  {replyTo && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        padding: "6px 10px",
                        borderRadius: "var(--radius-sm)",
                        backgroundColor: "var(--bg-subtle)",
                        fontSize: "var(--text-xs)",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <span style={{ fontWeight: 600 }}>
                          Replying to {replyTo.sender?.username || "message"}:
                        </span>{" "}
                        <span style={{ color: "var(--text-secondary)" }}>
                          {(replyTo.content || "").slice(0, 90)}
                        </span>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        style={{ width: 24, height: 24, minHeight: 24 }}
                        onClick={() => setReplyTo(null)}
                        aria-label="Cancel reply"
                      >
                        <X size={13} />
                      </Button>
                    </div>
                  )}

                  <form onSubmit={handleSendMessage} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input
                      ref={fileInputRef}
                      type="file"
                      style={{ display: "none" }}
                      onChange={handleFileUpload}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      loading={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      title="Attach file"
                      aria-label="Attach file"
                    >
                      <Paperclip size={17} />
                    </Button>

                    <VirtualKeyboard onInsert={handleVirtualKey} />

                    <input
                      ref={draftInputRef}
                      type="text"
                      className="cz-input"
                      style={{ minWidth: 0, flex: 1 }}
                      placeholder={`Message ${activeDisplay.title}...`}
                      value={draft}
                      onChange={(e) => handleDraftChange(e.target.value)}
                      maxLength={5000}
                      aria-label="Message input"
                    />

                    <Button
                      type="submit"
                      variant="primary"
                      loading={sending}
                      disabled={!draft.trim()}
                      aria-label="Send message"
                    >
                      <Send size={15} />
                      Send
                    </Button>
                  </form>
                </>
              )}
            </div>
          </>
        )}
      </section>

      {infoOpen && selectedChat && (
        <ConversationInfoPanel
          chat={selectedChat}
          currentUserId={currentUserId}
          onlineUserIds={onlineUserIds}
          isBlockedByMe={isBlockedByMe}
          onClose={() => setInfoOpen(false)}
          onChatUpdated={(updated) => {
            setSelectedChat((prev) => ({ ...prev, ...updated }));
            setChats((prev) =>
              prev.map((c) => (String(c._id) === String(updated._id) ? { ...c, ...updated } : c))
            );
          }}
          onChatRemoved={(removedId) => {
            setChats((prev) => prev.filter((c) => String(c._id) !== String(removedId)));
            messageRequestRef.current += 1;
            loadingOlderMessagesRef.current = false;
            nextMessageCursorRef.current = null;
            setLoadingOlderMessages(false);
            setHasMoreMessages(false);
            setSelectedChat(null);
            setMessages([]);
            setInfoOpen(false);
          }}
          onToggleBlock={handleToggleBlock}
          onClearHistory={() => setClearConfirmOpen(true)}
        />
      )}

      <NewDirectChatModal
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        onChatReady={handleChatCreatedOrOpened}
      />

      <CreateGroupModal
        open={newGroupOpen}
        onClose={() => setNewGroupOpen(false)}
        onGroupCreated={handleChatCreatedOrOpened}
      />

      <ConfirmDialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={handleClearHistory}
        title="Clear conversation history?"
        description="Messages in this conversation will be hidden from your view. Other participants will still keep their copy."
        confirmLabel="Clear history"
        danger
      />
    </div>
  );
}
