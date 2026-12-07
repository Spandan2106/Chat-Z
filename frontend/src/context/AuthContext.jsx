import { createContext, useState, useContext, useEffect, useCallback } from "react";
import api, { setApiAuthToken } from "../api/axios";
import { connectSocketWithAuth, disconnectSocket } from "../socket/socket";

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext();

const AUTH_TOKEN_KEY = "chatz_access_token";

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const applySession = useCallback((userData, accessToken = null) => {
    if (accessToken) {
      sessionStorage.setItem(AUTH_TOKEN_KEY, accessToken);
      setToken(accessToken);
      setApiAuthToken(accessToken);
    }
    setUser(userData);
    setError(null);
    if (userData) {
      connectSocketWithAuth(accessToken);
    } else {
      disconnectSocket();
    }
  }, []);

  useEffect(() => {
    // Clean up any legacy token keys from older builds
    try {
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("user");
      localStorage.removeItem("userInfo");
      localStorage.removeItem("user");
    } catch {
      // ignore storage restrictions
    }

    let cancelled = false;
    const bootstrapSession = async () => {
      const savedToken = sessionStorage.getItem(AUTH_TOKEN_KEY);
      if (!savedToken) {
        setApiAuthToken(null);
        disconnectSocket();
        if (!cancelled) setLoading(false);
        return;
      }

      setToken(savedToken);
      setApiAuthToken(savedToken);
      try {
        const res = await api.get("/auth/me");
        if (!cancelled && res.data?.user) {
          applySession(res.data.user, savedToken);
        }
      } catch {
        if (!cancelled) {
          sessionStorage.removeItem(AUTH_TOKEN_KEY);
          setUser(null);
          setToken(null);
          setApiAuthToken(null);
          disconnectSocket();
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    bootstrapSession();
    return () => {
      cancelled = true;
    };
  }, [applySession]);

  const login = async (email, password) => {
    setError(null);
    const res = await api.post("/auth/login", { email, password });
    applySession(res.data.user, res.data.token);
    return res.data;
  };

  const loginAdmin = async (email, password) => {
    setError(null);
    const res = await api.post("/users/admin-login", { email, password });
    const userData = res.data.user || res.data;
    applySession(userData, res.data.token);
    return res.data;
  };

  const loginSupport = async (email, password) => {
    setError(null);
    const res = await api.post("/users/support-login", { email, password });
    const userData = res.data.user || res.data;
    applySession(userData, res.data.token);
    return res.data;
  };

  const loginWithGoogle = useCallback(async (credential) => {
    setError(null);
    const res = await api.post("/auth/google", { credential });
    applySession(res.data.user, res.data.token);
    return res.data;
  }, [applySession]);

  const register = async (username, email, password, confirmPassword, country = "") => {
    setError(null);
    const res = await api.post("/auth/register", {
      username,
      email,
      password,
      confirmPassword,
      country,
    });
    applySession(res.data.user, res.data.token);
    return res.data;
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // still clear client state
    } finally {
      sessionStorage.removeItem(AUTH_TOKEN_KEY);
      setToken(null);
      setApiAuthToken(null);
      disconnectSocket();
      setUser(null);
      setError(null);
    }
  };

  const refreshUser = async () => {
    const res = await api.get("/auth/me");
    if (res.data?.user) {
      setUser(res.data.user);
    }
    return res.data?.user;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        setUser,
        loading,
        error,
        login,
        loginAdmin,
        loginSupport,
        loginWithGoogle,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
