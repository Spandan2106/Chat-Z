import { createContext, useContext, useEffect, useState, useCallback } from "react";
import api from "../api/axios";
import { useAuth } from "./AuthContext";

// eslint-disable-next-line react-refresh/only-export-components
export const ThemeContext = createContext();

export function ThemeProvider({ children }) {
  const { user } = useAuth();
  const [themeMode, setThemeMode] = useState(() => {
    try {
      const saved = localStorage.getItem("chatz_theme");
      if (saved === "light" || saved === "dark" || saved === "system") return saved;
    } catch {
      // ignore
    }
    return "light";
  });
  const [systemDark, setSystemDark] = useState(() =>
    Boolean(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches)
  );
  const resolvedTheme = themeMode === "system" ? (systemDark ? "dark" : "light") : themeMode === "dark" ? "dark" : "light";

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", resolvedTheme);
    if (resolvedTheme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [resolvedTheme]);

  useEffect(() => {
    if (themeMode !== "system" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (e) => setSystemDark(e.matches);
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, [themeMode]);

  // Sync persisted theme from backend settings on sign-in
  useEffect(() => {
    if (!user) return;
    let active = true;
    api
      .get("/settings")
      .then((res) => {
        const backendTheme = res.data?.appearance?.theme;
        if (active && ["light", "dark", "system"].includes(backendTheme)) {
          setThemeMode(backendTheme);
          try {
            localStorage.setItem("chatz_theme", backendTheme);
          } catch {
            // ignore
          }
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [user]);

  const setTheme = useCallback(
    async (nextMode) => {
      if (!["light", "dark", "system"].includes(nextMode)) return;
      setThemeMode(nextMode);
      try {
        localStorage.setItem("chatz_theme", nextMode);
      } catch {
        // ignore
      }
      if (user) {
        try {
          await api.put("/settings/appearance", { theme: nextMode });
        } catch {
          // non-fatal
        }
      }
    },
    [user]
  );

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  }, [resolvedTheme, setTheme]);

  return (
    <ThemeContext.Provider value={{ themeMode, resolvedTheme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useTheme = () => useContext(ThemeContext);
