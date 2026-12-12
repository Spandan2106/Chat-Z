import { createContext, useContext, useState, useCallback, useMemo } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

// eslint-disable-next-line react-refresh/only-export-components
export const ToastContext = createContext();

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (message, type = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      setTimeout(() => removeToast(id), 4000);
    },
    [removeToast]
  );

  const toast = useMemo(
    () => ({
      success: (msg) => pushToast(msg, "success"),
      error: (msg) => pushToast(msg, "error"),
      info: (msg) => pushToast(msg, "info"),
    }),
    [pushToast]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="cz-toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="cz-toast">
            {t.type === "success" && <CheckCircle2 size={16} color="var(--success)" style={{ flexShrink: 0 }} />}
            {t.type === "error" && <AlertCircle size={16} color="var(--danger)" style={{ flexShrink: 0 }} />}
            {t.type === "info" && <Info size={16} color="var(--accent)" style={{ flexShrink: 0 }} />}
            <span style={{ flex: 1 }}>{t.message}</span>
            <button
              type="button"
              onClick={() => removeToast(t.id)}
              aria-label="Dismiss notification"
              className="cz-btn cz-btn-ghost cz-btn-icon"
              style={{ width: 26, height: 26, minHeight: 26 }}
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);
