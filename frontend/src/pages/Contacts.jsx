import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  MessageSquare,
  UserPlus,
  UserMinus,
  Ban,
  ShieldCheck,
  Users as UsersIcon,
} from "lucide-react";
import api from "../api/axios";
import { useToast } from "../context/ToastContext";
import { Avatar, Button, EmptyState, SkeletonRows } from "../components/ui/Primitives";

export default function Contacts() {
  const navigate = useNavigate();
  const toast = useToast();

  const [tab, setTab] = useState("contacts");
  const [contacts, setContacts] = useState([]);
  const [directory, setDirectory] = useState([]);
  const [blocked, setBlocked] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const loadContactsAndBlocked = useCallback(async () => {
    setLoading(true);
    try {
      const [contactsRes, blockedRes] = await Promise.all([
        api.get("/users/contacts"),
        api.get("/users/blocked"),
      ]);
      setContacts(Array.isArray(contactsRes.data) ? contactsRes.data : []);
      setBlocked(Array.isArray(blockedRes.data) ? blockedRes.data : []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to load contacts.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadContactsAndBlocked();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadContactsAndBlocked]);

  useEffect(() => {
    if (tab !== "directory") return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get(`/users?search=${encodeURIComponent(query.trim())}&limit=30`);
        if (active) setDirectory(Array.isArray(data) ? data : []);
      } catch {
        if (active) setDirectory([]);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tab, query]);

  const contactIds = new Set(contacts.map((c) => String(c._id)));
  const blockedIds = new Set(blocked.map((b) => String(b._id)));

  const handleStartChat = async (userId) => {
    setBusyId(userId);
    try {
      const { data } = await api.post("/messages/chat", { userId });
      navigate("/users", { state: { selectedChatId: data._id } });
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to open conversation.");
    } finally {
      setBusyId(null);
    }
  };

  const handleAddContact = async (userId) => {
    setBusyId(userId);
    try {
      await api.put("/users/addcontact", { contactId: userId });
      await loadContactsAndBlocked();
      toast.success("Contact added.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to add contact.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveContact = async (userId) => {
    setBusyId(userId);
    try {
      await api.put("/users/removecontact", { contactId: userId });
      setContacts((prev) => prev.filter((c) => String(c._id) !== String(userId)));
      toast.info("Contact removed.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to remove contact.");
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleBlock = async (userId, shouldBlock) => {
    setBusyId(userId);
    try {
      await api.put(shouldBlock ? "/users/block" : "/users/unblock", { userId });
      await loadContactsAndBlocked();
      toast.info(shouldBlock ? "User blocked." : "User unblocked.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to update block status.");
    } finally {
      setBusyId(null);
    }
  };

  const filterList = (list) => {
    if (!query.trim()) return list;
    const q = query.trim().toLowerCase();
    return list.filter(
      (u) =>
        (u.username || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q)
    );
  };

  const displayedList =
    tab === "contacts"
      ? filterList(contacts)
      : tab === "blocked"
      ? filterList(blocked)
      : directory;

  return (
    <div className="cz-scroll-page">
      <div className="cz-container" style={{ maxWidth: 920, display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div>
            <h1 style={{ fontSize: "var(--text-xl)", fontWeight: 600 }}>Contacts &amp; Directory</h1>
            <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", marginTop: 2 }}>
              Manage saved contacts, discover workspace members, and control blocked accounts.
            </p>
          </div>
          <div className="cz-segmented" role="tablist" aria-label="Directory tabs">
            {[
              { id: "contacts", label: `Contacts (${contacts.length})` },
              { id: "directory", label: "Find people" },
              { id: "blocked", label: `Blocked (${blocked.length})` },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`cz-segmented-btn ${tab === item.id ? "active" : ""}`}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="cz-input-wrap">
          <span className="cz-input-icon-left">
            <Search size={15} />
          </span>
          <input
            type="search"
            className="cz-input cz-input-has-icon-left"
            placeholder={
              tab === "directory"
                ? "Search all users by name or email..."
                : "Filter list by name or email..."
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search contacts"
          />
        </div>

        <div className="cz-surface" style={{ overflow: "hidden" }}>
          {loading ? (
            <SkeletonRows count={5} height={56} />
          ) : displayedList.length === 0 ? (
            <EmptyState
              icon={<UsersIcon size={20} />}
              title={
                tab === "contacts"
                  ? "No saved contacts yet"
                  : tab === "blocked"
                  ? "No blocked accounts"
                  : "No matching people"
              }
              description={
                tab === "contacts"
                  ? "Switch to Find people to search workspace members and add them to your contacts."
                  : tab === "blocked"
                  ? "Accounts you block cannot message you or start new direct conversations."
                  : "Try another name or email address."
              }
              action={
                tab === "contacts" && (
                  <Button variant="primary" size="sm" onClick={() => setTab("directory")}>
                    Find people
                  </Button>
                )
              }
            />
          ) : (
            <div style={{ display: "flex", flexDirection: "column" }}>
              {displayedList.map((person, idx) => {
                const pid = String(person._id);
                const isSaved = contactIds.has(pid);
                const isBlocked = blockedIds.has(pid);
                const isBusy = busyId === pid;

                return (
                  <div
                    key={pid}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 12,
                      padding: "14px 18px",
                      borderBottom: idx === displayedList.length - 1 ? "none" : "1px solid var(--border-subtle)",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                      <Avatar src={person.avatar} name={person.username} size={40} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: "var(--text-sm)", fontWeight: 600 }}>{person.username}</div>
                        <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                          {person.email}
                          {person.country ? ` · ${person.country}` : ""}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      {!isBlocked && (
                        <Button
                          size="sm"
                          variant="primary"
                          loading={isBusy}
                          onClick={() => handleStartChat(pid)}
                        >
                          <MessageSquare size={14} /> Message
                        </Button>
                      )}

                      {tab !== "blocked" && (
                        isSaved ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() => handleRemoveContact(pid)}
                          >
                            <UserMinus size={14} /> Remove
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() => handleAddContact(pid)}
                          >
                            <UserPlus size={14} /> Add
                          </Button>
                        )
                      )}

                      <Button
                        size="sm"
                        variant={isBlocked ? "secondary" : "danger-outline"}
                        disabled={isBusy}
                        onClick={() => handleToggleBlock(pid, !isBlocked)}
                      >
                        {isBlocked ? (
                          <>
                            <ShieldCheck size={14} /> Unblock
                          </>
                        ) : (
                          <>
                            <Ban size={14} /> Block
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}