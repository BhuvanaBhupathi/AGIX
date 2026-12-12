"use client";

import React, { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/lib/auth-context";
import { ArrowRight, AlertCircle, CheckCircle2, Mail } from "lucide-react";

type AuthMode = "signin" | "signup" | "magic";

export default function AuthPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-paper text-xs text-ink-tertiary">
          Loading authentication...
        </div>
      }
    >
      <AuthContent />
    </React.Suspense>
  );
}

function AuthContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const redirectTo = searchParams.get("redirectTo") || "/home";
  const callbackError = searchParams.get("error");

  const { isAuthenticated, authLoading, login, signup, sendMagicLink, loginWithGoogle } =
    useAuth();

  const [mode, setMode] = useState<AuthMode>("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    callbackError ? "Authentication callback failed. Please try signing in again." : null
  );
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      const target =
        redirectTo.startsWith("/") && !redirectTo.startsWith("//")
          ? redirectTo
          : "/home";
      router.replace(target);
    }
  }, [authLoading, isAuthenticated, redirectTo, router]);

  const handleGoogleAuth = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      await loginWithGoogle(redirectTo);
    } catch (e: any) {
      setErrorMsg(e?.message || "Google OAuth login failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      if (mode === "signin") {
        await login(email, password, redirectTo);
      } else if (mode === "signup") {
        const res = await signup(email, password, fullName);
        if (res.needsEmailConfirmation) {
          setSuccessMsg(
            "Account created. Check your inbox to confirm your email address, then sign in."
          );
          setMode("signin");
        }
      } else {
        await sendMagicLink(email, redirectTo);
        setSuccessMsg("Magic sign-in link sent. Check your email inbox.");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Authentication failed. Check your credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-paper px-6 py-10 selection:bg-[#E8E8E2]">
      {/* Top Header */}
      <header className="mx-auto w-full max-w-5xl flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-6 w-6 rounded bg-ink flex items-center justify-center text-xs font-semibold text-paper">
            A
          </div>
          <span className="font-semibold text-sm tracking-wider text-ink uppercase">
            Agix
          </span>
        </div>
        <span className="text-xs text-ink-tertiary tracking-tight font-normal font-mono">
          Supabase Auth Protected
        </span>
      </header>

      {/* Main Auth Content */}
      <main className="mx-auto w-full max-w-sm my-auto py-12">
        <div className="text-center mb-7">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Welcome to Agix
          </h1>
          <p className="mt-2 text-sm text-ink-secondary leading-relaxed text-balance">
            Sign in to access your private brand workspaces and team approvals.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-stone-100 dark:bg-white/[0.04] border border-border-subtle mb-5 text-xs">
          {[
            { id: "signin", label: "Sign In" },
            { id: "signup", label: "Sign Up" },
            { id: "magic", label: "Magic Link" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMode(tab.id as AuthMode);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                mode === tab.id
                  ? "bg-surface text-ink shadow-xs font-semibold"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
            <AlertCircle size={14} className="shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-4 p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2">
            <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="space-y-4">
          <button
            type="button"
            onClick={handleGoogleAuth}
            disabled={loading}
            className="group relative flex w-full items-center justify-center gap-3 rounded-lg border border-border-subtle bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-all duration-150 hover:border-border-line hover:bg-surface-hover hover:shadow-subtle disabled:opacity-50 cursor-pointer"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                fill="#EA4335"
              />
            </svg>
            <span className="tracking-tight">Continue with Google</span>
          </button>

          <div className="relative my-5 flex items-center justify-center">
            <div className="w-full border-t border-border-subtle" />
            <span className="absolute bg-paper px-3 text-[11px] uppercase tracking-wider text-ink-tertiary">
              or with email
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === "signup" && (
              <Input
                type="text"
                placeholder="Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="h-10 text-sm bg-surface"
              />
            )}
            <Input
              type="email"
              placeholder="name@studio.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="h-10 text-sm bg-surface"
            />
            {mode !== "magic" && (
              <Input
                type="password"
                placeholder="Password (min. 6 characters)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="h-10 text-sm bg-surface"
              />
            )}
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={loading}
              className="w-full h-10 font-medium text-sm flex items-center justify-center gap-1.5"
            >
              {mode === "magic" ? (
                <>
                  <Mail size={14} />
                  <span>{loading ? "Sending Link..." : "Send Magic Link"}</span>
                </>
              ) : (
                <>
                  <span>
                    {loading
                      ? "Verifying..."
                      : mode === "signup"
                      ? "Create Account"
                      : "Sign In"}
                  </span>
                  <ArrowRight size={14} />
                </>
              )}
            </Button>
          </form>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-sm text-center pt-6">
        <p className="text-[11px] leading-relaxed text-ink-tertiary">
          Protected by Supabase Auth JWT &amp; Row-Level Security.
        </p>
      </footer>
    </div>
  );
}
