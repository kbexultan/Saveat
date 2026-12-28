"use client";

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { closePushSession } from "@/lib/pushSession";

export type User = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  is_admin?: boolean;
};

type AuthContextType = {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  refreshUser: () => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextType | undefined>(
  undefined,
);

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8001";

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem("access_token");

    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(`${API_URL}/auth/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        if (response.status === 401 && localStorage.getItem("access_token") === token) {
          localStorage.removeItem("access_token");
          setUser(null);
          void closePushSession(token).catch(() => undefined);
        }
        return;
      }

      const data: User = await response.json();

      if (localStorage.getItem("access_token") === token) setUser(data);
    } catch {
      // Preserve the current session during temporary network failures.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Через таймер, чтобы не вызывать setState синхронно в эффекте:
    // ветка «токена нет» в refreshUser отрабатывает до первого await
    // и без этого дёргает setState прямо в теле эффекта.
    const timer = setTimeout(() => {
      void refreshUser();
    }, 0);

    return () => clearTimeout(timer);
  }, [refreshUser]);

  function logout() {
    const token = localStorage.getItem("access_token");
    localStorage.removeItem("access_token");
    setUser(null);
    void closePushSession(token).catch(() => undefined);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        refreshUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider",
    );
  }

  return context;
}
