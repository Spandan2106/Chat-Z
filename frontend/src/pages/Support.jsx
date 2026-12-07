import { useState, useEffect, useRef, useCallback } from "react";
import {
  Headphones,
  Send,
  CheckCircle2,
  RotateCcw,
  Plus,
  Ticket as TicketIcon,
  MessageSquare,
  Paperclip,
  X,
} from "lucide-react";
import api from "../api/axios";
import { socket } from "../socket/socket";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Avatar, Button, EmptyState, Modal, SkeletonRows } from "../components/ui/Primitives";
import MessageFeed from "../components/chat/MessageFeed";

function getRole(user) {
  if (!user) return "user";
  if (user.role) return user.role;
  if (user.email === "customercare@gmail.com") return "support";
  if (user.isAdmin) return "admin";
  return "user";
}

function getCustomerFromSupportChat(chat, currentUserId) {
  const users = chat?.users || [];
  const customer = users.find(
    (u) =>
      String(u._id) !== String(currentUserId) &&
      u.role !== "support" &&
      u.email !== "customercare@gmail.com"
  );
  return customer || users.find((u) => String(u._id) !== String(currentUserId)) || users[0] || null;
}

export default function Support() {
  const { user } = useAuth();
  const toast = useToast();
  const role = getRole(user);
  const isStaff = role === "support" || role === "admin";
  const currentUserId = String(user?._id || "");

  const [section, setSection] = useState("live");
  const [statusFilter, setStatusFilter] = useState("all");

  // Live Support Conversations state
  const [conversations, setConversations] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [loadingConvos, setLoadingConvos] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const fileInputRef = useRef(null);

  // Support Tickets state
  const [tickets, setTickets] = useState([]);
  const [activeTicket, setActiveTicket] = useState(null);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [ticketReply, setTicketReply] = useState("");
  const [sendingTicketReply, setSendingTicketReply] = useState(false);
  const [newTicketOpen, setNewTicketOpen] = useState(false);
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketDescription, setTicketDescription] = useState("");
  const [creatingTicket, setCreatingTicket] = useState(false);

  const activeChatRef = useRef(null);
  const activeTicketRef = useRef(null);
  const messageRequestRef = useRef(0);
  const nextMessageCursorRef = useRef(null);
  const loadingOlderMessagesRef = useRef(false);

  useEffect(() => {
    activeChatRef.current = activeChat;
  }, [activeChat]);

  useEffect(() => {
    activeTicketRef.current = activeTicket;
  }, [activeTicket]);

  const loadChatMessages = useCallback(async (chatId) => {
    if (!chatId) return;
    const requestId = ++messageRequestRef.current;
    loadingOlderMessagesRef.current = false;
    nextMessageCursorRef.current = null;
    setLoadingOlderMessages(false);
    setHasMoreMessages(false);
    setLoadingMsgs(true);
    setMessages([]);
    try {
      const { data } = await api.get(`/messages/${chatId}`);
      if (requestId !== messageRequestRef.current) return;
      setMessages(Array.isArray(data?.messages) ? data.messages : []);
      nextMessageCursorRef.current = data?.nextCursor || null;
      setHasMoreMessages(Boolean(data?.hasMore && data?.nextCursor));
      socket.emit("join-chat", chatId);
      await api.put("/messages/read", { chatId }).catch(() => null);
      setConversations((prev) =>
        prev.map((c) => (String(c._id) === String(chatId) ? { ...c, unreadCount: 0 } : c))
      );
    } catch (err) {
      if (requestId === messageRequestRef.current) {
        toast.error(err.response?.data?.message || "Unable to load support conversation.");
        setMessages([]);
      }
    } finally {
      if (requestId === messageRequestRef.current) setLoadingMsgs(false);
    }
  }, [toast]);

  const loadOlderMessages = useCallback(async () => {
    const chatId = String(activeChatRef.current?._id || "");
    const cursor = nextMessageCursorRef.current;
    if (!chatId || !cursor || loadingOlderMessagesRef.current) return;

    const requestId = messageRequestRef.current;
    loadingOlderMessagesRef.current = true;
    setLoadingOlderMessages(true);
    try {
      const { data } = await api.get(`/messages/${chatId}`, { params: cursor });
      if (
        requestId !== messageRequestRef.current ||
        String(activeChatRef.current?._id || "") !== chatId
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

  const loadSupportData = useCallback(async () => {
    setLoadingConvos(true);
    setLoadingTickets(true);
    try {
      if (isStaff) {
        const [convRes, ticketRes] = await Promise.all([
          api.get("/messages/support/conversations"),
          api.get("/users/tickets"),
        ]);
        const list = Array.isArray(convRes.data) ? convRes.data : [];
        setConversations(list);
        if (list.length > 0 && !activeChatRef.current) {
          setActiveChat(list[0]);
          loadChatMessages(list[0]._id);
        }
        const tList = Array.isArray(ticketRes.data) ? ticketRes.data : [];
        setTickets(tList);
        if (tList.length > 0 && !activeTicketRef.current) {
          setActiveTicket(tList[0]);
        }
      } else {
        const [chatRes, ticketRes] = await Promise.all([
          api.post("/messages/support"),
          api.get("/users/tickets"),
        ]);
        const chat = chatRes.data;
        if (chat?._id) {
          setActiveChat(chat);
          setConversations([chat]);
          loadChatMessages(chat._id);
        }
        const tList = Array.isArray(ticketRes.data) ? ticketRes.data : [];
        setTickets(tList);
        if (tList.length > 0) setActiveTicket(tList[0]);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to load support center.");
    } finally {
      setLoadingConvos(false);
      setLoadingTickets(false);
    }
  }, [isStaff, loadChatMessages, toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadSupportData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadSupportData]);

  // Real-time Socket.IO sync for live support chat & tickets (no refresh needed)
  useEffect(() => {
    const onMessageReceived = (incoming) => {
      if (!incoming?._id) return;
      const incomingChatId = String(incoming.chatId?._id || incoming.chatId || "");
      const current = activeChatRef.current;

      if (current && String(current._id) === incomingChatId) {
        setMessages((prev) =>
          prev.some((m) => String(m._id) === String(incoming._id)) ? prev : [...prev, incoming]
        );
        if (String(incoming.sender?._id || incoming.sender) !== currentUserId) {
          api.put("/messages/read", { chatId: incomingChatId }).catch(() => null);
        }
      }

      setConversations((prev) => {
        const idx = prev.findIndex((c) => String(c._id) === incomingChatId);
        if (idx === -1) {
          if (isStaff) {
            api
              .get("/messages/support/conversations")
              .then((r) => setConversations(Array.isArray(r.data) ? r.data : []))
              .catch(() => null);
          }
          return prev;
        }
        const existing = prev[idx];
        const isFromOther = String(incoming.sender?._id || incoming.sender) !== currentUserId;
        const isCurrent = current && String(current._id) === incomingChatId;
        const updated = {
          ...existing,
          latestMessage: incoming,
          updatedAt: incoming.createdAt || new Date().toISOString(),
          unreadCount: isCurrent ? 0 : (existing.unreadCount || 0) + (isFromOther ? 1 : 0),
        };
        return [updated, ...prev.filter((_, i) => i !== idx)];
      });
    };

    const onSupportChatStatus = (updatedChat) => {
      if (!updatedChat?._id) return;
      setConversations((prev) =>
        prev.map((c) => (String(c._id) === String(updatedChat._id) ? { ...c, ...updatedChat } : c))
      );
      if (activeChatRef.current && String(activeChatRef.current._id) === String(updatedChat._id)) {
        setActiveChat((prev) => ({ ...prev, ...updatedChat }));
      }
    };

    const onSupportConversationUpdated = () => {
      if (isStaff) {
        api
          .get("/messages/support/conversations")
          .then((r) => setConversations(Array.isArray(r.data) ? r.data : []))
          .catch(() => null);
      }
    };

    const onTicketCreated = (ticket) => {
      if (!ticket?._id) return;
      setTickets((prev) => (prev.some((t) => String(t._id) === String(ticket._id)) ? prev : [ticket, ...prev]));
    };

    const onTicketUpdated = (updatedTicket) => {
      if (!updatedTicket?._id) return;
      setTickets((prev) => {
        const exists = prev.some((t) => String(t._id) === String(updatedTicket._id));
        if (!exists) return [updatedTicket, ...prev];
        return prev.map((t) => (String(t._id) === String(updatedTicket._id) ? updatedTicket : t));
      });
      if (activeTicketRef.current && String(activeTicketRef.current._id) === String(updatedTicket._id)) {
        setActiveTicket(updatedTicket);
      }
    };

    const onMessageUpdated = (updatedMsg) => {
      if (!updatedMsg?._id) return;
      setMessages((prev) =>
        prev.map((m) => (String(m._id) === String(updatedMsg._id) ? updatedMsg : m))
      );
    };

    const onMessageDeleted = (deletedMsg) => {
      if (!deletedMsg?._id) return;
      setMessages((prev) =>
        prev.map((m) => (String(m._id) === String(deletedMsg._id) ? deletedMsg : m))
      );
    };

    const onMessagesRead = ({ chatId, readerId }) => {
      if (String(readerId) === currentUserId) return;
      if (activeChatRef.current && String(activeChatRef.current._id) === String(chatId)) {
        setMessages((prev) =>
          prev.map((m) =>
            String(m.sender?._id || m.sender) === currentUserId ? { ...m, status: "seen" } : m
          )
        );
      }
    };

    const onReconnect = () => {
      loadSupportData();
      if (activeChatRef.current?._id) {
        loadChatMessages(activeChatRef.current._id);
      }
    };

    socket.on("message received", onMessageReceived);
    socket.on("message-updated", onMessageUpdated);
    socket.on("message-deleted", onMessageDeleted);
    socket.on("messages-read", onMessagesRead);
    socket.on("support:chat-status", onSupportChatStatus);
    socket.on("support:conversation-updated", onSupportConversationUpdated);
    socket.on("support:ticket-created", onTicketCreated);
    socket.on("support:ticket-updated", onTicketUpdated);
    socket.on("connect", onReconnect);

    return () => {
      socket.off("message received", onMessageReceived);
      socket.off("message-updated", onMessageUpdated);
      socket.off("message-deleted", onMessageDeleted);
      socket.off("messages-read", onMessagesRead);
      socket.off("support:chat-status", onSupportChatStatus);
      socket.off("support:conversation-updated", onSupportConversationUpdated);
      socket.off("support:ticket-created", onTicketCreated);
      socket.off("support:ticket-updated", onTicketUpdated);
      socket.off("connect", onReconnect);
    };
  }, [currentUserId, isStaff, loadChatMessages, loadSupportData]);

  const handleSendChatMessage = async (e) => {
    e.preventDefault();
    if (!activeChat || !draft.trim() || sending) return;
    setSending(true);
    try {
      const { data } = await api.post("/messages", {
        chatId: activeChat._id,
        content: draft.trim(),
        replyTo: replyTo?._id || undefined,
      });
      setDraft("");
      setReplyTo(null);
      setMessages((prev) =>
        prev.some((m) => String(m._id) === String(data._id)) ? prev : [...prev, data]
      );
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const handleSupportFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !activeChat) return;
    const formData = new FormData();
    formData.append("chatId", activeChat._id);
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

  const handleEditSupportMessage = async (messageId, newContent) => {
    try {
      const { data } = await api.put(`/messages/${messageId}`, { content: newContent });
      setMessages((prev) => prev.map((m) => (String(m._id) === String(messageId) ? data : m)));
      toast.success("Message updated.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to edit message.");
    }
  };

  const handleReactSupportMessage = async (messageId, emoji) => {
    try {
      const { data } = await api.put(`/messages/${messageId}/react`, { emoji });
      setMessages((prev) => prev.map((m) => (String(m._id) === String(messageId) ? data : m)));
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to add reaction.");
    }
  };

  const handleDeleteSupportForMe = async (messageId) => {
    try {
      await api.delete(`/messages/${messageId}/delete-for-me`);
      setMessages((prev) => prev.filter((m) => String(m._id) !== String(messageId)));
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to delete message.");
    }
  };

  const handleDeleteSupportForEveryone = async (messageId) => {
    try {
      const { data } = await api.delete(`/messages/${messageId}/delete-for-everyone`);
      setMessages((prev) => prev.map((m) => (String(m._id) === String(messageId) ? data : m)));
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to delete message.");
    }
  };

  const handleToggleChatStatus = async (chatId, nextStatus) => {
    try {
      const { data } = await api.put(`/messages/support/${chatId}/status`, { status: nextStatus });
      setActiveChat((prev) => (prev && String(prev._id) === String(chatId) ? { ...prev, ...data } : prev));
      setConversations((prev) =>
        prev.map((c) => (String(c._id) === String(chatId) ? { ...c, ...data } : c))
      );
      toast.success(`Conversation marked as ${nextStatus}.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to update conversation status.");
    }
  };

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketDescription.trim()) {
      toast.error("Please provide a subject and description.");
      return;
    }
    setCreatingTicket(true);
    try {
      const { data } = await api.post("/users/tickets", {
        subject: ticketSubject.trim(),
        description: ticketDescription.trim(),
      });
      setTickets((prev) => (prev.some((t) => String(t._id) === String(data._id)) ? prev : [data, ...prev]));
      setActiveTicket(data);
      setTicketSubject("");
      setTicketDescription("");
      setNewTicketOpen(false);
      toast.success("Support request submitted.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to create support request.");
    } finally {
      setCreatingTicket(false);
    }
  };

  const handleSelectTicket = async (ticket) => {
    setActiveTicket(ticket);
    if ((isStaff && ticket.unreadBySupport) || (!isStaff && ticket.unreadByUser)) {
      try {
        await api.put(`/users/tickets/${ticket._id}/read`);
        setTickets((prev) =>
          prev.map((t) =>
            String(t._id) === String(ticket._id)
              ? { ...t, unreadBySupport: isStaff ? false : t.unreadBySupport, unreadByUser: !isStaff ? false : t.unreadByUser }
              : t
          )
        );
      } catch {
        // non-fatal
      }
    }
  };

  const handleSendTicketReply = async (e) => {
    e.preventDefault();
    if (!activeTicket || !ticketReply.trim() || sendingTicketReply) return;
    setSendingTicketReply(true);
    try {
      const { data } = await api.put("/users/tickets/reply", {
        ticketId: activeTicket._id,
        message: ticketReply.trim(),
      });
      setTicketReply("");
      setActiveTicket(data);
      setTickets((prev) => prev.map((t) => (String(t._id) === String(data._id) ? data : t)));
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send reply.");
    } finally {
      setSendingTicketReply(false);
    }
  };

  const handleUpdateTicketStatus = async (ticketId, status) => {
    try {
      const { data } = await api.put(`/users/tickets/${ticketId}/status`, { status });
      setActiveTicket(data);
      setTickets((prev) => prev.map((t) => (String(t._id) === String(data._id) ? data : t)));
      toast.success(`Ticket marked as ${status}.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to update ticket status.");
    }
  };

  const filteredConversations = conversations.filter((c) => {
    if (statusFilter === "all") return true;
    return (c.supportStatus || "open") === statusFilter;
  });

  const filteredTickets = tickets.filter((t) => {
    if (statusFilter === "all") return true;
    return (t.status || "Open").toLowerCase() === statusFilter;
  });

  return (
    <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {/* Support Subheader */}
      <div
        style={{
          padding: "12px 20px",
          borderBottom: "1px solid var(--border-default)",
          backgroundColor: "var(--bg-surface)",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div className="cz-segmented" role="tablist" aria-label="Support mode">
            <button
              type="button"
              role="tab"
              aria-selected={section === "live"}
              className={`cz-segmented-btn ${section === "live" ? "active" : ""}`}
              onClick={() => setSection("live")}
            >
              Live Support Chat
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === "tickets"}
              className={`cz-segmented-btn ${section === "tickets" ? "active" : ""}`}
              onClick={() => setSection("tickets")}
            >
              Support Requests ({tickets.length})
            </button>
          </div>

          {(isStaff || section === "tickets") && (
            <div className="cz-segmented" role="tablist" aria-label="Status filter">
              {[
                { id: "all", label: "All" },
                { id: "open", label: "Open" },
                { id: "resolved", label: "Resolved" },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === s.id}
                  className={`cz-segmented-btn ${statusFilter === s.id ? "active" : ""}`}
                  onClick={() => setStatusFilter(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {!isStaff && section === "tickets" && (
          <Button variant="primary" size="sm" onClick={() => setNewTicketOpen(true)}>
            <Plus size={14} /> New support request
          </Button>
        )}
      </div>

      {/* LIVE SUPPORT CHAT SECTION */}
      {section === "live" ? (
        <div className="cz-chat-layout">
          {isStaff && (
            <aside className="cz-chat-sidebar" aria-label="Support conversations queue">
              <div className="cz-chat-sidebar-head">
                <h2 style={{ fontSize: "var(--text-sm)", fontWeight: 600 }}>
                  Incoming Support ({filteredConversations.length})
                </h2>
              </div>
              <div className="cz-chat-list">
                {loadingConvos ? (
                  <SkeletonRows count={5} height={56} />
                ) : filteredConversations.length === 0 ? (
                  <EmptyState
                    icon={<Headphones size={18} />}
                    title="Queue is clear"
                    description="No live support conversations match this filter."
                  />
                ) : (
                  filteredConversations.map((chat) => {
                    const customer = getCustomerFromSupportChat(chat, currentUserId);
                    const active = activeChat && String(activeChat._id) === String(chat._id);
                    const status = chat.supportStatus || "open";
                    return (
                      <button
                        key={chat._id}
                        type="button"
                        className={`cz-chat-row ${active ? "active" : ""}`}
                        onClick={() => {
                          setActiveChat(chat);
                          loadChatMessages(chat._id);
                        }}
                      >
                        <Avatar src={customer?.avatar} name={customer?.username || "User"} size={38} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                            <span
                              style={{
                                fontSize: "var(--text-sm)",
                                fontWeight: chat.unreadCount > 0 ? 600 : 500,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {customer?.username || chat.chatName}
                            </span>
                            <span
                              style={{
                                fontSize: 11,
                                color: status === "resolved" ? "var(--success)" : "var(--warning)",
                                fontWeight: 600,
                              }}
                            >
                              {status === "resolved" ? "Resolved" : "Open"}
                            </span>
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                            <span
                              style={{
                                fontSize: "var(--text-xs)",
                                color: "var(--text-muted)",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {chat.latestMessage?.content || customer?.email || "Started conversation"}
                            </span>
                            {chat.unreadCount > 0 && (
                              <span
                                className="tabular-nums"
                                style={{
                                  minWidth: 18,
                                  height: 18,
                                  padding: "0 5px",
                                  borderRadius: "var(--radius-full)",
                                  backgroundColor: "var(--accent)",
                                  color: "#fff",
                                  fontSize: 11,
                                  fontWeight: 600,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                }}
                              >
                                {chat.unreadCount}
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
          )}

          <section className="cz-chat-main" aria-label="Live support messages">
            {!activeChat ? (
              <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <EmptyState
                  icon={<MessageSquare size={20} />}
                  title={isStaff ? "Select a support conversation" : "Starting support channel..."}
                  description={
                    isStaff
                      ? "Pick a customer conversation from the left queue to respond in real time."
                      : "Your live support channel will appear shortly."
                  }
                />
              </div>
            ) : (
              <>
                <header className="cz-chat-header">
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <Avatar
                      src={isStaff ? getCustomerFromSupportChat(activeChat, currentUserId)?.avatar : ""}
                      name={isStaff ? getCustomerFromSupportChat(activeChat, currentUserId)?.username : "Support"}
                      size={36}
                    />
                    <div>
                      <div style={{ fontSize: "var(--text-sm)", fontWeight: 600 }}>
                        {isStaff
                          ? getCustomerFromSupportChat(activeChat, currentUserId)?.username || "Customer"
                          : "Chat_Z Customer Support"}
                      </div>
                      <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                        {isStaff
                          ? getCustomerFromSupportChat(activeChat, currentUserId)?.email
                          : "Live real-time assistance"}{" "}
                        · Status:{" "}
                        <strong style={{ color: activeChat.supportStatus === "resolved" ? "var(--success)" : "var(--warning)" }}>
                          {activeChat.supportStatus === "resolved" ? "Resolved" : "Open"}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {isStaff && (
                    <Button
                      size="sm"
                      variant={activeChat.supportStatus === "resolved" ? "secondary" : "primary"}
                      onClick={() =>
                        handleToggleChatStatus(
                          activeChat._id,
                          activeChat.supportStatus === "resolved" ? "open" : "resolved"
                        )
                      }
                    >
                      {activeChat.supportStatus === "resolved" ? (
                        <>
                          <RotateCcw size={14} /> Reopen
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={14} /> Mark resolved
                        </>
                      )}
                    </Button>
                  )}
                </header>

                <MessageFeed
                  messages={messages}
                  loading={loadingMsgs}
                  hasMore={hasMoreMessages}
                  loadingOlder={loadingOlderMessages}
                  onLoadOlder={loadOlderMessages}
                  currentUserId={currentUserId}
                  isGroupChat={false}
                  typingUsers={[]}
                  searchTerm=""
                  onReply={(msg) => setReplyTo(msg)}
                  onEdit={handleEditSupportMessage}
                  onDeleteForMe={handleDeleteSupportForMe}
                  onDeleteForEveryone={handleDeleteSupportForEveryone}
                  onReact={handleReactSupportMessage}
                />

                <div className="cz-composer">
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
                  <form onSubmit={handleSendChatMessage} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input
                      ref={fileInputRef}
                      type="file"
                      style={{ display: "none" }}
                      onChange={handleSupportFileUpload}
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
                    <input
                      type="text"
                      className="cz-input"
                      placeholder={
                        isStaff
                          ? "Write a real-time reply to the customer..."
                          : "Describe how support can help you..."
                      }
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      maxLength={5000}
                    />
                    <Button type="submit" variant="primary" loading={sending} disabled={!draft.trim()}>
                      <Send size={15} /> Send
                    </Button>
                  </form>
                </div>
              </>
            )}
          </section>
        </div>
      ) : (
        /* SUPPORT TICKETS SECTION */
        <div className="cz-chat-layout">
          <aside className="cz-chat-sidebar" aria-label="Support requests list">
            <div className="cz-chat-sidebar-head">
              <h2 style={{ fontSize: "var(--text-sm)", fontWeight: 600 }}>
                {isStaff ? "All Support Requests" : "Your Support Requests"}
              </h2>
            </div>
            <div className="cz-chat-list">
              {loadingTickets ? (
                <SkeletonRows count={4} height={58} />
              ) : filteredTickets.length === 0 ? (
                <EmptyState
                  icon={<TicketIcon size={18} />}
                  title="No support requests"
                  description={
                    isStaff
                      ? "No customer tickets match the selected status."
                      : "Need tracked assistance? Create a support request."
                  }
                  action={
                    !isStaff && (
                      <Button variant="primary" size="sm" onClick={() => setNewTicketOpen(true)}>
                        <Plus size={14} /> Create request
                      </Button>
                    )
                  }
                />
              ) : (
                filteredTickets.map((ticket) => {
                  const active = activeTicket && String(activeTicket._id) === String(ticket._id);
                  const unread = isStaff ? ticket.unreadBySupport : ticket.unreadByUser;
                  return (
                    <button
                      key={ticket._id}
                      type="button"
                      className={`cz-chat-row ${active ? "active" : ""}`}
                      onClick={() => handleSelectTicket(ticket)}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                          <span
                            style={{
                              fontSize: "var(--text-sm)",
                              fontWeight: unread ? 700 : 500,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {ticket.subject}
                          </span>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              color: ticket.status === "Resolved" ? "var(--success)" : "var(--warning)",
                            }}
                          >
                            {ticket.status}
                          </span>
                        </div>
                        <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginTop: 2 }}>
                          {isStaff ? `${ticket.user?.username || "User"} · ` : ""}
                          {ticket.responses?.length || 0} replies
                          {unread ? " · New update" : ""}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          <section className="cz-chat-main" aria-label="Support request detail">
            {!activeTicket ? (
              <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <EmptyState
                  icon={<TicketIcon size={20} />}
                  title="Select a support request"
                  description="Choose a request on the left to view the full conversation thread and reply."
                />
              </div>
            ) : (
              <>
                <header className="cz-chat-header">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: "var(--text-sm)", fontWeight: 600 }}>{activeTicket.subject}</div>
                    <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                      Opened by {activeTicket.user?.username || "User"} ({activeTicket.user?.email}) ·{" "}
                      <strong style={{ color: activeTicket.status === "Resolved" ? "var(--success)" : "var(--warning)" }}>
                        {activeTicket.status}
                      </strong>
                    </div>
                  </div>
                  {isStaff && (
                    <Button
                      size="sm"
                      variant={activeTicket.status === "Resolved" ? "secondary" : "primary"}
                      onClick={() =>
                        handleUpdateTicketStatus(
                          activeTicket._id,
                          activeTicket.status === "Resolved" ? "Open" : "Resolved"
                        )
                      }
                    >
                      {activeTicket.status === "Resolved" ? "Reopen ticket" : "Mark resolved"}
                    </Button>
                  )}
                </header>

                <div className="cz-messages-viewport">
                  <div className="cz-surface" style={{ padding: 16 }}>
                    <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginBottom: 6 }}>
                      Original request · {new Date(activeTicket.createdAt).toLocaleString()}
                    </div>
                    <p style={{ fontSize: "var(--text-sm)", whiteSpace: "pre-wrap" }}>
                      {activeTicket.description}
                    </p>
                  </div>

                  {(activeTicket.responses || []).map((resp, i) => {
                    const isOwn = String(resp.sender?._id || resp.sender) === currentUserId;
                    return (
                      <div key={resp._id || i} className={`cz-msg-row ${isOwn ? "own" : "other"}`}>
                        <div className="cz-msg-bubble">
                          <div style={{ fontSize: 11, fontWeight: 600, opacity: 0.8, marginBottom: 4 }}>
                            {resp.sender?.username || (isOwn ? "You" : "Support")}
                          </div>
                          <div style={{ whiteSpace: "pre-wrap" }}>{resp.message}</div>
                          <div className="tabular-nums" style={{ fontSize: 11, opacity: 0.72, marginTop: 4, textAlign: "right" }}>
                            {resp.createdAt ? new Date(resp.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="cz-composer">
                  <form onSubmit={handleSendTicketReply} style={{ display: "flex", gap: 8 }}>
                    <input
                      type="text"
                      className="cz-input"
                      placeholder="Write a real-time reply on this ticket..."
                      value={ticketReply}
                      onChange={(e) => setTicketReply(e.target.value)}
                      maxLength={2000}
                    />
                    <Button type="submit" variant="primary" loading={sendingTicketReply} disabled={!ticketReply.trim()}>
                      <Send size={15} /> Reply
                    </Button>
                  </form>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* New Ticket Modal */}
      <Modal
        open={newTicketOpen}
        onClose={() => setNewTicketOpen(false)}
        title="Create support request"
        footer={
          <>
            <Button variant="secondary" onClick={() => setNewTicketOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={creatingTicket} onClick={handleCreateTicket}>
              Submit request
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreateTicket} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="cz-field">
            <label className="cz-label" htmlFor="ticket-subject">
              Subject
            </label>
            <input
              id="ticket-subject"
              className="cz-input"
              placeholder="Brief summary of your issue"
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              maxLength={160}
              required
            />
          </div>
          <div className="cz-field">
            <label className="cz-label" htmlFor="ticket-desc">
              Details
            </label>
            <textarea
              id="ticket-desc"
              className="cz-textarea"
              rows={4}
              placeholder="Share relevant details so our support team can assist quickly..."
              value={ticketDescription}
              onChange={(e) => setTicketDescription(e.target.value)}
              maxLength={2000}
              required
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
