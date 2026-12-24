import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import LenisProvider from "@/components/LenisProvider";
import CustomCursor from "@/components/ui/CustomCursor";
import SentryProvider from "@/components/SentryProvider";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Agent-FAQ | AI Support for Events",
    template: "%s | Agent-FAQ",
  },
  applicationName: "Agent-FAQ",
  description:
    "Autonomous AI support for events on Discord and Telegram. Grounded in your knowledge base with vector search, Gemini, and LangGraph.",
};

export const viewport: Viewport = {
  themeColor: "#050507",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`dark ${geistSans.variable} ${geistMono.variable}`}>
      <body className="min-h-screen bg-background text-foreground antialiased overflow-x-hidden">
        <LenisProvider>
          <CustomCursor />
          <SentryProvider>{children}</SentryProvider>
          {/* Subtle film grain so dark surfaces never look flat */}
          <div aria-hidden className="noise-overlay pointer-events-none fixed inset-0 z-[9990]" />
        </LenisProvider>
      </body>
    </html>
  );
}
