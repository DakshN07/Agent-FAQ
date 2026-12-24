"use client";

import Link from "next/link";
import {
  Sparkles,
  Building,
  ArrowRight,
  Lock,
  User,
  Mail,
  Loader2,
  AlertCircle,
  Eye,
  EyeOff,
  Check,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { readOnboarding, type OnboardingPayload } from "@/lib/onboarding";
import MistralKeyStep from "@/components/MistralKeyStep";
import GeminiKeyStep from "@/components/GeminiKeyStep";
import AuthShell from "@/components/auth/AuthShell";
import PasswordSaveNote from "@/components/auth/PasswordSaveNote";
import { MagneticButton } from "@/components/ui/MotionPrimitives";
import { inputClass, labelClass } from "@/components/dashboard/PageChrome";
import { cn } from "@/lib/utils";

type Step = "account" | "mistral" | "gemini";

export default function RegisterOrgPage() {
  const [orgName, setOrgName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("account");
  const [onboarding, setOnboarding] = useState<OnboardingPayload | null>(null);
  const router = useRouter();

  // Prefill from the landing-page wizard so the user never has to type their
  // organization name or pick channels twice.
  useEffect(() => {
    const stored = readOnboarding();
    if (stored) {
      setOnboarding(stored);
      if (stored.orgName) setOrgName((prev) => prev || stored.orgName);
    }
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const onboardingPayload = onboarding
        ? { ...onboarding, orgName: orgName || onboarding.orgName }
        : undefined;

      const result = await api.register({
        username: adminName || orgName,
        email,
        password,
        role: "admin",
        orgName,
        onboarding: onboardingPayload,
      });

      // api.register() already stores the server user and selects the
      // workspace created for us; keep the legacy key in sync for the rest of
      // the app.
      localStorage.setItem("onboarding_orgName", orgName);
      if (result.event?._id) {
        localStorage.setItem("agent_faq_active_event", result.event._id);
      }

      // Account + workspace exist — collect the user's own Mistral key before
      // the dashboard. This can be skipped and added later from Settings.
      setStep("mistral");
    } catch (err: any) {
      // Never fake a successful registration — surface the real error.
      setError(err?.message || "Registration failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      title={
        step === "account"
          ? "Create your organization"
          : step === "mistral"
            ? "Connect your AI"
            : "Add a free Gemini key"
      }
      subtitle={
        step === "account"
          ? "Set up your organization to start managing events and an autonomous support agent."
          : step === "mistral"
            ? "Mistral powers matching and answers. You can also skip and add a key later from Settings."
            : "(Recommended — it's free.) Gemini turns your event description into starter FAQs. You can skip this and add it later."
      }
      wide={step !== "account"}
    >
      {/* Progress indicator */}
      <div className="mb-5 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
        <span
          className={cn(
            "flex items-center gap-1.5",
            step === "account" ? "text-indigo-300" : "text-emerald-400"
          )}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              step === "account" ? "bg-indigo-400" : "bg-emerald-400"
            )}
          />
          Account
        </span>
        <span className="h-px w-6 bg-white/[0.12]" />
        <span
          className={cn(
            "flex items-center gap-1.5",
            step === "mistral"
              ? "text-indigo-300"
              : step === "gemini"
                ? "text-emerald-400"
                : "text-zinc-600"
          )}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              step === "mistral"
                ? "bg-indigo-400"
                : step === "gemini"
                  ? "bg-emerald-400"
                  : "bg-zinc-700"
            )}
          />
          Mistral
        </span>
        <span className="h-px w-6 bg-white/[0.12]" />
        <span
          className={cn(
            "flex items-center gap-1.5",
            step === "gemini" ? "text-amber-300" : "text-zinc-600"
          )}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              step === "gemini" ? "bg-amber-300" : "bg-zinc-700"
            )}
          />
          Gemini
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-3 text-xs leading-relaxed text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" strokeWidth={1.5} />
          <span>{error}</span>
        </div>
      )}

      {/* ---- Step 1: account details ---- */}
      {step === "account" && (
        <form onSubmit={handleRegister} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-org" className={labelClass}>
                Organization name
              </label>
              <div className="relative">
                <Building
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                  strokeWidth={1.5}
                />
                <input
                  id="reg-org"
                  className={cn(inputClass, "py-2.5 pl-10")}
                  placeholder="Acme Corp"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-name" className={labelClass}>
                Admin name
              </label>
              <div className="relative">
                <User
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                  strokeWidth={1.5}
                />
                <input
                  id="reg-name"
                  className={cn(inputClass, "py-2.5 pl-10")}
                  placeholder="Jane Doe"
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  required
                />
              </div>
            </div>
          </div>

          {onboarding && (onboarding.channels.length > 0 || onboarding.buildingType) && (
            <div className="rounded-xl border border-indigo-400/20 bg-indigo-500/[0.06] px-3.5 py-3 text-xs">
              <div className="flex items-center gap-2 font-medium text-indigo-200">
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
                Carried over from your setup
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {onboarding.buildingType && (
                  <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-300">
                    {onboarding.buildingType}
                  </span>
                )}
                {onboarding.channels.map((channel) => (
                  <span
                    key={channel}
                    className="rounded-full border border-indigo-400/25 bg-indigo-500/10 px-2 py-0.5 text-[11px] text-indigo-200"
                  >
                    {channel}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
                We&apos;ll create this workspace for you and highlight these channels on the
                Integrations page.
              </p>
            </div>
          )}

          <div>
            <label htmlFor="reg-email" className={labelClass}>
              Work email
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                strokeWidth={1.5}
              />
              <input
                id="reg-email"
                className={cn(inputClass, "py-2.5 pl-10")}
                placeholder="admin@acme.com"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-password" className={labelClass}>
              Password
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                strokeWidth={1.5}
              />
              <input
                id="reg-password"
                className={cn(inputClass, "py-2.5 pl-10 pr-10")}
                placeholder="At least 8 characters"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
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
            <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
              At least 8 characters. You&apos;ll be registered as the organization admin.
            </p>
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
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
            ) : (
              <>
                Continue
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </>
            )}
          </MagneticButton>
        </form>
      )}

      {/* ---- Step 2: bring-your-own Mistral API key ---- */}
      {step === "mistral" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] px-3.5 py-2.5 text-xs text-emerald-300">
            <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            Account created - add your Mistral key to activate the agent.
          </div>
          <MistralKeyStep onDone={() => setStep("gemini")} />
        </div>
      )}

      {/* ---- Step 3: optional Gemini key for starter FAQs ---- */}
      {step === "gemini" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-3.5 py-2.5 text-xs text-amber-200">
            <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            Mistral is ready. Gemini is optional — and free.
          </div>
          <GeminiKeyStep onDone={() => router.push("/dashboard/integrations?setup=1")} />
        </div>
      )}

      {step === "account" && (
        <div className="mt-6 space-y-2 text-center text-xs text-zinc-500">
          <p className="flex items-center justify-center gap-1.5">
            <Sparkles className="h-3 w-3 text-indigo-300" strokeWidth={1.5} />
            Self-learning FAQ agent for Discord &amp; Telegram. Slack and the web widget are coming soon.
          </p>
          <p>
            Already have an organization?{" "}
            <Link
              href="/login"
              className="font-medium text-indigo-300 transition-colors hover:text-indigo-200"
            >
              Sign in
            </Link>
          </p>
        </div>
      )}
    </AuthShell>
  );
}
