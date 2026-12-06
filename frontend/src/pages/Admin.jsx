import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  RefreshCw,
  Users as UsersIcon,
  MessageSquare,
  MessagesSquare,
  Headphones,
  Flag,
  Search,
  Ban,
  RotateCcw,
  Trash2,
  Server,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import api from "../api/axios";
import { useToast } from "../context/ToastContext";
import { Avatar, Button, ConfirmDialog, EmptyState, SkeletonRows } from "../components/ui/Primitives";

function formatUptime(seconds = 0) {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m ${seconds % 60}s`;
}

function DailyActivityChart({ data = [] }) {
  if (!data.length) return null;
  const maxVal = Math.max(1, ...data.map((d) => Math.max(d.messages || 0, d.registrations || 0)));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <div>
          <h3 style={{ fontSize: "var(--text-base)", fontWeight: 600 }}>7-Day Platform Activity</h3>
          <p style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
            Daily message volume and new account registrations from MongoDB.
          </p>
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: "var(--accent)", display: "inline-block" }} />
            Messages
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: "var(--success)", display: "inline-block" }} />
            New users
          </span>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))`,
          gap: 10,
          alignItems: "end",
          height: 150,
          paddingTop: 12,
        }}
      >
        {data.map((day) => {
          const msgH = Math.max(4, Math.round(((day.messages || 0) / maxVal) * 105));
          const regH = Math.max(4, Math.round(((day.registrations || 0) / maxVal) * 105));
          const label = day.date ? day.date.slice(5) : "";
          return (
            <div key={day.date} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
              <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 112 }}>
                <div
                  title={`${day.date}: ${day.messages} messages`}
                  style={{
                    width: 14,
                    height: msgH,
                    borderRadius: "3px 3px 0 0",
                    backgroundColor: "var(--accent)",
                  }}
                />
                <div
                  title={`${day.date}: ${day.registrations} new users`}
                  style={{
                    width: 14,
                    height: regH,
                    borderRadius: "3px 3px 0 0",
                    backgroundColor: "var(--success)",
                  }}
                />
              </div>
              <span className="tabular-nums" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                {label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Admin() {
  const toast = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState("overview");
  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Users pagination & filters
  const [usersData, setUsersData] = useState({ users: [], pagination: { page: 1, totalPages: 1, total: 0 } });
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  // Reports & tickets
  const [reports, setReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [tickets, setTickets] = useState([]);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busyAction, setBusyAction] = useState(false);

  const loadOverview = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const [ovRes, tickRes] = await Promise.all([
        api.get("/admin/overview"),
        api.get("/users/tickets"),
      ]);
      setOverview(ovRes.data);
      setTickets(Array.isArray(tickRes.data) ? tickRes.data : []);
    } catch (err) {
      if (!silent) toast.error(err.response?.data?.message || "Failed to load admin overview.");
    } finally {
      setLoadingOverview(false);
      setRefreshing(false);
    }
  }, [toast]);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "12",
      });
      if (userSearch.trim()) params.set("search", userSearch.trim());
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("status", statusFilter);

      const { data } = await api.get(`/admin/users?${params.toString()}`);
      setUsersData(data);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load user directory.");
    } finally {
      setUsersLoading(false);
    }
  }, [page, roleFilter, statusFilter, toast, userSearch]);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    try {
      const { data } = await api.get("/admin/reports");
      setReports(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load moderation reports.");
    } finally {
      setReportsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      loadOverview(false);
    }, 0);
    const interval = setInterval(() => loadOverview(true), 30000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [loadOverview]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (tab === "users") loadUsers();
      if (tab === "reports") loadReports();
    }, 0);
    return () => clearTimeout(timer);
  }, [tab, loadUsers, loadReports]);

  const handleToggleSuspend = async (targetUser) => {
    try {
      const next = !targetUser.isSuspended;
      const { data } = await api.put(`/admin/users/${targetUser._id}/status`, { isSuspended: next });
      setUsersData((prev) => ({
        ...prev,
        users: prev.users.map((u) => (String(u._id) === String(targetUser._id) ? { ...u, ...data.user } : u)),
      }));
      loadOverview(true);
      toast.info(next ? `${targetUser.username} suspended.` : `${targetUser.username} restored.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to update account status.");
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    setBusyAction(true);
    try {
      await api.delete(`/users/${deleteTarget._id}`);
      setDeleteTarget(null);
      await loadUsers();
      await loadOverview(true);
      toast.info("User account deleted.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete user.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleReportStatus = async (reportId, status) => {
    try {
      const { data } = await api.put(`/admin/reports/${reportId}/status`, { status });
      setReports((prev) => prev.map((r) => (String(r._id) === String(reportId) ? data : r)));
      loadOverview(true);
      toast.success(`Report marked as ${status}.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update report status.");
    }
  };

  const stats = overview?.stats || {};
  const health = overview?.systemHealth || {};

  return (
    <div className="cz-scroll-page">
      <div className="cz-container" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        {/* Header */}
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div>
            <h1 style={{ fontSize: "var(--text-xl)", fontWeight: 600 }}>Admin Operations</h1>
            <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", marginTop: 2 }}>
              Live platform metrics, user moderation, and system health queried directly from MongoDB.
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div className="cz-segmented" role="tablist" aria-label="Admin sections">
              {[
                { id: "overview", label: "Overview" },
                { id: "users", label: "Users" },
                { id: "reports", label: `Reports (${stats.openReports ?? 0})` },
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
            <Button variant="secondary" size="sm" loading={refreshing} onClick={() => loadOverview(false)}>
              <RefreshCw size={14} /> Refresh
            </Button>
          </div>
        </div>

        {/* OVERVIEW TAB */}
        {tab === "overview" && (
          loadingOverview ? (
            <SkeletonRows count={4} height={84} />
          ) : (
            <>
              <div className="cz-stat-grid">
                <div className="cz-stat-cell">
                  <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-muted)", fontSize: "var(--text-xs)" }}>
                    <span>Total Users</span>
                    <UsersIcon size={15} />
                  </div>
                  <div className="tabular-nums" style={{ fontSize: "var(--text-2xl)", fontWeight: 700 }}>
                    {stats.totalUsers ?? 0}
                  </div>
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                    <span className="tabular-nums">{stats.newRegistrations7d ?? 0}</span> joined in last 7d ·{" "}
                    <span className="tabular-nums">{stats.suspendedUsers ?? 0}</span> suspended
                  </div>
                </div>

                <div className="cz-stat-cell">
                  <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-muted)", fontSize: "var(--text-xs)" }}>
                    <span>Active / Online</span>
                    <Server size={15} />
                  </div>
                  <div className="tabular-nums" style={{ fontSize: "var(--text-2xl)", fontWeight: 700 }}>
                    {stats.activeUsers ?? 0}
                  </div>
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                    <span className="tabular-nums">{stats.onlineNow ?? 0}</span> online via Socket.IO now
                  </div>
                </div>

                <div className="cz-stat-cell">
                  <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-muted)", fontSize: "var(--text-xs)" }}>
                    <span>Conversations</span>
                    <MessagesSquare size={15} />
                  </div>
                  <div className="tabular-nums" style={{ fontSize: "var(--text-2xl)", fontWeight: 700 }}>
                    {stats.totalConversations ?? 0}
                  </div>
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                    <span className="tabular-nums">{stats.totalDirectChats ?? 0}</span> direct ·{" "}
                    <span className="tabular-nums">{stats.totalGroupChats ?? 0}</span> groups
                  </div>
                </div>

                <div className="cz-stat-cell">
                  <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-muted)", fontSize: "var(--text-xs)" }}>
                    <span>Messages Sent</span>
                    <MessageSquare size={15} />
                  </div>
                  <div className="tabular-nums" style={{ fontSize: "var(--text-2xl)", fontWeight: 700 }}>
                    {stats.totalMessages ?? 0}
                  </div>
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                    <span className="tabular-nums">{stats.openTickets ?? 0}</span> open tickets ·{" "}
                    <span className="tabular-nums">{stats.openReports ?? 0}</span> open reports
                  </div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
                <div className="cz-surface" style={{ padding: 20 }}>
                  <DailyActivityChart data={overview?.dailyActivity || []} />
                </div>

                <div className="cz-surface" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <h3 style={{ fontSize: "var(--text-base)", fontWeight: 600 }}>System Health &amp; Support</h3>
                    <Button size="sm" variant="secondary" onClick={() => navigate("/support")}>
                      <Headphones size={14} /> Support Desk <ExternalLink size={12} />
                    </Button>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: "var(--text-sm)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", paddingBottom: 8, borderBottom: "1px solid var(--border-subtle)" }}>
                      <span style={{ color: "var(--text-secondary)" }}>MongoDB connection</span>
                      <strong style={{ color: health.databaseConnected ? "var(--success)" : "var(--danger)" }}>
                        {health.databaseConnected ? "Connected" : "Offline"}
                      </strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", paddingBottom: 8, borderBottom: "1px solid var(--border-subtle)" }}>
                      <span style={{ color: "var(--text-secondary)" }}>Active Socket.IO clients</span>
                      <span className="tabular-nums" style={{ fontWeight: 600 }}>{health.activeSockets ?? 0}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", paddingBottom: 8, borderBottom: "1px solid var(--border-subtle)" }}>
                      <span style={{ color: "var(--text-secondary)" }}>Server uptime</span>
                      <span className="tabular-nums" style={{ fontWeight: 600 }}>{formatUptime(health.uptimeSeconds)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", paddingBottom: 8, borderBottom: "1px solid var(--border-subtle)" }}>
                      <span style={{ color: "var(--text-secondary)" }}>Memory footprint (RSS)</span>
                      <span className="tabular-nums" style={{ fontWeight: 600 }}>{health.memoryMb ?? 0} MB</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "var(--text-secondary)" }}>Open / Resolved tickets</span>
                      <span className="tabular-nums" style={{ fontWeight: 600 }}>
                        {stats.openTickets ?? 0} / {stats.resolvedTickets ?? 0}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Support Tickets Preview */}
              <div className="cz-surface" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <h3 style={{ fontSize: "var(--text-base)", fontWeight: 600 }}>Recent Support Requests</h3>
                  <Button size="sm" variant="ghost" onClick={() => navigate("/support")}>
                    Open Support Desk
                  </Button>
                </div>
                {tickets.length === 0 ? (
                  <p style={{ fontSize: "var(--text-sm)", color: "var(--text-muted)" }}>No support tickets recorded yet.</p>
                ) : (
                  <div className="cz-table-wrap" style={{ border: "none" }}>
                    <table className="cz-table">
                      <thead>
                        <tr>
                          <th>Subject</th>
                          <th>Customer</th>
                          <th>Status</th>
                          <th>Replies</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tickets.slice(0, 5).map((t) => (
                          <tr key={t._id}>
                            <td style={{ fontWeight: 500 }}>{t.subject}</td>
                            <td>{t.user?.username || t.user?.email || "User"}</td>
                            <td style={{ color: t.status === "Resolved" ? "var(--success)" : "var(--warning)", fontWeight: 600 }}>
                              {t.status}
                            </td>
                            <td className="tabular-nums">{t.responses?.length || 0}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )
        )}

        {/* USERS TAB */}
        {tab === "users" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <div className="cz-input-wrap" style={{ flex: "1 1 240px" }}>
                <span className="cz-input-icon-left"><Search size={15} /></span>
                <input
                  type="search"
                  className="cz-input cz-input-has-icon-left"
                  placeholder="Search users by name or email..."
                  value={userSearch}
                  onChange={(e) => {
                    setUserSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <select
                className="cz-select"
                style={{ width: 150 }}
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by role"
              >
                <option value="">All roles</option>
                <option value="user">User</option>
                <option value="support">Support</option>
                <option value="admin">Admin</option>
              </select>
              <select
                className="cz-select"
                style={{ width: 150 }}
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by status"
              >
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>

            <div className="cz-table-wrap">
              {usersLoading ? (
                <SkeletonRows count={6} height={46} />
              ) : usersData.users.length === 0 ? (
                <EmptyState
                  icon={<UsersIcon size={20} />}
                  title="No users match your filters"
                  description="Clear your search query or role/status filter to view all registered accounts."
                />
              ) : (
                <table className="cz-table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Joined</th>
                      <th style={{ textAlign: "right" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersData.users.map((u) => {
                      const isPrimaryAdmin = u.email === "admin@gmail.com";
                      return (
                        <tr key={u._id}>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                              <Avatar src={u.avatar} name={u.username} size={32} online={u.isOnline} />
                              <div>
                                <div style={{ fontWeight: 500 }}>{u.username}</div>
                                <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{u.email}</div>
                              </div>
                            </div>
                          </td>
                          <td style={{ textTransform: "capitalize" }}>{u.role || "user"}</td>
                          <td style={{ color: u.isSuspended ? "var(--danger)" : "var(--success)", fontWeight: 600 }}>
                            {u.isSuspended ? "Suspended" : u.isOnline ? "Online" : "Active"}
                          </td>
                          <td className="tabular-nums" style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                            {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : "—"}
                          </td>
                          <td>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                              {!isPrimaryAdmin && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => handleToggleSuspend(u)}
                                  >
                                    {u.isSuspended ? (
                                      <>
                                        <RotateCcw size={13} /> Restore
                                      </>
                                    ) : (
                                      <>
                                        <Ban size={13} /> Suspend
                                      </>
                                    )}
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="danger-outline"
                                    onClick={() => setDeleteTarget(u)}
                                  >
                                    <Trash2 size={13} />
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
              <span className="tabular-nums">
                Page {usersData.pagination?.page || 1} of {usersData.pagination?.totalPages || 1} ({usersData.pagination?.total || 0} users)
              </span>
              <div style={{ display: "flex", gap: 6 }}>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} /> Previous
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page >= (usersData.pagination?.totalPages || 1)}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next <ChevronRight size={14} />
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* REPORTS TAB */}
        {tab === "reports" && (
          <div className="cz-table-wrap">
            {reportsLoading ? (
              <SkeletonRows count={4} height={52} />
            ) : reports.length === 0 ? (
              <EmptyState
                icon={<Flag size={20} />}
                title="No moderation reports"
                description="User-submitted reports will appear here for administrative review."
              />
            ) : (
              <table className="cz-table">
                <thead>
                  <tr>
                    <th>Reported User</th>
                    <th>Reported By</th>
                    <th>Reason</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((rep) => (
                    <tr key={rep._id}>
                      <td>
                        <div style={{ fontWeight: 500 }}>{rep.targetUser?.username || "Deleted user"}</div>
                        <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{rep.targetUser?.email}</div>
                      </td>
                      <td>{rep.reporter?.username || "User"}</td>
                      <td style={{ maxWidth: 300 }}>{rep.reason}</td>
                      <td style={{ fontWeight: 600, color: rep.status === "Open" ? "var(--warning)" : "var(--text-secondary)" }}>
                        {rep.status}
                      </td>
                      <td>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                          {rep.status !== "Reviewed" && (
                            <Button size="sm" variant="secondary" onClick={() => handleReportStatus(rep._id, "Reviewed")}>
                              Mark reviewed
                            </Button>
                          )}
                          {rep.status !== "Dismissed" && (
                            <Button size="sm" variant="ghost" onClick={() => handleReportStatus(rep._id, "Dismissed")}>
                              Dismiss
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          onConfirm={handleDeleteUser}
          loading={busyAction}
          title={`Delete ${deleteTarget?.username || "user"}?`}
          description="This permanently removes the user account from the database. This cannot be undone."
          confirmLabel="Delete user"
          danger
        />
      </div>
    </div>
  );
}