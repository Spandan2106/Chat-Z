import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Camera, Check, KeyRound, Trash2, Mail, Globe, Shield } from "lucide-react";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Avatar, Button, ConfirmDialog } from "../components/ui/Primitives";

export default function Profile() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [username, setUsername] = useState(user?.username || "");
  const [about, setAbout] = useState(user?.about || "");
  const [country, setCountry] = useState(user?.country || "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [resendingVerify, setResendingVerify] = useState(false);

  const handleResendVerification = async () => {
    setResendingVerify(true);
    try {
      const { data } = await api.post("/auth/resend-verification");
      toast.info(data?.message || "Verification link requested.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to issue verification email.");
    } finally {
      setResendingVerify(false);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const formData = new FormData();
    formData.append("avatar", file);
    setUploadingAvatar(true);
    try {
      const { data } = await api.put("/users/profile-pic", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setUser(data);
      toast.success("Profile photo updated.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to upload photo.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!username.trim()) {
      toast.error("Display name cannot be empty.");
      return;
    }
    setSavingProfile(true);
    try {
      const { data } = await api.put("/users/profile", {
        username: username.trim(),
        about: about.trim(),
        country: country.trim(),
      });
      setUser(data);
      toast.success("Profile saved.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match.");
      return;
    }
    setSavingPassword(true);
    try {
      await api.put("/users/change-password", { currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated. Other sessions have been signed out.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update password.");
    } finally {
      setSavingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      await api.delete("/users/account");
      setDeleteOpen(false);
      await logout();
      navigate("/");
      toast.info("Your account has been permanently deleted.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete account.");
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="cz-scroll-page">
      <div className="cz-container" style={{ maxWidth: 780, display: "flex", flexDirection: "column", gap: 20 }}>
        <div>
          <h1 style={{ fontSize: "var(--text-xl)", fontWeight: 600 }}>Account Profile</h1>
          <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", marginTop: 2 }}>
            Manage your public identity, contact details, and password security.
          </p>
        </div>

        {/* Identity Card */}
        <section className="cz-surface" style={{ padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
            <div style={{ position: "relative" }}>
              <Avatar src={user?.avatar} name={user?.username} size={76} />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingAvatar}
                aria-label="Upload profile photo"
                style={{
                  position: "absolute",
                  right: -2,
                  bottom: -2,
                  width: 30,
                  height: 30,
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
                <Camera size={14} />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={handleAvatarUpload}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ fontSize: "var(--text-lg)", fontWeight: 600 }}>{user?.username}</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 14, fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <Mail size={13} /> {user?.email}
                </span>
                <span style={{ color: user?.isEmailVerified ? "var(--success)" : "var(--warning)", fontWeight: 500 }}>
                  {user?.isEmailVerified ? "Email verified" : "Email unverified"}
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, textTransform: "capitalize" }}>
                  <Shield size={13} /> {user?.role || (user?.isAdmin ? "admin" : "user")}
                </span>
                {user?.country && (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <Globe size={13} /> {user.country}
                  </span>
                )}
              </div>
              {!user?.isEmailVerified && (
                <div style={{ marginTop: 6 }}>
                  <Button size="sm" variant="secondary" loading={resendingVerify} onClick={handleResendVerification}>
                    Resend verification email
                  </Button>
                </div>
              )}
            </div>
          </div>

          <div className="cz-divider" />

          <form onSubmit={handleSaveProfile} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="cz-field">
              <label className="cz-label" htmlFor="profile-username">
                Display name
              </label>
              <input
                id="profile-username"
                className="cz-input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={60}
                required
              />
            </div>

            <div className="cz-field">
              <label className="cz-label" htmlFor="profile-about">
                About / Status bio
              </label>
              <textarea
                id="profile-about"
                className="cz-textarea"
                rows={3}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder="Share your role or availability..."
                maxLength={240}
              />
            </div>

            <div className="cz-field">
              <label className="cz-label" htmlFor="profile-country">
                Country / Region
              </label>
              <input
                id="profile-country"
                className="cz-input"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="United States, India, Germany..."
                maxLength={80}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <Button type="submit" variant="primary" loading={savingProfile}>
                <Check size={15} /> Save profile
              </Button>
            </div>
          </form>
        </section>

        {/* Password Update Card */}
        <section className="cz-surface" style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <KeyRound size={17} color="var(--text-secondary)" />
            <h2 style={{ fontSize: "var(--text-base)", fontWeight: 600 }}>Change Password</h2>
          </div>

          <form onSubmit={handleChangePassword} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="cz-field">
              <label className="cz-label" htmlFor="cur-pass">
                Current password
              </label>
              <input
                id="cur-pass"
                type="password"
                className="cz-input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
              <div className="cz-field">
                <label className="cz-label" htmlFor="new-pass">
                  New password
                </label>
                <input
                  id="new-pass"
                  type="password"
                  className="cz-input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={6}
                  required
                />
              </div>
              <div className="cz-field">
                <label className="cz-label" htmlFor="confirm-pass">
                  Confirm new password
                </label>
                <input
                  id="confirm-pass"
                  type="password"
                  className="cz-input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={6}
                  required
                />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <Button type="submit" variant="secondary" loading={savingPassword}>
                Update password
              </Button>
            </div>
          </form>
        </section>

        {/* Danger Zone */}
        <section className="cz-surface" style={{ padding: 24, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
          <div>
            <h2 style={{ fontSize: "var(--text-base)", fontWeight: 600, color: "var(--danger)" }}>
              Delete Account
            </h2>
            <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", marginTop: 2 }}>
              Permanently remove your profile and sign out of all sessions.
            </p>
          </div>
          <Button variant="danger-outline" onClick={() => setDeleteOpen(true)}>
            <Trash2 size={15} /> Delete account
          </Button>
        </section>

        <ConfirmDialog
          open={deleteOpen}
          onClose={() => setDeleteOpen(false)}
          onConfirm={handleDeleteAccount}
          loading={deletingAccount}
          title="Delete your account permanently?"
          description="This action permanently deletes your Chat_Z account and cannot be undone."
          confirmLabel="Delete permanently"
          danger
        />
      </div>
    </div>
  );
}
