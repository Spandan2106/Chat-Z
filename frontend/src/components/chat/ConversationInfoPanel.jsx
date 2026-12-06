import { useState, useRef } from "react";
import {
  X,
  UserPlus,
  UserMinus,
  Shield,
  Crown,
  LogOut,
  Trash2,
  Ban,
  Flag,
  Camera,
  Check,
  Search,
} from "lucide-react";
import api from "../../api/axios";
import { useToast } from "../../context/ToastContext";
import { Avatar, Button, ConfirmDialog, Modal } from "../ui/Primitives";
import { getChatDisplay } from "./ConversationSidebar";

export default function ConversationInfoPanel({
  chat,
  currentUserId,
  onlineUserIds,
  isBlockedByMe,
  onClose,
  onChatUpdated,
  onChatRemoved,
  onToggleBlock,
  onClearHistory,
}) {
  const toast = useToast();
  const avatarInputRef = useRef(null);
  const { title, avatar, otherUser, isGroup } = getChatDisplay(chat, currentUserId);

  const [editingGroup, setEditingGroup] = useState(false);
  const [groupName, setGroupName] = useState(chat?.chatName || "");
  const [groupDesc, setGroupDesc] = useState(chat?.description || "");
  const [savingGroup, setSavingGroup] = useState(false);

  const [addSearch, setAddSearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [submittingReport, setSubmittingReport] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  if (!chat) return null;

  const adminId = String(chat.groupAdmin?._id || chat.groupAdmin || "");
  const moderatorIds = (chat.moderators || []).map((m) => String(m._id || m));
  const isAdmin = isGroup && adminId === String(currentUserId);
  const isManager = isAdmin || (isGroup && moderatorIds.includes(String(currentUserId)));

  const handleSaveGroupDetails = async () => {
    if (!groupName.trim()) {
      toast.error("Group name cannot be empty.");
      return;
    }
    setSavingGroup(true);
    try {
      const { data } = await api.put("/messages/group/details", {
        chatId: chat._id,
        chatName: groupName.trim(),
        description: groupDesc.trim(),
      });
      onChatUpdated(data);
      setEditingGroup(false);
      toast.success("Group details updated.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update group details.");
    } finally {
      setSavingGroup(false);
    }
  };

  const handleGroupAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("chatId", chat._id);
    formData.append("avatar", file);
    try {
      const { data } = await api.put("/messages/group/avatar", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      onChatUpdated(data);
      toast.success("Group photo updated.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update group photo.");
    }
  };

  const handleSearchMembers = async (query) => {
    setAddSearch(query);
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const { data } = await api.get(`/users?search=${encodeURIComponent(query.trim())}&limit=10`);
      const existingIds = new Set((chat.users || []).map((u) => String(u._id)));
      setSearchResults((Array.isArray(data) ? data : []).filter((u) => !existingIds.has(String(u._id))));
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleAddMember = async (userId) => {
    try {
      const { data } = await api.put("/messages/groupadd", { chatId: chat._id, userId });
      onChatUpdated(data);
      setSearchResults((prev) => prev.filter((u) => String(u._id) !== String(userId)));
      toast.success("Member added to group.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to add member.");
    }
  };

  const handleRemoveMember = async (userId) => {
    try {
      const { data } = await api.put("/messages/groupremove", { chatId: chat._id, userId });
      onChatUpdated(data);
      toast.success("Member removed.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to remove member.");
    }
  };

  const handleToggleModerator = async (userId) => {
    try {
      const { data } = await api.put("/messages/group/moderator", { chatId: chat._id, userId });
      onChatUpdated(data);
      toast.success("Member role updated.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update moderator role.");
    }
  };

  const handleTransferAdmin = async (userId) => {
    try {
      const { data } = await api.put("/messages/group/admin", { chatId: chat._id, userId });
      onChatUpdated(data);
      toast.success("Group ownership transferred.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to transfer ownership.");
    }
  };

  const handleLeaveGroup = async () => {
    setBusyAction(true);
    try {
      await api.put("/messages/group/leave", { chatId: chat._id });
      setConfirmLeaveOpen(false);
      onChatRemoved(chat._id);
      toast.info("You left the group.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to leave group.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteGroup = async () => {
    setBusyAction(true);
    try {
      await api.delete(`/messages/group/${chat._id}`);
      setConfirmDeleteOpen(false);
      onChatRemoved(chat._id);
      toast.info("Group deleted.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete group.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleSubmitReport = async () => {
    if (!otherUser?._id || !reportReason.trim()) {
      toast.error("Please describe the reason for your report.");
      return;
    }
    setSubmittingReport(true);
    try {
      await api.post("/users/report", {
        targetId: otherUser._id,
        reason: reportReason.trim(),
      });
      setReportOpen(false);
      setReportReason("");
      toast.success("Report submitted for moderation review.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to submit report.");
    } finally {
      setSubmittingReport(false);
    }
  };

  return (
    <aside className="cz-info-pane" aria-label="Conversation details">
      <div
        style={{
          height: 60,
          padding: "0 16px",
          borderBottom: "1px solid var(--border-default)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexShrink: 0,
        }}
      >
        <h3 style={{ fontSize: "var(--text-sm)", fontWeight: 600 }}>
          {isGroup ? "Group Information" : "Contact Information"}
        </h3>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close panel">
          <X size={16} />
        </Button>
      </div>

      <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 20 }}>
        {/* Identity Header */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 10 }}>
          <div style={{ position: "relative" }}>
            <Avatar
              src={avatar}
              name={title}
              size={72}
              isGroup={isGroup}
              online={!isGroup && otherUser && onlineUserIds.includes(String(otherUser._id))}
            />
            {isGroup && isManager && (
              <>
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  aria-label="Update group photo"
                  style={{
                    position: "absolute",
                    right: -2,
                    bottom: -2,
                    width: 28,
                    height: 28,
                    borderRadius: "var(--radius-full)",
                    border: "1px solid var(--border-default)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-primary)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                >
                  <Camera size={13} />
                </button>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={handleGroupAvatarUpload}
                />
              </>
            )}
          </div>

          {!editingGroup ? (
            <div>
              <h4 style={{ fontSize: "var(--text-base)", fontWeight: 600 }}>{title}</h4>
              {isGroup ? (
                <p style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)", marginTop: 4 }}>
                  {chat.description || `${chat.users?.length || 0} members`}
                </p>
              ) : (
                <p style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)", marginTop: 4 }}>
                  {otherUser?.email}
                </p>
              )}
              {isGroup && isManager && (
                <Button
                  variant="secondary"
                  size="sm"
                  style={{ marginTop: 10 }}
                  onClick={() => {
                    setGroupName(chat.chatName || "");
                    setGroupDesc(chat.description || "");
                    setEditingGroup(true);
                  }}
                >
                  Edit details
                </Button>
              )}
            </div>
          ) : (
            <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 10, textAlign: "left" }}>
              <div className="cz-field">
                <label className="cz-label">Group name</label>
                <input
                  className="cz-input"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  maxLength={80}
                />
              </div>
              <div className="cz-field">
                <label className="cz-label">Description</label>
                <textarea
                  className="cz-textarea"
                  rows={2}
                  value={groupDesc}
                  onChange={(e) => setGroupDesc(e.target.value)}
                  placeholder="What is this group about?"
                  maxLength={300}
                />
              </div>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <Button size="sm" variant="secondary" onClick={() => setEditingGroup(false)}>
                  Cancel
                </Button>
                <Button size="sm" variant="primary" loading={savingGroup} onClick={handleSaveGroupDetails}>
                  <Check size={14} /> Save
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="cz-divider" />

        {!isGroup && otherUser && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginBottom: 2 }}>About</div>
              <div style={{ fontSize: "var(--text-sm)", color: "var(--text-primary)" }}>
                {otherUser.about || "No bio set"}
              </div>
            </div>
            {otherUser.country && (
              <div>
                <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginBottom: 2 }}>Location</div>
                <div style={{ fontSize: "var(--text-sm)", color: "var(--text-primary)" }}>{otherUser.country}</div>
              </div>
            )}
          </div>
        )}

        {isGroup && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: "var(--text-xs)", fontWeight: 600, color: "var(--text-secondary)" }}>
                Members ({chat.users?.length || 0})
              </span>
            </div>

            {isManager && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div className="cz-input-wrap">
                  <span className="cz-input-icon-left">
                    <Search size={14} />
                  </span>
                  <input
                    className="cz-input cz-input-has-icon-left"
                    style={{ minHeight: 34, fontSize: "var(--text-xs)" }}
                    placeholder="Add member by name or email..."
                    value={addSearch}
                    onChange={(e) => handleSearchMembers(e.target.value)}
                  />
                </div>
                {searching && (
                  <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>Searching...</span>
                )}
                {searchResults.length > 0 && (
                  <div
                    style={{
                      border: "1px solid var(--border-default)",
                      borderRadius: "var(--radius-md)",
                      overflow: "hidden",
                    }}
                  >
                    {searchResults.map((u) => (
                      <div
                        key={u._id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "8px 10px",
                          borderBottom: "1px solid var(--border-subtle)",
                          gap: 8,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                          <Avatar src={u.avatar} name={u.username} size={26} />
                          <span style={{ fontSize: "var(--text-xs)", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {u.username}
                          </span>
                        </div>
                        <Button size="sm" variant="secondary" onClick={() => handleAddMember(u._id)}>
                          <UserPlus size={13} /> Add
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {(chat.users || []).map((member) => {
                const mId = String(member._id);
                const mIsAdmin = mId === adminId;
                const mIsMod = moderatorIds.includes(mId);
                const isSelf = mId === String(currentUserId);
                const roleLabel = mIsAdmin ? "Owner" : mIsMod ? "Moderator" : "Member";

                return (
                  <div
                    key={mId}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      padding: "6px 0",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                      <Avatar
                        src={member.avatar}
                        name={member.username}
                        size={32}
                        online={onlineUserIds.includes(mId)}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: "var(--text-sm)",
                            fontWeight: 500,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {member.username} {isSelf ? "(You)" : ""}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{roleLabel}</div>
                      </div>
                    </div>

                    {!isSelf && isManager && !mIsAdmin && (
                      <div style={{ display: "flex", gap: 2 }}>
                        {isAdmin && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              title={mIsMod ? "Remove moderator" : "Make moderator"}
                              aria-label={mIsMod ? "Remove moderator" : "Make moderator"}
                              onClick={() => handleToggleModerator(mId)}
                            >
                              <Shield size={14} color={mIsMod ? "var(--accent)" : "var(--text-muted)"} />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Transfer ownership"
                              aria-label="Transfer ownership"
                              onClick={() => handleTransferAdmin(mId)}
                            >
                              <Crown size={14} color="var(--text-muted)" />
                            </Button>
                          </>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Remove member"
                          aria-label="Remove member"
                          onClick={() => handleRemoveMember(mId)}
                        >
                          <UserMinus size={14} color="var(--danger)" />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="cz-divider" />

        {/* Conversation Actions */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <Button variant="secondary" onClick={onClearHistory} style={{ justifyContent: "flex-start" }}>
            <Trash2 size={15} /> Clear my message history
          </Button>

          {!isGroup && otherUser && !chat.isSupportChat && (
            <>
              <Button
                variant={isBlockedByMe ? "secondary" : "danger-outline"}
                onClick={() => onToggleBlock(otherUser._id, !isBlockedByMe)}
                style={{ justifyContent: "flex-start" }}
              >
                <Ban size={15} /> {isBlockedByMe ? "Unblock user" : "Block user"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => setReportOpen(true)}
                style={{ justifyContent: "flex-start", color: "var(--text-secondary)" }}
              >
                <Flag size={15} /> Report user
              </Button>
            </>
          )}

          {isGroup && (
            <>
              <Button
                variant="danger-outline"
                onClick={() => setConfirmLeaveOpen(true)}
                style={{ justifyContent: "flex-start" }}
              >
                <LogOut size={15} /> Leave group
              </Button>
              {isAdmin && (
                <Button
                  variant="danger"
                  onClick={() => setConfirmDeleteOpen(true)}
                  style={{ justifyContent: "flex-start" }}
                >
                  <Trash2 size={15} /> Delete group
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Report Modal */}
      <Modal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title={`Report ${otherUser?.username || "User"}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReportOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={submittingReport} onClick={handleSubmitReport}>
              Submit report
            </Button>
          </>
        }
      >
        <div className="cz-field">
          <label className="cz-label" htmlFor="report-reason">
            Reason for reporting
          </label>
          <textarea
            id="report-reason"
            className="cz-textarea"
            rows={3}
            placeholder="Describe the issue clearly for our moderation team..."
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            maxLength={500}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmLeaveOpen}
        onClose={() => setConfirmLeaveOpen(false)}
        onConfirm={handleLeaveGroup}
        loading={busyAction}
        title="Leave group?"
        description="You will no longer receive new messages from this group. If you are the owner, ownership will transfer to another member."
        confirmLabel="Leave group"
        danger
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDeleteGroup}
        loading={busyAction}
        title="Delete group permanently?"
        description="This removes the group and its message history for all members. This action cannot be undone."
        confirmLabel="Delete group"
        danger
      />
    </aside>
  );
}
