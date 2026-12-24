"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  Calendar,
  Clock,
  MapPin,
  Tag,
  Gift,
  Type,
  Loader2,
  AlertCircle,
  ArrowLeft,
  Check,
  Database,
  Radio,
  Bot,
} from "lucide-react";
import { api, setStoredActiveEventId, getStoredUser } from "@/lib/api";
import { DashboardPage, PageHeader, SectionLabel, inputClass, labelClass } from "@/components/dashboard/PageChrome";
import { SpotlightCard, MagneticButton } from "@/components/ui/MotionPrimitives";
import { cn } from "@/lib/utils";

const STEPS = [
  {
    icon: Bot,
    title: "AI intro generated",
    desc: "If description is blank, the model drafts one from your event details.",
  },
  {
    icon: Sparkles,
    title: "Starter FAQs seeded",
    desc: "With your Gemini key, common attendee questions are written from your description and embedded for semantic search. You can add or update FAQs later in the Knowledge Base's Smart FAQ builder.",
  },
  {
    icon: Radio,
    title: "Ready for channels",
    desc: "Connect Discord or Telegram right after (Slack and web coming soon).",
  },
];

export default function CreateEventPage() {
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [eventData, setEventData] = useState({
    name: "",
    date: "",
    time: "",
    venue: "",
    event_type: "",
    description: "",
    goodies: "",
  });
  const router = useRouter();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setIsSaving(true);
    try {
      const res = await api.createEvent({
        name: eventData.name,
        description: eventData.description,
        // Ask the backend to enrich the description from the extra details.
        useAIIntro: true,
        details: {
          date: eventData.date,
          time: eventData.time,
          venue: eventData.venue,
          event_type: eventData.event_type,
          goodies: eventData.goodies,
          contactNumber: getStoredUser()?.phoneNumber || "",
        },
      });
      if (res?.event?._id) {
        setStoredActiveEventId(res.event._id);
        router.push("/dashboard");
      } else {
        setSaveError("Event was created but no ID was returned. Please check your event list.");
      }
    } catch (err: any) {
      setSaveError(err?.message || "Failed to save event. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setEventData({ ...eventData, [e.target.name]: e.target.value });
  };

  const completion = [eventData.name, eventData.date, eventData.time, eventData.venue, eventData.event_type, eventData.description].filter(
    (v) => v.trim().length > 0
  ).length;

  return (
    <DashboardPage className="max-w-5xl">
      <Link
        href="/dashboard/events"
        className="mb-5 inline-flex items-center gap-1.5 text-xs text-zinc-500 transition-colors hover:text-zinc-200"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
        Back to events
      </Link>

      <PageHeader
        eyebrow="Workspaces · new event"
        title="Create an event"
        description="Set up an event context. Your saved Gemini key turns the description into a starter FAQ set after you save. Gemini's free tier has finite quotas, and usage stays on your own Google project."
      />

      {saveError && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-2.5 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span>{saveError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <form onSubmit={handleSave}>
          <SpotlightCard className="p-5 sm:p-6" interactive={false}>
            <div className="mb-5 flex items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-400/25 bg-indigo-500/15">
                  <Type className="h-4 w-4 text-indigo-300" strokeWidth={1.5} />
                </span>
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-white">
                    Event details
                  </h2>
                  <p className="font-mono text-[10px] text-zinc-500">
                    {completion} of 6 fields filled
                  </p>
                </div>
              </div>
              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-[width] duration-300"
                  style={{ width: `${(completion / 6) * 100}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label htmlFor="ev-name" className={labelClass}>
                  Event name <span className="text-indigo-300">*</span>
                </label>
                <div className="relative">
                  <Type
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                    strokeWidth={1.5}
                  />
                  <input
                    id="ev-name"
                    name="name"
                    value={eventData.name}
                    onChange={handleChange}
                    required
                    placeholder="HackTheNorth 2026"
                    data-cursor="text"
                    className={cn(inputClass, "py-2.5 pl-10")}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ev-type" className={labelClass}>
                  Event type
                </label>
                <div className="relative">
                  <Tag
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                    strokeWidth={1.5}
                  />
                  <input
                    id="ev-type"
                    name="event_type"
                    value={eventData.event_type}
                    onChange={handleChange}
                    placeholder="Hackathon, conference, meetup…"
                    className={cn(inputClass, "py-2.5 pl-10")}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ev-venue" className={labelClass}>
                  Venue
                </label>
                <div className="relative">
                  <MapPin
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                    strokeWidth={1.5}
                  />
                  <input
                    id="ev-venue"
                    name="venue"
                    value={eventData.venue}
                    onChange={handleChange}
                    placeholder="Main Auditorium / Online"
                    className={cn(inputClass, "py-2.5 pl-10")}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ev-date" className={labelClass}>
                  Date
                </label>
                <div className="relative">
                  <Calendar
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                    strokeWidth={1.5}
                  />
                  <input
                    id="ev-date"
                    name="date"
                    value={eventData.date}
                    onChange={handleChange}
                    type="date"
                    className={cn(inputClass, "py-2.5 pl-10 [color-scheme:dark]")}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ev-time" className={labelClass}>
                  Time
                </label>
                <div className="relative">
                  <Clock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                    strokeWidth={1.5}
                  />
                  <input
                    id="ev-time"
                    name="time"
                    value={eventData.time}
                    onChange={handleChange}
                    type="time"
                    className={cn(inputClass, "py-2.5 pl-10 [color-scheme:dark]")}
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="ev-goodies" className={labelClass}>
                  Goodies
                </label>
                <div className="relative">
                  <Gift
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                    strokeWidth={1.5}
                  />
                  <input
                    id="ev-goodies"
                    name="goodies"
                    value={eventData.goodies}
                    onChange={handleChange}
                    placeholder="T-shirts, stickers, swag bags…"
                    className={cn(inputClass, "py-2.5 pl-10")}
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="ev-desc" className={labelClass}>
                  Description
                </label>
                <textarea
                  id="ev-desc"
                  name="description"
                  value={eventData.description}
                  onChange={handleChange}
                  placeholder="Optional — if left empty, the AI will generate a description from the details above."
                  className={cn(inputClass, "min-h-[110px] resize-y py-2.5 leading-relaxed")}
                />
                <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
                  This description becomes the context the AI uses when generating starter FAQs.
                  (Recommended: add your Gemini key in{" "}
                  <Link
                    href="/dashboard/settings"
                    className="text-amber-300 underline decoration-amber-400/40 underline-offset-2 hover:text-amber-200"
                  >
                    Settings → API Keys
                  </Link>{" "}
                  - it writes and embeds the FAQs from this description. You can also add or edit
                  FAQs manually, or use the Knowledge Base&apos;s{" "}
                  <strong className="font-medium text-zinc-300">Smart FAQ builder</strong> after the
                  event exists to draft or update FAQs from a new paragraph at any time.)
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-5">
              <span className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                <Sparkles className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.5} />
                Starter FAQs are generated on save when your Gemini key is connected.
              </span>
              <div className="flex items-center gap-2">
                <Link
                  href="/dashboard/events"
                  className="rounded-full border border-white/[0.08] bg-white/[0.03] px-4 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
                >
                  Cancel
                </Link>
                <MagneticButton type="submit" size="sm" disabled={isSaving || !eventData.name.trim()} pull={3}>
                  {isSaving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                      Creating…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Save event
                    </>
                  )}
                </MagneticButton>
              </div>
            </div>
          </SpotlightCard>
        </form>

        {/* Side info */}
        <aside className="space-y-4">
          <SpotlightCard className="p-5" interactive={false}>
            <SectionLabel>What happens next</SectionLabel>
            <ol className="space-y-4">
              {STEPS.map((step, i) => {
                const Icon = step.icon;
                return (
                  <li key={step.title} className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] font-mono text-[10px] text-indigo-300">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[12px] font-medium text-zinc-100">
                        <Icon className="h-3.5 w-3.5 text-zinc-500" strokeWidth={1.5} />
                        {step.title}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-500">{step.desc}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </SpotlightCard>

          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.015] p-4">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
              <Database className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.5} />
              Isolated context
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
              FAQs, embeddings, conversations and analytics are scoped per event, so you can run
              multiple events or teams without cross-talk.
            </p>
            <div className="mt-3 flex items-center gap-1.5 text-[11px] text-emerald-300/90">
              <Check className="h-3 w-3" strokeWidth={2} />
              You can switch events anytime from the top bar.
            </div>
          </div>
        </aside>
      </div>
    </DashboardPage>
  );
}
