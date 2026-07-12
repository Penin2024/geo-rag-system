"use client";

import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { loginApi, quickLoginApi } from "./api";

type Role = "admin" | "user" | null;

interface User {
  username: string;
  role: Role;
  isDemo: boolean;
}

interface AuthContextType {
  user: User | null;
  isLoggedIn: boolean;
  isAdmin: boolean;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  demoLogin: (role: "admin" | "user") => Promise<void>;
  loginError: string | null;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [loginError, setLoginError] = useState<string | null>(null);
  const router = useRouter();

  // Restore session from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem("geolog_user");
    const token = localStorage.getItem("geolog_token");
    if (saved && token) {
      try { setUser(JSON.parse(saved)); } catch { localStorage.removeItem("geolog_user"); }
    }
    setLoading(false);
  }, []);

  const doLogin = useCallback(async (username: string, password: string) => {
    setLoginError(null);
    try {
      const data = await loginApi(username, password);
      const u: User = {
        username: data.user.username,
        role: data.user.role === "ADMIN" ? "admin" : "user",
        isDemo: data.user.isDemo,
      };
      localStorage.setItem("geolog_token", data.token);
      localStorage.setItem("geolog_user", JSON.stringify(u));
      setUser(u);
      window.location.href = "/chat";
    } catch (e: any) {
      setLoginError(e.message || "登录失败");
    }
  }, []);

  const doDemoLogin = useCallback(async (role: "admin" | "user") => {
    setLoginError(null);
    try {
      const data = await quickLoginApi(role);
      const u: User = {
        username: data.user.username,
        role: data.user.role === "ADMIN" ? "admin" : "user",
        isDemo: true,
      };
      localStorage.setItem("geolog_token", data.token);
      localStorage.setItem("geolog_user", JSON.stringify(u));
      setUser(u);
      window.location.href = "/chat";
    } catch (e: any) {
      setLoginError(e.message || "演示登录失败");
    }
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    localStorage.removeItem("geolog_token");
    localStorage.removeItem("geolog_user");
    router.push("/login");
  }, [router]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoggedIn: user !== null,
        isAdmin: user?.role === "admin",
        loading,
        login: doLogin,
        logout,
        demoLogin: doDemoLogin,
        loginError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be inside AuthProvider");
  return ctx;
}
