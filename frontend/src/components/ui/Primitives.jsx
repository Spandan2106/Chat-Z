import { useState, useEffect } from "react";
import { X, Loader2, Users } from "lucide-react";

// eslint-disable-next-line react-refresh/only-export-components
export function resolveAssetUrl(path) {
  if (!path || typeof path !== "string") return "";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const base = (import.meta.env.VITE_API_URL || "").replace(/\/api$/, "");
  return `${base}/${path.replace(/\\/g, "/").replace(/^\//, "")}`;
}

export function Avatar({ src, name = "", size = 36, online = false, isGroup = false }) {
  const [failed, setFailed] = useState(false);
  const url = resolveAssetUrl(src);
  const showImage = Boolean(url) && !failed;
  const initials = (name || "U")
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <span className="cz-avatar-wrap" style={{ width: size, height: size }}>
      <span
        className="cz-avatar"
        style={{
          width: size,
          height: size,
          fontSize: Math.max(11, Math.round(size * 0.36)),
        }}
      >
        {showImage ? (
          <img
            src={url}
            alt={name || "Avatar"}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
          />
        ) : isGroup ? (
          <Users size={Math.round(size * 0.45)} />
        ) : (
          initials
        )}
      </span>
      {online && <span className="cz-presence-dot" aria-label="Online" />}
    </span>
  );
}

export function Button({
  children,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  type = "button",
  className = "",
  ...props
}) {
  const variantClass = `cz-btn-${variant}`;
  const sizeClass = size === "sm" ? "cz-btn-sm" : size === "icon" ? "cz-btn-icon" : "";
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`cz-btn ${variantClass} ${sizeClass} ${className}`.trim()}
      {...props}
    >
      {loading && <Loader2 size={15} className="cz-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Modal({ open, onClose, title, children, footer, maxWidth = 480 }) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="cz-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="cz-modal" style={{ maxWidth }}>
        <div className="cz-modal-header">
          <h3 className="cz-modal-title">{title}</h3>
          <button
            type="button"
            className="cz-btn cz-btn-ghost cz-btn-icon"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>
        <div className="cz-modal-body">{children}</div>
        {footer && <div className="cz-modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  danger = false,
  loading = false,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      maxWidth={420}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", lineHeight: 1.55 }}>
        {description}
      </p>
    </Modal>
  );
}

export function Switch({ checked, onChange, disabled = false, label }) {
  return (
    <label className="cz-switch" aria-label={label}>
      <input
        type="checkbox"
        checked={Boolean(checked)}
        onChange={(e) => onChange?.(e.target.checked)}
        disabled={disabled}
      />
      <span className="cz-switch-track" />
    </label>
  );
}

export function EmptyState({ icon, title, description, action }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "40px 24px",
        gap: 10,
        maxWidth: 360,
        margin: "0 auto",
      }}
    >
      {icon && (
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: "var(--radius-lg)",
            backgroundColor: "var(--bg-subtle)",
            border: "1px solid var(--border-default)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--text-secondary)",
            marginBottom: 4,
          }}
        >
          {icon}
        </div>
      )}
      <h3 style={{ fontSize: "var(--text-base)", fontWeight: 600 }}>{title}</h3>
      {description && (
        <p style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)", lineHeight: 1.5 }}>
          {description}
        </p>
      )}
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  );
}

export function SkeletonRows({ count = 5, height = 52 }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: 12 }}>
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="cz-skeleton" style={{ height, width: "100%" }} />
      ))}
    </div>
  );
}
