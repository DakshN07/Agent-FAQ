"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  AlertCircle,
  CheckCircle,
  Loader2,
  Mail,
  Lock,
  Eye,
  EyeOff,
} from "lucide-react";
import { api } from "@/lib/api";
import { passwordResetEnabled } from "@/lib/features";
import AuthShell from "@/components/auth/AuthShell";
import PasswordSaveNote from "@/components/auth/PasswordSaveNote";
import { MagneticButton } from "@/components/ui/MotionPrimitives";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("reset") === "1") {
      setNotice("Password updated. Sign in with your new password.");
    } else if (params.get("next")?.startsWith("/")) {
      setNotice("Sign in to continue to your invitation.");
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsLoading(true);

    try {
      await api.login({ email: email.trim(), password });
      const rawNext = new URLSearchParams(window.location.search).get("next");
      const nextPath =
        rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//")
          ? rawNext
          : "/dashboard";
      router.push(nextPath);
    } catch (err: any) {
      // Never grant access without a valid backend authentication.
      setError(err?.message || "Login failed. Please check your credentials and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to your support workspace. Your session is secured with a rotating refresh cookie."
    >
      <form onSubmit={handleLogin} className="space-y-4">
        {notice && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] px-3.5 py-3 text-xs leading-relaxed text-emerald-200"
          >
            <CheckCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" strokeWidth={1.5} />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-3 text-xs leading-relaxed text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" strokeWidth={1.5} />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label htmlFor="login-email" className="mb-1.5 block text-xs font-medium text-zinc-300">
            Work email
          </label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
              strokeWidth={1.5}
            />
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.025] py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-zinc-600 transition-colors focus:border-indigo-400/50 focus:bg-white/[0.04] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="login-password" className="block text-xs font-medium text-zinc-300">
              Password
            </label>
            {passwordResetEnabled && (
              <Link
                href="/forgot-password"
                className="text-[11px] font-medium text-indigo-300 transition-colors hover:text-indigo-200"
              >
                Forgot password?
              </Link>
            )}
          </div>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
              strokeWidth={1.5}
            />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.025] py-2.5 pl-10 pr-10 text-sm text-white placeholder:text-zinc-600 transition-colors focus:border-indigo-400/50 focus:bg-white/[0.04] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-500 transition-colors hover:text-zinc-200"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <Eye className="h-4 w-4" strokeWidth={1.5} />
              )}
            </button>
          </div>
        </div>

        <PasswordSaveNote />

        <MagneticButton
          type="submit"
          disabled={isLoading}
          size="lg"
          className="mt-2 w-full"
          pull={4}
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
              Signing in…
            </>
          ) : (
            <>
              Sign in to workspace
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </>
          )}
        </MagneticButton>
      </form>

      <div className="mt-6 space-y-2 text-center text-xs text-zinc-500">
        <p>
          New to Agent-FAQ?{" "}
          <Link href="/register/org" className="font-medium text-indigo-300 transition-colors hover:text-indigo-200">
            Create an organization
          </Link>
        </p>
        <p>
          Joining with an invite link?{" "}
          <span className="text-zinc-400">Open the link from your email</span> to finish setup.
        </p>
      </div>
    </AuthShell>
  );
}
