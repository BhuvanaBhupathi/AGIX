"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import { createClient, isSupabaseConfigured } from "./supabase/client";
import { activeUser } from "./data";
import { safeStorage } from "./safe-storage";

export interface AppUser {
  uid?: string;
  name: string;
  fullName: string;
  email?: string;
  avatar?: string | null;
  role: string;
  initials: string;
  studio: string;
}

interface SignupResult {
  needsEmailConfirmation: boolean;
}

interface AuthContextType {
  isAuthenticated: boolean;
  authLoading: boolean;
  user: AppUser;
  supabaseUser: SupabaseUser | null;
  login: (email: string, password?: string, redirectTo?: string) => Promise<void>;
  signup: (email: string, password: string, fullName?: string) => Promise<SignupResult>;
  sendMagicLink: (email: string, redirectTo?: string) => Promise<void>;
  loginWithGoogle: (redirectTo?: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function mapSupabaseUser(sbUser: SupabaseUser | null): AppUser {
  if (!sbUser) {
    return {
      ...activeUser,
      uid: "",
      name: "Guest",
      fullName: "Guest",
      email: "",
      initials: "GU",
    };
  }

  const email = sbUser.email || "";
  const rawName =
    sbUser.user_metadata?.full_name ||
    sbUser.user_metadata?.name ||
    (email.includes("@") ? email.split("@")[0] : "Designer");
  const cleaned = String(rawName).trim() || "Designer";
  const firstName = cleaned.split(/\s+/)[0] || cleaned;
  const parts = cleaned.split(/\s+/);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : cleaned.slice(0, 2).toUpperCase();

  return {
    ...activeUser,
    uid: sbUser.id,
    name: firstName,
    fullName: cleaned,
    email,
    avatar: sbUser.user_metadata?.avatar_url || null,
    initials,
    role: sbUser.user_metadata?.role || activeUser.role || "Creative Director",
  };
}

function sanitizeRedirect(raw?: string): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/home";
  return raw;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [supabaseUser, setSupabaseUser] = useState<SupabaseUser | null>(null);
  const [user, setUser] = useState<AppUser>(() => mapSupabaseUser(null));

  const syncUserState = useCallback((sbUser: SupabaseUser | null) => {
    setSupabaseUser(sbUser);
    setUser(mapSupabaseUser(sbUser));
  }, []);

  useEffect(() => {
    // Purge legacy V1 mock local auth flag so stale sessions cannot spoof authentication
    safeStorage.remove("agix_auth");

    if (!isSupabaseConfigured) {
      setAuthLoading(false);
      syncUserState(null);
      return;
    }

    const supabase = createClient();
    let mounted = true;

    supabase.auth
      .getUser()
      .then(({ data, error }) => {
        if (!mounted) return;
        if (!error && data?.user) {
          syncUserState(data.user);
        } else {
          syncUserState(null);
        }
      })
      .catch(() => {
        if (mounted) syncUserState(null);
      })
      .finally(() => {
        if (mounted) setAuthLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      syncUserState(session?.user ?? null);
      setAuthLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [syncUserState]);

  const login = async (email: string, password?: string, redirectTo?: string) => {
    if (!isSupabaseConfigured) {
      throw new Error("Supabase Authentication is not configured.");
    }
    if (!email || !password) {
      throw new Error("Please enter both email and password.");
    }

    const supabase = createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      throw new Error(error.message || "Invalid email or password.");
    }

    syncUserState(data.user);
    router.push(sanitizeRedirect(redirectTo));
    router.refresh();
  };

  const signup = async (
    email: string,
    password: string,
    fullName?: string
  ): Promise<SignupResult> => {
    if (!isSupabaseConfigured) {
      throw new Error("Supabase Authentication is not configured.");
    }
    if (!email || password.length < 6) {
      throw new Error("Password must be at least 6 characters.");
    }

    const supabase = createClient();
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: fullName ? { full_name: fullName.trim() } : undefined,
        emailRedirectTo: origin ? `${origin}/auth/callback` : undefined,
      },
    });

    if (error) {
      throw new Error(error.message || "Failed to create account.");
    }

    if (data.session && data.user) {
      syncUserState(data.user);
      router.push("/home");
      router.refresh();
      return { needsEmailConfirmation: false };
    }

    return { needsEmailConfirmation: true };
  };

  const sendMagicLink = async (email: string, redirectTo?: string) => {
    if (!isSupabaseConfigured) {
      throw new Error("Supabase Authentication is not configured.");
    }
    if (!email.trim()) {
      throw new Error("Please enter your email address.");
    }

    const supabase = createClient();
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const safeNext = sanitizeRedirect(redirectTo);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: origin
          ? `${origin}/auth/callback?next=${encodeURIComponent(safeNext)}`
          : undefined,
      },
    });

    if (error) {
      throw new Error(error.message || "Could not send magic link.");
    }
  };

  const loginWithGoogle = async (redirectTo?: string) => {
    if (!isSupabaseConfigured) {
      throw new Error("Supabase Authentication is not configured.");
    }

    const supabase = createClient();
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const safeNext = sanitizeRedirect(redirectTo);

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: origin
          ? `${origin}/auth/callback?next=${encodeURIComponent(safeNext)}`
          : undefined,
      },
    });

    if (error) {
      throw new Error(
        error.message ||
          "Google OAuth sign-in is unavailable. Enable Google provider in your Supabase Auth settings or sign in with email."
      );
    }
  };

  const logout = async () => {
    if (isSupabaseConfigured) {
      try {
        const supabase = createClient();
        await supabase.auth.signOut();
      } catch (e) {
        console.warn("Supabase sign out error:", e);
      }
    }
    safeStorage.remove("agix_auth");
    syncUserState(null);
    router.push("/auth");
    router.refresh();
  };

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated: Boolean(supabaseUser?.id),
        authLoading,
        user,
        supabaseUser,
        login,
        signup,
        sendMagicLink,
        loginWithGoogle,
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
    return {
      isAuthenticated: false,
      authLoading: false,
      user: mapSupabaseUser(null),
      supabaseUser: null,
      login: async () => {},
      signup: async () => ({ needsEmailConfirmation: true }),
      sendMagicLink: async () => {},
      loginWithGoogle: async () => {},
      logout: async () => {},
    };
  }
  return context;
}
