import { KeyRound } from "lucide-react";
import { passwordResetEnabled } from "@/lib/features";
import { cn } from "@/lib/utils";

/**
 * Shown on login and signup surfaces while password reset is parked for later.
 * Keep the copy honest: there is no "Forgot password?" entry point right now.
 */
export default function PasswordSaveNote({ className }: { className?: string }) {
  if (passwordResetEnabled) return null;

  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3.5 py-3 text-[11px] leading-relaxed text-amber-100/90",
        className
      )}
    >
      <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" strokeWidth={1.5} />
      <span>
        <span className="font-semibold text-amber-200">
          Save your password like it&apos;s the last slice of pizza.
        </span>{" "}
        We don&apos;t have a &ldquo;Forgot password?&rdquo; option yet, so write it down or stash it
        in a password manager — your future self will thank you (loudly).
      </span>
    </div>
  );
}
